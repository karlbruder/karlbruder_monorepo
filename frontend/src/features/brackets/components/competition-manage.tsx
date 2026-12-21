import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { isPairingAuthorizationRequired, type Competition, type Phase } from "@/features/brackets/api/competition";
import { PairingAudit, SwissPairingEditor } from "@/features/brackets/components/swiss-pairing-editor";
import { CompetitorImport } from "@/features/brackets/components/competitor-import";
import { RoundCountSettings } from "@/features/brackets/components/round-count-settings";
import { ArenaGenerationDialog, RoundArenaMatches } from "@/features/brackets/components/round-arenas";
import { MatchCard } from "@/features/brackets/components/match-card";
import { phaseLabel, type Act, type Selection } from "@/features/brackets/utils/competition-view";

type GenerationRequest = {
  title: string;
  body: Record<string, unknown>;
  matchCount?: number;
  batch?: boolean;
};

export function CompetitionManage({
  id, admin, data, act, busy, openMatch,
}: {
  id: number;
  admin: string;
  data: Competition;
  act: Act;
  busy: boolean;
  openMatch: (s: Selection) => void;
}) {
  const { t: tr } = useTranslation("competition");
  const { t: tErrors } = useTranslation("competitionErrors");
  const { state } = data;
  const [dirtyRevision, setDirtyRevision] = useState<number | null>(null);
  const [blockedRevision, setBlockedRevision] = useState<number | null>(null);
  const [rematchAuthorized, setRematchAuthorized] = useState(false);
  const [participantFilter, setParticipantFilter] = useState("");
  const [generation, setGeneration] = useState<GenerationRequest | null>(null);
  const [publishError, setPublishError] = useState<{ key: string; error: unknown } | null>(null);
  const [roundCountDirty, setRoundCountDirty] = useState(false);
  const arenas = data.available_arenas ?? [];
  const names = Object.fromEntries(state.participants.map(p => [p.id, p.name]));
  const clubs = Object.fromEntries(state.participants.map(p => [p.id, p.club]));
  const last = state.qualification.at(-1);
  const activeCount = state.participants.filter(p => p.active).length;

  const people = [...state.participants]
    .filter(p => `${p.name} ${p.club}`.toLocaleLowerCase("pt-BR")
      .includes(participantFilter.trim().toLocaleLowerCase("pt-BR")))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const run = (body: Record<string, unknown>) => void act(body).catch(() => {});

  async function submitGeneration(request: GenerationRequest, arenaNumbers?: number[]) {
    if (request.body.allow_rematches &&
        (blockedRevision !== data.revision || !rematchAuthorized)) {
      throw new Error("reauthorizeRoundException");
    }
    try {
      await act({
        ...request.body,
        ...(arenaNumbers === undefined ? {} : { arena_numbers: arenaNumbers }),
      });
      setGeneration(null);
      setBlockedRevision(null);
      setRematchAuthorized(false);
    } catch (error) {
      if (isPairingAuthorizationRequired(error)) {
        setGeneration(null);
        setBlockedRevision(data.revision);
        setRematchAuthorized(false);
      } else {
        throw error;
      }
    }
  }

  function requestGeneration(request: GenerationRequest) {
    if (arenas.length) {
      setGeneration(request);
    } else {
      void submitGeneration(request).catch(() => {});
    }
  }

  function generate(allowRematches = false) {
    requestGeneration({
      title: tr("generateRound", { number: state.qualification.length + 1 }),
      body: { action: "generate_round", allow_rematches: allowRematches },
      matchCount: Math.floor(activeCount / 2),
    });
  }

  const qualificationConfigured = data.qualification_format !== "none";
  const finalsConfigured = data.finals_format !== "none";
  const qualifyingClosed = !!state.round_count &&
    (state.qualification.length === state.round_count || !!state.qualification_early_finish) &&
    state.qualification.every(r => r.closed);
  const finalsClosed = !!state.finals.length && state.finals.every(r => r.closed);
  const canGenerateFinals = finalsConfigured && !state.finals.length && (
    qualificationConfigured ? qualifyingClosed : activeCount >= 4
  );
  const canPublishResults = !state.completed && (
    finalsConfigured ? finalsClosed : qualifyingClosed
  );

  return (
    <div className="bc-stack">
      <div className="bc-row">
        <h2>{tr("competitionOperations")}</h2>
        <Link to={`/staff/tournaments/${id}`}>{tr("editInformationAndDocuments")}</Link>
      </div>

      <section className="bc-panel">
        <div className="bc-row">
          <h3>{tr("participants")} · {state.participants.length}</h3>
          <span className="bc-chip">{state.qualification.length ? tr("rosterStarted") : tr("preparation")}</span>
        </div>
        {!state.completed && (
          <CompetitorImport id={id} admin={admin} participants={state.participants} busy={busy} act={act} />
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
                <div><strong>{p.name}</strong><small>{p.club || tr("clubNotSpecified")}</small></div>
                <button disabled={busy || state.completed || !!state.finals.length || !!last && !last.closed}
                  onClick={() => run({ action: "active", participant_id: p.id, active: !p.active })}>
                  {p.active ? tr("deactivate") : tr("reactivate")}
                </button>
              </div>
            ))}
          </div>
        </details>
      </section>

      <section className="bc-panel">
        <h3>{tr("roundsAndPublication")}</h3>
        {qualificationConfigured && !state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
          <RoundCountSettings roundCount={state.round_count} configuredRoundCount={state.configured_round_count} busy={busy || !!last && !last.closed} act={act} completedRounds={state.qualification.length} onDraftChange={setRoundCountDirty} />
        )}
        {last && !last.closed && <p className="bc-muted">{tr("roundMustCloseBeforeChanges")}</p>}
        {roundCountDirty && <p className="bc-muted">{tr("unsavedChangesBlockGeneration")}</p>}
        <p className="bc-muted">
          {tr("qualificationProgress", { done: state.qualification.length, total: state.round_count ?? "—" })}
          {state.qualification_early_finish ? tr("qualificationEndedEarly") : tr("theCountCanBeChangedBetweenRounds")}
          {tr("finalFormatDescription")}
        </p>
        <div className="bc-arena-operation">
          <div>
            <strong>{arenas.length ? `${arenas.length} ${tr("configuredArena", { count: arenas.length })}` : tr("noArenasConfigured")}</strong>
            <small>{arenas.length
              ? tr("chooseArenasWhenGeneratingMatches")
              : tr("roundsWithoutArenaNotice")}</small>
          </div>
          <Link to={`/staff/tournaments/${id}`}>{arenas.length ? tr("editArenas") : tr("configureArenas")} →</Link>
        </div>
        <div className="bc-actions">
          {qualificationConfigured && <button className="bc-primary"
            disabled={busy || roundCountDirty || state.completed || !!state.qualification_early_finish || !!last && !last.closed ||
              !!state.round_count && state.qualification.length >= state.round_count ||
              activeCount < (state.qualification.length ? 2 : finalsConfigured ? 4 : 2)}
            onClick={() => generate()}>{tr("generateNextRound")}</button>}
          {qualificationConfigured && !!state.qualification.length && !qualifyingClosed && !state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
            <button type="button" disabled={busy || roundCountDirty || !last?.closed}
              onClick={() => {
                if (window.confirm(tr("confirmEarlyQualificationEnd"))) {
                  run({ action: "finish_qualification_early", confirm_early_finish: true });
                }
              }}>{tr("endQualificationEarly")}</button>
          )}
          {finalsConfigured && <button disabled={busy || roundCountDirty || !canGenerateFinals}
            onClick={() => requestGeneration({
              title: tr("generateFinals"), body: { action: "generate_finals" }, matchCount: 2, batch: true,
            })}>{tr("generateFinals")}</button>}
          {qualificationConfigured && <button disabled={busy || roundCountDirty || !!state.qualification_ties.length || !!state.finals.length || !qualifyingClosed}
            onClick={() => requestGeneration({
              title: tr("generateQualificationTieBreak"), body: { action: "generate_ties", phase: "qualification" }, batch: true,
            })}>{tr("generateQualificationTieBreak")}</button>}
          {finalsConfigured && <button disabled={busy || !!state.final_ties.length || !finalsClosed}
            onClick={() => requestGeneration({
              title: tr("generateFinalTieBreak"), body: { action: "generate_ties", phase: "finals" }, batch: true,
            })}>{tr("generateFinalTieBreak")}</button>}
          <button disabled={busy || !canPublishResults}
            onClick={() => run({ action: "publish_results" })}>{tr("publishFinalStandings")}</button>
        </div>

        {blockedRevision === data.revision && (
          <div className="bc-swiss-warning">
            <strong>{tr("pairingWithoutRematchesUnavailable")}</strong>
            <p>{tr("rematchCertificationFailed")}</p>
            <label className="bc-check">
              <input type="checkbox" checked={rematchAuthorized} disabled={busy}
                onChange={e => setRematchAuthorized(e.target.checked)} /> {tr("iAuthorizeTheExceptionForThisRound")}
            </label>
            <button type="button" className="bc-swiss-exception" disabled={busy || !rematchAuthorized}
              onClick={() => generate(true)}>{tr("generateWithExceptionalAuthorization")}</button>
          </div>
        )}

        {(["qualification", "qualification_ties", "finals", "final_ties"] as Phase[]).map(phase =>
          state[phase].map(r => {
            const prior = phase === "qualification" ? undefined : state[phase].filter(previous => previous.number < r.number && !previous.closed).sort((a, b) => a.number - b.number)[0];
            const reason = prior ? tr("closePriorRound", { number: prior.number }) : undefined;
            const roundKey = `${phase}-${r.number}`;
            return (
            <div className="bc-round-admin" key={`${phase}-${r.number}`}>
              <div className="bc-row">
                <h4>{tr(phaseLabel(phase))} · {tr("round")} {r.number}</h4>
                <span className="bc-chip">{r.closed ? tr("closed") : r.published ? tr("published") : tr("draft")}</span>
              </div>
              {r.bye != null && <p>{tr("bye")}: {names[r.bye]}</p>}
              <RoundArenaMatches round={r} staff renderMatch={m => (
                <MatchCard key={m.id} match={m} names={names} clubs={clubs}
                  onClick={() => openMatch({ phase, round: r.number, match: m.id })} />
              )} />
              {phase === "qualification" && <>
                <PairingAudit round={r} />
                {!r.published && !r.closed && (
                  <SwissPairingEditor key={`${r.number}-${data.revision}`} round={r}
                    participants={state.participants} prior={state.qualification.filter(previous => previous.number < r.number)}
                    busy={busy} act={act} onDirtyChange={dirty => setDirtyRevision(dirty ? data.revision : null)} />
                )}
              </>}
              <div className="bc-actions">
                {!r.published && (
                  <div className="bc-publish-control">
                    <span title={reason} tabIndex={reason ? 0 : undefined}>
                      <button disabled={busy || !!reason || phase === "qualification" && dirtyRevision === data.revision}
                        aria-describedby={reason ? `publish-reason-${roundKey}` : undefined}
                        onClick={async () => {
                          if (!window.confirm(tr("confirmNamesAndMatchesPublication"))) return;
                          setPublishError(null);
                          try {
                            await act({ action: "publish_round", phase, round_number: r.number, publication_authorized: true });
                          } catch (error) {
                            setPublishError({ key: roundKey, error });
                          }
                        }}>{tr("publishRound")}</button>
                    </span>
                    {reason && <small id={`publish-reason-${roundKey}`} className="bc-muted">{reason}</small>}
                    {publishError?.key === roundKey && <p role="alert" className="bc-error">{tErrors(competitionErrorKey(publishError.error))}</p>}
                  </div>
                )}
                {!r.closed && (
                  <button disabled={busy || !r.published || !r.matches.every(m => m.confirmed)}
                    onClick={() => run({ action: "close_round", phase, round_number: r.number })}>{tr("closeRound")}</button>
                )}
              </div>
            </div>
          ); })
        )}
      </section>
      {generation && (
        <ArenaGenerationDialog title={generation.title} arenas={arenas}
          initialArenaNumbers={(generation.body.action === "generate_finals" || generation.body.phase === "finals" ? arenas.slice(0, 1) : arenas).map(arena => arena.number)}
          matchCount={generation.matchCount} batch={generation.batch} busy={busy}
          onClose={() => setGeneration(null)}
          onConfirm={arenaNumbers => submitGeneration(generation, arenaNumbers)} />
      )}
    </div>
  );
}
