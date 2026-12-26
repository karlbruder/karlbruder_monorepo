import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import type { Penalty } from "@/features/brackets/api/bracket";
import { PenaltyEditDialog } from "@/features/brackets/components/penalty-edit-dialog";

const penalty: Penalty = { id: 1, competitor_id: 1, match_id: 1, phase_id: null, color: "white", deduction: null, issued_at: "2027-03-01T10:00:50.000Z" };
const started = "2027-03-01T10:00:00.000Z";

afterEach(() => cleanup());

const renderDialog = (timing: { startedAt: string | null; locked: boolean }, mutatePenalty = vi.fn(async () => {})) => render(
  <LanguageProvider>
    <PenaltyEditDialog penalty={penalty} athlete="Felipe" busy={false} timing={timing} mutatePenalty={mutatePenalty} onClose={() => {}} />
  </LanguageProvider>,
);

it("omits the card time from an update unless staff change it", async () => {
  const mutatePenalty = vi.fn(async () => {});
  renderDialog({ startedAt: started, locked: false }, mutatePenalty);
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith({
    action: "update",
    penaltyId: 1,
    body: { competitor_id: 1, match_id: 1, phase: null, color: "white", deduction: null, reason: null },
  }));
});

it("sends a corrected card time as the matching instant", async () => {
  const mutatePenalty = vi.fn(async () => {});
  renderDialog({ startedAt: started, locked: false }, mutatePenalty);
  fireEvent.change(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" }), { target: { value: "70" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith(expect.objectContaining({
    body: expect.objectContaining({ issued_at: "2027-03-01T10:01:10.000Z" }),
  })));
});

it("locks the card time on a confirmed match", () => {
  renderDialog({ startedAt: started, locked: true });
  expect(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" })).toBeDisabled();
  expect(screen.getByText("Reabra a luta antes de alterar esta penalidade.")).toBeInTheDocument();
});

it("ignores an offset too large to form a valid instant", () => {
  const mutatePenalty = vi.fn(async () => {});
  renderDialog({ startedAt: started, locked: false }, mutatePenalty);
  const input = screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" });
  expect(() => fireEvent.change(input, { target: { value: "99999999999999" } })).not.toThrow();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(mutatePenalty).toHaveBeenCalledWith(expect.objectContaining({
    body: expect.not.objectContaining({ issued_at: expect.anything() }),
  }));
});

it("keeps the committed card time when the time field is emptied", async () => {
  const mutatePenalty = vi.fn(async () => {});
  renderDialog({ startedAt: started, locked: false }, mutatePenalty);
  fireEvent.change(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" }), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalled());
  const body = (mutatePenalty.mock.calls[0] as unknown as [{ body: Record<string, unknown> }])[0].body;
  expect(body).not.toHaveProperty("issued_at");
});

it("sends a corrected outside-match card time as an absolute instant", async () => {
  const mutatePenalty = vi.fn(async () => {});
  const outside: Penalty = { ...penalty, match_id: null, color: "red", deduction: 1 };
  render(
    <LanguageProvider>
      <PenaltyEditDialog penalty={outside} athlete="Felipe" busy={false} mutatePenalty={mutatePenalty} onClose={() => {}} />
    </LanguageProvider>,
  );
  fireEvent.change(screen.getByLabelText("Tempo"), { target: { value: "2027-03-01T12:30:15" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith(expect.objectContaining({
    body: expect.objectContaining({ issued_at: new Date("2027-03-01T12:30:15").toISOString() }),
  })));
});


it.each(["yellow", "red"] as const)("replaces a %s card's total deduction only when Save is pressed", async color => {
  const mutatePenalty = vi.fn(async () => {});
  render(<LanguageProvider><PenaltyEditDialog penalty={{ ...penalty, color, deduction: 2 }} athlete="Felipe" busy={false} mutatePenalty={mutatePenalty} onClose={() => {}} /></LanguageProvider>);
  expect(screen.getByRole("button", { name: "2 pontos" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "3 pontos" }));
  expect(mutatePenalty).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(mutatePenalty).toHaveBeenCalledWith(expect.objectContaining({ body: expect.objectContaining({ color, deduction: 3 }) })));
});
