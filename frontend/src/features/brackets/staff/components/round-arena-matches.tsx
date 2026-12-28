import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Match, Round } from "@/features/brackets/api/schemas";
import { RoundArenaMatches } from "@/features/brackets/components/round-arena-matches";

/** The arena board with judges, arena names and club conflict warnings. */
export function StaffRoundArenaMatches({ round, renderMatch }: { round: Round; renderMatch: (match: Match) => ReactNode }) {
  const { t } = useTranslation("bracket");
  const conflicts = round.matches.filter(m => (m.judge_club_conflict_count ?? 0) > 0).length;
  const unknown = round.matches.filter(m => m.judge_or_competitor_club_missing).length;
  return <RoundArenaMatches
    round={round}
    renderMatch={renderMatch}
    arenaName={arena => arena.name}
    renderArenaHost={arena => <>
      <strong>{arena.judge_name?.trim() || t("judgeNotSpecified")}</strong>
      <small>{arena.club?.trim() || t("clubNotSpecifiedArena")}</small>
    </>}
    renderMatchNote={match => (match.judge_club_conflict_count ?? 0) > 0
      ? <span className="bc-arena-conflict">{t("clubConflict")}</span>
      : match.judge_or_competitor_club_missing
        ? <span className="bc-arena-unverified">{t("clubNotSpecifiedArena")}</span>
        : null}
    summary={<>
      {conflicts === 0 && unknown === 0 && round.matches.length > 0 && (
        <p className="bc-arena-clear">{t("noClubConflicts")}</p>
      )}
      {conflicts > 0 && (
        <div role="status" className="bc-arena-notice">
          <strong>{conflicts} {t("clubConflictMatch", { count: conflicts })}</strong>
          <span>{t("allocationBalanced")}</span>
        </div>
      )}
      {unknown > 0 && (
        <p className="bc-arena-unverified">
          {unknown} {t("unspecifiedClubMatch", { count: unknown })}. {t("checkAffiliation")}
        </p>
      )}
    </>}
  />;
}
