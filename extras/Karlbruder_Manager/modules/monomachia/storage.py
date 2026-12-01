"""Persistência do torneio em JSON (gravação atômica + backups rotativos)."""
from __future__ import annotations

import csv
import json
import os
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

from .torneio import Torneio


def pasta_dados() -> Path:
    base = os.environ.get("MONOMACHIA_DATA")
    p = Path(base) if base else Path.home() / "Monomachia_Dados"
    p.mkdir(parents=True, exist_ok=True)
    (p / "backups").mkdir(exist_ok=True)
    (p / "transmissao").mkdir(exist_ok=True)
    return p


def caminho_padrao() -> Path:
    return pasta_dados() / "torneio_atual.json"


def salvar(t: Torneio, caminho: Path | str | None = None) -> Path:
    caminho = Path(caminho) if caminho else caminho_padrao()
    caminho.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=caminho.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(t.to_dict(), f, ensure_ascii=False, indent=1)
        os.replace(tmp, caminho)           # atômico: nunca deixa arquivo pela metade
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return caminho


def carregar(caminho: Path | str | None = None) -> Torneio:
    caminho = Path(caminho) if caminho else caminho_padrao()
    with open(caminho, "r", encoding="utf-8") as f:
        return Torneio.from_dict(json.load(f))


def existe_salvo() -> bool:
    return caminho_padrao().exists()


def backup(t: Torneio, rotulo: str = "") -> Path:
    nome = datetime.now().strftime("%Y%m%d_%H%M%S") + (f"_{rotulo}" if rotulo else "") + ".json"
    destino = pasta_dados() / "backups" / nome
    salvar(t, destino)
    antigos = sorted((pasta_dados() / "backups").glob("*.json"))
    for velho in antigos[:-40]:            # mantém os 40 mais recentes
        try:
            velho.unlink()
        except OSError:
            pass
    return destino


def ler_atletas_arquivo(caminho: str) -> list[dict]:
    """Lê CSV ou XLSX (colunas: Nome, Escola/Pólis, Tags, 35+, Filhos, CLT)."""
    caminho = str(caminho)
    linhas: list[list] = []
    if caminho.lower().endswith((".xlsx", ".xlsm")):
        import openpyxl
        wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
        for row in wb.active.iter_rows(values_only=True):
            linhas.append(["" if c is None else str(c) for c in row])
    else:
        with open(caminho, "r", encoding="utf-8-sig", newline="") as f:
            amostra = f.read(2048)
            f.seek(0)
            try:
                dialeto = csv.Sniffer().sniff(amostra, delimiters=";,\t")
            except csv.Error:
                dialeto = csv.excel
            linhas = [list(r) for r in csv.reader(f, dialeto)]
    if not linhas:
        return []
    cab = [c.strip().casefold() for c in linhas[0]]

    def col(*nomes):
        for n in nomes:
            for i, c in enumerate(cab):
                if n in c:
                    return i
        return None

    i_nome = col("nome", "guerreiro", "atleta")
    tem_cab = i_nome is not None
    if not tem_cab:
        i_nome, i_escola, i_tags, i_35, i_fil, i_clt = 0, 1, 2, None, None, None
        dados = linhas
    else:
        i_escola = col("escola", "pólis", "polis", "clube", "guilda")
        i_tags = col("tag", "categoria")
        i_35, i_fil, i_clt = col("35"), col("filho"), col("clt", "carteira", "emprego")
        dados = linhas[1:]

    def pega(r, i):
        return r[i].strip() if i is not None and i < len(r) else ""

    out = []
    for r in dados:
        nome = pega(r, i_nome)
        if nome:
            out.append({"nome": nome, "escola": pega(r, i_escola), "tags": pega(r, i_tags),
                        "idade35": pega(r, i_35), "filhos": pega(r, i_fil), "clt": pega(r, i_clt)})
    return out


def _arquivo_rede() -> Path:
    return pasta_dados() / "config_rede.json"


def ler_config_rede() -> dict:
    try:
        return json.loads(_arquivo_rede().read_text(encoding="utf-8"))
    except Exception:
        return {}


def salvar_config_rede(cfg: dict):
    try:
        _arquivo_rede().write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError:
        pass
