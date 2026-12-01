"""
Testes da lógica do Monomachia (sem Qt).

Executar na raiz do projeto:
    python -m unittest modules.monomachia.tests.test_monomachia -v
"""
import json
import random
import unittest
from fractions import Fraction

from modules.monomachia import pairing
from modules.monomachia.rules import (
    Regras, RegraErro, rodadas_necessarias, hoplitai_elegivel, mesma_escola,
    BRANCO, NEGRO, EXTREMIDADE, PROFUNDO, CONTROLE, SEM_PONTUACAO, INCONCLUSIVO,
    ST_AGENDADA, ST_ANDAMENTO, ST_PAUSADA, ST_AGUARDANDO, ST_FINALIZADA, ATIVO, INATIVO,
)
from modules.monomachia.torneio import Torneio


class Relogio:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t

    def avancar(self, s):
        self.t += s


def novo(n=8, escolas=4, seed=1):
    rel = Relogio()
    t = Torneio("Teste", relogio=rel)
    rng = random.Random(seed)
    for i in range(n):
        t.adicionar_atleta(f"Atleta {i + 1:02d}", f"Escola {i % escolas}")
    return t, rel, rng


def jogar(t, rel, rng, luta, modo="sete"):
    """Joga uma luta pela API pública: 'sete' (7 assaltos), 'tempo' ou 'empate'."""
    t.iniciar_luta(luta.id)
    if modo == "empate":
        for _ in range(3):
            t.registrar_assalto(luta.id, BRANCO, PROFUNDO)
            t.registrar_assalto(luta.id, NEGRO, PROFUNDO)
        t.registrar_assalto(luta.id, "nenhum", SEM_PONTUACAO)
    elif modo == "tempo":
        t.registrar_assalto(luta.id, rng.choice([BRANCO, NEGRO]), rng.choice([EXTREMIDADE, PROFUNDO]))
        rel.avancar(121)
        t.tick()
    else:
        while luta.status == ST_ANDAMENTO:
            if rng.random() < 0.2:
                t.registrar_assalto(luta.id, "nenhum", SEM_PONTUACAO)
            else:
                t.registrar_assalto(luta.id, rng.choice([BRANCO, NEGRO]),
                                    rng.choice([EXTREMIDADE, PROFUNDO, CONTROLE]))
    t.confirmar_resultado(luta.id)


def rodada_completa(t, rel, rng, modo=None):
    res = t.gerar_rodada(seed=rng.randrange(10 ** 6))
    n = t.rodada_rascunho()
    t.publicar_rodada(n, aceitar_excecoes=True)
    for l in t.lutas_da_rodada(n):
        if not l.bye:
            jogar(t, rel, rng, l, modo or rng.choice(["sete", "sete", "tempo", "empate"]))
    return res


class TestRegras(unittest.TestCase):
    def test_pontos_ranking_exemplos_do_regulamento(self):
        r = Regras()
        self.assertEqual(r.pontos_ranking(7, 4), 1 + Fraction(6, 21))      # 1,2857
        self.assertEqual(r.pontos_ranking(9, 3), 1 + Fraction(12, 21))     # 1,5714
        self.assertEqual(r.pontos_ranking(21, 0), Fraction(3))             # bônus máximo = 2
        self.assertEqual(r.pontos_ranking(5, 5), Fraction(1, 2))
        self.assertEqual(r.pontos_ranking(0, 0), Fraction(1, 2))
        self.assertEqual(r.pontos_ranking(2, 9), Fraction(0))
        self.assertEqual(r.pontos_bye(), Fraction(1))
        self.assertAlmostEqual(float(r.pontos_ranking(1, 0)) - 1, 0.0952, places=3)  # figura 1: 0,10

    def test_zero_a_zero_opcional_da_planilha(self):
        r = Regras(empate_zero_a_zero_vale_zero=True)
        self.assertEqual(r.pontos_ranking(0, 0), Fraction(0))
        self.assertEqual(r.pontos_ranking(3, 3), Fraction(1, 2))

    def test_rodadas_necessarias(self):
        casos = {2: 1, 3: 2, 4: 2, 5: 3, 8: 3, 9: 4, 32: 5, 33: 6, 60: 6, 64: 6, 65: 7}
        for n, esperado in casos.items():
            self.assertEqual(rodadas_necessarias(n), esperado, n)
        with self.assertRaises(RegraErro):
            rodadas_necessarias(1)

    def test_hoplitai_dois_de_tres(self):
        self.assertTrue(hoplitai_elegivel(True, True, False))
        self.assertTrue(hoplitai_elegivel(False, True, True))
        self.assertFalse(hoplitai_elegivel(True, False, False))

    def test_escola(self):
        self.assertTrue(mesma_escola("Karlbrüder", " karlbruder "))
        self.assertFalse(mesma_escola("", ""))
        self.assertFalse(mesma_escola("Independente", "independente"))


