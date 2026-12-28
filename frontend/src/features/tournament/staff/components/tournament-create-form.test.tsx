import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { TournamentCreateForm } from "@/features/tournament/staff/components/tournament-create-form";
import type { TournamentDraft } from "@/features/tournament/staff/types/tournament-draft";

afterEach(() => { cleanup(); window.localStorage.clear(); });

it("shows creation and scoring controls in English", () => {
  window.localStorage.setItem("registrationLanguage", "en");
  render(<LanguageProvider><TournamentCreateForm onSubmit={vi.fn()} onCancel={vi.fn()} /></LanguageProvider>);
  expect(screen.getByRole("heading", { name: "Create tournament" })).toBeInTheDocument();
  expect(screen.getByLabelText("Tournament name")).toBeInTheDocument();
  expect(screen.getByLabelText("Location")).toBeInTheDocument();
  expect(screen.getByLabelText("Pix key")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Longsword"));
  expect(screen.getByRole("group", { name: "Scoring calculation" })).toBeInTheDocument();
  expect(screen.getByLabelText("Specific control point value")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
});

it("collects registration windows and administrative flags with the bracket draft", async () => {
  const onSubmit = vi.fn<(draft: TournamentDraft) => Promise<void>>(async () => {});
  render(<LanguageProvider><TournamentCreateForm onSubmit={onSubmit} onCancel={vi.fn()} /></LanguageProvider>);
  fireEvent.change(screen.getByLabelText("Nome do torneio"), { target: { value: "Copa" } });
  fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Evento" } });
  fireEvent.change(screen.getByLabelText("Data de início"), { target: { value: "2027-01-17" } });
  fireEvent.change(screen.getByLabelText("Data de término"), { target: { value: "2027-01-18" } });
  fireEvent.change(screen.getByLabelText("Capacidade de participantes"), { target: { value: "16" } });
  fireEvent.change(screen.getByLabelText("Abertura das inscrições"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Encerramento das inscrições"), { target: { value: "2027-01-10" } });
  fireEvent.change(screen.getByLabelText("Local"), { target: { value: "São Paulo" } });
  fireEvent.change(screen.getByLabelText("Programação"), { target: { value: "Sábado" } });
  fireEvent.change(screen.getByLabelText("Prazo de pagamento"), { target: { value: "2027-01-12" } });
  fireEvent.change(screen.getByLabelText("Chave Pix"), { target: { value: "fixture@example.test" } });
  fireEvent.change(screen.getByLabelText("Equipamento obrigatório"), { target: { value: "Luvas" } });
  fireEvent.click(screen.getByLabelText("Torneio interno"));
  fireEvent.click(screen.getByLabelText("Espada longa"));
  fireEvent.click(screen.getByRole("button", { name: "Criar torneio" }));
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
  expect(onSubmit.mock.calls[0][0]).toMatchObject({
    name: "Copa",
    registration_opens_on: "2026-11-01",
    registration_closes_on: "2027-01-10",
    is_internal: true,
    is_registration_closed: false,
    location: "São Paulo",
    schedule: "Sábado",
    payment_due_on: "2027-01-12",
    pix_key: "fixture@example.test",
    equipment_requirements: "Luvas",
  });
});
