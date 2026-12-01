"""
Monomachia - regras puras do torneio (sem dependência de Qt).

Fonte das regras: Regulamento Monomachia v.19.11.26 (prevalece) e a modelagem
TournamentConduction de 15/11/2026 (usada apenas onde o regulamento é omisso).

Toda pontuação de ranking usa fractions.Fraction: nada é arredondado para ordenar.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, asdict, fields
from fractions import Fraction

# --------------------------------------------------------------------------
# Tags (categorias adicionais)
# --------------------------------------------------------------------------
TAGS = ("Mystai", "Neophytoi", "Amazones", "Poikilia", "Hoplitai")

TAGS_DESCRICAO = {
    "Mystai": "Atletas que disputam a primeira competição",
    "Neophytoi": "Menos de um ano de prática de esgrima histórica",
    "Amazones": "Atletas mulheres cisgênero",
    "Poikilia": "Atletas de gêneros sub-representados",
    "Hoplitai": "Experientes: 2 de 3 critérios (35+ anos, filhos, carteira assinada)",
}

# --------------------------------------------------------------------------
# Tipos de assalto (bout)
# --------------------------------------------------------------------------
EXTREMIDADE = "extremidade"      # mãos, braços, pernas ........ 1 ponto
PROFUNDO = "profundo"            # cabeça, pescoço, tronco ...... 3 pontos
CONTROLE = "controle"            # domínio de lâmina/braço ...... 3 pontos
SEM_PONTUACAO = "sem_pontuacao"  # double, afterblow, sem qualidade: 0, conta assalto
INCONCLUSIVO = "inconclusivo"    # curta distância sem resolução em ~3 s: 0
RINGOUT = "ringout"              # assalto reinicia: 0

TIPOS_ASSALTO = (EXTREMIDADE, PROFUNDO, CONTROLE, SEM_PONTUACAO, INCONCLUSIVO, RINGOUT)

PONTOS_TIPO = {
    EXTREMIDADE: 1, PROFUNDO: 3, CONTROLE: 3,
    SEM_PONTUACAO: 0, INCONCLUSIVO: 0, RINGOUT: 0,
}
ROTULO_TIPO = {
    EXTREMIDADE: "Extremidade (+1)",
    PROFUNDO: "Alvo profundo (+3)",
    CONTROLE: "Controle (+3)",
    SEM_PONTUACAO: "Sem pontuação",
    INCONCLUSIVO: "Sem resolução",
    RINGOUT: "Ringout",
}
ROTULO_TIPO_CURTO = {
    EXTREMIDADE: "Extremidade", PROFUNDO: "Alvo profundo", CONTROLE: "Controle",
    SEM_PONTUACAO: "Sem pontuação", INCONCLUSIVO: "Sem resolução", RINGOUT: "Ringout",
}

BRANCO = "branco"   # lado branco (leukós) - primeiro competidor
NEGRO = "negro"     # lado negro (melas)  - segundo competidor
LADOS = (BRANCO, NEGRO)

# --------------------------------------------------------------------------
# Estados
# --------------------------------------------------------------------------
ST_RASCUNHO = "rascunho"
ST_AGENDADA = "agendada"
ST_ANDAMENTO = "em_andamento"
ST_PAUSADA = "pausada"
ST_AGUARDANDO = "aguardando_confirmacao"
ST_FINALIZADA = "finalizada"
ST_CANCELADA = "cancelada"

ROTULO_STATUS = {
    ST_RASCUNHO: "Rascunho",
    ST_AGENDADA: "Agendada",
    ST_ANDAMENTO: "Ao vivo",
    ST_PAUSADA: "Pausada",
    ST_AGUARDANDO: "Aguardando confirmação",
    ST_FINALIZADA: "Oficial",
    ST_CANCELADA: "Cancelada",
}

ATIVO = "ativo"
INATIVO = "inativo"           # desistência / afastamento (pode reingressar)
DESQUALIFICADO = "desqualificado"


class RegraErro(Exception):
    """Violação de regra do torneio (mensagem pronta para o usuário)."""

    def __init__(self, mensagem: str, diag=None):
        super().__init__(mensagem)
        self.diag = diag


# --------------------------------------------------------------------------
# Regras configuráveis
# --------------------------------------------------------------------------
@dataclass
class Regras:
    # Duelo (Regulamento: 7 assaltos, relógio corrido de 2 minutos)
    duracao_s: int = 120
    max_assaltos: int = 7
    pontos_max_assalto: int = 3
    # Ranking: derrota 0 | empate 0,5 | vitória 1 + bônus (0..alfa)
    alfa_bonus: float = 2
    vitoria_base: float = 1
    empate_pontos: float = 0.5
    bye_pontos: float = 1
    # PENDENTE de decisão da organização (não consta no regulamento):
    wo_pontos: float = 1                    # crédito do adversário em W.O.
    empate_zero_a_zero_vale_zero: bool = False   # a planilha do mentor faz isso; o regulamento não
    inconclusivo_conta_assalto: bool = False     # modelagem: não consome os 7 assaltos
    ringout_conta_assalto: bool = False          # regulamento: o assalto reinicia
    # Pareamento
    escola_prioridade: bool = True          # True: evitar mesma escola antes de aproximar pontuação
    bye_politica: str = "sorteio"           # "sorteio" (regulamento) | "menor_pontuacao"
    # Organização
    n_mesas: int = 2
    rodadas_override: int = 0               # 0 = usar ceil(log2 N)
    qualificados: int = 4

    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, d: dict | None) -> "Regras":
        d = d or {}
        nomes = {f.name for f in fields(cls)}
        return cls(**{k: v for k, v in d.items() if k in nomes})

    # ---- derivados ---------------------------------------------------
    @property
    def duracao_ms(self) -> int:
        return int(self.duracao_s) * 1000

    @property
    def denominador_bonus(self) -> Fraction:
        """sigma * pi = assaltos * pontuação máxima por assalto (7 * 3 = 21)."""
        return Fraction(self.max_assaltos * self.pontos_max_assalto)

    def pontos_ranking(self, proprio: int, adversario: int) -> Fraction:
        """
        Pontos de ranking de UM atleta numa luta.
        Vitória = 1 + min(alfa, alfa * (A-B) / (sigma*pi))  -> com os valores
        padrão: 1 + (A-B)/10,5. Empate = 0,5. Derrota = 0.
        """
        a, b = int(proprio), int(adversario)
        if a == b:
            if a == 0 and self.empate_zero_a_zero_vale_zero:
                return Fraction(0)
            return _fr(self.empate_pontos)
        if a < b:
            return Fraction(0)
        alfa = _fr(self.alfa_bonus)
        bonus = min(alfa, alfa * Fraction(a - b) / self.denominador_bonus)
        return _fr(self.vitoria_base) + bonus

    def pontos_bye(self) -> Fraction:
        return _fr(self.bye_pontos)

    def pontos_wo(self) -> Fraction:
        return _fr(self.wo_pontos)

    def conta_assalto(self, tipo: str) -> bool:
        if tipo == INCONCLUSIVO:
            return bool(self.inconclusivo_conta_assalto)
        if tipo == RINGOUT:
            return bool(self.ringout_conta_assalto)
        return True


def _fr(x) -> Fraction:
    if isinstance(x, Fraction):
        return x
    return Fraction(str(x))


# --------------------------------------------------------------------------
# Funções utilitárias
# --------------------------------------------------------------------------
def rodadas_necessarias(n: int) -> int:
    """R = ceil(log2 N), sem ponto flutuante: ceil(log2 n) == (n-1).bit_length()."""
    n = int(n)
    if n < 2:
        raise RegraErro("O torneio requer ao menos 2 atletas.")
    return (n - 1).bit_length()


def hoplitai_elegivel(idade35: bool, filhos: bool, clt: bool) -> bool:
    return sum(bool(x) for x in (idade35, filhos, clt)) >= 2


def normalizar_texto(s: str) -> str:
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", s).strip().casefold()


_SEM_ESCOLA = {"", "independente", "sem escola", "avulso", "-", "—", "n/a", "nenhuma", "nenhum"}


def chave_escola(escola: str) -> str:
    """Chave de comparação de escola. '' = sem escola (nunca conflita com ninguém)."""
    k = normalizar_texto(escola)
    return "" if k in _SEM_ESCOLA else k


def mesma_escola(e1: str, e2: str) -> bool:
    k1, k2 = chave_escola(e1), chave_escola(e2)
    return bool(k1) and k1 == k2


def fmt_pontos(p: Fraction, casas: int = 4) -> str:
    """Formata com vírgula (pt-BR). A ordenação nunca usa este texto."""
    v = float(p)
    return f"{v:.{casas}f}".replace(".", ",")


def fmt_fracao(p: Fraction) -> str:
    return f"{p.numerator}/{p.denominator}" if p.denominator != 1 else str(p.numerator)


def fmt_tempo(ms: int, decimos: bool = False) -> str:
    ms = max(0, int(ms))
    total_s, resto = divmod(ms, 1000)
    m, s = divmod(total_s, 60)
    if decimos:
        return f"{m:02d}:{s:02d}.{resto // 100}"
    # relógio regressivo: arredonda para cima, como cronômetros de mesa
    if resto and not decimos:
        total_s += 1
        m, s = divmod(total_s, 60)
    return f"{m:02d}:{s:02d}"


def str_para_fracao(txt: str) -> Fraction:
    return Fraction(txt)
