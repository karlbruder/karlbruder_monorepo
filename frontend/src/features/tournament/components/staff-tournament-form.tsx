import "@/features/tournament/components/staff-tournament-form.css";
import { captureSessionScope } from "@/lib/session-scope";
import { useRef, useState, type FormEvent } from "react";
import {
  normalizedDraft,
  useStaffProducts,
  validProductDraft,
  type OfferingSelection,
} from "@/features/tournament/api/staff-products";
import { TournamentProductSelection } from "@/features/tournament/components/tournament-product-selection";
import type { AppLanguage } from "@/utils/app-copy";
import {
  saveStaffTournament,
  StaffTournamentError,
  type StaffTournament,
} from "@/features/tournament/api/staff-tournaments";

import {
  StaffBracketSettings,
  bracketSettingsError,
  type BracketSettings,
} from "@/features/tournament/components/staff-bracket-settings";

import {
  DEFAULT_SCORING,
  isScoringSupported,
  UNSUPPORTED_SCORING_MESSAGE,
} from "@/features/brackets/components/scoring-settings";

const generalKeys = new Set([
  "name",
  "description",
  "starts_at",
  "ends_at",
  "competitor_capacity",
]);

type Field = {
  key: string;
  pt: string;
  en: string;
  type?: string;
  required?: boolean;
  multiline?: boolean;
};

const fields: Field[] = [
  {
    key: "name",
    pt: "Nome do torneio",
    en: "Tournament name",
    required: true,
  },
  {
    key: "slug",
    pt: "Identificador",
    en: "Slug",
  },
  {
    key: "description",
    pt: "Descrição",
    en: "Description",
    multiline: true,
  },
  {
    key: "discipline",
    pt: "Modalidade (texto)",
    en: "Discipline (text)",
  },
  {
    key: "starts_at",
    pt: "Data de início",
    en: "Start date",
    type: "date",
    required: true,
  },
  {
    key: "ends_at",
    pt: "Data de término",
    en: "End date",
    type: "date",
  },
  {
    key: "location",
    pt: "Local",
    en: "Location",
  },
  {
    key: "schedule",
    pt: "Programação",
    en: "Schedule",
    multiline: true,
  },
  {
    key: "competitor_capacity",
    pt: "Capacidade de participantes",
    en: "Competitor capacity",
    type: "number",
  },
  {
    key: "registration_opens_on",
    pt: "Abertura das inscrições",
    en: "Registration opens",
    type: "date",
  },
  {
    key: "registration_closes_on",
    pt: "Encerramento das inscrições",
    en: "Registration closes",
    type: "date",
  },
  {
    key: "payment_due_at",
    pt: "Prazo de pagamento",
    en: "Payment deadline",
    type: "date",
  },
  {
    key: "pix_key",
    pt: "Chave Pix",
    en: "Pix key",
  },
  {
    key: "equipment_requirements",
    pt: "Equipamento obrigatório",
    en: "Required equipment",
    multiline: true,
  },
];

function initialValues(event?: StaffTournament): Record<string, string> {
  return Object.fromEntries(
    fields.map(field => {
      const value = event?.[field.key];
      if (value == null) return [field.key, ""];
      if (["starts_at", "ends_at", "payment_due_at"].includes(field.key)) {
        const date = new Date(String(value));
        return [
          field.key,
          new Date(date.getTime() - date.getTimezoneOffset() * 60000)
            .toISOString()
            .slice(0, 10),
        ];
      }
      return [field.key, String(value)];
    }),
  );
}

