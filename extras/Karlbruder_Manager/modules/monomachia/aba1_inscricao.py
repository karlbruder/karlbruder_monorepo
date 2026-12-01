"""Aba Inscrições: cadastro, lote, importação, tags, situação do atleta."""
from __future__ import annotations

from PySide6.QtCore import Qt
from PySide6.QtWidgets import (QCheckBox, QComboBox, QDialog, QDialogButtonBox, QFileDialog, QFormLayout,
                               QGroupBox, QHBoxLayout, QInputDialog, QLabel, QLineEdit, QPlainTextEdit,
                               QVBoxLayout, QWidget)

from . import storage
from .rules import (TAGS, TAGS_DESCRICAO, ATIVO, INATIVO, DESQUALIFICADO, hoplitai_elegivel)
from .theme import COR
from .widgets import aviso, botao, confirmar, executar, item, pedir_texto, rolavel, rotulo, tabela


class DialogoLote(QDialog):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Adicionar vários atletas")
        self.resize(560, 420)
        v = QVBoxLayout(self)
        v.addWidget(rotulo("Um atleta por linha:  Nome ; Pólis/Escola ; Tags (separadas por vírgula)", "mudo"))
        self.txt = QPlainTextEdit()
        self.txt.setPlaceholderText("Aquiles ; Esparta ; Mystai, Neophytoi\nPentesileia ; Atenas ; Amazones")
        v.addWidget(self.txt, 1)
        self.lbl = rotulo("", "mudo")
        v.addWidget(self.lbl)
        self.txt.textChanged.connect(self._previa)
        bb = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        bb.accepted.connect(self.accept)
        bb.rejected.connect(self.reject)
        v.addWidget(bb)

    def linhas(self) -> list[dict]:
        out = []
        for ln in self.txt.toPlainText().splitlines():
            partes = [p.strip() for p in ln.split(";")]
            if partes and partes[0]:
                out.append({"nome": partes[0], "escola": partes[1] if len(partes) > 1 else "",
                            "tags": partes[2] if len(partes) > 2 else ""})
        return out

    def _previa(self):
        self.lbl.setText(f"{len(self.linhas())} atleta(s) serão cadastrados.")


