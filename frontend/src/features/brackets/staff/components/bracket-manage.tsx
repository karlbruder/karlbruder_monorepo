import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { BracketRequestError } from "@/features/brackets/api/request";
import { isPairingAuthorizationRequired } from "@/features/brackets/staff/api/request";
import type { Bracket, Phase } from "@/features/brackets/api/schemas";
import { PairingAudit, SwissPairingEditor } from "@/features/brackets/staff/components/swiss-pairing-editor";
import { BracketRoster } from "@/features/brackets/staff/components/bracket-roster";
import { RoundCountSettings } from "@/features/brackets/staff/components/round-count-settings";
import { ArenaGenerationDialog } from "@/features/brackets/staff/components/arena-generation-dialog";
import { StaffRoundArenaMatches } from "@/features/brackets/staff/components/round-arena-matches";
import { MatchCard } from "@/features/brackets/components/match-card";
import { OutsideMatchPenalties } from "@/features/brackets/staff/components/outside-match-penalties";
import { RemainingOrderPanel } from "@/features/brackets/staff/components/remaining-order-panel";
import type { ArenaSelection } from "@/features/brackets/staff/api/schemas";
import type { PenaltyActions } from "@/features/brackets/staff/types/penalty-actions";
import type { BracketActions } from "@/features/brackets/staff/hooks/use-staff-bracket";
import { phaseLabel, type Selection } from "@/features/brackets/utils/bracket-view";
import { routes } from "@/routes";

type GenerationRequest = {
  title: string;
  phase: "qualification" | "finals" | "final_ties" | "tag_ties";
  allowRematches?: boolean;
  create: (arenas: ArenaSelection) => Promise<unknown>;
  matchCount?: number;
  batch?: boolean;
};

const REMAINING_ORDER_ERRORS = new Set([
  "The qualification cut is still tied. Staff must record the remaining order.",
  "The tie-break ended in a tie. Staff must record the remaining order.",
  "Promoted places are tied. Staff must record the remaining order.",
]);

