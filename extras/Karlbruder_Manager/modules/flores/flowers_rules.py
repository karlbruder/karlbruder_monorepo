class Atleta:
    def __init__(self, nome, clube="Independente"):
        self.nome = nome
        self.clube = clube
        self.vitorias = 0
        self.derrotas = 0
        self.pontos_pro = 0
        self.pontos_contra = 0
        self.cartao_amarelo = 0
        self.cartao_vermelho = 0
        self.cartao_preto = 0

    def saldo_pontos(self):
        return self.pontos_pro - self.pontos_contra

class Luta:
    def __init__(self, id_luta, atleta1, atleta2, fase="Eliminatória"):
        self.id_luta = id_luta
        self.atleta1 = atleta1
        self.atleta2 = atleta2
        self.fase = fase
        # "Quartas de Final" e "Oitavas de Final" contêm "Final": comparar o nome exato da fase
        self.max_assaltos = 7 if fase in ("Semifinal", "Final") else 5
        self.pontos1 = 0
        self.pontos2 = 0
        self.assalto_atual = 1
        self.duplos_abertos = 0
        self.duplos_fechados = 0
        self.vencedor = None
        self.encerrada = False

    def registrar_golpe(self, atleta_num, pontos_base, controle, afterblow_oponente):
        if self.encerrada:
            return
        pontos_liquidos = max(0, (pontos_base + (1 if controle else 0)) - afterblow_oponente)
        self.ajustar_pontos(atleta_num, pontos_liquidos)
        if self.assalto_atual < self.max_assaltos:
            self.assalto_atual += 1

    def ajustar_pontos(self, atleta_num, delta):
        if atleta_num == 1:
            self.pontos1 = max(0, self.pontos1 + delta)
            if self.atleta1:
                self.atleta1.pontos_pro = max(0, self.atleta1.pontos_pro + delta)
            if self.atleta2:
                self.atleta2.pontos_contra = max(0, self.atleta2.pontos_contra + delta)
        else:
            self.pontos2 = max(0, self.pontos2 + delta)
            if self.atleta2:
                self.atleta2.pontos_pro = max(0, self.atleta2.pontos_pro + delta)
            if self.atleta1:
                self.atleta1.pontos_contra = max(0, self.atleta1.pontos_contra + delta)

    def registrar_duplo_aberto(self):
        self.duplos_abertos += 1
        if self.assalto_atual < self.max_assaltos:
            self.assalto_atual += 1

    def registrar_duplo_fechado(self):
        self.duplos_fechados += 1

    def finalizar_luta(self):
        if self.encerrada or not self.atleta1 or not self.atleta2:
            return
        self.encerrada = True
        if self.pontos1 > self.pontos2:
            self.vencedor = self.atleta1
            self.atleta1.vitorias += 1
            self.atleta2.derrotas += 1
        elif self.pontos2 > self.pontos1:
            self.vencedor = self.atleta2
            self.atleta2.vitorias += 1
            self.atleta1.derrotas += 1

class TorneioManager:
    def __init__(self):
        self.atletas = []
        self.lutas = {}
        self.luta_ativa = None

    def adicionar_atleta(self, nome, clube="Independente"):
        atleta = Atleta(nome, clube)
        self.atletas.append(atleta)
        return atleta

    def remover_atleta(self, nome):
        self.atletas = [a for a in self.atletas if a.nome != nome]

    def obter_atleta(self, nome):
        for a in self.atletas:
            if a.nome == nome:
                return a
        return Atleta(nome)

    def atualizar_progresso_chaveamento(self):
        """Avança os vencedores automaticamente para as próximas fases."""
        # Se for chave de 8 (com Quartas de Final)
        if "Quartas #1" in self.lutas:
            q1 = self.lutas.get("Quartas #1")
            q2 = self.lutas.get("Quartas #2")
            q3 = self.lutas.get("Quartas #3")
            q4 = self.lutas.get("Quartas #4")

            # Semifinal 1
            if q1 or q2:
                a1 = q1.vencedor if q1 and q1.encerrada else (q1.atleta1 if q1 else Atleta("A Definir"))
                a2 = q2.vencedor if q2 and q2.encerrada else (q2.atleta1 if q2 else Atleta("A Definir"))
                if "Semifinal 1" not in self.lutas:
                    self.lutas["Semifinal 1"] = Luta("Semifinal 1", a1, a2, fase="Semifinal")
                else:
                    sf1 = self.lutas["Semifinal 1"]
                    if q1 and q1.encerrada and q1.vencedor: sf1.atleta1 = q1.vencedor
                    if q2 and q2.encerrada and q2.vencedor: sf1.atleta2 = q2.vencedor

            # Semifinal 2
            if q3 or q4:
                a3 = q3.vencedor if q3 and q3.encerrada else (q3.atleta1 if q3 else Atleta("A Definir"))
                a4 = q4.vencedor if q4 and q4.encerrada else (q4.atleta1 if q4 else Atleta("A Definir"))
                if "Semifinal 2" not in self.lutas:
                    self.lutas["Semifinal 2"] = Luta("Semifinal 2", a3, a4, fase="Semifinal")
                else:
                    sf2 = self.lutas["Semifinal 2"]
                    if q3 and q3.encerrada and q3.vencedor: sf2.atleta1 = q3.vencedor
                    if q4 and q4.encerrada and q4.vencedor: sf2.atleta2 = q4.vencedor

        # Grande Final
        sf1 = self.lutas.get("Semifinal 1")
        sf2 = self.lutas.get("Semifinal 2")
        if sf1 or sf2:
            a_f1 = sf1.vencedor if sf1 and sf1.encerrada else Atleta("Vencedor SF1")
            a_f2 = sf2.vencedor if sf2 and sf2.encerrada else Atleta("Vencedor SF2")

            if "Grande Final" not in self.lutas:
                if (sf1 and sf1.encerrada) or (sf2 and sf2.encerrada):
                    self.lutas["Grande Final"] = Luta("Grande Final", a_f1, a_f2, fase="Final")
            else:
                g_final = self.lutas["Grande Final"]
                if sf1 and sf1.encerrada and sf1.vencedor: g_final.atleta1 = sf1.vencedor
                if sf2 and sf2.encerrada and sf2.vencedor: g_final.atleta2 = sf2.vencedor

    def obter_ranking(self):
        return sorted(
            self.atletas,
            key=lambda a: (a.vitorias, a.saldo_pontos(), a.pontos_pro, -a.cartao_vermelho, -a.cartao_amarelo),
            reverse=True
        )