class AbaInscricao(QWidget):
    COLS = ["Cód.", "Atleta", "Pólis / Escola", "Tags", "Situação", "Origem", "Advert."]

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self.editando: str | None = None
        self._montar()
        ctrl.mudou.connect(self.atualizar)
        self.atualizar()

    def _montar(self):
        raiz = QHBoxLayout(self)
        raiz.setSpacing(14)

        gb = QGroupBox("Atleta")
        form = QFormLayout(gb)
        self.ed_nome = QLineEdit(); self.ed_nome.setPlaceholderText("Nome de guerra")
        self.cb_escola = QComboBox(); self.cb_escola.setEditable(True)
        self.cb_escola.lineEdit().setPlaceholderText("Pólis / escola / guilda")
        form.addRow("Nome:", self.ed_nome)
        form.addRow("Pólis / escola:", self.cb_escola)
        self.cks = {}
        for tag in TAGS:
            ck = QCheckBox(tag)
            ck.setToolTip(TAGS_DESCRICAO[tag])
            ck.toggled.connect(self._elegibilidade)
            self.cks[tag] = ck
            form.addRow(ck)
        form.addRow(rotulo("Critérios Hoplitai (precisa de 2 de 3):", "mudo"))
        self.ck35 = QCheckBox("35 anos ou mais")
        self.ckf = QCheckBox("Tem um ou mais filhos")
        self.ckc = QCheckBox("Emprego com carteira assinada")
        for c in (self.ck35, self.ckf, self.ckc):
            c.toggled.connect(self._elegibilidade)
            form.addRow(c)
        self.lbl_hop = rotulo("", "mudo")
        form.addRow(self.lbl_hop)
        self.bt_salvar = botao("Adicionar atleta", "primario", ao_clicar=self._salvar)
        self.bt_cancelar = botao("Cancelar edição", ao_clicar=self._limpar)
        self.bt_cancelar.hide()
        form.addRow(self.bt_salvar)
        form.addRow(self.bt_cancelar)
        self.ed_nome.returnPressed.connect(self._salvar)
        esq = QVBoxLayout()
        esq.addWidget(gb)
        gl = QGroupBox("Em lote")
        vl = QVBoxLayout(gl)
        vl.addWidget(botao("Adicionar vários (colar lista)…", ao_clicar=self._lote))
        vl.addWidget(botao("Importar CSV / Excel…", ao_clicar=self._importar))
        vl.addWidget(botao("Gerar atletas de teste…", ao_clicar=self._testes))
        vl.addWidget(botao("Remover atletas de teste", "perigo", ao_clicar=self._remover_testes))
        esq.addWidget(gl)
        esq.addStretch(1)
        w_esq = QWidget(); w_esq.setLayout(esq)
        sc = rolavel(w_esq)
        sc.setMinimumWidth(400)
        sc.setMaximumWidth(450)
        raiz.addWidget(sc)

        dir_ = QVBoxLayout()
        self.lbl_resumo = rotulo("", "mudo")
        dir_.addWidget(self.lbl_resumo)
        self.tbl = tabela(self.COLS, stretch=1)
        self.tbl.itemDoubleClicked.connect(lambda *_: self._editar())
        dir_.addWidget(self.tbl, 1)
        bar = QHBoxLayout()
        bar.addWidget(botao("Editar", ao_clicar=self._editar))
        bar.addWidget(botao("Desistência / afastamento", ao_clicar=lambda: self._status(INATIVO)))
        bar.addWidget(botao("Reingressar", "ok", ao_clicar=lambda: self._status(ATIVO)))
        bar.addWidget(botao("Desqualificar", "perigo", ao_clicar=lambda: self._status(DESQUALIFICADO)))
        bar.addStretch(1)
        bar.addWidget(botao("Remover", "perigo", ao_clicar=self._remover))
        dir_.addLayout(bar)
        raiz.addLayout(dir_, 1)

    # ------------------------------------------------------------------
    def _elegibilidade(self):
        ok = hoplitai_elegivel(self.ck35.isChecked(), self.ckf.isChecked(), self.ckc.isChecked())
        pede = self.cks["Hoplitai"].isChecked()
        if pede and not ok:
            self.lbl_hop.setText("⚠ Hoplitai solicitada, mas faltam critérios: não será considerada.")
            self.lbl_hop.setStyleSheet(f"color:{COR['alerta']};")
        else:
            self.lbl_hop.setText("Elegível para Hoplitai." if ok else "Não elegível para Hoplitai.")
            self.lbl_hop.setStyleSheet(f"color:{COR['mudo']};")

    def _dados_form(self):
        return dict(nome=self.ed_nome.text(), escola=self.cb_escola.currentText(),
                    tags=[t for t, c in self.cks.items() if c.isChecked()],
                    idade35=self.ck35.isChecked(), filhos=self.ckf.isChecked(), clt=self.ckc.isChecked())

    def _salvar(self):
        t = self.ctrl.t
        d = self._dados_form()
        if self.editando:
            ok, _ = executar(self, self.ctrl, lambda: t.atualizar_atleta(self.editando, **d))
        else:
            dup = t.nomes_duplicados(d["nome"])
            if dup and not confirmar(self, "Homônimo",
                                     f"Já existe “{dup[0].nome}” ({dup[0].escola or 'sem escola'}). Cadastrar mesmo assim?"):
                return
            ok, _ = executar(self, self.ctrl, lambda: t.adicionar_atleta(**d))
        if ok:
            self._limpar()
            self.ed_nome.setFocus()

    def _limpar(self):
        self.editando = None
        self.ed_nome.clear()
        self.cb_escola.setCurrentText("")
        for c in list(self.cks.values()) + [self.ck35, self.ckf, self.ckc]:
            c.setChecked(False)
        self.bt_salvar.setText("Adicionar atleta")
        self.bt_cancelar.hide()
        self._elegibilidade()

    def _selecionado(self) -> str | None:
        r = self.tbl.currentRow()
        if r < 0:
            return None
        return self.tbl.item(r, 0).data(Qt.ItemDataRole.UserRole)

    def _editar(self):
        aid = self._selecionado()
        a = self.ctrl.t.atleta(aid) if aid else None
        if not a:
            return
        self.editando = aid
        self.ed_nome.setText(a.nome)
        self.cb_escola.setCurrentText(a.escola)
        for tag, c in self.cks.items():
            c.setChecked(tag in a.tags)
        self.ck35.setChecked(a.idade35); self.ckf.setChecked(a.filhos); self.ckc.setChecked(a.clt)
        self.bt_salvar.setText("Salvar alterações")
        self.bt_cancelar.show()
        self._elegibilidade()

    def _status(self, novo: str):
        aid = self._selecionado()
        if not aid:
            return
        t = self.ctrl.t
        a = t.atleta(aid)
        motivo = ""
        if novo != ATIVO:
            m = pedir_texto(self, "Motivo", f"Motivo para marcar {a.nome} como {novo}:")
            if m is None:
                return
            motivo = m
        ok, abertas = executar(self, self.ctrl, lambda: t.alterar_status(aid, novo, motivo))
        if ok and abertas:
            aviso(self, "Luta em aberto",
                  f"{a.nome} tem {len(abertas)} luta(s) em aberto. Na aba Mesa do Juiz, registre "
                  "W.O./abandono ou cancele a luta.")

    def _remover(self):
        aid = self._selecionado()
        if aid and confirmar(self, "Remover", "Remover este atleta?"):
            executar(self, self.ctrl, lambda: self.ctrl.t.remover_atleta(aid))

    def _lote(self):
        dlg = DialogoLote(self)
        if dlg.exec():
            ok, r = executar(self, self.ctrl, lambda: self.ctrl.t.importar_lote(dlg.linhas()))
            if ok:
                aviso(self, "Cadastro em lote", f"Criados: {r['criados']}  ·  Já existiam: {r['inalterados']}"
                      + ("\n\n" + "\n".join(r["avisos"][:8]) if r["avisos"] else ""))

    def _importar(self):
        p, _ = QFileDialog.getOpenFileName(self, "Importar atletas", "", "Planilhas (*.csv *.xlsx *.xlsm)")
        if not p:
            return
        try:
            linhas = storage.ler_atletas_arquivo(p)
        except Exception as e:
            aviso(self, "Erro ao ler arquivo", str(e), True)
            return
        ok, r = executar(self, self.ctrl, lambda: self.ctrl.t.importar_lote(linhas))
        if ok:
            aviso(self, "Importação", f"Criados: {r['criados']}  ·  Já existiam (ignorados): {r['inalterados']}"
                  + ("\n\n" + "\n".join(r["avisos"][:8]) if r["avisos"] else ""))

    def _testes(self):
        n, ok = QInputDialog.getInt(self, "Atletas de teste", "Quantidade:", 60, 2, 200)
        if ok:
            executar(self, self.ctrl, lambda: self.ctrl.t.gerar_testes(n))

    def _remover_testes(self):
        if confirmar(self, "Remover testes", "Remover os atletas de teste que ainda não têm lutas?"):
            ok, n = executar(self, self.ctrl, lambda: self.ctrl.t.remover_testes())
            if ok:
                aviso(self, "Testes", f"{n} atleta(s) de teste removido(s).")

    # ------------------------------------------------------------------
    def atualizar(self):
        t = self.ctrl.t
        sel = self._selecionado()
        self.cb_escola.blockSignals(True)
        atual = self.cb_escola.currentText()
        self.cb_escola.clear()
        self.cb_escola.addItems(t.escolas())
        self.cb_escola.setCurrentText(atual)
        self.cb_escola.blockSignals(False)
        self.tbl.setRowCount(0)
        cores = {ATIVO: COR["ok"], INATIVO: COR["alerta"], DESQUALIFICADO: COR["erro"]}
        for a in t.atletas:
            r = self.tbl.rowCount()
            self.tbl.insertRow(r)
            tags = ", ".join(t.tags_efetivas(a))
            extra = [x for x in a.tags if x not in t.tags_efetivas(a)]
            if extra:
                tags += f"  (sem critérios: {', '.join(extra)})"
            adv = t.advertencias_total(a.id)
            vals = [(a.id, True), (a.nome, False), (a.escola or "—", False), (tags or "—", False),
                    (a.status, True), (a.origem, True), (adv or "", True)]
            for c, (v, centro) in enumerate(vals):
                it = item(v, centro, cor=cores[a.status] if c == 4 else None,
                          dado=a.id if c == 0 else None)
                self.tbl.setItem(r, c, it)
            if a.id == sel:
                self.tbl.selectRow(r)
        cont = {}
        for a in t.atletas:
            k = a.escola or "(sem escola)"
            cont[k] = cont.get(k, 0) + 1
        maior = max(cont.items(), key=lambda kv: kv[1]) if cont else None
        self.lbl_resumo.setText(f"{len(t.atletas)} inscritos · {len(t.ativos())} ativos · {len(cont)} escolas"
                                + (f" · maior delegação: {maior[0]} ({maior[1]})" if maior else ""))
