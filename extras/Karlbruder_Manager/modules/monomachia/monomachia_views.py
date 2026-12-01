"""
Monomachia - janela principal do módulo (PySide6).

Executar isoladamente (na raiz do projeto):
    python -m modules.monomachia.monomachia_views
"""
from __future__ import annotations

import ctypes
import platform
import sys

from PySide6.QtCore import Qt
from PySide6.QtGui import QIcon
from PySide6.QtWidgets import (QApplication, QHBoxLayout, QLabel, QMainWindow, QMessageBox, QTabWidget,
                               QVBoxLayout, QWidget)

from . import storage
from .aba0_torneio import AbaTorneio
from .aba1_inscricao import AbaInscricao
from .aba2_pareamento import AbaPareamento
from .aba3_mesa import AbaMesa
from .aba4_ranking import AbaRanking
from .aba5_final import AbaFinal
from .aba6_auditoria import AbaAuditoria
from .controller import Controlador
from .theme import COR, Cabecalho, aplicar_tema, carregar_icone_app
from .torneio import Torneio
from .transmissao import JanelaTransmissao

__all__ = ["MonomachiaView", "carregar_icone_app", "aplicar_tema", "criar_janela", "main"]


class MonomachiaView(QWidget):
    def __init__(self, ctrl: Controlador | None = None):
        super().__init__()
        self.ctrl = ctrl or Controlador(self._carregar_inicial())
        self._janelas: list[JanelaTransmissao] = []
        self._montar()
        app = QApplication.instance()
        if app:
            app.aboutToQuit.connect(self.ctrl.salvar)
        self.ctrl.status_msg.connect(lambda m: QMessageBox.warning(self, "Monomachia", m))
        self.ctrl.salvar()

    @staticmethod
    def _carregar_inicial() -> Torneio:
        if storage.existe_salvo():
            try:
                return storage.carregar()
            except Exception as e:                       # arquivo corrompido: preserva e recomeça
                try:
                    import shutil
                    shutil.copy(storage.caminho_padrao(), storage.pasta_dados() / "backups" / "corrompido.json")
                except Exception:
                    pass
                QMessageBox.warning(None, "Monomachia",
                                    f"Não foi possível abrir o torneio salvo ({e}).\n"
                                    "Uma cópia foi guardada em backups/corrompido.json. Iniciando torneio novo.")
        return Torneio("Monomachia")

    def _montar(self):
        raiz = QVBoxLayout(self)
        raiz.setContentsMargins(0, 0, 0, 10)
        raiz.setSpacing(8)

        raiz.addWidget(Cabecalho())
        self.lbl_modo = QLabel("")
        self.lbl_modo.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_modo.setMinimumHeight(30)
        self.lbl_modo.hide()
        raiz.addWidget(self.lbl_modo)

        self.abas = QTabWidget()
        self.a_torneio = AbaTorneio(self.ctrl)
        self.a_insc = AbaInscricao(self.ctrl)
        self.a_pareamento = AbaPareamento(self.ctrl)
        self.a_mesa = AbaMesa(self.ctrl)
        self.a_rank = AbaRanking(self.ctrl)
        self.a_final = AbaFinal(self.ctrl)
        self.a_aud = AbaAuditoria(self.ctrl)
        for w, nome in ((self.a_torneio, "Torneio"), (self.a_insc, "1 · Inscrições"),
                        (self.a_pareamento, "2 · Pareamento"), (self.a_mesa, "3 · Mesa do Juiz"),
                        (self.a_rank, "4 · Ranking"), (self.a_final, "5 · Final e Desempates"),
                        (self.a_aud, "Auditoria")):
            self.abas.addTab(w, nome)
        raiz.addWidget(self.abas, 1)

        self.a_pareamento.abrir_na_mesa.connect(self._ir_para_mesa)
        self.a_final.abrir_na_mesa.connect(self._ir_para_mesa)
        self.a_torneio.abrir_transmissao.connect(self.abrir_transmissao)
        self.a_rank.abrir_transmissao.connect(self.abrir_transmissao)
        self.a_mesa.luta_confirmada.connect(lambda _id: self.ctrl.salvar())
        self.ctrl.modo_mudou.connect(self._aplicar_modo)
        self.ctrl.rede_status.connect(lambda _t: self._faixa_modo())
        self.ctrl.mudou.connect(self._faixa_modo)
        self.ctrl.rede_aviso.connect(lambda m: QMessageBox.warning(self, "Sincronização", m))

    def _aplicar_modo(self, modo: str):
        """Arena: só Torneio (para desconectar), Mesa do Juiz e Ranking. Central/independente: tudo."""
        arena = modo == "arena"
        for w in (self.a_insc, self.a_pareamento, self.a_final, self.a_aud):
            self.abas.setTabVisible(self.abas.indexOf(w), not arena)
        if arena:
            self.abas.setCurrentWidget(self.a_mesa)
        self.window().setWindowTitle("Monomachia — Karlbrüder" + (f"  ·  ARENA {self.ctrl.mesa_arena}" if arena else
                                                                   "  ·  CENTRAL" if modo == "central" else ""))
        self._faixa_modo()

    def _faixa_modo(self):
        modo = self.ctrl.modo
        if modo == "independente":
            self.lbl_modo.hide()
            return
        if modo == "central":
            n = sum(1 for a in (self.ctrl.nucleo.lista_arenas() if self.ctrl.nucleo else []) if a["online"])
            txt, cor = f"CENTRAL · {n} arena(s) online · telão em /telao", COR["marinho"]
        else:
            txt, cor = f"ARENA · {self.ctrl.mesa_arena} · sincronizando com o Central", COR["vinho"]
        self.lbl_modo.setText(txt)
        self.lbl_modo.setStyleSheet(f"background:{cor};color:{COR['creme']};font-weight:700;letter-spacing:1px;")
        self.lbl_modo.show()

    def _ir_para_mesa(self, lid: str):
        self.abas.setCurrentWidget(self.a_mesa)
        self.a_mesa.selecionar(lid)

    def abrir_transmissao(self, modo: str):
        j = JanelaTransmissao(self.ctrl, modo)
        j.setAttribute(Qt.WidgetAttribute.WA_DeleteOnClose)
        self._janelas = [x for x in self._janelas if x.isVisible()] + [j]
        j.show()


def criar_janela() -> tuple[QMainWindow, MonomachiaView]:
    w = QMainWindow()
    w.setWindowTitle("Monomachia — Karlbrüder")
    ic = carregar_icone_app()
    if ic:
        w.setWindowIcon(QIcon(ic))
    w.resize(1440, 880)
    v = MonomachiaView()
    w.setCentralWidget(v)
    return w, v


def main():
    if platform.system() == "Windows":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("karlbruder.monomachia.v1")
        except Exception:
            pass
    app = QApplication.instance() or QApplication(sys.argv)
    aplicar_tema(app)
    ic = carregar_icone_app()
    if ic:
        app.setWindowIcon(QIcon(ic))
    w, _ = criar_janela()
    w.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
