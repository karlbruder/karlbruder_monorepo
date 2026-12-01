"""Identidade visual do Monomachia (cores, fontes, QSS). Ajuste tudo AQUI."""
from __future__ import annotations

import os
from pathlib import Path

from PySide6.QtCore import Qt, QPointF
from PySide6.QtGui import (QColor, QFont, QFontDatabase, QIcon, QPainter, QPainterPath,
                           QPalette, QPen, QPixmap)
from PySide6.QtWidgets import QApplication, QWidget

# ---- Paleta -----------------------------------------------------------------
# Base: preto/ouro/vinho do Karlbrüder (#e2b714 / #a31621) + figuras negras gregas
# (terracota e pergaminho). Lados do duelo seguem o regulamento: leukós / melas.
COR = {
    # Paleta extraída do ícone e do site da Monomachia: pergaminho, vinho, laranja de
    # cerâmica grega e azul-petróleo.
    "fundo": "#F7E6C6",
    "fundo2": "#FCF3DF",        # campos de texto / células
    "painel": "#F1DBB0",
    "painel2": "#EACB96",
    "borda": "#C8A36F",
    "ouro": "#B8662B",          # destaque (laranja queimado, legível sobre creme)
    "ouro_vivo": "#E19861",     # laranja do ícone
    "laranja": "#E19861",
    "vinho": "#642226",
    "vinho_escuro": "#4A171B",
    "marinho": "#022430",
    "terracota": "#B8662B",
    "texto": "#022430",
    "mudo": "#6E5C44",
    "creme": "#F7E6C6",
    "destaque": "#F3CF96",      # linhas do top 4
    "ok": "#2F7A4D",
    "alerta": "#B7791F",
    "erro": "#A82B2B",
    "branco_lado": "#FFFBF0",   # lado branco (leukós)
    "negro_lado": "#022430",    # lado negro (melas)
    # legenda de pareamento (mesma ideia da planilha do mentor, tons claros)
    "p_erro": "#F2B8B5",
    "p_revanche": "#F6C98F",
    "p_escola": "#F3E39A",
    "p_bye2": "#D9C2EE",
}

FAM_TITULO = ["Playfair Display", "Libre Bodoni", "Bodoni MT", "Didot", "Palatino Linotype", "Georgia", "Times New Roman"]
FAM_TEXTO = ["Segoe UI", "Inter", "Helvetica Neue", "Arial"]
FAM_TIMER = ["Bahnschrift", "Consolas", "Courier New", "monospace"]


def fonte(familias, px: int, negrito: bool = False) -> QFont:
    f = QFont()
    f.setFamilies(list(familias))
    f.setPixelSize(int(px))
    f.setBold(negrito)
    return f


def raiz_projeto() -> Path:
    return Path(__file__).resolve().parents[2]


def pastas_assets() -> list[Path]:
    r = raiz_projeto()
    lista = [r / "assets" / "images", r / "assets", Path.cwd() / "assets" / "images", Path.cwd() / "assets"]
    import sys
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        lista = [Path(meipass) / "assets" / "images", Path(meipass) / "assets"] + lista
    return lista


def achar_asset(*nomes: str) -> str | None:
    for pasta in pastas_assets():
        for n in nomes:
            p = pasta / n
            if p.exists():
                return str(p)
    return None


def carregar_icone_app() -> str | None:
    return achar_asset("Monomachia_icon.png", "monomachia_icon.png", "monomachia_logo.png", "Icon.ico", "icon.ico", "logo.png")


def carregar_fontes_extras():
    for pasta in pastas_assets():
        d = pasta.parent / "fonts" if pasta.name == "images" else pasta / "fonts"
        if d.exists():
            for f in d.glob("*.[to]tf"):
                QFontDatabase.addApplicationFont(str(f))


def aplicar_tema(app: QApplication):
    carregar_fontes_extras()
    app.setStyle("Fusion")
    p = QPalette()
    c = lambda k: QColor(COR[k])
    p.setColor(QPalette.ColorRole.Window, c("fundo"))
    p.setColor(QPalette.ColorRole.WindowText, c("texto"))
    p.setColor(QPalette.ColorRole.Base, c("fundo2"))
    p.setColor(QPalette.ColorRole.AlternateBase, c("painel"))
    p.setColor(QPalette.ColorRole.Text, c("texto"))
    p.setColor(QPalette.ColorRole.Button, c("painel2"))
    p.setColor(QPalette.ColorRole.ButtonText, c("texto"))
    p.setColor(QPalette.ColorRole.ToolTipBase, c("painel2"))
    p.setColor(QPalette.ColorRole.ToolTipText, c("texto"))
    p.setColor(QPalette.ColorRole.Highlight, c("laranja"))
    p.setColor(QPalette.ColorRole.HighlightedText, c("marinho"))
    p.setColor(QPalette.ColorRole.PlaceholderText, c("mudo"))
    app.setPalette(p)
    app.setFont(fonte(FAM_TEXTO, 15))
    app.setStyleSheet(QSS)


