"""
Páginas HTML para transmissão (OBS > Fonte > Navegador > Arquivo local).
O app regrava os arquivos a cada mudança; a página recarrega sozinha e o
cronômetro corre no próprio navegador entre uma atualização e outra.
"""
from __future__ import annotations

import html
import json
import time
from pathlib import Path

from .rules import ST_ANDAMENTO, ST_AGUARDANDO, ST_FINALIZADA, ROTULO_STATUS, fmt_pontos
from .storage import pasta_dados
from .torneio import Torneio

CSS = """
:root{--fundo:#F7E6C6;--painel:#F1DBB0;--borda:#C8A36F;--vinho:#642226;--laranja:#E19861;
--marinho:#022430;--texto:#022430;--mudo:#6E5C44}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--fundo);color:var(--texto);
font-family:'Playfair Display','Libre Bodoni','Bodoni MT',Georgia,serif}
body{padding:2vh 3vw}
h1{margin:0 0 .6vh;font-size:6vh;letter-spacing:.04em;color:var(--marinho);text-transform:uppercase}
.sub{color:var(--vinho);font-size:2.2vh;letter-spacing:.3em;font-weight:700;margin-bottom:1vh;text-transform:uppercase}
.meandro{height:1.2vh;margin:1vh 0 2vh;background:repeating-linear-gradient(90deg,var(--vinho) 0 .5vh,transparent .5vh 1vh);opacity:.55}
table{width:100%;border-collapse:collapse;font-family:'Segoe UI',Arial,sans-serif;font-size:2.3vh}
th{background:var(--marinho);color:var(--fundo);text-align:left;font-weight:700;padding:1vh 1vw;letter-spacing:.1em;text-transform:uppercase}
td{padding:.8vh 1vw;border-bottom:1px solid #E3CCA0}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
tr.top td{background:#F3CF96;font-weight:700}
tr.corte td{border-bottom:4px solid var(--vinho)}
.pos{color:var(--vinho);font-weight:800;width:5vw}.mudo{color:var(--mudo)}.tie{color:#B7791F}
.placar{display:grid;grid-template-columns:1fr auto 1fr;gap:3vw;align-items:center;margin-top:4vh}
.lado{padding:4vh 2vw;border:4px solid var(--borda);text-align:center;border-radius:.6vh}
.lado.b{background:#FFFBF0;color:var(--marinho)}.lado.n{background:var(--marinho);color:var(--fundo);border-color:var(--laranja)}
.nome{font-size:5vh;font-weight:800}.escola{font-size:2.4vh;opacity:.75;margin-top:.5vh}
.pts{font-size:18vh;font-weight:800;line-height:1;margin-top:2vh;font-family:'Segoe UI',Arial,sans-serif}
.tempo{font-size:15vh;font-family:Consolas,'Courier New',monospace;color:var(--vinho);text-align:center;font-weight:700}
.tempo.fim{color:#C62828}.estado{text-align:center;font-size:2.6vh;letter-spacing:.2em;color:var(--mudo);font-weight:700}
.fb{display:inline-block;margin-top:1.5vh;padding:.4vh 1vw;border:2px solid currentColor;font-size:2vh;font-weight:700;border-radius:.4vh}
"""


