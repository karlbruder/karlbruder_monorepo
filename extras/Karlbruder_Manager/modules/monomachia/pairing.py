"""
Monomachia - motor de pareamento suíço.

Problema: dado o ranking acumulado até a rodada X-1, formar TODOS os pares da
rodada X (e o bye, se o número de atletas for ímpar) de modo que, em ordem
hierárquica (um critério superior nunca é sacrificado para melhorar vários
inferiores):

  1. nenhuma revanche                         (restrição rígida)
  2. nenhum atleta com 2º bye                 (restrição rígida, relaxada só se inevitável)
  3. todos pareados                           (matching perfeito)
  4. mínimo de confrontos da mesma escola     (preferência forte; nunca bloqueia)
  5. mínima diferença de pontuação
  6. mínima distância no ranking
  7. mínima diferença de first bloods
  8. desempate aleatório reprodutível (seed)

Isto é um matching perfeito de custo mínimo. Resolve de forma global o problema
descrito pelo mentor: "o último par não fecha, então volta e refaz os anteriores".
Com networkx usa o algoritmo blossom (ótimo e rápido); sem networkx cai num
branch-and-bound com limite de tempo (sinaliza quando não pôde provar otimalidade).

O módulo é puro: não conhece Qt, nem o modelo do torneio.
"""
from __future__ import annotations

import random
import time
from dataclasses import dataclass, field
from fractions import Fraction

from .rules import mesma_escola, BRANCO, NEGRO

try:  # dependência opcional (recomendada)
    import networkx as nx
except Exception:  # pragma: no cover - depende do ambiente
    nx = None


@dataclass
class Competidor:
    id: str
    escola: str
    pontos: Fraction
    fb: int
    ordem_desempate: int          # sorteio auditável (menor = melhor colocado no empate)
    byes: int = 0
    oponentes: frozenset = frozenset()
    brancas: int = 0
    negras: int = 0
    posicao: int = 0              # preenchido por ordenar()


@dataclass
class ConfigPareamento:
    escola_primeiro: bool = True          # False: aproximar pontuação antes de evitar escola
    permitir_revanche: bool = False       # só após decisão explícita do organizador
    bye_politica: str = "sorteio"         # "sorteio" | "menor_pontuacao"
    seed: int = 0
    limite_bb_s: float = 4.0              # tempo do fallback branch-and-bound
    usar_networkx: bool = True


@dataclass
class ResultadoPareamento:
    ok: bool
    pares: list = field(default_factory=list)      # [(id_branco, id_negro)] ordenados por mesa
    bye: str | None = None
    erro: str | None = None
    diagnostico: dict = field(default_factory=dict)


# --------------------------------------------------------------------------
def ordenar(competidores: list[Competidor]) -> list[Competidor]:
    """Ordem de pareamento: pontos (desc), first bloods (desc), sorteio (asc)."""
    ordem = sorted(competidores, key=lambda c: (-c.pontos, -c.fb, c.ordem_desempate, c.id))
    for i, c in enumerate(ordem):
        c.posicao = i
    return ordem


def _ja_lutaram(a: Competidor, b: Competidor) -> bool:
    return b.id in a.oponentes or a.id in b.oponentes


