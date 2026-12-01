"""
Aba Mesa do Juiz: tudo que o juiz de mesa precisa em uma tela.
Relógio corrido de 2 min, até 7 assaltos válidos, pontos 1/3/3, advertências,
first blood, correção/anulação auditadas, W.O. e reabertura de resultado.
"""
from __future__ import annotations

from PySide6.QtCore import Qt, Signal
from PySide6.QtGui import QKeySequence, QShortcut
from PySide6.QtWidgets import (QCheckBox, QPushButton, QComboBox, QDialog, QDialogButtonBox, QFormLayout, QFrame, QGridLayout,
                               QHBoxLayout, QInputDialog, QLabel, QSizePolicy, QVBoxLayout, QWidget)

from .zonas import PROIBIDO
from .rules import (BRANCO, NEGRO, EXTREMIDADE, PROFUNDO, CONTROLE, SEM_PONTUACAO, INCONCLUSIVO, RINGOUT,
                    ROTULO_TIPO, ROTULO_TIPO_CURTO, PONTOS_TIPO, ROTULO_STATUS, RegraErro, fmt_pontos,
                    fmt_tempo, ST_AGENDADA, ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO, ST_FINALIZADA,
                    ST_CANCELADA, ST_RASCUNHO)
from .alvo import AlvoWidget
from .theme import COR, FAM_TEXTO, FAM_TIMER, FAM_TITULO, fonte
from .widgets import aviso, botao, confirmar, item, pedir_texto, rolavel, rotulo, tabela, cor_status


