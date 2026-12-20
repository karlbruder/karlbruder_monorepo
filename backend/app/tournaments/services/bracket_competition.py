"""Competition calculations for the supplied Monomachia regulation, v30.11.26."""
from collections import Counter
from datetime import datetime, timezone
from secrets import token_hex
from uuid import uuid4

from . import swiss_pairing as swiss
from .arena_allocation import allocate_round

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
                bonus_margin = abs(max(sa, 0) - max(sb, 0))
                winner["units"] += 42 + min(84, 4*bonus_margin)
            a["units"] -= 42*m.get("red_a",0); b["units"] -= 42*m.get("red_b",0)
    return sorted(rows.values(), key=lambda r: (-r["units"], -r["first_bloods"], r["id"]))


def match(a,b):
    return {"id": uuid4().hex, "a": a, "b": b, "assaults": [], "score_a": 0, "score_b": 0,
            "confirmed": False, "video": "", "outcome": "normal", "first_blood": None,
            "yellow_a": 0, "yellow_b": 0, "red_a": 0, "red_b": 0}


def update_round_target(state):
    """Use the configured count, or calculate the default before qualification."""
    rounds = state["rounds"]
    if state["completed"] or state["finals"] or state.get("qualification_ties"):
        return
    if rounds and state.get("round_count") is not None:
        return
    configured = state.get("configured_round_count")
    if configured is not None:
        state["round_count"] = configured
        return
    size = (state.get("qualification_field_size", len(state["participants"])) if rounds
            else sum(bool(person["active"]) for person in state["participants"]))
    if size < 2:
        state["round_count"] = None
        return
    state["round_count"] = max((size - 1).bit_length(), len(rounds))


class PairingAuthorizationRequired(CompetitionError):
    pass


def pairing_context(state, seed):
    players = [p for p in state["participants"] if p["active"]]
    if len(players) < 2:
        fail("São necessários pelo menos dois atletas ativos.")
    if not state["rounds"] and len(players) < 4:
        fail("O torneio precisa de pelo menos quatro atletas ativos para a fase final.")
    previous = Counter(frozenset((m["a"], m["b"])) for r in state["rounds"] for m in r["matches"])
    return swiss.build_context(players, standings(state), previous,
                               state["round_count"] - len(state["rounds"]),
                               not state["rounds"], seed)


def choose_pairing(ctx, allow_rematches, actor, manual=None, reserve=None):
    if allow_rematches and not actor:
        fail("A autorização de revanches exige identificação do organizador.")
    try:
        current, certificate, method, strict = swiss.choose(
            ctx, reserve, allow_rematches=allow_rematches, manual=manual)
    except swiss.AuthorizationRequired as exc:
        raise PairingAuthorizationRequired(str(exc)) from exc
    except swiss.PairingError as exc:
        raise CompetitionError(str(exc)) from exc
    info = swiss.audit(ctx, current, method, strict, actor, allow_rematches)
    info["created_at"] = datetime.now(timezone.utc).isoformat()
    info["created_by"] = actor
    info["certificate"] = [swiss.decode(r) for r in certificate]
    # Store the certificate for future use, never as published future fixtures.
    plan = [swiss.decode(r) for r in certificate[1:]] if strict else []
    return swiss.decode(current), plan, info


def generate_round(state, *, allow_rematches=False, actor=None, seed=None, arenas=None):
    if state["completed"] or state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
        fail("A classificatória já terminou.")
    rounds = state["rounds"]
    if rounds and not rounds[-1]["closed"]:
        fail("Encerre a rodada anterior antes de gerar outra.")
    working = {**state}
    update_round_target(working)
    if not working["round_count"] or len(rounds) >= working["round_count"]:
        fail("Todas as rodadas classificatórias já foram geradas.")
    ctx = pairing_context(working, seed or token_hex(16))
    chosen, plan, info = choose_pairing(ctx, allow_rematches, actor,
                                        reserve=state.get("swiss_plan"))
    draft = {"number": len(rounds)+1, "matches": [match(a,b) for a,b in chosen["pairs"]],
             "bye": chosen["bye"], "closed": False, "published": False, "pairing": info}
    allocate_round(draft, state["participants"], arenas)
    rounds.append(draft)
    if len(rounds) == 1:
        state["qualification_field_size"] = len(ctx["ids"])
    state["round_count"] = working["round_count"]
    state["swiss_plan"] = plan


def finish_qualification_early(state, *, confirmed, actor):
    if not confirmed:
        fail("Confirme o encerramento antecipado da classificatória.")
    if state["completed"] or state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
        fail("A classificatória já terminou.")
    rounds = state["rounds"]
    if not rounds or not all(round_["closed"] for round_ in rounds):
        fail("Encerre a rodada atual antes de encerrar a classificatória.")
    update_round_target(state)
    if not state["round_count"] or len(rounds) >= state["round_count"]:
        fail("A classificatória já completou as rodadas previstas.")
    state["qualification_early_finish"] = {
        "actor": actor, "at": datetime.now(timezone.utc).isoformat(),
        "completed_rounds": len(rounds), "planned_rounds": state["round_count"],
    }
    state.pop("swiss_plan", None)


