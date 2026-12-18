"""Check regulation calculations and safe progression without a database."""
import pytest
from app.tournaments.services import bracket_competition as e


def state(n):
    s=e.new_state({"limbs":1,"torso":3,"head":3})
    s["participants"]=[{"id":str(i),"name":f"Atleta {i}","club":str(i%3),"experience":i%10,"active":True} for i in range(n)]
    return s


def generate(s):
    try:
        e.generate_round(s,seed="test-seed")
    except e.PairingAuthorizationRequired:
        assert len([p for p in s["participants"] if p["active"]]) < 8
        e.generate_round(s,allow_rematches=True,actor="test-organizer",seed="test-seed")


def finish_round(s,r):
    for m in r["matches"]:
        e.score_match(s,m,{"assaults":[{"side":"a","kind":"head","seconds":10}],"confirmed":True,"time_expired":True,"outcome":"normal","yellow_a":0,"yellow_b":0,"red_a":0,"red_b":0,"video":""})
    r.update(closed=True,published=True)


@pytest.mark.parametrize("n,round_count",[(4,7),(5,9),(8,7),(9,8),(13,8),(20,7),(60,7)])
def test_swiss_minimum_fights(n,round_count):
    s=state(n); seen=set()
    for _ in range(round_count):
        generate(s); r=s["rounds"][-1]
        assert len(r["matches"])==n//2
        ids=[i for m in r["matches"] for i in (m["a"],m["b"])]
        assert len(set(ids))==len(ids)
        assert (r["bye"] is not None)==bool(n%2)
        assert r["bye"] not in ids
        for m in r["matches"]:
            pair=frozenset((m["a"],m["b"]))
            if n>=8: assert pair not in seen
            seen.add(pair)
        finish_round(s,r)
    e.update_round_target(s)
    assert s["round_count"]==round_count
    assert all(row["fights"]>=7 for row in e.standings(s))
    with pytest.raises(e.CompetitionError): e.generate_round(s)


def test_exact_win_credit_and_bye():
    s=state(5);generate(s);r=s["rounds"][0];finish_round(s,r)
    rows={row["id"]:row for row in e.standings(s)}
    assert rows[r["matches"][0]["a"]]["units"]==54
    assert rows[r["bye"]]["units"]==42
    assert rows[r["bye"]]["wins"]==0


def test_final_is_round_robin_with_fresh_ranking():
    s=state(4)
    for _ in range(7):
        generate(s);finish_round(s,s["rounds"][-1])
    e.generate_finals(s)
    assert len(s["finals"])==3
    pairs=[frozenset((m["a"],m["b"])) for r in s["finals"] for m in r["matches"]]
    assert len(pairs)==len(set(pairs))==6
    assert all(row["units"]==0 for row in e.standings(s,"finals"))
    with pytest.raises(e.CompetitionError): e.publish_results(s)


def test_unclosed_round_blocks_next_round():
    s=state(4);generate(s)
    with pytest.raises(e.CompetitionError): e.generate_round(s)


def test_cut_tie_requires_extra_match():
    s=state(5)
    for _ in range(9):
        generate(s)
        r=s["rounds"][-1]
        for m in r["matches"]: m.update(confirmed=True,score_a=0,score_b=0)
        r.update(closed=True,published=True)
    groups=e.tie_groups(s,"rounds")
    if groups:
        with pytest.raises(e.CompetitionError): e.generate_finals(s)
        e.generate_ties(s,"rounds")
        assert s["qualification_ties"]


def test_provisional_score_updates_and_confirmed_result_is_locked():
    from copy import deepcopy
    s = state(4)
    generate(s)
    m = s["rounds"][0]["matches"][0]
    draft = {"assaults": [{"side": "a", "kind": "torso", "seconds": None},
                          {"side": "a", "kind": "torso", "seconds": None},
                          {"side": "b", "kind": "limbs", "seconds": None}],
             "confirmed": False, "time_expired": False, "outcome": "normal",
             "yellow_a": 0, "yellow_b": 0, "red_a": 0, "red_b": 0, "video": ""}
    e.score_match(s, m, deepcopy(draft))
    assert (m["score_a"], m["score_b"], m["confirmed"]) == (6, 1, False)
    assert all(r["units"] == 0 for r in e.standings(s))
    with pytest.raises(e.CompetitionError, match="sete assaltos"):
        e.score_match(s, m, {**deepcopy(draft), "confirmed": True})
    assert not m["confirmed"]
    e.score_match(s, m, {**deepcopy(draft), "confirmed": True, "time_expired": True})
    snapshot = deepcopy(m)
    with pytest.raises(e.CompetitionError, match="Resultado confirmado"):
        e.score_match(s, m, {**deepcopy(draft), "yellow_a": 2})
    assert m == snapshot
    assert m["confirmed"]


def test_absence_and_bye_do_not_count_for_absent_athlete():
    s=state(5); generate(s); r=s["rounds"][0]; finish_round(s,r)
    m=r["matches"][0]; m["outcome"]="a_absent"; m["score_a"]=m["score_b"]=0
    rows={x["id"]:x for x in e.standings(s)}
    assert rows[m["a"]]["fights"]==0
    assert rows[m["b"]]["fights"]==1
    assert rows[r["bye"]]["fights"]==0
    with pytest.raises(e.CompetitionError,match="sete lutas"): e.generate_finals(s)


def test_old_unfinished_tournament_gets_more_rounds():
    s=state(13);s["round_count"]=4
    for _ in range(4):
        generate(s);finish_round(s,s["rounds"][-1])
    e.update_round_target(s)
    assert s["round_count"]>=8
    while len(s["rounds"])<s["round_count"]:
        generate(s);finish_round(s,s["rounds"][-1]);e.update_round_target(s)
    assert min(r["fights"] for r in e.standings(s))>=7


def test_same_club_is_allowed_after_first_round():
    s=state(4)
    generate(s);finish_round(s,s["rounds"][-1])
    for p in s["participants"]: p["club"]="Mesmo clube"
    for _ in range(6):
        generate(s);finish_round(s,s["rounds"][-1])
    assert all(r["fights"]==7 for r in e.standings(s))