QSS = f"""
QWidget {{ color: {COR['texto']}; }}
QMainWindow, QDialog {{ background: {COR['fundo']}; }}
QToolTip {{ background: {COR['fundo2']}; color: {COR['texto']}; border: 1px solid {COR['vinho']}; }}
QTabWidget::pane {{ border: 1px solid {COR['borda']}; border-top: 3px solid {COR['vinho']}; background: {COR['fundo']}; }}
QTabBar::tab {{ background: {COR['painel']}; color: {COR['mudo']}; padding: 11px 20px; border: 1px solid {COR['borda']};
  border-bottom: none; margin-right: 3px; font-weight: 700; }}
QTabBar::tab:selected {{ background: {COR['vinho']}; color: {COR['creme']}; border-color: {COR['vinho']}; }}
QTabBar::tab:hover:!selected {{ background: {COR['painel2']}; color: {COR['texto']}; }}
QGroupBox {{ border: 1px solid {COR['borda']}; border-radius: 4px; margin-top: 18px; padding: 16px 10px 10px 10px;
  background: {COR['painel']}; }}
QGroupBox::title {{ subcontrol-origin: margin; left: 12px; padding: 2px 10px; color: {COR['creme']};
  background: {COR['marinho']}; font-weight: 700; }}
QPushButton {{ background: {COR['fundo2']}; border: 1px solid {COR['marinho']}; border-radius: 3px; padding: 8px 14px;
  font-weight: 700; color: {COR['marinho']}; }}
QPushButton:hover {{ background: {COR['painel2']}; }}
QPushButton:pressed {{ background: {COR['painel']}; }}
QPushButton:disabled {{ color: #A39378; border-color: #D3BE95; background: {COR['painel']}; }}
QPushButton[papel="primario"] {{ background: {COR['vinho']}; border-color: {COR['vinho']}; color: {COR['creme']}; }}
QPushButton[papel="primario"]:hover {{ background: #7B2B30; }}
QPushButton[papel="primario"]:disabled {{ background: #A98588; color: #E9DCC4; border-color: #A98588; }}
QPushButton[papel="ouro"] {{ background: {COR['laranja']}; border-color: {COR['marinho']}; color: {COR['marinho']}; }}
QPushButton[papel="ouro"]:hover {{ background: #EBA977; }}
QPushButton[papel="perigo"] {{ background: #F6D3CE; border-color: {COR['erro']}; color: #7A1C1C; }}
QPushButton[papel="perigo"]:hover {{ background: #F1BDB6; }}
QPushButton[papel="ok"] {{ background: {COR['marinho']}; border-color: {COR['marinho']}; color: {COR['creme']}; }}
QPushButton[papel="ok"]:hover {{ background: #0A3B4C; }}
QLineEdit, QTextEdit, QPlainTextEdit, QSpinBox, QDoubleSpinBox, QComboBox {{
  background: {COR['fundo2']}; border: 1px solid {COR['borda']}; border-radius: 3px; padding: 6px 8px;
  selection-background-color: {COR['laranja']}; selection-color: {COR['marinho']}; }}
QLineEdit:focus, QTextEdit:focus, QComboBox:focus, QSpinBox:focus, QDoubleSpinBox:focus {{ border: 2px solid {COR['vinho']}; }}
QComboBox QAbstractItemView {{ background: {COR['fundo2']}; selection-background-color: {COR['laranja']};
  selection-color: {COR['marinho']}; }}
QListWidget {{ background: {COR['fundo2']}; border: 1px solid {COR['borda']}; }}
QCheckBox {{ spacing: 8px; }}
QTableWidget, QTableView {{ background: {COR['fundo2']}; alternate-background-color: #F8EAD0;
  gridline-color: #E3CCA0; border: 1px solid {COR['borda']}; selection-background-color: {COR['laranja']};
  selection-color: {COR['marinho']}; }}
QHeaderView::section {{ background: {COR['marinho']}; color: {COR['creme']}; border: none;
  border-right: 1px solid #0A3B4C; padding: 9px; font-weight: 700; }}
QScrollBar:vertical {{ background: {COR['painel']}; width: 12px; }}
QScrollBar::handle:vertical {{ background: {COR['borda']}; border-radius: 5px; min-height: 28px; }}
QScrollBar:horizontal {{ background: {COR['painel']}; height: 12px; }}
QScrollBar::handle:horizontal {{ background: {COR['borda']}; border-radius: 5px; min-width: 28px; }}
QScrollBar::add-line, QScrollBar::sub-line {{ width: 0; height: 0; }}
QLabel[papel="titulo"] {{ color: {COR['vinho']}; font-weight: 700; }}
QLabel[papel="mudo"] {{ color: {COR['mudo']}; }}
QFrame[papel="cartao"] {{ background: {COR['fundo2']}; border: 1px solid {COR['borda']};
  border-left: 6px solid {COR['vinho']}; border-radius: 3px; }}
QProgressBar {{ background: {COR['fundo2']}; border: 1px solid {COR['borda']}; border-radius: 4px; text-align: center; }}
QProgressBar::chunk {{ background: {COR['vinho']}; }}
QMessageBox {{ background: {COR['fundo']}; }}
QLineEdit, QComboBox, QSpinBox, QDoubleSpinBox {{ min-height: 34px; font-size: 15px; }}
QLineEdit {{ padding: 6px 10px; }}
QPlainTextEdit, QTextEdit {{ font-size: 15px; padding: 8px; }}
QPushButton {{ min-height: 30px; font-size: 14px; }}
QSpinBox, QDoubleSpinBox {{ padding-right: 34px; }}
QSpinBox::up-button, QDoubleSpinBox::up-button {{ subcontrol-origin: border; subcontrol-position: top right;
  width: 30px; border-left: 1px solid {COR['borda']}; border-bottom: 1px solid {COR['borda']}; background: {COR['painel2']}; }}
QSpinBox::down-button, QDoubleSpinBox::down-button {{ subcontrol-origin: border; subcontrol-position: bottom right;
  width: 30px; border-left: 1px solid {COR['borda']}; background: {COR['painel2']}; }}
QSpinBox::up-button:hover, QDoubleSpinBox::up-button:hover, QSpinBox::down-button:hover,
QDoubleSpinBox::down-button:hover {{ background: {COR['laranja']}; }}
QSpinBox::up-arrow, QDoubleSpinBox::up-arrow {{ image: none; width: 0; height: 0;
  border-left: 6px solid transparent; border-right: 6px solid transparent; border-bottom: 8px solid #000000; }}
QSpinBox::down-arrow, QDoubleSpinBox::down-arrow {{ image: none; width: 0; height: 0;
  border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 8px solid #000000; }}
QComboBox {{ padding-right: 36px; }}
QComboBox::drop-down {{ subcontrol-origin: padding; subcontrol-position: center right; width: 32px;
  border-left: 1px solid {COR['borda']}; background: {COR['painel2']}; }}
QComboBox::drop-down:hover {{ background: {COR['laranja']}; }}
QComboBox::down-arrow {{ image: none; width: 0; height: 0; border-left: 6px solid transparent;
  border-right: 6px solid transparent; border-top: 8px solid #000000; }}
QComboBox QLineEdit {{ border: none; background: transparent; padding: 0 4px; min-height: 0; }}
QCheckBox {{ spacing: 10px; font-size: 15px; min-height: 26px; }}
QCheckBox::indicator {{ width: 20px; height: 20px; border: 2px solid {COR['marinho']}; border-radius: 3px;
  background: {COR['fundo2']}; }}
QCheckBox::indicator:checked {{ background: {COR['vinho']}; border-color: {COR['marinho']}; }}
QCheckBox::indicator:hover {{ border-color: {COR['vinho']}; }}
QPushButton[papel="perigo"]:disabled, QPushButton[papel="ok"]:disabled, QPushButton[papel="ouro"]:disabled {{
  background: {COR['painel']}; color: #A39378; border-color: #D3BE95; }}
QScrollArea {{ border: none; background: transparent; }}
QWidget#corpo {{ background: {COR['fundo']}; }}
"""


