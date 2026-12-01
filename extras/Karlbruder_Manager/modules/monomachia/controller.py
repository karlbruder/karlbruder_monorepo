"""Controlador Qt: guarda o Torneio, relógio de 100 ms, autosave e sinais de atualização."""
from __future__ import annotations

import threading

from PySide6.QtCore import QObject, QTimer, Signal
from PySide6.QtWidgets import QApplication

from . import storage, broadcast_html
from .rede_arena import ClienteArena
from .rede_host import NucleoCentral, ServidorCentral
from .rules import ST_ANDAMENTO
from .torneio import Torneio


class _Tarefa:
    """Trabalho enviado por outra thread para rodar na thread da interface (dona do torneio)."""

    def __init__(self, fn):
        self.fn = fn
        self.evento = threading.Event()
        self.resultado = None
        self.erro: BaseException | None = None
        self.cancelada = False


class Controlador(QObject):
    mudou = Signal()               # qualquer alteração de dados
    tick = Signal()                # a cada 100 ms (só para relógios/placar)
    luta_fim = Signal(str)         # tempo esgotado (id da luta)
    luta_ativa_mudou = Signal(str)
    status_msg = Signal(str)
    rede_status = Signal(str)      # texto do estado da conexão (modo Arena)
    rede_aviso = Signal(str)       # avisos importantes (ex.: conflito com o Central)
    modo_mudou = Signal(str)       # independente | central | arena
    _chamada = Signal(object)

    def __init__(self, torneio: Torneio | None = None, parent=None):
        super().__init__(parent)
        self.t = torneio or Torneio("Monomachia")
        self.luta_ativa_id: str | None = None
        self.arquivo = storage.caminho_padrao()
        self._ticks = 0
        self.modo = "independente"
        self.mesa_arena: str | None = None
        self.nucleo: NucleoCentral | None = None
        self.servidor: ServidorCentral | None = None
        self.cliente: ClienteArena | None = None
        self._chamada.connect(self._rodar_tarefa)
        self._ultimo_erro = ("", 0.0)
        self._salvar_timer = QTimer(self)
        self._salvar_timer.setSingleShot(True)
        self._salvar_timer.setInterval(400)
        self._salvar_timer.timeout.connect(self.salvar)
        self._relogio = QTimer(self)
        self._relogio.setInterval(100)
        self._relogio.timeout.connect(self._ao_tick)
        self._relogio.start()

    # ---- ciclo -----------------------------------------------------------
    def notificar(self):
        if self.nucleo:
            self.nucleo.mudou()          # Central: dá nova versão às lutas alteradas aqui
        self.mudou.emit()
        self._salvar_timer.start()
        if self.cliente:
            self.cliente.acordar()       # Arena: envia já, sem esperar o próximo ciclo

    def _ao_tick(self):
        acabaram = self.t.tick()
        for l in acabaram:
            QApplication.beep()
            self.luta_fim.emit(l.id)
        if acabaram:
            self.notificar()
        self._ticks += 1
        self.tick.emit()
        if self._ticks % 20 == 0 and any(l.status == ST_ANDAMENTO for l in self.t.todas_lutas()):
            self.salvar()                       # a cada 2 s com luta correndo

    # ---- persistência -------------------------------------------------------
    def salvar(self):
        try:
            storage.salvar(self.t, self.arquivo)
            if self.modo != "arena":
                broadcast_html.gravar(self.t, self.luta_ativa_id)
        except Exception as e:                  # disco cheio, permissão etc.
            self._avisar(f"ERRO ao salvar: {e}")

    def checkpoint(self, rotulo: str):
        try:
            storage.backup(self.t, rotulo)
        except Exception as e:
            self._avisar(f"ERRO no backup: {e}")

    def _avisar(self, msg: str):
        """Mostra o erro uma vez (e de novo só após 60 s) para não travar a mesa com diálogos repetidos."""
        import time
        ultimo, quando = self._ultimo_erro
        agora = time.monotonic()
        if msg != ultimo or agora - quando > 60:
            self._ultimo_erro = (msg, agora)
            self.status_msg.emit(msg)

    def trocar_torneio(self, t: Torneio, arquivo=None):
        self.t = t
        if arquivo:
            self.arquivo = arquivo
        self.luta_ativa_id = None
        self.notificar()

    def definir_luta_ativa(self, lid: str | None):
        self.luta_ativa_id = lid
        self.luta_ativa_mudou.emit(lid or "")
        self._salvar_timer.start()

    # ---- execução na thread da interface (usada pelo servidor/cliente de rede) ---------
    def executar_na_gui(self, fn, timeout: float = 6.0):
        if threading.current_thread() is threading.main_thread():
            return fn()
        tarefa = _Tarefa(fn)
        self._chamada.emit(tarefa)
        if not tarefa.evento.wait(timeout):
            tarefa.cancelada = True      # se a interface estava ocupada, não executa depois do prazo
            raise TimeoutError("interface ocupada")
        if tarefa.erro:
            raise tarefa.erro
        return tarefa.resultado

    def _rodar_tarefa(self, tarefa: _Tarefa):
        try:
            if not tarefa.cancelada:
                tarefa.resultado = tarefa.fn()
        except BaseException as e:       # devolve o erro à thread que pediu
            tarefa.erro = e
        finally:
            tarefa.evento.set()

    # ---- modos de rede ---------------------------------------------------------------------
    def iniciar_central(self, porta: int, pin: str):
        """PC do organizador: passa a aceitar as arenas e a servir o telão."""
        self.parar_rede()
        nucleo = NucleoCentral(lambda: self.t, pin, ao_mudar_remoto=self._ao_mudar_remoto)
        servidor = ServidorCentral(nucleo, self.executar_na_gui, porta)
        servidor.iniciar()               # pode levantar OSError (porta em uso)
        self.nucleo, self.servidor, self.modo = nucleo, servidor, "central"
        self.modo_mudou.emit("central")

    def _ao_mudar_remoto(self):
        self.mudou.emit()
        self._salvar_timer.start()

    def iniciar_arena(self, url: str, pin: str, mesa: str):
        """PC do juiz: opera só as lutas da sua mesa e sincroniza com o Central."""
        self.parar_rede()
        slug = "".join(ch for ch in mesa if ch.isalnum())
        self.arquivo = storage.pasta_dados() / f"torneio_arena_{slug}.json"   # um arquivo por mesa: dá para testar várias arenas num só PC
        t = None
        if self.arquivo.exists():
            try:
                t = storage.carregar(self.arquivo)      # retoma réplica anterior (pendências incluídas)
            except Exception:
                t = None
        self.t = t or Torneio("Monomachia")
        self.luta_ativa_id = None
        self.cliente = ClienteArena(url, pin, mesa, self.executar_na_gui, lambda: self.t, self._set_t_remoto,
                                    storage.pasta_dados(), ao_status=self._status_cliente,
                                    ao_aviso=self.rede_aviso.emit)
        self.cliente.preparar(self.t)
        self.mesa_arena, self.modo = mesa, "arena"
        self.cliente.iniciar()
        self.modo_mudou.emit("arena")
        self.mudou.emit()

    def _set_t_remoto(self, novo: Torneio):
        self.t = novo
        self.mudou.emit()
        self._salvar_timer.start()

    def _status_cliente(self, online: bool, texto: str, pendentes: int):
        self.rede_status.emit(("● conectado" if online else "○ offline") + f" · {texto} · pendentes: {pendentes}")

    def parar_rede(self):
        era_arena = self.modo == "arena"
        if self.servidor:
            try:
                self.servidor.parar()
            except Exception:
                pass
        if self.cliente:
            self.cliente.parar()
        self.nucleo = self.servidor = self.cliente = None
        self.mesa_arena = None
        self.modo = "independente"
        if era_arena:                    # volta ao torneio próprio deste PC
            self.arquivo = storage.caminho_padrao()
            try:
                self.t = storage.carregar(self.arquivo) if self.arquivo.exists() else Torneio("Monomachia")
            except Exception:
                self.t = Torneio("Monomachia")
            self.luta_ativa_id = None
        self.modo_mudou.emit("independente")
        self.mudou.emit()
