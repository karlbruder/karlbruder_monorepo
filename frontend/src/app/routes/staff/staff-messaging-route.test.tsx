import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { I18nextProvider } from "react-i18next";
import { i18n } from "@/lib/i18n";
import { renderWithQuery } from "@/testing/render-with-query";
import { StaffMessagingRoute } from "@/app/routes/staff/staff-messaging-route";

const { loadRecipients, loadSender } = vi.hoisted(() => ({ loadRecipients: vi.fn(), loadSender: vi.fn() }));
vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: { user: { id: "staff" } } }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ language: "pt", locale: "pt-BR" }) }));
vi.mock("@/features/tournament/staff/api/messaging-recipients", () => ({ getTournamentMessageRecipients: loadRecipients }));
vi.mock("@/features/messaging/api/messages", () => ({ getDefaultSender: loadSender }));
vi.mock("@/features/messaging/components/message-composer", () => ({ MessageComposer: ({ senderEmail }: { senderEmail: string }) => <p>Composer ready: {senderEmail}</p> }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("shares the pending recipient request across Strict Mode remounts", async () => {
  loadSender.mockResolvedValue({ sender: "noreply@karlbruder.com" });
  let resolve!: (value: never[]) => void;
  loadRecipients.mockReturnValue(new Promise<never[]>(done => { resolve = done; }));
  renderWithQuery(<I18nextProvider i18n={i18n}><StrictMode><MemoryRouter initialEntries={["/staff/tournaments/42/messaging"]}><Routes><Route path="/staff/tournaments/:tournamentId/messaging" element={<StaffMessagingRoute />} /></Routes></MemoryRouter></StrictMode></I18nextProvider>);
  await waitFor(() => expect(loadRecipients).toHaveBeenCalledTimes(1));
  expect(loadRecipients).toHaveBeenCalledWith("staff", "42");
  resolve([]);
  expect(await screen.findByText("Composer ready: noreply@karlbruder.com")).toBeVisible();
  expect(loadRecipients).toHaveBeenCalledTimes(1);
});

it("lets staff enter a sender when the configured default is ineligible", async () => {
  loadRecipients.mockResolvedValue([]);
  loadSender.mockRejectedValue(new Error("http-422"));
  renderWithQuery(<I18nextProvider i18n={i18n}><MemoryRouter initialEntries={["/staff/tournaments/42/messaging"]}><Routes><Route path="/staff/tournaments/:tournamentId/messaging" element={<StaffMessagingRoute />} /></Routes></MemoryRouter></I18nextProvider>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Informe um remetente permitido");
  expect(await screen.findByText("Composer ready:")).toBeVisible();
});
