import { describe, expect, it } from "vitest";
import { parseCompetitorCsv } from "@/features/brackets/components/competitor-csv";

describe("competitor CSV", () => {
  it("reads Brazilian CSV with header and CRLF", () => {
    expect(parseCompetitorCsv("nome;escola\r\nAna;Karlbrüder\r\nJoão;Outra"))
      .toEqual([{ name: "Ana", club: "Karlbrüder" }, { name: "João", club: "Outra" }]);
  });

  it("reads BOM, quoted separators and escaped quotes", () => {
    expect(parseCompetitorCsv('\uFEFFNome,Escola\n"Silva, Ana","Clube ""A"""'))
      .toEqual([{ name: "Silva, Ana", club: 'Clube "A"' }]);
  });

  it("accepts files without a header", () => {
    expect(parseCompetitorCsv("Ana,Clube\n\n")).toEqual([{ name: "Ana", club: "Clube" }]);
  });

  it("reads optional years of practice, including zero and blank cells", () => {
    expect(parseCompetitorCsv("nome;escola;anos_de_pratica\nAna;Clube;6\nBia;Outro;\nCaio;Terceiro;0"))
      .toEqual([{ name: "Ana", club: "Clube", experience: 6 }, { name: "Bia", club: "Outro" }, { name: "Caio", club: "Terceiro", experience: 0 }]);
  });

  it("preserves separate rows for athletes with the same name and school", () => {
    expect(parseCompetitorCsv("Ana,Clube,0\nAna,Clube,3"))
      .toEqual([{ name: "Ana", club: "Clube", experience: 0 }, { name: "Ana", club: "Clube", experience: 3 }]);
  });

  it.each(["Ana,Clube,2020", "Ana,Clube,101", "Ana,Clube,-1", "Ana,Clube,2.5", "Nome,Escola", "Ana,", "Ana,Clube,Extra", '"Ana,Clube'])(
    "rejects malformed data: %s",
    source => expect(() => parseCompetitorCsv(source)).toThrow(),
  );
});
