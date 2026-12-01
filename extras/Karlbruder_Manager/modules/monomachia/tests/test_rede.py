"""
Testes da sincronização Central x Arenas, com servidor HTTP REAL em localhost.

    python -m unittest modules.monomachia.tests.test_rede -v
"""
import json
import os
import random
import tempfile
import threading
import unittest
import urllib.request

from modules.monomachia import rede_host as RH
from modules.monomachia.rede_arena import ClienteArena, ErroRede
from modules.monomachia.rules import (BRANCO, NEGRO, PROFUNDO, EXTREMIDADE, ST_AGENDADA, ST_ANDAMENTO,
                                      ST_AGUARDANDO, ST_FINALIZADA, ST_CANCELADA)
from modules.monomachia.torneio import Torneio
from modules.monomachia.tests.test_monomachia import Relogio

PIN = "4242"
LOCK = threading.RLock()


def executor(fn):
    with LOCK:                      # equivale à "thread principal" da interface
        return fn()


class Cenario:
    def __init__(self, n=8, porta=0, mesas=("Mesa 1", "Mesa 2")):
        self.rel_central = Relogio()
        self.t = Torneio("Teste Rede", relogio=self.rel_central)
        self.t.regras.n_mesas = 2
        for i in range(n):
            self.t.adicionar_atleta(f"Atleta {i + 1:02d}", f"Escola {i % 4}")
        self.t.gerar_rodada(seed=5)
        self.t.publicar_rodada(1)
        self.holder = {"t": self.t}
        self.nucleo = RH.NucleoCentral(lambda: self.holder["t"], PIN)
        self.srv = RH.ServidorCentral(self.nucleo, executor, porta=porta, host="127.0.0.1")
        self.srv.iniciar()
        self.porta = self.srv.porta
        self.pasta = tempfile.mkdtemp()
        self.arenas = {m: self.nova_arena(m) for m in mesas}

    def nova_arena(self, mesa, pin=PIN, pasta=None, torneio=None):
        rel = Relogio()
        h = {"t": torneio or Torneio("vazio", relogio=rel)}
        avisos = []
        c = ClienteArena(f"127.0.0.1:{self.porta}", pin, mesa, executor, lambda: h["t"],
                         lambda novo: h.__setitem__("t", novo), pasta or os.path.join(self.pasta, mesa.replace(" ", "")),
                         ao_aviso=avisos.append)
        c.preparar(h["t"])
        c.h, c.rel, c.avisos = h, rel, avisos
        return c

    def central_mudou(self):
        with LOCK:
            self.nucleo.mudou()

    def parar(self):
        self.srv.parar()


def ciclo(*cs):
    for c in cs:
        c.ciclo()


def jogar_na_arena(c, luta_id, assaltos=7, quem=BRANCO):
    t = c.h["t"]
    with LOCK:
        t.iniciar_luta(luta_id)
        for _ in range(assaltos):
            t.registrar_assalto(luta_id, quem, PROFUNDO)
        t.confirmar_resultado(luta_id)


