"""Exportação do torneio (Excel) com a identidade visual do Monomachia."""
from __future__ import annotations

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from .rules import ROTULO_STATUS, ROTULO_TIPO_CURTO, fmt_fracao
from .torneio import Torneio

PRETO, OURO, VINHO, PERGAMINHO = "14100E", "D4AF37", "7A1020", "F3EBDA"
_fino = Side(style="thin", color="CFC3A8")
_borda = Border(left=_fino, right=_fino, top=_fino, bottom=_fino)


def _cabecalho(ws, titulos, linha=1):
    for c, t in enumerate(titulos, 1):
        cel = ws.cell(row=linha, column=c, value=t)
        cel.fill = PatternFill("solid", start_color=PRETO)
        cel.font = Font(name="Calibri", bold=True, color=OURO, size=11)
        cel.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cel.border = _borda
    ws.row_dimensions[linha].height = 26


def _corpo(ws, linhas, a_partir=2, centro=()):
    for i, dados in enumerate(linhas, start=a_partir):
        for c, v in enumerate(dados, 1):
            cel = ws.cell(row=i, column=c, value=v)
            cel.border = _borda
            cel.fill = PatternFill("solid", start_color=PERGAMINHO if i % 2 == 0 else "FFFFFF")
            cel.alignment = Alignment(horizontal="center" if c in centro else "left", vertical="center")


def _largura(ws):
    for col in ws.columns:
        m = max((len(str(c.value)) for c in col if c.value is not None), default=8)
        ws.column_dimensions[get_column_letter(col[0].column)].width = min(max(m + 3, 10), 46)
    ws.freeze_panes = "A2"


def linhas_ranking(t: Torneio, contexto="principal"):
    out = []
    for x in t.classificacao(contexto):
        a = t.atleta(x.atleta_id)
        out.append([x.pos, a.nome, a.escola or "—", ", ".join(t.tags_efetivas(a)) or "—",
                    round(float(x.pontos), 4), fmt_fracao(x.pontos), x.v, x.e, x.d, x.byes, x.fb,
                    x.pro, x.contra, t.advertencias_total(a.id), a.status,
                    "empate" if x.empate and not x.empate_resolvido and x.jogos else ""])
    return out


TIT_RANK = ["Pos", "Atleta", "Pólis / Escola", "Tags", "Pontos", "Pontos (exato)", "V", "E", "D", "Byes",
            "First bloods", "Placar pró", "Placar contra", "Advertências", "Situação", "Obs."]


def exportar_excel(t: Torneio, caminho: str) -> str:
    wb = Workbook()
    ws = wb.active
    ws.title = "Ranking Geral"
    ws["A1"] = f"{t.nome} — Ranking da Fase Principal"
    ws["A1"].font = Font(name="Georgia", bold=True, size=15, color=VINHO)
    _cabecalho(ws, TIT_RANK, 3)
    _corpo(ws, linhas_ranking(t), 4, centro=(1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14))
    _largura(ws)
    ws.freeze_panes = "A4"

    if t.fase("final"):
        wf = wb.create_sheet("Final")
        _cabecalho(wf, TIT_RANK)
        _corpo(wf, linhas_ranking(t, "final"), centro=(1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14))
        _largura(wf)

    wt = wb.create_sheet("Categorias (Tags)")
    _cabecalho(wt, ["Tag", "Vencedor(a)", "Pólis", "Atletas na categoria", "Situação"])
    linhas = []
    for tag, v in t.vencedores_tags().items():
        if not v:
            linhas.append([tag, "—", "—", 0, "sem atletas"])
            continue
        a = t.atleta(v["vencedor"]) if v["vencedor"] else None
        linhas.append([tag, a.nome if a else "EMPATE: " + ", ".join(t.nome_atleta(i) for i in v["empatados"]),
                       a.escola if a else "", v["total"], "ok" if a else "desempate pendente"])
    _corpo(wt, linhas, centro=(4,))
    _largura(wt)

    wl = wb.create_sheet("Lutas")
    _cabecalho(wl, ["Fase", "Rodada", "Mesa", "Branco", "Negro", "Placar B", "Placar N", "Vencedor",
                    "Pontos B", "Pontos N", "First blood", "Assaltos válidos", "Fim", "Status"])
    linhas = []
    for l in t.todas_lutas():
        r = t.resumo(l)
        venc = ("BYE" if l.bye else "W.O." if l.wo else
                {"branco": t.nome_atleta(l.branco), "negro": t.nome_atleta(l.negro), "empate": "Empate"}[r["vencedor"]]
                ) if l.status == "finalizada" else ""
        fb = t.nome_atleta(l.atleta_do_lado(r["fb"])) if r["fb"] else ""
        linhas.append([l.fase_id, l.rodada, l.mesa, t.nome_atleta(l.branco), t.nome_atleta(l.negro, "—"),
                       r["pb"], r["pn"], venc, round(float(r["pts_b"]), 4), round(float(r["pts_n"]), 4),
                       fb, r["validos"], l.motivo_fim or "", ROTULO_STATUS.get(l.status, l.status)])
    _corpo(wl, linhas, centro=(2, 6, 7, 9, 10, 12))
    _largura(wl)

    wa = wb.create_sheet("Assaltos")
    _cabecalho(wa, ["Luta", "Seq", "Lado", "Tipo", "Status", "Tempo decorrido (s)", "Revisão"])
    linhas = []
    for l in t.todas_lutas():
        for a in l.assaltos:
            linhas.append([l.id, a.seq, a.lado, ROTULO_TIPO_CURTO.get(a.tipo, a.tipo), a.status,
                           round(a.tempo_ms / 1000, 1), "sim" if a.revisao else ""])
    _corpo(wa, linhas, centro=(2, 6, 7))
    _largura(wa)

    wd = wb.create_sheet("Auditoria")
    _cabecalho(wd, ["Data/hora", "Ação", "Alvo", "Detalhe", "Motivo"])
    _corpo(wd, [[e["ts"], e["acao"], e["alvo"], e["detalhe"], e["motivo"]] for e in t.auditoria])
    _largura(wd)
    wb.save(caminho)
    return caminho