class TestLuta(unittest.TestCase):
    def setUp(self):
        self.t, self.rel, self.rng = novo(4, 4)
        self.t.gerar_rodada(seed=7)
        self.t.publicar_rodada(1)
        self.l = [x for x in self.t.lutas_da_rodada(1) if not x.bye][0]

    def test_nao_registra_antes_de_iniciar(self):
        with self.assertRaises(RegraErro):
            self.t.registrar_assalto(self.l.id, BRANCO, PROFUNDO)

    def test_pontos_1_3_3_e_placar(self):
        self.t.iniciar_luta(self.l.id)
        self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE)
        self.t.registrar_assalto(self.l.id, NEGRO, PROFUNDO)
        self.t.registrar_assalto(self.l.id, BRANCO, CONTROLE)
        self.assertEqual(self.t.placar(self.l), (4, 3))
        self.assertEqual(self.t.primeiro_sangue(self.l), BRANCO)

    def test_inconclusivo_nao_consome_limite(self):
        self.t.iniciar_luta(self.l.id)
        for _ in range(5):
            self.t.registrar_assalto(self.l.id, "nenhum", INCONCLUSIVO)
        self.assertEqual(self.t.assaltos_validos(self.l), 0)
        self.assertEqual(len(self.l.assaltos), 5)
        self.assertEqual(self.l.status, ST_ANDAMENTO)

    def test_sete_assaltos_encerram_e_bloqueiam_oitavo(self):
        self.t.iniciar_luta(self.l.id)
        for _ in range(7):
            self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE)
        self.assertEqual(self.l.status, ST_AGUARDANDO)
        self.assertEqual(self.l.motivo_fim, "assaltos")
        with self.assertRaises(RegraErro):
            self.t.registrar_assalto(self.l.id, NEGRO, PROFUNDO)

    def test_first_blood_apos_correcao(self):
        self.t.iniciar_luta(self.l.id)
        self.t.registrar_assalto(self.l.id, "nenhum", SEM_PONTUACAO)
        a2 = self.t.registrar_assalto(self.l.id, NEGRO, PROFUNDO)
        self.t.registrar_assalto(self.l.id, BRANCO, PROFUNDO)
        self.assertEqual(self.t.primeiro_sangue(self.l), NEGRO)
        self.t.anular_assalto(self.l.id, a2.seq, "engano")
        self.assertEqual(self.t.primeiro_sangue(self.l), BRANCO)
        self.assertEqual(self.t.placar(self.l), (3, 0))

    def test_correcao_nao_ultrapassa_limite(self):
        self.t.iniciar_luta(self.l.id)
        inc = self.t.registrar_assalto(self.l.id, "nenhum", INCONCLUSIVO)
        for _ in range(6):
            self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE)
        # 6 válidos + 1 inconclusivo: corrigir para pontuado faria 7 -> permitido e encerra
        self.t.corrigir_assalto(self.l.id, inc.seq, lado=NEGRO, tipo=PROFUNDO, motivo="revisão")
        self.assertEqual(self.l.status, ST_AGUARDANDO)

    def test_anular_setimo_devolve_luta_pausada(self):
        self.t.iniciar_luta(self.l.id)
        for _ in range(7):
            ult = self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE)
        self.t.anular_assalto(self.l.id, ult.seq, "lançamento errado")
        self.assertEqual(self.l.status, ST_PAUSADA)
        self.assertEqual(self.t.assaltos_validos(self.l), 6)

    def test_cronometro_pausa_e_fim_por_tempo(self):
        self.t.iniciar_luta(self.l.id)
        self.rel.avancar(30)
        self.t.pausar_luta(self.l.id)
        self.assertEqual(self.t.restante_ms(self.l), 90_000)
        self.rel.avancar(500)                       # pausado: o relógio não corre
        self.assertEqual(self.t.restante_ms(self.l), 90_000)
        self.t.iniciar_luta(self.l.id)
        self.rel.avancar(89.5)
        self.assertEqual(self.t.tick(), [])
        self.rel.avancar(1)
        self.assertEqual(self.t.tick(), [self.l])
        self.assertEqual(self.l.status, ST_AGUARDANDO)
        self.assertEqual(self.l.motivo_fim, "tempo")

    def test_registrar_assalto_no_apito_vira_revisao_sem_tempo_extra(self):
        self.t.iniciar_luta(self.l.id)
        self.rel.avancar(125)
        a = self.t.registrar_assalto(self.l.id, BRANCO, PROFUNDO)   # fim do tempo detectado aqui
        self.assertTrue(a.revisao)
        self.assertEqual(self.l.status, ST_AGUARDANDO)
        self.assertEqual(self.t.restante_ms(self.l), 0)

    def test_recarregar_nao_reinicia_a_luta(self):
        self.t.iniciar_luta(self.l.id)
        self.rel.avancar(40)
        self.t.pausar_luta(self.l.id)
        copia = Torneio.from_dict(json.loads(json.dumps(self.t.to_dict())), relogio=self.rel)
        l2 = copia.luta(self.l.id)
        self.assertEqual(copia.restante_ms(l2), 80_000)

    def test_queda_com_luta_rodando_volta_pausada(self):
        self.t.iniciar_luta(self.l.id)
        self.rel.avancar(10)
        copia = Torneio.from_dict(json.loads(json.dumps(self.t.to_dict())), relogio=self.rel)
        self.assertEqual(copia.luta(self.l.id).status, ST_PAUSADA)

    def test_advertencias_nao_alteram_placar(self):
        self.t.iniciar_luta(self.l.id)
        a = self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE, avisos=("ambos",))
        self.assertEqual(self.t.avisos_luta(self.l, BRANCO), 1)
        self.assertEqual(self.t.avisos_luta(self.l, NEGRO), 1)
        self.assertEqual(self.t.placar(self.l), (1, 0))
        self.t.anular_assalto(self.l.id, a.seq)           # anula também as advertências do assalto
        self.assertEqual(self.t.avisos_luta(self.l), 0)

    def test_empate_e_meio_ponto_para_cada(self):
        self.t.iniciar_luta(self.l.id)
        self.t.registrar_assalto(self.l.id, BRANCO, PROFUNDO)
        self.t.registrar_assalto(self.l.id, NEGRO, PROFUNDO)
        self.t.confirmar_resultado(self.l.id, forcar=True, motivo="teste")
        r = self.t.resumo(self.l)
        self.assertEqual(r["vencedor"], "empate")
        self.assertEqual((r["pts_b"], r["pts_n"]), (Fraction(1, 2), Fraction(1, 2)))

    def test_confirmar_sem_fim_exige_forcar(self):
        self.t.iniciar_luta(self.l.id)
        with self.assertRaises(RegraErro):
            self.t.confirmar_resultado(self.l.id)

    def test_reabrir_exige_motivo_e_recalcula(self):
        self.t.iniciar_luta(self.l.id)
        for _ in range(7):
            self.t.registrar_assalto(self.l.id, BRANCO, EXTREMIDADE)
        self.t.confirmar_resultado(self.l.id)
        with self.assertRaises(RegraErro):
            self.t.reabrir_luta(self.l.id, "")
        self.t.reabrir_luta(self.l.id, "erro de lançamento")
        self.assertEqual(self.l.revisao, 1)
        self.assertEqual(self.l.status, ST_AGUARDANDO)

    def test_wo_marca_inativo_e_credita_adversario(self):
        self.t.registrar_wo(self.l.id, NEGRO, "não compareceu")
        r = self.t.resumo(self.l)
        self.assertEqual(r["vencedor"], BRANCO)
        self.assertEqual(self.t.atleta(self.l.negro).status, INATIVO)


