"""Janela de transmissão (segundo monitor / captura de janela no OBS): ranking e placar ao vivo."""
from __future__ import annotations

from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QKeySequence, QShortcut
from PySide6.QtWidgets import (QApplication, QComboBox, QHBoxLayout, QLabel, QStackedWidget,
                               QVBoxLayout, QWidget)

from .rules import (BRANCO, NEGRO, ST_ANDAMENTO, ST_AGUARDANDO, ST_PAUSADA, ST_FINALIZADA, ROTULO_STATUS,
                    fmt_pontos, fmt_tempo)
from .theme import COR, FAM_TIMER, FAM_TITULO, MeandroBar, fonte
from .widgets import botao, item, tabela


class JanelaTransmissao(QWidget):
    def __init__(self, ctrl, modo: str = "ranking"):
        super().__init__()
        self.ctrl = ctrl
        self.setWindowTitle("Monomachia — Transmissão")
        self.resize(1280, 720)
        self.por_pagina = 12
        self._pagina = 0
        self.setStyleSheet(f"background:{COR['fundo']};")

        raiz = QVBoxLayout(self)
        raiz.setContentsMargins(30, 18, 30, 12)
        self.lbl_titulo = QLabel("")
        self.lbl_titulo.setFont(fonte(FAM_TITULO, 34, True))
        self.lbl_titulo.setStyleSheet(f"color:{COR['marinho']};background:transparent;")
        self.lbl_sub = QLabel("")
        self.lbl_sub.setFont(fonte(FAM_TITULO, 18))
        self.lbl_sub.setStyleSheet(f"color:{COR['vinho']};background:transparent;")
        raiz.addWidget(self.lbl_titulo)
        raiz.addWidget(self.lbl_sub)
        raiz.addWidget(MeandroBar(16))

        self.pilha = QStackedWidget()
        raiz.addWidget(self.pilha, 1)

        # --- página ranking
        self.tbl = tabela(["#", "Guerreiro", "Pólis", "Pontos", "V-E-D", "FB"], stretch=1)
        self.tbl.setFont(fonte(["Segoe UI", "Arial"], 24))
        self.tbl.verticalHeader().setDefaultSectionSize(52)
        self.tbl.setStyleSheet("QTableWidget{background:transparent;border:none;gridline-color:transparent;}"
                               "QHeaderView::section{font-size:18px;}")
        self.tbl.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self.tbl.setVerticalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
        self.tbl.setSelectionMode(self.tbl.SelectionMode.NoSelection)
        self.pilha.addWidget(self.tbl)

        # --- página placar
        pp = QWidget()
        hp = QHBoxLayout(pp)
        hp.setSpacing(24)
        self.pb, self.pn = self._painel(BRANCO), self._painel(NEGRO)
        centro = QVBoxLayout()
        self.lbl_tempo = QLabel("02:00")
        self.lbl_tempo.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_tempo.setFont(fonte(FAM_TIMER, 120, True))
        self.lbl_estado = QLabel("")
        self.lbl_estado.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_estado.setFont(fonte(FAM_TITULO, 20, True))
        self.lbl_assaltos = QLabel("")
        self.lbl_assaltos.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_assaltos.setFont(fonte(FAM_TITULO, 20))
        for w in (self.lbl_tempo, self.lbl_estado, self.lbl_assaltos):
            w.setStyleSheet("background:transparent;")
            centro.addWidget(w)
        centro.addStretch(1)
        hp.addWidget(self.pb["frame"], 3)
        hp.addLayout(centro, 2)
        hp.addWidget(self.pn["frame"], 3)
        self.pilha.addWidget(pp)

        # --- controles (somem em tela cheia)
        self.barra = QWidget()
        hb = QHBoxLayout(self.barra)
        self.cb_modo = QComboBox()
        for k, txt in (("ranking", "Ranking"), ("placar", "Placar da luta"), ("auto", "Automático")):
            self.cb_modo.addItem(txt, k)
        self.cb_modo.setCurrentIndex(max(0, self.cb_modo.findData(modo)))
        self.cb_modo.currentIndexChanged.connect(self.atualizar)
        self.cb_tela = QComboBox()
        for i, s in enumerate(QApplication.screens()):
            self.cb_tela.addItem(f"Monitor {i + 1} ({s.size().width()}×{s.size().height()})", i)
        hb.addWidget(self.cb_modo)
        hb.addWidget(self.cb_tela)
        hb.addWidget(botao("Tela cheia (F11)", "ouro", ao_clicar=self.alternar_tela_cheia))
        hb.addStretch(1)
        raiz.addWidget(self.barra)

        QShortcut(QKeySequence("F11"), self, activated=self.alternar_tela_cheia)
        QShortcut(QKeySequence("Escape"), self, activated=self._sair_tela_cheia)
        ctrl.mudou.connect(self.atualizar)
        ctrl.tick.connect(self._tempo)
        self._rodizio = QTimer(self)
        self._rodizio.setInterval(7000)
        self._rodizio.timeout.connect(self._proxima_pagina)
        self._rodizio.start()
        self.atualizar()

    def _painel(self, lado):
        claro = lado == BRANCO
        from PySide6.QtWidgets import QFrame
        f = QFrame()
        bg, fg = (COR["branco_lado"], COR["marinho"]) if claro else (COR["negro_lado"], COR["creme"])
        f.setStyleSheet(f"QFrame{{background:{bg};border:4px solid {'#9C8860' if claro else COR['laranja']};border-radius:14px;}}"
                        f"QLabel{{background:transparent;color:{fg};border:none;}}")
        v = QVBoxLayout(f)
        nome, escola, pts, fb = QLabel(""), QLabel(""), QLabel("0"), QLabel("")
        nome.setFont(fonte(FAM_TITULO, 44, True)); nome.setWordWrap(True)
        escola.setFont(fonte(["Segoe UI", "Arial"], 24))
        pts.setFont(fonte(FAM_TIMER, 200, True))
        fb.setFont(fonte(FAM_TITULO, 20, True))
        for w in (nome, escola, pts, fb):
            w.setAlignment(Qt.AlignmentFlag.AlignCenter)
            v.addWidget(w)
        v.addStretch(1)
        return {"frame": f, "nome": nome, "escola": escola, "pts": pts, "fb": fb}

    # ------------------------------------------------------------------
    def alternar_tela_cheia(self):
        if self.isFullScreen():
            self._sair_tela_cheia()
            return
        idx = self.cb_tela.currentData()
        telas = QApplication.screens()
        if idx is not None and 0 <= idx < len(telas):
            self.move(telas[idx].geometry().topLeft())
        self.barra.hide()
        self.showFullScreen()

    def _sair_tela_cheia(self):
        if self.isFullScreen():
            self.showNormal()
            self.barra.show()

    def _modo_efetivo(self) -> str:
        m = self.cb_modo.currentData()
        if m == "auto":
            vivo = any(l.status in (ST_ANDAMENTO, ST_AGUARDANDO, ST_PAUSADA) and l.id == self.ctrl.luta_ativa_id
                       for l in self.ctrl.t.todas_lutas())
            return "placar" if vivo else "ranking"
        return m

    def _proxima_pagina(self):
        if self._modo_efetivo() == "ranking":
            self._pagina += 1
            self._preencher_ranking()

    def atualizar(self):
        t = self.ctrl.t
        self.lbl_titulo.setText(t.nome.upper())
        modo = self._modo_efetivo()
        if modo == "ranking":
            self.pilha.setCurrentIndex(0)
            self._preencher_ranking()
        else:
            self.pilha.setCurrentIndex(1)
            self._preencher_placar()

    def _preencher_ranking(self):
        t = self.ctrl.t
        ctx = "final" if t.fase("final") else "principal"
        linhas = t.classificacao(ctx, somente_ativos=False)
        q = int(t.regras.qualificados)
        paginas = max(1, -(-len(linhas) // self.por_pagina))
        self._pagina %= paginas
        ini = self._pagina * self.por_pagina
        rod = t.rodada_atual()
        self.lbl_sub.setText(("Fase Final · Round Robin" if ctx == "final" else
                              f"Classificação · Rodada {rod}/{t.rodadas_total()}" if rod else "Classificação")
                             + (f"   ({self._pagina + 1}/{paginas})" if paginas > 1 else ""))
        self.tbl.setRowCount(0)
        for x in linhas[ini: ini + self.por_pagina]:
            a = t.atleta(x.atleta_id)
            topo = ctx == "principal" and x.pos <= q and x.jogos + x.byes > 0 or ctx == "final" and x.pos <= 3
            fundo = COR["destaque"] if topo else None
            vals = [x.pos, a.nome + (" ＝" if x.empate and not x.empate_resolvido and x.jogos else ""),
                    a.escola or "—", fmt_pontos(x.pontos, 2), f"{x.v}-{x.e}-{x.d}", x.fb]
            r = self.tbl.rowCount()
            self.tbl.insertRow(r)
            for c, v in enumerate(vals):
                self.tbl.setItem(r, c, item(v, c not in (1, 2), fundo=fundo,
                                            cor=COR["ouro"] if c == 0 else None, negrito=c in (0, 3)))

    def _preencher_placar(self):
        t = self.ctrl.t
        l = t.luta(self.ctrl.luta_ativa_id)
        if not l or l.bye:
            self.lbl_sub.setText("Aguardando a próxima luta")
            return
        r = t.resumo(l)
        A, B = t.atleta(l.branco), t.atleta(l.negro)
        f = t.fase(l.fase_id)
        nf = {"principal": "Principal", "final": "Final"}.get(l.fase_id, f.nome if f else "")
        self.lbl_sub.setText(f"{nf} · Rodada {l.rodada} · {l.mesa}")
        for p, a, pts, lado in ((self.pb, A, r["pb"], BRANCO), (self.pn, B, r["pn"], NEGRO)):
            p["nome"].setText(a.nome)
            p["escola"].setText(a.escola)
            p["pts"].setText(str(pts))
            p["fb"].setText("◆ PRIMEIRO SANGUE" if r["fb"] == lado else "")
        self.lbl_assaltos.setText(f"Assaltos {r['validos']}/{t.regras.max_assaltos}")
        self.lbl_estado.setText("RESULTADO OFICIAL" if l.status == ST_FINALIZADA else ROTULO_STATUS[l.status].upper())
        self._tempo()

    def _tempo(self):
        if self.pilha.currentIndex() != 1:
            return
        l = self.ctrl.t.luta(self.ctrl.luta_ativa_id)
        if not l:
            return
        ms = self.ctrl.t.restante_ms(l)
        self.lbl_tempo.setText(fmt_tempo(ms))
        vermelho = (l.status == ST_ANDAMENTO and ms <= 10_000) or (l.status == ST_AGUARDANDO and l.motivo_fim == "tempo")
        self.lbl_tempo.setStyleSheet(f"background:transparent;color:{COR['erro'] if vermelho else COR['vinho']};")
