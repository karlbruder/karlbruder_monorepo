import { useId, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { competitionErrorKey } from "@/features/brackets/utils/competition-errors";
import { EditDialog } from "@/components/edit-dialog";
import { CompetitionRequestError, type CompetitionArena, type Match, type Round } from "@/features/brackets/api/competition";
import "@/features/brackets/styles/round-arenas.css";

const arenaErrorKeys: Record<string, "arenaSelectionConflict" | "invalidArenaSelection" | "arenasNotConfigured" | "invalidArenaCount"> = {
  arena_selection_conflict: "arenaSelectionConflict",
  invalid_arena_selection: "invalidArenaSelection",
  arenas_not_configured: "arenasNotConfigured",
  invalid_arena_count: "invalidArenaCount",
};

export function ArenaGenerationDialog({
  title,
  arenas,
  initialArenaNumbers,
  matchCount,
  batch,
  busy,
  onClose,
  onConfirm,
}: {
  title: string;
  arenas: CompetitionArena[];
  initialArenaNumbers: number[];
  matchCount?: number;
  batch?: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (arenaNumbers: number[]) => Promise<void>;
}) {
  const { t } = useTranslation("competition");
  const { t: tCommon } = useTranslation("common");
  const { t: tErrors } = useTranslation("competitionErrors");
  const [numbers, setNumbers] = useState(() => initialArenaNumbers.filter(number => arenas.some(arena => arena.number === number)));
  const [error, setError] = useState<unknown>(null);
  const inFlight = useRef(false);
  const selected = arenas.filter(arena => numbers.includes(arena.number));
  const count = selected.length;
  const low = matchCount === undefined || !count ? null : Math.floor(matchCount / count);
  const high = matchCount === undefined || !count ? null : Math.ceil(matchCount / count);
  const missingSchools = selected.filter(arena => !arena.school?.trim()).length;

  async function confirm() {
    if (busy || inFlight.current || count < 1 || count > arenas.length) return;
    inFlight.current = true;
    setError(null);
    try {
      await onConfirm(selected.map(arena => arena.number));
    } catch (e) {
      setError(e);
    } finally {
      inFlight.current = false;
    }
  }

  const errorCode = error instanceof CompetitionRequestError ? error.code ?? "" : "";
  const arenaErrorKey = arenaErrorKeys[errorCode];
  const errorMessage = arenaErrorKey ? t(arenaErrorKey) : tErrors(competitionErrorKey(error));

  return (
    <EditDialog title={title} closeLabel={tCommon("close")} busy={busy} onClose={onClose}>
      <div className="bc-arena-generation">
        <p className="bc-muted">
          {t("chooseArenasHelp")}
        </p>

        <div className="bc-arena-selection">
          <div className="bc-arena-count"><strong>{t("selectedArenas")}</strong><span>{count} {count === 1 ? "arena" : "arenas"}</span><small>{t("ofPrefix")}{arenas.length} {t("configuredArena", { count: arenas.length })}</small></div>
          <div className="bc-arena-estimate">
            <small>{matchCount === undefined ? t("distribution") : t("matchesPerArena")}</small>
            <strong>{!count ? "—" : low === null ? t("balanced") : low === high ? low : `${low}–${high}`}</strong>
            <span>{matchCount === undefined ? t("calculatedAfterPairing") : `${matchCount} ${t("match", { count: matchCount })} ${t("perRound")}`}</span>
          </div>
        </div>

        <div className="bc-arena-preview-heading">
          <h3>{t("chooseArenas")}</h3>
          <span className="bc-muted">{selected.length} {tCommon("of")} {arenas.length}</span>
        </div>
        <div className="bc-arena-preview">
          {arenas.map(arena => (
            <label className="bc-arena-preview-card" key={arena.number}>
              <input type="checkbox" checked={numbers.includes(arena.number)} disabled={busy} aria-label={`${t("selectArena")} ${arena.number}`} onChange={event => { const checked = event.target.checked; setNumbers(current => checked ? [...current, arena.number] : current.filter(number => number !== arena.number)); setError(null); }} />
              <span className="bc-arena-index">{arena.number}</span>
              <div>
                <strong>Arena {arena.number}</strong>
                <span>{arena.judge_name?.trim() || t("judgeNotSpecified")}</span>
                <small>{arena.school?.trim() || t("schoolNotSpecifiedArena")}</small>
              </div>
            </label>
          ))}
        </div>
        {!count && <p className="bc-muted">{t("selectAtLeastOneArena")}</p>}
        {missingSchools > 0 && (
          <p className="bc-arena-notice">
            {missingSchools} {t("arenaWithoutJudgeSchool", { count: missingSchools })}. {t("conflictsCannotBeChecked")}
          </p>
        )}
        {matchCount !== undefined && count > matchCount && (
          <p className="bc-muted">{t("someArenasWithoutMatches")}</p>
        )}
        {batch && <p className="bc-muted">{t("arenaSelectionAppliesToStage")}</p>}
        {Boolean(error) && <p role="alert" className="bc-error">{errorMessage}</p>}

        <div className="bc-arena-dialog-actions">
          <button type="button" onClick={onClose} disabled={busy}>{tCommon("cancel")}</button>
          <button type="button" className="bc-primary" disabled={busy || !count} onClick={() => void confirm()}>
            {busy ? t("generating") : t("generateMatches")}
          </button>
        </div>
      </div>
    </EditDialog>
  );
}

export function RoundArenaMatches({
  round,
  staff = false,
  renderMatch,
}: {
  round: Round;
  staff?: boolean;
  renderMatch: (match: Match) => ReactNode;
}) {
  const { t } = useTranslation("competition");
  const [filter, setFilter] = useState("all");
  const filterId = useId();
  const arenas = round.arenas ?? [];
  if (!arenas.length) {
    return <div className="bc-match-grid">
      {round.matches.map(renderMatch)}
    </div>;
  }

  const assigned = new Set(arenas.map(arena => arena.number));
  const unassigned = round.matches.filter(m => !assigned.has(m.arena_number ?? -1));
  const conflicts = round.matches.filter(m => (m.judge_school_conflict_count ?? 0) > 0).length;
  const unknown = round.matches.filter(m => m.judge_or_competitor_school_missing).length;
  const completed = round.matches.filter(m => m.confirmed).length;
  const filterAvailable = (filter === "unassigned" && unassigned.length > 0) ||
    arenas.some(arena => filter === String(arena.number));
  const selectedFilter = filterAvailable ? filter : "all";
  const visible = arenas.filter(arena => selectedFilter === "all" || selectedFilter === String(arena.number));

  return (
    <div className="bc-arena-board">
      <div className="bc-arena-board-heading">
        <div>
          <strong>{arenas.length} {arenas.length === 1 ? "arena" : "arenas"}</strong>
          <small>{t("arenaMatchesCompleted", { completed, total: round.matches.length })}</small>
        </div>
        {arenas.length > 1 && (
          <label htmlFor={filterId}>
            <span className="bc-arena-filter-label">{t("view")}</span>
            <select id={filterId} value={selectedFilter} onChange={event => setFilter(event.target.value)}>
              <option value="all">{t("allArenas")}</option>
              {arenas.map(arena => <option key={arena.number} value={arena.number}>Arena {arena.number}</option>)}
              {!!unassigned.length && <option value="unassigned">{t("unassigned")}</option>}
            </select>
          </label>
        )}
      </div>
      {staff && conflicts === 0 && unknown === 0 && round.matches.length > 0 && (
        <p className="bc-arena-clear">{t("noSchoolConflicts")}</p>
      )}
      {staff && conflicts > 0 && (
        <div role="status" className="bc-arena-notice">
          <strong>{conflicts} {t("schoolConflictMatch", { count: conflicts })}</strong>
          <span>{t("allocationBalanced")}</span>
        </div>
      )}
      {staff && unknown > 0 && (
        <p className="bc-arena-unverified">
          {unknown} {t("unspecifiedSchoolMatch", { count: unknown })}. {t("checkAffiliation")}
        </p>
      )}
      <div className="bc-arena-lanes">
        {visible.map(arena => {
          const matches = round.matches.filter(m => m.arena_number === arena.number);
          const done = matches.filter(m => m.confirmed).length;
          return (
            <section className="bc-arena-lane" key={arena.number} aria-label={`Arena ${arena.number}`}>
              <header className="bc-arena-lane-header">
                <div className="bc-arena-lane-title">
                  <span className="bc-arena-index">{arena.number}</span>
                  <div>
                    <h4>Arena {arena.number}</h4>
                    {staff && <>
                      <strong>{arena.judge_name?.trim() || t("judgeNotSpecified")}</strong>
                      <small>{arena.school?.trim() || t("schoolNotSpecifiedArena")}</small>
                    </>}
                  </div>
                </div>
                <span className="bc-arena-lane-count">{done}/{matches.length}</span>
              </header>
              <progress className="bc-arena-progress" value={done} max={Math.max(1, matches.length)}
                aria-label={t("arenaRoundProgress", { arena: arena.number, done, total: matches.length })} />
              <div className="bc-arena-queue">
                {matches.length === 0 && <p className="bc-arena-empty">{t("noMatchesInArena")}</p>}
                {matches.map((match, index) => (
                  <div key={match.id} className="bc-arena-queue-item">
                    <div className="bc-arena-match-meta">
                      <small>{t("matchLabel")} {index + 1}</small>
                      {staff && (match.judge_school_conflict_count ?? 0) > 0
                        ? <span className="bc-arena-conflict">{t("schoolConflict")}</span>
                        : staff && match.judge_or_competitor_school_missing
                          ? <span className="bc-arena-unverified">{t("schoolNotSpecifiedArena")}</span>
                          : null}
                    </div>
                    {renderMatch(match)}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {(selectedFilter === "all" || selectedFilter === "unassigned") && unassigned.length > 0 && (
          <section className="bc-arena-lane" aria-label={t("unassigned")}>
            <header className="bc-arena-lane-header"><h4>{t("unassigned")}</h4></header>
            <div className="bc-arena-queue">{unassigned.map(renderMatch)}</div>
          </section>
        )}
      </div>
    </div>
  );
}
