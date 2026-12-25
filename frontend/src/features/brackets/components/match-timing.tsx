import { useTranslation } from "react-i18next";
import { actionTimeLabel } from "@/features/brackets/utils/exchange-time";
import { elapsedSeconds, formatSignedClock } from "@/features/brackets/utils/match-clock";

export function MatchTiming({ startedAt, finishedAt, now }: { startedAt: string; finishedAt?: string | null; now: number }) {
  const { t: tr, i18n } = useTranslation("competition");
  const duration = Math.max(0, elapsedSeconds(startedAt, now, finishedAt));
  return <dl className="bc-match-timing" aria-label={tr("matchTiming")}>
    <div><dt>{tr("matchStart")}</dt><dd>{actionTimeLabel(null, startedAt, i18n.language)}</dd></div>
    <div><dt>{tr("matchFinish")}</dt><dd>{finishedAt ? actionTimeLabel(null, finishedAt, i18n.language) : tr("matchNotFinished")}</dd></div>
    <div><dt>{tr("matchDuration")}</dt><dd>{formatSignedClock(duration)}</dd></div>
  </dl>;
}
