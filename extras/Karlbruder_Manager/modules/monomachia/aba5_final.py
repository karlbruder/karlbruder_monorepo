"""Aba Final & Desempates: classificados, round robin da final, pódio e resolução de empates."""
from __future__ import annotations

from PySide6.QtCore import Qt, Signal
from PySide6.QtWidgets import (QDialog, QDialogButtonBox, QFormLayout, QGroupBox, QHBoxLayout, QLabel,
                               QLineEdit, QListWidget, QPushButton, QVBoxLayout, QWidget)

from .rules import TAGS, fmt_pontos
from .theme import COR, FAM_TITULO, fonte
from .widgets import (TabelaLutas, aviso, botao, confirmar, executar, item, pedir_texto, rolavel, rotulo, tabela)


class DialogoOrdem(QDialog):
    def __init__(self, parent, torneio, ids):
        super().__init__(parent)
        self.setWindowTitle("Decisão manual de empate")
        self.resize(420, 380)
        v = QVBoxLayout(self)
        v.addWidget(rotulo("Ordene do melhor para o pior (decisão da organização):", "mudo"))
        self.lista = QListWidget()
        for i in ids:
            self.lista.addItem(torneio.nome_atleta(i))
            self.lista.item(self.lista.count() - 1).setData(Qt.ItemDataRole.UserRole, i)
        v.addWidget(self.lista, 1)
        h = QHBoxLayout()
        h.addWidget(botao("▲ Subir", ao_clicar=lambda: self._mover(-1)))
        h.addWidget(botao("▼ Descer", ao_clicar=lambda: self._mover(1)))
        v.addLayout(h)
        self.ed = QLineEdit()
        self.ed.setPlaceholderText("Motivo (obrigatório, fica na auditoria)")
        v.addWidget(self.ed)
        bb = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        bb.accepted.connect(self.accept)
        bb.rejected.connect(self.reject)
        v.addWidget(bb)

    def _mover(self, d):
        r = self.lista.currentRow()
        n = r + d
        if r < 0 or not (0 <= n < self.lista.count()):
            return
        it = self.lista.takeItem(r)
        self.lista.insertItem(n, it)
        self.lista.setCurrentRow(n)

    def ordem(self):
        return [self.lista.item(i).data(Qt.ItemDataRole.UserRole) for i in range(self.lista.count())]


