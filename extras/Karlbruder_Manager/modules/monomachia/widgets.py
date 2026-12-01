"""Componentes compartilhados da interface."""
from __future__ import annotations

from PySide6.QtCore import Qt, Signal
from PySide6.QtGui import QBrush, QColor
from PySide6.QtWidgets import (QAbstractItemView, QFrame, QHBoxLayout, QHeaderView, QInputDialog,
                               QLabel, QMessageBox, QScrollArea, QTableWidget, QTableWidgetItem, QVBoxLayout, QWidget)

from .rules import RegraErro, BRANCO, NEGRO, ROTULO_STATUS, ST_FINALIZADA, ST_ANDAMENTO, ST_AGUARDANDO
from .theme import COR


def rotulo(texto: str, papel: str = "", px: int = 0, negrito: bool = False) -> QLabel:
    l = QLabel(texto)
    if papel:
        l.setProperty("papel", papel)
    if px or negrito:
        f = l.font()
        if px:
            f.setPixelSize(px)
        f.setBold(negrito)
        l.setFont(f)
    return l


def botao(texto: str, papel: str = "", dica: str = "", ao_clicar=None):
    from PySide6.QtWidgets import QPushButton
    b = QPushButton(texto)
    if papel:
        b.setProperty("papel", papel)
    if dica:
        b.setToolTip(dica)
    if ao_clicar:
        b.clicked.connect(lambda _=False: ao_clicar())
    return b


def rolavel(corpo: QWidget) -> QScrollArea:
    """Envolve um widget em área rolável: nada fica espremido/cortado em telas pequenas."""
    corpo.setObjectName("corpo")
    sc = QScrollArea()
    sc.setWidgetResizable(True)
    sc.setFrameShape(QFrame.Shape.NoFrame)
    sc.setWidget(corpo)
    return sc


def cartao() -> QFrame:
    f = QFrame()
    f.setProperty("papel", "cartao")
    return f


def aviso(parent, titulo: str, texto: str, erro: bool = False):
    (QMessageBox.critical if erro else QMessageBox.information)(parent, titulo, texto)


def confirmar(parent, titulo: str, texto: str) -> bool:
    r = QMessageBox.question(parent, titulo, texto,
                             QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
                             QMessageBox.StandardButton.No)
    return r == QMessageBox.StandardButton.Yes


def pedir_texto(parent, titulo: str, pergunta: str) -> str | None:
    txt, ok = QInputDialog.getText(parent, titulo, pergunta)
    return txt.strip() if ok else None


def executar(parent, ctrl, fn, notificar: bool = True):
    """Roda uma operação do torneio; mostra RegraErro ao usuário. Retorna (ok, valor)."""
    try:
        v = fn()
    except RegraErro as e:
        QMessageBox.warning(parent, "Regra do torneio", str(e))
        return False, None
    if notificar:
        ctrl.notificar()
    return True, v


def item(texto="", centro=False, cor: str | None = None, fundo: str | None = None,
         dado=None, negrito=False) -> QTableWidgetItem:
    it = QTableWidgetItem(str(texto))
    if centro:
        it.setTextAlignment(Qt.AlignmentFlag.AlignCenter)
    if cor:
        it.setForeground(QBrush(QColor(cor)))
    if fundo:
        it.setBackground(QBrush(QColor(fundo)))
    if dado is not None:
        it.setData(Qt.ItemDataRole.UserRole, dado)
    if negrito:
        f = it.font()
        f.setBold(True)
        it.setFont(f)
    it.setFlags(it.flags() & ~Qt.ItemFlag.ItemIsEditable)
    return it


def tabela(colunas: list[str], stretch: int | None = None) -> QTableWidget:
    t = QTableWidget(0, len(colunas))
    t.setHorizontalHeaderLabels(colunas)
    t.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
    t.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
    t.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
    t.setAlternatingRowColors(True)
    t.verticalHeader().setVisible(False)
    t.verticalHeader().setDefaultSectionSize(34)
    h = t.horizontalHeader()
    h.setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
    if stretch is not None:
        h.setSectionResizeMode(stretch, QHeaderView.ResizeMode.Stretch)
    return t


def cor_status(st: str) -> str:
    return {ST_ANDAMENTO: COR["ok"], ST_AGUARDANDO: COR["alerta"],
            ST_FINALIZADA: COR["ouro"]}.get(st, COR["mudo"])