function saveErrorMessage(error: unknown, en: boolean): string {
  const generic = en ? "Could not save. Check the fields and try again." : "Não foi possível salvar. Confira os campos e tente novamente.";
  if (!(error instanceof StaffTournamentError)) return generic;
  if (error.status === 401 || error.status === 403)
    return en
      ? "Access denied. Sign in again with a staff account."
      : "Acesso negado. Entre novamente com uma conta da equipe.";
  if (error.status === 404 || (error.status === 409 && ["Product is inactive", "Product already offered", "Duplicate product"].includes(String(error.detail))))
    return en
      ? "A selected product is no longer available. Refresh the products and revise your selection."
      : "Um produto selecionado não está mais disponível. Atualize os produtos e revise sua seleção.";
  if (error.status === 409) {
    if (error.detail === "Tournament slug already exists")
      return en
        ? "This slug is already in use. Choose another identifier."
        : "Este identificador já está em uso. Escolha outro.";
    if (error.detail === "Capacity cannot be below confirmed participation")
      return en
        ? "Capacity cannot be below confirmed participation."
        : "A capacidade não pode ser menor que o número de participantes confirmados.";
    return en
      ? "The tournament conflicts with existing data. Check the slug and capacity."
      : "O torneio apresenta conflito. Confira o identificador e a capacidade.";
  }
  if (error.status !== 422) return generic;
  if (error.detail === "Refunds require a cancellation policy") return en
    ? "Publish a cancellation policy before enabling refunds."
    : "Publique uma política de cancelamento antes de permitir reembolsos.";
  if (Array.isArray(error.detail)) {
    const validationMessages: [string, string, string][] = [
      ["Formato de competição ainda não implementado", "Choose Swiss for qualification and round robin for the final.", "Selecione Sistema suíço na fase classificatória e Todos contra todos na fase final."],
      ["Sistema de pontuação ainda não implementado", "Only clean scoring without doubles is available.", "Apenas Ponto limpo, sem Double, está disponível."],
      ["Pontos de Controle ainda não implementados", "Select a specific control point value of 3.", "Selecione o valor específico de 3 pontos de controle."],
      ["ends_at must not precede starts_at", "The end date cannot be before the start date.", "A data de término não pode ser anterior à data de início."],
      ["registration_closes_on must not precede registration_opens_on", "Registration cannot close before it opens.", "O encerramento das inscrições não pode ser anterior à abertura."],
    ];
    for (const item of error.detail) {
      if (!item || typeof item !== "object" || !("msg" in item) || typeof item.msg !== "string") continue;
      const message = validationMessages.find(([detail]) => (item.msg as string).includes(detail));
      if (message) return en ? message[1] : message[2];
    }
    const names = error.detail.flatMap((item: unknown) => {
      if (!item || typeof item !== "object" || !("loc" in item) || !Array.isArray(item.loc)) return [];
      const location: unknown[] = item.loc;
      const field = fields.find(entry => entry.key === location[location.length - 1]);
      if (field?.key === "slug") return [en ? "Slug (use lowercase words separated by single hyphens)" : "Identificador (use palavras minúsculas separadas por hífens simples)"];
      return field ? [en ? field.en : field.pt] : [];
    });
    if (names.length) return (en ? "Check these fields: " : "Confira estes campos: ") + [...new Set(names)].join(", ") + ".";
    return en
      ? "Check the fields and date order."
      : "Confira os campos e a ordem das datas.";
  }
  return generic;
}

