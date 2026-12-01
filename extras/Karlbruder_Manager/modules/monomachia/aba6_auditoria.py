"""Aba Auditoria: trilha de tudo que foi alterado."""
from __future__ import annotations

from PySide6.QtWidgets import QHBoxLayout, QLineEdit, QVBoxLayout, QWidget

from .widgets import item, tabela, rotulo


class AbaAuditoria(QWidget):
    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        v = QVBoxLayout(self)
        self.ed = QLineEdit()
        self.ed.setPlaceholderText("Filtrar (ação, luta, atleta, motivo)…")
        self.ed.textChanged.connect(self.atualizar)
        v.addWidget(self.ed)
        self.tbl = tabela(["Data/hora", "Ação", "Alvo", "Detalhe", "Motivo"], stretch=3)
        v.addWidget(self.tbl, 1)
        self.lbl = rotulo("", "mudo")
        v.addWidget(self.lbl)
        ctrl.mudou.connect(self.atualizar)
        self.atualizar()

    def atualizar(self):
        filtro = self.ed.text().strip().casefold()
        regs = [e for e in reversed(self.ctrl.t.auditoria)
                if not filtro or filtro in " ".join(str(x) for x in e.values()).casefold()]
        self.tbl.setRowCount(0)
        for e in regs[:1500]:
            r = self.tbl.rowCount()
            self.tbl.insertRow(r)
            for c, k in enumerate(("ts", "acao", "alvo", "detalhe", "motivo")):
                self.tbl.setItem(r, c, item(e.get(k, "")))
        self.lbl.setText(f"{len(regs)} registro(s)")
