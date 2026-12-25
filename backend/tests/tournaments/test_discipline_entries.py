"""Independent seats, attendance and sporting records in one tournament."""

import pytest
from sqlalchemy import select

from app.tournaments.models import (
    Match,
    MatchExchange,
    Phase,
    Round,
    RoundArena,
    TournamentDiscipline,
)
from app.tournaments.services.competition_participants import prepare_participants
from tests.tournaments.test_tournament_registrations import (
    _create_event,
    _event,
    _headers,
    _post_registration,
    _registration,
    setup as registration_setup,
)
from tests.tournaments.test_competition_lifecycle import (
    _add_competitors,
    _generate_round,
)


@pytest.fixture(name="setup")
def discipline_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_creation_requires_a_discipline_and_accepts_defaults(setup):
    client, key, _, _ = setup
    payload = _event()
    del payload["bracket_settings"]
    path = "/api/staff/tournaments"
    headers = _headers(key, role="admin")
    assert client.post(path, headers=headers, json=payload).status_code == 422
    payload["bracket_settings"] = {"disciplines": [{"discipline": "sabre"}]}
    assert client.post(path, headers=headers, json=payload).status_code == 201


@pytest.mark.parametrize(
    "bracket_settings",
    [
        {"modalities": [{"modality": "longsword"}]},
        {"disciplines": [{"modality": "longsword"}]},
        {
            "disciplines": [{"discipline": "longsword", "modality": "sabre"}],
        },
        {
            "disciplines": [{"discipline": "longsword"}],
            "modalities": [{"modality": "sabre"}],
        },
    ],
)
def test_tournament_creation_rejects_old_bracket_field_names(setup, bracket_settings):
    client, key, _, _ = setup
    response = client.post(
        "/api/staff/tournaments",
        headers=_headers(key, role="admin"),
        json=_event(bracket_settings=bracket_settings),
    )
    assert response.status_code == 422


def test_tournament_creation_reports_duplicate_disciplines(setup):
    client, key, _, _ = setup
    response = client.post(
        "/api/staff/tournaments",
        headers=_headers(key, role="admin"),
        json=_event(
            bracket_settings={
                "disciplines": [
                    {"discipline": "longsword"},
                    {"discipline": "longsword"},
                ]
            }
        ),
    )
    assert response.status_code == 422
    assert "Duplicate disciplines" in response.text


def test_tournament_and_competition_responses_use_discipline_names(setup):
    client, key, _, _ = setup
    headers = _headers(key, role="admin")
    response = client.post(
        "/api/staff/tournaments",
        headers=headers,
        json=_event(bracket_settings={"disciplines": [{"discipline": "longsword"}]}),
    )
    assert response.status_code == 201, response.text
    tournament_id = response.json()["id"]
    tournament = client.get(f"/api/staff/tournaments/{tournament_id}", headers=headers)
    assert tournament.status_code == 200
    settings = tournament.json()["bracket_settings"]
    assert settings["disciplines"][0]["discipline"] == "longsword"
    assert "modalities" not in settings
    assert "modality" not in settings["disciplines"][0]

    overview = client.get(f"/api/tournaments/{tournament_id}/competition")
    assert overview.status_code == 200
    assert overview.json()["disciplines"][0]["discipline"] == "longsword"
    assert "modalities" not in overview.json()
    for path in (
        f"/api/tournaments/{tournament_id}/competition/longsword",
        f"/api/staff/tournaments/{tournament_id}/competition/longsword",
    ):
        projection = client.get(path, headers=headers)
        assert projection.status_code == 200, projection.text
        assert projection.json()["discipline"] == "longsword"
        assert projection.json()["disciplines"][0]["discipline"] == "longsword"
        assert "modality" not in projection.json()
        assert "modalities" not in projection.json()


def test_competition_openapi_exposes_discipline_parameters(setup):
    client, _, _, _ = setup
    paths = client.get("/api/openapi.json").json()["paths"]
    competition_path = "/api/staff/tournaments/{tournament_id}/competition/{discipline}"
    assert competition_path in paths
    parameters = paths[competition_path]["get"]["parameters"]
    assert any(item["name"] == "discipline" and item["in"] == "path" for item in parameters)
    roster = paths["/api/staff/tournaments/{tournament_id}/competition-registrations"]
    query_parameters = {
        item["name"] for item in roster["get"]["parameters"] if item["in"] == "query"
    }
    assert "discipline" in query_parameters
    assert "modality" not in query_parameters


