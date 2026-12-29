import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { PageHeader } from "@/components/page-header";
import { PageHeaderContext } from "@/components/page-header-context";

it("shows linked ancestors and the current page without a duplicate back link", () => {
  render(<MemoryRouter><PageHeaderContext.Provider value={[
    { label: "Administração", href: "/staff/tournaments" },
    { label: "Monomachia", href: "/staff/tournaments/42?discipline=sabre" },
  ]}><PageHeader title="Atletas" /></PageHeaderContext.Provider></MemoryRouter>);
  const breadcrumb = screen.getByRole("navigation", { name: "Caminho de navegação" });
  expect(within(breadcrumb).getByRole("link", { name: "Administração" })).toHaveAttribute("href", "/staff/tournaments");
  expect(within(breadcrumb).getByRole("link", { name: "Monomachia" })).toHaveAttribute("href", "/staff/tournaments/42?discipline=sabre");
  expect(within(breadcrumb).getByText("Atletas")).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("link", { name: "Voltar para Monomachia" })).not.toBeInTheDocument();
});
