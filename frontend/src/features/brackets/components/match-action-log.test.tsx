import { cleanup, render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { afterEach, expect, it, vi } from "vitest";
import type { Match, Penalty } from "@/features/brackets/api/schemas";
import { MatchActionLog } from "@/features/brackets/components/match-action-log";
import { MatchPenaltyList } from "@/features/brackets/components/match-penalty-list";
import { i18n } from "@/lib/i18n";
import { fakePenaltyActions } from "@/testing/fake-bracket-actions";

const match = { id: 1, a: 1, b: 2, confirmed: false, exchanges: [], score_a: 0, score_b: 0, video: "", outcome: "normal" } as Match;
const penalty: Penalty = { id: 1, competitor_id: 2, match_id: 1, phase_id: null, color: "white", deduction: null };
const names = { 1: "Felipe", 2: "Victor" };

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("pt");
});

it.each([
  { language: "pt", entryLabel: "Penalidade", label: "Aviso", issueLabel: "Aviso para Victor (atleta B)" },
  { language: "en", entryLabel: "Penalty", label: "Warning", issueLabel: "Warning for Victor (athlete B)" },
])("calls an internally white card a $label in the log and issue controls", async ({ language, entryLabel, label, issueLabel }) => {
  await i18n.changeLanguage(language);
  render(<I18nextProvider i18n={i18n}>
    <MatchActionLog match={match} exchanges={[]} names={names} penalties={[penalty]} staff={false} editable={false} busy={false} pointsFor={() => 0} onUpdate={vi.fn()} onRemove={vi.fn()} />
    <MatchPenaltyList match={match} names={names} penalties={[penalty]} staff busy={false} penaltyActions={fakePenaltyActions()} part="issue" />
  </I18nextProvider>);
  const entryCell = screen.getByRole("cell", { name: entryLabel });
  const actionCell = screen.getByRole("cell", { name: label });
  expect(within(entryCell).queryByText(label)).not.toBeInTheDocument();
  expect(entryCell.querySelector(".bc-card-icon")).toBeNull();
  expect(actionCell.querySelector(".bc-card-icon")).toBeInTheDocument();
  const warningSymbol = within(actionCell).getByText("⚠");
  expect(warningSymbol).toHaveAttribute("aria-hidden", "true");
  expect(warningSymbol.closest(".bc-card-icon")).toBe(actionCell.querySelector(".bc-card-icon"));
  const warningButton = screen.getByRole("button", { name: issueLabel });
  expect(warningButton).toHaveAttribute("title", label);
  expect(warningButton).toHaveTextContent(label);
  expect(within(warningButton.closest('[role="group"]') as HTMLElement).getByText("⚠")).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByText(/white card|card white|cartão branco/i)).not.toBeInTheDocument();
});