class TabelaLutas(QTableWidget):
    """Lista de lutas de uma rodada. Em modo editável permite trocar atletas com 2 cliques."""
    abrir_luta = Signal(str)                 # duplo clique -> abrir na Mesa
    trocar = Signal(object, object)          # (luta_id, lado) x (luta_id, lado)

    COLS = ["#", "Mesa", "Lado branco (leukós)", "Lado negro (melas)", "Placar", "Situação", "Observações"]

    def __init__(self, parent=None):
        super().__init__(0, len(self.COLS), parent)
        self.setHorizontalHeaderLabels(self.COLS)
        self.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectItems)
        self.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
        self.verticalHeader().setVisible(False)
        self.verticalHeader().setDefaultSectionSize(40)
        h = self.horizontalHeader()
        h.setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
        h.setSectionResizeMode(2, QHeaderView.ResizeMode.Stretch)
        h.setSectionResizeMode(3, QHeaderView.ResizeMode.Stretch)
        h.setSectionResizeMode(6, QHeaderView.ResizeMode.Stretch)
        self.editavel = False
        self._marcada: tuple | None = None
        self.cellClicked.connect(self._clique)
        self.cellDoubleClicked.connect(self._duplo)

    def carregar(self, torneio, lutas, validacao: dict | None = None, editavel=False):
        self.editavel = editavel
        self._marcada = None
        validacao = validacao or {}
        self.setRowCount(0)
        for l in lutas:
            r = self.rowCount()
            self.insertRow(r)
            probs = validacao.get(l.id, [])
            fundo = None
            if any(p.startswith("erro") for p in probs):
                fundo = COR["p_erro"]
            elif "revanche" in probs:
                fundo = COR["p_revanche"]
            elif "segundo_bye" in probs:
                fundo = COR["p_bye2"]
            elif "escola" in probs:
                fundo = COR["p_escola"]
            res = torneio.resumo(l)
            a, b = torneio.atleta(l.branco), torneio.atleta(l.negro)
            if l.bye:
                placar = "BYE +1"
            elif l.status in (ST_FINALIZADA,) or l.assaltos:
                placar = f"{res['pb']} × {res['pn']}"
            else:
                placar = "—"
            obs = []
            rot = {"revanche": "revanche", "escola": "mesma escola", "segundo_bye": "2º bye",
                   "erro:duplicado": "atleta repetido", "erro:sem_adversario": "sem adversário",
                   "erro:inativo": "atleta inativo", "erro:contra_si": "luta contra si"}
            obs = [rot.get(p, p) for p in probs]
            if l.wo:
                obs.append("W.O.: " + l.wo["motivo"])
            if l.cancelamento:
                obs.append("cancelada: " + l.cancelamento)
            def nome(x):
                return f"{x.nome}  ·  {x.escola}" if x and x.escola else (x.nome if x else "—")
            cels = [
                item(l.ordem, True, fundo=fundo, dado=l.id),
                item(l.mesa, True, fundo=fundo),
                item(nome(a), fundo=fundo, dado=(l.id, BRANCO)),
                item("— (folga)" if l.bye else nome(b), fundo=fundo, dado=(l.id, NEGRO)),
                item(placar, True, fundo=fundo, negrito=True),
                item(ROTULO_STATUS.get(l.status, l.status), True, cor=cor_status(l.status), fundo=fundo),
                item("; ".join(obs), fundo=fundo, cor=COR["alerta"] if obs else None),
            ]
            for c, it in enumerate(cels):
                self.setItem(r, c, it)

    def luta_id_da_linha(self, row: int) -> str | None:
        it = self.item(row, 0)
        return it.data(Qt.ItemDataRole.UserRole) if it else None

    def _clique(self, row, col):
        if not self.editavel or col not in (2, 3):
            return
        pos = self.item(row, col).data(Qt.ItemDataRole.UserRole)
        if not pos:
            return
        if self._marcada is None:
            self._marcada = pos
            self.item(row, col).setBackground(QBrush(QColor(COR["ouro"])))
            self.item(row, col).setForeground(QBrush(QColor("#000")))
        elif self._marcada == pos:
            self._marcada = None
            self.item(row, col).setBackground(QBrush())
            self.item(row, col).setForeground(QBrush(QColor(COR["texto"])))
        else:
            a, b = self._marcada, pos
            self._marcada = None
            self.trocar.emit(a, b)

    def _duplo(self, row, col):
        lid = self.luta_id_da_linha(row)
        if lid:
            self.abrir_luta.emit(lid)
