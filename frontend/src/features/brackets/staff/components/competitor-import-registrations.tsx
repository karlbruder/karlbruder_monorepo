import { useTranslation } from "react-i18next";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import type { Participant } from "@/features/brackets/api/schemas";
import type { Registration } from "@/features/brackets/staff/api/schemas";

type EventGroup = {
  name: string;
  passes: Map<number, { name: string; count: number }>;
};

export function CompetitorImportRegistrations({
  participants,
  registrations,
  pending,
  error,
  fetching,
  disabled,
  ready,
  passIds,
  selected,
  onTogglePass,
  onSelectedChange,
  onRetry,
  onImport,
}: {
  participants: Participant[];
  registrations: Registration[];
  pending: boolean;
  error: unknown;
  fetching: boolean;
  disabled: boolean;
  ready: boolean;
  passIds: number[];
  selected: number[];
  onTogglePass: (passId: number, checked: boolean) => void;
  onSelectedChange: (ids: number[]) => void;
  onRetry: () => void;
  onImport: (registrationIds: number[]) => void;
}) {
  const { t } = useTranslation("bracket");
  const { t: tCommon } = useTranslation("common");
  const { t: tErrors } = useTranslation("bracketErrors");
  const linked = new Set(participants.map(person => person.registration_id));
  const isLinked = (regId: number) => linked.has(regId);
  const events = new Map<number, EventGroup>();
  for (const reg of registrations) {
    let event = events.get(reg.source_tournament_id);
    if (!event) {
      event = { name: reg.source_tournament_name, passes: new Map() };
      events.set(reg.source_tournament_id, event);
    }
    let pass = event.passes.get(reg.pass_id);
    if (!pass) {
      pass = { name: reg.pass_name, count: 0 };
      event.passes.set(reg.pass_id, pass);
    }
    if (!isLinked(reg.id)) pass.count += 1;
  }
  const groups = Array.from(events.entries())
    .sort((a, b) => a[1].name.localeCompare(b[1].name, "pt-BR") || a[0] - b[0]);
  const available = registrations.filter(reg => passIds.includes(reg.pass_id) && !isLinked(reg.id));
  const chosen = available.filter(reg => selected.includes(reg.id)).map(reg => reg.id);

  function registrationStatusLabel(status: string) {
    if (status === "confirmed") return tCommon("confirmedRegistration");
    if (status === "awaiting_payment") return tCommon("awaitingPayment");
    if (status === "awaiting_payment_confirmation") return t("awaitingPaymentConfirmation");
    if (status === "waitlist") return tCommon("waitlist");
    return t("unknownStatus");
  }

  return (
    <div className="bc-import-body">
      <h4>{t("selectCompetitorPasses")}</h4>
      {pending && <p role="status">{t("loadingRegistrations")}</p>}
      {Boolean(error) && (
        <div className="bc-stack" role="alert">
          <p>{tErrors(bracketErrorKey(error))}</p>
          <button type="button" disabled={disabled} onClick={onRetry}>
            {t("tryAgain")}
          </button>
        </div>
      )}
      {!pending && !error && !groups.length && <p className="bc-empty">{t("noConfirmedRegistrations")}</p>}
      {groups.map(([eventId, event]) => (
        <section className="bc-import-event" key={eventId} aria-label={event.name}>
          {groups.length > 1 && (
            <h5 className="bc-import-event-name">
              {event.name}
              {groups.some(([otherId, other]) => otherId !== eventId && other.name === event.name)
                && <small> · #{eventId}</small>}
            </h5>
          )}
          <div className="bc-import-passes">
            {Array.from(event.passes.entries())
              .sort((a, b) => a[1].name.localeCompare(b[1].name, "pt-BR"))
              .map(([passId, pass]) => (
                <label key={passId} className="bc-check bc-import-pass">
                  <input
                    type="checkbox"
                    checked={passIds.includes(passId)}
                    disabled={disabled}
                    onChange={event => onTogglePass(passId, event.target.checked)}
                  />
                  <span className="bc-import-pass-name">{pass.name}</span>
                  <small className="bc-import-pass-count">{pass.count} {t("available")}</small>
                </label>
              ))}
          </div>
        </section>
      ))}
      {passIds.length > 0 && (
        <>
          <div className="bc-row">
            <h4>{t("availableRegistrations")} ({available.length})</h4>
            <button type="button" disabled={disabled || !available.length}
              onClick={() => onSelectedChange(chosen.length === available.length ? [] : available.map(reg => reg.id))}>
              {available.length > 0 && chosen.length === available.length ? t("deselectAll") : t("selectAll")}
            </button>
          </div>
          <div className="bc-import-preview bc-participant-scroll">
            {!available.length && <p className="bc-muted">{t("noRegistrationsForPasses")}</p>}
            {available.map(reg => (
              <label className="bc-check bc-import-person" key={reg.id}>
                <input type="checkbox" checked={chosen.includes(reg.id)} disabled={disabled}
                  onChange={event => onSelectedChange(event.target.checked
                    ? [...new Set([...selected, reg.id])] : selected.filter(value => value !== reg.id))} />
                <span className="bc-import-person-info">
                  <strong>{reg.name}</strong>
                  <small>{reg.club || t("clubNotSpecified")} · {reg.pass_name} · {reg.source_tournament_name}</small>
                </span>
                <span className={`bc-import-status ${reg.registration_status === "confirmed" ? "bc-import-status-confirmed" : ""}`}>
                  {registrationStatusLabel(reg.registration_status)}
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      <div className="bc-import-actions">
        <button type="button" className="bc-primary" disabled={!ready || !chosen.length || Boolean(error) || fetching}
          onClick={() => onImport(chosen)}>
          {t("importSelected")} ({chosen.length})
        </button>
      </div>
    </div>
  );
}