class LadoCard(QFrame):
    pontuou = Signal(str, str)        # lado, tipo (botões)
    advertiu = Signal(str)            # lado

    def __init__(self, lado: str):
        super().__init__()
        self.lado = lado
        claro = lado == BRANCO
        bg = COR["branco_lado"] if claro else COR["negro_lado"]
        fg = COR["marinho"] if claro else COR["creme"]
        borda = "#9C8860" if claro else COR["laranja"]
        self.setObjectName("ladocard")
        self.setMinimumHeight(330)
        self.setMinimumWidth(310)
        self.setStyleSheet(
            f"QFrame#ladocard{{background:{bg};border:3px solid {borda};border-radius:12px;}}"
            f"QFrame#ladocard QLabel{{color:{fg};background:transparent;}}")
        v = QVBoxLayout(self)
        v.setSpacing(4)
        self.lbl_lado = QLabel("LEUKÓS · lado branco" if claro else "MELAS · lado negro")
        self.lbl_lado.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_lado.setFont(fonte(FAM_TITULO, 14, True))
        self.lbl_nome = QLabel("—")
        self.lbl_nome.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_nome.setFont(fonte(FAM_TITULO, 26, True))
        self.lbl_nome.setWordWrap(True)
        self.lbl_nome.setMinimumHeight(40)
        self.lbl_escola = QLabel("")
        self.lbl_escola.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_pts = QLabel("0")
        self.lbl_pts.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_pts.setFont(fonte(FAM_TIMER, 110, True))
        self.lbl_pts.setMinimumHeight(140)
        self.lbl_fb = QLabel("")
        self.lbl_fb.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_fb.setFont(fonte(FAM_TITULO, 14, True))
        self.lbl_fb.setMinimumHeight(22)
        self.lbl_adv = QLabel("")
        self.lbl_adv.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_adv.setWordWrap(True)
        for w in (self.lbl_lado, self.lbl_nome, self.lbl_escola, self.lbl_pts, self.lbl_fb, self.lbl_adv):
            v.addWidget(w)
        teclas = ("Q", "W", "E") if claro else ("I", "O", "P")
        grade = QGridLayout()
        grade.setSpacing(6)
        self.botoes = []
        defs = ((EXTREMIDADE, f"Extremidade +1  [{teclas[0]}]", ""), (PROFUNDO, f"Profundo +3  [{teclas[1]}]", "primario"),
                (CONTROLE, f"Controle +3  [{teclas[2]}]", "primario"))
        for k, (tipo, txt, papel) in enumerate(defs):
            b = botao(txt, papel, "Atalho alternativo ao boneco")
            b.setMinimumHeight(38)
            b.clicked.connect(lambda _=False, t=tipo: self.pontuou.emit(self.lado, t))
            grade.addWidget(b, k // 2, k % 2)
            self.botoes.append(b)
        badv = botao("Advertência  [" + ("Z" if claro else "M") + "]", "")
        badv.setMinimumHeight(38)
        badv.clicked.connect(lambda _=False: self.advertiu.emit(self.lado))
        grade.addWidget(badv, 1, 1)
        self.botoes.append(badv)
        v.addLayout(grade)
        v.addStretch(1)

    def definir(self, nome: str, escola: str, pts: int, fb: bool, adv_luta: int, adv_total: int):
        self.lbl_nome.setText(nome)
        self.lbl_escola.setText(escola)
        self.lbl_pts.setText(str(pts))
        self.lbl_fb.setText("◆ PRIMEIRO SANGUE" if fb else "")
        self.lbl_adv.setText(f"Advertências: {adv_luta} nesta luta · {adv_total} no torneio")

    def habilitar(self, sim: bool):
        for b in self.botoes:
            b.setEnabled(sim)


class DialogoCorrecao(QDialog):
    def __init__(self, parent, seq, lado, tipo):
        super().__init__(parent)
        self.setWindowTitle(f"Corrigir assalto #{seq}")
        f = QFormLayout(self)
        self.cb_lado = QComboBox()
        for k, txt in ((BRANCO, "Lado branco"), (NEGRO, "Lado negro"), ("nenhum", "Ninguém")):
            self.cb_lado.addItem(txt, k)
        self.cb_lado.setCurrentIndex(max(0, self.cb_lado.findData(lado)))
        self.cb_tipo = QComboBox()
        for k in (EXTREMIDADE, PROFUNDO, CONTROLE, SEM_PONTUACAO, INCONCLUSIVO, RINGOUT):
            self.cb_tipo.addItem(ROTULO_TIPO[k], k)
        self.cb_tipo.setCurrentIndex(max(0, self.cb_tipo.findData(tipo)))
        from PySide6.QtWidgets import QLineEdit
        self.ed_motivo = QLineEdit()
        self.ed_motivo.setPlaceholderText("motivo da correção (auditoria)")
        f.addRow("Quem pontuou:", self.cb_lado)
        f.addRow("Resultado:", self.cb_tipo)
        f.addRow("Motivo:", self.ed_motivo)
        bb = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        bb.accepted.connect(self.accept)
        bb.rejected.connect(self.reject)
        f.addRow(bb)


class AbaMesa(QWidget):
    luta_confirmada = Signal(str)

    def __init__(self, ctrl):
        super().__init__()
        self.ctrl = ctrl
        self._pend = None
        self._montar()
        self._atalhos()
        ctrl.mudou.connect(self.atualizar)
        ctrl.tick.connect(self._tempo)
        ctrl.luta_fim.connect(self._ao_fim_de_tempo)
        ctrl.rede_status.connect(lambda txt: self.lbl_rede.setText(txt))
        self.atualizar()

    # ------------------------------------------------------------------
    def _montar(self):
        corpo = QWidget()
        ext = QVBoxLayout(self)
        ext.setContentsMargins(0, 0, 0, 0)
        ext.addWidget(rolavel(corpo))
        raiz = QVBoxLayout(corpo)
        raiz.setSpacing(8)

        topo = QHBoxLayout()
        topo.addWidget(rotulo("Luta:", "titulo"))
        self.cb_luta = QComboBox()
        self.cb_luta.setMinimumWidth(460)
        self.cb_luta.currentIndexChanged.connect(self._escolheu)
        topo.addWidget(self.cb_luta, 1)
        topo.addWidget(botao("Próxima luta →", ao_clicar=self._proxima))
        self.ck_zonas = QCheckBox("Mostrar zonas")
        self.ck_zonas.setToolTip("Exibe as áreas clicáveis sobre o boneco (útil para calibrar a imagem)")
        self.ck_zonas.toggled.connect(lambda v: self.alvo.mostrar_zonas(v))
        topo.addWidget(self.ck_zonas)
        self.lbl_status = QLabel("")
        self.lbl_status.setStyleSheet(f"background:{COR['painel2']};padding:6px 14px;border-radius:10px;font-weight:700;")
        topo.addWidget(self.lbl_status)
        self.lbl_rede = QLabel("")
        self.lbl_rede.setStyleSheet(f"color:{COR['mudo']};font-weight:600;")
        topo.addWidget(self.lbl_rede)
        raiz.addLayout(topo)

        self.lbl_banner = QLabel("")
        self.lbl_banner.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_banner.setMinimumHeight(26)
        self.lbl_banner.setFont(fonte(["Segoe UI", "Arial"], 15, True))
        raiz.addWidget(self.lbl_banner)

        arena = QHBoxLayout()
        arena.setSpacing(12)
        self.card_b = LadoCard(BRANCO)
        self.card_n = LadoCard(NEGRO)
        self.card_b.pontuou.connect(self._registrar)
        self.card_n.pontuou.connect(self._registrar)
        self.card_b.advertiu.connect(self._advertir)
        self.card_n.advertiu.connect(self._advertir)

        # ---- centro: boneco GRANDE (esquerda, altura total) + coluna de controle (direita) ----
        centro = QHBoxLayout()
        centro.setSpacing(10)
        self.alvo = AlvoWidget()
        self.alvo.zona_clicada.connect(self._zona_clicada)
        centro.addWidget(self.alvo, 5)

        ctl = QVBoxLayout()
        ctl.setSpacing(6)
        self.lbl_info = rotulo("", "mudo")
        self.lbl_info.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_info.setWordWrap(True)
        self.lbl_tempo = QLabel("02:00")
        self.lbl_tempo.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_tempo.setFont(fonte(FAM_TIMER, 64, True))
        self.lbl_tempo.setMinimumHeight(84)
        self.lbl_assaltos = QLabel("")
        self.lbl_assaltos.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_assaltos.setWordWrap(True)
        self.lbl_assaltos.setFont(fonte(FAM_TITULO, 15, True))
        self.bt_relogio = botao("▶ INICIAR  [Espaço]", "ouro", "LUTEM: aciona o relógio · ALTO: pausa")
        self.bt_relogio.setMinimumHeight(52)
        self.bt_relogio.setFont(fonte(["Segoe UI", "Arial"], 15, True))
        self.bt_relogio.clicked.connect(self._alternar_relogio)
        self.bt_ajuste = botao("Ajustar relógio…", dica="Ajustar o relógio (com motivo)", ao_clicar=self._ajustar_tempo)
        ctl.addWidget(self.lbl_info)
        ctl.addWidget(self.lbl_tempo)
        ctl.addWidget(self.lbl_assaltos)
        ctl.addWidget(self.bt_relogio)
        ctl.addWidget(self.bt_ajuste)
        ctl.addStretch(1)

        self.lbl_pend = QLabel("Clique na zona atingida no boneco e escolha o lado")
        self.lbl_pend.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_pend.setWordWrap(True)
        self.lbl_pend.setMinimumHeight(54)
        self.lbl_pend.setFont(fonte(["Segoe UI", "Arial"], 14, True))
        ctl.addWidget(self.lbl_pend)
        lados = QHBoxLayout()
        lados.setSpacing(8)
        self.bt_lado_b = QPushButton("◀ LEUKÓS\n[←]")
        self.bt_lado_n = QPushButton("MELAS ▶\n[→]")
        self.bt_lado_b.setStyleSheet(
            f"QPushButton{{background:{COR['branco_lado']};color:{COR['marinho']};border:3px solid #9C8860;"
            "font-size:15px;font-weight:800;border-radius:8px;}}"
            f"QPushButton:hover:enabled{{background:#FFFFFF;border-color:{COR['vinho']};}}"
            "QPushButton:disabled{background:#EADBB8;color:#A39378;border-color:#D3BE95;}")
        self.bt_lado_n.setStyleSheet(
            f"QPushButton{{background:{COR['negro_lado']};color:{COR['creme']};border:3px solid {COR['laranja']};"
            "font-size:15px;font-weight:800;border-radius:8px;}}"
            f"QPushButton:hover:enabled{{background:#0A3B4C;border-color:{COR['vinho']};}}"
            "QPushButton:disabled{background:#B8C2C6;color:#7C8A90;border-color:#CFC2A6;}")
        for b, lado in ((self.bt_lado_b, BRANCO), (self.bt_lado_n, NEGRO)):
            b.setMinimumHeight(96)
            b.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Preferred)
            b.clicked.connect(lambda _=False, ld=lado: self._confirmar_lado(ld))
            lados.addWidget(b)
        ctl.addLayout(lados)
        col = QWidget()
        col.setLayout(ctl)
        col.setMinimumWidth(270)
        col.setMaximumWidth(360)
        centro.addWidget(col, 3)
        caixa_centro = QWidget()
        caixa_centro.setLayout(centro)
        caixa_centro.setMinimumHeight(440)

        arena.addWidget(self.card_b, 3)
        arena.addWidget(caixa_centro, 8)
        arena.addWidget(self.card_n, 3)
        raiz.addLayout(arena, 5)

        # ---- assaltos sem pontos + advertência junto ----------------------------
        faixa = QHBoxLayout()
        faixa.addWidget(rotulo("Assalto sem pontos:", "titulo"))
        self.bt_sem = botao("Sem pontuação [D]", dica="Double, afterblow ou golpe sem qualidade (conta como assalto)")
        self.bt_inc = botao("Sem resolução [F]", dica="Curta distância sem resolver em ~3 s (não conta nos 7)")
        self.bt_ring = botao("Ringout [R]", dica="Assalto reinicia; não pontua")
        self.bt_desf = botao("Desfazer último [⌫]", "perigo")
        self.bt_sem.clicked.connect(lambda: self._registrar("nenhum", SEM_PONTUACAO))
        self.bt_inc.clicked.connect(lambda: self._registrar("nenhum", INCONCLUSIVO))
        self.bt_ring.clicked.connect(lambda: self._registrar("nenhum", RINGOUT))
        self.bt_desf.clicked.connect(self._desfazer)
        for b in (self.bt_sem, self.bt_inc, self.bt_ring, self.bt_desf):
            faixa.addWidget(b)
        faixa.addStretch(1)
        faixa.addWidget(rotulo("Advertência junto ao próximo assalto:", "mudo"))
        self.cb_adv = QComboBox()
        for k, txt in ((None, "nenhuma"), (BRANCO, "Leukós"), (NEGRO, "Melas"), ("ambos", "ambos")):
            self.cb_adv.addItem(txt, k)
        faixa.addWidget(self.cb_adv)
        raiz.addLayout(faixa)

        # ---- registro de assaltos ----------------------------------------------
        self.tbl = tabela(["#", "Lado", "Resultado", "Pontos", "Advert.", "Tempo", "Situação"], stretch=2)
        self.tbl.setMinimumHeight(130)
        self.tbl.setMaximumHeight(200)
        raiz.addWidget(self.tbl, 2)
        rodape = QHBoxLayout()
        self.bt_corrigir = botao("Corrigir assalto…", ao_clicar=self._corrigir)
        self.bt_anular = botao("Anular assalto", "perigo", ao_clicar=self._anular)
        self.bt_confirmar = botao("Revisar e confirmar resultado", "ok", ao_clicar=self._confirmar)
        self.bt_confirmar.setMinimumHeight(44)
        self.bt_antecipar = botao("Encerrar antes (exceção)…", ao_clicar=self._encerrar_antes)
        self.bt_wo = botao("W.O. / abandono…", ao_clicar=self._wo)
        self.bt_cancelar = botao("Cancelar luta…", ao_clicar=self._cancelar)
        self.bt_reabrir = botao("Reabrir resultado…", ao_clicar=self._reabrir)
        for b in (self.bt_corrigir, self.bt_anular):
            rodape.addWidget(b)
        rodape.addStretch(1)
        for b in (self.bt_antecipar, self.bt_wo, self.bt_cancelar, self.bt_reabrir, self.bt_confirmar):
            rodape.addWidget(b)
        raiz.addLayout(rodape)

    def _sem_foco_nos_botoes(self):
        # evita que Espaço/Enter acione o último botão clicado em vez do atalho da mesa
        for b in self.findChildren(QPushButton):
            b.setFocusPolicy(Qt.FocusPolicy.NoFocus)

    def _atalhos(self):
        self._sem_foco_nos_botoes()
        def atalho(tecla, fn):
            s = QShortcut(QKeySequence(tecla), self)
            s.setContext(Qt.ShortcutContext.WidgetWithChildrenShortcut)
            s.activated.connect(fn)
        atalho("Space", self._alternar_relogio)
        atalho("Q", lambda: self._registrar(BRANCO, EXTREMIDADE))
        atalho("W", lambda: self._registrar(BRANCO, PROFUNDO))
        atalho("E", lambda: self._registrar(BRANCO, CONTROLE))
        atalho("I", lambda: self._registrar(NEGRO, EXTREMIDADE))
        atalho("O", lambda: self._registrar(NEGRO, PROFUNDO))
        atalho("P", lambda: self._registrar(NEGRO, CONTROLE))
        atalho("D", lambda: self._registrar("nenhum", SEM_PONTUACAO))
        atalho("F", lambda: self._registrar("nenhum", INCONCLUSIVO))
        atalho("R", lambda: self._registrar("nenhum", RINGOUT))
        atalho("Z", lambda: self._advertir(BRANCO))
        atalho("M", lambda: self._advertir(NEGRO))
        atalho("Backspace", self._desfazer)
        atalho("Left", lambda: self._confirmar_lado(BRANCO))
        atalho("Right", lambda: self._confirmar_lado(NEGRO))
        atalho("Escape", self._cancelar_pend)

    # ------------------------------------------------------------------
    def _luta(self):
        return self.ctrl.t.luta(self.ctrl.luta_ativa_id)

    def selecionar(self, lid: str):
        i = self.cb_luta.findData(lid)
        if i >= 0:
            self.cb_luta.setCurrentIndex(i)

    def _escolheu(self):
        lid = self.cb_luta.currentData()
        if lid and lid != self.ctrl.luta_ativa_id:
            self.ctrl.definir_luta_ativa(lid)
            self._cancelar_pend()
            self.lbl_banner.setText("")
            self.atualizar()
            self.setFocus()

    def _proxima(self):
        t = self.ctrl.t
        atual = self.ctrl.luta_ativa_id
        abertas = [l for l in t.todas_lutas() if l.status in (ST_AGENDADA, ST_PAUSADA, ST_ANDAMENTO, ST_AGUARDANDO)
                   and not l.bye and l.id != atual]
        if abertas:
            self.selecionar(abertas[0].id)
        else:
            self._aviso("Não há outras lutas em aberto.")

    def _aviso(self, texto: str, erro: bool = True):
        cor = COR["erro"] if erro else COR["ok"]
        self.lbl_banner.setStyleSheet(f"color:{cor};")
        self.lbl_banner.setText(texto)

    def _somente_leitura(self, l=None) -> bool:
        """No Central, uma luta que uma arena está operando só pode ser vista (evita conflito)."""
        l = l or self._luta()
        return bool(l) and self.ctrl.modo == "central" and bool(l.dono_remoto)

    def _fazer(self, fn) -> bool:
        """Executa uma ação; erros de regra aparecem no banner (sem diálogo, para não travar a mesa)."""
        if self._somente_leitura():
            self._aviso(f"Luta em operação na {self._luta().mesa} (somente leitura no Central).")
            return False
        try:
            fn()
        except RegraErro as e:
            self._aviso(str(e))
            return False
        self.lbl_banner.setText("")
        self.ctrl.notificar()
        return True

    # ---- ações ---------------------------------------------------------------
    def _alternar_relogio(self):
        l = self._luta()
        if not l:
            return
        t = self.ctrl.t
        if l.status == ST_ANDAMENTO:
            self._fazer(lambda: t.pausar_luta(l.id))
        else:
            self._fazer(lambda: t.iniciar_luta(l.id))

    def _registrar(self, lado, tipo, nota: str = ""):
        l = self._luta()
        if not l:
            return False
        adv = self.cb_adv.currentData()
        avisos = (adv,) if adv else ()
        if self._fazer(lambda: self.ctrl.t.registrar_assalto(l.id, lado, tipo, avisos=avisos, nota=nota)):
            self.cb_adv.setCurrentIndex(0)
            return True
        return False

    # ---- boneco: zona pendente -> escolha do lado ------------------------------
    def _pode_pontuar(self) -> bool:
        l = self._luta()
        return bool(l) and l.status in (ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO) and not self._somente_leitura(l)

    def _zona_clicada(self, nome: str, tipo: str):
        if not self._pode_pontuar():
            self._aviso("Inicie a luta (relógio) antes de registrar pontos.")
            return
        if self._pend and self._pend[0] == nome:      # clicar de novo na mesma zona cancela
            self._cancelar_pend()
            return
        self._pend = (nome, tipo)
        self.alvo.selecionar(nome)
        self.lbl_banner.setText("")
        self._atualizar_pend()

    def _cancelar_pend(self):
        self._pend = None
        self.alvo.selecionar(None)
        self._atualizar_pend()

    def _atualizar_pend(self):
        pend, ok = self._pend, self._pode_pontuar()
        self.bt_lado_b.setEnabled(bool(pend) and ok)
        self.bt_lado_n.setEnabled(bool(pend) and ok)
        if not pend:
            self.bt_lado_b.setText("◀ LEUKÓS\n[←]")
            self.bt_lado_n.setText("MELAS ▶\n[→]")
            self.lbl_pend.setStyleSheet(f"color:{COR['mudo']};")
            self.lbl_pend.setText("Clique na zona atingida e escolha o lado")
            return
        nome, tipo = pend
        if tipo == PROIBIDO:
            self.bt_lado_b.setText("◀ ADVERT.\nLEUKÓS")
            self.bt_lado_n.setText("ADVERT. ▶\nMELAS")
            self.lbl_pend.setStyleSheet(f"color:{COR['erro']};")
            self.lbl_pend.setText(f"⚠ {nome}: não pontua. Advertência a quem golpeou?  (Esc cancela)")
        else:
            self.bt_lado_b.setText("◀ LEUKÓS\n[←]")
            self.bt_lado_n.setText("MELAS ▶\n[→]")
            self.lbl_pend.setStyleSheet(f"color:{COR['vinho']};")
            self.lbl_pend.setText(f"{nome}  +{PONTOS_TIPO[tipo]} — quem pontuou?  (Esc cancela)")

    def _confirmar_lado(self, lado: str):
        """Aplica a zona pendente ao lado escolhido (assalto, ou advertência se for zona proibida)."""
        if not self._pend or not self._pode_pontuar():
            return
        nome, tipo = self._pend
        l = self._luta()
        t = self.ctrl.t
        quem = t.nome_atleta(l.atleta_do_lado(lado))
        if tipo == PROIBIDO:
            if self._fazer(lambda: t.registrar_aviso(l.id, lado, "advertencia", motivo=f"golpe em {nome}")):
                self._cancelar_pend()
                self._aviso(f"⚠ Advertência registrada a {quem} (golpe em {nome}).", erro=False)
            return
        if self._registrar(lado, tipo, nota=nome):
            self._cancelar_pend()
            self._aviso(f"✔ {quem}: {nome}  +{PONTOS_TIPO[tipo]}", erro=False)

    def _advertir(self, lado):
        l = self._luta()
        if l:
            self._fazer(lambda: self.ctrl.t.registrar_aviso(l.id, lado, "advertencia"))

    def _desfazer(self):
        l = self._luta()
        if l:
            self._fazer(lambda: self.ctrl.t.desfazer_ultimo(l.id))

    def _seq_selecionada(self):
        r = self.tbl.currentRow()
        if r < 0:
            self._aviso("Selecione um assalto na tabela.")
            return None
        return self.tbl.item(r, 0).data(Qt.ItemDataRole.UserRole)

    def _corrigir(self):
        l = self._luta()
        seq = self._seq_selecionada()
        if not l or seq is None:
            return
        a = next(x for x in l.assaltos if x.seq == seq)
        dlg = DialogoCorrecao(self, seq, a.lado, a.tipo)
        if dlg.exec():
            motivo = dlg.ed_motivo.text().strip() or "correção da mesa"
            self._fazer(lambda: self.ctrl.t.corrigir_assalto(
                l.id, seq, lado=dlg.cb_lado.currentData(), tipo=dlg.cb_tipo.currentData(), motivo=motivo))

    def _anular(self):
        l = self._luta()
        seq = self._seq_selecionada()
        if l and seq is not None and confirmar(self, "Anular assalto", f"Anular o assalto #{seq}?"):
            self._fazer(lambda: self.ctrl.t.anular_assalto(l.id, seq, "anulado pela mesa"))

    def _ajustar_tempo(self):
        l = self._luta()
        if not l:
            return
        s, ok = QInputDialog.getInt(self, "Ajustar relógio",
                                    "Somar (+) ou subtrair (−) segundos:", 0, -120, 120)
        if not ok or s == 0:
            return
        m = pedir_texto(self, "Motivo", "Motivo do ajuste (fica na auditoria):")
        if m:
            self._fazer(lambda: self.ctrl.t.ajustar_tempo(l.id, s, m))

    def _resumo_texto(self, l) -> str:
        t = self.ctrl.t
        r = t.resumo(l)
        nb, nn = t.nome_atleta(l.branco), t.nome_atleta(l.negro)
        venc = {"branco": f"Vitória de {nb}", "negro": f"Vitória de {nn}", "empate": "EMPATE"}[r["vencedor"]]
        fb = t.nome_atleta(l.atleta_do_lado(r["fb"])) if r["fb"] else "ninguém"
        return (f"{nb}  {r['pb']}  ×  {r['pn']}  {nn}\n\n{venc}\n"
                f"Pontos de ranking:  {nb} {fmt_pontos(r['pts_b'])}  ·  {nn} {fmt_pontos(r['pts_n'])}\n"
                f"Primeiro sangue: {fb}\nAssaltos válidos: {r['validos']}/{t.regras.max_assaltos}\n"
                f"Advertências: {t.avisos_luta(l, BRANCO)} × {t.avisos_luta(l, NEGRO)}")

    def _confirmar(self):
        l = self._luta()
        if not l:
            return
        if l.status != ST_AGUARDANDO:
            self._aviso("A luta só pode ser confirmada após o fim do tempo ou do 7º assalto válido.")
            return
        if confirmar(self, "Confirmar resultado oficial", self._resumo_texto(l) + "\n\nConfirmar?"):
            if self._fazer(lambda: self.ctrl.t.confirmar_resultado(l.id)):
                self.luta_confirmada.emit(l.id)
                self._aviso("Resultado confirmado.", erro=False)
                self._proxima_silenciosa()

    def _proxima_silenciosa(self):
        t = self.ctrl.t
        atual = self.ctrl.luta_ativa_id
        abertas = [l for l in t.todas_lutas() if l.status == ST_AGENDADA and not l.bye and l.id != atual]
        if abertas:
            self.selecionar(abertas[0].id)

    def _encerrar_antes(self):
        l = self._luta()
        if not l:
            return
        m = pedir_texto(self, "Encerramento antecipado",
                        "Exceção (ex.: lesão, decisão dos Athlothetai). Informe o motivo:")
        if m and confirmar(self, "Confirmar", self._resumo_texto(l) + "\n\nEncerrar e confirmar agora?"):
            self._fazer(lambda: self.ctrl.t.confirmar_resultado(l.id, forcar=True, motivo=m))

    def _wo(self):
        l = self._luta()
        if not l:
            return
        t = self.ctrl.t
        opcoes = [f"Lado branco: {t.nome_atleta(l.branco)}", f"Lado negro: {t.nome_atleta(l.negro)}"]
        esc, ok = QInputDialog.getItem(self, "W.O. / abandono", "Quem está ausente / abandonou?", opcoes, 0, False)
        if not ok:
            return
        m = pedir_texto(self, "Motivo", "Motivo do W.O./abandono:")
        if m:
            lado = BRANCO if esc == opcoes[0] else NEGRO
            pts = t.regras.pontos_wo()
            if confirmar(self, "Confirmar W.O.",
                         f"O adversário receberá {pts} ponto(s) de ranking (valor PENDENTE de definição "
                         "no regulamento; ajuste na aba Torneio). O ausente ficará inativo. Confirmar?"):
                self._fazer(lambda: t.registrar_wo(l.id, lado, m))

    def _cancelar(self):
        l = self._luta()
        if not l:
            return
        m = pedir_texto(self, "Cancelar luta", "Motivo do cancelamento (nenhum resultado será criado):")
        if m:
            self._fazer(lambda: self.ctrl.t.cancelar_luta(l.id, m))

    def _reabrir(self):
        l = self._luta()
        if not l:
            return
        m = pedir_texto(self, "Reabrir resultado", "Reabrir exige motivo (auditoria). Motivo:")
        if not m:
            return
        try:
            impactos = self.ctrl.t.reabrir_luta(l.id, m)
        except RegraErro as e:
            self._aviso(str(e))
            return
        self.ctrl.notificar()
        if impactos:
            aviso(self, "Atenção: impacto em fases posteriores", "\n\n".join(impactos))

    def _ao_fim_de_tempo(self, lid: str):
        if lid == self.ctrl.luta_ativa_id:
            self._aviso("⏱ TEMPO ESGOTADO — revise os assaltos e confirme o resultado.", erro=False)

    # ------------------------------------------------------------------
    def _tempo(self):
        l = self._luta()
        if not l:
            return
        t = self.ctrl.t
        ms = t.restante_ms(l)
        self.lbl_tempo.setText(fmt_tempo(ms))
        cor = COR["erro"] if (ms <= 10_000 and l.status == ST_ANDAMENTO) or (
            l.status == ST_AGUARDANDO and l.motivo_fim == "tempo") else (
            COR["alerta"] if l.status == ST_PAUSADA else COR["vinho"])
        self.lbl_tempo.setStyleSheet(f"color:{cor};")

    def atualizar(self):
        t = self.ctrl.t
        # lista de lutas disputáveis
        atual = self.ctrl.luta_ativa_id
        self.cb_luta.blockSignals(True)
        self.cb_luta.clear()
        for l in t.todas_lutas():
            if l.bye or l.status == ST_RASCUNHO:
                continue
            if self.ctrl.modo == "arena" and l.mesa != self.ctrl.mesa_arena:
                continue                               # cada arena opera apenas as lutas da sua mesa
            self.cb_luta.addItem(f"[{ROTULO_STATUS[l.status]}]  {t.rotulo_luta(l)}", l.id)
        if atual and self.cb_luta.findData(atual) >= 0:
            self.cb_luta.setCurrentIndex(self.cb_luta.findData(atual))
        elif self.cb_luta.count():
            self.cb_luta.setCurrentIndex(0)
            self.ctrl.luta_ativa_id = self.cb_luta.currentData()
        else:
            self.ctrl.luta_ativa_id = None
        self.cb_luta.blockSignals(False)

        l = self._luta()
        if not l:
            self.card_b.definir("—", "", 0, False, 0, 0)
            self.card_n.definir("—", "", 0, False, 0, 0)
            self.card_b.habilitar(False); self.card_n.habilitar(False)
            self._cancelar_pend(); self.alvo.setEnabled(False)
            self.tbl.setRowCount(0)
            self.lbl_status.setText("sem luta")
            self.lbl_info.setText("Publique uma rodada na aba Pareamento para começar.")
            self.lbl_assaltos.setText("")
            for b in (self.bt_relogio, self.bt_sem, self.bt_inc, self.bt_ring, self.bt_desf, self.bt_confirmar,
                      self.bt_antecipar, self.bt_wo, self.bt_cancelar, self.bt_reabrir, self.bt_corrigir,
                      self.bt_anular, self.bt_ajuste):
                b.setEnabled(False)
            return

        r = t.resumo(l)
        A, B = t.atleta(l.branco), t.atleta(l.negro)
        self.card_b.definir(A.nome, A.escola, r["pb"], r["fb"] == BRANCO, t.avisos_luta(l, BRANCO),
                            t.advertencias_total(A.id))
        self.card_n.definir(B.nome, B.escola, r["pn"], r["fb"] == NEGRO, t.avisos_luta(l, NEGRO),
                            t.advertencias_total(B.id))
        f = t.fase(l.fase_id)
        nome_fase = {"principal": "Principal", "final": "Final"}.get(l.fase_id, f.nome if f else "")
        self.lbl_info.setText(f"{t.nome} · {nome_fase} · Rodada {l.rodada} · {l.mesa}")
        self.lbl_status.setText(ROTULO_STATUS[l.status].upper())
        self.lbl_status.setStyleSheet(
            f"background:{COR['painel2']};color:{cor_status(l.status)};padding:6px 14px;"
            "border-radius:10px;font-weight:700;")
        self.lbl_assaltos.setText(f"{r['validos']} de {t.regras.max_assaltos} assaltos válidos")

        st = l.status
        pode_pontuar = st in (ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO)
        aberta = st in (ST_AGENDADA, ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO)
        self.card_b.habilitar(pode_pontuar)
        self.card_n.habilitar(pode_pontuar)
        self.alvo.setEnabled(pode_pontuar)
        if not pode_pontuar and self._pend:
            self._cancelar_pend()
        self._atualizar_pend()
        for b in (self.bt_sem, self.bt_inc, self.bt_ring, self.bt_desf):
            b.setEnabled(pode_pontuar)
        self.bt_corrigir.setEnabled(st in (ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO))
        self.bt_anular.setEnabled(st in (ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO))
        self.bt_confirmar.setEnabled(st == ST_AGUARDANDO)
        self.bt_antecipar.setEnabled(st in (ST_ANDAMENTO, ST_PAUSADA))
        self.bt_wo.setEnabled(aberta)
        self.bt_cancelar.setEnabled(aberta)
        self.bt_reabrir.setEnabled(st == ST_FINALIZADA)
        self.bt_ajuste.setEnabled(st in (ST_AGENDADA, ST_PAUSADA))
        self.bt_relogio.setEnabled(st in (ST_AGENDADA, ST_PAUSADA, ST_ANDAMENTO))
        self.bt_relogio.setText({ST_AGENDADA: "▶ INICIAR  (LUTEM)  [Espaço]", ST_PAUSADA: "▶ RETOMAR  [Espaço]",
                                 ST_ANDAMENTO: "⏸ PAUSAR  (ALTO)  [Espaço]"}.get(st, "—"))
        if st == ST_FINALIZADA and not l.wo:
            self.lbl_banner.setStyleSheet(f"color:{COR['ouro']};")
            self.lbl_banner.setText("Resultado oficial confirmado.")

        if self._somente_leitura(l):
            for b in (self.bt_relogio, self.bt_ajuste, self.bt_sem, self.bt_inc, self.bt_ring, self.bt_desf,
                      self.bt_confirmar, self.bt_antecipar, self.bt_wo, self.bt_cancelar, self.bt_reabrir,
                      self.bt_corrigir, self.bt_anular):
                b.setEnabled(False)
            self.card_b.habilitar(False)
            self.card_n.habilitar(False)
            self.alvo.setEnabled(False)
            self._aviso(f"Em operação na {l.mesa}: somente leitura no Central.", erro=False)

        # tabela de assaltos
        sel = self.tbl.currentRow()
        self.tbl.setRowCount(0)
        for a in sorted(l.assaltos, key=lambda x: x.seq):
            row = self.tbl.rowCount()
            self.tbl.insertRow(row)
            anulado = a.status == "anulado"
            advs = [av for av in l.avisos if av.seq == a.seq and av.status == "ativo"]
            advtxt = ", ".join("B" if av.lado == BRANCO else "N" for av in advs)
            lado_txt = {BRANCO: "Branco", NEGRO: "Negro", "nenhum": "—"}[a.lado]
            cor = COR["mudo"] if anulado else None
            sit = "ANULADO" if anulado else ("revisão" if a.revisao else "confirmado")
            vals = [a.seq, lado_txt, ROTULO_TIPO_CURTO[a.tipo] + (f" · {a.nota}" if a.nota else ""),
                    PONTOS_TIPO[a.tipo] if a.lado != "nenhum" else 0, advtxt,
                    fmt_tempo(a.tempo_ms, True), sit]
            for c, v in enumerate(vals):
                self.tbl.setItem(row, c, item(v, c != 2, cor=cor, dado=a.seq if c == 0 else None))
        if 0 <= sel < self.tbl.rowCount():
            self.tbl.selectRow(sel)
        for av in [x for x in l.avisos if x.seq is None and x.status == "ativo"]:
            row = self.tbl.rowCount()
            self.tbl.insertRow(row)
            for c, v in enumerate(["—", "Branco" if av.lado == BRANCO else "Negro", "Advertência avulsa", "", "1", "", "ativa"]):
                self.tbl.setItem(row, c, item(v, c != 2, cor=COR["alerta"]))
        self._tempo()
