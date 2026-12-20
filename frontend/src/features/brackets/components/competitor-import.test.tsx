import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { CompetitorImport } from "@/features/brackets/components/competitor-import";

afterEach(() => { cleanup(); window.localStorage.clear(); });

it("displays participant import controls in English", () => {
  window.localStorage.setItem("registrationLanguage", "en");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider><CompetitorImport id={1} admin="staff" participants={[]} busy={false} act={vi.fn()} /></LanguageProvider></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Add manually" }));
  expect(screen.getByLabelText("Competitor name")).toBeInTheDocument();
  expect(screen.getByLabelText("School or club")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "+ Add competitor" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Import CSV" }));
  expect(screen.getByLabelText("CSV file")).toBeInTheDocument();
});