def qualification_complete(state):
    return bool(state["rounds"]) and all(round_["closed"] for round_ in state["rounds"]) and (
        bool(state.get("qualification_early_finish")) or len(state["rounds"]) == state["round_count"]
    )


def edit_pairing(state, round_number, pairs, bye, *, allow_rematches=False, actor=None):
    rounds = state["rounds"]
    if not rounds or rounds[-1]["number"] != round_number:
        fail("Apenas o último rascunho classificatório pode ser alterado.")
    draft = rounds[-1]
    if draft["published"] or draft["closed"] or any(m["confirmed"] or m["assaults"] or m.get("video") for m in draft["matches"]):
        fail("Somente um rascunho sem resultados ou vídeos pode ser alterado.")
    if not actor:
        fail("Identifique o organizador responsável pela revisão.")
    prior = {**state, "rounds": rounds[:-1]}
    update_round_target(prior)
    old_info = draft.get("pairing", {})
    ctx = pairing_context(prior, old_info.get("seed") or token_hex(16))
    current = swiss.encode(pairs, bye)
    old_pairs = {"pairs": [[m["a"],m["b"]] for m in draft["matches"]], "bye": draft["bye"]}
    reserve = [old_pairs, *state.get("swiss_plan", [])]
    chosen, plan, info = choose_pairing(ctx, allow_rematches, actor, current, reserve)
    # Keep original generation and append an audit entry for every manual edit.
    info["original"] = old_info.get("original", {k:v for k,v in old_info.items() if k != "edits"} or {"generated":old_pairs,"method":"legacy"})
    info["edits"] = [*old_info.get("edits", []), {"actor": actor, "at": info["created_at"], "before": old_pairs,
                    "after": chosen, "method": info["method"], "authorized_by": info["authorized_by"],
                    "strict_future": info["strict_future"], "certificate":info["certificate"]}]
    unchanged = {swiss.edge(m["a"],m["b"]):m for m in draft["matches"]}
    draft["matches"] = [unchanged.get(swiss.edge(a,b)) or match(a,b) for a,b in chosen["pairs"]]
    allocate_round(draft, state["participants"], draft.get("arenas"))
    draft["bye"] = chosen["bye"]
    draft["pairing"] = info
    state["round_count"] = prior["round_count"]
    state["swiss_plan"] = plan


def validate_pairing_publication(state, draft):
    if draft.get("published"):
        return
    info = draft.get("pairing")
    if not info:
        fail("Rascunho antigo: revise e salve os pareamentos antes de publicar.")
    prior = {**state, "rounds": state["rounds"][:-1]}
    ctx = pairing_context(prior, info["seed"])
    current = swiss.encode([(m["a"],m["b"]) for m in draft["matches"]], draft["bye"])
    if not swiss.validate_round(ctx, current, info["strict_future"]):
        fail("O pareamento deixou de ser válido. Revise o rascunho.")
    if info["strict_future"]:
        plan = [current] + [swiss.encode(r["pairs"], r["bye"]) for r in state.get("swiss_plan", [])]
        if not swiss.validate_plan(ctx, plan):
            fail("A viabilidade das próximas rodadas deixou de ser válida. Revise o rascunho.")
    elif not info.get("authorized_by"):
        fail("A exceção de revanches não foi autorizada.")


def tie_groups(state, phase):
    rows = [r for r in standings(state, phase) if r["active"]]
    grouped = {}
    for i, row in enumerate(rows): grouped.setdefault(row["units"], []).append((i,row["id"]))
    return [group for group in grouped.values() if len(group)>1 and (phase=="finals" or group[0][0]<4<=group[-1][0])]


def generate_ties(state, phase, *, arenas=None):
    key = "qualification_ties" if phase=="rounds" else "final_ties"
    if state[key]: fail("Os combates de desempate já foram gerados.")
    if not state[phase] or not all(r["closed"] for r in state[phase]): fail("Encerre os combates regulares primeiro.")
    if phase=="rounds":
        update_round_target(state)
        if not qualification_complete(state): fail("Conclua todas as rodadas classificatórias.")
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
    for draft in rounds:
        allocate_round(draft, state["participants"], arenas)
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


def generate_finals(state, *, arenas=None):
    if state["finals"]: fail("A fase final já foi gerada.")
    update_round_target(state)
    if not qualification_complete(state): fail("Conclua todas as rodadas classificatórias.")
    rows = resolved_order(state,"rounds")
    if len(rows)<4: fail("O regulamento exige quatro finalistas ativos.")
    a,b,c,d = [r["id"] for r in rows[:4]]
    state["finals"] = [{"number":i+1,"matches":[match(x,y) for x,y in pairs],"bye":None,"closed":False,"published":False} for i,pairs in enumerate([[(a,d),(b,c)],[(a,c),(b,d)],[(a,b),(c,d)]])]
    for draft in state["finals"]:
        allocate_round(draft, state["participants"], arenas)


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
