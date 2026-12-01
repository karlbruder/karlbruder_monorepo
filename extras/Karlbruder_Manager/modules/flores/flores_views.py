import sys
import os
import platform
import ctypes
from PySide6.QtWidgets import QApplication, QMainWindow, QWidget, QVBoxLayout, QTabWidget
from PySide6.QtGui import QIcon, QPalette, QColor
from PySide6.QtCore import Qt

from .flowers_rules import TorneioManager
from .aba1_floresinscricao import AbaInscricao
from .aba2_floreschaveamento import AbaChaveamento
from .aba3_floresrodadas import AbaRodadas
from .aba4_floresranking import AbaRanking


def carregar_icone_app():
    nomes_possiveis = [
        "Fiortournament_icon_3.png", "Fiortournament_icon_3.jpg",
        "Fiortournament_icon_2.png", "Fiortournament_icon.png"
    ]
    dir_script = os.path.dirname(os.path.abspath(__file__))
    dir_raiz = os.path.abspath(os.path.join(dir_script, "..", ".."))

    pastas = [
        dir_script, dir_raiz,
        os.path.join(dir_raiz, "assets"),
        os.path.join(dir_raiz, "assets", "images"),
        os.getcwd()
    ]

    for pasta in pastas:
        for nome in nomes_possiveis:
            caminho = os.path.join(pasta, nome)
            if os.path.exists(caminho):
                return os.path.abspath(caminho)
    return None


def aplicar_tema_escuro_forcado(app):
    """Força o tema escuro independentemente das configurações do sistema operacional."""
    app.setStyle("Fusion")
    palette = QPalette()
    palette.setColor(QPalette.ColorRole.Window, QColor(18, 18, 18))
    palette.setColor(QPalette.ColorRole.WindowText, QColor(228, 228, 231))
    palette.setColor(QPalette.ColorRole.Base, QColor(24, 24, 27))
    palette.setColor(QPalette.ColorRole.AlternateBase, QColor(39, 39, 42))
    palette.setColor(QPalette.ColorRole.ToolTipBase, QColor(255, 255, 255))
    palette.setColor(QPalette.ColorRole.ToolTipText, QColor(228, 228, 231))
    palette.setColor(QPalette.ColorRole.Text, QColor(228, 228, 231))
    palette.setColor(QPalette.ColorRole.Button, QColor(39, 39, 42))
    palette.setColor(QPalette.ColorRole.ButtonText, QColor(244, 244, 245))
    palette.setColor(QPalette.ColorRole.BrightText, QColor(239, 68, 68))
    palette.setColor(QPalette.ColorRole.Highlight, QColor(226, 183, 20))
    palette.setColor(QPalette.ColorRole.HighlightedText, QColor(0, 0, 0))
    app.setPalette(palette)


class FloresView(QWidget):
    def __init__(self):
        super().__init__()
        self.manager = TorneioManager()
        self.init_ui()
        self.aplicar_icone()

    def aplicar_icone(self):
        icon_path = carregar_icone_app()
        if icon_path:
            self.setWindowIcon(QIcon(icon_path))

    def init_ui(self):
        layout = QVBoxLayout(self)
        self.tabs = QTabWidget()

        self.tab_inscricao = AbaInscricao(self.manager)
        self.tab_chaveamento = AbaChaveamento(self.manager)
        self.tab_lutas = AbaRodadas(self.manager)
        self.tab_ranking = AbaRanking(self.manager)

        self.tab_chaveamento.chaveamento_gerado.connect(self.tab_lutas.atualizar_combobox_lutas)
        self.tab_lutas.luta_alterada.connect(self.sincronizar_dados)

        self.tabs.currentChanged.connect(self.ao_mudar_aba)

        self.tabs.addTab(self.tab_inscricao, "Inscrição")
        self.tabs.addTab(self.tab_chaveamento, "Chaveamento")
        self.tabs.addTab(self.tab_lutas, "Rodadas / Lutas")
        self.tabs.addTab(self.tab_ranking, "Ranking")

        layout.addWidget(self.tabs)

    def sincronizar_dados(self):
        self.tab_chaveamento.atualizar_cards()
        self.tab_ranking.atualizar_ranking()

    def ao_mudar_aba(self, idx):
        if idx == 1:
            self.tab_chaveamento.atualizar_cards()
        elif idx == 2:
            self.tab_lutas.carregar_luta_selecionada()
        elif idx == 3:
            self.tab_ranking.atualizar_ranking()


if __name__ == "__main__":
    if platform.system() == "Windows":
        try:
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID('compagniadimarte.torneiodasflores.v2.2')
        except Exception:
            pass

    app = QApplication(sys.argv)
    aplicar_tema_escuro_forcado(app)

    icon_path = carregar_icone_app()
    if icon_path:
        app.setWindowIcon(QIcon(icon_path))

    window = QMainWindow()
    window.setWindowTitle("Torneio das Flores v2.2 - Compagnia di Marte")
    if icon_path:
        window.setWindowIcon(QIcon(icon_path))

    window.resize(1300, 800)
    view = FloresView()
    window.setCentralWidget(view)
    window.show()

    sys.exit(app.exec())