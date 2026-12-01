"""
Monomachia - modo CENTRAL (PC do organizador) para duas arenas em rede local.

Princípios:
  * O Central é a autoridade: guarda o torneio, gera pareamentos, alimenta o telão.
  * Cada luta pertence à arena indicada em `luta.mesa` ("Mesa 1", "Mesa 2"). Só a arena
    dona pode enviar alterações dela.
  * Replicação POR ESTADO: a arena envia o "retrato" da luta + a versão (`rev`) em que se
    baseou. Reenviar é inofensivo (idempotente): se a rede cair, basta mandar o retrato mais novo.
  * Controle otimista: se o Central alterou a luta no meio tempo (rev diferente), a arena
    recebe 409 e adota a versão do Central (a dela é guardada em arquivo para recuperação).
  * O servidor HTTP roda em threads, mas TODA leitura/alteração do torneio passa pelo
    `executor` (na interface Qt, a thread principal) — nunca há acesso concorrente.

Só biblioteca padrão. Não é criptografado: use numa rede local do evento, com o PIN.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, quote, unquote, urlparse

from .rules import (ST_AGENDADA, ST_ANDAMENTO, ST_AGUARDANDO, ST_FINALIZADA, ST_PAUSADA, ST_RASCUNHO,
                    ROTULO_STATUS, ATIVO, INATIVO, DESQUALIFICADO, fmt_pontos)
from .torneio import Luta, Torneio

ONLINE_SEG = 8.0


def impressao(l: Luta) -> str:
    """Impressão digital do conteúdo da luta (ignora `rev`; o relógio correndo não muda nada)."""
    d = l.to_dict()
    d.pop("rev", None)
    return hashlib.sha1(json.dumps(d, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def ips_locais() -> list[str]:
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))          # não envia nada; só descobre a interface de saída
        ips.append(s.getsockname()[0])
        s.close()
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips and not ip.startswith("127."):
                ips.append(ip)
    except Exception:
        pass
    return [ip for ip in ips if not ip.startswith("127.")] or ["127.0.0.1"]


# ==========================================================================
# Núcleo (lógica pura; chamado SEMPRE na thread dona do torneio)
# ==========================================================================
class NucleoCentral:
    def __init__(self, get_t, pin: str, ao_mudar_remoto=None):
        self.get_t = get_t
        self.pin = str(pin)
        self.rev = 1
        self.ao_mudar_remoto = ao_mudar_remoto      # avisa a interface (alteração veio de uma arena)
        self._fps: dict[str, str] = {}
        self._cache: tuple[int, dict | None] = (0, None)
        self.arenas: dict[str, dict] = {}
        self._aud_chaves: set = set()
        self.mudou(inicial=True)

    # ---- segurança / presença -------------------------------------------------
    def autenticar(self, pin: str) -> bool:
        return hmac.compare_digest(str(pin or ""), self.pin)

    def visto(self, arena: str, mesa: str, ip: str = ""):
        self.arenas[arena] = {"mesa": mesa, "visto": time.time(), "ip": ip}

    def lista_arenas(self) -> list[dict]:
        agora = time.time()
        return [{"arena": a, "mesa": v["mesa"], "ip": v.get("ip", ""), "online": agora - v["visto"] < ONLINE_SEG,
                 "segundos": int(agora - v["visto"])} for a, v in sorted(self.arenas.items())]

    # ---- versões ----------------------------------------------------------------
    def _sincronizar_revs(self, inicial: bool = False):
        """Lutas alteradas no PRÓPRIO Central também ganham nova versão (a arena será avisada)."""
        t = self.get_t()
        for l in t.todas_lutas():
            fp = impressao(l)
            if self._fps.get(l.id) != fp:
                if l.id in self._fps and not inicial:
                    l.rev += 1
                self._fps[l.id] = fp

    def mudou(self, inicial: bool = False):
        """Chamar sempre que o torneio do Central mudar (a interface faz isso em notificar())."""
        self._sincronizar_revs(inicial)
        if not inicial:
            self.rev += 1
            self._cache = (0, None)

    # ---- leitura ------------------------------------------------------------------
    def estado(self, rev_cliente: int) -> dict:
        if rev_cliente == self.rev:
            return {"rev": self.rev, "mudou": False}
        if self._cache[0] != self.rev:
            self._cache = (self.rev, self.get_t().to_dict(sync=True))
        return {"rev": self.rev, "mudou": True, "estado": self._cache[1]}

    def publico(self) -> dict:
        return construir_publico(self.get_t())

    # ---- escrita (arena -> central) -----------------------------------------------
    def empurrar(self, arena: str, mesa: str, body: dict) -> tuple[int, dict]:
        t = self.get_t()
        try:
            dados = dict(body["luta"])
            base_rev = int(body["base_rev"])
        except Exception:
            return 400, {"ok": False, "motivo": "pedido_invalido"}
        atual = t.luta(dados.get("id"))
        if atual is None:
            return 404, {"ok": False, "motivo": "luta_inexistente"}
        if atual.bye or atual.status == ST_RASCUNHO:
            return 409, {"ok": False, "motivo": "luta_nao_disputavel"}
        if atual.mesa != mesa:
            return 403, {"ok": False, "motivo": "nao_dono",
                         "detalhe": f"A luta pertence a {atual.mesa}, não a {mesa}."}
        if atual.rev != base_rev:
            return 409, {"ok": False, "motivo": "conflito", "rev": atual.rev,
                         "luta": self._luta_sync(t, atual)}
        try:
            nova = Luta.from_dict(dados, vivo=True)
        except Exception:
            return 400, {"ok": False, "motivo": "luta_invalida"}
        if (nova.id, nova.fase_id, nova.rodada, nova.branco, nova.negro) != \
                (atual.id, atual.fase_id, atual.rodada, atual.branco, atual.negro):
            return 409, {"ok": False, "motivo": "integridade", "rev": atual.rev,
                         "luta": self._luta_sync(t, atual)}
        nova.restante_ms = max(0, min(int(nova.restante_ms), t.regras.duracao_ms))
        nova.mesa = atual.mesa
        nova.rev = atual.rev + 1
        if nova.status == ST_ANDAMENTO:
            nova.rodando_desde = t._relogio()       # a partir de agora o Central "vê" o relógio correndo
            nova.dono_remoto = arena
        else:
            nova.rodando_desde = None
            nova.dono_remoto = None
        for f in t.fases:
            for i, x in enumerate(f.lutas):
                if x.id == nova.id:
                    f.lutas[i] = nova
        # efeitos globais que a arena pode causar (W.O. inativa o atleta)
        for aid, st in (body.get("atletas_status") or {}).items():
            a = t.atleta(aid)
            if a and aid in (nova.branco, nova.negro) and st in (ATIVO, INATIVO, DESQUALIFICADO):
                a.status = st
        if not self._aud_chaves:
            self._aud_chaves = {self._chave_aud(e) for e in t.auditoria}
        for e in body.get("auditoria") or []:
            e = dict(e)
            e["arena"] = e.get("arena") or mesa
            k = self._chave_aud(e)
            if k not in self._aud_chaves:
                self._aud_chaves.add(k)
                t.auditoria.append(e)
        self._fps[nova.id] = impressao(nova)        # não conta como alteração local do Central
        self.mudou()
        if self.ao_mudar_remoto:
            self.ao_mudar_remoto()
        return 200, {"ok": True, "rev": nova.rev}

    @staticmethod
    def _chave_aud(e: dict):
        return (e.get("ts"), e.get("acao"), e.get("alvo"), e.get("detalhe"), e.get("arena"))

    @staticmethod
    def _luta_sync(t: Torneio, l: Luta) -> dict:
        d = l.to_dict()
        if l.status == ST_ANDAMENTO:
            d["restante_ms"] = t.restante_ms(l)
        return d


# ==========================================================================
# Dados públicos (telão) - sem PIN, somente leitura
# ==========================================================================
def _lado(t: Torneio, l: Luta, lado: str, pts: int) -> dict:
    a = t.atleta(l.atleta_do_lado(lado))
    return {"nome": a.nome if a else "—", "escola": a.escola if a else "", "pts": pts,
            "adv": t.avisos_luta(l, lado)}


def construir_publico(t: Torneio) -> dict:
    ctx = "final" if t.fase("final") else "principal"
    q = int(t.regras.qualificados)
    ranking = []
    for x in t.classificacao(ctx):
        a = t.atleta(x.atleta_id)
        ranking.append({"pos": x.pos, "nome": a.nome, "escola": a.escola, "pontos": fmt_pontos(x.pontos, 2),
                        "v": x.v, "e": x.e, "d": x.d, "fb": x.fb, "jogou": (x.jogos + x.byes) > 0,
                        "topo": (x.pos <= (3 if ctx == "final" else q)) and (x.jogos + x.byes) > 0,
                        "empate": bool(x.empate and not x.empate_resolvido and x.jogos),
                        "fora": a.status != ATIVO})
    lutas = [l for l in t.todas_lutas() if not l.bye and l.status != ST_RASCUNHO]
    mesas = sorted({l.mesa for l in lutas} | {f"Mesa {i + 1}" for i in range(max(1, int(t.regras.n_mesas)))})
    arenas = []
    prioridade = {ST_ANDAMENTO: 0, ST_PAUSADA: 1, ST_AGUARDANDO: 2}
    for m in mesas:
        da_mesa = [l for l in lutas if l.mesa == m]
        vivas = sorted((l for l in da_mesa if l.status in prioridade), key=lambda l: (prioridade[l.status], l.ordem))
        luta = None
        if vivas:
            l = vivas[0]
            r = t.resumo(l)
            luta = {"id": l.id, "rodada": l.rodada, "fase": {"principal": "Principal", "final": "Final"}.get(l.fase_id, "Desempate"),
                    "status": l.status, "status_txt": ROTULO_STATUS[l.status], "rodando": l.status == ST_ANDAMENTO,
                    "restante_ms": t.restante_ms(l), "validos": r["validos"], "max": t.regras.max_assaltos,
                    "fb": r["fb"], "motivo_fim": l.motivo_fim,
                    "branco": _lado(t, l, "branco", r["pb"]), "negro": _lado(t, l, "negro", r["pn"])}
        prox = next((l for l in sorted(da_mesa, key=lambda l: (l.rodada, l.ordem)) if l.status == ST_AGENDADA), None)
        ultimo = None
        fins = [l for l in da_mesa if l.status == ST_FINALIZADA and l.resultado]
        if fins:
            l = max(fins, key=lambda l: l.resultado.get("ts", ""))
            r = t.resumo(l)
            ultimo = {"branco": t.nome_atleta(l.branco), "negro": t.nome_atleta(l.negro), "pb": r["pb"], "pn": r["pn"]}
        arenas.append({"mesa": m, "luta": luta, "ultimo": ultimo,
                       "proxima": ({"branco": t.nome_atleta(prox.branco), "negro": t.nome_atleta(prox.negro)}
                                   if prox else None)})
    rod = t.rodada_atual()
    try:
        total = t.rodadas_total()
    except Exception:
        total = 0
    return {"nome": t.nome, "agora_ms": int(time.time() * 1000), "contexto": ctx, "rodada": rod, "total": total,
            "corte": q, "ranking": ranking, "arenas": arenas}


# ==========================================================================
# Servidor HTTP
# ==========================================================================
class ServidorCentral:
    def __init__(self, nucleo: NucleoCentral, executor, porta: int = 8765, host: str = "0.0.0.0"):
        self.nucleo, self.executor, self.porta, self.host = nucleo, executor, int(porta), host
        self._srv: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    def iniciar(self):
        nucleo, executor = self.nucleo, self.executor

        class H(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *a):
                pass

            def _enviar(self, codigo: int, corpo: bytes, tipo: str):
                self.send_response(codigo)
                self.send_header("Content-Type", tipo)
                self.send_header("Content-Length", str(len(corpo)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(corpo)

            def _json(self, codigo: int, obj):
                self._enviar(codigo, json.dumps(obj, ensure_ascii=False).encode("utf-8"),
                             "application/json; charset=utf-8")

            def _autorizado(self) -> bool:
                if nucleo.autenticar(self.headers.get("X-PIN", "")):
                    arena = unquote(self.headers.get("X-Arena", "")) or "arena"
                    mesa = unquote(self.headers.get("X-Mesa", ""))
                    nucleo.visto(arena, mesa, self.client_address[0])
                    return True
                self._json(401, {"ok": False, "motivo": "pin_invalido"})
                return False

            def _rodar(self, fn):
                try:
                    return executor(fn)
                except TimeoutError:
                    self._json(503, {"ok": False, "motivo": "central_ocupado"})
                    return None

            def do_GET(self):
                url = urlparse(self.path)
                if url.path in ("/", "/telao"):
                    self._enviar(200, TELAO_HTML.encode("utf-8"), "text/html; charset=utf-8")
                elif url.path == "/api/publico":
                    r = self._rodar(nucleo.publico)
                    if r is not None:
                        self._json(200, r)
                elif url.path == "/api/ping":
                    if self._autorizado():
                        self._json(200, {"ok": True})
                elif url.path == "/api/estado":
                    if not self._autorizado():
                        return
                    try:
                        rev = int(parse_qs(url.query).get("rev", ["0"])[0])
                    except ValueError:
                        rev = 0
                    r = self._rodar(lambda: nucleo.estado(rev))
                    if r is not None:
                        self._json(200, r)
                else:
                    self._json(404, {"ok": False})

            def do_POST(self):
                if urlparse(self.path).path != "/api/luta":
                    self._json(404, {"ok": False})
                    return
                if not self._autorizado():
                    return
                try:
                    n = int(self.headers.get("Content-Length", "0"))
                    body = json.loads(self.rfile.read(n).decode("utf-8"))
                except Exception:
                    self._json(400, {"ok": False, "motivo": "json_invalido"})
                    return
                arena = unquote(self.headers.get("X-Arena", "")) or "arena"
                mesa = unquote(self.headers.get("X-Mesa", ""))
                r = self._rodar(lambda: nucleo.empurrar(arena, mesa, body))
                if r is not None:
                    self._json(r[0], r[1])

        self._srv = ThreadingHTTPServer((self.host, self.porta), H)
        self._srv.daemon_threads = True
        self.porta = self._srv.server_address[1]      # útil quando a porta pedida foi 0
        self._thread = threading.Thread(target=self._srv.serve_forever, name="monomachia-central", daemon=True)
        self._thread.start()

    def parar(self):
        if self._srv:
            self._srv.shutdown()
            self._srv.server_close()
            self._srv = None


# ==========================================================================
# Página do telão (TV/projetor): ranking + as duas arenas, atualiza sozinha
# ==========================================================================
TELAO_HTML = r"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Monomachia · Telão</title>
<style>
:root{--fundo:#F7E6C6;--painel:#F1DBB0;--borda:#C8A36F;--vinho:#642226;--laranja:#E19861;--marinho:#022430;--mudo:#6E5C44}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--fundo);color:var(--marinho);
font-family:'Playfair Display','Libre Bodoni','Bodoni MT',Georgia,serif;overflow:hidden}
body{display:grid;grid-template-rows:auto 1fr;padding:1.6vh 1.6vw;gap:1.2vh}
header{display:flex;align-items:baseline;gap:2vw;border-bottom:.5vh solid var(--vinho);padding-bottom:.8vh}
h1{margin:0;font-size:5.4vh;letter-spacing:.05em;text-transform:uppercase}
.sub{color:var(--vinho);font-size:2.3vh;letter-spacing:.28em;font-weight:700;text-transform:uppercase}
.rel{margin-left:auto;font-family:Consolas,monospace;font-size:2vh;color:var(--mudo)}
main{display:grid;grid-template-columns:1.25fr 1fr;gap:1.6vw;min-height:0}
.col{min-height:0;display:flex;flex-direction:column;gap:1.2vh}
table{width:100%;border-collapse:collapse;font-family:'Segoe UI',Arial,sans-serif;font-size:2.5vh}
th{background:var(--marinho);color:var(--fundo);text-align:left;padding:.9vh .8vw;text-transform:uppercase;letter-spacing:.08em;font-size:2vh}
td{padding:.75vh .8vw;border-bottom:1px solid #E3CCA0}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr.top td{background:#F3CF96;font-weight:700}tr.corte td{border-bottom:.5vh solid var(--vinho)}
.pos{color:var(--vinho);font-weight:800;width:4.5vw}.mudo{color:var(--mudo)}.tie{color:#B7791F}.fora{opacity:.5}
.arena{background:var(--painel);border:.4vh solid var(--borda);border-left:1.2vh solid var(--vinho);padding:1.2vh 1.2vw;flex:1;min-height:0;display:flex;flex-direction:column}
.ah{display:flex;align-items:center;gap:1vw}.mesa{font-weight:800;font-size:3vh;color:var(--vinho);text-transform:uppercase;letter-spacing:.12em}
.badge{padding:.3vh 1vw;border-radius:2vh;font:700 1.9vh 'Segoe UI',Arial;background:var(--marinho);color:var(--fundo)}
.badge.vivo{background:#2F7A4D}.badge.pausa{background:#B7791F}.badge.fim{background:var(--vinho)}
.tempo{margin-left:auto;font:700 6.6vh Consolas,'Courier New',monospace;color:var(--vinho)}.tempo.fim{color:#C62828}
.placar{display:grid;grid-template-columns:1fr 1fr;gap:1vw;margin-top:1vh;flex:1;min-height:0}
.lado{border:.35vh solid var(--borda);padding:.8vh 1vw;display:flex;flex-direction:column;justify-content:center;text-align:center;border-radius:.6vh}
.lado.b{background:#FFFBF0}.lado.n{background:var(--marinho);color:var(--fundo);border-color:var(--laranja)}
.nome{font-weight:800;font-size:3.1vh;line-height:1.1}.escola{font-size:1.9vh;opacity:.75}
.pts{font:800 11vh 'Segoe UI',Arial;line-height:1}.fb{font:700 1.8vh 'Segoe UI';border:.25vh solid currentColor;display:inline-block;padding:.1vh .6vw;margin-top:.4vh}
.info{display:flex;justify-content:space-between;font-family:'Segoe UI',Arial;font-size:2vh;color:var(--mudo);margin-top:.6vh}
.vazio{margin:auto;text-align:center;font-size:2.6vh;color:var(--mudo)}.vazio b{display:block;color:var(--marinho);font-size:3vh}
#aviso{position:fixed;bottom:1vh;right:1vw;background:#A82B2B;color:#fff;padding:.6vh 1.2vw;font:700 2vh 'Segoe UI';display:none}
</style></head><body>
<header><h1 id="nome">Monomachia</h1><span class="sub" id="sub"></span><span class="rel" id="rel"></span></header>
<main><div class="col"><table id="rank"></table></div><div class="col" id="arenas"></div></main>
<div id="aviso">sem conexão com o Central</div>
<script>
let D=null,T0=0,pagina=0;const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function fmt(ms){ms=Math.max(0,ms);const s=Math.ceil(ms/1000);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
async function puxar(){try{const r=await fetch('/api/publico',{cache:'no-store'});D=await r.json();T0=Date.now();$('aviso').style.display='none';desenhar()}catch(e){$('aviso').style.display='block'}}
function linhas(){const h=window.innerHeight*.8;return Math.max(6,Math.floor(h/(window.innerHeight*.062)))}
function desenharRank(){if(!D)return;const n=linhas(),R=D.ranking,pags=Math.max(1,Math.ceil(R.length/n));pagina%=pags;
const ini=pagina*n;let h='<tr><th>#</th><th>Guerreiro</th><th>Pólis</th><th class="n">Pontos</th><th class="n">V-E-D</th><th class="n">FB</th></tr>';
R.slice(ini,ini+n).forEach(x=>{const c=(x.topo?'top ':'')+(x.pos===D.corte&&D.contexto==='principal'&&x.jogou?'corte':'');
h+=`<tr class="${c} ${x.fora?'fora':''}"><td class="pos">${x.pos}</td><td>${esc(x.nome)}${x.empate?' <span class="tie">＝</span>':''}</td><td class="mudo">${esc(x.escola||'—')}</td><td class="n">${x.pontos}</td><td class="n">${x.v}-${x.e}-${x.d}</td><td class="n">${x.fb}</td></tr>`});
$('rank').innerHTML=h;$('sub').textContent=(D.contexto==='final'?'Fase Final · Round Robin':'Classificação'+(D.rodada?` · Rodada ${D.rodada}/${D.total}`:''))+(pags>1?`  (${pagina+1}/${pags})`:'')}
function desenharArenas(){if(!D)return;let h='';D.arenas.forEach(a=>{const l=a.luta;
if(!l){h+=`<div class="arena"><div class="ah"><span class="mesa">${esc(a.mesa)}</span><span class="badge">livre</span></div><div class="vazio">${a.proxima?`<b>Próxima luta</b>${esc(a.proxima.branco)} × ${esc(a.proxima.negro)}`:'<b>Aguardando</b>nenhuma luta agendada'}${a.ultimo?`<div class="info"><span>Última: ${esc(a.ultimo.branco)} ${a.ultimo.pb} × ${a.ultimo.pn} ${esc(a.ultimo.negro)}</span></div>`:''}</div></div>`;return}
const cls=l.rodando?'vivo':(l.status==='aguardando_confirmacao'?'fim':'pausa');
h+=`<div class="arena"><div class="ah"><span class="mesa">${esc(a.mesa)}</span><span class="badge ${cls}">${esc(l.status_txt)}</span><span class="tempo" data-r="${l.restante_ms}" data-v="${l.rodando?1:0}">--:--</span></div>
<div class="placar"><div class="lado b"><div class="nome">${esc(l.branco.nome)}</div><div class="escola">${esc(l.branco.escola)}</div><div class="pts">${l.branco.pts}</div>${l.fb==='branco'?'<span class="fb">PRIMEIRO SANGUE</span>':''}</div>
<div class="lado n"><div class="nome">${esc(l.negro.nome)}</div><div class="escola">${esc(l.negro.escola)}</div><div class="pts">${l.negro.pts}</div>${l.fb==='negro'?'<span class="fb">PRIMEIRO SANGUE</span>':''}</div></div>
<div class="info"><span>${esc(l.fase)} · Rodada ${l.rodada}</span><span>Assaltos ${l.validos}/${l.max}</span></div></div>`});$('arenas').innerHTML=h;tempos()}
function desenhar(){$('nome').textContent=D.nome;desenharRank();desenharArenas()}
function tempos(){const d=Date.now()-T0;document.querySelectorAll('.tempo').forEach(e=>{const r=+e.dataset.r-(e.dataset.v==='1'?d:0);e.textContent=fmt(r);e.className='tempo'+(r<=10000&&e.dataset.v==='1'?' fim':'')})}
setInterval(puxar,1500);setInterval(tempos,200);setInterval(()=>{pagina++;desenharRank()},7000);
setInterval(()=>{$('rel').textContent=new Date().toLocaleTimeString('pt-BR')},1000);puxar();
</script></body></html>
"""
