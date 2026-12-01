import flet as ft

class AbaRodadas(ft.Container):
    def __init__(self, state):
        super().__init__()
        self.state = state
        self.expand = True
        self.padding = 20

        self.txt_rodada = ft.Text(
            self.obter_texto_rodada(), 
            size=22, 
            weight=ft.FontWeight.BOLD, 
            color="#e2b714"
        )

        self.btn_emparelhar = ft.ElevatedButton(
            "Gerar Emparelhamento",
            icon=ft.Icons.SPORTS_MARTIAL_ARTS,
            bgcolor="#a31621",
            color="white",
            on_click=self.gerar_emparelhamento
        )

        self.coluna_partidas = ft.Column(expand=True, scroll=ft.ScrollMode.AUTO, spacing=10)

        self.container_rodada = ft.Container(
            content=self.coluna_partidas,
            bgcolor="#1e1e1e",
            border_radius=10,
            border=ft.border.all(1, "#333333"),
            padding=15,
            expand=True
        )

        self.content = ft.Column([
            ft.Row(
                [self.txt_rodada, self.btn_emparelhar],
                alignment=ft.MainAxisAlignment.SPACE_BETWEEN
            ),
            ft.Divider(color="#444444"),
            self.container_rodada
        ], expand=True)

    def did_mount(self):
        self.renderizar_partidas()

    def obter_texto_rodada(self):
        num = getattr(self.state, "rodada_atual", 0)
        return f"Rodada: {num}" if num > 0 else "Rodada: Não Iniciada"

    def verificar_rodada_concluida(self):
        """Verifica se todas as lutas da rodada foram encerradas."""
        partidas = getattr(self.state, "partidas_atuais", [])
        if not partidas:
            return True

        for p in partidas:
            is_bye = getattr(p, "is_bye", False) or getattr(p, "lutador2", None) is None
            encerrada = getattr(p, "encerrada", False) or getattr(p, "concluida", False)
            if not is_bye and not encerrada:
                return False
        return True

    def gerar_emparelhamento(self, e):
        lutadores = getattr(self.state, "lutadores", [])
        if len(lutadores) < 2:
            self.exibir_alerta("Inscrições Insuficientes", "É necessário cadastrar pelo menos 2 lutadores na Aba 1 para gerar as lutas.")
            return

        # Trava: impede a geração de novas lutas enquanto houver lutas ativas
        if not self.verificar_rodada_concluida():
            self.exibir_alerta("Lutas Pendentes", "Conclua todas as lutas da rodada atual antes de gerar um novo emparelhamento.")
            return

        sucesso = self.state.gerar_proxima_rodada()
        if not sucesso:
            self.exibir_alerta("Aviso", "Não foi possível gerar novos emparelhamentos.")
            return

        self.renderizar_partidas()

    def exibir_alerta(self, titulo, mensagem):
        dialog = ft.AlertDialog(
            title=ft.Text(titulo, color="#e2b714", weight=ft.FontWeight.BOLD),
            content=ft.Text(mensagem, color="white"),
            actions=[
                ft.TextButton("Entendido", on_click=lambda _: self.page.close(dialog))
            ]
        )
        self.page.open(dialog)

    def abrir_mesa_arbitragem(self, partida):
        """Abre a Mesa de Arbitragem com suporte a correção e retorno seguro ao painel."""
        l1 = partida.lutador1
        l2 = partida.lutador2

        nome_l1 = getattr(l1, "nome", str(l1))
        nome_l2 = getattr(l2, "nome", str(l2))

        p1_pts = 0
        p2_pts = 0
        encontros_validos = 0
        encontros_totais = 0
        historico = []   # (jogador, pontos) de cada lançamento, para desfazer corretamente

        txt_placar = ft.Text("0 - 0", size=48, weight=ft.FontWeight.BOLD, color="#e2b714")
        
        txt_status = ft.Text(
            "Encontros Válidos: 0/3  |  Encontros Totais: 0/10", 
            size=18, 
            color="white", 
            weight=ft.FontWeight.BOLD,
            text_align=ft.TextAlign.CENTER
        )

        def atualizar_placar():
            txt_placar.value = f"{p1_pts} - {p2_pts}"
            
            if encontros_validos >= 3 or encontros_totais >= 10:
                txt_status.value = f"Encontros Válidos: {encontros_validos}/3  |  Encontros Totais: {encontros_totais}/10\n⚠️ (Encontros Finalizados)"
                txt_status.color = "#e2b714"
            else:
                txt_status.value = f"Encontros Válidos: {encontros_validos}/3  |  Encontros Totais: {encontros_totais}/10"
                txt_status.color = "white"

            self.page.update()

        def registrar_ponto(jogador, pontos):
            nonlocal p1_pts, p2_pts, encontros_validos, encontros_totais
            if p1_pts + p2_pts + pontos > 6:
                self.exibir_alerta("Limite", "O máximo permitido é 6 pontos por combate.")
                return

            encontros_totais += 1
            encontros_validos += 1
            historico.append((jogador, pontos))
            if jogador == 1:
                p1_pts += pontos
            else:
                p2_pts += pontos

            atualizar_placar()

        def descontar_ponto(jogador):
            """Desfaz o último ponto lançado para o lutador (respeita golpes de 2 ou 3 pontos)."""
            nonlocal p1_pts, p2_pts, encontros_validos, encontros_totais
            for i in range(len(historico) - 1, -1, -1):
                if historico[i][0] == jogador:
                    _, pts = historico.pop(i)
                    if jogador == 1:
                        p1_pts = max(0, p1_pts - pts)
                    else:
                        p2_pts = max(0, p2_pts - pts)
                    encontros_validos = max(0, encontros_validos - 1)
                    encontros_totais = max(0, encontros_totais - 1)
                    break
            atualizar_placar()

        def registrar_invalido():
            nonlocal encontros_totais
            encontros_totais += 1
            atualizar_placar()

        def descontar_invalido():
            nonlocal encontros_totais
            if encontros_totais > 0:
                encontros_totais -= 1
            atualizar_placar()

        def registrar_nulo():
            atualizar_placar()

        def voltar_para_arbitragem(dialog_conf):
            self.page.close(dialog_conf)
            self.page.open(dialog)

        def confirmar_e_finalizar():
            """Exibe popup de confirmação antes de encerrar e permite voltar à mesa."""
            dialog_confirm = ft.AlertDialog(
                title=ft.Text("Confirmar Encerramento", color="#e2b714", weight=ft.FontWeight.BOLD),
                content=ft.Text(
                    f"Confirma o resultado do combate?\n\n"
                    f"🔴 {nome_l1}: {p1_pts} pts\n"
                    f"🔵 {nome_l2}: {p2_pts} pts\n\n"
                    f"Válidos: {encontros_validos}/3 | Totais: {encontros_totais}/10",
                    color="white",
                    size=16
                ),
                actions=[
                    ft.TextButton("Voltar e Corrigir", on_click=lambda _: voltar_para_arbitragem(dialog_confirm)),
                    ft.ElevatedButton(
                        "Confirmar e Salvar", 
                        bgcolor="#27ae60", 
                        color="white", 
                        on_click=lambda _: [self.page.close(dialog_confirm), executar_salvamento()]
                    )
                ]
            )
            self.page.open(dialog_confirm)

        def executar_salvamento():
            if hasattr(partida, "finalizar_combate"):
                partida.finalizar_combate(p1_pts, p2_pts)
            else:
                partida.p1_score = p1_pts
                partida.p2_score = p2_pts
                partida.encerrada = True
                if hasattr(l1, "pontos"): l1.pontos += p1_pts
                if hasattr(l2, "pontos"): l2.pontos += p2_pts

            self.page.close(dialog)
            self.renderizar_partidas()

        dialog = ft.AlertDialog(
            title=ft.Column([
                ft.Text(f"{nome_l1} vs {nome_l2}", size=24, weight=ft.FontWeight.BOLD, color="white", text_align=ft.TextAlign.CENTER),
                ft.Container(content=txt_placar, alignment=ft.alignment.center),
                ft.Container(content=txt_status, alignment=ft.alignment.center),
            ], spacing=5, horizontal_alignment=ft.CrossAxisAlignment.CENTER),
            content=ft.Container(
                width=680,
                height=420,
                content=ft.Column([
                    ft.Row([
                        # Lutador 1 (Lado Vermelho)
                        ft.Container(
                            expand=True,
                            padding=12,
                            bgcolor="#2d2d2d",
                            border_radius=8,
                            border=ft.border.all(1, "#444444"),
                            content=ft.Column([
                                ft.Text(nome_l1, weight=ft.FontWeight.BOLD, size=18, color="#e2b714"),
                                ft.ElevatedButton(
                                    "Golpe Nobre (+2 pts)\n(Cabeça / Tronco / Controle)",
                                    bgcolor="#a31621",
                                    color="white",
                                    height=48,
                                    on_click=lambda _: registrar_ponto(1, 2)
                                ),
                                ft.ElevatedButton(
                                    "Extremidades / Ringout (+1 pt)\n(Braços / Pernas / Mãos)",
                                    bgcolor="#c0392b",
                                    color="white",
                                    height=48,
                                    on_click=lambda _: registrar_ponto(1, 1)
                                ),
                                ft.OutlinedButton(
                                    "Corrigir / Descontar (-1 Pt)",
                                    style=ft.ButtonStyle(color="#ff6b6b"),
                                    height=38,
                                    on_click=lambda _: descontar_ponto(1)
                                ),
                            ], horizontal_alignment=ft.CrossAxisAlignment.STRETCH, spacing=8)
                        ),
                        # Lutador 2 (Lado Azul)
                        ft.Container(
                            expand=True,
                            padding=12,
                            bgcolor="#2d2d2d",
                            border_radius=8,
                            border=ft.border.all(1, "#444444"),
                            content=ft.Column([
                                ft.Text(nome_l2, weight=ft.FontWeight.BOLD, size=18, color="#005b96"),
                                ft.ElevatedButton(
                                    "Golpe Nobre (+2 pts)\n(Cabeça / Tronco / Controle)",
                                    bgcolor="#005b96",
                                    color="white",
                                    height=48,
                                    on_click=lambda _: registrar_ponto(2, 2)
                                ),
                                ft.ElevatedButton(
                                    "Extremidades / Ringout (+1 pt)\n(Braços / Pernas / Mãos)",
                                    bgcolor="#03396c",
                                    color="white",
                                    height=48,
                                    on_click=lambda _: registrar_ponto(2, 1)
                                ),
                                ft.OutlinedButton(
                                    "Corrigir / Descontar (-1 Pt)",
                                    style=ft.ButtonStyle(color="#4fc3f7"),
                                    height=38,
                                    on_click=lambda _: descontar_ponto(2)
                                ),
                            ], horizontal_alignment=ft.CrossAxisAlignment.STRETCH, spacing=8)
                        )
                    ], spacing=15),
                    ft.Container(height=5),
                    ft.Row([
                        ft.ElevatedButton(
                            "Double / Afterblow",
                            bgcolor="#555555",
                            color="white",
                            height=45,
                            on_click=lambda _: registrar_invalido()
                        ),
                        ft.ElevatedButton(
                            "Encontro Nulo",
                            bgcolor="#333333",
                            color="white",
                            height=45,
                            on_click=lambda _: registrar_nulo()
                        ),
                        ft.OutlinedButton(
                            "Descontar Total (-1)",
                            style=ft.ButtonStyle(color="#cccccc"),
                            height=45,
                            on_click=lambda _: descontar_invalido()
                        ),
                    ], alignment=ft.MainAxisAlignment.SPACE_EVENLY)
                ], scroll=ft.ScrollMode.AUTO, expand=True)
            ),
            actions=[
                ft.ElevatedButton(
                    "Encerrar / Salvar Combate", 
                    bgcolor="#27ae60", 
                    color="white", 
                    on_click=lambda _: confirmar_e_finalizar()
                )
            ]
        )

        self.page.open(dialog)

    def renderizar_partidas(self):
        self.txt_rodada.value = self.obter_texto_rodada()
        self.coluna_partidas.controls.clear()
        partidas = getattr(self.state, "partidas_atuais", [])

        if not partidas:
            self.coluna_partidas.controls.append(
                ft.Text("Nenhum emparelhamento gerado ainda. Clique em 'Gerar Emparelhamento'.", color="#888888")
            )
        else:
            for partida in partidas:
                l1 = getattr(partida, "lutador1", None) or getattr(partida, "l1", "Lutador 1")
                l2 = getattr(partida, "lutador2", None) or getattr(partida, "l2", None)

                nome_l1 = getattr(l1, "nome", str(l1))
                pts_l1 = getattr(l1, "pontos", 0)

                encerrada = getattr(partida, "encerrada", False) or getattr(partida, "concluida", False)
                is_bye = getattr(partida, "is_bye", False) or l2 is None

                if is_bye:
                    card_content = ft.Row([
                        ft.Text(
                            f"{nome_l1} (BYE - Vitória Automática 3-0)", 
                            size=14, 
                            weight=ft.FontWeight.BOLD, 
                            color="#a31621"
                        )
                    ], alignment=ft.MainAxisAlignment.START)
                else:
                    nome_l2 = getattr(l2, "nome", str(l2))
                    pts_l2 = getattr(l2, "pontos", 0)

                    p1_score = getattr(partida, "p1_score", 0)
                    p2_score = getattr(partida, "p2_score", 0)

                    if encerrada:
                        status_control = ft.Container(
                            content=ft.Text(f"Encerrado: {p1_score} - {p2_score}", color="#888888", weight=ft.FontWeight.BOLD),
                            bgcolor="#1e1e1e",
                            padding=ft.padding.symmetric(horizontal=12, vertical=8),
                            border_radius=5
                        )
                    else:
                        status_control = ft.ElevatedButton(
                            "Lutar / Pontuar",
                            bgcolor="#e2b714",
                            color="black",
                            style=ft.ButtonStyle(shape=ft.RoundedRectangleBorder(radius=5)),
                            on_click=lambda e, p=partida: self.abrir_mesa_arbitragem(p)
                        )

                    card_content = ft.Row([
                        ft.Text(f"{nome_l1} ({pts_l1} pts)  VS  {nome_l2} ({pts_l2} pts)", size=15, color="white", weight=ft.FontWeight.W_500),
                        status_control
                    ], alignment=ft.MainAxisAlignment.SPACE_BETWEEN)

                card = ft.Container(
                    bgcolor="#2d2d2d",
                    border_radius=5,
                    padding=ft.padding.symmetric(horizontal=15, vertical=12),
                    border=ft.border.all(1, "#333333"),
                    content=card_content
                )
                self.coluna_partidas.controls.append(card)

        if self.page:
            self.page.update()
        else:
            self.update()