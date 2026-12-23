import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { LanguageProvider } from "@/components/language-provider";
import { ArenaSettings } from "@/features/tournament/components/arena-settings";
import type { BracketArena } from "@/features/tournament/types/bracket-settings";

function Harness({ initial = [] }: { initial?: BracketArena[] }) {
  const [arenas, setArenas] = useState(initial);
  return <LanguageProvider><ArenaSettings value={arenas} onChange={setArenas} /></LanguageProvider>;
}

function pointerEvent(type: string, pointerType: string) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  return event;
}

function rect(width: number, height: number): DOMRect {
  return {
    x: 0, y: 0, left: 0, top: 0, width, height,
    right: width, bottom: height, toJSON: () => ({}),
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("opens the arena fields by keyboard and preserves details when increasing the count", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-19T00:00:00-03:00"));
  render(<Harness />);
  const checkbox = screen.getByRole("checkbox", { name: "Definir Arena" });
  expect(checkbox).not.toBeChecked();
  expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();

  fireEvent.keyDown(checkbox, { key: " " });
  // Keyboard-synthesized clicks have detail 0.
  fireEvent.click(checkbox, { detail: 0 });

  expect(checkbox).toBeChecked();
  const arena = within(screen.getByRole("group", { name: "Arena 1" }));
  fireEvent.change(arena.getByRole("textbox", { name: "Clube" }), { target: { value: "Karlbrüder" } });
  fireEvent.change(arena.getByRole("textbox", { name: "Nome do juiz" }), { target: { value: "Ana" } });

  fireEvent.change(screen.getByRole("spinbutton", { name: "Quantidade de arenas" }), { target: { value: "3" } });
  expect(screen.getAllByRole("group")).toHaveLength(3);
  expect(arena.getByRole("textbox", { name: "Clube" })).toHaveValue("Karlbrüder");
  expect(arena.getByRole("textbox", { name: "Nome do juiz" })).toHaveValue("Ana");

  fireEvent.click(checkbox, { detail: 0 });
  expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  fireEvent.click(checkbox, { detail: 0 });
  expect(screen.getAllByRole("group")).toHaveLength(3);
});

it("TC-008: renders a normal clickable checkbox through January 18 in Brasília", () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(
    Date.parse("2027-01-18T23:59:59.999-03:00"),
  );
  render(<Harness />);
  const checkbox = screen.getByRole("checkbox", { name: "Definir Arena" });
  const label = checkbox.closest("label")!;
  expect(label).toHaveClass("arena-static-toggle");
  expect(label).not.toHaveAttribute("data-corner");
  expect(label.closest(".arena-settings")).toHaveAttribute("data-arena-dodge", "inactive");

  fireEvent(label, pointerEvent("pointermove", "mouse"));
  expect(label).not.toHaveAttribute("data-corner");
  fireEvent(checkbox, pointerEvent("pointerdown", "mouse"));
  fireEvent.click(checkbox, { detail: 1 });
  expect(checkbox).toBeChecked();
  expect(screen.getByRole("spinbutton")).toBeInTheDocument();

  fireEvent(checkbox, pointerEvent("pointerdown", "mouse"));
  fireEvent.click(checkbox, { detail: 1 });
  expect(checkbox).not.toBeChecked();

  // The cutoff also applies to a form that remained open overnight.
  clock.mockReturnValue(Date.parse("2027-01-19T00:00:00-03:00"));
  act(() => { window.dispatchEvent(new Event("focus")); });
  const dodgingCheckbox = screen.getByRole("checkbox", { name: "Definir Arena" });
  const dodgingLabel = dodgingCheckbox.closest("label")!;
  expect(dodgingLabel).toHaveClass("arena-dodging-toggle");
  expect(dodgingLabel.closest(".arena-settings")).toHaveAttribute("data-arena-dodge", "active");

  const track = dodgingLabel.parentElement!;
  vi.spyOn(track, "getBoundingClientRect").mockReturnValue(rect(440, 100));
  vi.spyOn(dodgingLabel, "getBoundingClientRect").mockReturnValue(rect(140, 42));
  fireEvent(track, pointerEvent("pointermove", "mouse"));
  expect(dodgingLabel).toHaveAttribute("data-corner", "bottom-right");
  fireEvent(dodgingCheckbox, pointerEvent("pointerdown", "mouse"));
  fireEvent.click(dodgingCheckbox, { detail: 1 });
  expect(dodgingCheckbox).not.toBeChecked();
});

it("dodges an approaching mouse and ignores mouse clicks, but allows touch", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-19T00:00:00-03:00"));
  render(<Harness />);
  const checkbox = screen.getByRole("checkbox", { name: "Definir Arena" });
  const label = checkbox.closest("label")!;
  const track = label.parentElement!;
  vi.spyOn(track, "getBoundingClientRect").mockReturnValue(rect(440, 100));
  vi.spyOn(label, "getBoundingClientRect").mockReturnValue(rect(140, 42));

  fireEvent(track, pointerEvent("pointermove", "mouse"));
  expect(label).toHaveAttribute("data-corner", "bottom-right");
  fireEvent(checkbox, pointerEvent("pointerdown", "mouse"));
  fireEvent.click(checkbox, { detail: 1 });
  expect(checkbox).not.toBeChecked();

  fireEvent(checkbox, pointerEvent("pointerdown", "touch"));
  fireEvent.click(checkbox, { detail: 1 });
  expect(checkbox).toBeChecked();
});

it("displays saved clubs and judges in management", () => {
  render(<Harness initial={[
    { number: 1, club: "Karlbrüder", judge_name: "Ana" },
    { number: 2, club: "Stahlfechter", judge_name: "Carlos" },
  ]} />);
  expect(screen.getByRole("checkbox")).toBeChecked();
  expect(screen.getByRole("spinbutton")).toHaveValue(2);
  expect(screen.getByDisplayValue("Karlbrüder")).toBeInTheDocument();
  expect(screen.getByDisplayValue("Carlos")).toBeInTheDocument();
});

it("places the arena count beside the checkbox and judge before club", () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2027-01-18T12:00:00-03:00"));
  render(<Harness initial={[{ number: 1, club: "", judge_name: "" }]} />);
  const toggle = screen.getByRole("checkbox", { name: "Definir Arena" });
  const count = screen.getByRole("spinbutton", { name: "Quantidade de arenas" });
  const row = toggle.closest(".arena-settings-row")!;
  expect(row).toContainElement(count);
  const fields = within(screen.getByRole("group", { name: "Arena 1" })).getAllByRole("textbox");
  expect(fields[0]).toHaveAccessibleName("Nome da arena");
  expect(fields[1]).toHaveAccessibleName("Nome do juiz");
  expect(fields[2]).toHaveAccessibleName("Clube");
});
