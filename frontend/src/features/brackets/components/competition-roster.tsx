import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Competition } from "@/features/brackets/api/competition";
import { CompetitorImport } from "@/features/brackets/components/competitor-import";
import type { Act } from "@/features/brackets/utils/competition-view";

export function CompetitionRoster({
  id,
  admin,
  data,
  act,
  busy,
}: {
  id: number;
  admin: string;
  data: Competition;
  act: Act;
  busy: boolean;
}) {
  const { t: tr } = useTranslation("competition");
  const { state } = data;
  const [participantFilter, setParticipantFilter] = useState("");
  const last = state.qualification.at(-1);
  const people = [...state.participants]
    .filter(p => `${p.name} ${p.club}`.toLocaleLowerCase("pt-BR")
      .includes(participantFilter.trim().toLocaleLowerCase("pt-BR")))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const run = (body: Record<string, unknown>) => void act(body).catch(() => {});

  return (
    <section className="bc-panel">
      <div className="bc-row">
        <h3>{tr("participants")} · {state.participants.length}</h3>
        <span className="bc-chip">{state.qualification.length ? tr("rosterStarted") : tr("preparation")}</span>
      </div>
      {!state.completed && (
        <CompetitorImport discipline={data.discipline} id={id} admin={admin} participants={state.participants} busy={busy} act={act} />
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
                onClick={() => run({ action: "active", participant_id: p.id, active: !p.active })}>
                {p.active ? tr("deactivate") : tr("reactivate")}
              </button>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
