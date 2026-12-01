"""
Monomachia - modelo e lógica do torneio (sem dependência de Qt).

Entidades: Atleta, Luta (com Assaltos e Avisos), Fase, Resolucao, Torneio.
Tudo que é esportivo (placar, first blood, ranking) é DERIVADO dos assaltos
confirmados, nunca digitado direto. Alterações relevantes ficam na auditoria.
"""
from __future__ import annotations

import itertools
import random
import time
from dataclasses import dataclass, field, asdict
from datetime import datetime
from fractions import Fraction

from . import pairing
from .rules import (
    Regras, RegraErro, TAGS, BRANCO, NEGRO, LADOS,
    EXTREMIDADE, PROFUNDO, CONTROLE, SEM_PONTUACAO, INCONCLUSIVO, RINGOUT,
    TIPOS_ASSALTO, PONTOS_TIPO, ROTULO_TIPO_CURTO,
    ST_RASCUNHO, ST_AGENDADA, ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO,
    ST_FINALIZADA, ST_CANCELADA,
    ATIVO, INATIVO, DESQUALIFICADO,
    rodadas_necessarias, hoplitai_elegivel, mesma_escola, chave_escola,
    normalizar_texto, fmt_fracao,
)

TIPOS_QUE_PONTUAM = (EXTREMIDADE, PROFUNDO, CONTROLE)
ST_ABERTAS = (ST_AGENDADA, ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO)

NOMES_TESTE = [
    "Aquiles", "Heitor", "Ájax", "Leônidas", "Perseu", "Teseu", "Odisseu", "Menelau",
    "Páris", "Pátroclo", "Diomedes", "Nestor", "Eneias", "Jasão", "Orfeu", "Belerofonte",
    "Atalanta", "Pentesileia", "Hipólita", "Cassandra", "Andrômaca", "Penélope", "Helena",
    "Ariadne", "Medeia", "Antígona", "Electra", "Ifigênia", "Calisto", "Dafne", "Hércules",
    "Ulisses", "Télamon", "Agamenon", "Príamo", "Hécuba", "Cadmo", "Édipo", "Tirésias",
    "Laerte", "Telêmaco", "Mérope", "Alcmena", "Anfitrião", "Peleu", "Tétis", "Níobe",
    "Ixíon", "Sísifo", "Tântalo", "Pélops", "Minos", "Dédalo", "Ícaro", "Fineu", "Midas",
    "Cíniras", "Erecteu", "Cécrops", "Pandora", "Epimeteu", "Prometeu", "Evandro", "Pirro",
]
POLEIS_TESTE = [
    "Atenas", "Esparta", "Corinto", "Tebas", "Delfos", "Rodes", "Mileto", "Argos",
    "Samos", "Olímpia", "Éfeso", "Siracusa",
]


def _agora() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ==========================================================================
# Dataclasses
# ==========================================================================
@dataclass
class Atleta:
    id: str
    nome: str
    escola: str = ""
    tags: list = field(default_factory=list)
    idade35: bool = False
    filhos: bool = False
    clt: bool = False
    status: str = ATIVO
    origem: str = "manual"          # manual | teste | site
    sorteio: int = 0                # ordem sorteada (desempate técnico e auditável)
    observacao: str = ""
    criado_em: str = ""


@dataclass
class Assalto:
    seq: int
    lado: str                       # branco | negro | nenhum
    tipo: str
    status: str = "confirmado"      # confirmado | anulado
    tempo_ms: int = 0               # instante do combate (relógio decorrido)
    registrado_em: str = ""
    revisao: bool = False           # lançado depois do fim, sem conceder tempo extra
    nota: str = ""


@dataclass
class Aviso:
    id: int
    lado: str                       # branco | negro
    tipo: str = "advertencia"       # advertencia | penalidade (sem efeito automático)
    seq: int | None = None
    motivo: str = ""
    status: str = "ativo"           # ativo | anulado
    registrado_em: str = ""


@dataclass
class Luta:
    id: str
    fase_id: str
    rodada: int
    ordem: int
    mesa: str
    branco: str | None
    negro: str | None
    status: str = ST_RASCUNHO
    bye: bool = False
    restante_ms: int = 120000
    assaltos: list = field(default_factory=list)
    avisos: list = field(default_factory=list)
    motivo_fim: str | None = None   # tempo | assaltos | manual | wo
    resultado: dict | None = None
    wo: dict | None = None
    revisao: int = 0
    cancelamento: str = ""
    rev: int = 0                    # versão para sincronização entre PCs (Central x Arenas)
    # apenas em memória; nunca persistidos
    rodando_desde: float | None = field(default=None, repr=False, compare=False)   # relógio monotônico
    dono_remoto: str | None = field(default=None, repr=False, compare=False)       # arena que está operando

    def lado_do(self, atleta_id: str) -> str | None:
        if atleta_id == self.branco:
            return BRANCO
        if atleta_id == self.negro:
            return NEGRO
        return None

    def atleta_do_lado(self, lado: str) -> str | None:
        return self.branco if lado == BRANCO else self.negro

    def to_dict(self) -> dict:
        d = asdict(self)
        d.pop("rodando_desde", None)
        d.pop("dono_remoto", None)
        return d

    @classmethod
    def from_dict(cls, d: dict, vivo: bool = False) -> "Luta":
        """vivo=False: recuperação de queda (luta correndo volta PAUSADA).
        vivo=True: réplica de rede, mantém 'em andamento' (o relógio é armado por Torneio.from_dict)."""
        d = dict(d)
        d.pop("rodando_desde", None)
        d.pop("dono_remoto", None)
        d["assaltos"] = [Assalto(**a) for a in d.get("assaltos", [])]
        d["avisos"] = [Aviso(**a) for a in d.get("avisos", [])]
        l = cls(**d)
        if l.status == ST_ANDAMENTO and not vivo:
            l.status = ST_PAUSADA
        return l


@dataclass
class Fase:
    id: str
    tipo: str                       # suico | round_robin | desempate
    nome: str
    lutas: list = field(default_factory=list)
    publicadas: list = field(default_factory=list)   # números de rodada publicados
    atletas_ids: list = field(default_factory=list)  # final / desempate
    contexto: str = ""              # desempate: de que classificação decorre
    motivo: str = ""
    status: str = "em_andamento"    # em_andamento | concluida
    rodadas_total: int = 0          # fixado na publicação da 1ª rodada
    seeds: dict = field(default_factory=dict)
    diagnosticos: dict = field(default_factory=dict)
    criada_em: str = ""

    def to_dict(self) -> dict:
        d = asdict(self)
        d["lutas"] = [l.to_dict() for l in self.lutas]
        return d

    @classmethod
    def from_dict(cls, d: dict, vivo: bool = False) -> "Fase":
        d = dict(d)
        d["lutas"] = [Luta.from_dict(x, vivo) for x in d.get("lutas", [])]
        return cls(**d)


@dataclass
class Resolucao:
    id: int
    contexto: str                   # principal | final | tag:<nome>
    atletas_ids: list
    ordem_ids: list
    fonte: str                      # manual | desempate:<fase>
    motivo: str = ""
    criado_em: str = ""


@dataclass
class Linha:
    atleta_id: str
    pos: int = 0
    pontos: Fraction = Fraction(0)
    fb: int = 0
    v: int = 0
    e: int = 0
    d: int = 0
    byes: int = 0
    jogos: int = 0
    pro: int = 0
    contra: int = 0
    brancas: int = 0
    negras: int = 0
    oponentes: set = field(default_factory=set)
    empate: bool = False
    empate_resolvido: bool = False


