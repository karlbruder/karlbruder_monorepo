import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import {
  TournamentCreateForm,
  type TournamentDraft,
} from "@/features/brackets/components/tournament-create-form";

import {
  saveStaffTournament,
  publishTournamentFile,
} from "@/features/tournament/api/staff-tournaments";

import { useAuthSession } from
  "@/features/auth/hooks/use-auth-session";

import { captureSessionScope } from
  "@/lib/session-scope";

import {
  isScoringSupported,
  UNSUPPORTED_SCORING_MESSAGE,
} from "@/features/brackets/components/scoring-settings";

// import { ApplicationFooter } from
//   "@/components/application-footer";


export default function BracketsCreateRoute() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, authReady } = useAuthSession();

  const [partialSave, setPartialSave] =
    useState<number | null>(null);

  const admin =
    authReady &&
    session?.user.app_metadata?.karlbruder_role === "admin";


  async function handleCreate(draft: TournamentDraft) {
    if (!session || !admin) {
      throw new Error("Acesso não autorizado.");
    }

    if (!isScoringSupported(draft.scoring)) {
      throw new Error(UNSUPPORTED_SCORING_MESSAGE);
    }

    const userId = session.user.id;
    const scope = captureSessionScope();

    // Verifica os arquivos antes de criar o torneio.
    for (const file of Object.values(draft.documents)) {
      if (!file) continue;

      if (!file.size || file.size > 10 * 1024 * 1024) {
        throw new Error(
          "Cada arquivo deve possuir até 10 MiB."
        );
      }

      if ([...file.name].length > 255) {
        throw new Error(
          "O nome do arquivo deve ter até 255 caracteres."
        );
      }
    }

    // Cria o torneio utilizando a API existente.
    const tournament = await saveStaffTournament(
      userId,
      {
        name: draft.name,
        description: draft.description,

        starts_at: `${draft.starts_on}T00:00:00-03:00`,
        ends_at: `${draft.ends_on}T23:59:59-03:00`,

        competitor_capacity: draft.competitor_capacity,

        is_internal: false,
        is_registration_closed: true,
        refunds_allowed: false,

        bracket_settings: {
          modalities: draft.modalities,
          pool_format: draft.pool_format,
          elimination_format: draft.elimination_format,
          scoring: draft.scoring,
          arenas: draft.arenas,
        },
      }
    );

    scope.throwIfChanged();

    const id = tournament.id;
    const documents = draft.documents;

    try {
        // Capa do torneio
        if (documents.cover) {
            await publishTournamentFile(
            userId,
            id,
            documents.cover,
            "Capa do torneio"
            );
        }

        // Cronograma
        if (documents.schedule) {
            await publishTournamentFile(
            userId,
            id,
            documents.schedule,
            "Cronograma"
            );
        }

        // Regulamento técnico
        if (documents.ruleset) {
            await publishTournamentFile(
            userId,
            id,
            documents.ruleset,
            "Regulamento técnico",
            "rules"
            );
        }

        // Requisitos de equipamento
        if (documents.gear_requirements) {
            await publishTournamentFile(
            userId,
            id,
            documents.gear_requirements,
            "Requisitos de equipamento"
            );
        }

        // Termos e condições
        if (documents.tournament_terms) {
            await publishTournamentFile(
            userId,
            id,
            documents.tournament_terms,
            "Termos e condições do torneio"
            );
        }

        // Manual do visitante da cidade (documento adicional opcional)
        if (documents.visitor_manual) {
            await publishTournamentFile(
            userId,
            id,
            documents.visitor_manual,
            "Manual do visitante da cidade"
            );
        }

        scope.throwIfChanged();

        } catch (error) {
        // O torneio já existe. Evita criar uma duplicata
        // caso um dos uploads falhe.

        console.error("Erro ao enviar documentos:", error);

        if (scope.isCurrent()) {
            setPartialSave(id);
        }

        return;

        } finally {
        if (scope.isCurrent()) {
            void queryClient.invalidateQueries({
            queryKey: ["staff-tournaments"],
            });

            void queryClient.invalidateQueries({
            queryKey: ["brackets-tournaments"],
            });

            void queryClient.invalidateQueries({
            queryKey: ["tournaments"],
            });
        }
    }

    if (scope.isCurrent()) {
      navigate("/staff/tournaments");
    }
  }


  if (!authReady) {
    return <p>Carregando...</p>;
  }

  if (!admin) {
    return <p>Acesso não autorizado.</p>;
  }


  return (
    <div className="application-page">

      {partialSave === null ? (
        <TournamentCreateForm
          onSubmit={handleCreate}
          onCancel={() => navigate("/staff/tournaments")}
        />
      ) : (
        <main className="tournament-create">
          <div className="tc-container">
            <section className="tc-panel">

              <h1>Torneio criado</h1>

              <p>
                O torneio foi salvo, mas não foi possível
                concluir o envio de todos os documentos.
              </p>

              <p>
                Acesse a administração do torneio para
                verificar os arquivos enviados e adicionar
                os restantes.
              </p>

              <Link
                to={`/staff/tournaments/${partialSave}`}
              >
                Gerenciar torneio
              </Link>

            </section>
          </div>
        </main>
      )}

      {/* <ApplicationFooter /> */}

    </div>
  );
}