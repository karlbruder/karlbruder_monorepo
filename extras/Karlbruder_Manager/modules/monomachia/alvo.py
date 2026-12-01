"""Boneco de alvo interativo: clique na área atingida e o assalto é registrado."""
from __future__ import annotations

import os

from PySide6.QtCore import QRectF, Qt, QTimer, Signal
from PySide6.QtGui import QBrush, QColor, QCursor, QPainter, QPen, QPixmap
from PySide6.QtWidgets import QWidget

from . import zonas as Z
from .theme import COR, achar_asset, fonte, FAM_TEXTO

_COR_TIPO = {
    Z.PROFUNDO: QColor(100, 34, 38),      # vinho
    Z.EXTREMIDADE: QColor(225, 152, 97),  # laranja
    Z.PROIBIDO: QColor(190, 40, 40),      # vermelho
}


class AlvoWidget(QWidget):
    zona_clicada = Signal(str, str)       # (nome da zona, tipo)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumSize(260, 400)
        self.setMouseTracking(True)
        self._mostrar_todas = False
        self._hover: Z.Zona | None = None
        self._sel: Z.Zona | None = None
        self._clique = None               # (QPointF, cor)
        self._img_rect = QRectF()
        caminho = achar_asset("MONOMACHIAtarget.png", "MONOMACHIAtarget.PNG", "HEMAtarget.png")
        self._pix = QPixmap(caminho) if caminho else None
        self._zonas = Z.zonas_para_imagem(caminho)
        self._fade = QTimer(self)
        self._fade.setSingleShot(True)
        self._fade.setInterval(450)
        self._fade.timeout.connect(self._limpar_clique)

    def selecionar(self, nome: str | None):
        """Marca (de forma persistente) a zona aguardando a escolha do lado; None limpa."""
        self._sel = next((z for z in self._zonas if z.nome == nome), None) if nome else None
        self.update()

    def mostrar_zonas(self, sim: bool):
        self._mostrar_todas = bool(sim)
        self.update()

    # ---- geometria -------------------------------------------------------
    def _calc_rect(self) -> QRectF:
        w, h = self.width(), self.height()
        if self._pix and not self._pix.isNull():
            pw, ph = self._pix.width(), self._pix.height()
            esc = min(w / pw, h / ph)
            iw, ih = pw * esc, ph * esc
            return QRectF((w - iw) / 2, (h - ih) / 2, iw, ih)
        # sem imagem: usa proporção de figura em T e desenha as zonas como silhueta
        ih = h
        iw = min(w, h * 0.85)
        return QRectF((w - iw) / 2, 0, iw, ih)

    def _rect_zona(self, z: Z.Zona) -> QRectF:
        r = self._img_rect
        x0, y0, x1, y1 = z.caixa
        return QRectF(r.x() + x0 * r.width(), r.y() + y0 * r.height(),
                      (x1 - x0) * r.width(), (y1 - y0) * r.height())

    def _desenhar_zona(self, p: QPainter, z: Z.Zona, alfa: int, contorno: bool = True):
        cor = QColor(_COR_TIPO[z.tipo])
        cor.setAlpha(alfa)
        p.setBrush(QBrush(cor))
        c = QColor(_COR_TIPO[z.tipo]); c.setAlpha(min(255, alfa + 90))
        p.setPen(QPen(c, 2) if contorno else Qt.PenStyle.NoPen)
        r = self._rect_zona(z)
        if z.forma == "elipse":
            p.drawEllipse(r)
        else:
            p.drawRoundedRect(r, 5, 5)

    # ---- pintura ---------------------------------------------------------
    def paintEvent(self, ev):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setRenderHint(QPainter.RenderHint.SmoothPixmapTransform)
        self._img_rect = self._calc_rect()
        r = self._img_rect
        if self._pix and not self._pix.isNull():
            p.drawPixmap(r.toRect(), self._pix)
        else:
            for z in self._zonas:
                if z.tipo != Z.PROIBIDO:
                    self._desenhar_zona(p, z, 90)
            p.setPen(QColor(COR["mudo"]))
            p.setFont(fonte(FAM_TEXTO, 10))
            p.drawText(QRectF(0, self.height() - 34, self.width(), 32), Qt.AlignmentFlag.AlignCenter,
                       "coloque MONOMACHIAtarget.png\nem assets/images")
        if self._mostrar_todas:
            for z in self._zonas:
                self._desenhar_zona(p, z, 70)
        if self._hover is not None and self.isEnabled():
            self._desenhar_zona(p, self._hover, 120)
            # rótulo da zona sob o mouse
            p.setPen(QColor(COR["marinho"]))
            p.setFont(fonte(FAM_TEXTO, 12, True))
            rot = self._hover.nome + {"profundo": "  +3", "extremidade": "  +1", "proibido": "  ✕"}[self._hover.tipo]
            fm = p.fontMetrics()
            largura = fm.horizontalAdvance(rot) + 18
            caixa = QRectF((self.width() - largura) / 2, 4, largura, 24)
            p.setBrush(QBrush(QColor(COR["creme"])))
            p.setPen(QPen(QColor(COR["marinho"]), 1))
            p.drawRoundedRect(caixa, 4, 4)
            p.drawText(caixa, Qt.AlignmentFlag.AlignCenter, rot)
        if self._sel is not None:
            self._desenhar_zona(p, self._sel, 150)
            r_sel = self._rect_zona(self._sel)
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.setPen(QPen(QColor(COR["marinho"]), 3, Qt.PenStyle.DashLine))
            if self._sel.forma == "elipse":
                p.drawEllipse(r_sel.adjusted(-3, -3, 3, 3))
            else:
                p.drawRoundedRect(r_sel.adjusted(-3, -3, 3, 3), 6, 6)
        if self._clique is not None:
            pt, cor = self._clique
            p.setBrush(QBrush(cor))
            p.setPen(QPen(QColor(255, 255, 255), 2))
            p.drawEllipse(pt, 13, 13)
        if not self.isEnabled():
            p.fillRect(self.rect(), QColor(247, 230, 198, 150))

    # ---- mouse -------------------------------------------------------------
    def _zona_em(self, pt) -> Z.Zona | None:
        r = self._img_rect
        if r.width() <= 0 or r.height() <= 0:
            return None
        return Z.identificar((pt.x() - r.x()) / r.width(), (pt.y() - r.y()) / r.height(), self._zonas)

    def mouseMoveEvent(self, ev):
        z = self._zona_em(ev.position())
        if z != self._hover:
            self._hover = z
            self.setCursor(QCursor(Qt.CursorShape.PointingHandCursor if z else Qt.CursorShape.ArrowCursor))
            self.update()

    def leaveEvent(self, ev):
        self._hover = None
        self.update()

    def mousePressEvent(self, ev):
        if ev.button() != Qt.MouseButton.LeftButton or not self.isEnabled():
            return
        pt = ev.position()
        z = self._zona_em(pt)
        if z is None:
            return
        self._clique = (pt, QColor(_COR_TIPO[z.tipo]))
        self._fade.start()
        self.update()
        self.zona_clicada.emit(z.nome, z.tipo)

    def _limpar_clique(self):
        self._clique = None
        self.update()