# --------------------------------------------------------------------------
# Custo hierárquico
# --------------------------------------------------------------------------
class _Custos:
    """Constrói a matriz de custo inteira, com multiplicadores lexicográficos."""

    def __init__(self, comp: list[Competidor], cfg: ConfigPareamento, rng: random.Random):
        self.comp = comp
        self.n = len(comp)
        pares = max(1, self.n // 2)
        pts = [c.pontos for c in comp]
        fbs = [c.fb for c in comp]
        max_pts = int((max(pts) - min(pts)) * 1000) + 1 if comp else 1
        max_fb = (max(fbs) - min(fbs)) + 1 if comp else 1
        self.jitter_max = 997
        por_par = {
            "revanche": 1, "escola": 1, "pontos": max_pts,
            "posicao": max(1, self.n), "fb": max_fb, "jitter": self.jitter_max,
        }
        niveis = (["revanche", "escola", "pontos", "posicao", "fb", "jitter"]
                  if cfg.escola_primeiro else
                  ["revanche", "pontos", "escola", "posicao", "fb", "jitter"])
        self.mult = {}
        m = 1
        for nivel in reversed(niveis):
            self.mult[nivel] = m
            m *= pares * por_par[nivel] + 1
        self.big = m
        self.cfg = cfg
        self.rng = rng
        self._cache: dict = {}

    def custo(self, i: int, j: int) -> int | None:
        """None = par proibido."""
        if i > j:
            i, j = j, i
        k = (i, j)
        if k in self._cache:
            return self._cache[k]
        a, b = self.comp[i], self.comp[j]
        rematch = _ja_lutaram(a, b)
        if rematch and not self.cfg.permitir_revanche:
            self._cache[k] = None
            return None
        c = 0
        if rematch:
            c += self.mult["revanche"]
        if mesma_escola(a.escola, b.escola):
            c += self.mult["escola"]
        c += int(abs(a.pontos - b.pontos) * 1000) * self.mult["pontos"]
        c += abs(a.posicao - b.posicao) * self.mult["posicao"]
        c += abs(a.fb - b.fb) * self.mult["fb"]
        c += self.rng.randrange(self.jitter_max) * self.mult["jitter"]
        self._cache[k] = c
        return c


# --------------------------------------------------------------------------
# Resolvedores
# --------------------------------------------------------------------------
def _resolver_blossom(custos: _Custos):
    n = custos.n
    G = nx.Graph()
    G.add_nodes_from(range(n))
    for i in range(n):
        for j in range(i + 1, n):
            c = custos.custo(i, j)
            if c is not None:
                G.add_edge(i, j, weight=custos.big - c)
    M = nx.max_weight_matching(G, maxcardinality=True)
    pares = sorted((min(a, b), max(a, b)) for a, b in M)
    return pares, True


class _Tempo(Exception):
    pass


def _resolver_bb(custos: _Custos, limite_s: float):
    """Branch-and-bound (fallback). Retorna (pares|None, exato)."""
    n = custos.n
    viz = {i: [] for i in range(n)}
    for i in range(n):
        for j in range(i + 1, n):
            c = custos.custo(i, j)
            if c is not None:
                viz[i].append((c, j))
                viz[j].append((c, i))
    for i in viz:
        viz[i].sort()
    melhor = {"pares": None, "custo": None}
    limite = time.monotonic() + limite_s

    def rec(restantes: frozenset, atual: list, custo: int):
        if time.monotonic() > limite:
            raise _Tempo
        if not restantes:
            if melhor["custo"] is None or custo < melhor["custo"]:
                melhor["pares"], melhor["custo"] = list(atual), custo
            return
        # limite inferior: soma do menor custo disponível de cada nó / 2
        lb = 0
        escolhido, menor_grau = None, 10 ** 9
        for v in restantes:
            opcoes = [c for c, u in viz[v] if u in restantes]
            if not opcoes:
                return  # beco sem saída: volta (backtracking)
            lb += opcoes[0]
            if len(opcoes) < menor_grau:
                menor_grau, escolhido = len(opcoes), v
        if melhor["custo"] is not None and custo + lb // 2 >= melhor["custo"]:
            return
        v = escolhido
        for c, u in viz[v]:
            if u in restantes:
                atual.append((min(u, v), max(u, v)))
                rec(restantes - {u, v}, atual, custo + c)
                atual.pop()

    exato = True
    try:
        rec(frozenset(range(n)), [], 0)
    except _Tempo:
        exato = False
    pares = sorted(melhor["pares"]) if melhor["pares"] else None
    return pares, exato


def _parear_subconjunto(comp: list[Competidor], cfg: ConfigPareamento, rng: random.Random):
    """Pareia um conjunto par de competidores. Retorna (pares_idx|None, exato, algoritmo, custos)."""
    if not comp:
        return [], True, "-", None
    comp = ordenar(list(comp))
    custos = _Custos(comp, cfg, rng)
    if nx is not None and cfg.usar_networkx:
        pares, exato = _resolver_blossom(custos)
        algoritmo = "blossom (ótimo)"
    else:
        pares, exato = _resolver_bb(custos, cfg.limite_bb_s)
        algoritmo = "branch-and-bound" + ("" if exato else " (tempo esgotado: melhor encontrado)")
    if pares is None or len(pares) * 2 != len(comp):
        return None, exato, algoritmo, custos
    return pares, exato, algoritmo, custos


# --------------------------------------------------------------------------
# Bye
# --------------------------------------------------------------------------
def _candidatos_bye(comp: list[Competidor], politica: str, rng: random.Random):
    """Ordem de tentativa do bye. Retorna (lista, excecao_segundo_bye)."""
    sem_bye = [c for c in comp if c.byes == 0]
    excecao = False
    pool = sem_bye
    if not pool:
        menor = min(c.byes for c in comp)
        pool = [c for c in comp if c.byes == menor]
        excecao = True
    pool = list(pool)
    if politica == "menor_pontuacao":
        rng.shuffle(pool)
        pool.sort(key=lambda c: (c.pontos, c.fb))
    else:
        rng.shuffle(pool)
    return pool, excecao


# --------------------------------------------------------------------------
# API principal
# --------------------------------------------------------------------------
def parear(competidores: list[Competidor], cfg: ConfigPareamento) -> ResultadoPareamento:
    comp = ordenar(list(competidores))
    n = len(comp)
    if n < 2:
        return ResultadoPareamento(False, erro="São necessários ao menos 2 atletas ativos.")

    rng = random.Random(cfg.seed)
    diag = {"atletas": n, "seed": cfg.seed, "tentativas_bye": 0,
            "excecao_segundo_bye": False, "revanches": 0}
    bye_escolhido: Competidor | None = None
    pares_idx = None
    restantes = comp
    algoritmo, exato = "-", True

    if n % 2 == 0:
        pares_idx, exato, algoritmo, custos = _parear_subconjunto(comp, cfg, rng)
        restantes = comp
    else:
        candidatos, excecao = _candidatos_bye(comp, cfg.bye_politica, rng)
        diag["excecao_segundo_bye"] = excecao
        for cand in candidatos:
            diag["tentativas_bye"] += 1
            restantes = [c for c in comp if c.id != cand.id]
            pares_idx, exato, algoritmo, custos = _parear_subconjunto(restantes, cfg, rng)
            if pares_idx is not None:
                bye_escolhido = cand
                break
        # se todos os candidatos sem bye falham e ainda há quem já tem bye, tenta os demais
        if pares_idx is None and not excecao:
            ja_tem = [c for c in comp if c.byes > 0]
            for cand in sorted(ja_tem, key=lambda c: (c.byes, c.pontos)):
                diag["tentativas_bye"] += 1
                restantes = [c for c in comp if c.id != cand.id]
                pares_idx, exato, algoritmo, custos = _parear_subconjunto(restantes, cfg, rng)
                if pares_idx is not None:
                    bye_escolhido = cand
                    diag["excecao_segundo_bye"] = True
                    break

    diag["algoritmo"] = algoritmo
    diag["otimo_comprovado"] = bool(exato)

    if pares_idx is None:
        diag["sem_opcoes"] = _atletas_sem_opcao(comp, cfg)
        msg = ("Não existe pareamento completo sem repetir adversários. "
               "Revise atletas ativos / número de rodadas, ou autorize uma exceção de revanche.")
        return ResultadoPareamento(False, erro=msg, diagnostico=diag)

    ordenados = sorted(restantes, key=lambda c: c.posicao)
    ordenados = ordenar(list(ordenados))  # recalcula posicao relativa ao subconjunto
    pares = []
    for i, j in pares_idx:
        a, b = ordenados[i], ordenados[j]
        if _ja_lutaram(a, b):
            diag["revanches"] += 1
        branco, negro = _definir_lados(a, b, rng)
        pares.append((branco, negro))
    pares.sort(key=lambda p: min(p[0].posicao, p[1].posicao))

    diag["mesma_escola"] = sum(1 for a, b in pares if mesma_escola(a.escola, b.escola))
    diag["max_dif_pontos"] = float(max((abs(a.pontos - b.pontos) for a, b in pares), default=0))
    diag["pares"] = len(pares)
    return ResultadoPareamento(
        True,
        pares=[(a.id, b.id) for a, b in pares],
        bye=bye_escolhido.id if bye_escolhido else None,
        diagnostico=diag,
    )


def _definir_lados(a: Competidor, b: Competidor, rng: random.Random):
    """Equilibra brancas/negras: quem tem menos brancas (saldo) fica com o branco."""
    sa, sb = a.brancas - a.negras, b.brancas - b.negras
    if sa < sb:
        return a, b
    if sb < sa:
        return b, a
    return (a, b) if rng.random() < 0.5 else (b, a)


def _atletas_sem_opcao(comp: list[Competidor], cfg: ConfigPareamento) -> list[str]:
    """Atletas que já enfrentaram todos os outros ativos (explica o impasse)."""
    sem = []
    for a in comp:
        livres = [b for b in comp if b.id != a.id and not _ja_lutaram(a, b)]
        if not livres:
            sem.append(a.id)
    return sem
