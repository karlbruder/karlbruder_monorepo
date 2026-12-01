"""Aba Ranking: classificação em tempo real da fase principal + vencedores por tag."""
from __future__ import annotations

from datetime import datetime

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (QCheckBox, QFileDialog, QHBoxLayout, QLineEdit, QTabWidget, QVBoxLayout,
                               QWidget)

from . import exports
from .rules import TAGS, TAGS_DESCRICAO, fmt_pontos, fmt_fracao, normalizar_texto
from .theme import COR
from .widgets import aviso, botao, item, rotulo, tabela


class AbaRanking(QWidget):
    abrir_transmissao = Signal(str)
    COLS = ["Pos", "Atleta", "Pólis / Escola", "Tags", "Pontos", "V", "E", "D", "Byes", "FB",
            "Pró", "Contra", "Adv.", "Situação"]

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self._montar()
        ctrl.mudou.connect(self.atualizar)
        self.atualizar()

    def _montar(self):
        raiz = QVBoxLayout(self)
        bar = QHBoxLayout()
        self.ed_busca = QLineEdit()
        self.ed_busca.setPlaceholderText("Buscar atleta ou escola…")
        self.ed_busca.textChanged.connect(self.atualizar)
        self.ck_inativos = QCheckBox("Mostrar inativos")
        self.ck_inativos.setChecked(True)
        self.ck_inativos.toggled.connect(self.atualizar)
        bar.addWidget(self.ed_busca, 1)
        bar.addWidget(self.ck_inativos)
        bar.addWidget(botao("Exportar Excel", "ok", ao_clicar=self._excel))
        bar.addWidget(botao("Ranking ao vivo (janela)", "ouro", ao_clicar=lambda: self.abrir_transmissao.emit("ranking")))
        raiz.addLayout(bar)

        self.abas = QTabWidget()
        w1 = QWidget(); v1 = QVBoxLayout(w1)
        self.tbl = tabela(self.COLS, stretch=1)
        v1.addWidget(self.tbl)
        self.lbl_nota = rotulo("", "mudo")
        self.lbl_nota.setWordWrap(True)
        v1.addWidget(self.lbl_nota)
        self.abas.addTab(w1, "Classificação geral")
        w2 = QWidget(); v2 = QVBoxLayout(w2)
        self.tbl_tags = tabela(["Tag", "Critério", "Atletas", "Líder / vencedor", "Pólis", "Pontos", "Situação"], stretch=1)
        v2.addWidget(self.tbl_tags)
        v2.addWidget(rotulo("A tag vale a melhor posição no ranking geral da fase principal. "
                            "Possuir tag não impede avançar à final.", "mudo"))
        self.abas.addTab(w2, "Categorias (tags)")
        raiz.addWidget(self.abas, 1)
        self.lbl_hora = rotulo("", "mudo")
        raiz.addWidget(self.lbl_hora)

    def _excel(self):
        from PySide6.QtWidgets import QFileDialog
        p, _ = QFileDialog.getSaveFileName(self, "Exportar Excel", "Monomachia_Resultados.xlsx", "Excel (*.xlsx)")
        if p:
            try:
                exports.exportar_excel(self.ctrl.t, p if p.endswith(".xlsx") else p + ".xlsx")
                aviso(self, "Exportado", p)
            except Exception as e:
                aviso(self, "Erro ao exportar", str(e), True)

    def atualizar(self):
        t = self.ctrl.t
        q = int(t.regras.qualificados)
        busca = normalizar_texto(self.ed_busca.text())
        self.tbl.setRowCount(0)
        concluida = t.principal_concluida()
        for x in t.classificacao("principal"):
            a = t.atleta(x.atleta_id)
            if not self.ck_inativos.isChecked() and a.status != "ativo":
                continue
            if busca and busca not in normalizar_texto(a.nome + " " + a.escola):
                continue
            r = self.tbl.rowCount()
            self.tbl.insertRow(r)
            jogou = x.jogos + x.byes > 0
            topo = x.pos <= q and jogou
            fundo = COR["destaque"] if topo else None
            tie = jogou and x.empate and not x.empate_resolvido
            pos_txt = f"{x.pos}" + (" ＝" if tie else "")
            vals = [pos_txt, a.nome, a.escola or "—", ", ".join(t.tags_efetivas(a)) or "—",
                    fmt_pontos(x.pontos), x.v, x.e, x.d, x.byes, x.fb, x.pro, x.contra,
                    t.advertencias_total(a.id) or "", a.status if a.status != "ativo" else ""]
            for c, v in enumerate(vals):
                it = item(v, c not in (1, 2, 3), fundo=fundo, negrito=(c in (0, 4)),
                          cor=(COR["ouro"] if c == 0 and topo else COR["alerta"] if (c == 0 and tie) else None))
                if c == 4:
                    it.setToolTip(f"Exato: {fmt_fracao(x.pontos)}")
                self.tbl.setItem(r, c, it)
        self.lbl_nota.setText(
            f"Os {q} primeiros avançam à fase final. Ordem: pontos de ranking (exatos). First blood (FB) serve apenas "
            "ao pareamento e NÃO desempata a classificação; ＝ indica empate em pontos."
            + ("  ✔ Fase principal concluída." if concluida else ""))

        # categorias
        self.tbl_tags.setRowCount(0)
        v = t.vencedores_tags()
        for tag in TAGS:
            r = self.tbl_tags.rowCount()
            self.tbl_tags.insertRow(r)
            d = v[tag]
            if not d:
                vals = [tag, TAGS_DESCRICAO[tag], 0, "—", "—", "", "sem atletas"]
            else:
                lid = t.atleta(d["vencedor"]) if d["vencedor"] else None
                if lid:
                    nome, escola = lid.nome, lid.escola
                    pts = next((x.pontos for x in t.classificacao("principal") if x.atleta_id == lid.id), None)
                else:
                    nome = "EMPATE: " + ", ".join(t.nome_atleta(i) for i in d["empatados"])
                    escola, pts = "", None
                vals = [tag, TAGS_DESCRICAO[tag], d["total"], nome, escola or "—",
                        fmt_pontos(pts) if pts is not None else "",
                        ("vencedor definido" if concluida else "líder atual") if lid else "desempate pendente"]
            for c, val in enumerate(vals):
                self.tbl_tags.setItem(r, c, item(val, c in (2, 5), negrito=(c == 3)))
        self.lbl_hora.setText("Atualizado às " + datetime.now().strftime("%H:%M:%S"))
