import flet as ft
from utils.excel_handler import exportar_ranking_excel

class AbaRanking(ft.Container):
    def __init__(self, state):
        super().__init__()
        self.state = state
        self.expand = True
        self.padding = 20

        self.clubes_cadastrados = ["Karlbrüder", "Compagnia di Marte"]
        self.file_picker = ft.FilePicker(on_result=self.processar_salvamento_excel)

        self.btn_exportar = ft.ElevatedButton(
            "Exportar Excel (.xlsx)", 
            icon=ft.Icons.OUTPUT, 
            bgcolor="#107c41", 
            color="white",
            on_click=self.solicitar_exportacao
        )

        self.btn_atualizar = ft.ElevatedButton(
            "Atualizar Ranking", 
            icon=ft.Icons.REFRESH, 
            bgcolor="#e2b714", 
            color="black",
            on_click=lambda e: self.atualizar_tabela()
        )

        self.btn_novo_clube = ft.ElevatedButton(
            "+ Cadastrar Novo Clube",
            icon=ft.Icons.ADD,
            bgcolor="#333333",
            color="white",
            on_click=self.abrir_dialogo_novo_clube
        )

        self.tabela = ft.DataTable(
            heading_row_color="#181818",
            heading_row_height=45,
            data_row_min_height=50,
            columns=[
                ft.DataColumn(ft.Text("Posição", color="#e2b714", weight=ft.FontWeight.BOLD)),
                ft.DataColumn(ft.Text("Lutador", color="#e2b714", weight=ft.FontWeight.BOLD)),
                ft.DataColumn(ft.Text("Clube", color="#e2b714", weight=ft.FontWeight.BOLD)),
                ft.DataColumn(ft.Text("Pontos Totais (Editável)", color="#e2b714", weight=ft.FontWeight.BOLD)),
            ],
            rows=[]
        )

        self.container_tabela = ft.Container(
            content=ft.ListView([self.tabela], expand=True),
            bgcolor="#1e1e1e",
            border_radius=10,
            border=ft.border.all(1, "#333333"),
            padding=15,
            expand=True
        )

        self.content = ft.Column([
            ft.Row([
                self.btn_novo_clube,
                ft.Row([self.btn_exportar, self.btn_atualizar])
            ], alignment=ft.MainAxisAlignment.SPACE_BETWEEN),
            ft.Divider(color="#444444"),
            self.container_tabela
        ], expand=True)

    def did_mount(self):
        if self.page and self.file_picker not in self.page.overlay:
            self.page.overlay.append(self.file_picker)
            self.page.update()
        self.atualizar_tabela()

    def salvar_clube_lutador(self, lutador, novo_clube):
        if hasattr(lutador, "clube"):
            lutador.clube = novo_clube
        else:
            setattr(lutador, "clube", novo_clube)

    def salvar_pontos_lutador(self, lutador, val_str):
        try:
            pts = int(val_str)
            if hasattr(lutador, "pontos"):
                lutador.pontos = pts
            else:
                setattr(lutador, "pontos", pts)
        except ValueError:
            pass

    def abrir_dialogo_novo_clube(self, e):
        tf_nome_clube = ft.TextField(label="Nome do Clube", autofocus=True)

        def salvar_clube(e_save):
            nome = tf_nome_clube.value.strip()
            if nome and nome not in self.clubes_cadastrados:
                self.clubes_cadastrados.append(nome)
                self.page.close(dialog)
                self.atualizar_tabela()
                self.page.snack_bar = ft.SnackBar(ft.Text(f"Clube '{nome}' cadastrado com sucesso!"))
                self.page.snack_bar.open = True
                self.page.update()

        dialog = ft.AlertDialog(
            title=ft.Text("Cadastrar Novo Clube"),
            content=tf_nome_clube,
            actions=[
                ft.TextButton("Cancelar", on_click=lambda _: self.page.close(dialog)),
                ft.ElevatedButton("Salvar", bgcolor="#a31621", color="white", on_click=salvar_clube)
            ]
        )
        self.page.open(dialog)

    def atualizar_tabela(self):
        self.tabela.rows.clear()

        lutadores_ordenados = sorted(
            getattr(self.state, "lutadores", []), 
            key=lambda l: getattr(l, "pontos", 0), 
            reverse=True
        )

        for idx, lutador in enumerate(lutadores_ordenados, start=1):
            nome_str = getattr(lutador, "nome", str(lutador))
            pts = getattr(lutador, "pontos", 0)
            clube_atual = getattr(lutador, "clube", self.clubes_cadastrados[0])

            if clube_atual not in self.clubes_cadastrados:
                self.clubes_cadastrados.append(clube_atual)

            dd_clube = ft.Dropdown(
                width=220,
                options=[ft.dropdown.Option(c) for c in self.clubes_cadastrados],
                value=clube_atual,
                dense=True,
                border_color="#444444",
                on_change=lambda e, l=lutador: self.salvar_clube_lutador(l, e.control.value)
            )

            tf_pontos = ft.TextField(
                value=str(pts),
                width=90,
                keyboard_type=ft.KeyboardType.NUMBER,
                dense=True,
                border_color="#444444",
                on_change=lambda e, l=lutador: self.salvar_pontos_lutador(l, e.control.value)
            )

            self.tabela.rows.append(
                ft.DataRow(
                    cells=[
                        ft.DataCell(ft.Text(str(idx), color="white", weight=ft.FontWeight.BOLD)),
                        ft.DataCell(ft.Text(nome_str, color="white")),
                        ft.DataCell(dd_clube),
                        ft.DataCell(tf_pontos),
                    ]
                )
            )

        if self.page:
            self.page.update()
        else:
            self.update()

    def solicitar_exportacao(self, e):
        self.file_picker.save_file(
            dialog_title="Salvar Planilha do Ranking",
            file_name="Ranking_Karlbruder.xlsx",
            allowed_extensions=["xlsx"]
        )

    def processar_salvamento_excel(self, e: ft.FilePickerResultEvent):
        if not e.path:
            return

        caminho_arquivo = e.path
        if not caminho_arquivo.endswith(".xlsx"):
            caminho_arquivo += ".xlsx"

        dados_ranking = []
        lutadores_ordenados = sorted(
            getattr(self.state, "lutadores", []), 
            key=lambda l: getattr(l, "pontos", 0), 
            reverse=True
        )

        for idx, lutador in enumerate(lutadores_ordenados, start=1):
            dados_ranking.append({
                "posicao": idx,
                "nome": getattr(lutador, "nome", str(lutador)),
                "clube": getattr(lutador, "clube", self.clubes_cadastrados[0]),
                "pontos": getattr(lutador, "pontos", 0)
            })

        try:
            exportar_ranking_excel(dados_ranking, caminho_arquivo)
            self.page.snack_bar = ft.SnackBar(ft.Text(f"Planilha salva com sucesso em: {caminho_arquivo}"))
            self.page.snack_bar.open = True
            self.page.update()
        except Exception as ex:
            self.page.snack_bar = ft.SnackBar(ft.Text(f"Erro ao salvar planilha: {ex}"))
            self.page.snack_bar.open = True
            self.page.update()