import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import { StaffBracketSettings } from "@/features/tournament/components/staff-bracket-settings";
import type { BracketSettings } from "@/features/tournament/types/bracket-settings";
import { emptyBracketSettings } from "@/features/tournament/utils/staff-bracket-settings";

afterEach(() => { cleanup(); });

it("shows discipline choices before any bracket configuration exists", async () => {
  function Settings() {
    const [settings, setSettings] = useState<BracketSettings | null>(null);
    return <StaffBracketSettings value={settings} onChange={setSettings} disabled={false} />;
  }
  render(<LanguageProvider><Settings /></LanguageProvider>);
  expect(await screen.findByRole("checkbox", { name: "Espada longa" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Configurar chaveamento" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Formato da competição" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Espada longa" }));
  expect(screen.getByRole("heading", { name: "Formato da competição" })).toBeInTheDocument();
  expect(screen.getByLabelText("Duração da luta (segundos)")).toHaveValue(180);
  const opponents = screen.getByLabelText("Evitar atletas do mesmo clube na primeira rodada");
  const judges = screen.getByLabelText("Evitar juízes do clube dos atletas");
  expect(opponents).not.toBeChecked();
  expect(judges).not.toBeChecked();
  fireEvent.click(opponents);
  expect(opponents).toBeChecked();
  expect(judges).not.toBeChecked();
});

it("configures a positive match duration for an existing tournament discipline", async () => {
  function Settings() {
    const [settings, setSettings] = useState<BracketSettings>({ ...emptyBracketSettings(), disciplines: [{ discipline: "longsword", points: { limbs: 1, torso: 3, head: 3 } }] });
    return <StaffBracketSettings value={settings} onChange={setSettings} disabled={false} />;
  }
  render(<LanguageProvider><Settings /></LanguageProvider>);
  const input = await screen.findByLabelText("Duração da luta (segundos)");
  expect(input).toHaveValue(180);
  fireEvent.change(input, { target: { value: "240" } });
  expect(input).toHaveValue(240);
  fireEvent.change(input, { target: { value: "0" } });
  expect(screen.getByRole("alert")).toHaveTextContent("inteira e positiva");
});
