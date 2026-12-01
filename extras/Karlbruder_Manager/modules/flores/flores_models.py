"""DEPRECADO: DummyAtleta/DummyLuta não são mais usados (o chaveamento usa flowers_rules.Luta).
Mantido apenas por compatibilidade com código antigo."""
class DummyAtleta:
    def __init__(self, nome="Atleta"):
        self.nome = nome
        self.cartao_amarelo = 0
        self.cartao_vermelho = 0
        self.cartao_preto = 0

class DummyLuta:
    def __init__(self, id_luta="1", atleta1=None, atleta2=None):
        self.id_luta = id_luta
        self.atleta1 = atleta1 or DummyAtleta("Lutador 1")
        self.atleta2 = atleta2 or DummyAtleta("Lutador 2")
        self.pontos1 = 0
        self.pontos2 = 0
        self.assalto_atual = 1
        self.max_assaltos = 5
        self.fase = "Eliminatória"
        self.encerrada = False
        self.vencedor = None
        self.duplos_abertos = 0
        self.duplos_fechados = 0

    def registrar_golpe(self, atleta_num, pontos_base, controle, afterblow):
        pts = max(0, pontos_base + (1 if controle else 0) - afterblow)
        if atleta_num == 1:
            self.pontos1 += pts
        else:
            self.pontos2 += pts

    def ajustar_pontos(self, atleta_num, delta):
        if atleta_num == 1:
            self.pontos1 = max(0, self.pontos1 + delta)
        else:
            self.pontos2 = max(0, self.pontos2 + delta)

    def registrar_duplo_aberto(self):
        self.duplos_abertos += 1

    def registrar_duplo_fechado(self):
        self.duplos_fechados += 1

    def finalizar_luta(self):
        self.encerrada = True
        if self.pontos1 > self.pontos2:
            self.vencedor = self.atleta1
        elif self.pontos2 > self.pontos1:
            self.vencedor = self.atleta2
        else:
            self.vencedor = None