import { useState } from "react";

type Props = {
  roundCount: number | null;
  configuredRoundCount: number | null | undefined;
  busy: boolean;
  act: (body: Record<string, unknown>) => Promise<unknown>;
};

export function RoundCountSettings({ roundCount, configuredRoundCount, busy, act }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(value: number | null) {
    setSaved(false);
    try {
      await act({ action: "set_round_count", round_count: value });
      setDraft(null);
      setSaved(true);
    } catch {
      // The parent displays the server error and the draft remains editable.
    }
  }

  return (
    <form className="bc-edit" onSubmit={event => {
      event.preventDefault();
      const value = Number(draft ?? roundCount);
      if (Number.isSafeInteger(value) && value > 0) void save(value);
    }}>
      <label>Quantidade de rodadas classificatórias
        <input type="number" min={1} step={1} required disabled={busy}
          value={draft ?? roundCount ?? ""}
          onChange={event => { setDraft(event.target.value); setSaved(false); }} />
      </label>
      <p className="bc-muted">O padrão é calculado pela quantidade de participantes ativos. Você pode definir outro valor antes da primeira rodada.</p>
      <div className="bc-actions">
        <button type="submit" disabled={busy || !draft || !Number.isSafeInteger(Number(draft)) || Number(draft) < 1}>Salvar quantidade</button>
        <button type="button" disabled={busy || configuredRoundCount == null} onClick={() => void save(null)}>Usar padrão</button>
      </div>
      {saved && <p role="status">Quantidade de rodadas atualizada.</p>}
    </form>
  );
}
