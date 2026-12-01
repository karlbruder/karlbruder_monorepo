"""Aba Pareamento: sorteio das Moiras (suíço), revisão manual e publicação da rodada."""
from __future__ import annotations

from PySide6.QtCore import Signal
from PySide6.QtWidgets import QComboBox, QFrame, QHBoxLayout, QInputDialog, QLabel, QVBoxLayout, QWidget

from .rules import RegraErro
from .theme import COR
from .widgets import TabelaLutas, aviso, botao, confirmar, executar, pedir_texto, rotulo


def _chip(texto: str, cor: str) -> QLabel:
    l = QLabel(texto)
    l.setStyleSheet(f"background:{cor};padding:4px 10px;border-radius:9px;font-size:12px;")
    return l


class AbaPareamento(QWidget):
    abrir_na_mesa = Signal(str)

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self._rodada_vista: int | None = None
        self._montar()
        ctrl.mudou.connect(self.atualizar)
        self.atualizar()

    def _montar(self):
        raiz = QVBoxLayout(self)
        raiz.setSpacing(10)
        self.lbl_titulo = rotulo("", "titulo", 20, True)
        raiz.addWidget(self.lbl_titulo)

        bar = QHBoxLayout()
        self.bt_gerar = botao("Gerar pareamento", "primario", ao_clicar=self._gerar)
        self.bt_refazer = botao("Refazer sorteio", ao_clicar=self._refazer)
        self.bt_descartar = botao("Descartar rascunho", "perigo", ao_clicar=self._descartar)
        self.bt_publicar = botao("Publicar rodada", "ouro", ao_clicar=self._publicar)
        for b in (self.bt_gerar, self.bt_refazer, self.bt_descartar, self.bt_publicar):
            bar.addWidget(b)
        bar.addStretch(1)
        bar.addWidget(rotulo("Ver rodada:", "mudo"))
        self.cb_rodada = QComboBox()
        self.cb_rodada.currentIndexChanged.connect(self._mudou_rodada)
        bar.addWidget(self.cb_rodada)
        self.bt_encerrar = botao("Encerrar fase principal antes…", "", "Exceção da organização, com motivo",
                                 self._encerrar_antecipado)
        bar.addWidget(self.bt_encerrar)
        self.bt_mesa = botao("Mudar mesa…", "", "Muda a arena responsável pela luta selecionada", self._mudar_mesa)
        bar.addWidget(self.bt_mesa)
        raiz.addLayout(bar)

        leg = QHBoxLayout()
        leg.addWidget(rotulo("Legenda:", "mudo"))
        leg.addWidget(_chip("erro", COR["p_erro"]))
        leg.addWidget(_chip("revanche", COR["p_revanche"]))
        leg.addWidget(_chip("mesma escola", COR["p_escola"]))
        leg.addWidget(_chip("2º bye", COR["p_bye2"]))
        leg.addStretch(1)
        self.lbl_edicao = rotulo("", "mudo")
        leg.addWidget(self.lbl_edicao)
        raiz.addLayout(leg)

        self.tbl = TabelaLutas()
        self.tbl.trocar.connect(self._trocar)
        self.tbl.abrir_luta.connect(self.abrir_na_mesa.emit)
        raiz.addWidget(self.tbl, 1)

        self.lbl_diag = rotulo("", "mudo")
        self.lbl_diag.setWordWrap(True)
        raiz.addWidget(self.lbl_diag)

    # ------------------------------------------------------------------
    def _rascunho(self):
        return self.ctrl.t.rodada_rascunho()

    def _gerar(self, seed=None, permitir_revanche=False):
        t = self.ctrl.t
        try:
            t.gerar_rodada(seed=seed, permitir_revanche=permitir_revanche)
        except RegraErro as e:
            diag = e.diag or {}
            if diag.get("sem_opcoes") is not None and not permitir_revanche and "revanche" in str(e):
                nomes = ", ".join(t.nome_atleta(i) for i in diag.get("sem_opcoes", [])) or "—"
                if confirmar(self, "Sem pareamento válido",
                             f"{e}\n\nAtletas sem adversário inédito: {nomes}\n\n"
                             "Deseja AUTORIZAR UMA EXCEÇÃO e permitir revanche nesta rodada? "
                             "A decisão será registrada na auditoria."):
                    self._gerar(seed, True)
                return
            aviso(self, "Pareamento", str(e), True)
            return
        self._rodada_vista = self._rascunho()
        self.ctrl.notificar()

    def _refazer(self):
        n = self._rascunho()
        if n is None:
            return
        self._gerar(None, False)

    def _descartar(self):
        if confirmar(self, "Descartar", "Descartar o rascunho desta rodada?"):
            executar(self, self.ctrl, lambda: self.ctrl.t.descartar_rascunho())

    def _publicar(self):
        t = self.ctrl.t
        n = self._rascunho()
        if n is None:
            return
        try:
            exc = t.publicar_rodada(n)
        except RegraErro as e:
            if e.diag and e.diag.get("excecoes"):
                if confirmar(self, "Exceções no pareamento", f"{e}\n\nPublicar mesmo assim (ficará auditado)?"):
                    executar(self, self.ctrl, lambda: t.publicar_rodada(n, aceitar_excecoes=True))
                    self.ctrl.checkpoint(f"rodada_{n}_publicada")
            else:
                aviso(self, "Não foi possível publicar", str(e), True)
            return
        self.ctrl.checkpoint(f"rodada_{n}_publicada")
        self.ctrl.notificar()

    def _trocar(self, a, b):
        t = self.ctrl.t
        n = self._rascunho()
        if n is None:
            return
        na = t.nome_atleta(t.luta(a[0]).atleta_do_lado(a[1]))
        nb = t.nome_atleta(t.luta(b[0]).atleta_do_lado(b[1]))
        if confirmar(self, "Trocar atletas", f"Trocar {na} ↔ {nb}?"):
            executar(self, self.ctrl, lambda: t.trocar_posicoes(n, a, b))
        else:
            self.atualizar()

    def _mudar_mesa(self):
        """Define a arena (Mesa 1, Mesa 2...) responsável pela luta selecionada: é ela quem a opera na rede."""
        t = self.ctrl.t
        lid = self.tbl.luta_id_da_linha(self.tbl.currentRow()) if self.tbl.currentRow() >= 0 else None
        if not lid:
            aviso(self, "Mudar mesa", "Selecione uma luta na tabela.")
            return
        n = max(2, int(t.regras.n_mesas))
        opcoes = [f"Mesa {i + 1}" for i in range(n)]
        atual = t.luta(lid).mesa
        escolha, ok = QInputDialog.getItem(self, "Mudar mesa", f"Arena responsável por esta luta (agora: {atual}):",
                                           opcoes, max(0, opcoes.index(atual)) if atual in opcoes else 0, False)
        if ok:
            executar(self, self.ctrl, lambda: t.definir_mesa(lid, escolha))

    def _encerrar_antecipado(self):
        m = pedir_texto(self, "Encerrar fase principal", "Motivo do encerramento antes de todas as rodadas:")
        if m:
            executar(self, self.ctrl, lambda: self.ctrl.t.encerrar_principal_antecipado(m))

    def _mudou_rodada(self):
        d = self.cb_rodada.currentData()
        if d is not None:
            self._rodada_vista = d
            self._preencher_tabela()

    # ------------------------------------------------------------------
    def atualizar(self):
        t = self.ctrl.t
        f = t.fase_principal()
        try:
            total = t.rodadas_total() if len(t.atletas) >= 2 else 0
        except RegraErro:
            total = 0
        atual = t.rodada_atual()
        rasc = self._rascunho()
        self.lbl_titulo.setText(f"Fase Principal · Suíço · {atual}/{total or '—'} rodadas geradas")

        proxima = atual + 1
        pode_gerar = (rasc is None and total and proxima <= total and len(t.ativos()) >= 2
                      and (proxima == 1 or t.rodada_concluida(proxima - 1)))
        self.bt_gerar.setEnabled(bool(pode_gerar))
        self.bt_gerar.setText(f"Gerar pareamento da rodada {proxima}" if proxima <= (total or 0) else "Todas as rodadas geradas")
        self.bt_refazer.setEnabled(rasc is not None)
        self.bt_descartar.setEnabled(rasc is not None)
        self.bt_publicar.setEnabled(rasc is not None)
        self.bt_encerrar.setEnabled(bool(f and f.publicadas) and not t.principal_concluida() and rasc is None)

        self.cb_rodada.blockSignals(True)
        self.cb_rodada.clear()
        rodadas = sorted({l.rodada for l in f.lutas}) if f else []
        for n in rodadas:
            marca = " (rascunho)" if f and n not in f.publicadas else (" ✔" if t.rodada_concluida(n) else "")
            self.cb_rodada.addItem(f"Rodada {n}{marca}", n)
        if not rodadas:
            self._rodada_vista = None       # outro torneio / sem rodadas: não manter rodada antiga
        else:
            if self._rodada_vista not in rodadas:
                self._rodada_vista = rasc if rasc else rodadas[-1]
            self.cb_rodada.setCurrentIndex(rodadas.index(self._rodada_vista))
        self.cb_rodada.blockSignals(False)
        self._preencher_tabela()

    def _preencher_tabela(self):
        t = self.ctrl.t
        n = self._rodada_vista
        if not n:
            self.tbl.setRowCount(0)
            self.lbl_diag.setText("Cadastre os atletas e gere o pareamento da rodada 1. "
                                  "O sorteio inicial fica registrado (seed) para auditoria.")
            self.lbl_edicao.setText("")
            return
        f = t.fase_principal()
        if f is None:
            self.tbl.setRowCount(0)
            return
        rascunho = n not in f.publicadas
        val = t.validar_rodada(n) if rascunho or True else {}
        self.tbl.carregar(t, t.lutas_da_rodada(n), val["por_luta"], editavel=rascunho)
        self.lbl_edicao.setText("Rascunho: clique em dois atletas para trocá-los" if rascunho else "Rodada publicada")
        d = f.diagnosticos.get(str(n), {})
        partes = []
        if d:
            partes.append(f"Algoritmo: {d.get('algoritmo', '—')}")
            partes.append(f"seed {f.seeds.get(str(n), '—')}")
            partes.append(f"confrontos da mesma escola: {d.get('mesma_escola', '—')}")
            partes.append(f"maior diferença de pontos: {d.get('max_dif_pontos', 0):.2f}")
            if d.get("excecao_segundo_bye"):
                partes.append("⚠ 2º bye inevitável")
            if not d.get("otimo_comprovado", True):
                partes.append("⚠ solução não comprovadamente ótima (instale networkx)")
        byes = [l for l in t.lutas_da_rodada(n) if l.bye]
        if byes:
            partes.append(f"BYE: {t.nome_atleta(byes[0].branco)} (+1 ponto, sem bônus)")
        for g in val["globais"]:
            partes.append("⚠ " + g)
        self.lbl_diag.setText("  ·  ".join(partes))
