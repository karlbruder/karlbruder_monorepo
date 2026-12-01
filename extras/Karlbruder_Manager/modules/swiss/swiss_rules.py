class Lutador:
    def __init__(self, nome, clube="Karlbrüder"):
        self.nome = str(nome).strip()
        self.clube = clube
        self.pontos = 0
        self.oponentes = set()
        self.byes = 0

    def __repr__(self):
        return self.nome

class Partida:
    def __init__(self, lutador1, lutador2=None):
        self.lutador1 = lutador1
        self.lutador2 = lutador2
        self.p1_score = 0
        self.p2_score = 0
        self.encerrada = False
        self.is_bye = False

        # Regra de BYE: Vitória automática de 3 pontos para o lutador sem oponente
        if self.lutador2 is None:
            self.p1_score = 3
            self.p2_score = 0
            self.encerrada = True
            self.is_bye = True
            if self.lutador1:
                self.lutador1.pontos += 3
                self.lutador1.byes += 1

    def finalizar_combate(self, p1_pts, p2_pts):
        if self.is_bye or self.encerrada:
            return

        self.p1_score = p1_pts
        self.p2_score = p2_pts
        self.encerrada = True

        # Soma a pontuação real acumulada do combate no ranking geral
        if self.lutador1:
            self.lutador1.pontos += p1_pts
        if self.lutador2:
            self.lutador2.pontos += p2_pts

        # Histórico de oponentes para não repetir confrontos
        if self.lutador1 and self.lutador2:
            self.lutador1.oponentes.add(self.lutador2.nome)
            self.lutador2.oponentes.add(self.lutador1.nome)

def _parear_sem_repeticao(lista, limite=200000):
    """Backtracking: pareia todos sem repetir adversário. None se impossível (ou se estourar o limite)."""
    contador = [0]

    def rec(restantes):
        if not restantes:
            return []
        contador[0] += 1
        if contador[0] > limite:
            return None
        a = restantes[0]
        for i in range(1, len(restantes)):
            b = restantes[i]
            if b.nome not in a.oponentes:
                r = rec(restantes[1:i] + restantes[i + 1:])
                if r is not None:
                    return [(a, b)] + r
        return None

    return rec(list(lista))


class SwissState:
    def __init__(self):
        self.lutadores = []
        self.partidas_atuais = []
        self.rodada_atual = 0
        self.historico_rodadas = []

    def adicionar_lutador(self, nome_ou_obj, clube="Karlbrüder"):
        if isinstance(nome_ou_obj, str):
            nome = nome_ou_obj.strip()
            if nome and not any(l.nome == nome for l in self.lutadores):
                self.lutadores.append(Lutador(nome, clube))
        elif isinstance(nome_ou_obj, Lutador):
            if not any(l.nome == nome_ou_obj.nome for l in self.lutadores):
                self.lutadores.append(nome_ou_obj)

    def remover_lutador(self, lutador):
        nome = lutador.nome if isinstance(lutador, Lutador) else str(lutador)
        self.lutadores = [l for l in self.lutadores if l.nome != nome]

    def gerar_proxima_rodada(self):
        # TRAVA DE SEGURANÇA: Verifica se a rodada atual possui lutas pendentes
        if any(not p.encerrada for p in self.partidas_atuais):
            return False

        # Garantir conversão de strings simples para objetos Lutador se necessário
        for i, l in enumerate(self.lutadores):
            if isinstance(l, str):
                self.lutadores[i] = Lutador(l)

        if len(self.lutadores) < 2:
            return False

        # Ordenar atletas por pontuação acumulada
        nao_pareados = sorted(self.lutadores, key=lambda x: x.pontos, reverse=True)
        bye_player = None

        # Tratamento de BYE para número ímpar de participantes (quem ainda não folgou)
        if len(nao_pareados) % 2 != 0:
            for i in range(len(nao_pareados) - 1, -1, -1):
                if nao_pareados[i].byes == 0:
                    bye_player = nao_pareados.pop(i)
                    break
            if bye_player is None:
                bye_player = nao_pareados.pop(-1)

        # Emparelhamento: primeiro tenta SEM repetir adversários (backtracking);
        # só se for impossível aceita a repetição.
        pares = _parear_sem_repeticao(nao_pareados)
        if pares is None:
            pares, resto = [], list(nao_pareados)
            while resto:
                l1 = resto.pop(0)
                idx = next((i for i, l2 in enumerate(resto) if l2.nome not in l1.oponentes), 0)
                pares.append((l1, resto.pop(idx)))

        novas_partidas = []
        if bye_player is not None:
            novas_partidas.append(Partida(bye_player, None))
        novas_partidas.extend(Partida(a, b) for a, b in pares)
        if not novas_partidas:
            return False

        # Só agora (geração bem-sucedida) a rodada anterior entra no histórico, uma única vez
        if self.partidas_atuais:
            self.historico_rodadas.append(self.partidas_atuais)
        self.partidas_atuais = novas_partidas
        self.rodada_atual += 1
        return True