def _pagina(titulo: str, corpo: str, recarregar_ms: int, extra_js: str = "") -> str:
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>{html.escape(titulo)}</title>
<style>{CSS}</style></head><body>{corpo}
<script>setTimeout(function(){{location.reload()}},{recarregar_ms});{extra_js}</script></body></html>"""


def html_ranking(t: Torneio, contexto: str = "principal", limite: int = 0) -> str:
    linhas = t.classificacao(contexto)
    q = int(t.regras.qualificados)
    rows = []
    for x in linhas[: limite or None]:
        a = t.atleta(x.atleta_id)
        cls = "top" if x.pos <= q and x.jogos + x.byes > 0 else ""
        if x.pos == q:
            cls += " corte"
        tie = ' <span class="tie" title="Empate em pontos">＝</span>' if x.empate and not x.empate_resolvido and x.jogos else ""
        inativo = ' <span class="mudo">(fora)</span>' if a.status != "ativo" else ""
        rows.append(
            f'<tr class="{cls}"><td class="pos">{x.pos}</td><td>{html.escape(a.nome)}{inativo}{tie}</td>'
            f'<td class="mudo">{html.escape(a.escola or "—")}</td><td class="n">{fmt_pontos(x.pontos, 2)}</td>'
            f'<td class="n">{x.v}-{x.e}-{x.d}</td><td class="n">{x.fb}</td></tr>')
    rod = t.rodada_atual()
    nome = "Fase Final" if contexto == "final" else f"Classificação · Rodada {rod}/{t.rodadas_total()}" if rod else "Classificação"
    corpo = (f"<h1>{html.escape(t.nome)}</h1><div class='sub'>{html.escape(nome)}</div><div class='meandro'></div>"
             "<table><tr><th>#</th><th>Guerreiro</th><th>Pólis</th><th class='n'>Pontos</th>"
             "<th class='n'>V-E-D</th><th class='n'>FB</th></tr>" + "".join(rows) + "</table>")
    return _pagina("Ranking Monomachia", corpo, 3000)


def _luta_ao_vivo(t: Torneio, luta_id: str | None):
    if luta_id:
        l = t.luta(luta_id)
        if l:
            return l
    vivas = [l for l in t.todas_lutas() if l.status == ST_ANDAMENTO]
    if vivas:
        return vivas[0]
    ag = [l for l in t.todas_lutas() if l.status == ST_AGUARDANDO]
    return ag[0] if ag else None


def html_placar(t: Torneio, luta_id: str | None = None) -> str:
    l = _luta_ao_vivo(t, luta_id)
    if not l or l.bye:
        corpo = (f"<h1>{html.escape(t.nome)}</h1><div class='meandro'></div>"
                 "<div class='estado' style='margin-top:20vh;font-size:4vh'>Aguardando a próxima luta</div>")
        return _pagina("Placar Monomachia", corpo, 2000)
    r = t.resumo(l)
    rest = t.restante_ms(l)
    rodando = l.status == ST_ANDAMENTO
    A, B = t.atleta(l.branco), t.atleta(l.negro)
    fb = r["fb"]

    def lado(cls, a, pts, aid_lado):
        badge = '<div class="fb">PRIMEIRO SANGUE</div>' if fb == aid_lado else ""
        adv = t.avisos_luta(l, aid_lado)
        advt = f'<div class="escola">Advertências: {adv}</div>' if adv else ""
        return (f'<div class="lado {cls}"><div class="nome">{html.escape(a.nome)}</div>'
                f'<div class="escola">{html.escape(a.escola or "")}</div><div class="pts">{pts}</div>{badge}{advt}</div>')

    estado = ROTULO_STATUS.get(l.status, l.status).upper()
    if l.status == ST_FINALIZADA:
        estado = "RESULTADO OFICIAL"
    cabecalho = t.rotulo_luta(l).split(" · ")
    sub = " · ".join(cabecalho[:3])
    estado_js = json.dumps({"rest": rest, "rodando": rodando, "t0": int(time.time() * 1000)})
    corpo = (f"<h1>{html.escape(t.nome)}</h1><div class='sub'>{html.escape(sub)}</div><div class='meandro'></div>"
             f"<div class='placar'>{lado('b', A, r['pb'], 'branco')}"
             f"<div><div id='tempo' class='tempo'></div><div class='estado'>{estado}</div>"
             f"<div class='estado'>Assaltos {r['validos']}/{t.regras.max_assaltos}</div></div>"
             f"{lado('n', B, r['pn'], 'negro')}</div>")
    js = f"""var S={estado_js};function f(ms){{ms=Math.max(0,ms);var s=Math.ceil(ms/1000);
return ('0'+Math.floor(s/60)).slice(-2)+':'+('0'+(s%60)).slice(-2)}}
function tick(){{var ms=S.rest-(S.rodando?(Date.now()-S.t0):0);var e=document.getElementById('tempo');
e.textContent=f(ms);e.className='tempo'+(ms<=10000?' fim':'')}}tick();setInterval(tick,100);"""
    return _pagina("Placar Monomachia", corpo, 1500, js)


def gravar(t: Torneio, luta_id: str | None = None) -> dict:
    """Regrava os arquivos de transmissão. Retorna os caminhos."""
    pasta = pasta_dados() / "transmissao"
    destinos = {
        "ranking": (pasta / "ranking.html", html_ranking(t)),
        "placar": (pasta / "placar.html", html_placar(t, luta_id)),
    }
    if t.fase("final"):
        destinos["final"] = (pasta / "final.html", html_ranking(t, "final"))
    out = {}
    for k, (p, conteudo) in destinos.items():
        tmp = p.with_suffix(".tmp")
        tmp.write_text(conteudo, encoding="utf-8")
        tmp.replace(p)
        out[k] = str(p)
    return out
