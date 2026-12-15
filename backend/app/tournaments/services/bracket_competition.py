"""Competition calculations for the supplied Monomachia regulation, v30.11.26."""
from math import ceil, log2
from collections import Counter

MIN_FIGHTS = 7
from uuid import uuid4


class CompetitionError(ValueError):
    pass


def fail(message):
    raise CompetitionError(message)


def new_state(points):
    return {"points": points, "participants": [], "rounds": [], "finals": [],
            "qualification_ties": [], "final_ties": [], "round_count": None, "completed": False, "published": False}


def standings(state, phase="rounds"):
    # Ranking units are 1/42 point. 1 + margin/10.5 = (42 + 4*margin)/42.
    ids = None if phase == "rounds" else {p for r in state[phase] for m in r["matches"] for p in (m["a"], m["b"])}
    rows = {p["id"]: {"id": p["id"], "name": p["name"], "club": p["club"], "active": p["active"],
                      "for": 0, "against": 0, "wins": 0, "losses": 0, "draws": 0, "balance": 0,
                      "units": 0, "first_bloods": 0, "byes": 0, "fights": 0} for p in state["participants"] if ids is None or p["id"] in ids}
    for r in state[phase]:
        if r.get("bye") and r.get("closed"):
            row = rows[r["bye"]]; row["units"] += 42; row["byes"] += 1
        for m in r["matches"]:
            if not m["confirmed"]: continue
            a, b = rows[m["a"]], rows[m["b"]]
            sa, sb = m["score_a"], m["score_b"]
            for x, y, own, other in ((a,b,sa,sb),(b,a,sb,sa)):
                x["for"] += own; x["against"] += other
                x["balance"] += own - other
            if m.get("first_blood"): rows[m["first_blood"]]["first_bloods"] += 1
            result = m.get("outcome", "normal")
            if result == "both_absent":
                a["units"] -= 42*m.get("red_a",0); b["units"] -= 42*m.get("red_b",0)
                continue
            if result == "normal":
                a["fights"] += 1; b["fights"] += 1
            if result in ("a_absent", "b_absent"):
                winner, loser = (b,a) if result == "a_absent" else (a,b)
                winner["wins"] += 1; loser["losses"] += 1; winner["units"] += 42; winner["fights"] += 1
            elif sa == sb:
                a["draws"] += 1; b["draws"] += 1
                if sa != 0: a["units"] += 21; b["units"] += 21
            else:
                winner, loser = (a,b) if sa > sb else (b,a)
                winner["wins"] += 1; loser["losses"] += 1
                winner["units"] += 42 + min(84, 4*abs(sa-sb))
            a["units"] -= 42*m.get("red_a",0); b["units"] -= 42*m.get("red_b",0)
    return sorted(rows.values(), key=lambda r: (-r["units"], -r["first_bloods"], r["id"]))


def match(a,b):
    return {"id": uuid4().hex, "a": a, "b": b, "assaults": [], "score_a": 0, "score_b": 0,
            "confirmed": False, "video": "", "outcome": "normal", "first_blood": None,
            "yellow_a": 0, "yellow_b": 0, "red_a": 0, "red_b": 0}


def pair_players(players, previous, values, byes, fights):
    """Prioritize athletes with fewer fights; avoid rematches when feasible."""
    by_id = {p["id"]: p for p in players}
    ids = list(by_id)
    choices = sorted(ids, key=lambda i: (-fights.get(i, 0), byes.get(i, 0), values[i], i)) if len(ids) % 2 else [None]
    if choices[0] is not None:
        # Never give a bye to an athlete with fewer completed fights if a
        # more experienced-in-this-event athlete can sit out instead.
        choices = [i for i in choices if fights.get(i, 0) == fights.get(choices[0], 0)]
    for allow_repeat in (False, True):
        for bye in choices:
            budget = 12000
            def search(remaining):
                nonlocal budget
                budget -= 1
                if budget < 0: return None
                if not remaining: return []
                def candidates(a):
                    return [b for b in remaining if a != b and (allow_repeat or not previous.get(frozenset((a,b)), 0))]
                a = min(remaining, key=lambda x: (len(candidates(x)), -values[x], x))
                others = sorted(candidates(a), key=lambda b: (previous.get(frozenset((a,b)),0), bool(by_id[a]["club"] and by_id[a]["club"].casefold()==by_id[b]["club"].casefold()), abs(values[a]-values[b]), b))
                for b in others:
                    rest = search([i for i in remaining if i not in (a,b)])
                    if rest is not None: return [(a,b)] + rest
                return None
            result = search([i for i in ids if i != bye])
            if result is not None: return result, bye
    fail("Não foi possível gerar os confrontos. Revise os atletas ativos.")