# ==========================================================================
# Torneio
# ==========================================================================
class Torneio:
    VERSAO_DADOS = 1

    def __init__(self, nome: str = "Monomachia", relogio=None):
        self.nome = nome
        self.regras = Regras()
        self.atletas: list[Atleta] = []
        self.fases: list[Fase] = []
        self.resolucoes: list[Resolucao] = []
        self.auditoria: list[dict] = []
        self.criado_em = _agora()
        self.principal_encerrada_manual = False
        self._contador_atleta = 0
        self._contador_resolucao = 0
        self._contador_desempate = 0
        self._relogio = relogio or time.monotonic
        # --- rede (duas arenas) ---------------------------------------------------
        self.mesa_propria: str | None = None   # arena: só esta mesa é operada (e "tickada") aqui
        self.on_audit = None                   # callback(entry) para enviar a auditoria ao Central

    # ------------------------------------------------------------------
    # Persistência
    # ------------------------------------------------------------------
    def to_dict(self, sync: bool = False) -> dict:
        """sync=True: para a rede. Lutas correndo levam o tempo RESTANTE ATUAL (não a âncora)."""
        d = self._to_dict_base()
        if sync:
            vivas = {l.id: self.restante_ms(l) for l in self.todas_lutas() if l.status == ST_ANDAMENTO}
            for f in d["fases"]:
                for ld in f["lutas"]:
                    if ld["id"] in vivas:
                        ld["restante_ms"] = vivas[ld["id"]]
        return d

    def _to_dict_base(self) -> dict:
        return {
            "versao_dados": self.VERSAO_DADOS,
            "nome": self.nome,
            "criado_em": self.criado_em,
            "regras": self.regras.to_dict(),
            "atletas": [asdict(a) for a in self.atletas],
            "fases": [f.to_dict() for f in self.fases],
            "resolucoes": [asdict(r) for r in self.resolucoes],
            "auditoria": list(self.auditoria),
            "principal_encerrada_manual": self.principal_encerrada_manual,
            "contadores": [self._contador_atleta, self._contador_resolucao, self._contador_desempate],
        }

    @classmethod
    def from_dict(cls, d: dict, relogio=None, vivo: bool = False) -> "Torneio":
        t = cls(d.get("nome", "Monomachia"), relogio=relogio)
        t.criado_em = d.get("criado_em", t.criado_em)
        t.regras = Regras.from_dict(d.get("regras"))
        t.atletas = [Atleta(**a) for a in d.get("atletas", [])]
        t.fases = [Fase.from_dict(f, vivo) for f in d.get("fases", [])]
        t.resolucoes = [Resolucao(**r) for r in d.get("resolucoes", [])]
        t.auditoria = list(d.get("auditoria", []))
        t.principal_encerrada_manual = bool(d.get("principal_encerrada_manual", False))
        c = d.get("contadores") or [0, 0, 0]
        t._contador_atleta = max(c[0], len(t.atletas))
        t._contador_resolucao = max(c[1], len(t.resolucoes))
        t._contador_desempate = max(c[2], sum(1 for f in t.fases if f.tipo == "desempate"))
        if vivo:                                 # réplica de rede: rearma o relógio das lutas correndo
            for l in t.todas_lutas():
                if l.status == ST_ANDAMENTO:
                    l.rodando_desde = t._relogio()
        return t

    def _audit(self, acao: str, alvo: str = "", detalhe: str = "", motivo: str = ""):
        entrada = {"ts": _agora(), "acao": acao, "alvo": alvo, "detalhe": detalhe, "motivo": motivo}
        if self.mesa_propria:
            entrada["arena"] = self.mesa_propria
        self.auditoria.append(entrada)
        if self.on_audit:
            self.on_audit(entrada)

    # ------------------------------------------------------------------
    # Atletas
    # ------------------------------------------------------------------
    def atleta(self, aid: str | None) -> Atleta | None:
        for a in self.atletas:
            if a.id == aid:
                return a
        return None

    def nome_atleta(self, aid: str | None, vazio: str = "—") -> str:
        a = self.atleta(aid)
        return a.nome if a else vazio

    def ativos(self) -> list[Atleta]:
        return [a for a in self.atletas if a.status == ATIVO]

    def escolas(self) -> list[str]:
        vistas = {}
        for a in self.atletas:
            k = chave_escola(a.escola)
            if k and k not in vistas:
                vistas[k] = a.escola.strip()
        return sorted(vistas.values(), key=normalizar_texto)

    def nomes_duplicados(self, nome: str, ignorar_id: str | None = None) -> list[Atleta]:
        k = normalizar_texto(nome)
        return [a for a in self.atletas if a.id != ignorar_id and normalizar_texto(a.nome) == k]

    def tags_efetivas(self, a: Atleta) -> list[str]:
        tags = [t for t in a.tags if t in TAGS]
        if "Hoplitai" in tags and not hoplitai_elegivel(a.idade35, a.filhos, a.clt):
            tags.remove("Hoplitai")
        return tags

    def adicionar_atleta(self, nome: str, escola: str = "", tags=(), idade35=False,
                         filhos=False, clt=False, origem: str = "manual") -> Atleta:
        nome = (nome or "").strip()
        if not nome:
            raise RegraErro("O nome do atleta é obrigatório.")
        self._contador_atleta += 1
        a = Atleta(id=f"A{self._contador_atleta:03d}", nome=nome, escola=(escola or "").strip(),
                   tags=[t for t in tags if t in TAGS], idade35=bool(idade35),
                   filhos=bool(filhos), clt=bool(clt), origem=origem, criado_em=_agora())
        a.sorteio = self._contador_atleta
        self.atletas.append(a)
        self._audit("atleta_adicionado", a.id, f"{a.nome} ({a.escola or 'sem escola'})")
        return a

    def atualizar_atleta(self, aid: str, **campos) -> Atleta:
        a = self.atleta(aid)
        if not a:
            raise RegraErro("Atleta não encontrado.")
        antes = asdict(a)
        for k, v in campos.items():
            if k == "nome":
                v = (v or "").strip()
                if not v:
                    raise RegraErro("O nome do atleta é obrigatório.")
            if k == "escola":
                v = (v or "").strip()
            if k == "tags":
                v = [t for t in v if t in TAGS]
            if hasattr(a, k) and k not in ("id", "criado_em"):
                setattr(a, k, v)
        depois = asdict(a)
        mudou = {k: (antes[k], depois[k]) for k in antes if antes[k] != depois[k]}
        if mudou:
            self._audit("atleta_editado", aid, str(mudou))
        return a

    def tem_historico(self, aid: str) -> bool:
        return any(aid in (l.branco, l.negro) for l in self.todas_lutas())

    def remover_atleta(self, aid: str):
        if self.tem_historico(aid):
            raise RegraErro("O atleta já está em rodadas/lutas. Marque como inativo ou desqualificado "
                            "para preservar o histórico.")
        a = self.atleta(aid)
        if a:
            self.atletas = [x for x in self.atletas if x.id != aid]
            self._audit("atleta_removido", aid, a.nome)

    def alterar_status(self, aid: str, status: str, motivo: str = "") -> list[str]:
        """Retorna ids de lutas em aberto do atleta (a organização decide: W.O. ou cancelar)."""
        a = self.atleta(aid)
        if not a:
            raise RegraErro("Atleta não encontrado.")
        if status not in (ATIVO, INATIVO, DESQUALIFICADO):
            raise RegraErro("Situação inválida.")
        antes = a.status
        a.status = status
        self._audit("atleta_status", aid, f"{antes} -> {status}", motivo)
        return [l.id for l in self.todas_lutas()
                if aid in (l.branco, l.negro) and l.status in ST_ABERTAS]

    def importar_lote(self, linhas: list[dict]) -> dict:
        """Cadastro em lote. Idempotente por (nome, escola): reimportar não duplica."""
        res = {"criados": 0, "inalterados": 0, "avisos": []}
        existentes = {(normalizar_texto(a.nome), chave_escola(a.escola)) for a in self.atletas}
        for lin in linhas:
            nome = (lin.get("nome") or "").strip()
            if not nome:
                continue
            escola = (lin.get("escola") or "").strip()
            chave = (normalizar_texto(nome), chave_escola(escola))
            if chave in existentes:
                res["inalterados"] += 1
                continue
            if self.nomes_duplicados(nome):
                res["avisos"].append(f"Homônimo: {nome} (escolas diferentes)")
            tags = lin.get("tags") or []
            if isinstance(tags, str):
                tags = [t.strip() for t in tags.replace(";", ",").split(",") if t.strip()]
            tags = [t for t in (self._casar_tag(x) for x in tags) if t]
            self.adicionar_atleta(nome, escola, tags, _bool(lin.get("idade35")),
                                  _bool(lin.get("filhos")), _bool(lin.get("clt")),
                                  origem=lin.get("origem", "manual"))
            existentes.add(chave)
            res["criados"] += 1
        return res

    @staticmethod
    def _casar_tag(txt: str) -> str | None:
        k = normalizar_texto(txt)
        for t in TAGS:
            if normalizar_texto(t) == k:
                return t
        return None

    def gerar_testes(self, n: int = 60, seed: int | None = None) -> int:
        rng = random.Random(seed)
        nomes = NOMES_TESTE[:]
        rng.shuffle(nomes)
        criados = 0
        for i in range(int(n)):
            base = nomes[i % len(nomes)]
            nome = base if i < len(nomes) else f"{base} {i // len(nomes) + 1}"
            escola = POLEIS_TESTE[rng.randrange(len(POLEIS_TESTE))]
            tags = [t for t in TAGS[:4] if rng.random() < 0.18]
            idade35, filhos, clt = rng.random() < .3, rng.random() < .3, rng.random() < .4
            if hoplitai_elegivel(idade35, filhos, clt) and rng.random() < .8:
                tags.append("Hoplitai")
            self.adicionar_atleta(nome, escola, tags, idade35, filhos, clt, origem="teste")
            criados += 1
        self._audit("testes_gerados", "", f"{criados} atletas fictícios")
        return criados

    def remover_testes(self) -> int:
        removiveis = [a for a in self.atletas if a.origem == "teste" and not self.tem_historico(a.id)]
        ids = {a.id for a in removiveis}
        self.atletas = [a for a in self.atletas if a.id not in ids]
        if ids:
            self._audit("testes_removidos", "", f"{len(ids)} atletas fictícios")
        return len(ids)

    # ------------------------------------------------------------------
    # Fases / lutas
    # ------------------------------------------------------------------
    def fase(self, fid: str) -> Fase | None:
        for f in self.fases:
            if f.id == fid:
                return f
        return None

    def fase_principal(self, criar: bool = False) -> Fase | None:
        f = self.fase("principal")
        if f is None and criar:
            f = Fase(id="principal", tipo="suico", nome="Fase Principal (Suíço)", criada_em=_agora())
            self.fases.insert(0, f)
        return f

    def todas_lutas(self) -> list[Luta]:
        out = []
        for f in self.fases:
            out.extend(sorted(f.lutas, key=lambda l: (l.rodada, l.ordem)))
        return out

    def luta(self, lid: str | None) -> Luta | None:
        for f in self.fases:
            for l in f.lutas:
                if l.id == lid:
                    return l
        return None

    def _exigir_luta(self, lid: str) -> Luta:
        l = self.luta(lid)
        if l is None:
            raise RegraErro("Luta não encontrada.")
        return l

    def rotulo_luta(self, l: Luta) -> str:
        f = self.fase(l.fase_id)
        nf = {"principal": "Principal", "final": "Final"}.get(l.fase_id, (f.nome if f else l.fase_id))
        if l.bye:
            return f"{nf} · R{l.rodada} · BYE · {self.nome_atleta(l.branco)}"
        return (f"{nf} · R{l.rodada} · {l.mesa} · "
                f"{self.nome_atleta(l.branco)} × {self.nome_atleta(l.negro)}")

    # ------------------------------------------------------------------
    # Placar / assaltos (derivados)
    # ------------------------------------------------------------------
    def assaltos_validos(self, l: Luta) -> int:
        return sum(1 for a in l.assaltos
                   if a.status == "confirmado" and self.regras.conta_assalto(a.tipo))

    def assaltos_confirmados(self, l: Luta) -> list[Assalto]:
        return sorted((a for a in l.assaltos if a.status == "confirmado"), key=lambda a: a.seq)

    def placar(self, l: Luta) -> tuple[int, int]:
        pb = pn = 0
        for a in l.assaltos:
            if a.status != "confirmado":
                continue
            p = PONTOS_TIPO.get(a.tipo, 0)
            if a.lado == BRANCO:
                pb += p
            elif a.lado == NEGRO:
                pn += p
        return pb, pn

    def primeiro_sangue(self, l: Luta) -> str | None:
        """Lado que pontuou primeiro (primeiro assalto confirmado com pontos, por seq)."""
        for a in self.assaltos_confirmados(l):
            if PONTOS_TIPO.get(a.tipo, 0) > 0 and a.lado in LADOS:
                return a.lado
        return None

    def resumo(self, l: Luta) -> dict:
        """Resultado derivado de uma luta (usa as regras vigentes)."""
        if l.bye:
            return {"pb": 0, "pn": 0, "validos": 0, "fb": None, "vencedor": BRANCO,
                    "pts_b": self.regras.pontos_bye(), "pts_n": Fraction(0), "wo": False, "bye": True}
        if l.wo:
            venc = NEGRO if l.wo["ausente"] == BRANCO else BRANCO
            ganha = self.regras.pontos_wo()
            return {"pb": 0, "pn": 0, "validos": 0, "fb": None, "vencedor": venc,
                    "pts_b": ganha if venc == BRANCO else Fraction(0),
                    "pts_n": ganha if venc == NEGRO else Fraction(0), "wo": True, "bye": False}
        pb, pn = self.placar(l)
        venc = BRANCO if pb > pn else NEGRO if pn > pb else "empate"
        return {"pb": pb, "pn": pn, "validos": self.assaltos_validos(l),
                "fb": self.primeiro_sangue(l), "vencedor": venc,
                "pts_b": self.regras.pontos_ranking(pb, pn),
                "pts_n": self.regras.pontos_ranking(pn, pb), "wo": False, "bye": False}

    def avisos_luta(self, l: Luta, lado: str | None = None, tipo: str = "advertencia") -> int:
        return sum(1 for a in l.avisos
                   if a.status == "ativo" and a.tipo == tipo and (lado is None or a.lado == lado))

    def avisos_atleta(self, aid: str, tipo: str = "advertencia") -> int:
        n = 0
        for l in self.todas_lutas():
            if l.status in (ST_RASCUNHO, ST_CANCELADA):
                continue
            lado = l.lado_do(aid)
            if lado:
                n += self.avisos_luta(l, lado, tipo)
        return n

    # ------------------------------------------------------------------
    # Cronômetro (autoridade única: este modelo)
    # ------------------------------------------------------------------
    def restante_ms(self, l: Luta) -> int:
        if l.rodando_desde is None:
            return max(0, int(l.restante_ms))
        decorrido = int((self._relogio() - l.rodando_desde) * 1000)
        return max(0, int(l.restante_ms) - decorrido)

    def decorrido_ms(self, l: Luta) -> int:
        return max(0, self.regras.duracao_ms - self.restante_ms(l))

    def _parar_relogio(self, l: Luta):
        if l.rodando_desde is not None:
            l.restante_ms = self.restante_ms(l)
            l.rodando_desde = None

    def iniciar_luta(self, lid: str):
        """Inicia ou retoma. O relógio só corre por ação explícita do operador."""
        l = self._exigir_luta(lid)
        if l.bye:
            raise RegraErro("Luta de BYE não é disputada.")
        if l.status not in (ST_AGENDADA, ST_PAUSADA):
            raise RegraErro("Esta luta não pode ser iniciada no estado atual.")
        if not l.branco or not l.negro:
            raise RegraErro("A luta precisa de dois atletas definidos.")
        for aid in (l.branco, l.negro):
            a = self.atleta(aid)
            if a and a.status != ATIVO:
                raise RegraErro(f"{a.nome} está {a.status}. Registre W.O. ou reative o atleta.")
        if self.restante_ms(l) <= 0:
            raise RegraErro("O tempo desta luta já esgotou.")
        primeira = l.status == ST_AGENDADA
        l.status = ST_ANDAMENTO
        l.rodando_desde = self._relogio()
        self._audit("luta_iniciada" if primeira else "luta_retomada", l.id,
                    f"restante {self.restante_ms(l)} ms")

    def pausar_luta(self, lid: str):
        l = self._exigir_luta(lid)
        if l.status != ST_ANDAMENTO:
            raise RegraErro("A luta não está em andamento.")
        self._parar_relogio(l)
        l.status = ST_PAUSADA
        self._audit("luta_pausada", l.id, f"restante {l.restante_ms} ms")

    def ajustar_tempo(self, lid: str, delta_s: int, motivo: str):
        l = self._exigir_luta(lid)
        if l.status not in (ST_AGENDADA, ST_PAUSADA):
            raise RegraErro("Só é possível ajustar o relógio com a luta parada.")
        if not motivo.strip():
            raise RegraErro("Informe o motivo do ajuste de tempo.")
        novo = max(0, min(self.regras.duracao_ms, l.restante_ms + int(delta_s) * 1000))
        self._audit("tempo_ajustado", l.id, f"{l.restante_ms} -> {novo} ms", motivo)
        l.restante_ms = novo

    def tick(self) -> list[Luta]:
        """Chamado pelo timer da interface. Retorna lutas que acabaram de esgotar o tempo."""
        acabaram = []
        for l in self.todas_lutas():
            if self.mesa_propria and l.mesa != self.mesa_propria:
                continue                        # arena: não encerra lutas da outra arena
            if l.dono_remoto:
                continue                        # central: quem encerra é a arena dona da luta
            if l.status == ST_ANDAMENTO and self.restante_ms(l) <= 0:
                self._encerrar(l, "tempo")
                acabaram.append(l)
        return acabaram

    def _encerrar(self, l: Luta, motivo: str):
        if motivo == "tempo":
            l.restante_ms = 0
            l.rodando_desde = None
        else:
            self._parar_relogio(l)
        l.motivo_fim = motivo
        l.status = ST_AGUARDANDO
        self._audit("luta_fim_de_combate", l.id, {"tempo": "tempo esgotado",
                                                   "assaltos": "limite de assaltos"}.get(motivo, motivo))

    # ------------------------------------------------------------------
    # Registro de assaltos
    # ------------------------------------------------------------------
    def registrar_assalto(self, lid: str, lado: str, tipo: str, avisos=(), nota: str = "") -> Assalto:
        l = self._exigir_luta(lid)
        if l.bye:
            raise RegraErro("Luta de BYE não tem assaltos.")
        if tipo not in TIPOS_ASSALTO:
            raise RegraErro("Tipo de assalto inválido.")
        if tipo in TIPOS_QUE_PONTUAM:
            if lado not in LADOS:
                raise RegraErro("Informe qual lado pontuou.")
        else:
            lado = "nenhum"
        if l.status == ST_ANDAMENTO and self.restante_ms(l) <= 0:
            self._encerrar(l, "tempo")
        if l.status in (ST_ANDAMENTO, ST_PAUSADA):
            revisao = False
        elif l.status == ST_AGUARDANDO:
            revisao = True
        else:
            raise RegraErro("Inicie a luta (relógio) antes de registrar assaltos."
                            if l.status == ST_AGENDADA else
                            "Esta luta não aceita novos assaltos. Reabra o resultado para corrigir.")
        if self.regras.conta_assalto(tipo) and self.assaltos_validos(l) >= self.regras.max_assaltos:
            raise RegraErro(f"Limite de {self.regras.max_assaltos} assaltos válidos já atingido.")
        seq = max((a.seq for a in l.assaltos), default=0) + 1
        a = Assalto(seq=seq, lado=lado, tipo=tipo, tempo_ms=self.decorrido_ms(l),
                    registrado_em=_agora(), revisao=revisao, nota=nota)
        l.assaltos.append(a)
        for lado_av in avisos:
            self._novo_aviso(l, lado_av, "advertencia", seq, "")
        self._audit("assalto_registrado", l.id,
                    f"#{seq} {lado} {ROTULO_TIPO_CURTO[tipo]}" + (" (revisão)" if revisao else ""))
        if not revisao and self.assaltos_validos(l) >= self.regras.max_assaltos:
            self._encerrar(l, "assaltos")
        return a

    def _assalto(self, l: Luta, seq: int) -> Assalto:
        for a in l.assaltos:
            if a.seq == seq:
                return a
        raise RegraErro("Assalto não encontrado.")

    def _checar_editavel(self, l: Luta):
        if l.status == ST_FINALIZADA:
            raise RegraErro("Resultado já confirmado. Reabra a luta (com motivo) para corrigir.")
        if l.status in (ST_RASCUNHO, ST_CANCELADA):
            raise RegraErro("Esta luta não aceita correções.")

    def corrigir_assalto(self, lid: str, seq: int, lado: str | None = None,
                         tipo: str | None = None, motivo: str = ""):
        l = self._exigir_luta(lid)
        self._checar_editavel(l)
        a = self._assalto(l, seq)
        if a.status != "confirmado":
            raise RegraErro("Assalto anulado não pode ser corrigido.")
        novo_tipo = tipo or a.tipo
        novo_lado = lado or a.lado
        if novo_tipo in TIPOS_QUE_PONTUAM and novo_lado not in LADOS:
            raise RegraErro("Informe qual lado pontuou.")
        if novo_tipo not in TIPOS_QUE_PONTUAM:
            novo_lado = "nenhum"
        # o limite de assaltos válidos vale também após correções
        antes_conta = self.regras.conta_assalto(a.tipo)
        depois_conta = self.regras.conta_assalto(novo_tipo)
        if depois_conta and not antes_conta and self.assaltos_validos(l) >= self.regras.max_assaltos:
            raise RegraErro(f"Limite de {self.regras.max_assaltos} assaltos válidos já atingido.")
        antes = f"{a.lado}/{a.tipo}"
        a.lado, a.tipo = novo_lado, novo_tipo
        self._audit("assalto_corrigido", l.id, f"#{seq} {antes} -> {novo_lado}/{novo_tipo}", motivo)
        self._reavaliar_fim(l)

    def anular_assalto(self, lid: str, seq: int, motivo: str = ""):
        l = self._exigir_luta(lid)
        self._checar_editavel(l)
        a = self._assalto(l, seq)
        if a.status == "anulado":
            return
        a.status = "anulado"
        for av in l.avisos:             # anular um assalto anula as advertências ligadas a ele
            if av.seq == seq and av.status == "ativo":
                av.status = "anulado"
        self._audit("assalto_anulado", l.id, f"#{seq} {a.lado}/{a.tipo}", motivo)
        self._reavaliar_fim(l)

    def desfazer_ultimo(self, lid: str):
        l = self._exigir_luta(lid)
        conf = self.assaltos_confirmados(l)
        if not conf:
            raise RegraErro("Não há assalto para desfazer.")
        self.anular_assalto(lid, conf[-1].seq, "desfazer último")

    def _reavaliar_fim(self, l: Luta):
        validos = self.assaltos_validos(l)
        mx = self.regras.max_assaltos
        if l.status == ST_AGUARDANDO and l.motivo_fim == "assaltos" and validos < mx:
            if l.restante_ms > 0:
                l.status = ST_PAUSADA        # volta parada; retomar exige ação explícita
                l.motivo_fim = None
                self._audit("luta_voltou_pausada", l.id, "correção retirou o último assalto válido")
        elif l.status in (ST_ANDAMENTO, ST_PAUSADA) and validos >= mx:
            self._encerrar(l, "assaltos")

    # ------------------------------------------------------------------
    # Advertências / penalidades (registradas, sem efeito automático)
    # ------------------------------------------------------------------
    def _novo_aviso(self, l: Luta, lado: str, tipo: str, seq: int | None, motivo: str):
        lados = LADOS if lado == "ambos" else ((lado,) if lado in LADOS else ())
        for ld in lados:
            if seq is not None and any(a.status == "ativo" and a.seq == seq and a.lado == ld
                                       and a.tipo == tipo for a in l.avisos):
                continue                     # no máximo uma por atleta por assalto
            novo_id = max((a.id for a in l.avisos), default=0) + 1
            l.avisos.append(Aviso(id=novo_id, lado=ld, tipo=tipo, seq=seq,
                                  motivo=motivo, registrado_em=_agora()))
            self._audit("aviso_registrado", l.id, f"{tipo} {ld}" + (f" (assalto #{seq})" if seq else ""), motivo)

    def registrar_aviso(self, lid: str, lado: str, tipo: str = "advertencia",
                        seq: int | None = None, motivo: str = ""):
        l = self._exigir_luta(lid)
        if l.status in (ST_RASCUNHO, ST_CANCELADA, ST_FINALIZADA) or l.bye:
            raise RegraErro("Esta luta não aceita advertências agora.")
        if lado not in LADOS + ("ambos",):
            raise RegraErro("Informe o lado da advertência.")
        self._novo_aviso(l, lado, tipo, seq, motivo)

    def anular_aviso(self, lid: str, aviso_id: int, motivo: str = ""):
        l = self._exigir_luta(lid)
        for a in l.avisos:
            if a.id == aviso_id and a.status == "ativo":
                a.status = "anulado"
                self._audit("aviso_anulado", l.id, f"{a.tipo} {a.lado}", motivo)

    # ------------------------------------------------------------------
    # Confirmação, reabertura, W.O., cancelamento
    # ------------------------------------------------------------------
    def _snapshot(self, l: Luta) -> dict:
        r = self.resumo(l)
        aid = None
        if r["fb"]:
            aid = l.atleta_do_lado(r["fb"])
        return {"pb": r["pb"], "pn": r["pn"], "vencedor": r["vencedor"],
                "pts_b": fmt_fracao(r["pts_b"]), "pts_n": fmt_fracao(r["pts_n"]),
                "fb": aid, "validos": r["validos"], "motivo_fim": l.motivo_fim,
                "revisao": l.revisao, "ts": _agora()}

    def confirmar_resultado(self, lid: str, forcar: bool = False, motivo: str = "") -> dict:
        l = self._exigir_luta(lid)
        if l.status == ST_ANDAMENTO and self.restante_ms(l) <= 0:
            self._encerrar(l, "tempo")
        if l.status != ST_AGUARDANDO:
            if l.status not in (ST_ANDAMENTO, ST_PAUSADA):
                raise RegraErro("Esta luta não pode ser confirmada agora.")
            if not forcar:
                raise RegraErro("A luta só termina por tempo esgotado ou pelo 7º assalto válido.")
            if not motivo.strip():
                raise RegraErro("Informe o motivo do encerramento antecipado.")
            self._parar_relogio(l)
            l.motivo_fim = "manual"
            self._audit("encerramento_antecipado", l.id, "", motivo)
        l.resultado = self._snapshot(l)
        l.status = ST_FINALIZADA
        r = self.resumo(l)
        self._audit("resultado_confirmado", l.id,
                    f"{self.nome_atleta(l.branco)} {r['pb']} × {r['pn']} {self.nome_atleta(l.negro)}")
        return l.resultado

    def reabrir_luta(self, lid: str, motivo: str) -> list[str]:
        """Fluxo excepcional (organizador). Devolve avisos de impacto em fases posteriores."""
        l = self._exigir_luta(lid)
        if l.status != ST_FINALIZADA or l.bye:
            raise RegraErro("Só resultados confirmados podem ser reabertos.")
        if not (motivo or "").strip():
            raise RegraErro("Informe o motivo da reabertura.")
        l.status = ST_AGUARDANDO
        l.resultado = None
        l.revisao += 1
        if l.wo:
            l.wo = None
            l.status = ST_PAUSADA
            l.motivo_fim = None
        self._audit("resultado_reaberto", l.id, f"revisão {l.revisao}", motivo)
        return self.impactos_de(l)

    def impactos_de(self, l: Luta) -> list[str]:
        avisos = []
        if l.fase_id == "principal":
            posteriores = [x for x in self.fase("principal").lutas
                           if x.rodada > l.rodada and x.status != ST_RASCUNHO]
            if posteriores:
                avisos.append("Já existem rodadas posteriores publicadas: os pareamentos delas "
                              "foram feitos com o resultado anterior. Revise-os.")
            if self.fase("final"):
                avisos.append("A fase final já foi gerada: confirme se os classificados continuam válidos.")
        elif l.fase_id == "final" and any(f.tipo == "desempate" for f in self.fases):
            avisos.append("Há desempates registrados: confirme se continuam válidos.")
        return avisos

    def registrar_wo(self, lid: str, ausente: str, motivo: str):
        l = self._exigir_luta(lid)
        if l.bye or l.status not in ST_ABERTAS:
            raise RegraErro("Não é possível registrar W.O. nesta luta.")
        if ausente not in LADOS:
            raise RegraErro("Informe quem está ausente.")
        if not (motivo or "").strip():
            raise RegraErro("Informe o motivo do W.O./abandono.")
        self._parar_relogio(l)
        l.wo = {"ausente": ausente, "motivo": motivo.strip()}
        l.motivo_fim = "wo"
        l.status = ST_FINALIZADA
        l.resultado = self._snapshot(l)
        aid = l.atleta_do_lado(ausente)
        a = self.atleta(aid)
        if a and a.status == ATIVO:
            a.status = INATIVO
        self._audit("wo_registrado", l.id, f"ausente: {self.nome_atleta(aid)}", motivo)

    def cancelar_luta(self, lid: str, motivo: str):
        l = self._exigir_luta(lid)
        if l.status in (ST_FINALIZADA, ST_CANCELADA) or l.bye:
            raise RegraErro("Esta luta não pode ser cancelada.")
        if not (motivo or "").strip():
            raise RegraErro("Informe o motivo do cancelamento.")
        self._parar_relogio(l)
        l.status = ST_CANCELADA
        l.cancelamento = motivo.strip()
        self._audit("luta_cancelada", l.id, "", motivo)

    def trocar_lados(self, lid: str):
        l = self._exigir_luta(lid)
        if l.bye or l.assaltos or l.status not in (ST_RASCUNHO, ST_AGENDADA):
            raise RegraErro("Só é possível trocar os lados antes de começar a luta.")
        l.branco, l.negro = l.negro, l.branco
        self._audit("lados_trocados", l.id)

    def definir_mesa(self, lid: str, mesa: str):
        """Muda a arena responsável pela luta (só antes de começar). Define quem pode operá-la na rede."""
        l = self._exigir_luta(lid)
        if l.bye:
            raise RegraErro("O BYE não usa mesa.")
        if l.status not in (ST_RASCUNHO, ST_AGENDADA):
            raise RegraErro("Só é possível mudar a mesa antes de a luta começar.")
        nova = (mesa or "").strip()
        if nova and nova != l.mesa:
            self._audit("mesa_alterada", l.id, f"{l.mesa} -> {nova}")
            l.mesa = nova

    # ------------------------------------------------------------------
    # Classificação (projeção recalculável, jamais digitada)
    # ------------------------------------------------------------------
    def _lutas_contexto(self, contexto: str) -> list[Luta]:
        if contexto == "principal":
            f = self.fase_principal()
        elif contexto == "final":
            f = self.fase("final")
        elif contexto.startswith("desempate:"):
            f = self.fase(contexto.split(":", 1)[1])
        else:
            f = None
        return list(f.lutas) if f else []

    def _linhas(self, lutas: list[Luta], ids: list[str]) -> dict[str, Linha]:
        L = {i: Linha(atleta_id=i) for i in ids}
        for l in lutas:
            if l.status != ST_FINALIZADA:
                continue
            r = self.resumo(l)
            if l.bye:
                x = L.setdefault(l.branco, Linha(atleta_id=l.branco))
                x.pontos += r["pts_b"]
                x.byes += 1
                continue
            for lado, aid, opp in ((BRANCO, l.branco, l.negro), (NEGRO, l.negro, l.branco)):
                if not aid:
                    continue
                x = L.setdefault(aid, Linha(atleta_id=aid))
                meu = r["pb"] if lado == BRANCO else r["pn"]
                dele = r["pn"] if lado == BRANCO else r["pb"]
                x.pontos += r["pts_b"] if lado == BRANCO else r["pts_n"]
                x.jogos += 1
                x.pro += meu
                x.contra += dele
                if lado == BRANCO:
                    x.brancas += 1
                else:
                    x.negras += 1
                if opp:
                    x.oponentes.add(opp)
                if r["vencedor"] == "empate":
                    x.e += 1
                elif r["vencedor"] == lado:
                    x.v += 1
                else:
                    x.d += 1
                if r["fb"] == lado:
                    x.fb += 1
        return L

    def _resolucao_valida(self, contexto: str, ids: frozenset) -> Resolucao | None:
        for r in sorted(self.resolucoes, key=lambda r: r.id, reverse=True):
            if r.contexto == contexto and frozenset(r.atletas_ids) == ids:
                return r
        return None

    def _sorteio(self, aid: str) -> int:
        a = self.atleta(aid)
        return a.sorteio if a else 10 ** 9

    def _ordenar_linhas(self, linhas: list[Linha], contexto: str) -> list[Linha]:
        # Ordem de exibição: pontos, first bloods (informativo), sorteio.
        # O EMPATE considera apenas os pontos (first blood não decide classificação).
        ordem = sorted(linhas, key=lambda x: (-x.pontos, -x.fb, self._sorteio(x.atleta_id), x.atleta_id))
        i = 0
        while i < len(ordem):
            j = i
            while j + 1 < len(ordem) and ordem[j + 1].pontos == ordem[i].pontos:
                j += 1
            grupo = ordem[i:j + 1]
            if len(grupo) > 1:
                ids = frozenset(x.atleta_id for x in grupo)
                res = self._resolucao_valida(contexto, ids)
                if res:
                    mapa = {aid: k for k, aid in enumerate(res.ordem_ids)}
                    grupo.sort(key=lambda x: mapa.get(x.atleta_id, 999))
                for x in grupo:
                    x.empate = True
                    x.empate_resolvido = res is not None
                ordem[i:j + 1] = grupo
            i = j + 1
        for k, x in enumerate(ordem, start=1):
            x.pos = k
        return ordem

    def classificacao(self, contexto: str = "principal", somente_ativos: bool = False) -> list[Linha]:
        lutas = self._lutas_contexto(contexto)
        if contexto == "principal":
            ids = [a.id for a in self.atletas if a.status != DESQUALIFICADO or self.tem_historico(a.id)]
        else:
            f = self.fase(contexto.split(":", 1)[1] if contexto.startswith("desempate:") else contexto)
            ids = list(f.atletas_ids) if f else []
        mapa = self._linhas(lutas, ids)
        linhas = list(mapa.values())
        if somente_ativos:
            linhas = [x for x in linhas if (self.atleta(x.atleta_id) or Atleta("", "")).status == ATIVO]
        return self._ordenar_linhas(linhas, contexto)

    def advertencias_total(self, aid: str) -> int:
        return self.avisos_atleta(aid, "advertencia")

    # ------------------------------------------------------------------
    # Fase principal (suíço)
    # ------------------------------------------------------------------
    def rodadas_total(self) -> int:
        f = self.fase_principal()
        if f and f.rodadas_total:
            return f.rodadas_total
        if self.regras.rodadas_override:
            return int(self.regras.rodadas_override)
        n = len([a for a in self.atletas if a.status != DESQUALIFICADO])
        return rodadas_necessarias(n)

    def rodada_atual(self) -> int:
        f = self.fase_principal()
        return max((l.rodada for l in f.lutas), default=0) if f else 0

    def rodada_rascunho(self) -> int | None:
        f = self.fase_principal()
        if not f:
            return None
        for n in sorted({l.rodada for l in f.lutas}):
            if n not in f.publicadas:
                return n
        return None

    def lutas_da_rodada(self, n: int, fase_id: str = "principal") -> list[Luta]:
        f = self.fase(fase_id)
        return sorted((l for l in f.lutas if l.rodada == n), key=lambda l: l.ordem) if f else []

    def rodada_concluida(self, n: int, fase_id: str = "principal") -> bool:
        f = self.fase(fase_id)
        if not f or n not in f.publicadas:
            return False
        lutas = self.lutas_da_rodada(n, fase_id)
        return bool(lutas) and all(l.status in (ST_FINALIZADA, ST_CANCELADA) for l in lutas)

    def principal_concluida(self) -> bool:
        f = self.fase_principal()
        if not f or not f.publicadas:
            return False
        ultimo = max(f.publicadas)
        todas = all(self.rodada_concluida(n) for n in f.publicadas)
        if not todas or self.rodada_rascunho() is not None:
            return False
        return ultimo >= self.rodadas_total() or self.principal_encerrada_manual

    def encerrar_principal_antecipado(self, motivo: str):
        f = self.fase_principal()
        if not f or not f.publicadas or not all(self.rodada_concluida(n) for n in f.publicadas):
            raise RegraErro("Conclua todas as rodadas publicadas antes de encerrar a fase principal.")
        if not (motivo or "").strip():
            raise RegraErro("Informe o motivo do encerramento antecipado.")
        self.principal_encerrada_manual = True
        self._audit("principal_encerrada_antecipada", "", f"{max(f.publicadas)} de {self.rodadas_total()} rodadas", motivo)

    def _competidores(self, n: int) -> list[pairing.Competidor]:
        f = self.fase_principal()
        hist = [l for l in f.lutas if l.rodada < n and l.status == ST_FINALIZADA]
        ativos = self.ativos()
        linhas = self._linhas(hist, [a.id for a in ativos])
        out = []
        for a in ativos:
            x = linhas[a.id]
            out.append(pairing.Competidor(
                id=a.id, escola=a.escola, pontos=x.pontos, fb=x.fb,
                ordem_desempate=a.sorteio, byes=x.byes,
                oponentes=frozenset(x.oponentes), brancas=x.brancas, negras=x.negras))
        return out

    def gerar_rodada(self, seed: int | None = None, permitir_revanche: bool = False):
        """Gera (ou refaz) o RASCUNHO da próxima rodada. Retorna o ResultadoPareamento."""
        f = self.fase_principal(criar=True)
        n = self.rodada_rascunho()
        if n is None:
            n = self.rodada_atual() + 1
            if n > 1 and not self.rodada_concluida(n - 1):
                raise RegraErro(f"Conclua todas as lutas da rodada {n - 1} antes de gerar a rodada {n}.")
        total = self.rodadas_total()
        if n > total:
            raise RegraErro(f"A fase principal tem {total} rodadas e todas já foram geradas.")
        if len(self.ativos()) < 2:
            raise RegraErro("São necessários ao menos 2 atletas ativos.")
        if seed is None:
            seed = random.SystemRandom().randrange(1, 2 ** 31)
        if n == 1:                                   # sorteio registrado da ordem inicial
            rng = random.Random(seed)
            ordem = list(range(1, len(self.atletas) + 1))
            rng.shuffle(ordem)
            for a, s in zip(self.atletas, ordem):
                a.sorteio = s
        cfg = pairing.ConfigPareamento(
            escola_primeiro=bool(self.regras.escola_prioridade),
            permitir_revanche=permitir_revanche,
            bye_politica=self.regras.bye_politica, seed=seed)
        res = pairing.parear(self._competidores(n), cfg)
        if not res.ok:
            raise RegraErro(res.erro or "Falha no pareamento.", diag=res.diagnostico)

        f.lutas = [l for l in f.lutas if l.rodada != n]
        nm = max(1, int(self.regras.n_mesas))
        for i, (b, nn) in enumerate(res.pares):
            f.lutas.append(Luta(id=f"P{n:02d}-{i + 1:02d}", fase_id="principal", rodada=n, ordem=i + 1,
                                mesa=f"Mesa {(i % nm) + 1}", branco=b, negro=nn,
                                status=ST_RASCUNHO, restante_ms=self.regras.duracao_ms))
        if res.bye:
            f.lutas.append(Luta(id=f"P{n:02d}-BYE", fase_id="principal", rodada=n,
                                ordem=len(res.pares) + 1, mesa="BYE", branco=res.bye, negro=None,
                                status=ST_RASCUNHO, bye=True, restante_ms=0))
        f.seeds[str(n)] = seed
        f.diagnosticos[str(n)] = res.diagnostico
        self._audit("rodada_gerada", f"P{n:02d}", f"seed {seed}; {res.diagnostico.get('algoritmo')}; "
                    f"mesma escola: {res.diagnostico.get('mesma_escola')}"
                    + ("; EXCEÇÃO: revanche permitida" if permitir_revanche else ""))
        return res

    def validar_rodada(self, n: int) -> dict:
        """
        Problemas por luta, no estilo da legenda da planilha do mentor:
        erro (vermelho): atleta repetido / sem adversário / inativo
        revanche (laranja) · escola (amarelo) · segundo_bye (roxo)
        """
        f = self.fase_principal()
        out: dict = {"por_luta": {}, "globais": []}
        if not f:
            return out
        lutas = [l for l in f.lutas if l.rodada == n]
        anteriores = [l for l in f.lutas if l.rodada < n and l.status == ST_FINALIZADA and not l.bye]
        enfrentou = {frozenset((l.branco, l.negro)) for l in anteriores}
        byes_antes = {l.branco for l in f.lutas if l.rodada < n and l.bye and l.status == ST_FINALIZADA}
        vistos: dict[str, int] = {}
        for l in lutas:
            for aid in (l.branco, l.negro):
                if aid:
                    vistos[aid] = vistos.get(aid, 0) + 1
        for l in lutas:
            probs = []
            if not l.bye and (not l.branco or not l.negro):
                probs.append("erro:sem_adversario")
            for aid in (l.branco, l.negro):
                if aid and vistos.get(aid, 0) > 1:
                    probs.append("erro:duplicado")
                    break
            if l.branco and l.branco == l.negro:
                probs.append("erro:contra_si")
            for aid in (l.branco, l.negro):
                a = self.atleta(aid) if aid else None
                if a and a.status != ATIVO:
                    probs.append("erro:inativo")
                    break
            if not l.bye and l.branco and l.negro:
                if frozenset((l.branco, l.negro)) in enfrentou:
                    probs.append("revanche")
                a, b = self.atleta(l.branco), self.atleta(l.negro)
                if a and b and mesma_escola(a.escola, b.escola):
                    probs.append("escola")
            if l.bye and l.branco in byes_antes:
                probs.append("segundo_bye")
            out["por_luta"][l.id] = probs
        presentes = set(vistos)
        faltando = [a.nome for a in self.ativos() if a.id not in presentes]
        if faltando:
            out["globais"].append("Atletas ativos fora da rodada: " + ", ".join(faltando))
        return out

    def trocar_posicoes(self, n: int, pos1: tuple[str, str], pos2: tuple[str, str]):
        """Troca dois atletas na revisão manual (rascunho). pos = (luta_id, 'branco'|'negro')."""
        f = self.fase_principal()
        if not f or n in f.publicadas:
            raise RegraErro("Só é possível editar o pareamento antes de publicar a rodada.")
        l1, l2 = self._exigir_luta(pos1[0]), self._exigir_luta(pos2[0])
        for l, (_, lado) in ((l1, pos1), (l2, pos2)):
            if l.rodada != n or lado not in LADOS:
                raise RegraErro("Posição inválida.")
            if l.bye and lado == NEGRO:
                raise RegraErro("O BYE não tem adversário para trocar.")
        a1, a2 = l1.atleta_do_lado(pos1[1]), l2.atleta_do_lado(pos2[1])
        if pos1[1] == BRANCO:
            l1.branco = a2
        else:
            l1.negro = a2
        if pos2[1] == BRANCO:
            l2.branco = a1
        else:
            l2.negro = a1
        self._audit("pareamento_manual", f"P{n:02d}", f"{self.nome_atleta(a1)} <-> {self.nome_atleta(a2)}")

    def publicar_rodada(self, n: int, aceitar_excecoes: bool = False) -> list[str]:
        f = self.fase_principal()
        if not f or n in f.publicadas or not any(l.rodada == n for l in f.lutas):
            raise RegraErro("Não há rascunho desta rodada para publicar.")
        if n > 1 and not self.rodada_concluida(n - 1):
            raise RegraErro(f"A rodada {n - 1} ainda não foi concluída.")
        v = self.validar_rodada(n)
        erros = [p for ps in v["por_luta"].values() for p in ps if p.startswith("erro:")]
        if erros or v["globais"]:
            raise RegraErro("O pareamento tem erros que impedem a publicação: "
                            + "; ".join(sorted(set(erros)) + v["globais"]))
        excecoes = sorted({p for ps in v["por_luta"].values() for p in ps if not p.startswith("erro:")})
        if excecoes and not aceitar_excecoes:
            raise RegraErro("O pareamento contém exceções (" + ", ".join(excecoes) + "). "
                            "Confirme explicitamente para publicar.", diag={"excecoes": excecoes})
        if not f.rodadas_total:
            f.rodadas_total = self.rodadas_total()
        for l in f.lutas:
            if l.rodada != n:
                continue
            if l.bye:
                l.status = ST_FINALIZADA
                l.resultado = self._snapshot(l)
            else:
                l.status = ST_AGENDADA
        f.publicadas.append(n)
        self._audit("rodada_publicada", f"P{n:02d}", f"{len(self.lutas_da_rodada(n))} lutas",
                    ("exceções aceitas: " + ", ".join(excecoes)) if excecoes else "")
        return excecoes

    def descartar_rascunho(self):
        f = self.fase_principal()
        n = self.rodada_rascunho()
        if f is None or n is None:
            return
        f.lutas = [l for l in f.lutas if l.rodada != n]
        f.seeds.pop(str(n), None)
        self._audit("rascunho_descartado", f"P{n:02d}")

    # ------------------------------------------------------------------
    # Qualificados, final, desempates, tags, pódio
    # ------------------------------------------------------------------
    def qualificados(self) -> dict:
        """
        Top N (padrão 4) da fase principal. Empate que atravessa o corte impede confirmar.
        Retorna {ok, ids, problema, empate_ids}.
        """
        q = int(self.regras.qualificados)
        if not self.principal_concluida():
            return {"ok": False, "ids": [], "empate_ids": [],
                    "problema": "A fase principal ainda não foi concluída."}
        linhas = self.classificacao("principal", somente_ativos=True)
        if len(linhas) < q:
            return {"ok": False, "ids": [], "empate_ids": [],
                    "problema": f"São necessários {q} atletas ativos para a fase final."}
        if len(linhas) > q:
            a, b = linhas[q - 1], linhas[q]
            if a.pontos == b.pontos and not (a.empate_resolvido and b.empate_resolvido):
                grupo = [x.atleta_id for x in linhas if x.pontos == a.pontos]
                return {"ok": False, "ids": [], "empate_ids": grupo,
                        "problema": "Empate de pontuação no corte da classificação: resolva com "
                                    "combate extra (2 atletas) ou round robin (3+)."}
        return {"ok": True, "ids": [x.atleta_id for x in linhas[:q]], "empate_ids": [], "problema": ""}

    TABELA_FINAL = [  # Tabela 1 do regulamento: A(1º) B(2º) Γ(3º) Δ(4º)
        (1, (0, 3), (1, 2)),
        (2, (0, 2), (1, 3)),
        (3, (0, 1), (2, 3)),
    ]

    def gerar_final(self) -> Fase:
        if self.fase("final"):
            raise RegraErro("A fase final já foi gerada.")
        q = self.qualificados()
        if not q["ok"]:
            raise RegraErro(q["problema"], diag=q)
        if int(self.regras.qualificados) != 4:
            raise RegraErro("A tabela da fase final do regulamento prevê exatamente 4 finalistas.")
        ids = q["ids"]
        f = Fase(id="final", tipo="round_robin", nome="Fase Final (Round Robin)",
                 atletas_ids=list(ids), criada_em=_agora(), rodadas_total=3)
        ordem = 0
        nm = max(1, int(self.regras.n_mesas))
        for rodada, p1, p2 in self.TABELA_FINAL:
            for k, (i, j) in enumerate((p1, p2), start=1):
                ordem += 1
                f.lutas.append(Luta(id=f"F{rodada}-{k}", fase_id="final", rodada=rodada, ordem=ordem,
                                    mesa=f"Mesa {((ordem - 1) % nm) + 1}", branco=ids[i], negro=ids[j],
                                    status=ST_AGENDADA, restante_ms=self.regras.duracao_ms))
        f.publicadas = [1, 2, 3]
        self.fases.append(f)
        self._audit("final_gerada", "final", "finalistas: " + ", ".join(self.nome_atleta(i) for i in ids))
        return f

    def final_concluida(self) -> bool:
        f = self.fase("final")
        return bool(f) and all(l.status in (ST_FINALIZADA, ST_CANCELADA) for l in f.lutas)

    def _grupos_empate(self, linhas: list[Linha]) -> list[list[Linha]]:
        grupos, atual = [], []
        for x in linhas:
            if atual and x.pontos == atual[0].pontos:
                atual.append(x)
            else:
                if len(atual) > 1:
                    grupos.append(atual)
                atual = [x]
        if len(atual) > 1:
            grupos.append(atual)
        return grupos

    def empates_pendentes(self) -> list[dict]:
        """Empates que afetam corte, pódio ou vencedor de tag e ainda não foram resolvidos."""
        out = []
        if self.principal_concluida():
            q = self.qualificados()
            if not q["ok"] and q["empate_ids"]:
                out.append({"contexto": "principal", "motivo": "Corte para a fase final",
                            "atletas_ids": q["empate_ids"]})
            for tag in TAGS:
                lider = self._lideres_tag(tag)
                if lider and len(lider["empatados"]) > 1 and not lider["resolvido"]:
                    out.append({"contexto": f"tag:{tag}", "motivo": f"Vencedor da tag {tag}",
                                "atletas_ids": lider["empatados"]})
        if self.fase("final") and self.final_concluida():
            linhas = self.classificacao("final")
            for g in self._grupos_empate(linhas):
                if g[0].pos <= 3 and not all(x.empate_resolvido for x in g):
                    out.append({"contexto": "final", "motivo": "Posições do pódio",
                                "atletas_ids": [x.atleta_id for x in g]})
        return out

    def criar_desempate(self, atletas_ids: list[str], contexto: str, motivo: str = "") -> Fase:
        ids = list(dict.fromkeys(atletas_ids))
        if len(ids) < 2:
            raise RegraErro("Desempate exige ao menos 2 atletas.")
        self._contador_desempate += 1
        k = self._contador_desempate
        fid = f"desempate-{k}"
        nm = max(1, int(self.regras.n_mesas))
        tipo_txt = "combate extra" if len(ids) == 2 else "round robin"
        f = Fase(id=fid, tipo="desempate", nome=f"Desempate #{k} ({tipo_txt})", atletas_ids=ids,
                 contexto=contexto, motivo=motivo, criada_em=_agora())
        ordem = 0
        for rodada, partidas in enumerate(_round_robin(ids), start=1):
            for (a, b) in partidas:
                ordem += 1
                f.lutas.append(Luta(id=f"D{k}-{ordem}", fase_id=fid, rodada=rodada, ordem=ordem,
                                    mesa=f"Mesa {((ordem - 1) % nm) + 1}", branco=a, negro=b,
                                    status=ST_AGENDADA, restante_ms=self.regras.duracao_ms))
        f.publicadas = sorted({l.rodada for l in f.lutas})
        self.fases.append(f)
        self._audit("desempate_criado", fid, f"{contexto}: " + ", ".join(self.nome_atleta(i) for i in ids), motivo)
        return f

    def concluir_desempate(self, fid: str) -> Resolucao:
        f = self.fase(fid)
        if not f or f.tipo != "desempate":
            raise RegraErro("Desempate não encontrado.")
        if not all(l.status in (ST_FINALIZADA, ST_CANCELADA) for l in f.lutas):
            raise RegraErro("Conclua todas as lutas do desempate primeiro.")
        linhas = self.classificacao(f"desempate:{fid}")
        if any(x.pontos == linhas[0].pontos for x in linhas[1:]) or self._grupos_empate(linhas):
            raise RegraErro("O empate persistiu (por exemplo, combate extra empatado). "
                            "Crie um novo desempate para os mesmos atletas ou resolva manualmente.")
        f.status = "concluida"
        return self._nova_resolucao(f.contexto, f.atletas_ids, [x.atleta_id for x in linhas],
                                    f"desempate:{fid}", f.motivo)

    def resolver_manual(self, contexto: str, ordem_ids: list[str], motivo: str) -> Resolucao:
        if not (motivo or "").strip():
            raise RegraErro("A decisão manual exige um motivo registrado.")
        if len(set(ordem_ids)) < 2:
            raise RegraErro("Informe a ordem dos atletas empatados.")
        return self._nova_resolucao(contexto, ordem_ids, ordem_ids, "manual", motivo.strip())

    def _nova_resolucao(self, contexto, atletas_ids, ordem_ids, fonte, motivo) -> Resolucao:
        self._contador_resolucao += 1
        r = Resolucao(id=self._contador_resolucao, contexto=contexto, atletas_ids=list(atletas_ids),
                      ordem_ids=list(ordem_ids), fonte=fonte, motivo=motivo, criado_em=_agora())
        self.resolucoes.append(r)
        self._audit("empate_resolvido", contexto, f"{fonte}: " + " > ".join(self.nome_atleta(i) for i in ordem_ids), motivo)
        return r

    def _lideres_tag(self, tag: str) -> dict | None:
        linhas = [x for x in self.classificacao("principal", somente_ativos=True)
                  if tag in self.tags_efetivas(self.atleta(x.atleta_id))]
        if not linhas:
            return None
        topo = [x for x in linhas if x.pontos == linhas[0].pontos]
        ids = frozenset(x.atleta_id for x in topo)
        resolvido = False
        ordem = [x.atleta_id for x in topo]
        if len(topo) > 1:
            res = self._resolucao_valida(f"tag:{tag}", ids)
            if res:
                resolvido = True
                ordem = list(res.ordem_ids)
        return {"total": len(linhas), "empatados": [x.atleta_id for x in topo],
                "resolvido": resolvido, "vencedor": ordem[0] if (len(topo) == 1 or resolvido) else None,
                "melhor_pos": linhas[0].pos}

    def vencedores_tags(self) -> dict:
        """Vencedor de cada tag = melhor colocado do ranking geral da fase principal."""
        out = {}
        for tag in TAGS:
            out[tag] = self._lideres_tag(tag)
        return out

    def podio(self) -> list[dict] | None:
        if not self.fase("final") or not self.final_concluida():
            return None
        linhas = self.classificacao("final")
        pend = self.empates_pendentes()
        pendentes = {i for p in pend if p["contexto"] == "final" for i in p["atletas_ids"]}
        return [{"pos": x.pos, "atleta_id": x.atleta_id, "pontos": x.pontos,
                 "pendente": x.atleta_id in pendentes} for x in linhas[:3]]

    def campeao(self) -> str | None:
        p = self.podio()
        if p and not any(x["pendente"] for x in p[:1]):
            return p[0]["atleta_id"]
        return None

    # ------------------------------------------------------------------
    def pendencias(self) -> list[str]:
        out = []
        f = self.fase_principal()
        if len(self.ativos()) < 2:
            out.append("Cadastre ao menos 2 atletas ativos.")
        if f:
            n = self.rodada_rascunho()
            if n is not None:
                out.append(f"Rodada {n} em rascunho: revise e publique.")
            abertas = [l for l in self.todas_lutas() if l.status in ST_ABERTAS]
            if abertas:
                out.append(f"{len(abertas)} luta(s) aguardando disputa/confirmação.")
        for p in self.empates_pendentes():
            out.append(f"Empate pendente: {p['motivo']}.")
        return out


# ==========================================================================
# utilitários
# ==========================================================================
def _bool(v) -> bool:
    return str(v).strip().casefold() in ("1", "true", "sim", "s", "x", "yes", "y", "verdadeiro")


def _round_robin(ids: list[str]) -> list[list[tuple[str, str]]]:
    """Todos contra todos (método do círculo). 2 atletas = 1 combate."""
    lista = list(ids)
    if len(lista) % 2:
        lista.append(None)
    n = len(lista)
    rodadas = []
    for r in range(n - 1):
        partidas = []
        for i in range(n // 2):
            a, b = lista[i], lista[n - 1 - i]
            if a is not None and b is not None:
                partidas.append((a, b) if (r + i) % 2 == 0 else (b, a))
        rodadas.append(partidas)
        lista = [lista[0]] + [lista[-1]] + lista[1:-1]
    return rodadas
