import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TournamentCover } from "@/features/tournament/components/tournament-cover";

const cover = vi.hoisted(() => ({ url: null as string | null }));
vi.mock("@/features/tournament/hooks/use-tournament-cover", () => ({ useTournamentCover: () => ({ data: cover }) }));
afterEach(() => { cleanup(); cover.url = null; });
const props = { id: 3, name: "Torneio das Flores", startsAt: "2027-02-23T12:00:00Z", viewerKey: "guest" };

it("shows a decorative edition cover when no tournament image is published (CAT-017)", () => {
  render(<TournamentCover {...props} />);
  expect(screen.getByText("Torneio das Flores")).toBeInTheDocument();
  expect(screen.getByText("2027")).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("keeps uploaded artwork and falls back when the image cannot load", () => {
  cover.url = "https://example.test/cover.png";
  const { rerender } = render(<TournamentCover {...props} />);
  const image = screen.getByRole("img");
  expect(image).toHaveAttribute("src", cover.url);
  expect(image).toHaveAccessibleName(/Torneio das Flores/);
  fireEvent.error(image);
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByText("2027")).toBeInTheDocument();
  cover.url = "https://example.test/replacement.png";
  rerender(<TournamentCover {...props} />);
  expect(screen.getByRole("img")).toHaveAttribute("src", cover.url);
});

it("provides the same fallback on the overview without inventing an unknown year", () => {
  render(<TournamentCover {...props} startsAt="unknown" overview />);
  expect(screen.getByText("Torneio das Flores")).toBeInTheDocument();
  expect(screen.queryByText("2027")).not.toBeInTheDocument();
});

it("truncates cover names longer than 48 characters without splitting Unicode characters (CAT-017)", () => {
  const name = "🏆".repeat(49);
  render(<TournamentCover {...props} name={name} />);
  expect(screen.getByText(`${"🏆".repeat(47)}…`)).toBeInTheDocument();
  expect(screen.queryByText(name)).not.toBeInTheDocument();
});

it("keeps a 48-character cover name complete", () => {
  const name = "A".repeat(48);
  render(<TournamentCover {...props} name={name} />);
  expect(screen.getByText(name)).toBeInTheDocument();
});
