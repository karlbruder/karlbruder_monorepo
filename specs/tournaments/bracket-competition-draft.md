# Proposta de interface de competição baseada no regulamento de 30/11/2026

**Created**: 2026-12-14
**Last updated**: 2026-12-20

Status: implementação experimental para revisão. Não substitui a especificação oficial de condução até a organização reconciliar o PDF de 30/11/2026 e as regras versionadas presentes em `events/monomachia-2027.md`.

- A competição é identificada por torneio e modalidade.
- A consulta de resultados distingue rodadas não publicadas, placar provisório, confirmação e publicação final.
- A tela pública tem classificatória, final e classificação final. A área de gerenciamento é exclusiva de administradores. O saldo de pontos é uma ordenação informativa, não o critério de qualificação.
- Os cards da classificatória representam rodadas suíças, sem grupos permanentes. A final representa as seis lutas todos contra todos em três rodadas, sem árvore eliminatória.
- Os detalhes de cada combate exibem os assaltos e, quando autorizado e cadastrado, o link para o vídeo.
- A seleção dos finalistas é feita pelo ranking de pontos. Desempates no corte são uma decisão de implementação sujeita à aprovação da organização.

O arquivo `LEIA-ME.md` do pacote descreve os passos, decisões, conflitos e limites de integração.

A referência atual escolhida pelo proprietário é o regulamento v2 de 16/12/2026, ainda em construção. As regras reconciliadas estão em [Monomachia](events/monomachia-2027.md#conduction-rules). O protótipo de novembro não resolve as perguntas esportivas ainda abertas. MONO-Q7 foi resolvida pelo proprietário. O código não foi implantado e não precisa de migração histórica.
