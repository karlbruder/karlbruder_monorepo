import os
from PySide6.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QGroupBox, QLabel, 
    QComboBox, QPushButton, QCheckBox, QMessageBox, QFrame
)
from PySide6.QtCore import Qt, QTimer, Signal, QRectF, QUrl
from PySide6.QtGui import QFont, QPixmap, QPainter, QColor, QPen, QBrush
from PySide6.QtMultimedia import QMediaPlayer, QAudioOutput


def get_asset_path(filename):
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    possible_paths = [
        os.path.join(base_dir, "assets", filename),
        os.path.join(base_dir, "assets", "images", filename),
        os.path.join("assets", filename),
        filename
    ]
    for p in possible_paths:
        if os.path.exists(p):
            return p
    return filename


class InteractiveTargetWidget(QWidget):
    alvo_clicado = Signal(str, bool)

    def __init__(self, parent=None):
        super().__init__(parent)
        self.pixmap = None
        self.last_click = None
        self.setMinimumSize(250, 350)

        target_path = get_asset_path("HEMAtarget.png")
        if os.path.exists(target_path):
            self.pixmap = QPixmap(target_path)

        # Player para Canela / Pé (gemido1.ogg)
        self.player_canela = QMediaPlayer(self)
        self.audio_canela = QAudioOutput(self)
        self.player_canela.setAudioOutput(self.audio_canela)
        self.audio_canela.setVolume(1.0)

        p1 = get_asset_path("gemido1.ogg")
        if not os.path.exists(p1):
            p1 = get_asset_path("gemido1.wav")
        if os.path.exists(p1):
            self.player_canela.setSource(QUrl.fromLocalFile(os.path.abspath(p1)))

        # Player para Virilha (gemido2.ogg)
        self.player_virilha = QMediaPlayer(self)
        self.audio_virilha = QAudioOutput(self)
        self.player_virilha.setAudioOutput(self.audio_virilha)
        self.audio_virilha.setVolume(1.0)

        p2 = get_asset_path("gemido2.ogg")
        if not os.path.exists(p2):
            p2 = get_asset_path("gemido2.wav")
        if os.path.exists(p2):
            self.player_virilha.setSource(QUrl.fromLocalFile(os.path.abspath(p2)))

    def paintEvent(self, event):
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing)

        if self.pixmap and not self.pixmap.isNull():
            scaled_pix = self.pixmap.scaled(
                self.size(), Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation
            )
            x_off = (self.width() - scaled_pix.width()) // 2
            y_off = (self.height() - scaled_pix.height()) // 2
            self.img_rect = QRectF(x_off, y_off, scaled_pix.width(), scaled_pix.height())
            painter.drawPixmap(int(x_off), int(y_off), scaled_pix)
        else:
            self.img_rect = QRectF(0, 0, self.width(), self.height())
            painter.setPen(QPen(QColor("#71717A"), 2))
            painter.drawRect(self.rect())
            painter.drawText(self.rect(), Qt.AlignmentFlag.AlignCenter, "HEMA Target T-Pose")

        if self.last_click:
            painter.setBrush(QBrush(QColor(239, 68, 68, 180)))
            painter.setPen(QPen(QColor(255, 255, 255), 2))
            painter.drawEllipse(self.last_click, 14, 14)

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            pt = event.position()
            self.last_click = pt
            self.update()

            if hasattr(self, 'img_rect') and self.img_rect.width() > 0 and self.img_rect.height() > 0:
                rel_x = (pt.x() - self.img_rect.x()) / self.img_rect.width()
                rel_y = (pt.y() - self.img_rect.y()) / self.img_rect.height()
            else:
                rel_x = pt.x() / self.width()
                rel_y = pt.y() / self.height()

            zona, proibido = self.identificar_zona(rel_x, rel_y)

            # Toca gemido1 se for Canela/Pé e gemido2 se for Virilha
            if "Canela" in zona or "Pé" in zona:
                if self.player_canela.source().isValid():
                    self.player_canela.stop()
                    self.player_canela.play()
            elif "Virilha" in zona:
                if self.player_virilha.source().isValid():
                    self.player_virilha.stop()
                    self.player_virilha.play()

            self.alvo_clicado.emit(zona, proibido)

    def identificar_zona(self, x, y):
        if y >= 0.72:
            return "Canela / Pé (Área Proibida!)", True
        if 0.48 <= y < 0.58 and 0.40 <= x <= 0.60:
            return "Virilha (Área Proibida!)", True
        if y < 0.20:
            return "Cabeça / Pescoço (3 pts)", False
        if 0.20 <= y < 0.50:
            if 0.32 <= x <= 0.68: return "Tronco (2 pts)", False
            else: return "Membros / Mão (1 pt)", False
        if 0.50 <= y < 0.72:
            return "Membros / Mão (1 pt)", False
        return "Tronco (2 pts)", False


