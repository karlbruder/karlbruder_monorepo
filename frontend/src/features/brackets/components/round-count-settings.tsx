import { useState } from "react";

type Props = {
  roundCount: number | null;
  configuredRoundCount: number | null | undefined;
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
  completedRounds?: number;
  onDraftChange?: (dirty: boolean) => void;
};

export function RoundCountSettings({ roundCount, configuredRoundCount, busy, act, completedRounds = 0, onDraftChange }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(value: number | null) {
    setSaved(false);
    try {
      await act({ action: "set_round_count", round_count: value });
      setDraft(null);
      onDraftChange?.(false);
      setSaved(true);
    } catch {
      // The parent displays the server error and the draft remains editable.
    }
  }

  const valid = draft !== null && /^[0-9]+$/.test(draft) && Number.isSafeInteger(Number(draft)) && Number(draft) > completedRounds && Number(draft) > 0;
  const error = completedRounds
    ? `Informe um número inteiro maior que ${completedRounds}. Para encerrar agora, use o encerramento antecipado.`
    : "Informe um número inteiro maior que zero.";

  return (
    <form className="bc-edit" noValidate onSubmit={event => {
      event.preventDefault();
      if (valid) void save(Number(draft));
    }}>
      <label>Quantidade de rodadas classificatórias
        <input type="text" inputMode="numeric" required disabled={busy} aria-invalid={draft !== null && !valid}
          aria-describedby={draft !== null && !valid ? "round-count-error" : undefined}
          value={draft ?? roundCount ?? ""}
          onChange={event => { setDraft(event.target.value); setSaved(false); onDraftChange?.(true); }} />
      </label>
      {draft !== null && !valid && <p id="round-count-error" role="alert" className="bc-error">{error}</p>}
      <p className="bc-muted">O padrão é calculado pela quantidade de participantes ativos. Salve a alteração antes de gerar outra rodada.</p>
      <div className="bc-actions">
        <button type="submit" disabled={busy || !valid}>Salvar quantidade</button>
        {!completedRounds && <button type="button" disabled={busy || configuredRoundCount == null} onClick={() => void save(null)}>Usar padrão</button>}
        {draft !== null && <button type="button" disabled={busy} onClick={() => { setDraft(null); setSaved(false); onDraftChange?.(false); }}>Descartar alteração</button>}
      </div>
      {saved && <p role="status">Quantidade de rodadas atualizada.</p>}
    </form>
  );
}