def _grega(p: QPainter, x0: float, y0: float, s: float, cor: QColor):
    """Um ladrilho de meandro em espiral quadrada (a grega do fundo do site)."""
    u = s / 6.0
    pen = QPen(cor)
    pen.setWidthF(max(1.0, s * 0.045))
    pen.setJoinStyle(Qt.PenJoinStyle.MiterJoin)
    p.setPen(pen)
    pts = [(1, 1), (5, 1), (5, 5), (2, 5), (2, 2), (4, 2), (4, 4), (3, 4)]
    path = QPainterPath(QPointF(x0 + pts[0][0] * u, y0 + pts[0][1] * u))
    for (x, y) in pts[1:]:
        path.lineTo(x0 + x * u, y0 + y * u)
    p.drawPath(path)


class Cabecalho(QWidget):
    """Faixa de topo no estilo do site: pergaminho com grega, ícone, título e plaquinha da data."""

    def __init__(self, subtitulo: str = "16 E 17 DE JANEIRO DE 2027", local: str = "SÃO CARLOS, SP", parent=None):
        super().__init__(parent)
        self.setFixedHeight(112)
        self.subtitulo, self.local = subtitulo, local
        caminho = achar_asset("Monomachia_icon.png", "monomachia_icon.png")
        self._logo = QPixmap(caminho) if caminho else None

    def paintEvent(self, ev):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform)
        w, h = self.width(), self.height()
        p.fillRect(0, 0, w, h, QColor(COR["fundo"]))
        cor = QColor(COR["vinho"]); cor.setAlpha(26)
        s = 44
        y = 0
        while y < h:
            x = 0
            while x < w:
                _grega(p, x, y, s, cor)
                x += s
            y += s
        x = 18
        if self._logo and not self._logo.isNull():
            d = 88
            p.drawPixmap(x, (h - d) // 2, d, d, self._logo)
            x += d + 18
        p.setPen(QColor(COR["marinho"]))
        p.setFont(fonte(FAM_TITULO, 44, True))
        p.drawText(x, 58, "MONOMACHIA")
        f = fonte(FAM_TITULO, 14, True); f.setLetterSpacing(QFont.SpacingType.AbsoluteSpacing, 6)
        p.setPen(QColor(COR["vinho"]))
        p.setFont(f)
        p.drawText(x + 3, 80, "KARLBRÜDER")
        f2 = fonte(FAM_TEXTO, 12, True); f2.setLetterSpacing(QFont.SpacingType.AbsoluteSpacing, 2)
        p.setPen(QColor(COR["marinho"]))
        p.setFont(f2)
        p.drawText(x + 3, 100, "CAMPEONATO DE ESGRIMA HISTÓRICA")
        # plaquinha da data (vinho com sombra azul-petróleo)
        pw, ph = 330, 52
        px, py = w - pw - 26, 20
        p.fillRect(px + 7, py + 7, pw, ph, QColor(COR["marinho"]))
        p.fillRect(px, py, pw, ph, QColor(COR["vinho"]))
        p.fillRect(px, py, 5, ph, QColor(COR["laranja"]))
        p.setPen(QColor(COR["creme"]))
        p.setFont(fonte(FAM_TITULO, 19, True))
        p.drawText(px + 16, py + 33, self.subtitulo)
        p.setPen(QColor(COR["marinho"]))
        f3 = fonte(FAM_TEXTO, 12, True); f3.setLetterSpacing(QFont.SpacingType.AbsoluteSpacing, 2)
        p.setFont(f3)
        p.drawText(px + 2, py + ph + 28, "✦  " + self.local)
        p.setPen(QPen(QColor(COR["vinho"]), 3))
        p.drawLine(0, h - 2, w, h - 2)


class MeandroBar(QWidget):
    """Faixa decorativa de grega (meandro) em ouro."""

    def __init__(self, altura: int = 14, parent=None):
        super().__init__(parent)
        self.setFixedHeight(altura)

    def paintEvent(self, ev):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        h = self.height()
        u = h / 5.0
        pen = QPen(QColor(COR["vinho"]))
        pen.setWidthF(max(1.2, u * 0.55))
        pen.setJoinStyle(Qt.PenJoinStyle.MiterJoin)
        p.setPen(pen)
        pts = [(0, 5), (0, 0), (5, 0), (5, 4), (2, 4), (2, 2), (3, 2)]
        x0, passo = 2.0, 6 * u
        while x0 < self.width():
            path = QPainterPath(QPointF(x0 + pts[0][0] * u, pts[0][1] * u - u * 0.5))
            for (x, y) in pts[1:]:
                path.lineTo(x0 + x * u, y * u + u * 0.1)
            p.drawPath(path)
            x0 += passo
        p.setOpacity(0.55)
        p.drawLine(0, h - 1, self.width(), h - 1)
