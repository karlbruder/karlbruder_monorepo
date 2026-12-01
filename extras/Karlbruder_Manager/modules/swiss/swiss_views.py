import flet as ft
from modules.swiss.swiss_rules import SwissState
from modules.swiss.aba1_swissinscricao import AbaInscricoes
from modules.swiss.aba2_swissrodadas import AbaRodadas
from modules.swiss.aba3_swissranking import AbaRanking

class SwissView(ft.Container):
    def __init__(self):
        super().__init__()
        self.expand = True
        self.state = SwissState()

        self.aba_inscricoes = AbaInscricoes(self.state)
        self.aba_rodadas = AbaRodadas(self.state)
        self.aba_ranking = AbaRanking(self.state)

        self.tabs = ft.Tabs(
            selected_index=0,
            animation_duration=300,
            indicator_color="#a31621",
            label_color="#e2b714",
            unselected_label_color="#888888",
            on_change=self.mudar_aba,
            tabs=[
                ft.Tab(
                    text="1. Inscrições",
                    icon=ft.Icons.GRID_VIEW_ROUNDED,
                    content=self.aba_inscricoes,
                ),
                ft.Tab(
                    text="2. Rodadas (Suíço)",
                    icon=ft.Icons.FORMAT_LIST_NUMBERED,
                    content=self.aba_rodadas,
                ),
                ft.Tab(
                    text="3. Ranking / Planilhas",
                    icon=ft.Icons.BAR_CHART,
                    content=self.aba_ranking,
                ),
            ],
            expand=True,
        )

        self.content = self.tabs

    def mudar_aba(self, e):
        # Atualiza a visualização das abas ao alternar entre elas
        if self.tabs.selected_index == 2:
            self.aba_ranking.atualizar_tabela()
        elif self.tabs.selected_index == 1:
            self.aba_rodadas.renderizar_partidas()
        self.update()