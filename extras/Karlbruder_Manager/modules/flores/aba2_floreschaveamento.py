import os
from PySide6.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QLabel, QComboBox,
    QPushButton, QFrame, QScrollArea, QGridLayout, QMessageBox, QDialog, QDialogButtonBox
)
from PySide6.QtCore import Qt, Signal

from .flowers_rules import Luta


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


class EditarLutaDialog(QDialog):
    """ Diálogo para editar manualmente os lutadores de uma luta """
    def __init__(self, luta, atletas_disponiveis, parent=None):
        super().__init__(parent)
        self.setWindowTitle(f"Editar Lutadores - Luta {luta.id_luta}")
        self.resize(350, 180)
        self.luta = luta
        self.atletas = atletas_disponiveis
        
        layout = QVBoxLayout(self)

        layout.addWidget(QLabel("Atleta 1 (Azul):"))
        self.cbo_a1 = QComboBox()
        self.cbo_a1.addItem("A Definir", None)
        for a in self.atletas:
            self.cbo_a1.addItem(a.nome, a)
            if luta.atleta1 and getattr(luta.atleta1, 'nome', '') == a.nome:
                self.cbo_a1.setCurrentIndex(self.cbo_a1.count() - 1)
        layout.addWidget(self.cbo_a1)

        layout.addWidget(QLabel("Atleta 2 (Vermelho):"))
        self.cbo_a2 = QComboBox()
        self.cbo_a2.addItem("A Definir", None)
        for a in self.atletas:
            self.cbo_a2.addItem(a.nome, a)
            if luta.atleta2 and getattr(luta.atleta2, 'nome', '') == a.nome:
                self.cbo_a2.setCurrentIndex(self.cbo_a2.count() - 1)
        layout.addWidget(self.cbo_a2)

        buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel)
        buttons.accepted.connect(self.accept)
        buttons.rejected.connect(self.reject)
        layout.addWidget(buttons)

    def obter_selecionados(self):
        return self.cbo_a1.currentData(), self.cbo_a2.currentData()