def update_round_target(state):
    """Extend an unfinished qualifying phase without rewriting old results."""
    rounds = state["rounds"]
    if state["completed"] or state["finals"] or state.get("qualification_ties"):
        return
    if rounds and not rounds[-1]["closed"]:
        return
    active = [r for r in standings(state) if r["active"]]
    n = len(active)
    if n < 2: return
    deficits = [max(0, MIN_FIGHTS-r["fights"]) for r in active]
    remaining = max(max(deficits), ceil(sum(deficits)/(2*(n//2))))
    state["round_count"] = max(state["round_count"] or 0, ceil(log2(n)), len(rounds)+remaining)


def require_minimum_fights(state):
    missing = [r for r in standings(state) if r["active"] and r["fights"] < MIN_FIGHTS]
    if missing:
        fail("Cada atleta ativo precisa completar pelo menos sete lutas classificatórias. Gere rodadas adicionais.")


def generate_round(state):
    if state["completed"] or state["finals"] or state.get("qualification_ties"): fail("A classificatória já terminou.")
    rounds = state["rounds"]
    if rounds and not rounds[-1]["closed"]: fail("Encerre a rodada anterior antes de gerar outra.")
    players = [p for p in state["participants"] if p["active"]]
    if len(players)<2: fail("São necessários pelo menos dois atletas ativos.")
    if not rounds and len(players)<4: fail("O torneio precisa de pelo menos quatro atletas ativos para a fase final.")
    update_round_target(state)
    if len(rounds)>=state["round_count"]: fail("Todas as rodadas classificatórias já foram geradas.")
    rows = standings(state)
    values = {p["id"]:p["experience"] for p in players} if not rounds else {r["id"]:r["units"]*10000+r["first_bloods"] for r in rows}
    previous = Counter(frozenset((m["a"],m["b"])) for r in rounds for m in r["matches"])
    pairs, bye = pair_players(players,previous,values,{r["id"]:r["byes"] for r in rows},{r["id"]:r["fights"] for r in rows})
    rounds.append({"number": len(rounds)+1,"matches":[match(a,b) for a,b in pairs],"bye":bye,"closed":False,"published":False})


def tie_groups(state, phase):
    rows = [r for r in standings(state, phase) if r["active"]]
    grouped = {}
    for i, row in enumerate(rows): grouped.setdefault(row["units"], []).append((i,row["id"]))
    return [group for group in grouped.values() if len(group)>1 and (phase=="finals" or group[0][0]<4<=group[-1][0])]


def generate_ties(state, phase):
    key = "qualification_ties" if phase=="rounds" else "final_ties"
    if state[key]: fail("Os combates de desempate já foram gerados.")
    if not state[phase] or not all(r["closed"] for r in state[phase]): fail("Encerre os combates regulares primeiro.")
    if phase=="rounds":
        update_round_target(state)
        require_minimum_fights(state)
        if len(state[phase]) != state["round_count"]: fail("Conclua todas as rodadas classificatórias.")
    groups=tie_groups(state,phase)
    if not groups: fail("Não há empate decisivo nesta fase.")
    rounds=[]
    for group in groups:
        ids=[i for _,i in group]
        if len(ids)%2: ids.append(None)
        for n in range(len(ids)-1):
            if n>=len(rounds): rounds.append({"number":n+1,"matches":[],"bye":None,"closed":False,"published":False})
            for a,b in zip(ids[:len(ids)//2],reversed(ids[len(ids)//2:])):
                if a is not None and b is not None: rounds[n]["matches"].append(match(a,b))
            ids=[ids[0],ids[-1],*ids[1:-1]]
    state[key]=rounds


def resolved_order(state,phase):
    rows=[r for r in standings(state,phase) if r["active"]]
    groups=tie_groups(state,phase)
    if not groups: return rows
    key="qualification_ties" if phase=="rounds" else "final_ties"
    if not state[key] or not all(r["closed"] for r in state[key]): fail("Há empate decisivo. Gere e conclua os combates de desempate primeiro.")
    tie_rows={r["id"]:r for r in standings(state,key)}
    for group in groups:
        ids=[i for _,i in group]
        # Separate sporting ranking, never credits in the regular phase.
        if any(i not in tie_rows for i in ids): fail("Desempate incompleto.")
        if len({tie_rows[i]["units"] for i in ids})!=len(ids): fail("O desempate terminou empatado. A organização precisa decidir um novo combate; a publicação permanece bloqueada.")
        ordered=sorted((rows[idx] for idx,_ in group),key=lambda r:-tie_rows[r["id"]]["units"])
        for (idx,_),row in zip(group,ordered): rows[idx]=row
    return rows


def generate_finals(state):
    if state["finals"]: fail("A fase final já foi gerada.")
    update_round_target(state)
    require_minimum_fights(state)
    if not state["round_count"] or len(state["rounds"]) != state["round_count"] or not all(r["closed"] for r in state["rounds"]): fail("Conclua todas as rodadas classificatórias.")
    rows = resolved_order(state,"rounds")
    if len(rows)<4: fail("O regulamento exige quatro finalistas ativos.")
    a,b,c,d = [r["id"] for r in rows[:4]]
    state["finals"] = [{"number":i+1,"matches":[match(x,y) for x,y in pairs],"bye":None,"closed":False,"published":False} for i,pairs in enumerate([[(a,d),(b,c)],[(a,c),(b,d)],[(a,b),(c,d)]])]


def score_match(state, m, data):
    if m["confirmed"]: fail("Resultado confirmado. A edição posterior exige fluxo de revisão.")
    assaults = data["assaults"]
    seconds = [a["seconds"] for a in assaults if a.get("seconds") is not None]
    if seconds != sorted(seconds): fail("Os tempos dos assaltos devem estar em ordem crescente.")
    if sum(a["kind"] != "inconclusive" for a in assaults)>7: fail("Máximo de sete assaltos válidos.")
    scores = [0,0]; first = None
    for index, item in enumerate(assaults):
        if item["kind"] in ("none","inconclusive"):
            if item["side"] != "none": fail("Assalto sem pontuação não possui lado vencedor.")
            item["points"] = 0
        else:
            if item["side"] not in ("a","b"): fail("Selecione o lado que pontuou.")
            points = 3 if item["kind"] == "control" else state["points"][item["kind"]]
            item["points"] = points
            pos = 0 if item["side"] == "a" else 1
            scores[pos] += points
            if points and first is None: first = m[item["side"]]
        item["number"] = index+1
    if data["confirmed"] and data["outcome"] == "normal" and sum(a["kind"] != "inconclusive" for a in assaults)<7 and not data["time_expired"]: fail("Registre sete assaltos ou confirme o encerramento por tempo.")
    m.update(data)
    m.update(score_a=scores[0]-data["yellow_a"],score_b=scores[1]-data["yellow_b"],first_blood=first)


def publish_results(state):
    if not state["finals"] or not all(r["closed"] for r in state["finals"]): fail("Encerre as três rodadas finais.")
    rows=standings(state,"finals")
    if any(not r["active"] for r in rows): fail("Há finalista inativo; revise a situação antes de publicar.")
    state["final_order"] = [r["id"] for r in resolved_order(state,"finals")]
    state["completed"] = True