class TestZonasAlvo(unittest.TestCase):
    def test_zonas_pontuam_conforme_regulamento(self):
        from modules.monomachia import zonas as Z
        casos = {(0.48, 0.12): ("Cabeça", "profundo"), (0.48, 0.23): ("Pescoço", "profundo"),
                 (0.48, 0.38): ("Tronco", "profundo"), (0.05, 0.28): ("Mão esquerda", "extremidade"),
                 (0.75, 0.28): ("Braço direito", "extremidade"), (0.42, 0.65): ("Perna (coxa/joelho)", "extremidade"),
                 (0.50, 0.82): ("Canela (proibido)", "proibido"), (0.50, 0.95): ("Pé (proibido)", "proibido"),
                 (0.45, 0.55): ("Virilha (proibido)", "proibido")}
        for (x, y), (nome, tipo) in casos.items():
            z = Z.identificar(x, y)
            self.assertEqual((z.nome, z.tipo), (nome, tipo), (x, y))
        self.assertIsNone(Z.identificar(0.05, 0.6))      # fora do corpo
        self.assertIsNone(Z.identificar(1.2, 0.5))       # fora da imagem

    def test_zonas_do_boneco_espartano(self):
        from modules.monomachia import zonas as Z
        zs = Z.zonas_para_imagem("/x/MONOMACHIAtarget.png")
        self.assertIs(zs, Z.ZONAS_MONOMACHIA)
        self.assertIs(Z.zonas_para_imagem("/x/HEMAtarget.png"), Z.ZONAS_PADRAO)
        casos = {(0.50, 0.12): "profundo", (0.50, 0.40): "profundo", (0.08, 0.28): "extremidade",
                 (0.42, 0.67): "extremidade", (0.42, 0.78): "proibido", (0.42, 0.90): "proibido",
                 (0.50, 0.57): "proibido", (0.40, 0.57): "profundo"}
        for (x, y), tipo in casos.items():
            z = Z.identificar(x, y, zs)
            self.assertEqual(z.tipo if z else None, tipo, (x, y))
        self.assertIsNone(Z.identificar(0.50, 0.80, zs))     # vão entre as pernas não conta

    def test_zonas_json_invalido_cai_no_padrao(self):
        import json, os, tempfile
        from modules.monomachia import zonas as Z
        p = os.path.join(tempfile.mkdtemp(), "z.json")
        json.dump([{"nome": "X", "tipo": "invalido", "caixa": [0, 0, 1, 1]}], open(p, "w"))
        self.assertIsNone(Z.carregar_zonas(p))
        json.dump([{"nome": "X", "tipo": "profundo", "forma": "elipse", "caixa": [0, 0, 1, 1]}], open(p, "w"))
        self.assertEqual(Z.carregar_zonas(p)[0].nome, "X")

    def test_alvo_registra_assalto_com_zona_na_nota(self):
        t, rel, rng = novo(4, 4)
        t.gerar_rodada(seed=1); t.publicar_rodada(1)
        l = [x for x in t.lutas_da_rodada(1) if not x.bye][0]
        t.iniciar_luta(l.id)
        a = t.registrar_assalto(l.id, BRANCO, PROFUNDO, nota="Cabeça")
        self.assertEqual((a.nota, t.placar(l)), ("Cabeça", (3, 0)))


