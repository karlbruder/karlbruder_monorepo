import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { CompetitorImport } from "@/features/brackets/staff/components/competitor-import";
import { fakeBracketActions } from "@/testing/fake-bracket-actions";

afterEach(() => { cleanup(); window.localStorage.clear(); });

it("displays participant import controls in English", () => {
  window.localStorage.setItem("registrationLanguage", "en");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  render(<QueryClientProvider client={client}><LanguageProvider><CompetitorImport id={1} admin="staff" participants={[]} busy={false} actions={fakeBracketActions()} /></LanguageProvider></QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: "Add manually" }));
  expect(screen.getByLabelText("Competitor name")).toBeInTheDocument();
  expect(screen.getByLabelText("Club")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "+ Add competitor" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Import CSV" }));
  expect(screen.getByLabelText("CSV file")).toBeInTheDocument();
});