class AbaFinal(QWidget):
    abrir_na_mesa = Signal(str)

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self._montar()
        ctrl.mudou.connect(self.atualizar)
        self.atualizar()

    def _montar(self):
        corpo = QWidget()
        ext = QVBoxLayout(self)
        ext.setContentsMargins(0, 0, 0, 0)
        ext.addWidget(rolavel(corpo))
        raiz = QVBoxLayout(corpo)
        raiz.setSpacing(10)

        gq = QGroupBox("Classificados para a Final (top 4 da fase principal)")
        vq = QVBoxLayout(gq)
        self.lbl_q = QLabel("")
        self.lbl_q.setWordWrap(True)
        vq.addWidget(self.lbl_q)
        h = QHBoxLayout()
        self.bt_final = botao("Confirmar classificados e gerar Final (round robin)", "primario", ao_clicar=self._gerar_final)
        h.addWidget(self.bt_final)
        h.addStretch(1)
        vq.addLayout(h)
        raiz.addWidget(gq)

        meio = QHBoxLayout()
        gf = QGroupBox("Fase Final · 6 lutas (Tabela 1 do regulamento)")
        vf = QVBoxLayout(gf)
        self.tbl_final = TabelaLutas()
        self.tbl_final.setMinimumHeight(230)
        self.tbl_final.abrir_luta.connect(self.abrir_na_mesa.emit)
        vf.addWidget(self.tbl_final)
        self.tbl_rank = tabela(["Pos", "Atleta", "Pontos", "V", "E", "D", "FB"], stretch=1)
        self.tbl_rank.setMaximumHeight(200)
        vf.addWidget(self.tbl_rank)
        meio.addWidget(gf, 3)

        gp = QGroupBox("Pódio")
        vp = QVBoxLayout(gp)
        self.lbl_podio = QLabel("")
        self.lbl_podio.setWordWrap(True)
        self.lbl_podio.setTextFormat(Qt.TextFormat.RichText)
        vp.addWidget(self.lbl_podio)
        vp.addStretch(1)
        meio.addWidget(gp, 2)
        raiz.addLayout(meio, 3)

        gd = QGroupBox("Empates pendentes e desempates")
        vd = QVBoxLayout(gd)
        self.tbl_emp = tabela(["Situação", "Atletas empatados", "Ação"], stretch=1)
        self.tbl_emp.setMaximumHeight(150)
        vd.addWidget(self.tbl_emp)
        self.tbl_des = TabelaLutas()
        self.tbl_des.setMinimumHeight(120)
        self.tbl_des.setMaximumHeight(200)
        self.tbl_des.abrir_luta.connect(self.abrir_na_mesa.emit)
        vd.addWidget(self.tbl_des)
        hb = QHBoxLayout()
        self.bt_concluir = botao("Concluir desempates finalizados", "ok", ao_clicar=self._concluir_desempates)
        hb.addStretch(1)
        hb.addWidget(self.bt_concluir)
        vd.addLayout(hb)
        raiz.addWidget(gd, 2)

    # ------------------------------------------------------------------
    def _gerar_final(self):
        t = self.ctrl.t
        q = t.qualificados()
        if not q["ok"]:
            aviso(self, "Final", q["problema"], True)
            return
        nomes = "\n".join(f"{'AΒΓΔ'[i]} ({i + 1}º): {t.nome_atleta(a)}" for i, a in enumerate(q["ids"]))
        if confirmar(self, "Confirmar classificados", f"Finalistas:\n\n{nomes}\n\nGerar as 6 lutas da final?"):
            ok, _ = executar(self, self.ctrl, lambda: t.gerar_final())
            if ok:
                self.ctrl.checkpoint("final_gerada")

    def _desempate(self, ids, contexto, motivo):
        t = self.ctrl.t
        tipo = "combate extra" if len(ids) == 2 else "round robin entre os empatados"
        if confirmar(self, "Criar desempate", f"Será criado um {tipo} ({len(ids)} atletas), conforme o regulamento. Continuar?"):
            executar(self, self.ctrl, lambda: t.criar_desempate(ids, contexto, motivo))

    def _manual(self, ids, contexto):
        dlg = DialogoOrdem(self, self.ctrl.t, ids)
        if dlg.exec():
            executar(self, self.ctrl, lambda: self.ctrl.t.resolver_manual(contexto, dlg.ordem(), dlg.ed.text()))

    def _concluir_desempates(self):
        t = self.ctrl.t
        n = 0
        for f in [f for f in t.fases if f.tipo == "desempate" and f.status != "concluida"]:
            if all(l.status in ("finalizada", "cancelada") for l in f.lutas):
                ok, _ = executar(self, self.ctrl, lambda f=f: t.concluir_desempate(f.id))
                n += 1 if ok else 0
        if n == 0:
            aviso(self, "Desempates", "Nenhum desempate com todas as lutas finalizadas.")

    # ------------------------------------------------------------------
    def atualizar(self):
        t = self.ctrl.t
        q = t.qualificados()
        if q["ok"]:
            nomes = "  ·  ".join(f"<b>{'AΒΓΔ'[i]}</b> {t.nome_atleta(a)}" for i, a in enumerate(q["ids"]))
            self.lbl_q.setText(nomes)
        else:
            self.lbl_q.setText(f"<span style='color:{COR['alerta']}'>{q['problema']}</span>"
                               + ("<br>Empatados: " + ", ".join(t.nome_atleta(i) for i in q["empate_ids"])
                                  if q["empate_ids"] else ""))
        self.lbl_q.setTextFormat(Qt.TextFormat.RichText)
        self.bt_final.setEnabled(q["ok"] and t.fase("final") is None)

        ff = t.fase("final")
        self.tbl_final.carregar(t, sorted(ff.lutas, key=lambda l: l.ordem) if ff else [])
        self.tbl_rank.setRowCount(0)
        if ff:
            for x in t.classificacao("final"):
                r = self.tbl_rank.rowCount()
                self.tbl_rank.insertRow(r)
                for c, v in enumerate([x.pos, t.nome_atleta(x.atleta_id), fmt_pontos(x.pontos), x.v, x.e, x.d, x.fb]):
                    self.tbl_rank.setItem(r, c, item(v, c != 1, negrito=c == 2))

        podio = t.podio()
        if podio:
            cores = ["#B8860B", "#7C8794", "#A0522D"]
            nomes = ["NIKATOR — Campeão", "2º lugar", "3º lugar"]
            linhas = []
            for i, p in enumerate(podio):
                pend = " <i>(empate pendente)</i>" if p["pendente"] else ""
                linhas.append(f"<p style='font-size:20px'><span style='color:{cores[i]}'><b>{nomes[i]}</b></span><br>"
                              f"{t.nome_atleta(p['atleta_id'])} — {fmt_pontos(p['pontos'])} pts{pend}</p>")
            self.lbl_podio.setText("".join(linhas))
        else:
            self.lbl_podio.setText("<span style='color:%s'>O pódio aparece quando as 6 lutas da final forem finalizadas.</span>" % COR["mudo"])

        # empates pendentes
        pend = t.empates_pendentes()
        self.tbl_emp.setRowCount(0)
        for p in pend:
            r = self.tbl_emp.rowCount()
            self.tbl_emp.insertRow(r)
            self.tbl_emp.setItem(r, 0, item(p["motivo"]))
            self.tbl_emp.setItem(r, 1, item(", ".join(t.nome_atleta(i) for i in p["atletas_ids"])))
            cell = QWidget()
            h = QHBoxLayout(cell)
            h.setContentsMargins(4, 2, 4, 2)
            tipo = "Combate extra" if len(p["atletas_ids"]) == 2 else "Round robin"
            h.addWidget(botao(tipo, "primario", ao_clicar=lambda p=p: self._desempate(p["atletas_ids"], p["contexto"], p["motivo"])))
            h.addWidget(botao("Decisão manual…", ao_clicar=lambda p=p: self._manual(p["atletas_ids"], p["contexto"])))
            self.tbl_emp.setCellWidget(r, 2, cell)
        if not pend:
            self.tbl_emp.insertRow(0)
            self.tbl_emp.setItem(0, 0, item("Nenhum empate pendente."))
        lutas_des = []
        for f in t.fases:
            if f.tipo == "desempate":
                lutas_des.extend(sorted(f.lutas, key=lambda l: l.ordem))
        self.tbl_des.carregar(t, lutas_des)
        self.bt_concluir.setEnabled(any(f.tipo == "desempate" and f.status != "concluida" for f in t.fases))
