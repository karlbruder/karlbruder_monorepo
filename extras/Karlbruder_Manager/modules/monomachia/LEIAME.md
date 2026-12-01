# Monomachia — módulo do HEMA Manager

## Como rodar
```
pip install -r requirements.txt
python main.py                                   # hub -> card "Monomachia"
python -m modules.monomachia.monomachia_views    # direto, só o módulo
python -m unittest modules.monomachia.tests.test_monomachia -v   # 38 testes da lógica
python compilar.py                               # gera dist/HEMA_Manager_3_0.exe
```
Dados: `~/Monomachia_Dados/` (torneio_atual.json, backups/, transmissao/). Salva sozinho a cada ação
e a cada 2 s com luta correndo. Se o app cair com luta rodando, ela volta **pausada**.

## Se o módulo não abrir
O hub agora mostra uma janela com o erro. Causa mais comum: a pasta precisa se chamar **`modules/monomachia`**
(o hub aceita `Monomachia`, mas `python -m modules.monomachia...` no terminal só funciona em minúsculas) e conter
`monomachia_views.py`. Dependências: `pip install -r requirements.txt` (PySide6, openpyxl, networkx).

## Visual
Estilo do site/Instagram da Monomachia: pergaminho, vinho `#642226`, laranja `#E19861`, azul-petróleo `#022430`
(cores do ícone), grega ao fundo. Tudo em `theme.py`. Fonte dos títulos: Playfair Display (se instalada; senão Georgia).
Para usar a mesma fonte do site em qualquer PC, coloque o `.ttf` em `assets/fonts/`.

## Duas arenas em rede (Central + Arenas)
Aba **Torneio → Rede**. Um PC é o **Central** (organizador: inscrições, pareamento, final, telão); cada juiz usa um PC **Arena**.
1. Todos os PCs na **mesma rede local** (de preferência um roteador próprio do evento, com cabo no Central).
2. **Central:** escolha "Central" → *Iniciar Central*. A tela mostra o endereço do telão, o endereço/porta e o **PIN**.
   Na 1ª vez o Windows pergunta sobre o firewall: permita em *redes privadas*.
3. **Arena:** escolha "Arena", digite `IP:porta` do Central, o PIN e qual mesa é (Mesa 1/Mesa 2) → *Conectar*.
   A arena mostra só Torneio, Mesa do Juiz e Ranking e opera **apenas as lutas da sua mesa**.
4. **Telão/TV:** abra `http://IP-do-Central:8765/telao` em qualquer navegador da rede. Mostra o ranking (rola sozinho)
   e as **duas arenas ao vivo** (placar, tempo, primeiro sangue).
5. Quem define a mesa de cada luta é o Central (alternada ao gerar a rodada; *Pareamento → Mudar mesa…* ajusta).

Como se comporta:
- **Rede caiu?** A arena continua juiz­ando normalmente (trabalha numa cópia local). Quando volta, envia tudo sozinha;
  reenviar nunca duplica. O cabeçalho da Mesa mostra `● conectado` / `○ offline · pendentes: N`.
- **Fechou o programa no meio?** As pendências ficam salvas e são enviadas ao reabrir.
- **Relógio:** cada arena manda no relógio das suas lutas. O Central só exibe (nunca encerra luta de arena).
- **Luta em operação numa arena** fica *somente leitura* no Central, para ninguém mexer ao mesmo tempo.
- **Conflito** (o Central alterou a luta enquanto a arena operava, ex.: reabriu o resultado): vale a versão do Central;
  a versão da arena é guardada em `~/Monomachia_Dados/conflitos/` e o juiz é avisado.
- **Segurança:** o PIN impede estranhos na rede de alterar dados. O tráfego não é criptografado: use rede local do evento.
- Plano B sem rede: cada arena exporta o Excel e o Central consolida (a rede é um recurso a mais, não um ponto único de falha).

### Testar a rede com um PC só
Abra o módulo **três vezes** (clique 3x no card do hub, ou rode o comando 3x). Janela 1: *Central* → Iniciar.
Janelas 2 e 3: *Arena* → endereço `127.0.0.1:8765`, PIN do Central, Mesa 1 e Mesa 2. Cada arena guarda o seu próprio arquivo
(`torneio_arena_Mesa1.json`...), então não se atrapalham. Para testar o telão de verdade, abra
`http://IP-do-Central:8765/telao` no **celular** ligado ao mesmo Wi-Fi: se abrir, a rede e o firewall estão certos.

## Abas
1. **Inscrições** – nome, pólis, tags (Hoplitai valida 2 de 3 critérios), lote, CSV/Excel, atletas de teste, desistência/reingresso.
2. **Pareamento** – gera a rodada, mostra diagnóstico, permite troca manual (2 cliques) com legenda de cores da planilha, exige aceite explícito para exceções, publica.
3. **Mesa do Juiz** – relógio 2:00, 7 assaltos válidos, 1/3/3, sem pontuação, sem resolução, ringout, advertências, first blood, corrigir/anular/desfazer, W.O., reabrir, confirmar.
4. **Ranking** – tempo real, pontos exatos (frações), tags.
5. **Final & Desempates** – top 4, Tabela 1, pódio, combate extra (2) / round robin (3+) / decisão manual auditada.
Extras: **Auditoria** e **janela de transmissão** (F11 = tela cheia no 2º monitor). Para OBS, use as páginas
`transmissao/ranking.html` e `placar.html` (Fonte > Navegador > arquivo local).

## Boneco de alvo (Mesa do Juiz)
Um boneco único no centro: **clique na zona atingida e escolha o lado** (Leukós ◀ ou Melas ▶, ou as setas ← →; Esc cancela)
(cabeça/pescoço/tronco +3, braços/mãos/joelhos +1). Em zona proibida (canela, pé, virilha) os botões viram *advertência* a quem golpeou. Errou? ⌫ Desfazer último.
Controle (+3) e os atalhos continuam nos botões. A zona atingida fica anotada no registro.
- Imagem: `assets/images/MONOMACHIAtarget.png` (se não existir, usa `HEMAtarget.png`; sem nenhuma, desenha um boneco simples).
- Calibração: marque **Mostrar zonas** na Mesa para ver as áreas. Para ajustar à sua imagem, crie
  `assets/images/MONOMACHIAtarget_zonas.json` (formato no topo de `zonas.py`, coordenadas de 0 a 1).

## Atalhos da Mesa
Espaço = iniciar/pausar · Branco: Q extremidade, W profundo, E controle · Negro: I, O, P ·
D sem pontuação · F sem resolução · R ringout · Z/M advertência branco/negro · ⌫ desfazer.

## Decisões onde os documentos divergem (todas ajustáveis na aba Torneio)
| Tema | Regulamento v.19.11.26 (adotado) | Outro documento |
|---|---|---|
| Duração | 2 min | modelagem: 180 s |
| Rodadas | ⌈log₂ N⌉ (60 → 6) | modelagem: 7 fixas |
| Bye | 1 ponto, sem bônus, sorteado | modelagem: pendente |
| First blood | só pareamento | modelagem: desempata ranking |
| Empate no ranking | combate extra (2) / round robin (3+) | modelagem: decisão manual |
| Empate 0×0 | 0,5 | planilha: 0 (opção) |

## Pendências que o regulamento não define (não foram inventadas)
- Pontos do adversário em **W.O.** (padrão 1,0, editável) e o que fazer com abandono no meio da luta.
- Se "sem resolução" consome um dos 7 assaltos (padrão: não consome).
- Empate no **corte do top 4** não está previsto: o app bloqueia a final até resolver pelas mesmas regras de desempate.
