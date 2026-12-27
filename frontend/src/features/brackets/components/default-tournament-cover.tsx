import { tournamentYear } from "@/features/brackets/utils/tournament-display-name";

/** Decorative edition artwork. The adjacent title supplies the tournament's accessible name. */
export function DefaultTournamentCover({ id, name, startsAt }: { id: number; name: string; startsAt: string }) {
  const characters = Array.from(name.trim().replace(/\s+/gu, " "));
  const coverName = characters.length > 48
    ? `${characters.slice(0, 47).join("").trimEnd()}…`
    : characters.join("");
  const variant = ((id % 3) + 3) % 3;

  return (
    <div className={`default-tournament-cover default-tournament-cover-${variant}`} aria-hidden="true">
      <svg viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice" focusable="false">
        <g className="default-cover-blades" fill="none" stroke="currentColor">
          {variant === 0 ? (
            <>
              <path d="M210 248 600 2M208 244 597 0" strokeWidth="2" />
              <path d="M473 107q-42-40-29-77 22 49 65 53Z" fill="currentColor" fillOpacity=".35" strokeWidth="2" />
              <path d="m481 75 43-27m-7-7 14 19" strokeWidth="5" />
            </>
          ) : variant === 1 ? (
            <>
              <path d="M246 240 590-16M250 243 594-12M347-16 661 226M343-12 657 230" strokeWidth="2" />
              <path d="m508 59 40 49m-9-87 37 44M583 160l-39 47m48-29 24 19" strokeWidth="3" />
            </>
          ) : (
            <>
              <path d="M202 220 661 46M204 224 663 50" strokeWidth="2" />
              <path d="M499 58q-29 46 17 77M505 53q-9 43 24 77" strokeWidth="3" />
              <path d="m516 103 74-28m-7-9 7 20" strokeWidth="5" />
            </>
          )}
        </g>
      </svg>
      <div className="default-cover-edition">
        <span className="default-cover-name">{coverName}</span>
        <span className="default-cover-year">{tournamentYear(startsAt)}</span>
      </div>
    </div>
  );
}