class TestPareamento(unittest.TestCase):
    def test_tres_sorteios_primeira_rodada_diferentes_e_validos(self):
        t, rel, rng = novo(16, 4)
        vistos = set()
        for seed in (1, 2, 3):
            t.gerar_rodada(seed=seed)
            vistos.add(tuple(sorted((l.branco, l.negro) for l in t.lutas_da_rodada(1))))
        self.assertGreater(len(vistos), 1)

    def test_torneio_60_atletas_sem_revanche_e_sem_mesma_escola(self):
        t, rel, rng = novo(60, 12, seed=5)
        self.assertEqual(t.rodadas_total(), 6)
        enfrentados = set()
        for r in range(1, 7):
            res = rodada_completa(t, rel, rng)
            lutas = t.lutas_da_rodada(r)
            self.assertEqual(len(lutas), 30)
            presentes = [x for l in lutas for x in (l.branco, l.negro)]
            self.assertEqual(len(set(presentes)), 60)           # cada atleta 1x por rodada
            for l in lutas:
                par = frozenset((l.branco, l.negro))
                self.assertNotIn(par, enfrentados, f"revanche na rodada {r}")
                enfrentados.add(par)
                self.assertFalse(mesma_escola(t.atleta(l.branco).escola, t.atleta(l.negro).escola))
        with self.assertRaises(RegraErro):
            t.gerar_rodada()                                    # já foram geradas todas as 6
        self.assertTrue(t.principal_concluida())

    def test_numero_impar_bye_uma_vez_por_atleta(self):
        t, rel, rng = novo(11, 4, seed=9)
        recebeu = []
        for r in range(1, t.rodadas_total() + 1):
            rodada_completa(t, rel, rng)
            byes = [l for l in t.lutas_da_rodada(r) if l.bye]
            self.assertEqual(len(byes), 1)
            recebeu.append(byes[0].branco)
        self.assertEqual(len(set(recebeu)), len(recebeu))       # ninguém repete bye
        linhas = {x.atleta_id: x for x in t.classificacao("principal")}
        for aid in recebeu:
            self.assertEqual(linhas[aid].byes, 1)

    def test_bye_vale_um_ponto_sem_bonus(self):
        t, rel, rng = novo(5, 2)
        t.gerar_rodada(seed=3)
        t.publicar_rodada(1)
        bye = [l for l in t.lutas_da_rodada(1) if l.bye][0]
        x = {l.atleta_id: l for l in t.classificacao("principal")}[bye.branco]
        self.assertEqual(x.pontos, Fraction(1))
        self.assertEqual(x.jogos, 0)
        self.assertEqual(x.fb, 0)

    def test_desistente_fica_fora_do_sorteio(self):
        t, rel, rng = novo(8, 4)
        rodada_completa(t, rel, rng)
        saiu = t.atletas[0]
        t.alterar_status(saiu.id, INATIVO, "lesão")
        t.gerar_rodada(seed=1)
        ids = [x for l in t.lutas_da_rodada(2) for x in (l.branco, l.negro) if x]
        self.assertNotIn(saiu.id, ids)
        self.assertEqual(len(ids), 7)                           # 7 ativos -> 3 lutas + bye
        self.assertTrue(any(l.bye for l in t.lutas_da_rodada(2)))

    def test_nao_gera_proxima_com_luta_pendente(self):
        t, rel, rng = novo(8, 4)
        t.gerar_rodada(seed=1)
        t.publicar_rodada(1)
        with self.assertRaises(RegraErro):
            t.gerar_rodada(seed=2)      # rodada 1 publicada e ainda sem resultados

    def test_validacao_aponta_revanche_e_escola_na_troca_manual(self):
        t, rel, rng = novo(8, 2, seed=2)
        rodada_completa(t, rel, rng, "sete")
        t.gerar_rodada(seed=4)
        n = t.rodada_rascunho()
        a, b = [l for l in t.lutas_da_rodada(n)][:2]
        t.trocar_posicoes(n, (a.id, BRANCO), (b.id, BRANCO))
        v = t.validar_rodada(n)
        self.assertEqual(set(v["por_luta"]), {l.id for l in t.lutas_da_rodada(n)})
        t.trocar_posicoes(n, (a.id, BRANCO), (b.id, BRANCO))    # desfaz
        self.assertEqual(sum(1 for ps in t.validar_rodada(n)["por_luta"].values()
                             if any(p.startswith("erro") for p in ps)), 0)

    def test_publicar_com_excecao_exige_aceite(self):
        t, rel, rng = novo(4, 1)                                # todos da mesma escola
        t.regras.escola_prioridade = True
        t.gerar_rodada(seed=1)
        with self.assertRaises(RegraErro):
            t.publicar_rodada(1)
        self.assertIn("escola", t.publicar_rodada(1, aceitar_excecoes=True))

    def test_revanche_impossivel_e_excecao_explicita(self):
        t, rel, rng = novo(4, 4)
        t.regras.rodadas_override = 4                           # 4 atletas só têm 3 rodadas sem revanche
        for _ in range(3):
            rodada_completa(t, rel, rng, "sete")
        with self.assertRaises(RegraErro) as cm:
            t.gerar_rodada(seed=1)
        self.assertTrue(cm.exception.diag)
        res = t.gerar_rodada(seed=1, permitir_revanche=True)    # exceção deliberada do organizador
        self.assertTrue(res.ok)
        self.assertIn("revanche", [p for ps in t.validar_rodada(4)["por_luta"].values() for p in ps])

    def test_fallback_branch_and_bound_valido(self):
        comp = []
        rng = random.Random(3)
        for i in range(20):
            comp.append(pairing.Competidor(str(i), f"E{i % 5}", Fraction(rng.randint(0, 6), 2),
                                           rng.randint(0, 3), i))
        cfg = pairing.ConfigPareamento(seed=1, usar_networkx=False, limite_bb_s=2)
        res = pairing.parear(comp, cfg)
        self.assertTrue(res.ok)
        ids = [x for p in res.pares for x in p]
        self.assertEqual(len(set(ids)), 20)


