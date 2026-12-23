import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import type { BracketArena } from "@/features/tournament/types/bracket-settings";
import "@/features/tournament/components/arena-settings.css";

export const MAX_ARENAS = 60;

// The checkbox behaves normally until the end of January 18 in Brasília.
const ARENA_DODGE_START = Date.parse("2027-01-19T00:00:00-03:00");

function isArenaDodgeActive(): boolean {
  return Date.now() >= ARENA_DODGE_START;
}

type Props = {
  value: BracketArena[];
  onChange: (value: BracketArena[]) => void;
  disabled?: boolean;
};

type Corner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

function resizeArenas(value: BracketArena[], count: number): BracketArena[] {
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    ...(value[index]?.name ? { name: value[index].name } : {}),
    club: value[index]?.club ?? "",
    judge_name: value[index]?.judge_name ?? "",
  }));
}

export function ArenaSettings({
  value,
  onChange,
  disabled = false,
}: Props) {
  const { t } = useTranslation("competition");
  const enabled = value.length > 0;
  const [dodgeActive, setDodgeActive] = useState(isArenaDodgeActive);
  const [corner, setCorner] = useState<Corner>("top-left");
  const [countDraft, setCountDraft] = useState<string | null>(null);
  const track = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLLabelElement>(null);
  const pointerSource = useRef<string | null>(null);
  const previous = useRef<BracketArena[]>([]);

  // Maintain the cutoff even if the form stays open overnight.
  useEffect(() => {
    function updateMode() {
      setDodgeActive(isArenaDodgeActive());
    }

    const timer = window.setInterval(updateMode, 1000);
    window.addEventListener("focus", updateMode);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateMode);
    };
  }, []);

  function dodge(event: PointerEvent<HTMLElement>, force = false) {
    if (
      !isArenaDodgeActive() ||
      disabled ||
      event.pointerType !== "mouse" ||
      !track.current ||
      !target.current
    ) {
      return;
    }
    const bounds = track.current.getBoundingClientRect();
    const button = target.current.getBoundingClientRect();
    const { clientX, clientY } = event;
    const margin = 28;
    const near = (
      clientX >= button.left - margin && clientX <= button.right + margin &&
      clientY >= button.top - margin && clientY <= button.bottom + margin
    );
    if (!force && !near) return;

    const maxX = Math.max(0, bounds.width - button.width);
    const maxY = Math.max(0, bounds.height - button.height);
    const candidates: [Corner, number, number][] = [
      ["top-left", 0, 0],
      ["top-right", maxX, 0],
      ["bottom-left", 0, maxY],
      ["bottom-right", maxX, maxY],
    ];
    const distance = ([, x, y]: [Corner, number, number]) => Math.hypot(
      bounds.left + x + button.width / 2 - clientX,
      bounds.top + y + button.height / 2 - clientY,
    );
    candidates.sort((a, b) => distance(b) - distance(a));
    setCorner(candidates[0][0]);
  }

  function toggle(checked: boolean) {
    setCountDraft(null);
    if (checked) {
      onChange(previous.current.length ? previous.current : resizeArenas([], 1));
    } else {
      previous.current = value;
      onChange([]);
    }
  }

  function changeCount(raw: string) {
    const count = Number(raw);
    if (raw === "" || !Number.isInteger(count) || count < 1 || count > MAX_ARENAS) {
      setCountDraft(raw);
      return;
    }

    setCountDraft(null);
    onChange(resizeArenas(value, count));
  }

  function updateArena(index: number, field: "club" | "judge_name" | "name", text: string) {
    onChange(value.map((arena, i) => i === index
      ? { ...arena, [field]: text }
      : arena));
  }

  return (
    <div className="arena-settings" data-arena-dodge={dodgeActive ? "active" : "inactive"}>
      <h2>Arenas</h2>

      <div className="arena-settings-row">
        {dodgeActive ? (
          <div
            ref={track}
            className="arena-checkbox-track"
            onPointerMove={(event) => dodge(event)}
            onPointerEnter={(event) => dodge(event)}
          >
            <label
              ref={target}
              className="arena-dodging-toggle"
              data-corner={corner}
              onPointerDownCapture={(event) => {
                pointerSource.current = event.pointerType;
                if (isArenaDodgeActive() && event.pointerType === "mouse") {
                  event.preventDefault();
                  dodge(event, true);
                }
              }}
              onClickCapture={(event) => {
                if (isArenaDodgeActive() && pointerSource.current === "mouse" && event.detail > 0) {
                  event.preventDefault();
                  event.stopPropagation();
                } else {
                  pointerSource.current = null;
                }
              }}
            >
              <input
                type="checkbox"
                checked={enabled}
                disabled={disabled}
                onKeyDown={() => { pointerSource.current = null; }}
                onChange={(event) => {
                  if (!isArenaDodgeActive() || pointerSource.current !== "mouse") {
                    toggle(event.target.checked);
                  }
                }}
              />
              <span>{t("defineArena")}</span>
            </label>
          </div>
        ) : (
          <label className="arena-static-toggle">
            <input
              type="checkbox"
              checked={enabled}
              disabled={disabled}
              onChange={(event) => toggle(event.target.checked)}
            />
            <span>{t("defineArena")}</span>
          </label>
        )}

        {enabled && (
          <label className="arena-count">
            <span>{t("numberOfArenas")}</span>
            <input
              type="number"
              min={1}
              max={MAX_ARENAS}
              step={1}
              required
              disabled={disabled}
              value={countDraft ?? value.length}
              onChange={(event) => changeCount(event.target.value)}
              onBlur={() => setCountDraft(null)}
            />
          </label>
        )}
      </div>

      {enabled && (
        <div className="arena-assignments">
          {value.map((arena, index) => (
            <fieldset key={arena.number} className="arena-assignment" disabled={disabled}>
              <legend>Arena {arena.number}</legend>
              <label>
                <span>{t("arenaName")}</span>
                <input maxLength={200} value={arena.name ?? ""} onChange={event => updateArena(index, "name", event.target.value)} />
              </label>
              <label>
                <span>{t("judgeName")}</span>
                <input
                  type="text"
                  maxLength={200}
                  value={arena.judge_name}
                  onChange={(event) => updateArena(index, "judge_name", event.target.value)}
                />
              </label>
              <label>
                <span>{t("club")}</span>
                <input
                  type="text"
                  maxLength={200}
                  value={arena.club}
                  onChange={(event) => updateArena(index, "club", event.target.value)}
                />
              </label>
            </fieldset>
          ))}
        </div>
      )}
    </div>
  );
}