class TestRede(unittest.TestCase):
    def setUp(self):
        self.c = Cenario()
        self.a1, self.a2 = self.c.arenas["Mesa 1"], self.c.arenas["Mesa 2"]

    def tearDown(self):
        self.c.parar()

    def lutas_mesa(self, torneio, mesa):
        return [l for l in torneio.todas_lutas() if l.mesa == mesa and not l.bye]

    def test_arenas_recebem_o_estado_do_central(self):
        ciclo(self.a1, self.a2)
        for a in (self.a1, self.a2):
            t = a.h["t"]
            self.assertEqual(len(t.atletas), 8)
            self.assertEqual(len(t.todas_lutas()), len(self.c.t.todas_lutas()))
            self.assertEqual(t.mesa_propria, a.mesa)

    def test_resultados_da_arena_chegam_ao_central_e_a_outra_arena(self):
        ciclo(self.a1, self.a2)
        for l in self.lutas_mesa(self.a1.h["t"], "Mesa 1"):
            jogar_na_arena(self.a1, l.id)
        ciclo(self.a1, self.a2)
        ciclo(self.a2)
        for l in self.lutas_mesa(self.c.t, "Mesa 1"):
            self.assertEqual(l.status, ST_FINALIZADA)
        rank = lambda t: [(x.atleta_id, x.pontos, x.fb) for x in t.classificacao("principal")]
        self.assertEqual(rank(self.a2.h["t"]), rank(self.c.t))       # a outra arena vê o mesmo ranking
        self.assertEqual(rank(self.a1.h["t"]), rank(self.c.t))

    def test_as_duas_arenas_juntas_fecham_a_rodada_no_central(self):
        ciclo(self.a1, self.a2)
        for a in (self.a1, self.a2):
            for l in self.lutas_mesa(a.h["t"], a.mesa):
                jogar_na_arena(a, l.id, quem=NEGRO)
        ciclo(self.a1, self.a2)
        ciclo(self.a1, self.a2)
        self.assertTrue(self.c.t.rodada_concluida(1))
        with LOCK:
            self.c.t.gerar_rodada(seed=1)                          # o organizador já pode gerar a rodada 2
        self.c.central_mudou()
        ciclo(self.a1, self.a2)
        self.assertEqual(self.a1.h["t"].rodada_atual(), 2)

    def test_reenvio_e_idempotente(self):
        ciclo(self.a1, self.a2)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        jogar_na_arena(self.a1, l.id)
        ciclo(self.a1)
        n_aud, rev = len(self.c.t.auditoria), self.c.t.luta(l.id).rev
        ciclo(self.a1)
        ciclo(self.a1)
        self.assertEqual((len(self.c.t.auditoria), self.c.t.luta(l.id).rev), (n_aud, rev))
        assert sum(1 for e in self.c.t.auditoria if e["acao"] == "resultado_confirmado" and e["alvo"] == l.id) == 1

    def test_queda_de_rede_nao_perde_nada(self):
        ciclo(self.a1, self.a2)
        self.c.parar()
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        jogar_na_arena(self.a1, l.id)                              # juiz segue trabalhando offline
        with self.assertRaises(ErroRede):
            self.a1.ciclo()
        self.assertEqual(self.a1.pendentes, 1)
        # volta a rede (mesma porta) e o retrato mais novo é enviado
        self.c.srv = RH.ServidorCentral(self.c.nucleo, executor, porta=self.c.porta, host="127.0.0.1")
        self.c.srv.iniciar()
        ciclo(self.a1)
        self.assertEqual(self.c.t.luta(l.id).status, ST_FINALIZADA)
        self.assertEqual(self.a1.pendentes, 0)

    def test_reinicio_do_app_da_arena_reenvia_pendencias(self):
        ciclo(self.a1)
        self.c.parar()
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        jogar_na_arena(self.a1, l.id)
        self.a1._salvar_sidecar()
        copia = Torneio.from_dict(json.loads(json.dumps(self.a1.h["t"].to_dict())), relogio=Relogio())
        self.c.srv = RH.ServidorCentral(self.c.nucleo, executor, porta=self.c.porta, host="127.0.0.1")
        self.c.srv.iniciar()
        novo = self.c.nova_arena("Mesa 1", pasta=self.a1.pasta, torneio=copia)    # "reabriu o programa"
        ciclo(novo)
        self.assertEqual(self.c.t.luta(l.id).status, ST_FINALIZADA)

    def test_pin_errado(self):
        ruim = self.c.nova_arena("Mesa 1", pin="0000")
        with self.assertRaises(ErroRede) as cm:
            ruim.ciclo()
        self.assertIn("PIN", str(cm.exception))

    def test_arena_nao_pode_enviar_luta_da_outra(self):
        ciclo(self.a1, self.a2)
        l2 = self.lutas_mesa(self.a2.h["t"], "Mesa 2")[0]
        with LOCK:
            corpo = {"luta": self.c.t.luta(l2.id).to_dict(), "base_rev": 0}
            codigo, resp = self.c.nucleo.empurrar("x", "Mesa 1", corpo)
        self.assertEqual((codigo, resp["motivo"]), (403, "nao_dono"))

    def test_conflito_o_central_vence_e_a_versao_da_arena_e_guardada(self):
        ciclo(self.a1)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        with LOCK:
            self.a1.h["t"].iniciar_luta(l.id)
            self.a1.h["t"].registrar_assalto(l.id, BRANCO, PROFUNDO)   # alteração local ainda não enviada
        with LOCK:
            self.c.t.cancelar_luta(l.id, "decisão da organização")      # o Central mexe na mesma luta
        self.c.central_mudou()
        ciclo(self.a1)
        self.assertEqual(self.a1.h["t"].luta(l.id).status, ST_CANCELADA)
        self.assertTrue(self.a1.avisos)
        self.assertTrue(os.listdir(os.path.join(self.a1.pasta, "conflitos")))

    def test_central_reabre_resultado_e_a_arena_acompanha(self):
        ciclo(self.a1)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        jogar_na_arena(self.a1, l.id)
        ciclo(self.a1)
        with LOCK:
            self.c.t.reabrir_luta(l.id, "erro de lançamento")
        self.c.central_mudou()
        ciclo(self.a1)
        self.assertEqual(self.a1.h["t"].luta(l.id).status, ST_AGUARDANDO)

    def test_cada_relogio_manda_na_sua_arena(self):
        ciclo(self.a1, self.a2)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        with LOCK:
            self.a1.h["t"].iniciar_luta(l.id)
        self.a1.rel.avancar(30)
        ciclo(self.a1)
        self.assertEqual(self.c.t.luta(l.id).status, ST_ANDAMENTO)
        self.assertAlmostEqual(self.c.t.restante_ms(self.c.t.luta(l.id)), 90_000, delta=500)
        # o relógio do Central passa de 2 min, mas quem encerra é a arena dona
        self.c.rel_central.avancar(300)
        with LOCK:
            self.assertEqual(self.c.t.tick(), [])
        self.assertEqual(self.c.t.luta(l.id).status, ST_ANDAMENTO)
        # a arena (relógio dela) esgota o tempo e avisa o Central
        self.a1.rel.avancar(100)
        with LOCK:
            self.assertEqual(len(self.a1.h["t"].tick()), 1)
        ciclo(self.a1)
        self.assertEqual(self.c.t.luta(l.id).status, ST_AGUARDANDO)
        # a outra arena não encerra lutas que não são dela
        self.a2.rel.avancar(500)
        with LOCK:
            self.assertEqual([x for x in self.a2.h["t"].tick() if x.mesa != "Mesa 2"], [])

    def test_w_o_na_arena_inativa_o_atleta_no_central(self):
        ciclo(self.a1)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        with LOCK:
            self.a1.h["t"].registrar_wo(l.id, NEGRO, "não compareceu")
        ciclo(self.a1)
        self.assertEqual(self.c.t.atleta(l.negro).status, "inativo")

    def test_telao_publico_sem_pin(self):
        ciclo(self.a1, self.a2)
        l = self.lutas_mesa(self.a1.h["t"], "Mesa 1")[0]
        with LOCK:
            self.a1.h["t"].iniciar_luta(l.id)
            self.a1.h["t"].registrar_assalto(l.id, BRANCO, PROFUNDO)
        ciclo(self.a1)
        base = f"http://127.0.0.1:{self.c.porta}"
        pub = json.loads(urllib.request.urlopen(base + "/api/publico", timeout=4).read())
        self.assertEqual(len(pub["ranking"]), 8)
        viva = next(a for a in pub["arenas"] if a["mesa"] == "Mesa 1")["luta"]
        self.assertEqual((viva["status"], viva["branco"]["pts"]), (ST_ANDAMENTO, 3))
        self.assertTrue(viva["rodando"])
        outra = next(a for a in pub["arenas"] if a["mesa"] == "Mesa 2")
        self.assertIsNone(outra["luta"])
        self.assertIsNotNone(outra["proxima"])
        html = urllib.request.urlopen(base + "/telao", timeout=4).read().decode()
        self.assertIn("Monomachia", html)
        with self.assertRaises(urllib.error.HTTPError) as cm:           # estado completo exige PIN
            urllib.request.urlopen(base + "/api/estado?rev=0", timeout=4)
        self.assertEqual(cm.exception.code, 401)

    def test_presenca_das_arenas(self):
        ciclo(self.a1, self.a2)
        with LOCK:
            estado = {a["mesa"]: a["online"] for a in self.c.nucleo.lista_arenas()}
        self.assertEqual(estado, {"Mesa 1": True, "Mesa 2": True})



