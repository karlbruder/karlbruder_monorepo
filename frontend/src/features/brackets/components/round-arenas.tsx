import { useId, useRef, useState, type ReactNode } from "react";
import { EditDialog } from "@/components/edit-dialog";
import type { CompetitionArena, Match, Round } from "@/features/brackets/api/competition";
import "@/features/brackets/styles/round-arenas.css";

const plural = (number: number, singular: string, pluralForm: string) =>
  `${number} ${number === 1 ? singular : pluralForm}`;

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
  const [numbers, setNumbers] = useState(() => initialArenaNumbers.filter(number => arenas.some(arena => arena.number === number)));
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const selected = arenas.filter(arena => numbers.includes(arena.number));
  const count = selected.length;
  const low = matchCount === undefined || !count ? null : Math.floor(matchCount / count);
  const high = matchCount === undefined || !count ? null : Math.ceil(matchCount / count);
  const missingSchools = selected.filter(arena => !arena.school?.trim()).length;

  async function confirm() {
    if (busy || inFlight.current || count < 1 || count > arenas.length) return;
    inFlight.current = true;
    setError("");
    try {
      await onConfirm(selected.map(arena => arena.number));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível gerar os confrontos.");
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <EditDialog title={title} closeLabel="Fechar" busy={busy} onClose={onClose}>
      <div className="bc-arena-generation">
        <p className="bc-muted">
          Escolha quais arenas estarão em operação. As lutas serão distribuídas
          igualmente, com preferência por juízes de escolas diferentes dos atletas.
        </p>

        <div className="bc-arena-selection">
          <div className="bc-arena-count"><strong>Arenas selecionadas</strong><span>{plural(count, "arena", "arenas")}</span><small>De {plural(arenas.length, "arena configurada", "arenas configuradas")}</small></div>
          <div className="bc-arena-estimate">
            <small>{matchCount === undefined ? "Distribuição" : "Lutas por arena"}</small>
            <strong>{!count ? "—" : low === null ? "Equilibrada" : low === high ? low : `${low}–${high}`}</strong>
            <span>{matchCount === undefined ? "Calculada após o pareamento" : `${plural(matchCount, "luta", "lutas")} por rodada`}</span>
          </div>
        </div>

        <div className="bc-arena-preview-heading">
          <h3>Escolha as arenas</h3>
          <span className="bc-muted">{selected.length} de {arenas.length}</span>
        </div>
        <div className="bc-arena-preview">
          {arenas.map(arena => (
            <label className="bc-arena-preview-card" key={arena.number}>
              <input type="checkbox" checked={numbers.includes(arena.number)} disabled={busy} aria-label={`Selecionar arena ${arena.number}`} onChange={event => { const checked = event.target.checked; setNumbers(current => checked ? [...current, arena.number] : current.filter(number => number !== arena.number)); setError(""); }} />
              <span className="bc-arena-index">{arena.number}</span>
              <div>
                <strong>Arena {arena.number}</strong>
                <span>{arena.judge_name?.trim() || "Juiz não informado"}</span>
                <small>{arena.school?.trim() || "Escola não informada"}</small>
              </div>
            </label>
          ))}
        </div>
        {!count && <p className="bc-muted">Selecione ao menos uma arena.</p>}
        {missingSchools > 0 && (
          <p className="bc-arena-notice">
            {plural(missingSchools, "arena sem escola do juiz", "arenas sem escola do juiz")}.
            Não será possível verificar conflitos nessas arenas.
          </p>
        )}
        {matchCount !== undefined && count > matchCount && (
          <p className="bc-muted">Algumas arenas ficarão sem lutas nesta rodada.</p>
        )}
        {batch && <p className="bc-muted">Esta seleção será usada em cada rodada gerada nesta etapa.</p>}
        {error && <p role="alert" className="bc-error">{error}</p>}

        <div className="bc-arena-dialog-actions">
          <button type="button" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="button" className="bc-primary" disabled={busy || !count} onClick={() => void confirm()}>
            {busy ? "Gerando…" : "Gerar confrontos"}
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
  const conflicts = round.matches.filter(m => (m.arena_conflicts ?? 0) > 0).length;
  const unknown = round.matches.filter(m => m.arena_school_unknown).length;
  const completed = round.matches.filter(m => m.confirmed).length;
  const filterAvailable = (filter === "unassigned" && unassigned.length > 0) ||
    arenas.some(arena => filter === String(arena.number));
  const selectedFilter = filterAvailable ? filter : "all";
  const visible = arenas.filter(arena => selectedFilter === "all" || selectedFilter === String(arena.number));

  return (
    <div className="bc-arena-board">
      <div className="bc-arena-board-heading">
        <div>
          <strong>{plural(arenas.length, "arena", "arenas")}</strong>
          <small>{completed} de {round.matches.length} lutas concluídas</small>
        </div>
        {arenas.length > 1 && (
          <label htmlFor={filterId}>
            <span className="bc-arena-filter-label">Visualizar</span>
            <select id={filterId} value={selectedFilter} onChange={event => setFilter(event.target.value)}>
              <option value="all">Todas as arenas</option>
              {arenas.map(arena => <option key={arena.number} value={arena.number}>Arena {arena.number}</option>)}
              {!!unassigned.length && <option value="unassigned">Sem arena</option>}
            </select>
          </label>
        )}
      </div>
      {staff && conflicts === 0 && unknown === 0 && round.matches.length > 0 && (
        <p className="bc-arena-clear">✓ Nenhum conflito de escola identificado.</p>
      )}
      {staff && conflicts > 0 && (
        <div role="status" className="bc-arena-notice">
          <strong>{plural(conflicts, "luta com conflito de escola", "lutas com conflito de escola")}</strong>
          <span>A distribuição foi equilibrada e minimizou os conflitos possíveis.</span>
        </div>
      )}
      {staff && unknown > 0 && (
        <p className="bc-arena-unverified">
          {plural(unknown, "luta com escola não informada", "lutas com escola não informada")}.
          Confira a afiliação antes do combate.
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
                      <strong>{arena.judge_name?.trim() || "Juiz não informado"}</strong>
                      <small>{arena.school?.trim() || "Escola não informada"}</small>
                    </>}
                  </div>
                </div>
                <span className="bc-arena-lane-count">{done}/{matches.length}</span>
              </header>
              <progress className="bc-arena-progress" value={done} max={Math.max(1, matches.length)}
                aria-label={`Arena ${arena.number}: ${done} de ${matches.length} lutas concluídas`} />
              <div className="bc-arena-queue">
                {matches.length === 0 && <p className="bc-arena-empty">Nenhuma luta nesta arena.</p>}
                {matches.map((match, index) => (
                  <div key={match.id} className="bc-arena-queue-item">
                    <div className="bc-arena-match-meta">
                      <small>Luta {index + 1}</small>
                      {staff && (match.arena_conflicts ?? 0) > 0
                        ? <span className="bc-arena-conflict">Conflito de escola</span>
                        : staff && match.arena_school_unknown
                          ? <span className="bc-arena-unverified">Escola não informada</span>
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
          <section className="bc-arena-lane" aria-label="Sem arena">
            <header className="bc-arena-lane-header"><h4>Sem arena</h4></header>
            <div className="bc-arena-queue">{unassigned.map(renderMatch)}</div>
          </section>
        )}
      </div>
    </div>
  );
}
