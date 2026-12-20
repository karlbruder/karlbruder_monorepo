import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { TournamentCreateForm } from "@/features/brackets/components/tournament-create-form";

afterEach(() => { cleanup(); window.localStorage.clear(); });

it("shows creation and scoring controls in English", () => {
  window.localStorage.setItem("registrationLanguage", "en");
  render(<LanguageProvider><TournamentCreateForm onSubmit={vi.fn()} onCancel={vi.fn()} /></LanguageProvider>);
  expect(screen.getByRole("heading", { name: "Create tournament" })).toBeInTheDocument();
  expect(screen.getByLabelText("Tournament name")).toBeInTheDocument();
  expect(screen.getByRole("group", { name: "Scoring calculation" })).toBeInTheDocument();
  expect(screen.getByLabelText("Specific control point value")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});
