from PySide6.QtWidgets import (
    QWidget, QVBoxLayout, QHBoxLayout, QGroupBox, QLabel, 
    QLineEdit, QPushButton, QTableWidget, QTableWidgetItem, QHeaderView, QMessageBox
)

class AbaInscricao(QWidget):
    def __init__(self, manager):
        super().__init__()
        self.manager = manager
        self.init_ui()

    def init_ui(self):
        layout = QHBoxLayout(self)

        box_cadastro = QGroupBox("Cadastrar Novo Atleta")
        v_box = QVBoxLayout(box_cadastro)

        v_box.addWidget(QLabel("Nome do Atleta:"))
        self.txt_nome = QLineEdit()
        self.txt_nome.setPlaceholderText("Ex: Fiore dei Liberi")
        v_box.addWidget(self.txt_nome)

        v_box.addWidget(QLabel("Clube / Escola:"))
        self.txt_clube = QLineEdit()
        self.txt_clube.setPlaceholderText("Ex: Compagnia di Marte")
        v_box.addWidget(self.txt_clube)

        btn_add = QPushButton("Adicionar Atleta")
        btn_add.setStyleSheet("background-color: #0284C7; font-weight: bold; padding: 10px;")
        btn_add.clicked.connect(self.adicionar_atleta)
        v_box.addWidget(btn_add)

        btn_rem = QPushButton("Remover Selecionado")
        btn_rem.setStyleSheet("background-color: #EF4444; font-weight: bold; padding: 8px;")
        btn_rem.clicked.connect(self.remover_atleta)
        v_box.addWidget(btn_rem)

        v_box.addStretch()

        box_lista = QGroupBox("Atletas Inscritos no Torneio")
        v_box_lista = QVBoxLayout(box_lista)
        
        self.tbl_atletas = QTableWidget()
        self.tbl_atletas.setColumnCount(2)
        self.tbl_atletas.setHorizontalHeaderLabels(["Nome", "Clube / Escola"])
        self.tbl_atletas.horizontalHeader().setSectionResizeMode(QHeaderView.Stretch)
        v_box_lista.addWidget(self.tbl_atletas)

        layout.addWidget(box_cadastro, 1)
        layout.addWidget(box_lista, 2)

    def adicionar_atleta(self):
        nome = self.txt_nome.text().strip()
        clube = self.txt_clube.text().strip() or "Independente"
        
        if not nome:
            QMessageBox.warning(self, "Aviso", "O nome do atleta é obrigatório!")
            return

        for a in self.manager.atletas:
            if a.nome.lower() == nome.lower():
                QMessageBox.warning(self, "Aviso", "Já existe um atleta cadastrado com este nome.")
                return

        self.manager.adicionar_atleta(nome, clube)
        self.atualizar_tabela()
        self.txt_nome.clear()
        self.txt_clube.clear()

    def remover_atleta(self):
        selected = self.tbl_atletas.currentRow()
        if selected >= 0:
            item = self.tbl_atletas.item(selected, 0)
            if item:
                self.manager.remover_atleta(item.text())
                self.atualizar_tabela()

    def atualizar_tabela(self):
        self.tbl_atletas.setRowCount(0)
        for row, atleta in enumerate(self.manager.atletas):
            self.tbl_atletas.insertRow(row)
            self.tbl_atletas.setItem(row, 0, QTableWidgetItem(atleta.nome))
            self.tbl_atletas.setItem(row, 1, QTableWidgetItem(atleta.clube))