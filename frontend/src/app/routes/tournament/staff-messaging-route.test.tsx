import { StrictMode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderWithQuery } from "@/testing/render-with-query";
import { StaffMessagingRoute } from "@/app/routes/tournament/staff-messaging-route";

const loadRecipients = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/hooks/use-auth-session", () => ({ useAuthSession: () => ({ session: { user: { id: "staff" } } }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ language: "pt" }) }));
vi.mock("@/features/tournament/api/messaging-recipients", () => ({ getTournamentMessageRecipients: loadRecipients }));
vi.mock("@/features/messaging/api/messages", () => ({ getDefaultSender: vi.fn().mockResolvedValue({ sender: "noreply@karlbruder.com" }) }));
vi.mock("@/features/messaging/components/message-composer", () => ({ MessageComposer: ({ senderEmail }: { senderEmail: string }) => <p>Composer ready: {senderEmail}</p> }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("shares the pending recipient request across Strict Mode remounts", async () => {
  let resolve!: (value: never[]) => void;
  loadRecipients.mockReturnValue(new Promise<never[]>(done => { resolve = done; }));
  renderWithQuery(<StrictMode><MemoryRouter initialEntries={["/staff/tournaments/42/messaging"]}><Routes><Route path="/staff/tournaments/:tournamentId/messaging" element={<StaffMessagingRoute />} /></Routes></MemoryRouter></StrictMode>);
  await waitFor(() => expect(loadRecipients).toHaveBeenCalledTimes(1));
  expect(loadRecipients).toHaveBeenCalledWith("staff", "42");
  resolve([]);
  expect(await screen.findByText("Composer ready: noreply@karlbruder.com")).toBeVisible();
  expect(loadRecipients).toHaveBeenCalledTimes(1);
});
