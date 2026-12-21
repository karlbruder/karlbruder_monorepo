import { describe, expect, it } from "vitest";
import { findMonomachiaTournament } from "@/features/brackets/utils/find-monomachia-tournament";

it("finds the unique 2027 Monomachia tournament", () => {
  expect(findMonomachiaTournament([
    { name: "Torneio das Flores 2027", starts_at: "2027-02-19T03:00:00Z" },
    { name: "Monomachia 2027", starts_at: "2027-01-16T03:00:00Z" },
  ])?.name).toBe("Monomachia 2027");
});
