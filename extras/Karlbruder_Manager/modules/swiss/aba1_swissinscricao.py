import flet as ft

class AbaInscricoes(ft.Container):
    def __init__(self, state):
        super().__init__()
        self.state = state
        self.expand = True
        self.padding = 20

        self.tf_nome = ft.TextField(
            label="Nome do Lutador",
            hint_text="Digite o nome do participante...",
            expand=True,
            autofocus=True,
            on_submit=self.adicionar_lutador,
            border_color="#e2b714"
        )

        self.btn_adicionar = ft.ElevatedButton(
            "+ Adicionar",
            bgcolor="#a31621",
            color="white",
            on_click=self.adicionar_lutador
        )

        self.lista_lutadores = ft.ListView(
            expand=True,
            spacing=8,
            padding=10
        )

        # Encarte cinza elegante para a lista de inscritos
        self.container_inscritos = ft.Container(
            content=self.lista_lutadores,
            expand=True,
            bgcolor="#1e1e1e",
            border_radius=10,
            border=ft.border.all(1, "#333333"),
            padding=10
        )

        self.content = ft.Column([
            ft.Row([self.tf_nome, self.btn_adicionar]),
            ft.Divider(color="#444444"),
            ft.Text("Inscritos:", size=18, weight=ft.FontWeight.BOLD, color="#e2b714"),
            self.container_inscritos
        ], expand=True)

    def did_mount(self):
        self.atualizar_lista()

    def adicionar_lutador(self, e):
        nome = self.tf_nome.value.strip()
        if nome:
            if hasattr(self.state, "adicionar_lutador"):
                self.state.adicionar_lutador(nome)
            else:
                self.state.lutadores.append(nome)
            self.tf_nome.value = ""
            self.atualizar_lista()
            self.tf_nome.focus()

    def remover_lutador(self, lutador):
        if hasattr(self.state, "remover_lutador"):
            self.state.remover_lutador(lutador)
        elif lutador in self.state.lutadores:
            self.state.lutadores.remove(lutador)
        self.atualizar_lista()

    def atualizar_lista(self):
        self.lista_lutadores.controls.clear()
        for idx, lutador in enumerate(self.state.lutadores, start=1):
            nome_str = lutador.nome if hasattr(lutador, "nome") else str(lutador)
            
            card_lutador = ft.Container(
                bgcolor="#2a2a2a",
                border_radius=8,
                padding=ft.padding.symmetric(horizontal=15, vertical=8),
                border=ft.border.all(1, "#3d3d3d"),
                content=ft.Row(
                    alignment=ft.MainAxisAlignment.SPACE_BETWEEN,
                    controls=[
                        ft.Row([
                            ft.Container(
                                content=ft.Text(f"#{idx}", size=12, weight=ft.FontWeight.BOLD, color="#e2b714"),
                                bgcolor="#181818",
                                padding=ft.padding.symmetric(horizontal=8, vertical=4),
                                border_radius=4
                            ),
                            ft.Text(nome_str, size=16, color="white", weight=ft.FontWeight.W_500)
                        ]),
                        ft.IconButton(
                            icon=ft.Icons.DELETE_OUTLINE,
                            icon_color="#ff5555",
                            tooltip="Remover Lutador",
                            on_click=lambda e, l=lutador: self.remover_lutador(l)
                        )
                    ]
                )
            )
            self.lista_lutadores.controls.append(card_lutador)
        
        if self.page:
            self.page.update()
        else:
            self.update()