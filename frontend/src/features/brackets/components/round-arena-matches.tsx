import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { type Match, type Round } from "@/features/brackets/api/competition";
import "@/features/brackets/styles/round-arenas.css";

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
  const conflicts = round.matches.filter(m => (m.judge_club_conflict_count ?? 0) > 0).length;
  const unknown = round.matches.filter(m => m.judge_or_competitor_club_missing).length;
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
              {arenas.map(arena => <option key={arena.number} value={arena.number}>Arena {arena.number}{staff && arena.name && ` · ${arena.name}`}</option>)}
              {!!unassigned.length && <option value="unassigned">{t("unassigned")}</option>}
            </select>
          </label>
        )}
      </div>
      {staff && conflicts === 0 && unknown === 0 && round.matches.length > 0 && (
        <p className="bc-arena-clear">{t("noClubConflicts")}</p>
      )}
      {staff && conflicts > 0 && (
        <div role="status" className="bc-arena-notice">
          <strong>{conflicts} {t("clubConflictMatch", { count: conflicts })}</strong>
          <span>{t("allocationBalanced")}</span>
        </div>
      )}
      {staff && unknown > 0 && (
        <p className="bc-arena-unverified">
          {unknown} {t("unspecifiedClubMatch", { count: unknown })}. {t("checkAffiliation")}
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
                    <h4>Arena {arena.number}{staff && arena.name && ` · ${arena.name}`}</h4>
                    {staff && <>
                      <strong>{arena.judge_name?.trim() || t("judgeNotSpecified")}</strong>
                      <small>{arena.club?.trim() || t("clubNotSpecifiedArena")}</small>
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
                      {staff && (match.judge_club_conflict_count ?? 0) > 0
                        ? <span className="bc-arena-conflict">{t("clubConflict")}</span>
                        : staff && match.judge_or_competitor_club_missing
                          ? <span className="bc-arena-unverified">{t("clubNotSpecifiedArena")}</span>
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
