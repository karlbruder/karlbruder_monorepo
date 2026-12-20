import { useContext, useState } from "react";
import { LanguageContext } from "@/hooks/use-language";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import {
  TournamentCreateForm,
  type TournamentDraft,
} from "@/features/brackets/components/tournament-create-form";

import {
  StaffTournamentError,
  saveStaffTournament,
  publishTournamentFile,
} from "@/features/tournament/api/staff-tournaments";
import {
  normalizedDraft,
  useStaffProducts,
  validProductDraft,
  type OfferingSelection,
} from "@/features/tournament/api/staff-products";
import { TournamentProductSelection } from "@/features/tournament/components/tournament-product-selection";

import { useAuthSession } from
  "@/features/auth/hooks/use-auth-session";

import { captureSessionScope } from
  "@/lib/session-scope";

import {
  isScoringSupported,
} from "@/features/brackets/components/scoring-settings";

// import { ApplicationFooter } from
//   "@/components/application-footer";


export default function BracketsCreateRoute() {
  const en = useContext(LanguageContext)?.language === "en";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, authReady } = useAuthSession();

  const [partialSave, setPartialSave] =
    useState<number | null>(null);
  const [selection, setSelection] = useState<OfferingSelection>({
    existing_product_ids: [],
    new_products: [],
  });
  const products = useStaffProducts(session?.user.id ?? "", undefined, Boolean(session));

  const admin =
    authReady &&
    session?.user.app_metadata?.karlbruder_role === "admin";


  async function handleCreate(draft: TournamentDraft) {
    if (!session || !admin) {
      throw new Error("access_denied");
    }

    if (!isScoringSupported(draft.scoring)) {
      throw new Error("unsupported_scoring_method");
    }

    if (selection.new_products.some(product => !validProductDraft(product))) {
      throw new Error("invalid_products");
    }

    const userId = session.user.id;
    const scope = captureSessionScope();

    // Validate files before creating the tournament.
    for (const file of Object.values(draft.documents)) {
      if (!file) continue;

      if (!file.size || file.size > 10 * 1024 * 1024) {
        throw new Error(
          "invalid_file_size"
        );
      }

      if ([...file.name].length > 255) {
        throw new Error(
          "invalid_file_name"
        );
      }
    }

    // Create the tournament using the existing API.
    const tournament = await saveStaffTournament(
      userId,
      {
        name: draft.name,
        description: draft.description,

        starts_at: `${draft.starts_on}T00:00:00-03:00`,
        ends_at: `${draft.ends_on}T23:59:59-03:00`,

        competitor_capacity: draft.competitor_capacity,

        is_internal: draft.is_internal,
        is_registration_closed: draft.is_registration_closed,
        refunds_allowed: false,
        registration_opens_on: draft.registration_opens_on || null,
        registration_closes_on: draft.registration_closes_on || null,
        existing_product_ids: selection.existing_product_ids,
        new_products: selection.new_products.map(normalizedDraft),

        bracket_settings: {
          modalities: draft.modalities,
          pool_format: draft.pool_format,
          elimination_format: draft.elimination_format,
          scoring: draft.scoring,
          arenas: draft.arenas,
        },
      }
    ).catch((error: unknown) => {
        if (error instanceof StaffTournamentError) {
        if (error.status === 401 || error.status === 403) throw new Error("access_denied");
        if (
          error.status === 404
          || (error.status === 409 && ["Product is inactive", "Product already offered", "Duplicate product"].includes(String(error.detail)))
        ) throw new Error("product_unavailable");
        if (Array.isArray(error.detail)) {
          const types = error.detail.flatMap((item: unknown) =>
            item && typeof item === "object" && "type" in item && typeof item.type === "string" ? [item.type] : []);
          const code = types.find((type: string) => ["unsupported_competition_format", "unsupported_scoring_method", "unsupported_control_points"].includes(type));
          if (code) throw new Error(code);
        }
      }
      throw new Error("save_failed");
    });

    scope.throwIfChanged();

    const id = tournament.id;
    const documents = draft.documents;

    try {
        if (documents.cover) {
            await publishTournamentFile(
            userId,
            id,
            documents.cover,
            "Capa do torneio",
            "cover"
            );
        }

        if (documents.ruleset) {
            await publishTournamentFile(
            userId,
            id,
            documents.ruleset,
            "Regulamento técnico",
            "rules"
            );
        }

        scope.throwIfChanged();

        } catch (error) {
        // The tournament already exists. Avoid creating a duplicate
        // if an upload fails.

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
      navigate(`/staff/tournaments/${id}`);
    }
  }


  if (!authReady) {
    return <p>{en ? "Loading..." : "Carregando..."}</p>;
  }

  if (!admin) {
    return <p>{en ? "Access denied." : "Acesso não autorizado."}</p>;
  }


  return (
    <div className="application-page">

      {partialSave === null ? (
        <TournamentCreateForm
          onSubmit={handleCreate}
          onCancel={() => navigate("/staff/tournaments")}
        >
          <section className="tc-panel" aria-label={en ? "Registration products" : "Produtos de inscrição"}>
            {products.isLoading && (
              <p role="status">{en ? "Loading products..." : "Carregando produtos..."}</p>
            )}
            {products.isError && (
              <p role="alert">
                {en ? "Could not load products." : "Não foi possível carregar os produtos."}{" "}
                <button type="button" onClick={() => void products.refetch()}>
                  {en ? "Try again" : "Tentar novamente"}
                </button>
              </p>
            )}
            <TournamentProductSelection
              products={products.data ?? []}
              selection={selection}
              onChange={setSelection}
              language={en ? "en" : "pt"}
            />
          </section>
        </TournamentCreateForm>
      ) : (
        <main className="tournament-create">
          <div className="tc-container">
            <section className="tc-panel">

              <h1>{en ? "Tournament created" : "Torneio criado"}</h1>

              <p>
                {en ? "The tournament was saved, but some documents could not be uploaded." : "O torneio foi salvo, mas não foi possível concluir o envio de todos os documentos."}
              </p>

              <p>
                {en ? "Open tournament administration to review uploaded files and add the rest." : "Acesse a administração do torneio para verificar os arquivos enviados e adicionar os restantes."}
              </p>

              <Link
                to={`/staff/tournaments/${partialSave}`}
              >
                {en ? "Manage tournament" : "Gerenciar torneio"}
              </Link>

            </section>
          </div>
        </main>
      )}

      {/* <ApplicationFooter /> */}

    </div>
  );
}