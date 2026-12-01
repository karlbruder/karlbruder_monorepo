from PySide6.QtWidgets import (
    QWidget, QVBoxLayout, QPushButton, QTableWidget, QTableWidgetItem, QHeaderView
)
from PySide6.QtCore import Qt

class AbaRanking(QWidget):
    def __init__(self, manager):
        super().__init__()
        self.manager = manager
        self.init_ui()

    def init_ui(self):
        layout = QVBoxLayout(self)

        # Botão de Atualização Neutro (Substituído o azul brilhante)
        btn_atualizar = QPushButton("🔄 Atualizar Classificação Geral")
        btn_atualizar.setStyleSheet("""
            QPushButton {
                background-color: #27272A;
                border: 1px solid #3F3F46;
                color: #FFFFFF;
                font-weight: bold;
                font-size: 13px;
                padding: 10px;
                border-radius: 4px;
            }
            QPushButton:hover {
                background-color: #3F3F46;
            }
        """)
        btn_atualizar.clicked.connect(self.atualizar_ranking)
        layout.addWidget(btn_atualizar)

        # Tabela com Grade e Estilo Claro/Visível
        self.tabela = QTableWidget()
        self.tabela.setColumnCount(8)
        self.tabela.setHorizontalHeaderLabels([
            "Posição", "Atleta", "Clube", "Vitórias", "Pontos Pró", "Pontos Contra", "Saldo", "Cartões (A/V/P)"
        ])
        
        # Ativa a exibição explícita da grade
        self.tabela.setShowGrid(True)
        self.tabela.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.Stretch)
        
        # Estilização explícita para visualização da grade e dados
        self.tabela.setStyleSheet("""
            QTableWidget {
                background-color: #1E1E24;
                gridline-color: #3F3F46;
                color: #F4F4F5;
                border: 1px solid #3F3F46;
                font-size: 13px;
            }
            QTableWidget::item {
                padding: 6px;
                border-bottom: 1px solid #27272A;
            }
            QTableWidget::item:selected {
                background-color: #3F3F46;
                color: #FFFFFF;
            }
            QHeaderView::section {
                background-color: #27272A;
                color: #F4F4F5;
                font-weight: bold;
                border: 1px solid #3F3F46;
                padding: 8px;
            }
        """)

        layout.addWidget(self.tabela)
        self.atualizar_ranking()

    def atualizar_ranking(self):
        ranking = self.manager.obter_ranking()
        self.tabela.setRowCount(0)

        for pos, atleta in enumerate(ranking, start=1):
            idx = self.tabela.rowCount()
            self.tabela.insertRow(idx)

            cartoes = f"{atleta.cartao_amarelo} / {atleta.cartao_vermelho} / {atleta.cartao_preto}"

            item_pos = QTableWidgetItem(f"{pos}º")
            item_pos.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            item_nome = QTableWidgetItem(atleta.nome)
            item_clube = QTableWidgetItem(atleta.clube)
            
            item_vit = QTableWidgetItem(str(atleta.vitorias))
            item_vit.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            item_ppro = QTableWidgetItem(str(atleta.pontos_pro))
            item_ppro.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            item_pcon = QTableWidgetItem(str(atleta.pontos_contra))
            item_pcon.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            item_saldo = QTableWidgetItem(str(atleta.saldo_pontos()))
            item_saldo.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            item_cart = QTableWidgetItem(cartoes)
            item_cart.setTextAlignment(Qt.AlignmentFlag.AlignCenter)

            self.tabela.setItem(idx, 0, item_pos)
            self.tabela.setItem(idx, 1, item_nome)
            self.tabela.setItem(idx, 2, item_clube)
            self.tabela.setItem(idx, 3, item_vit)
            self.tabela.setItem(idx, 4, item_ppro)
            self.tabela.setItem(idx, 5, item_pcon)
            self.tabela.setItem(idx, 6, item_saldo)
            self.tabela.setItem(idx, 7, item_cart)