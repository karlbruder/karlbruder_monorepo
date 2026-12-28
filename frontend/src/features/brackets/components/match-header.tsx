import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Match, Phase, Round } from "@/features/brackets/api/schemas";
import { phaseLabel } from "@/features/brackets/utils/bracket-view";

export function MatchHeader({ m, round, phase, names, scoreA, scoreB, showJudge = false, status, clock, backDisabled = false, onBack }: {
  m: Match;
  round: Round;
  phase: Phase;
  names: Record<string, string>;
  scoreA: number;
  scoreB: number;
  showJudge?: boolean;
  status: string;
  clock: ReactNode;
  backDisabled?: boolean;
  onBack?: () => void;
}) {
  const { t: tr } = useTranslation("bracket");
  const arena = round.arenas?.find(item => item.number === m.arena_number);
  return <header className="bc-match-header">
    <div className="bc-match-heading"><h2 aria-label={`${names[m.a] ?? tr("athleteARed")} × ${names[m.b] ?? tr("athleteBGreen")}`}><span>{names[m.a] ?? tr("athleteARed")}</span><span className="bc-match-header-score" role="status" aria-label={tr("matchScore")}><span className="bc-text-a">{scoreA}</span><span aria-hidden="true">:</span><span className="bc-text-b">{scoreB}</span></span><span>{names[m.b] ?? tr("athleteBGreen")}</span></h2>
      <p className="bc-muted">
        {tr(phaseLabel(phase))} · {tr("round")} {round.number}
        {arena && ` · Arena ${arena.number}`}
        {showJudge && arena?.judge_name && ` · ${tr("judge")}: ${arena.judge_name}`}
      </p>
      <div className="bc-row"><span className="bc-chip">{status}</span></div>
    </div>
    <div className="bc-match-header-clock">{clock}</div>
    <button className="bc-match-back" type="button" aria-label={tr("backToBracket")} title={tr("backToBracket")} disabled={backDisabled} onClick={onBack}><span aria-hidden="true">← </span>{tr("back")}</button>
  </header>;
}