class TestEventoCompleto(unittest.TestCase):
    def test_60_atletas_duas_arenas_simultaneas_com_ciclos_em_segundo_plano(self):
        import time
        c = Cenario(n=60)
        try:
            arenas = list(c.arenas.values())
            for a in arenas:
                a.intervalo = 0.15
                a.iniciar()
            deadline = time.time() + 20
            while time.time() < deadline and not all(len(a.h["t"].todas_lutas()) == 30 for a in arenas):
                time.sleep(0.1)
            self.assertTrue(all(len(a.h["t"].todas_lutas()) == 30 for a in arenas), "arenas não receberam a rodada")

            def juiz(a):
                for l in [x for x in a.h["t"].todas_lutas() if x.mesa == a.mesa]:
                    with LOCK:
                        t = a.h["t"]
                        t.iniciar_luta(l.id)
                        for k in range(7):
                            t.registrar_assalto(l.id, BRANCO if k % 3 else NEGRO, PROFUNDO if k % 2 else EXTREMIDADE)
                        t.confirmar_resultado(l.id)
                    time.sleep(0.01)

            ths = [threading.Thread(target=juiz, args=(a,)) for a in arenas]
            for th in ths:
                th.start()
            # enquanto isso o organizador mexe no Central (ex.: ajusta o nome do torneio e consulta o ranking)
            for _ in range(20):
                with LOCK:
                    c.t.nome = "Monomachia 2027"
                    c.t.classificacao("principal")
                c.central_mudou()
                time.sleep(0.02)
            for th in ths:
                th.join()
            deadline = time.time() + 20
            while time.time() < deadline and not c.t.rodada_concluida(1):
                time.sleep(0.1)
            self.assertTrue(c.t.rodada_concluida(1), "o Central não recebeu todos os resultados")
            time.sleep(1.0)                                  # deixa as arenas puxarem o estado final
            rank = lambda t: [(x.atleta_id, x.pontos, x.fb) for x in t.classificacao("principal")]
            with LOCK:
                alvo = rank(c.t)
                self.assertEqual([rank(a.h["t"]) for a in arenas], [alvo, alvo])
            self.assertEqual(sum(1 for l in c.t.todas_lutas() if l.status == ST_FINALIZADA), 30)
            self.assertEqual([a.pendentes for a in arenas], [0, 0])
        finally:
            for a in c.arenas.values():
                a.parar()
            c.parar()


if __name__ == "__main__":
    unittest.main()
