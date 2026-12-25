import { useState } from "react";
import { useTranslation } from "react-i18next";
import { elapsedSeconds, formatSignedClock, remainingSeconds } from "@/features/brackets/utils/match-clock";

const extensions = [
  { seconds: 10, key: "addTenSeconds" },
  { seconds: 30, key: "addThirtySeconds" },
  { seconds: 60, key: "addOneMinute" },
] as const;

export function MatchClock({ startedAt, finishedAt, durationSeconds, now, adjustable, disabled }: {
  startedAt: string;
  finishedAt?: string | null;
  durationSeconds: number;
  now: number;
  adjustable: boolean;
  disabled: boolean;
}) {
  const { t: tr } = useTranslation("competition");
  const [addedSeconds, setAddedSeconds] = useState(0);
  const finished = Boolean(finishedAt);
  const remaining = remainingSeconds(durationSeconds, elapsedSeconds(startedAt, now, finishedAt), finished ? 0 : addedSeconds);
  return (
    <div className="bc-match-clock" role="timer" aria-label={tr("matchClock")}>
      <small>{tr("clockRemaining")}</small>
      <strong className={remaining < 0 ? "bc-clock-over" : undefined}>{formatSignedClock(remaining)}</strong>
      {adjustable && (
        <div className="bc-clock-extensions">
          {extensions.map(({ seconds, key }) => (
            <button key={seconds} type="button" disabled={disabled} onClick={() => setAddedSeconds(current => current + seconds)}>
              {tr(key)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
