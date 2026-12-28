import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import type { Penalty } from "@/features/brackets/api/schemas";
import { PenaltyEditDialog } from "@/features/brackets/staff/components/penalty-edit-dialog";
import { fakePenaltyActions } from "@/testing/fake-bracket-actions";

const penalty: Penalty = { id: 1, competitor_id: 1, match_id: 1, phase_id: null, color: "white", deduction: null, issued_at: "2027-03-01T10:00:50.000Z" };
const started = "2027-03-01T10:00:00.000Z";

afterEach(() => cleanup());

const renderDialog = (timing: { startedAt: string | null; locked: boolean }, penaltyActions = fakePenaltyActions()) => render(
  <LanguageProvider>
    <PenaltyEditDialog penalty={penalty} athlete="Felipe" busy={false} timing={timing} penaltyActions={penaltyActions} onClose={() => {}} />
  </LanguageProvider>,
);

it("omits the card time from an update unless staff change it", async () => {
  const penaltyActions = fakePenaltyActions();
  renderDialog({ startedAt: started, locked: false }, penaltyActions);
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalledWith(1, { deduction: null, reason: null }));
});

it("sends a corrected card time as the matching instant", async () => {
  const penaltyActions = fakePenaltyActions();
  renderDialog({ startedAt: started, locked: false }, penaltyActions);
  fireEvent.change(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" }), { target: { value: "70" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalledWith(1, expect.objectContaining({ issued_at: "2027-03-01T10:01:10.000Z" })));
});

it("locks the card time on a confirmed match", () => {
  renderDialog({ startedAt: started, locked: true });
  expect(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" })).toBeDisabled();
  expect(screen.getByText("Reabra a luta antes de alterar esta penalidade.")).toBeInTheDocument();
});

it("ignores an offset too large to form a valid instant", () => {
  const penaltyActions = fakePenaltyActions();
  renderDialog({ startedAt: started, locked: false }, penaltyActions);
  const input = screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" });
  expect(() => fireEvent.change(input, { target: { value: "99999999999999" } })).not.toThrow();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(penaltyActions.update).toHaveBeenCalledWith(1, expect.not.objectContaining({ issued_at: expect.anything() }));
});

it("keeps the committed card time when the time field is emptied", async () => {
  const penaltyActions = fakePenaltyActions();
  renderDialog({ startedAt: started, locked: false }, penaltyActions);
  fireEvent.change(screen.getByRole("textbox", { name: "Tempo do cartão de Felipe, segundos desde o início" }), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalled());
  const body = penaltyActions.update.mock.calls[0][1];
  expect(body).not.toHaveProperty("issued_at");
});

it("sends a corrected outside-match card time as an absolute instant", async () => {
  const penaltyActions = fakePenaltyActions();
  const outside: Penalty = { ...penalty, match_id: null, color: "red", deduction: 1 };
  render(
    <LanguageProvider>
      <PenaltyEditDialog penalty={outside} athlete="Felipe" busy={false} penaltyActions={penaltyActions} onClose={() => {}} />
    </LanguageProvider>,
  );
  fireEvent.change(screen.getByLabelText("Tempo"), { target: { value: "2027-03-01T12:30:15" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalledWith(1, expect.objectContaining({ issued_at: new Date("2027-03-01T12:30:15").toISOString() })));
});


it.each(["yellow", "red"] as const)("replaces a %s card's total deduction only when Save is pressed", async color => {
  const penaltyActions = fakePenaltyActions();
  render(<LanguageProvider><PenaltyEditDialog penalty={{ ...penalty, color, deduction: 2 }} athlete="Felipe" busy={false} penaltyActions={penaltyActions} onClose={() => {}} /></LanguageProvider>);
  expect(screen.getByRole("button", { name: "2 pontos" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "3 pontos" }));
  expect(penaltyActions.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  await waitFor(() => expect(penaltyActions.update).toHaveBeenCalledWith(penalty.id, expect.objectContaining({ deduction: 3 })));
});
