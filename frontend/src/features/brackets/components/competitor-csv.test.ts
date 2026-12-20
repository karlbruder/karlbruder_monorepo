import { describe, expect, it } from "vitest";
import { CsvParseError, parseCompetitorCsv } from "@/features/brackets/components/competitor-csv";
import { i18n } from "@/lib/i18n";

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
    source => expect(() => parseCompetitorCsv(source)).toThrow(CsvParseError),
  );

  it("throws competition keys that the catalog can translate", () => {
    try {
      parseCompetitorCsv("Ana,Clube,101");
      throw new Error("expected CsvParseError");
    } catch (error) {
      expect(error).toBeInstanceOf(CsvParseError);
      const parseError = error as CsvParseError;
      expect(parseError.key).toBe("csvRowInvalidYears");
      expect(parseError.values).toEqual({ number: 1 });
      expect(i18n.t(parseError.key, { ns: "competition", lng: "pt", ...parseError.values }))
        .toBe("Registro 1: informe de 0 a 100 anos de prática (número inteiro) ou deixe em branco.");
      expect(i18n.t(parseError.key, { ns: "competition", lng: "en", ...parseError.values }))
        .toBe("Row 1: enter a whole number of years from 0 to 100, or leave it blank.");
    }
  });
});
