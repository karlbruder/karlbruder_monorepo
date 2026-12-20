import { CompetitionRequestError } from "@/features/brackets/api/competition";

const messages: Record<string, [string, string]> = {
  "At least two active athletes are required.": ["At least two active athletes are required.", "São necessários pelo menos dois atletas ativos."],
  "At least four active athletes are required for the final.": ["At least four active athletes are required for the final.", "O torneio precisa de pelo menos quatro atletas ativos para a fase final."],
  "An organizer must authorize rematches.": ["An organizer must authorize rematches.", "A autorização de revanches exige identificação do organizador."],
  "Qualification has already ended.": ["Qualification has already ended.", "A classificatória já terminou."],
  "Close the previous round before generating another.": ["Close the previous round before generating another.", "Encerre a rodada anterior antes de gerar outra."],
  "All qualification rounds have already been generated.": ["All qualification rounds have already been generated.", "Todas as rodadas classificatórias já foram geradas."],
  "Confirm the early end of qualification.": ["Confirm the early end of qualification.", "Confirme o encerramento antecipado da classificatória."],
  "Close the current round before ending qualification.": ["Close the current round before ending qualification.", "Encerre a rodada atual antes de encerrar a classificatória."],
  "Qualification has completed the planned rounds.": ["Qualification has completed the planned rounds.", "A classificatória já completou as rodadas previstas."],
  "Only the latest qualification draft can be changed.": ["Only the latest qualification draft can be changed.", "Apenas o último rascunho classificatório pode ser alterado."],
  "Only a draft without results or videos can be changed.": ["Only a draft without results or videos can be changed.", "Somente um rascunho sem resultados ou vídeos pode ser alterado."],
  "Identify the organizer responsible for the review.": ["Identify the organizer responsible for the review.", "Identifique o organizador responsável pela revisão."],
  "This draft is outdated. Review and save the pairings before publication.": ["This draft is outdated. Review and save the pairings before publication.", "Rascunho antigo: revise e salve os pareamentos antes de publicar."],
  "The pairing is no longer valid. Review the draft.": ["The pairing is no longer valid. Review the draft.", "O pareamento deixou de ser válido. Revise o rascunho."],
  "The plan for future rounds is no longer valid. Review the draft.": ["The plan for future rounds is no longer valid. Review the draft.", "A viabilidade das próximas rodadas deixou de ser válida. Revise o rascunho."],
  "The rematch exception was not authorized.": ["The rematch exception was not authorized.", "A exceção de revanches não foi autorizada."],
  "Tie-break matches have already been generated.": ["Tie-break matches have already been generated.", "Os combates de desempate já foram gerados."],
  "Close the regular matches first.": ["Close the regular matches first.", "Encerre os combates regulares primeiro."],
  "Complete all qualification rounds.": ["Complete all qualification rounds.", "Conclua todas as rodadas classificatórias."],
  "There is no deciding tie in this phase.": ["There is no deciding tie in this phase.", "Não há empate decisivo nesta fase."],
  "There is a deciding tie. Generate and complete the tie-break matches first.": ["There is a deciding tie. Generate and complete the tie-break matches first.", "Há empate decisivo. Gere e conclua os combates de desempate primeiro."],
  "The tie-break is incomplete.": ["The tie-break is incomplete.", "Desempate incompleto."],
  "The tie-break ended in a tie. Staff must decide on another match before publication.": ["The tie-break ended in a tie. Staff must decide on another match before publication.", "O desempate terminou empatado. A organização precisa decidir um novo combate; a publicação permanece bloqueada."],
  "The final phase has already been generated.": ["The final phase has already been generated.", "A fase final já foi gerada."],
  "The rules require four active finalists.": ["The rules require four active finalists.", "O regulamento exige quatro finalistas ativos."],
  "This result is confirmed. Later changes require review.": ["This result is confirmed. Later changes require review.", "Resultado confirmado. A edição posterior exige fluxo de revisão."],
  "Bound times must be in ascending order.": ["Bound times must be in ascending order.", "Os tempos dos assaltos devem estar em ordem crescente."],
  "A match can have at most seven valid bounds.": ["A match can have at most seven valid bounds.", "Máximo de sete assaltos válidos."],
  "A non-scoring bound cannot have a winning side.": ["A non-scoring bound cannot have a winning side.", "Assalto sem pontuação não possui lado vencedor."],
  "Select the side that scored.": ["Select the side that scored.", "Selecione o lado que pontuou."],
  "Record seven bounds or confirm that time expired.": ["Record seven bounds or confirm that time expired.", "Registre sete assaltos ou confirme o encerramento por tempo."],
  "Close all three final rounds.": ["Close all three final rounds.", "Encerre as três rodadas finais."],
  "A finalist is inactive. Review their status before publication.": ["A finalist is inactive. Review their status before publication.", "Há finalista inativo; revise a situação antes de publicar."],
  "The athlete list is invalid for pairing.": ["The athlete list is invalid for pairing.", "Lista de atletas inválida para o pareamento."],
  "No qualification rounds remain.": ["No qualification rounds remain.", "Não há rodadas classificatórias restantes."],
  "Athletes from the same or equivalent schools cannot meet in the first round.": ["Athletes from the same or equivalent schools cannot meet in the first round.", "Atletas da mesma escola ou de escolas equivalentes não podem se enfrentar na primeira rodada."],
  "Each active athlete must appear exactly once. Check the bye and remaining matches.": ["Each active athlete must appear exactly once. Check the bye and remaining matches.", "Cada atleta ativo deve aparecer exatamente uma vez; confira também o BYE e as lutas restantes."],
  "The first round cannot be generated without same-school matches. Review active athletes and schools.": ["The first round cannot be generated without same-school matches. Review active athletes and schools.", "Não é possível gerar a primeira rodada sem confrontos entre atletas da mesma escola ou de escolas equivalentes. Revise os atletas ativos e as escolas cadastradas."],
  "No complete pairing is possible. Review the active athletes.": ["No complete pairing is possible. Review the active athletes.", "Não existe pareamento completo. Revise os atletas ativos."],
  "Could not schedule the remaining rounds. Review the active athletes.": ["Could not schedule the remaining rounds. Review the active athletes.", "Não foi possível programar as rodadas restantes. Revise os atletas ativos."],
  "No competitors selected.": ["No competitors selected.", "Nenhum competidor selecionado."],
  "Enter between 0 and 100 years of experience, or leave it blank.": ["Enter between 0 and 100 years of experience, or leave it blank.", "Informe entre 0 e 100 anos de experiência ou deixe em branco."],
  "Enter the name and school of each external competitor.": ["Enter the name and school of each external competitor.", "Informe o nome e a escola de todos os competidores avulsos."],
  "Names and schools must have at most 200 characters.": ["Names and schools must have at most 200 characters.", "Nome e escola devem ter até 200 caracteres."],
  "Capacity reached. No competitors from this batch were added.": ["Capacity reached. No competitors from this batch were added.", "Capacidade máxima atingida. Nenhum competidor deste lote foi adicionado."],
  "Enter an HTTPS YouTube link.": ["Enter an HTTPS YouTube link.", "Informe um link HTTPS do YouTube."],
  "This discipline is not configured for the tournament.": ["This discipline is not configured for the tournament.", "Modalidade não configurada neste torneio."],
  "Configure Swiss qualification and round-robin finals.": ["Configure Swiss qualification and round-robin finals.", "Configure a fase classificatória suíça e a fase final todos contra todos."],
  "The data changed. Refresh the page before trying again.": ["The data changed. Refresh the page before trying again.", "Os dados mudaram. Atualize a página antes de tentar novamente."],
  "Final results are published. Sporting changes are locked.": ["Final results are published. Sporting changes are locked.", "Resultados finais publicados. Alterações esportivas estão bloqueadas."],
  "Close the current round before changing the number of rounds.": ["Close the current round before changing the number of rounds.", "Encerre a rodada atual antes de alterar a quantidade de rodadas."],
  "Enter a number greater than the rounds already generated. To finish now, use early completion.": ["Enter a number greater than the rounds already generated. To finish now, use early completion.", "Informe uma quantidade maior que as rodadas já geradas. Para encerrar agora, use o encerramento antecipado."],
  "The athlete list is locked after the first round is generated.": ["The athlete list is locked after the first round is generated.", "A lista de atletas está bloqueada após gerar a primeira rodada."],
  "Select the passes and registrations to import.": ["Select the passes and registrations to import.", "Selecione os passes e as inscrições que deseja importar."],
  "A registration is not confirmed or does not belong to this tournament and the selected passes.": ["A registration is not confirmed or does not belong to this tournament and the selected passes.", "Uma inscrição não está confirmada ou não pertence ao torneio e aos passes selecionados."],
  "Attendance changes after tie-breaks require staff review.": ["Attendance changes after tie-breaks require staff review.", "Alterações de presença após os desempates exigem revisão da organização."],
  "Close the round before changing attendance.": ["Close the round before changing attendance.", "Encerre a rodada antes de alterar presença."],
  "Athlete not found.": ["Athlete not found.", "Atleta não encontrado."],
  "Pairing review is only available during qualification.": ["Pairing review is only available during qualification.", "A revisão de pareamentos é exclusiva da classificatória."],
  "Invalid phase for a tie-break.": ["Invalid phase for a tie-break.", "Fase inválida para desempate."],
  "Round not found.": ["Round not found.", "Rodada não encontrada."],
  "Close the previous final round first.": ["Close the previous final round first.", "Encerre a rodada final anterior primeiro."],
  "Confirm authorization to publish names and results.": ["Confirm authorization to publish names and results.", "Confirme a autorização para publicar nomes e resultados."],
  "Publish the round and confirm all matches.": ["Publish the round and confirm all matches.", "Publique a rodada e confirme todas as lutas."],
  "Match not found.": ["Match not found.", "Luta não encontrada."],
  "Confirm authorization to publish the video.": ["Confirm authorization to publish the video.", "Confirme a autorização de divulgação do vídeo."],
  "The result is confirmed. Scores and bounds are locked.": ["The result is confirmed. Scores and bounds are locked.", "Resultado confirmado. O placar e os assaltos estão bloqueados."],
  "The round must be published and open.": ["The round must be published and open.", "A rodada precisa estar publicada e aberta."],
  "The recorded time exceeds the match duration.": ["The recorded time exceeds the match duration.", "O tempo registrado excede a duração da luta."],
};

export function competitionErrorMessage(error: unknown, en: boolean): string {
  if (error instanceof CompetitionRequestError) {
    const code = error.code ?? "";
    const message = Object.hasOwn(messages, code) ? messages[code] : undefined;
    if (message) return message[en ? 0 : 1];
    if (code === "PAIRING_AUTHORIZATION_REQUIRED") return en
      ? "Review the pairings or authorize the rematch exception for this round."
      : "Revise o pareamento ou autorize a exceção de revanches nesta rodada.";
    if (error.status === 401 || error.status === 403) return en
      ? "Your session cannot perform this action. Sign in again."
      : "Sua sessão não permite esta ação. Entre novamente.";
  }
  return en ? "Could not complete the operation. Please try again." : "Não foi possível concluir a operação. Tente novamente.";
}