class AbaChaveamento(QWidget):
    chaveamento_gerado = Signal()

    def __init__(self, manager):
        super().__init__()
        self.manager = manager
        self.init_ui()

    def init_ui(self):
        main_layout = QVBoxLayout(self)

        top_bar = QHBoxLayout()
        top_bar.addWidget(QLabel("Formato do Chaveamento:"))
        
        self.cbo_formato = QComboBox()
        self.cbo_formato.addItems(["Chave de 4 Atletas", "Chave de 8 Atletas", "Chave de 16 Atletas"])
        top_bar.addWidget(self.cbo_formato)

        btn_gerar = QPushButton("Gerar Chaveamento Automático")
        btn_gerar.setStyleSheet("background-color: #27272A; color: #FFFFFF; font-weight: bold; padding: 8px 14px; border: 1px solid #3F3F46; border-radius: 4px;")
        btn_gerar.clicked.connect(self.gerar_chaveamento)
        top_bar.addWidget(btn_gerar)

        btn_atualizar = QPushButton("🔄 Atualizar Chaves")
        btn_atualizar.setStyleSheet("background-color: #27272A; color: #FFFFFF; padding: 8px 14px; border: 1px solid #3F3F46; border-radius: 4px;")
        btn_atualizar.clicked.connect(self.atualizar_chaves)
        top_bar.addWidget(btn_atualizar)

        top_bar.addStretch()
        main_layout.addLayout(top_bar)

        self.scroll = QScrollArea()
        self.scroll.setWidgetResizable(True)
        self.scroll.setStyleSheet("QScrollArea { border: none; background-color: transparent; }")

        self.scroll_content = QWidget()
        self.grid_lutas = QGridLayout(self.scroll_content)
        self.grid_lutas.setSpacing(15)
        self.scroll.setWidget(self.scroll_content)

        main_layout.addWidget(self.scroll)
        self.atualizar_chaves()

    def atualizar_cards(self):
        self.atualizar_chaves()

    def gerar_chaveamento(self):
        txt = self.cbo_formato.currentText()
        qtd = 4
        if "8" in txt: qtd = 8
        elif "16" in txt: qtd = 16

        self._gerar_chaveamento_completo(qtd)
        self.atualizar_chaves()
        self.chaveamento_gerado.emit()

    def _gerar_chaveamento_completo(self, qtd):
        atletas = getattr(self.manager, 'atletas', [])
        lista_atletas = list(atletas.values()) if isinstance(atletas, dict) else list(atletas)

        if not hasattr(self.manager, 'lutas') or self.manager.lutas is None:
            self.manager.lutas = {}
        elif isinstance(self.manager.lutas, dict):
            self.manager.lutas.clear()
        self.manager.luta_ativa = None
        for at in lista_atletas:                 # novo chaveamento = estatísticas zeradas
            at.vitorias = at.derrotas = at.pontos_pro = at.pontos_contra = 0

        if qtd == 16:
            fases_config = [("Oitavas de Final", 8, 5), ("Quartas de Final", 4, 5), ("Semifinal", 2, 7), ("Final", 1, 7)]
        elif qtd == 8:
            fases_config = [("Quartas de Final", 4, 5), ("Semifinal", 2, 7), ("Final", 1, 7)]
        else:
            fases_config = [("Semifinal", 2, 7), ("Final", 1, 7)]

        luta_id = 1
        primeira_fase = True

        for fase_nome, num_lutas, assaltos in fases_config:
            for i in range(num_lutas):
                a1 = lista_atletas[i * 2] if primeira_fase and (i * 2) < len(lista_atletas) else None
                a2 = lista_atletas[i * 2 + 1] if primeira_fase and (i * 2 + 1) < len(lista_atletas) else None

                luta_obj = Luta(luta_id, a1, a2, fase=fase_nome)
                luta_obj.max_assaltos = assaltos
                luta_obj.total_assaltos = assaltos
                self.manager.lutas[luta_id] = luta_obj
                luta_id += 1
            primeira_fase = False

    def atualizar_progressao_chaveamento(self):
        lutas_dict = getattr(self.manager, 'lutas', {})
        if not lutas_dict or not isinstance(lutas_dict, dict): return

        fases_ordem = ["Oitavas de Final", "Quartas de Final", "Semifinal", "Final"]
        fases_presentes = [(f, [l for l in lutas_dict.values() if getattr(l, 'fase', '') == f]) for f in fases_ordem if any(getattr(l, 'fase', '') == f for l in lutas_dict.values())]

        for idx in range(len(fases_presentes) - 1):
            _, lutas_atual = fases_presentes[idx]
            _, lutas_prox = fases_presentes[idx + 1]

            for i in range(0, len(lutas_atual), 2):
                luta1 = lutas_atual[i]
                luta2 = lutas_atual[i + 1] if (i + 1) < len(lutas_atual) else None
                luta_destino_idx = i // 2

                if luta_destino_idx < len(lutas_prox):
                    luta_destino = lutas_prox[luta_destino_idx]
                    if getattr(luta1, 'encerrada', False) and getattr(luta1, 'vencedor', None):
                        luta_destino.atleta1 = luta1.vencedor
                    if luta2 and getattr(luta2, 'encerrada', False) and getattr(luta2, 'vencedor', None):
                        luta_destino.atleta2 = luta2.vencedor

    def obter_badges_cartoes(self, atleta):
        if not atleta: return ""
        badges = []
        if getattr(atleta, 'cartao_amarelo', 0) > 0:
            badges.append(f"<span style='background-color:#EAB308; color:#000; font-size:10px; font-weight:bold; padding:1px 4px; border-radius:2px;'>🟨 {atleta.cartao_amarelo}</span>")
        if getattr(atleta, 'cartao_vermelho', 0) > 0:
            badges.append(f"<span style='background-color:#DC2626; color:#FFF; font-size:10px; font-weight:bold; padding:1px 4px; border-radius:2px;'>🟥 {atleta.cartao_vermelho}</span>")
        if getattr(atleta, 'cartao_preto', 0) > 0:
            badges.append(f"<span style='background-color:#000; color:#FFF; font-size:10px; font-weight:bold; padding:1px 4px; border-radius:2px; border:1px solid #71717A;'>⬛ {atleta.cartao_preto}</span>")
        return " ".join(badges)

    def abrir_edicao_luta(self, luta):
        atletas = getattr(self.manager, 'atletas', [])
        lista_atletas = list(atletas.values()) if isinstance(atletas, dict) else list(atletas)

        dlg = EditarLutaDialog(luta, lista_atletas, self)
        if dlg.exec():
            a1, a2 = dlg.obter_selecionados()
            luta.atleta1 = a1
            luta.atleta2 = a2
            self.atualizar_chaves()
            self.chaveamento_gerado.emit()

    def atualizar_chaves(self):
        self.atualizar_progressao_chaveamento()

        while self.grid_lutas.count():
            item = self.grid_lutas.takeAt(0)
            if item.widget(): item.widget().deleteLater()

        lutas_dict = getattr(self.manager, 'lutas', {})
        if not lutas_dict:
            lbl_vazio = QLabel("Nenhum chaveamento gerado. Clique em 'Gerar Chaveamento Automático'.")
            lbl_vazio.setStyleSheet("color: #71717A; font-size: 14px;")
            lbl_vazio.setAlignment(Qt.AlignmentFlag.AlignCenter)
            self.grid_lutas.addWidget(lbl_vazio, 0, 0)
            return

        fases = {}
        for luta in lutas_dict.values():
            fases.setdefault(getattr(luta, 'fase', 'Eliminatórias'), []).append(luta)

        col = 0
        for fase_nome, lutas in fases.items():
            lbl_fase = QLabel(f"<b>{str(fase_nome).upper()}</b>")
            lbl_fase.setAlignment(Qt.AlignmentFlag.AlignCenter)
            lbl_fase.setStyleSheet("color: #A1A1AA; font-size: 14px; font-weight: bold; padding: 6px; background-color: #27272A; border-radius: 4px;")
            self.grid_lutas.addWidget(lbl_fase, 0, col)

            row = 1
            for luta in lutas:
                card = QFrame()
                encerrada = getattr(luta, 'encerrada', False)
                status_border = "#15803D" if encerrada else "#3F3F46"
                card.setStyleSheet(f"QFrame {{ background-color: #18181B; border: 1px solid {status_border}; border-radius: 6px; padding: 8px; }}")
                v_card = QVBoxLayout(card)

                luta_id = getattr(luta, 'id_luta', row)
                status_txt = "Concluída" if encerrada else "Pendente"
                total_assaltos = getattr(luta, 'total_assaltos', 5)

                h_head = QHBoxLayout()
                lbl_status = QLabel(f"<small>Luta {luta_id} • {status_txt} ({total_assaltos} Assaltos)</small>")
                lbl_status.setStyleSheet("color: #71717A;")
                h_head.addWidget(lbl_status, 1)

                btn_edit = QPushButton("✏️")
                btn_edit.setToolTip("Editar Lutadores Desta Luta")
                btn_edit.setStyleSheet("padding: 2px 6px; font-size: 10px; background-color: #27272A;")
                btn_edit.clicked.connect(lambda _, l=luta: self.abrir_edicao_luta(l))
                h_head.addWidget(btn_edit)
                v_card.addLayout(h_head)

                # Atleta 1
                atleta1 = getattr(luta, 'atleta1', None)
                a1_nome = atleta1.nome if atleta1 and hasattr(atleta1, 'nome') else "A Definir"
                lbl_a1 = QLabel(f"{self.obter_badges_cartoes(atleta1)} {a1_nome}".strip())
                lbl_a1.setTextFormat(Qt.TextFormat.RichText)
                vencedor = getattr(luta, 'vencedor', None)
                style_a1 = "color: #22C55E; font-weight: bold;" if (vencedor and atleta1 and getattr(vencedor, 'nome', None) == getattr(atleta1, 'nome', None)) else "color: #F4F4F5;"
                lbl_a1.setStyleSheet(f"{style_a1} font-size: 13px;")

                h1 = QHBoxLayout()
                h1.addWidget(lbl_a1, 1)
                h1.addWidget(QLabel(f"<b>{getattr(luta, 'pontos1', 0)} Pts</b>"))
                v_card.addLayout(h1)

                # Atleta 2
                atleta2 = getattr(luta, 'atleta2', None)
                a2_nome = atleta2.nome if atleta2 and hasattr(atleta2, 'nome') else "A Definir"
                lbl_a2 = QLabel(f"{self.obter_badges_cartoes(atleta2)} {a2_nome}".strip())
                lbl_a2.setTextFormat(Qt.TextFormat.RichText)
                style_a2 = "color: #22C55E; font-weight: bold;" if (vencedor and atleta2 and getattr(vencedor, 'nome', None) == getattr(atleta2, 'nome', None)) else "color: #F4F4F5;"
                lbl_a2.setStyleSheet(f"{style_a2} font-size: 13px;")

                h2 = QHBoxLayout()
                h2.addWidget(lbl_a2, 1)
                h2.addWidget(QLabel(f"<b>{getattr(luta, 'pontos2', 0)} Pts</b>"))
                v_card.addLayout(h2)

                self.grid_lutas.addWidget(card, row, col)
                row += 1

            col += 1