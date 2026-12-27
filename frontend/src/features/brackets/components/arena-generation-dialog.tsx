import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { bracketErrorKey } from "@/features/brackets/utils/bracket-errors";
import { EditDialog } from "@/components/edit-dialog";
import { BracketRequestError } from "@/features/brackets/api/request";
import type { BracketArena } from "@/features/brackets/api/schemas";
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
  arenas: BracketArena[];
  initialArenaNumbers: number[];
  matchCount?: number;
  batch?: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (arenaNumbers: number[]) => Promise<void>;
}) {
  const { t } = useTranslation("bracket");
  const { t: tCommon } = useTranslation("common");
  const { t: tErrors } = useTranslation("bracketErrors");
  const [numbers, setNumbers] = useState(() => initialArenaNumbers.filter(number => arenas.some(arena => arena.number === number)));
  const [error, setError] = useState<unknown>(null);
  const inFlight = useRef(false);
  const selected = arenas.filter(arena => numbers.includes(arena.number));
  const count = selected.length;
  const low = matchCount === undefined || !count ? null : Math.floor(matchCount / count);
  const high = matchCount === undefined || !count ? null : Math.ceil(matchCount / count);
  const missingClubs = selected.filter(arena => !arena.club?.trim()).length;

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

  const errorCode = error instanceof BracketRequestError ? error.code ?? "" : "";
  const arenaErrorKey = arenaErrorKeys[errorCode];
  const errorMessage = arenaErrorKey ? t(arenaErrorKey) : tErrors(bracketErrorKey(error));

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
                <strong>Arena {arena.number}{arena.name && ` · ${arena.name}`}</strong>
                <span>{arena.judge_name?.trim() || t("judgeNotSpecified")}</span>
                <small>{arena.club?.trim() || t("clubNotSpecifiedArena")}</small>
              </div>
            </label>
          ))}
        </div>
        {!count && <p className="bc-muted">{t("selectAtLeastOneArena")}</p>}
        {missingClubs > 0 && (
          <p className="bc-arena-notice">
            {missingClubs} {t("arenaWithoutJudgeClub", { count: missingClubs })}. {t("conflictsCannotBeChecked")}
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

