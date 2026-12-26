"""Relational tie-break records and their database constraints."""

import pytest
from sqlalchemy.exc import IntegrityError

from app.tournaments.models import (
    Match,
    Phase,
    Round,
    TieBreak,
    TieBreakMatch,
    TieBreakPlacement,
    Tournament,
    TournamentTag,
)
from app.tournaments.brackets.services.store import load_bracket_state
from tests.tournaments.brackets.services.test_store_persistence import (
    bracket_setup as persistence_setup,
)
from tests.tournaments.brackets.services.matches.test_penalties import _published_match


@pytest.fixture(name="setup")
def tie_break_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def test_tie_breaks_can_reference_qualification_and_link_existing_matches(setup):
    _, _, session, tournament_id, _, _, _, match = _published_match(setup)
    stored_match = session.get(Match, match["id"])
    phase = session.get(Phase, session.get(Round, stored_match.round_id).phase_id)
    assert phase.kind == "qualification"
    tag = TournamentTag(
        tournament_id=tournament_id,
        name="Synthetic tag",
        eligibility_description="Eligible athletes",
    )
    final_phase = Phase(bracket_id=phase.bracket_id, kind="finals")
    session.add_all([tag, final_phase])
    session.flush()
    session.add_all(
        [
            TieBreak(
                bracket_id=phase.bracket_id,
                phase_id=phase.id,
                tag_id=tag.id,
                set_number=1,
            ),
            TieBreak(
                bracket_id=phase.bracket_id,
                phase_id=final_phase.id,
                tag_id=tag.id,
                set_number=1,
            ),
        ]
    )
    first = TieBreak(bracket_id=phase.bracket_id, phase_id=phase.id, set_number=1)
    session.add(first)
    session.flush()
    second = TieBreak(
        bracket_id=phase.bracket_id,
        phase_id=phase.id,
        set_number=2,
        previous_tie_break_id=first.id,
    )
    session.add(second)
    session.flush()
    session.add(TieBreakMatch(tie_break_id=first.id, match_id=stored_match.id))
    session.add(
        TieBreakPlacement(tie_break_id=first.id, competitor_id=match["a"], position=1)
    )
    session.flush()
    assert second.previous_tie_break_id == first.id
    assert stored_match.score_a == 8
    first.manual_resolution_confirmed = True
    session.flush()
    _, state = load_bracket_state(
        session,
        session.get(Tournament, tournament_id),
        "longsword",
        {"limbs": 1, "torso": 2, "head": 3},
    )
    loaded = next(item for item in state["tie_break_sets"] if item["id"] == first.id)
    assert loaded["match_ids"] == [stored_match.id]
    assert loaded["manual_order"] == [match["a"]]
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(TieBreakMatch(tie_break_id=first.id, match_id=stored_match.id))
        session.flush()
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(
            TieBreakPlacement(
                tie_break_id=first.id, competitor_id=match["b"], position=1
            )
        )
        session.flush()


def test_qualification_penalty_clears_only_affected_manual_tie_decision(setup):
    from sqlalchemy import select

    client, _, session, _, path, headers, saved, source_match = _published_match(setup)
    other_match = next(
        item
        for item in saved["state"]["qualification"][0]["matches"]
        if item["id"] != source_match["id"]
    )
    source_phase = session.get(
        Phase,
        session.get(Round, session.get(Match, source_match["id"]).round_id).phase_id,
    )
    tie_phase = Phase(bracket_id=source_phase.bracket_id, kind="tag_ties")
    session.add(tie_phase)
    session.flush()
    tie_round = Round(phase_id=tie_phase.id, number=1, published=True, closed=True)
    session.add(tie_round)
    session.flush()
    decisions = []
    for source in (source_match, other_match):
        tie_match = Match(
            round_id=tie_round.id,
            competitor_a_id=source["a"],
            competitor_b_id=source["b"],
            score_a=3,
            score_b=0,
            confirmed=True,
            outcome="normal",
            time_expired=True,
            video="",
        )
        tie_set = TieBreak(
            bracket_id=source_phase.bracket_id,
            phase_id=tie_phase.id,
            set_number=1,
            manual_resolution_confirmed=True,
        )
        session.add_all([tie_match, tie_set])
        session.flush()
        session.add(TieBreakMatch(tie_break_id=tie_set.id, match_id=tie_match.id))
        session.add_all(
            [
                TieBreakPlacement(
                    tie_break_id=tie_set.id, competitor_id=source["a"], position=1
                ),
                TieBreakPlacement(
                    tie_break_id=tie_set.id, competitor_id=source["b"], position=2
                ),
            ]
        )
        decisions.append(tie_set.id)
    session.commit()
    response = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": source_match["a"],
            "match_id": source_match["id"],
            "color": "yellow",
            "deduction": 1,
        },
    )
    assert response.status_code == 200, response.text
    session.expire_all()
    assert not session.get(TieBreak, decisions[0]).manual_resolution_confirmed
    assert session.get(TieBreak, decisions[1]).manual_resolution_confirmed
    assert (
        session.scalars(
            select(TieBreakPlacement).where(
                TieBreakPlacement.tie_break_id == decisions[0]
            )
        ).all()
        == []
    )
    assert (
        len(
            session.scalars(
                select(TieBreakPlacement).where(
                    TieBreakPlacement.tie_break_id == decisions[1]
                )
            ).all()
        )
        == 2
    )
