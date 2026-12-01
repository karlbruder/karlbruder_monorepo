"""
Zonas do boneco de alvo (sem Qt, testável).

Coordenadas NORMALIZADAS na imagem (0..1, origem no canto superior esquerdo).
A primeira zona que contém o ponto vence, então as pequenas/proibidas vêm antes.

Para calibrar com a sua imagem MONOMACHIAtarget.png: crie ao lado dela (em assets/images) o arquivo
MONOMACHIAtarget_zonas.json com a lista de zonas, por exemplo:

[
  {"nome": "Cabeça", "tipo": "profundo", "forma": "elipse", "caixa": [0.40, 0.05, 0.57, 0.23]},
  {"nome": "Tronco", "tipo": "profundo", "forma": "retangulo", "caixa": [0.37, 0.25, 0.61, 0.50]}
]

tipo: "profundo" (+3) | "extremidade" (+1) | "proibido" (não pontua)
forma: "retangulo" | "elipse"        caixa: [x0, y0, x1, y1]
Ative "Mostrar zonas" na Mesa do Juiz para ver as áreas sobre o boneco enquanto ajusta.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass

from .rules import PROFUNDO, EXTREMIDADE

PROIBIDO = "proibido"


@dataclass(frozen=True)
class Zona:
    nome: str
    tipo: str            # profundo | extremidade | proibido
    forma: str           # retangulo | elipse
    caixa: tuple         # (x0, y0, x1, y1) normalizados

    def contem(self, x: float, y: float) -> bool:
        x0, y0, x1, y1 = self.caixa
        if self.forma == "elipse":
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            rx, ry = (x1 - x0) / 2, (y1 - y0) / 2
            if rx <= 0 or ry <= 0:
                return False
            return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0
        return x0 <= x <= x1 and y0 <= y <= y1


# Calibradas para o HEMAtarget.png (figura em T, mesma proporção usada no módulo Flores).
# Regulamento: extremidades (mãos, braços, pernas) = 1 | cabeça, pescoço, tronco = 3 |
# proibidos: canelas, genitais, pés (e joelhos por trás / nuca / coluna, que não aparecem de frente).
ZONAS_PADRAO: list[Zona] = [
    Zona("Virilha (proibido)", PROIBIDO, "retangulo", (0.41, 0.50, 0.57, 0.585)),
    Zona("Pé (proibido)", PROIBIDO, "retangulo", (0.0, 0.885, 1.0, 1.0)),
    Zona("Canela (proibido)", PROIBIDO, "retangulo", (0.0, 0.765, 1.0, 0.885)),
    Zona("Cabeça", PROFUNDO, "elipse", (0.39, 0.04, 0.58, 0.225)),
    Zona("Pescoço", PROFUNDO, "retangulo", (0.44, 0.215, 0.53, 0.26)),
    Zona("Tronco", PROFUNDO, "retangulo", (0.365, 0.25, 0.615, 0.50)),
    Zona("Mão esquerda", EXTREMIDADE, "retangulo", (0.0, 0.18, 0.14, 0.37)),
    Zona("Braço esquerdo", EXTREMIDADE, "retangulo", (0.14, 0.20, 0.365, 0.36)),
    Zona("Mão direita", EXTREMIDADE, "retangulo", (0.86, 0.18, 1.0, 0.37)),
    Zona("Braço direito", EXTREMIDADE, "retangulo", (0.615, 0.20, 0.86, 0.36)),
    Zona("Perna (coxa/joelho)", EXTREMIDADE, "retangulo", (0.33, 0.50, 0.64, 0.765)),
]


def identificar(x: float, y: float, zonas: list[Zona] | None = None) -> Zona | None:
    if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
        return None
    for z in (zonas or ZONAS_PADRAO):
        if z.contem(x, y):
            return z
    return None


def carregar_zonas(caminho_json: str | None) -> list[Zona] | None:
    """Lê zonas personalizadas; devolve None se o arquivo não existir ou estiver inválido."""
    if not caminho_json or not os.path.exists(caminho_json):
        return None
    try:
        with open(caminho_json, "r", encoding="utf-8") as f:
            dados = json.load(f)
        out = []
        for d in dados:
            tipo = d["tipo"]
            if tipo not in (PROFUNDO, EXTREMIDADE, PROIBIDO):
                raise ValueError(f"tipo inválido: {tipo}")
            x0, y0, x1, y1 = (float(v) for v in d["caixa"])
            out.append(Zona(str(d["nome"]), tipo, d.get("forma", "retangulo"), (x0, y0, x1, y1)))
        return out or None
    except Exception:
        return None


# Calibradas para o MONOMACHIAtarget.png (hoplita espartano em T: capa, saiote, joelheiras e caneleiras).
# As pernas são tratadas em separado (esquerda/direita) para que clicar no vão entre elas não conte.
ZONAS_MONOMACHIA: list[Zona] = [
    Zona("Virilha (proibido)", PROIBIDO, "retangulo", (0.42, 0.53, 0.58, 0.62)),
    Zona("Pé esquerdo (proibido)", PROIBIDO, "retangulo", (0.34, 0.835, 0.475, 0.95)),
    Zona("Pé direito (proibido)", PROIBIDO, "retangulo", (0.54, 0.835, 0.66, 0.95)),
    Zona("Canela esquerda (proibido)", PROIBIDO, "retangulo", (0.34, 0.73, 0.475, 0.835)),
    Zona("Canela direita (proibido)", PROIBIDO, "retangulo", (0.54, 0.73, 0.66, 0.835)),
    Zona("Cabeça", PROFUNDO, "elipse", (0.42, 0.03, 0.58, 0.235)),
    Zona("Pescoço", PROFUNDO, "retangulo", (0.46, 0.225, 0.54, 0.265)),
    Zona("Tronco", PROFUNDO, "retangulo", (0.37, 0.25, 0.63, 0.60)),
    Zona("Mão esquerda", EXTREMIDADE, "retangulo", (0.02, 0.20, 0.17, 0.36)),
    Zona("Braço esquerdo", EXTREMIDADE, "retangulo", (0.17, 0.21, 0.38, 0.35)),
    Zona("Mão direita", EXTREMIDADE, "retangulo", (0.80, 0.20, 0.97, 0.36)),
    Zona("Braço direito", EXTREMIDADE, "retangulo", (0.62, 0.21, 0.80, 0.35)),
    Zona("Perna esquerda (coxa/joelho)", EXTREMIDADE, "retangulo", (0.34, 0.62, 0.475, 0.73)),
    Zona("Perna direita (coxa/joelho)", EXTREMIDADE, "retangulo", (0.54, 0.62, 0.66, 0.73)),
]


def zonas_para_imagem(caminho_imagem: str | None) -> list[Zona]:
    """Zonas do JSON ao lado da imagem (se houver); senão o conjunto calibrado para aquela imagem."""
    if not caminho_imagem:
        return ZONAS_PADRAO
    base, _ = os.path.splitext(caminho_imagem)
    personalizadas = carregar_zonas(base + "_zonas.json")
    if personalizadas:
        return personalizadas
    if os.path.basename(base).lower().startswith("monomachia"):
        return ZONAS_MONOMACHIA
    return ZONAS_PADRAO