@pytest.mark.parametrize("initial_places", [0, 1])
def test_selected_entries_confirm_independently_and_do_not_duplicate_price(
    setup, initial_places
):
    from app.tournaments.models import Discipline, TournamentRegistration
    from app.tournaments.registrations.discipline_entries import allocate_entries

    client, key, session, _ = setup
    event = _create_event(
        client,
        key,
        bracket_settings={
            "disciplines": [
                {"discipline": "longsword", "competitor_capacity": initial_places},
                {"discipline": "sabre", "competitor_capacity": 0},
            ]
        },
        new_products=[
            {
                "name": "Both",
                "description": "Two disciplines",
                "amount": "200.00",
                "max_disciplines_per_registration": 2,
            }
        ],
    )
    result = _post_registration(
        client, event, _headers(key), _registration(disciplines=["longsword", "sabre"])
    )
    assert result.status_code == 201, result.text
    registration = session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == event
        )
    )
    allocate_entries(session, registration)
    session.commit()
    headers = _headers(key, role="admin")
    base = f"/api/staff/tournaments/{event}"
    roster = base + "/competition-registrations?discipline="
    if not initial_places:
        confirm = base + f"/registrations/{registration.registration_number}/confirm"
        for discipline in session.scalars(
            select(TournamentDiscipline).where(
                TournamentDiscipline.tournament_id == event
            )
        ):
            discipline.competitor_capacity = 1
            if discipline.discipline_id == session.scalar(
                select(Discipline.id).where(Discipline.slug == "longsword")
            ):
                chosen = discipline.id
        session.commit()
        assert client.post(confirm, headers=headers).status_code == 409
        assert (
            client.post(
                confirm + f"?discipline_id={chosen}", headers=headers
            ).status_code
            == 200
        )
    assert (
        client.get(roster + "longsword", headers=headers).json()[0][
            "registration_status"
        ]
        == "confirmed"
    )
    assert client.get(roster + "sabre", headers=headers).json() == []
    assert len(client.get(base + "/competition-registrations", headers=headers).json()) == 1
    assert client.get(
        base + "/competition-registrations?modality=sabre", headers=headers
    ).status_code == 422
    assert client.get(
        base + "/competition-registrations?discipline=longsword&modality=sabre",
        headers=headers,
    ).status_code == 422
    assert client.get(
        base + "/competition-registrations?modality=", headers=headers
    ).status_code == 422
    assert len(
        client.get(
            base + "/competition-registrations?unrelated=value", headers=headers
        ).json()
    ) == 1
    summary = client.get(base + "/registration-summary", headers=headers).json()
    assert [row["occupied"] for row in summary["disciplines"]] == [1, 0]
    sabre = session.get(TournamentDiscipline, summary["disciplines"][1]["id"])
    sabre.competitor_capacity = 1
    session.commit()
    response = client.post(
        base
        + f"/registrations/{registration.registration_number}/confirm?discipline_id={sabre.id}",
        headers=headers,
    )
    assert response.status_code == 200, response.text
    summary = client.get(base + "/registration-summary", headers=headers).json()
    assert [row["occupied"] for row in summary["disciplines"]] == [1, 1]
    assert summary["counts"]["total"] == 1
    assert summary["money"]["registration_prices"]["amount"] == "200.00"


def test_only_selected_competitors_use_roster_capacity():
    existing = [{"registration_id": i, "active": i < 40} for i in range(55)]
    external = [(None, f"External {i}", "Club", None) for i in range(21)]
    assert len(prepare_participants(existing, external[:20], 60)) == 20
    with pytest.raises(ValueError, match="Capacity reached"):
        prepare_participants(existing, external, 60)
    assert len(prepare_participants(existing, external * 4, None)) == 84


def test_publication_freezes_phase_limit_and_control_and_video_preserves_row_ids(setup):
    client, key, session, _ = setup
    event = _create_event(
        client,
        key,
        bracket_settings={
            "disciplines": [
                {
                    "discipline": "longsword",
                    "competitor_capacity": 60,
                    "control_points": 2,
                    "max_exchanges_per_match": 7,
                    "max_exchanges_per_match_by_phase": {"qualification": 1},
                }
            ]
        },
    )
    headers = _headers(key, role="admin")
    path = f"/api/staff/tournaments/{event}/competition/longsword"
    revision = _add_competitors(client, path, headers, 4)
    generated = _generate_round(client, path, headers, revision, "frozen")
    assert generated["state"]["qualification_planned_round_count"] == 6

    def act(previous, action, **values):
        response = client.post(
            path + "/actions",
            headers=headers,
            json={"revision": previous["revision"], "action": action, **values},
        )
        assert response.status_code == 200, response.text
        return response.json()

    published = act(generated, "publish_round", publication_authorized=True)
    match = published["state"]["qualification"][0]["matches"][0]
    discipline = session.scalar(
        select(TournamentDiscipline).where(TournamentDiscipline.tournament_id == event)
    )
    discipline.rules.control_points_value = 5
    discipline.rules.max_exchanges_per_match_by_phase = {}
    session.commit()
    started = act(published, "start_match", match_id=match["id"])
    scored = act(
        started,
        "save_match",
        match_id=match["id"],
        confirmed=True,
        exchanges=[{"kind": "control", "side": "a"}],
    )
    saved = scored["state"]["qualification"][0]
    assert saved["matches"][0]["score_a"] == 2
    assert saved["max_exchanges_per_match"] == 1
    assert saved["policy_version"] == 1

    def identities():
        return [
            list(session.scalars(select(model.id).order_by(model.id)))
            for model in (Phase, Round, Match, MatchExchange)
        ]

    before = identities()
    assert all(before)
    act(
        scored,
        "video",
        match_id=match["id"],
        video="https://youtu.be/test",
        publication_authorized=True,
    )
    assert identities() == before


