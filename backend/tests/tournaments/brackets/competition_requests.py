"""Drive competition routes from short, named changes in multi-step tests."""


def send_change(client, path, headers=None, json=None):
    """Send one named change to the resource it addresses, then return the bracket.

    `path` is the staff bracket URL. Rounds are given by phase and number.
    Failed changes return their own response.
    """
    body = dict(json)
    action = body.pop("action")
    path = path.removesuffix("/actions")
    tournament = path.rsplit("/brackets/", 1)[0]

    def send(method, url, **changed):
        return client.request(method, url, headers=headers, json={**body, **changed})

    if action in ("start_match", "restart_match", "reopen_match", "save_match", "video"):
        match = f"{tournament}/matches/{body.pop('match_id')}"
        body.pop("phase", None)
        body.pop("round_number", None)
        if action == "save_match":
            changed = send("PUT", f"{match}/result")
        elif action == "video":
            changed = send("PUT", f"{match}/video")
        else:
            changed = send("POST", f"{match}/{action.removesuffix('_match')}")
        return _bracket_after(client, path, headers, changed)
    if action in ("publish_round", "close_round", "edit_pairing"):
        body.pop("match_id", None)
        round_id = _round_id(client, path, headers, body.pop("phase", "qualification"), body.pop("round_number", 1))
        target = f"{tournament}/rounds/{round_id}"
        if action == "edit_pairing":
            return send("PUT", f"{target}/pairings")
        return send("POST", f"{target}/{action.removesuffix('_round')}")
    if action == "add":
        return send("POST", f"{path}/competitors")
    if action == "import_csv":
        return send("POST", f"{path}/competitors/batch")
    if action == "import":
        return send("POST", f"{path}/competitors/import-registrations")
    if action == "active":
        return send("PATCH", f"{tournament}/competitors/{body.pop('participant_id')}")
    if action == "set_round_count":
        return send("PATCH", path)
    if action == "finish_qualification_early":
        return send("POST", f"{path}/finish-qualification")
    if action == "generate_round":
        return send("POST", f"{path}/qualification-rounds")
    if action == "generate_finals":
        return send("POST", f"{path}/finals")
    if action == "generate_ties":
        phase = body.pop("phase")
        return send("POST", f"{path}/tie-breaks", phase="final_ties" if phase == "finals" else phase)
    if action == "resolve_tie":
        target = f"{tournament}/tie-breaks/{body.pop('tie_break_id')}/placements"
        return send("PUT", target, competitor_ids=body.pop("resolved_ids"))
    if action == "publish_results":
        return send("POST", f"{path}/publish-results")
    if action == "invalidate_phase":
        return send("POST", f"{path}/phases/{body.pop('phase')}/invalidate")
    raise ValueError(f"Unknown change: {action}")


def send_penalty(client, path, headers, json):
    """Issue a card and return the bracket, whether or not it belongs to a match."""
    body = dict(json)
    match_id = body.pop("match_id", None)
    if match_id is None:
        return client.post(f"{path}/penalties", headers=headers, json=body)
    tournament = path.rsplit("/brackets/", 1)[0]
    created = client.post(f"{tournament}/matches/{match_id}/penalties", headers=headers, json=body)
    return _bracket_after(client, path, headers, created)


def penalty_url(path, penalty_id):
    return f"{path.rsplit('/brackets/', 1)[0]}/penalties/{penalty_id}"


def _bracket_after(client, path, headers, changed):
    if changed.status_code != 200:
        return changed
    return client.get(path, headers=headers)


def _round_id(client, path, headers, phase, number):
    state = client.get(path, headers=headers).json()["state"]
    return next((item["id"] for item in state[phase] if item["number"] == number), 0)
