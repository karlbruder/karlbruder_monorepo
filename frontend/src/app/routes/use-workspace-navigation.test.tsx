import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import * as tournaments from "@/features/tournament/api/tournament-event";
import { useWorkspaceNavigation } from "@/app/routes/use-workspace-navigation";

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

function wrapper(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{children}</MemoryRouter></QueryClientProvider>;
}

it("uses the selected staff tournament and marks its active section", async () => {
  vi.spyOn(tournaments, "getTournament").mockResolvedValue({ id: 42, name: "Evento", slug: "evento", starts_at: "2030-01-01", ends_at: null, is_internal: false, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, location: null, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  const result = renderHook(() => useWorkspaceNavigation("admin", true), { wrapper: wrapper("/staff/tournaments/42/waitlist") });
  await waitFor(() => expect(result.result.current.workspace?.label).toBe("Evento"));
  expect(result.result.current.workspace?.destinations.find(item => item.current)?.href).toBe("/staff/tournaments/42/waitlist");
  expect(result.result.current.workspace?.transitions.map(item => item.href)).toContain("/tournaments/42");
});

it("does not expose staff destinations to a non-admin", () => {
  const result = renderHook(() => useWorkspaceNavigation("athlete", false), { wrapper: wrapper("/staff/tournaments/42") });
  expect(result.result.current.workspace).toBeUndefined();
});

it("hides competition destinations before a public tournament starts", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
  vi.spyOn(tournaments, "getTournament").mockResolvedValue({ id: 42, name: "Evento", slug: "evento", starts_at: "2027-01-16T12:00:00Z", is_internal: false, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  const result = renderHook(() => useWorkspaceNavigation(undefined, false), { wrapper: wrapper("/tournaments/42") });
  await waitFor(() => expect(result.result.current.workspace?.label).toBe("Evento"));
  expect(result.result.current.workspace?.destinations.map(item => item.href)).toEqual(["/tournaments/42", "/tournaments/42/registration"]);
});

it("shows released public phases and preserves the selected discipline", async () => {
  vi.spyOn(tournaments, "getTournament").mockResolvedValue({ id: 42, name: "Evento", slug: "evento", starts_at: "2020-01-01T12:00:00Z", is_internal: false, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  const result = renderHook(() => useWorkspaceNavigation("admin", true), { wrapper: wrapper("/tournaments/42?view=finals&discipline=sabre") });
  await waitFor(() => expect(result.result.current.workspace?.label).toBe("Evento"));
  expect(result.result.current.workspace?.destinations.find(item => item.current)?.href).toBe("/tournaments/42?view=finals&discipline=sabre");
  expect(result.result.current.workspace?.destinations.find(item => item.href.includes("registration"))?.href).toBe("/tournaments/42/registration?discipline=sabre");
  expect(result.result.current.workspace?.transitions.at(-1)?.href).toBe("/staff/tournaments/42?discipline=sabre");
});

it("shows competition destinations to a member after an internal tournament starts", async () => {
  vi.spyOn(tournaments, "getTournament").mockResolvedValue({ id: 42, name: "Interno", slug: "interno", starts_at: "2020-01-01T12:00:00Z", is_internal: true, location: null, registration_opens_on: null, registration_closes_on: null, is_registration_closed: false, equipment_requirements: null, acceptance_content: {} as never, acceptance_tokens: {} as never });
  const result = renderHook(() => useWorkspaceNavigation("member", false), { wrapper: wrapper("/tournaments/42") });
  await waitFor(() => expect(result.result.current.workspace?.label).toBe("Interno"));
  expect(result.result.current.workspace?.destinations.map(item => item.href)).toContain("/tournaments/42?view=qualification");
});