class AbaRodadas(QWidget):
    luta_alterada = Signal()

    def __init__(self, manager):
        super().__init__()
        self.manager = manager
        self.tempo_restante = 60
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.atualizar_cronometro)
        self.init_ui()

    def init_ui(self):
        main_layout = QVBoxLayout(self)

        top_bar = QHBoxLayout()
        top_bar.addWidget(QLabel("Selecione a Luta:"))
        self.cbo_lutas = QComboBox()
        self.cbo_lutas.currentIndexChanged.connect(self.carregar_luta_selecionada)
        top_bar.addWidget(self.cbo_lutas, 2)

        self.lbl_fase_assalto = QLabel("Assalto 1 / 5")
        self.lbl_fase_assalto.setStyleSheet("font-weight: bold; color: #A1A1AA; background: #27272A; padding: 6px; border-radius: 4px;")
        top_bar.addWidget(self.lbl_fase_assalto)

        btn_assalto_dec = QPushButton("- Assalto")
        btn_assalto_dec.setStyleSheet("background-color: #27272A; color: #F4F4F5; font-weight: bold; padding: 6px;")
        btn_assalto_dec.clicked.connect(lambda: self.alterar_assalto(-1))
        top_bar.addWidget(btn_assalto_dec)

        btn_assalto_inc = QPushButton("+ Assalto")
        btn_assalto_inc.setStyleSheet("background-color: #27272A; color: #F4F4F5; font-weight: bold; padding: 6px;")
        btn_assalto_inc.clicked.connect(lambda: self.alterar_assalto(1))
        top_bar.addWidget(btn_assalto_inc)

        self.lbl_cronometro = QLabel("01:00")
        self.lbl_cronometro.setFont(QFont("Arial", 22, QFont.Weight.Bold))
        self.lbl_cronometro.setStyleSheet("color: #EF4444; background: #000; padding: 4px 14px; border-radius: 6px; border: 1px solid #3F3F46;")
        top_bar.addWidget(self.lbl_cronometro)

        self.btn_timer = QPushButton("▶ Iniciar Tempo")
        self.btn_timer.setStyleSheet("background-color: #27272A; color: #F4F4F5; font-weight: bold; padding: 8px;")
        self.btn_timer.clicked.connect(self.toggle_timer)
        top_bar.addWidget(self.btn_timer)

        btn_reset_timer = QPushButton("🔄 Reset Tempo")
        btn_reset_timer.setStyleSheet("background-color: #27272A; color: #F4F4F5; padding: 8px;")
        btn_reset_timer.clicked.connect(self.reset_timer)
        top_bar.addWidget(btn_reset_timer)

        btn_finalizar = QPushButton("🏁 Finalizar Luta")
        btn_finalizar.setStyleSheet("background-color: #15803D; color: white; font-weight: bold; padding: 8px 14px; border-radius: 4px;")
        btn_finalizar.clicked.connect(self.finalizar_luta_atual)
        top_bar.addWidget(btn_finalizar)

        main_layout.addLayout(top_bar)

        arena = QHBoxLayout()
        alvos_opcoes = ["Nenhum (0 pts)", "Cabeça / Pescoço (3 pts)", "Tronco (2 pts)", "Membros / Mão (1 pt)"]

        # Lutador 1
        gb_l1 = QGroupBox("Lutador 1 (Azul)")
        v1 = QVBoxLayout(gb_l1)
        self.lbl_l1_nome = QLabel("Atleta Azul")
        self.lbl_l1_nome.setFont(QFont("Arial", 13, QFont.Weight.Bold))
        
        h_score1 = QHBoxLayout()
        self.lbl_l1_score = QLabel("0 Pts")
        self.lbl_l1_score.setFont(QFont("Arial", 32, QFont.Weight.Bold))
        self.lbl_l1_score.setStyleSheet("color: #FFFFFF; background-color: #18181B; padding: 4px; border-radius: 4px;")
        
        v_btns1 = QVBoxLayout()
        btn_inc1 = QPushButton("+1 Pt")
        btn_inc1.setStyleSheet("background-color: #A7F3D0; color: #064E3B; font-weight: bold; padding: 4px 10px; border-radius: 4px;")
        btn_inc1.clicked.connect(lambda: self.ajustar_pontos_manual(1, 1))
        
        btn_dec1 = QPushButton("-1 Pt")
        btn_dec1.setStyleSheet("background-color: #FCA5A5; color: #7F1D1D; font-weight: bold; padding: 4px 10px; border-radius: 4px;")
        btn_dec1.clicked.connect(lambda: self.ajustar_pontos_manual(1, -1))
        
        v_btns1.addWidget(btn_inc1)
        v_btns1.addWidget(btn_dec1)

        h_score1.addWidget(self.lbl_l1_score)
        h_score1.addLayout(v_btns1)

        v1.addWidget(self.lbl_l1_nome)
        v1.addLayout(h_score1)

        v1.addWidget(QLabel("Alvo Atingido:"))
        self.cbo_alvo1 = QComboBox()
        self.cbo_alvo1.addItems(alvos_opcoes)
        v1.addWidget(self.cbo_alvo1)

        self.chk_ctrl1 = QCheckBox("Golpe Domínio/Controle (+1 pt)")
        v1.addWidget(self.chk_ctrl1)

        v1.addWidget(QLabel("Afterblow sofrido (Dedutível):"))
        self.cbo_af1 = QComboBox()
        self.cbo_af1.addItems(["Sem Afterblow (0)", "-1 Ponto", "-2 Pontos", "-3 Pontos"])
        v1.addWidget(self.cbo_af1)

        btn_reg1 = QPushButton("Registrar Pontuação L1")
        btn_reg1.setStyleSheet("background-color: #27272A; border: 1px solid #52525B; font-weight: bold; padding: 10px; color: #F4F4F5;")
        btn_reg1.clicked.connect(lambda: self.registrar_pontos(1))
        v1.addWidget(btn_reg1)
        arena.addWidget(gb_l1, 3)

        # Target Interativo
        gb_alvo = QGroupBox("Zona de Combate Interativa")
        v_alvo = QVBoxLayout(gb_alvo)
        self.target_widget = InteractiveTargetWidget()
        self.target_widget.alvo_clicado.connect(self.processar_clique_alvo)
        v_alvo.addWidget(self.target_widget)
        arena.addWidget(gb_alvo, 3)

        # Lutador 2
        gb_l2 = QGroupBox("Lutador 2 (Vermelho)")
        v2 = QVBoxLayout(gb_l2)
        self.lbl_l2_nome = QLabel("Atleta Vermelho")
        self.lbl_l2_nome.setFont(QFont("Arial", 13, QFont.Weight.Bold))
        
        h_score2 = QHBoxLayout()
        self.lbl_l2_score = QLabel("0 Pts")
        self.lbl_l2_score.setFont(QFont("Arial", 32, QFont.Weight.Bold))
        self.lbl_l2_score.setStyleSheet("color: #FFFFFF; background-color: #18181B; padding: 4px; border-radius: 4px;")
        
        v_btns2 = QVBoxLayout()
        btn_inc2 = QPushButton("+1 Pt")
        btn_inc2.setStyleSheet("background-color: #A7F3D0; color: #064E3B; font-weight: bold; padding: 4px 10px; border-radius: 4px;")
        btn_inc2.clicked.connect(lambda: self.ajustar_pontos_manual(2, 1))

        btn_dec2 = QPushButton("-1 Pt")
        btn_dec2.setStyleSheet("background-color: #FCA5A5; color: #7F1D1D; font-weight: bold; padding: 4px 10px; border-radius: 4px;")
        btn_dec2.clicked.connect(lambda: self.ajustar_pontos_manual(2, -1))

        v_btns2.addWidget(btn_inc2)
        v_btns2.addWidget(btn_dec2)

        h_score2.addWidget(self.lbl_l2_score)
        h_score2.addLayout(v_btns2)

        v2.addWidget(self.lbl_l2_nome)
        v2.addLayout(h_score2)

        v2.addWidget(QLabel("Alvo Atingido:"))
        self.cbo_alvo2 = QComboBox()
        self.cbo_alvo2.addItems(alvos_opcoes)
        v2.addWidget(self.cbo_alvo2)

        self.chk_ctrl2 = QCheckBox("Golpe Domínio/Controle (+1 pt)")
        v2.addWidget(self.chk_ctrl2)

        v2.addWidget(QLabel("Afterblow sofrido (Dedutível):"))
        self.cbo_af2 = QComboBox()
        self.cbo_af2.addItems(["Sem Afterblow (0)", "-1 Ponto", "-2 Pontos", "-3 Pontos"])
        v2.addWidget(self.cbo_af2)

        btn_reg2 = QPushButton("Registrar Pontuação L2")
        btn_reg2.setStyleSheet("background-color: #27272A; border: 1px solid #52525B; font-weight: bold; padding: 10px; color: #F4F4F5;")
        btn_reg2.clicked.connect(lambda: self.registrar_pontos(2))
        v2.addWidget(btn_reg2)
        arena.addWidget(gb_l2, 3)

        main_layout.addLayout(arena, 4)

        bottom = QHBoxLayout()
        gb_duplos = QGroupBox("Ocorrências de Golpe Duplo")
        gb_duplos.setMaximumHeight(150)
        h_dup = QHBoxLayout(gb_duplos)

        btn_dup_fechado = QPushButton("Duplo Fechado\n(Neutro)")
        btn_dup_fechado.setStyleSheet("background-color: #27272A; color: white; font-weight: bold; border: 1px solid #3F3F46; padding: 8px;")
        btn_dup_fechado.clicked.connect(self.registrar_duplo_fechado)

        btn_dup_aberto = QPushButton("Duplo Aberto\n(Penalidade)")
        btn_dup_aberto.setStyleSheet("background-color: #18181B; color: #FFFFFF; font-weight: bold; border: 1px solid #3F3F46; padding: 8px;")
        btn_dup_aberto.clicked.connect(self.registrar_duplo_aberto)

        self.lbl_duplos_count = QLabel("Abertos: 0\nFechados: 0")
        self.lbl_duplos_count.setFont(QFont("Arial", 10, QFont.Weight.Bold))

        h_dup.addWidget(btn_dup_fechado)
        h_dup.addWidget(btn_dup_aberto)
        h_dup.addWidget(self.lbl_duplos_count)
        bottom.addWidget(gb_duplos, 1)

        gb_cartoes = QGroupBox("Aplicar Penalidades / Cartões")
        gb_cartoes.setMaximumHeight(150)
        h_cartoes = QHBoxLayout(gb_cartoes)

        cartoes_spec = [("Amarelo", "yellowcard.png"), ("Vermelho", "redcard.png"), ("Preto", "blackcard.png")]
        for cor_nome, img_file in cartoes_spec:
            v_btn = QVBoxLayout()
            card_frame = QFrame()
            card_frame.setStyleSheet("background-color: #FFFFFF; border: 1px solid #D4D4D8; border-radius: 6px; padding: 2px;")
            f_layout = QVBoxLayout(card_frame)
            f_layout.setContentsMargins(4, 4, 4, 4)

            lbl_ico = QLabel()
            lbl_ico.setAlignment(Qt.AlignmentFlag.AlignCenter)
            c_path = get_asset_path(img_file)
            if os.path.exists(c_path):
                pix_c = QPixmap(c_path)
                lbl_ico.setPixmap(pix_c.scaled(48, 64, Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation))
            else:
                lbl_ico.setText(cor_nome)

            f_layout.addWidget(lbl_ico)
            v_btn.addWidget(card_frame)

            h_b = QHBoxLayout()
            btn_l1 = QPushButton("L1")
            btn_l1.setStyleSheet("background-color: #18181B; color: #FFFFFF; border: 1px solid #3F3F46; padding: 4px; font-weight: bold;")
            btn_l1.clicked.connect(lambda _, c=cor_nome: self.aplicar_cartao(1, c))

            btn_l2 = QPushButton("L2")
            btn_l2.setStyleSheet("background-color: #18181B; color: #FFFFFF; border: 1px solid #3F3F46; padding: 4px; font-weight: bold;")
            btn_l2.clicked.connect(lambda _, c=cor_nome: self.aplicar_cartao(2, c))

            h_b.addWidget(btn_l1)
            h_b.addWidget(btn_l2)
            v_btn.addLayout(h_b)
            h_cartoes.addLayout(v_btn)

        bottom.addWidget(gb_cartoes, 1)
        main_layout.addLayout(bottom, 1)

    def processar_clique_alvo(self, zona_nome, eh_proibido):
        if eh_proibido:
            QMessageBox.warning(self, "⚠️ INFRAÇÃO / ÁREA PROIBIDA", f"Atenção! Golpe atingido em área não permitida: {zona_nome}.")
            return
        for cbo in (self.cbo_alvo1, self.cbo_alvo2):
            idx = cbo.findText(zona_nome)
            if idx >= 0: cbo.setCurrentIndex(idx)

    def garantir_compatibilidade_luta(self, luta):
        """Mantida por compatibilidade: as lutas agora são objetos reais de flowers_rules.Luta,
        que já atualizam vitórias/pontos dos atletas. Não sobrescreve mais finalizar_luta()."""
        return luta

    def obter_luta_atual(self):
        luta = getattr(self.manager, 'luta_ativa', None)
        if not luta:
            lid = self.cbo_lutas.currentData()
            lutas = getattr(self.manager, 'lutas', {})
            if lid and lid in lutas:
                luta = lutas[lid]
                self.manager.luta_ativa = luta
        if luta:
            self.garantir_compatibilidade_luta(luta)
        return luta

    def atualizar_combobox_lutas(self):
        self.cbo_lutas.blockSignals(True)
        self.cbo_lutas.clear()
        lutas = getattr(self.manager, 'lutas', {})
        for lid, luta in lutas.items():
            self.garantir_compatibilidade_luta(luta)
            status = " (Encerrada)" if luta.encerrada else ""
            n1 = getattr(luta.atleta1, 'nome', 'Atleta 1') if getattr(luta, 'atleta1', None) else "A Definir"
            n2 = getattr(luta.atleta2, 'nome', 'Atleta 2') if getattr(luta, 'atleta2', None) else "A Definir"
            self.cbo_lutas.addItem(f"{lid}: {n1} vs {n2}{status}", lid)
        self.cbo_lutas.blockSignals(False)
        self.carregar_luta_selecionada()

    def carregar_luta_selecionada(self):
        luta = self.obter_luta_atual()
        if luta:
            n1 = getattr(luta.atleta1, 'nome', 'Atleta 1') if getattr(luta, 'atleta1', None) else "A Definir"
            n2 = getattr(luta.atleta2, 'nome', 'Atleta 2') if getattr(luta, 'atleta2', None) else "A Definir"

            self.lbl_l1_nome.setText(f"{self.obter_badges_cartoes(getattr(luta, 'atleta1', None))} <b>{n1}</b>")
            self.lbl_l2_nome.setText(f"{self.obter_badges_cartoes(getattr(luta, 'atleta2', None))} <b>{n2}</b>")
            self.lbl_l1_score.setText(f"{luta.pontos1} Pts")
            self.lbl_l2_score.setText(f"{luta.pontos2} Pts")
            status_txt = " [ENCERRADA]" if luta.encerrada else ""
            self.lbl_fase_assalto.setText(f"Fase: {luta.fase} | Assalto {luta.assalto_atual} / {luta.max_assaltos}{status_txt}")
            self.lbl_duplos_count.setText(f"Abertos: {luta.duplos_abertos}\nFechados: {luta.duplos_fechados}")

    def obter_badges_cartoes(self, atleta):
        if not atleta: return ""
        badges = []
        if getattr(atleta, 'cartao_amarelo', 0) > 0: badges.append(f"<span style='background-color:#EAB308; color:#000; font-weight:bold; padding:2px 6px; border-radius:3px;'>🟨 {atleta.cartao_amarelo}</span>")
        if getattr(atleta, 'cartao_vermelho', 0) > 0: badges.append(f"<span style='background-color:#DC2626; color:#FFF; font-weight:bold; padding:2px 6px; border-radius:3px;'>🟥 {atleta.cartao_vermelho}</span>")
        if getattr(atleta, 'cartao_preto', 0) > 0: badges.append(f"<span style='background-color:#000; color:#FFF; border:1px solid #71717A; font-weight:bold; padding:2px 6px; border-radius:3px;'>⬛ {atleta.cartao_preto}</span>")
        return " ".join(badges)

    def alterar_assalto(self, delta):
        luta = self.obter_luta_atual()
        if luta:
            luta.assalto_atual = max(1, min(getattr(luta, 'max_assaltos', 5), luta.assalto_atual + delta))
            self.carregar_luta_selecionada()

    def registrar_pontos(self, atleta_num):
        luta = self.obter_luta_atual()
        if not luta or getattr(luta, 'encerrada', False): return
        cbo_alvo = self.cbo_alvo1 if atleta_num == 1 else self.cbo_alvo2
        chk_ctrl = self.chk_ctrl1 if atleta_num == 1 else self.chk_ctrl2
        cbo_af = self.cbo_af1 if atleta_num == 1 else self.cbo_af2

        pts_map = {0: 0, 1: 3, 2: 2, 3: 1}
        pts = max(0, pts_map.get(cbo_alvo.currentIndex(), 0) + (1 if chk_ctrl.isChecked() else 0) - cbo_af.currentIndex())

        luta.ajustar_pontos(atleta_num, pts)   # atualiza também pontos pró/contra dos atletas
        self.carregar_luta_selecionada()
        self.luta_alterada.emit()

    def ajustar_pontos_manual(self, atleta_num, delta):
        luta = self.obter_luta_atual()
        if not luta or getattr(luta, 'encerrada', False): return
        luta.ajustar_pontos(atleta_num, delta)
        self.carregar_luta_selecionada()
        self.luta_alterada.emit()

    def registrar_duplo_aberto(self):
        luta = self.obter_luta_atual()
        if not luta:
            QMessageBox.warning(self, "Aviso", "Nenhuma luta selecionada. Gere o chaveamento na aba Chaveamento primeiro.")
            return
        if getattr(luta, 'encerrada', False):
            QMessageBox.warning(self, "Luta Encerrada", "Não é possível alterar uma luta encerrada.")
            return

        luta.duplos_abertos += 1
        self.carregar_luta_selecionada()
        self.luta_alterada.emit()

    def registrar_duplo_fechado(self):
        luta = self.obter_luta_atual()
        if not luta:
            QMessageBox.warning(self, "Aviso", "Nenhuma luta selecionada. Gere o chaveamento na aba Chaveamento primeiro.")
            return
        if getattr(luta, 'encerrada', False):
            QMessageBox.warning(self, "Luta Encerrada", "Não é possível alterar uma luta encerrada.")
            return

        luta.duplos_fechados += 1
        self.carregar_luta_selecionada()
        self.luta_alterada.emit()

    def aplicar_cartao(self, atleta_num, tipo):
        luta = self.obter_luta_atual()
        if not luta: return
        atleta = luta.atleta1 if atleta_num == 1 else luta.atleta2
        if not atleta: return
        if tipo == "Amarelo": atleta.cartao_amarelo = getattr(atleta, 'cartao_amarelo', 0) + 1
        elif tipo == "Vermelho": atleta.cartao_vermelho = getattr(atleta, 'cartao_vermelho', 0) + 1
        elif tipo == "Preto": atleta.cartao_preto = getattr(atleta, 'cartao_preto', 0) + 1
        self.carregar_luta_selecionada()
        self.luta_alterada.emit()

    def finalizar_luta_atual(self):
        luta = self.obter_luta_atual()
        if not luta or getattr(luta, 'encerrada', False): return

        if luta.pontos1 == luta.pontos2:
            QMessageBox.warning(
                self,
                "⚠️ EMBATE DETECTADO",
                "A luta não pode ser finalizada em empate!\n\n"
                "Realize o 'Assalto até a Morte' (Morte Súbita - 1º Golpe Limpo) "
                "e atribua o ponto desempate (+1 Pt) ao vencedor antes de encerrar."
            )
            return

        reply = QMessageBox.question(
            self,
            "Confirmar Encerramento",
            f"Deseja realmente encerrar a luta '{luta.id_luta}'?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
            QMessageBox.StandardButton.No
        )

        if reply == QMessageBox.StandardButton.Yes:
            luta.finalizar_luta()
            venc_atleta = getattr(luta, 'vencedor', None)
            venc_nome = getattr(venc_atleta, 'nome', 'Nenhum') if venc_atleta else "Nenhum"

            QMessageBox.information(self, "Luta Finalizada", f"Vencedor declarado: {venc_nome}")
            self.atualizar_combobox_lutas()
            self.luta_alterada.emit()

    def toggle_timer(self):
        if self.timer.isActive():
            self.timer.stop()
            self.btn_timer.setText("▶ Iniciar Tempo")
        else:
            self.timer.start(1000)
            self.btn_timer.setText("⏸ Pausar Tempo")

    def reset_timer(self):
        self.timer.stop()
        self.tempo_restante = 60
        self.lbl_cronometro.setText("01:00")
        self.btn_timer.setText("▶ Iniciar Tempo")

    def atualizar_cronometro(self):
        if self.tempo_restante > 0:
            self.tempo_restante -= 1
            mins, secs = divmod(self.tempo_restante, 60)
            self.lbl_cronometro.setText(f"{mins:02d}:{secs:02d}")
        else:
            self.timer.stop()
            self.btn_timer.setText("▶ Iniciar Tempo")