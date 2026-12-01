"""
Monomachia - modo ARENA (PC de um juiz) ligado ao Central.

A arena trabalha SEMPRE sobre uma réplica local do torneio, então continua funcionando
se a rede cair. Um ciclo em segundo plano (~1 s) faz:
  1. ENVIA o retrato de cada luta da própria mesa que mudou desde o último envio
     (idempotente: reenviar o mesmo retrato não duplica nada);
  2. PUXA o estado do Central (atletas, rodadas, ranking, lutas da outra arena...),
     preservando as lutas locais ainda não enviadas ou em andamento.
Conflito (o Central mexeu na luta enquanto a arena operava): vale a versão do Central; a da
arena é salva em `conflitos/` para recuperação e o juiz é avisado.
"""
from __future__ import annotations

import json
import os
import socket
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from .rede_host import impressao
from .rules import ST_ANDAMENTO, ST_RASCUNHO
from .torneio import Luta, Torneio


class ErroRede(Exception):
    pass


class ClienteArena:
    def __init__(self, url: str, pin: str, mesa: str, executor, get_t, set_t, pasta: Path | str,
                 ao_status=None, ao_aviso=None, intervalo: float = 1.0):
        url = url.strip().rstrip("/")
        if not url.startswith("http"):
            url = "http://" + url
        self.base = url
        self.pin, self.mesa = str(pin), mesa
        self.nome = f"Arena {mesa} @ {socket.gethostname()}"
        self.executor, self.get_t, self.set_t = executor, get_t, set_t
        self.pasta = Path(pasta)
        self.ao_status, self.ao_aviso = ao_status, ao_aviso
        self.intervalo = intervalo
        self.rev_visto = 0
        self.synced_fp: dict[str, str] = {}
        self.fila_aud: list[dict] = []
        self.pendentes = 0
        self.online = False
        self._parar = threading.Event()
        self._acordar = threading.Event()
        self._thread: threading.Thread | None = None
        self._sidecar = self.pasta / f"arena_sync_{''.join(c for c in mesa if c.isalnum())}.json"
        self._carregar_sidecar()

    # ---- persistência do estado de sincronização --------------------------------
    def _carregar_sidecar(self):
        try:
            d = json.loads(self._sidecar.read_text(encoding="utf-8"))
            self.synced_fp = dict(d.get("synced_fp", {}))
            self.fila_aud = list(d.get("fila_aud", []))
        except Exception:
            pass

    def _salvar_sidecar(self):
        try:
            self.pasta.mkdir(parents=True, exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=self.pasta, suffix=".tmp")
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump({"synced_fp": self.synced_fp, "fila_aud": self.fila_aud[-500:]}, f)
            os.replace(tmp, self._sidecar)
        except Exception:
            pass

    # ---- ligação com o torneio local ------------------------------------------------
    def preparar(self, t: Torneio):
        """Marca o torneio local como réplica desta arena (GUI thread)."""
        t.mesa_propria = self.mesa
        t.on_audit = self._on_audit

    def _on_audit(self, entrada: dict):
        self.fila_aud.append(dict(entrada))

    # ---- ciclo em segundo plano --------------------------------------------------------
    def iniciar(self):
        self._thread = threading.Thread(target=self._loop, name="monomachia-arena", daemon=True)
        self._thread.start()

    def parar(self):
        self._parar.set()
        self._acordar.set()

    def acordar(self):
        self._acordar.set()

    def _loop(self):
        while not self._parar.is_set():
            try:
                self.ciclo()
                self._status(True, "conectado")
            except (ErroRede, TimeoutError) as e:
                self._status(False, f"sem conexão: {e}")
            except Exception as e:                       # nunca derrubar a thread
                self._status(False, f"erro: {e}")
            self._acordar.wait(self.intervalo)
            self._acordar.clear()

    def _status(self, online: bool, texto: str):
        self.online = online
        if self.ao_status:
            self.ao_status(online, texto, self.pendentes)

    def ciclo(self):
        for p in self.executor(self._coletar_dirty):
            codigo, resp = self._http("POST", "/api/luta", p["corpo"])
            self.executor(lambda p=p, c=codigo, r=resp: self._tratar_resposta(p, c, r))
        codigo, resp = self._http("GET", f"/api/estado?rev={self.rev_visto}")
        if codigo == 401:
            raise ErroRede("PIN inválido")
        if codigo != 200:
            raise ErroRede(f"Central respondeu {codigo}")
        if resp.get("mudou"):
            self.executor(lambda: self._aplicar_estado(resp))
        else:
            self.rev_visto = resp.get("rev", self.rev_visto)

    # ---- HTTP -------------------------------------------------------------------------------
    def _http(self, metodo: str, caminho: str, corpo: dict | None = None):
        dados = json.dumps(corpo, ensure_ascii=False).encode("utf-8") if corpo is not None else None
        req = urllib.request.Request(self.base + caminho, data=dados, method=metodo, headers={
            "X-PIN": self.pin, "X-Arena": quote(self.nome), "X-Mesa": quote(self.mesa),
            "Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=4) as r:
                return r.status, json.loads(r.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            try:
                return e.code, json.loads(e.read().decode("utf-8") or "{}")
            except Exception:
                return e.code, {}
        except (urllib.error.URLError, socket.timeout, ConnectionError, OSError) as e:
            raise ErroRede(getattr(e, "reason", e)) from None

    # ---- GUI thread: o que enviar -------------------------------------------------------------
    def _coletar_dirty(self) -> list[dict]:
        t = self.get_t()
        out = []
        for l in t.todas_lutas():
            if l.mesa != self.mesa or l.bye or l.status == ST_RASCUNHO:
                continue
            fp = impressao(l)
            if fp == self.synced_fp.get(l.id):
                continue
            d = l.to_dict()
            if l.status == ST_ANDAMENTO:
                d["restante_ms"] = t.restante_ms(l)       # tempo ATUAL, não a âncora
            n_aud = len(self.fila_aud) if not out else 0  # a auditoria vai no 1º envio do ciclo
            out.append({"id": l.id, "fp": fp, "n_aud": n_aud, "corpo": {
                "luta": d, "base_rev": l.rev,
                "atletas_status": {a: t.atleta(a).status for a in (l.branco, l.negro) if t.atleta(a)},
                "auditoria": list(self.fila_aud) if n_aud else []}})
        self.pendentes = len(out)
        return out

    def _tratar_resposta(self, p: dict, codigo: int, resp: dict):
        t = self.get_t()
        if codigo == 200 and resp.get("ok"):
            l = t.luta(p["id"])
            if l:
                l.rev = resp["rev"]
            self.synced_fp[p["id"]] = p["fp"]
            self.pendentes = max(0, self.pendentes - 1)
            if p["n_aud"]:
                del self.fila_aud[:p["n_aud"]]
            self._salvar_sidecar()
            return
        if codigo == 401:
            raise ErroRede("PIN inválido")
        if codigo in (409, 400) and resp.get("luta"):
            self._adotar_central(p["id"], resp, resp.get("motivo", "conflito"))
            return
        if codigo == 403:                                    # a luta mudou de arena
            self._guardar_conflito(p["id"])
            self.synced_fp[p["id"]] = p["fp"]
            self.rev_visto = -1                              # força puxar o estado já
            self._avisar(f"A luta {p['id']} não pertence mais a {self.mesa}; a sua versão foi guardada.")
            self._salvar_sidecar()
            return
        if codigo == 404:
            self.synced_fp[p["id"]] = p["fp"]
            return
        raise ErroRede(f"Central respondeu {codigo}")

    def _guardar_conflito(self, luta_id: str):
        t = self.get_t()
        l = t.luta(luta_id)
        if not l:
            return
        pasta = self.pasta / "conflitos"
        try:
            pasta.mkdir(parents=True, exist_ok=True)
            nome = f"{luta_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
            (pasta / nome).write_text(json.dumps(l.to_dict(), ensure_ascii=False, indent=1), encoding="utf-8")
        except OSError:
            pass

    def _adotar_central(self, luta_id: str, resp: dict, motivo: str):
        t = self.get_t()
        self._guardar_conflito(luta_id)
        self.pendentes = max(0, self.pendentes - 1)
        nova = Luta.from_dict(resp["luta"], vivo=True)
        nova.rev = resp.get("rev", nova.rev)
        if nova.status == ST_ANDAMENTO:
            nova.rodando_desde = t._relogio()
        for f in t.fases:
            for i, x in enumerate(f.lutas):
                if x.id == luta_id:
                    f.lutas[i] = nova
        self.synced_fp[luta_id] = impressao(nova)
        self._avisar(f"O Central alterou a luta {luta_id} enquanto você a operava ({motivo}). "
                     "Vale a versão do Central; a sua foi guardada na pasta 'conflitos'.")
        self._salvar_sidecar()

    def _avisar(self, texto: str):
        if self.ao_aviso:
            self.ao_aviso(texto)

    # ---- GUI thread: receber o estado do Central ---------------------------------------------
    def _aplicar_estado(self, resp: dict):
        antigo = self.get_t()
        novo = Torneio.from_dict(resp["estado"], relogio=antigo._relogio, vivo=True)
        manter: dict[str, Luta] = {}
        for l in antigo.todas_lutas():
            if l.mesa != self.mesa or l.bye or l.status == ST_RASCUNHO:
                continue
            h = novo.luta(l.id)
            if h is None or h.mesa != self.mesa:
                continue                                    # luta sumiu/trocou de arena no Central
            sujo = impressao(l) != self.synced_fp.get(l.id)
            if sujo or l.status == ST_ANDAMENTO:
                manter[l.id] = l
        for f in novo.fases:
            f.lutas = [manter.get(x.id, x) for x in f.lutas]
        for x in novo.todas_lutas():
            if x.id not in manter:
                self.synced_fp[x.id] = impressao(x)         # versão do Central = já sincronizada
        # atletas alterados localmente (ex.: W.O.) e ainda não enviados valem até o envio
        for l in manter.values():
            for aid in (l.branco, l.negro):
                a_old, a_new = antigo.atleta(aid), novo.atleta(aid)
                if a_old and a_new and impressao(l) != self.synced_fp.get(l.id):
                    a_new.status = a_old.status
        self.preparar(novo)
        self.rev_visto = resp["rev"]
        self.set_t(novo)
        self._salvar_sidecar()
