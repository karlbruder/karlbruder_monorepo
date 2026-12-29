import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BrowserRouter, Link } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NavigationDrawer } from "@/components/navigation-drawer";

beforeEach(() => {
  window.history.replaceState({ idx: 0 }, "", "/tournaments/42");
  vi.spyOn(HTMLDialogElement.prototype, "showModal").mockImplementation(function (this: HTMLDialogElement) { this.setAttribute("open", ""); this.querySelector<HTMLElement>("button")?.focus(); });
  vi.spyOn(HTMLDialogElement.prototype, "close").mockImplementation(function (this: HTMLDialogElement) { this.removeAttribute("open"); });
});
afterEach(() => { vi.restoreAllMocks(); });

it("switches drawer contexts without navigation and closes on Back with focus restored", async () => {
  render(<BrowserRouter><NavigationDrawer routeKey="one" tournamentContext navigation={<Link to="/tournaments">Torneios</Link>} administration={[]} workspace={{ label: "Evento longo", destinations: [{ href: "/tournaments/42", label: "Visão geral", current: true }], transitions: [] }} /></BrowserRouter>);
  const trigger = screen.getByRole("button", { name: "Menu de navegação" });
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Menu de navegação" });
  expect(within(dialog).getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  expect(within(dialog).getByRole("button", { name: "Fechar menu" })).toHaveFocus();
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
  fireEvent.keyDown(within(dialog).getByRole("button", { name: "Fechar menu" }), { key: "Tab", shiftKey: true });
  expect(within(dialog).getByRole("link", { name: "Visão geral" })).toHaveFocus();
  fireEvent.click(within(dialog).getByRole("button", { name: /Menu principal/ }));
  expect(within(dialog).getByRole("link", { name: "Torneios" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/tournaments/42");
  fireEvent.click(within(dialog).getByRole("button", { name: "Fechar menu" }));
  await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  expect(trigger).toHaveFocus();
});
