import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Bracket } from "@/features/brackets/api/schemas";
import { CompetitorImport } from "@/features/brackets/staff/components/competitor-import";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";

export function BracketRoster({
  id,
  admin,
  data,
  actions,
  busy,
}: {
  id: number;
  admin: string;
  data: Bracket;
  actions: BracketActions;
  busy: boolean;
}) {
  const { t: tr } = useTranslation("bracket");
  const { state } = data;
  const [participantFilter, setParticipantFilter] = useState("");
  const last = state.qualification.at(-1);
  const people = [...state.participants]
    .filter(p => `${p.name} ${p.club}`.toLocaleLowerCase("pt-BR")
      .includes(participantFilter.trim().toLocaleLowerCase("pt-BR")))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <section className="bc-panel">
      <div className="bc-row">
        <h3>{tr("participants")} · {state.participants.length}</h3>
        <span className="bc-chip">{state.qualification.length ? tr("rosterStarted") : tr("preparation")}</span>
      </div>
      {!state.completed && (
        <CompetitorImport discipline={data.discipline} id={id} admin={admin} participants={state.participants} busy={busy} actions={actions} />
      )}
      <details className="bc-participant-list">
        <summary>{tr("viewParticipants")} ({state.participants.length})</summary>
        <div className="bc-participant-filter">
          <input type="search" aria-label={tr("searchParticipantOrClub")}
            placeholder={tr("participantSearchPlaceholder")} value={participantFilter}
            onChange={e => setParticipantFilter(e.target.value)} />
        </div>
        <div className="bc-participant-scroll">
          {!people.length && <p className="bc-muted">
            {state.participants.length ? tr("noParticipantsFound") : tr("noParticipantsAdded")}
          </p>}
          {people.map(p => (
            <div className="bc-person" key={p.id}>
              <div><strong>{p.name}</strong><small>{p.club || tr("clubNotSpecified")}{p.disqualified ? ` · ${tr("disqualified")}` : ""}</small></div>
              <button disabled={busy || state.completed || !!state.finals.length || !!last && !last.closed}
                onClick={() => void actions.setCompetitorActive(p.id, !p.active).catch(() => {})}>
                {p.active ? tr("deactivate") : tr("reactivate")}
              </button>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