export function BracketManage({
  id, admin, data, actions, busy, openMatch, penaltyActions, penaltyBusy = false,
}: {
  id: number;
  admin: string;
  data: Bracket;
  actions: BracketActions;
  busy: boolean;
  openMatch: (s: Selection) => void;
  penaltyActions: PenaltyActions;
  penaltyBusy?: boolean;
}) {
  const { t: tr } = useTranslation("bracket");
  const { t: tErrors } = useTranslation("bracketErrors");
  const { state } = data;
  const [dirtyRevision, setDirtyRevision] = useState<number | null>(null);
  const [blockedRevision, setBlockedRevision] = useState<number | null>(null);
  const [rematchAuthorized, setRematchAuthorized] = useState(false);
  const [generation, setGeneration] = useState<GenerationRequest | null>(null);
  const [publishError, setPublishError] = useState<{ key: string; error: unknown } | null>(null);
  const [roundCountDirty, setRoundCountDirty] = useState(false);
  const [remainingAction, setRemainingAction] = useState<"generate_finals" | "publish_results" | null>(null);
  const [manualTieId, setManualTieId] = useState<number | null>(null);
  const arenas = data.available_arenas ?? [];
  const names = Object.fromEntries(state.participants.map(p => [p.id, p.name]));
  const clubs = Object.fromEntries(state.participants.map(p => [p.id, p.club]));
  const last = state.qualification.at(-1);
  const activeCount = state.participants.filter(p => p.active && !p.disqualified).length;
  const pending = busy || penaltyBusy;
  const penalties = state.penalties ?? [];
  const tagTies = state.tag_ties ?? [];
  const manualOptions = data.manual_tie_options ?? [];
  const selectedTie = manualOptions.find(item => item.id === manualTieId);

  const run = (change: Promise<unknown>) => void change.catch(() => {});
  const needsRemainingOrder = (error: unknown) =>
    error instanceof BracketRequestError && !!error.code && REMAINING_ORDER_ERRORS.has(error.code);

  async function submitGeneration(request: GenerationRequest, arenaNumbers?: number[]) {
    if (request.allowRematches &&
        (blockedRevision !== data.revision || !rematchAuthorized)) {
      throw new Error("reauthorizeRoundException");
    }
    try {
      await request.create(arenaNumbers === undefined ? {} : { arena_numbers: arenaNumbers });
      setGeneration(null);
      setBlockedRevision(null);
      setRematchAuthorized(false);
    } catch (error) {
      if (isPairingAuthorizationRequired(error)) {
        setGeneration(null);
        setBlockedRevision(data.revision);
        setRematchAuthorized(false);
      } else if (needsRemainingOrder(error) && request.phase === "finals") {
        setGeneration(null);
        setRemainingAction("generate_finals");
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
      phase: "qualification",
      allowRematches,
      create: arenaBody => actions.generateRound({ ...arenaBody, allow_rematches: allowRematches }),
      matchCount: Math.floor(activeCount / 2),
    });
  }

  const qualificationConfigured = data.qualification_format !== "none";
  const finalsConfigured = data.finals_format !== "none";
  const qualifyingClosed = !!state.qualification_round_count &&
    (state.qualification.length === state.qualification_round_count || !!state.qualification_early_finish) &&
    state.qualification.every(r => r.closed);
  const finalsClosed = !!state.finals.length && state.finals.every(r => r.closed);
  const canGenerateFinals = finalsConfigured && !state.finals.length && (
    qualificationConfigured ? qualifyingClosed : activeCount >= 4
  );
  const canPublishResults = !state.completed && (
    finalsConfigured ? finalsClosed : qualifyingClosed
  );
  const remainingRows = remainingAction === "publish_results" && finalsConfigured
    ? [
        ...data.final_standings,
        ...data.standings.filter(row => data.promotion_tied_ids?.includes(row.id)),
      ]
    : data.standings;

  return (
    <div className="bc-stack">
      <div className="bc-row">
        <h2>{tr("bracketOperations")}</h2>
        <Link to={routes.staffTournamentHref(id)}>{tr("editInformationAndDocuments")}</Link>
      </div>

      <BracketRoster id={id} admin={admin} data={data} actions={actions} busy={pending} />

      <OutsideMatchPenalties data={data} busy={pending} penaltyActions={penaltyActions} />

      {selectedTie && <RemainingOrderPanel
        key={selectedTie.id}
        title={tr("resolveTieManually")}
        rows={selectedTie.competitor_ids.map(competitorId => [...data.standings, ...data.final_standings].find(row => row.id === competitorId)).filter((row): row is NonNullable<typeof row> => !!row)}
        busy={pending}
        onCancel={() => setManualTieId(null)}
        onSubmit={resolvedIds => {
          if (!window.confirm(tr("confirmManualTieResolution"))) return;
          void actions.resolveTieBreak(selectedTie.id, resolvedIds).then(() => setManualTieId(null)).catch(() => {});
        }}
      />}

      {remainingAction && (
        <RemainingOrderPanel
          title={remainingAction === "generate_finals" ? tr("recordQualificationCutOrder") : tr("recordRemainingAwardOrder")}
          rows={remainingRows}
          busy={pending}
          onSubmit={resolvedIds => {
            const action = remainingAction;
            setRemainingAction(null);
            if (action === "generate_finals") {
              requestGeneration({
                title: tr("generateFinals"),
                phase: "finals",
                create: arenaBody => actions.generateFinals({ ...arenaBody, resolved_ids: resolvedIds }),
                matchCount: 2,
                batch: true,
              });
              return;
            }
            run(actions.publishResults(resolvedIds));
          }}
        />
      )}

      <section className="bc-panel">
        <h3>{tr("roundsAndPublication")}</h3>
        {qualificationConfigured && !state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
          <RoundCountSettings roundCount={state.qualification_round_count} configuredRoundCount={state.configured_round_count} busy={busy || !!last && !last.closed} setRoundCount={actions.setRoundCount} completedRounds={state.qualification.length} onDraftChange={setRoundCountDirty} />
        )}
        {last && !last.closed && <p className="bc-muted">{tr("roundMustCloseBeforeChanges")}</p>}
        {roundCountDirty && <p className="bc-muted">{tr("unsavedChangesBlockGeneration")}</p>}
        <p className="bc-muted">
          {tr("qualificationProgress", { done: state.qualification.length, total: state.qualification_round_count ?? "—" })}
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
          <Link to={routes.staffTournamentHref(id)}>{arenas.length ? tr("editArenas") : tr("configureArenas")} →</Link>
        </div>
        <div className="bc-actions">
          {qualificationConfigured && <button className="bc-primary"
            disabled={busy || roundCountDirty || !state.qualification_round_count || state.completed || !!state.qualification_early_finish || !!last && !last.closed ||
              !!state.qualification_round_count && state.qualification.length >= state.qualification_round_count ||
              activeCount < (state.qualification.length ? 2 : finalsConfigured ? 4 : 2)}
            onClick={() => generate()}>{tr("generateNextRound")}</button>}
          {qualificationConfigured && !!state.qualification.length && !qualifyingClosed && !state.finals.length && !state.qualification_ties.length && !state.qualification_early_finish && (
            <button type="button" disabled={busy || roundCountDirty || !last?.closed}
              onClick={() => {
                if (window.confirm(tr("confirmEarlyQualificationEnd"))) {
                  run(actions.finishQualification());
                }
              }}>{tr("endQualificationEarly")}</button>
          )}
          {finalsConfigured && <button disabled={pending || roundCountDirty || !canGenerateFinals}
            onClick={() => requestGeneration({
              title: tr("generateFinals"), phase: "finals", create: actions.generateFinals, matchCount: 2, batch: true,
            })}>{tr("generateFinals")}</button>}
          {qualificationConfigured && <button disabled={pending || !qualifyingClosed || !(data.tie_break_can_generate?.tag_ties ?? !tagTies.length)}
            onClick={() => requestGeneration({
              title: tr("generateTagTieBreak"), phase: "tag_ties", batch: true,
              create: arenaBody => actions.generateTieBreaks({ ...arenaBody, phase: "tag_ties" }),
            })}>{tr("generateTagTieBreak")}</button>}
          {finalsConfigured && data.finals_format === "round_robin" && <button disabled={pending || !finalsClosed || !(data.tie_break_can_generate?.final_ties ?? !state.final_ties.length)}
            onClick={() => requestGeneration({
              title: tr("generateFinalTieBreak"), phase: "final_ties", batch: true,
              create: arenaBody => actions.generateTieBreaks({ ...arenaBody, phase: "final_ties" }),
            })}>{tr("generateFinalTieBreak")}</button>}
          {manualOptions.map(option => <button key={option.id} disabled={pending} onClick={() => setManualTieId(option.id)}>{tr("resolveTieManually")}{option.tag ? ` · ${option.tag}` : ` · ${tr(phaseLabel("finals"))}`}: {option.competitor_ids.map(id => names[id]).join(", ")}</button>)}
          <button disabled={pending || !canPublishResults}
            onClick={() => {
              void actions.publishResults().catch(error => {
                if (needsRemainingOrder(error)) setRemainingAction("publish_results");
              });
            }}>{tr("publishFinalStandings")}</button>
          {!!tagTies.length && <button disabled={pending} onClick={() => {
            if (!window.confirm(tr("confirmInvalidatePhase"))) return;
            run(actions.invalidatePhase("tag_ties"));
          }}>{tr("invalidateTagTies")}</button>}
          {!!state.qualification_ties.length && <button disabled={pending} onClick={() => {
            if (!window.confirm(tr("confirmInvalidatePhase"))) return;
            run(actions.invalidatePhase("qualification_ties"));
          }}>{tr("invalidateQualificationTies")}</button>}
          {!!state.finals.length && <button disabled={pending} onClick={() => {
            if (!window.confirm(tr("confirmInvalidatePhase"))) return;
            run(actions.invalidatePhase("finals"));
          }}>{tr("invalidateFinals")}</button>}
          {!!state.final_ties.length && <button disabled={pending} onClick={() => {
            if (!window.confirm(tr("confirmInvalidatePhase"))) return;
            run(actions.invalidatePhase("final_ties"));
          }}>{tr("invalidateFinalTies")}</button>}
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

        {(["qualification", "qualification_ties", "tag_ties", "finals", "final_ties"] as Phase[]).map(phase =>
          (phase === "tag_ties" ? tagTies : state[phase]).map(r => {
            const phaseRounds = phase === "tag_ties" ? tagTies : state[phase];
            const prior = phase === "qualification" ? undefined : phaseRounds.filter(previous => previous.number < r.number && !previous.closed).sort((a, b) => a.number - b.number)[0];
            const reason = prior ? tr("closePriorRound", { number: prior.number }) : undefined;
            const roundKey = `${phase}-${r.number}`;
            return (
            <div className="bc-round-admin" id={`round-${phase}-${r.number}`} key={`${phase}-${r.number}`}>
              <div className="bc-row">
                <h4>{tr(phaseLabel(phase))} · {tr("round")} {r.number}</h4>
                <span className="bc-chip">{r.closed ? tr("closed") : r.published ? tr("published") : tr("draft")}</span>
              </div>
              {r.max_exchanges_per_match != null && <p className="bc-muted">{tr("roundRules", {
                limit: r.max_exchanges_per_match, control: r.control_points, seconds: r.match_time_limit_seconds,
              })}</p>}
              {r.bye != null && <p>{tr("bye")}: {names[r.bye]}</p>}
              <StaffRoundArenaMatches round={r} renderMatch={m => (
                <MatchCard key={m.id} match={m} names={names} clubs={clubs} penalties={penalties}
                  onClick={() => openMatch({ phase, round: r.number, match: m.id })} />
              )} />
              {phase === "qualification" && <>
                <PairingAudit round={r} />
                {!r.published && !r.closed && (
                  <SwissPairingEditor key={`${r.number}-${data.revision}`} round={r}
                    participants={state.participants} prior={state.qualification.filter(previous => previous.number < r.number)}
                    busy={busy} editPairings={actions.editPairings} onDirtyChange={dirty => setDirtyRevision(dirty ? data.revision : null)} />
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
                            await actions.publishRound(r.id);
                          } catch (error) {
                            setPublishError({ key: roundKey, error });
                          }
                        }}>{tr("publishRound")}</button>
                    </span>
                    {reason && <small id={`publish-reason-${roundKey}`} className="bc-muted">{reason}</small>}
                    {publishError?.key === roundKey && <p role="alert" className="bc-error">{tErrors(bracketErrorKey(publishError.error))}</p>}
                  </div>
                )}
                {!r.closed && (
                  <button disabled={busy || !r.published || !r.matches.every(m => m.confirmed)}
                    onClick={() => run(actions.closeRound(r.id))}>{tr("closeRound")}</button>
                )}
              </div>
            </div>
          ); })
        )}
      </section>
      {generation && (
        <ArenaGenerationDialog title={generation.title} arenas={arenas}
          initialArenaNumbers={(generation.phase === "finals" || generation.phase === "final_ties" ? arenas.slice(0, 1) : arenas).map(arena => arena.number)}
          matchCount={generation.matchCount} batch={generation.batch} busy={busy}
          onClose={() => setGeneration(null)}
          onConfirm={arenaNumbers => submitGeneration(generation, arenaNumbers)} />
      )}
    </div>
  );
}