export function StaffTournamentForm({
  userId,
  event,
  language,
  onSaved,
}: {
  userId: string;
  event?: StaffTournament;
  language: AppLanguage;
  onSaved: (saved: StaffTournament) => void;
}) {
  const [bracketSettings, setBracketSettings] = useState<BracketSettings | null>(
    () => (event?.bracket_settings as BracketSettings | null | undefined) ?? null,
  );
  const unsupportedScoring = !isScoringSupported(
    bracketSettings?.scoring ?? DEFAULT_SCORING,
  );

  const [originalValues] = useState(() => initialValues(event));
  const [values, setValues] = useState(originalValues);
  const [internal, setInternal] = useState(event?.is_internal ?? false);
  const [closed, setClosed] = useState(event?.is_registration_closed ?? false);
  const [refundsAllowed, setRefundsAllowed] = useState(event?.refunds_allowed ?? false);
  const [selection, setSelection] = useState<OfferingSelection>({
    existing_product_ids: [],
    new_products: [],
  });
  const products = useStaffProducts(userId, undefined, !event);
  const [productError, setProductError] = useState(false);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const en = language === "en";
  const bracketError = bracketSettingsError(bracketSettings, en);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current || bracketError) return;
    setSaved(false);
    // Validação do sistema de pontuação
    if (unsupportedScoring) {
      setError(UNSUPPORTED_SCORING_MESSAGE);
      return;
    }
    if (!event && selection.new_products.some(draft => !validProductDraft(draft))) {
      setProductError(true);
      return;
    }

    setProductError(false);
    const scope = captureSessionScope();
    inFlight.current = true;
    setPending(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        is_internal: internal,
        is_registration_closed: closed,
        refunds_allowed: refundsAllowed,
      };
      for (const field of fields) {
        const value = values[field.key].trim();
        const timestampField = ["starts_at", "ends_at", "payment_due_at"].includes(field.key);
        const time = field.key === "starts_at" ? "00:00:00" : "23:59:59";
        payload[field.key] = !value
          ? null
          : timestampField
            ? event && value === originalValues[field.key]
              ? event[field.key]
              : new Date(`${value}T${time}`).toISOString()
            : field.key === "competitor_capacity"
              ? Number(value)
              : value;
      }
      if (bracketSettings) payload.bracket_settings = bracketSettings;
      if (!event) {
        payload.existing_product_ids = selection.existing_product_ids;
        payload.new_products = selection.new_products.map(normalizedDraft);
      }
      const saved = await saveStaffTournament(
        userId,
        payload,
        event ? String(event.id) : undefined,
      );
      if (scope.isCurrent()) {
        setSaved(true);
        onSaved(saved);
      }
    } catch (caught) {
      if (scope.isCurrent()) setError(caught);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function renderFields(group: Field[]) {
    return (
      <div className="staff-form-grid">
        {group.map(field => (
          <label
            key={field.key}
            className={
              field.multiline || field.key === "name"
                ? "staff-field-wide"
                : undefined
            }
          >
            {en ? field.en : field.pt}
            {field.multiline ? (
              <textarea
                value={values[field.key]}
                onChange={e => setValues({ ...values, [field.key]: e.target.value })}
              />
            ) : (
              <input
                type={field.type ?? "text"}
                required={field.required}
                min={field.type === "number" ? "0" : undefined}
                value={values[field.key]}
                onChange={e => setValues({ ...values, [field.key]: e.target.value })}
              />
            )}
          </label>
        ))}
      </div>
    );
  }

  return (
    <form
      className={`staff-tournament-form review-card${event ? " staff-bracket-edit" : ""}`}
      onSubmit={submit}
      onChangeCapture={() => setSaved(false)}
    >
      {/* <p>{en ? "Leave optional fields empty when not configured." : "Deixe os campos opcionais vazios quando não estiverem configurados."}</p> */}

      <p>
        {en
          ? "Event and payment dates use your browser time zone:"
          : "As datas do evento e do pagamento usam o fuso horário do navegador:"}{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>

      {event ? (
        <>
          <section className="staff-bracket-panel">
            <h2>{en ? "General information" : "Informações gerais"}</h2>
            {renderFields(fields.filter(field => generalKeys.has(field.key)))}
          </section>

          <StaffBracketSettings
            value={bracketSettings}
            onChange={setBracketSettings}
            language={language}
            disabled={pending}
          />

          {/* <details className="staff-bracket-advanced">
            <summary>
              {en
                ? "Additional administrative settings"
                : "Configurações administrativas adicionais"}
            </summary>
            <div>
              {renderFields(fields.filter(field => !generalKeys.has(field.key)))}
              <div className="staff-tournament-options">
                <label className="review-check">
                  <input
                    type="checkbox"
                    checked={internal}
                    onChange={e => setInternal(e.target.checked)}
                  />{" "}
                  {en ? "Internal tournament" : "Torneio interno"}
                </label>

                <label className="review-check">
                  <input
                    type="checkbox"
                    checked={closed}
                    onChange={e => setClosed(e.target.checked)}
                  />{" "}
                  {en ? "Registration closed" : "Inscrições encerradas"}
                </label>

                <label className="review-check">
                  <input
                    type="checkbox"
                    checked={refundsAllowed}
                    disabled={!event}
                    onChange={e => setRefundsAllowed(e.target.checked)}
                  />{" "}
                  {en
                    ? "Allow refunds under the cancellation policy"
                    : "Permitir reembolsos conforme a política de cancelamento"}
                </label>
              </div>
            </div>
          </details> */}
        </>
      ) : (
        <>
          {renderFields(fields)}

          <div className="staff-bracket-edit">
            <StaffBracketSettings
              value={bracketSettings}
              onChange={setBracketSettings}
              language={language}
              disabled={pending}
            />
          </div>

          <div className="staff-tournament-options">
            <label className="review-check">
              <input
                type="checkbox"
                checked={internal}
                onChange={e => setInternal(e.target.checked)}
              />{" "}
              {en ? "Internal tournament" : "Torneio interno"}
            </label>

            <label className="review-check">
              <input
                type="checkbox"
                checked={closed}
                onChange={e => setClosed(e.target.checked)}
              />{" "}
              {en ? "Registration closed" : "Inscrições encerradas"}
            </label>

            <label className="review-check">
              <input
                type="checkbox"
                checked={refundsAllowed}
                disabled={!event}
                onChange={e => setRefundsAllowed(e.target.checked)}
              />{" "}
              {en
                ? "Allow refunds under the cancellation policy"
                : "Permitir reembolsos conforme a política de cancelamento"}
            </label>
          </div>
        </>
      )}

      {!event && (
        <section aria-label={en ? "Registration products" : "Produtos de inscrição"}>
          {products.isLoading && (
            <p role="status">
              {en ? "Loading products..." : "Carregando produtos..."}
            </p>
          )}

          {products.isError && (
            <p role="alert">
              {en
                ? "Could not load products."
                : "Não foi possível carregar os produtos."}{" "}
              <button type="button" onClick={() => void products.refetch()}>
                {en ? "Try again" : "Tentar novamente"}
              </button>
            </p>
          )}

          <TournamentProductSelection
            products={products.data ?? []}
            selection={selection}
            onChange={setSelection}
            language={language}
          />

          {productError && (
            <p role="alert">
              {en
                ? "Enter a name, description and valid BRL price for each product."
                : "Informe nome, descrição e preço em BRL válido para cada produto."}
            </p>
          )}
        </section>
      )}

      {error != null && (
        <div role="alert" className="tournament-save-notice tournament-save-notice-error">
          <span aria-hidden="true" className="tournament-save-notice-icon">!</span>
          <span>{saveErrorMessage(error, en)}{" "}
          {!event &&
            error instanceof StaffTournamentError &&
            (error.status === 404 || error.status === 409) && (
              <button type="button" onClick={() => void products.refetch()}>
                {en ? "Refresh products" : "Atualizar produtos"}
              </button>
            )}</span>
          <button type="button" className="tournament-save-notice-dismiss" onClick={() => setError(null)} aria-label={en ? "Dismiss notification" : "Dispensar notificação"}>×</button>
        </div>
      )}

      {saved && (
        <div role="status" className="tournament-save-notice tournament-save-notice-success">
          <span aria-hidden="true" className="tournament-save-notice-icon">✓</span>
          <span>{en ? "Tournament changes saved." : "Alterações do torneio salvas."}</span>
          <button type="button" className="tournament-save-notice-dismiss" onClick={() => setSaved(false)} aria-label={en ? "Dismiss notification" : "Dispensar notificação"}>×</button>
        </div>
      )}

      <p>
        <button
          className="staff-primary-button"
          disabled={pending || Boolean(bracketError) || unsupportedScoring}
          title={unsupportedScoring ? UNSUPPORTED_SCORING_MESSAGE : undefined}
        >
          {pending
            ? (en ? "Saving..." : "Salvando...")
            : (en ? "Save tournament" : "Salvar torneio")}
        </button>
      </p>
    </form>
  );
}