def test_staff_can_replace_absentees_but_cannot_overfill_a_roster(setup):
    client, key, _, _ = setup
    event = _create_event(client, key, competitor_capacity=2)
    headers = _headers(key, role="admin")
    base = f"/api/staff/tournaments/{event}"
    path = base + "/competition/longsword"
    revision = _add_competitors(client, path, headers, 2)
    reduced = client.put(base, headers=headers, json=_event(competitor_capacity=1))
    assert reduced.status_code == 409, reduced.text
    roster = client.get(path, headers=headers).json()["state"]["participants"]
    change = {
        "action": "active",
        "participant_id": roster[0]["id"],
        "revision": revision,
        "active": False,
    }
    absent = client.post(path + "/actions", headers=headers, json=change)
    assert absent.status_code == 200, absent.text
    revision = _add_competitors(client, path, headers, 1, absent.json()["revision"])
    change.update(active=True, revision=revision)
    assert (
        client.post(path + "/actions", headers=headers, json=change).status_code == 409
    )
    roster = client.get(path, headers=headers).json()["state"]["participants"]
    assert len(roster) == 3 and sum(person["active"] for person in roster) == 2


def test_unlimited_requires_staff_round_count_and_capacity_change_expires_preview(
    setup,
):
    client, key, _, _ = setup
    event = _create_event(client, key)
    headers = _headers(key, role="admin")
    base = f"/api/staff/tournaments/{event}"
    path = base + "/competition/longsword"
    revision = _add_competitors(client, path, headers, 4)
    request = {
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": "unlimited",
    }
    missing = client.post(path + "/actions", headers=headers, json=request)
    assert missing.status_code == 409 and "unlimited" in missing.text
    changed = client.put(base, headers=headers, json=_event(competitor_capacity=100))
    assert changed.status_code == 200, changed.text
    stale = client.post(path + "/actions", headers=headers, json=request)
    assert stale.status_code == 409 and "Refresh" in stale.text
    current = client.get(path, headers=headers).json()
    assert current["state"]["qualification_round_count"] == 7


def test_draft_tracks_arena_edits_until_publication(setup):
    client, key, session, _ = setup
    headers = _headers(key, role="admin")
    settings = {
        "disciplines": [{"discipline": "longsword", "competitor_capacity": 4}],
        "arenas": [{"number": 1, "name": "East", "judge_name": "A", "club": "Club"}],
    }
    event = _create_event(client, key, bracket_settings=settings)
    base = f"/api/staff/tournaments/{event}"
    path = base + "/competition/longsword"
    revision = _add_competitors(client, path, headers, 4)
    draft = client.post(
        path + "/actions",
        headers=headers,
        json={
            "revision": revision,
            "action": "generate_round",
            "arena_numbers": [1],
            "pairing_seed": "arena",
        },
    )
    assert draft.status_code == 200, draft.text
    pairs = draft.json()["state"]["qualification"][0]["matches"]
    for order, pair in enumerate(pairs):
        assert isinstance(pair["id"], int)
        match = session.get(Match, pair["id"])
        assert match.display_order == order
        assignment = session.get(RoundArena, match.round_arena_id)
        assert assignment.round_id == match.round_id
        assert assignment.number == pair["arena_number"]
    for judge in ("B", "C"):
        settings["arenas"][0]["judge_name"] = judge
        updated = client.put(
            base, headers=headers, json=_event(bracket_settings=settings)
        )
        assert updated.status_code == 200, updated.text
        current = client.get(path, headers=headers).json()
        arena = current["state"]["qualification"][0]["arenas"][0]
        assert arena["name"] == "East" and arena["judge_name"] == "B"
        if judge == "B":
            response = client.post(
                path + "/actions",
                headers=headers,
                json={
                    "revision": current["revision"],
                    "action": "publish_round",
                    "publication_authorized": True,
                },
            )
            assert response.status_code == 200, response.text


def test_club_preferences_are_opt_in_and_shared_while_match_rules_are_independent(
    setup,
):
    client, key, _, _ = setup
    headers = _headers(key, role="admin")
    settings = {
        "disciplines": [
            {"discipline": "longsword", "control_points": 3},
            {"discipline": "sabre", "control_points": 2},
        ]
    }
    event = _create_event(client, key, bracket_settings=settings)
    base = f"/api/staff/tournaments/{event}"
    initial = client.get(base, headers=headers).json()["bracket_settings"]
    assert not initial["avoid_club_opponents"] and not initial["avoid_club_judges"]
    settings["avoid_club_opponents"] = True
    updated = client.put(base, headers=headers, json=_event(bracket_settings=settings))
    assert updated.status_code == 200, updated.text
    assert [
        m["control_points"] for m in updated.json()["bracket_settings"]["disciplines"]
    ] == [3, 2]
    for discipline in ("longsword", "sabre"):
        state = client.get(f"{base}/competition/{discipline}", headers=headers).json()[
            "state"
        ]
        assert state["avoid_club_opponents"] and not state["avoid_club_judges"]
