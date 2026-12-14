from copy import deepcopy
from uuid import uuid4

import pytest

from tests.tournaments.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)

pytest_plugins = ["tests.tournaments.test_conduction_configuration"]


@pytest.fixture(name="setup")
def conduction_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def mutation_headers(key, *, revision, token, user_id):
    return {**_headers(key, role="admin", user_id=user_id),
            "If-Match": f'"{revision}"', "Idempotency-Key": token}


def test_admins_manage_isolated_tournaments_and_retries_replay_accepted_state(setup, monomachia):
    client, key, _, _ = setup
    first = _create_event(client, key)
    second = _create_event(client, key)
    admin1, admin2 = uuid4(), uuid4()
    first_path = f"/api/staff/tournaments/{first}/conduction"
    second_path = f"/api/staff/tournaments/{second}/conduction"
    initial = client.get(first_path, headers=_headers(key, role="admin", user_id=admin1))
    assert initial.status_code == 200 and initial.headers["etag"] == '"0"'
    assert initial.json() == {"tournament_id": first, "state": "preparing", "revision": 0,
                              "draft": None, "bound": None}

    first_headers = mutation_headers(key, revision=0, token="initial", user_id=admin1)
    saved = client.put(first_path + "/configuration", headers=first_headers, json=monomachia)
    assert saved.status_code == 200, saved.text
    assert saved.headers["etag"] == '"1"' and saved.json()["draft"]["version"] == 1
    second_save = client.put(second_path + "/configuration",
                             headers=mutation_headers(key, revision=0, token="other", user_id=admin2),
                             json=monomachia)
    assert second_save.status_code == 200
    changed = deepcopy(monomachia)
    changed["phases"][0]["regular_ending"]["valid_bound_limit"] = 5
    edit = client.put(first_path + "/configuration",
                      headers=mutation_headers(key, revision=1, token="edit", user_id=admin2), json=changed)
    assert edit.status_code == 200 and edit.headers["etag"] == '"2"'
    replay = client.put(first_path + "/configuration", headers=first_headers, json=monomachia)
    assert replay.status_code == 200 and replay.json() == saved.json() and replay.headers["etag"] == '"1"'
    reused = client.put(first_path + "/configuration", headers=first_headers, json={})
    assert reused.status_code == 409 and reused.json()["detail"]["code"] == "idempotency_key_reused"
    stale = client.post(first_path + "/start",
                        headers=mutation_headers(key, revision=1, token="stale", user_id=admin1))
    assert stale.status_code == 409 and stale.json()["detail"]["code"] == "stale_revision"
    assert stale.json()["detail"]["current_revision"] == 2 and "Refresh" in stale.json()["detail"]["message"]
    start_headers = mutation_headers(key, revision=2, token="start", user_id=admin1)
    started = client.post(first_path + "/start", headers=start_headers)
    assert started.status_code == 200 and started.headers["etag"] == '"3"'
    assert started.json()["bound"] == edit.json()["draft"]
    assert client.post(first_path + "/start", headers=start_headers).json() == started.json()
    locked = client.put(first_path + "/configuration",
                        headers=mutation_headers(key, revision=3, token="later", user_id=admin2), json=monomachia)
    assert locked.status_code == 409 and locked.json()["detail"]["code"] == "configuration_locked"
    assert client.get(first_path, headers=_headers(key, role="admin", user_id=admin2)).json() == started.json()
    assert client.get(second_path, headers=_headers(key, role="admin", user_id=admin1)).json() == second_save.json()
    second_edit = client.put(second_path + "/configuration",
                             headers=mutation_headers(key, revision=1, token="edit", user_id=admin1), json=changed)
    assert second_edit.status_code == 200
    second_start = client.post(second_path + "/start",
                               headers=mutation_headers(key, revision=2, token="start", user_id=admin2))
    assert second_start.status_code == 200 and second_start.json()["bound"] == second_edit.json()["draft"]


@pytest.mark.parametrize("method,suffix", [("GET", ""), ("PUT", "/configuration"), ("POST", "/start")])
def test_conduction_routes_require_global_admin(setup, monomachia, method, suffix):
    client, key, _, _ = setup
    path = f"/api/staff/tournaments/123/conduction{suffix}"
    options = {"json": monomachia} if method == "PUT" else {}
    options["headers"] = {"If-Match": '"0"', "Idempotency-Key": "test"}
    assert client.request(method, path, **options).status_code == 401
    for role in ("regular_user", "guild_member"):
        options["headers"].update(_headers(key, role=role))
        assert client.request(method, path, **options).status_code == 403


def test_headers_missing_resource_and_invalid_draft_are_reported_without_mutations(setup, monomachia):
    client, key, _, _ = setup
    tournament_id = _create_event(client, key)
    path = f"/api/staff/tournaments/{tournament_id}/conduction"
    admin = _headers(key, role="admin")
    assert client.get("/api/staff/tournaments/99999999/conduction", headers=admin).status_code == 404
    assert client.put(path + "/configuration", headers=admin, json=monomachia).status_code == 400
    for value in ("0", 'W/"0"', '"-1"', '"01"', '"2147483648"', '"' + "9" * 5000 + '"'):
        headers = {**admin, "If-Match": value, "Idempotency-Key": "key"}
        assert client.put(path + "/configuration", headers=headers, json=monomachia).status_code == 400
    for value in ("", " ", "x" * 201):
        assert client.put(path + "/configuration", headers={**admin, "If-Match": '"0"',
                          "Idempotency-Key": value}, json=monomachia).status_code == 400
    headers = {**admin, "If-Match": '"0"', "Idempotency-Key": "key"}
    assert client.post("/api/staff/tournaments/99999999/conduction/start", headers=headers).status_code == 404
    missing = client.post(path + "/start", headers=headers)
    assert missing.status_code == 409 and missing.json()["detail"]["code"] == "configuration_required"
    invalid = client.put(path + "/configuration", headers=headers, json={})
    assert invalid.status_code == 422 and invalid.json()["detail"]["code"] == "invalid_configuration"
    assert any("discipline" in error["loc"] for error in invalid.json()["detail"]["errors"])
    assert client.put(path + "/configuration", headers=headers, content="{").status_code == 422
    assert client.put(path + "/configuration", headers={**headers, "Content-Type": "application/json"},
                      content='{"bad": NaN}').status_code == 422
    assert client.get(path, headers=admin).json()["revision"] == 0
