import { describe, expect, it } from "vitest";
import { parseCompetitorCsv } from "./competitor-csv";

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

  it.each(["Nome,Escola", "Ana,", "Ana,Clube,Extra", "Ana,Clube\n ana , clube", '"Ana,Clube'])(
    "rejects malformed or duplicate data: %s",
    source => expect(() => parseCompetitorCsv(source)).toThrow(),
  );
});