class TestFaseFinalTagsEmpates(unittest.TestCase):
    def principal_pronta(self, n=8, escolas=4, seed=3, modo="sete"):
        t, rel, rng = novo(n, escolas, seed)
        for _ in range(t.rodadas_total()):
            rodada_completa(t, rel, rng, modo)
        return t, rel, rng

    def test_final_round_robin_e_podio(self):
        t, rel, rng = self.principal_pronta(modo=None)
        q = t.qualificados()
        if not q["ok"]:                                          # empate no corte: resolve manualmente
            t.resolver_manual("principal", q["empate_ids"], "decisão da organização")
            q = t.qualificados()
        self.assertTrue(q["ok"])
        f = t.gerar_final()
        self.assertEqual(len(f.lutas), 6)
        pares = {frozenset((l.branco, l.negro)) for l in f.lutas}
        self.assertEqual(len(pares), 6)                          # 6 confrontos únicos
        A, B, C, D = q["ids"]
        r1 = {(l.branco, l.negro) for l in f.lutas if l.rodada == 1}
        self.assertEqual(r1, {(A, D), (B, C)})                   # Tabela 1 do regulamento
        for l in sorted(f.lutas, key=lambda x: x.ordem):
            jogar(t, rel, rng, l, "sete")
        self.assertTrue(t.final_concluida())
        podio = t.podio()
        self.assertEqual(len(podio), 3)
        # a final começa zerada: o ranking só considera as 6 lutas da final
        total_jogos = sum(x.jogos for x in t.classificacao("final"))
        self.assertEqual(total_jogos, 12)
        with self.assertRaises(RegraErro):
            t.gerar_final()

    def test_empate_no_corte_bloqueia_final_ate_resolver(self):
        t, rel, rng = self.principal_pronta(modo="empate")       # todas as lutas empatam
        q = t.qualificados()
        self.assertFalse(q["ok"])
        self.assertEqual(len(q["empate_ids"]), 8)
        with self.assertRaises(RegraErro):
            t.gerar_final()
        with self.assertRaises(RegraErro):
            t.resolver_manual("principal", q["empate_ids"], "")  # sem motivo, não vale
        d = t.criar_desempate(q["empate_ids"], "principal", "corte")
        self.assertEqual(len(d.lutas), 28)                       # round robin de 8
        t.resolver_manual("principal", q["empate_ids"], "sorteio presencial")
        self.assertTrue(t.qualificados()["ok"])

    def test_desempate_de_dois_e_combate_extra_empatado(self):
        t, rel, rng = self.principal_pronta(modo="empate")
        ids = [x.atleta_id for x in t.classificacao("principal")][:2]
        d = t.criar_desempate(ids, "tag:Mystai", "teste")
        self.assertEqual(len(d.lutas), 1)
        jogar(t, rel, rng, d.lutas[0], "empate")
        with self.assertRaises(RegraErro):
            t.concluir_desempate(d.id)                           # combate extra empatado persiste
        d2 = t.criar_desempate(ids, "tag:Mystai", "novo combate")
        jogar(t, rel, rng, d2.lutas[0], "sete")
        l = d2.lutas[0]
        if t.resumo(l)["vencedor"] == "empate":
            self.skipTest("sorteio gerou empate de novo")
        res = t.concluir_desempate(d2.id)
        self.assertEqual(res.contexto, "tag:Mystai")

    def test_tags_vencedor_e_empate(self):
        t, rel, rng = novo(8, 4)
        t.atualizar_atleta(t.atletas[0].id, tags=["Mystai"])
        t.atualizar_atleta(t.atletas[1].id, tags=["Mystai", "Amazones"])
        t.atualizar_atleta(t.atletas[2].id, tags=["Hoplitai"], idade35=True, filhos=False, clt=False)  # inelegível
        for _ in range(t.rodadas_total()):
            rodada_completa(t, rel, rng, "sete")
        v = t.vencedores_tags()
        self.assertEqual(v["Mystai"]["total"], 2)
        self.assertIsNone(v["Hoplitai"])                         # Hoplitai solicitada sem os critérios
        self.assertEqual(v["Amazones"]["vencedor"], t.atletas[1].id)

    def test_persistencia_ida_e_volta_preserva_classificacao(self):
        t, rel, rng = self.principal_pronta(modo=None)
        antes = [(x.atleta_id, x.pontos, x.fb) for x in t.classificacao("principal")]
        copia = Torneio.from_dict(json.loads(json.dumps(t.to_dict())))
        depois = [(x.atleta_id, x.pontos, x.fb) for x in copia.classificacao("principal")]
        self.assertEqual(antes, depois)
        self.assertEqual(len(copia.auditoria), len(t.auditoria))

    def test_importacao_idempotente(self):
        t, rel, rng = novo(0, 1)
        lote = [{"nome": "Ana", "escola": "A", "tags": "Mystai;Amazones"},
                {"nome": "Beto", "escola": "B", "tags": ""}]
        r1 = t.importar_lote(lote)
        r2 = t.importar_lote(lote)
        self.assertEqual((r1["criados"], r2["criados"], r2["inalterados"]), (2, 0, 2))
        self.assertEqual(t.atletas[0].tags, ["Mystai", "Amazones"])

    def test_atleta_com_historico_nao_pode_ser_removido(self):
        t, rel, rng = novo(4, 2)
        t.gerar_rodada(seed=1)
        t.publicar_rodada(1)
        with self.assertRaises(RegraErro):
            t.remover_atleta(t.atletas[0].id)


if __name__ == "__main__":
    unittest.main()
