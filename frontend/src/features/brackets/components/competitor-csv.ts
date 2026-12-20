export class CsvParseError extends Error {}

export type CsvCompetitor = { name: string; club: string; experience?: number };

export function parseCompetitorCsv(source: string, en = false): CsvCompetitor[] {
  const text = source.replace(/^\uFEFF/, "");
  // Detect comma or semicolon outside quotes on the first nonempty record.
  let quoted = false;
  let commas = 0;
  let semicolons = 0;
  let seen = false;
  for (const char of text) {
    if (char === '"') { quoted = !quoted; seen = true; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (seen) break;
    } else {
      if (!quoted && char === ",") commas++;
      if (!quoted && char === ";") semicolons++;
      if (char.trim()) seen = true;
    }
  }
  const delimiter = semicolons > commas ? ";" : ",";
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let closedQuote = false;
  const pushField = () => {
    row.push(field.trim());
    field = "";
    closedQuote = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some(Boolean) || row.length > 1) records.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; closedQuote = true; }
      } else field += char;
    } else if (char === delimiter) pushField();
    else if (char === "\n" || char === "\r") {
      pushRow();
      if (char === "\r" && text[i + 1] === "\n") i++;
    } else if (char === '"') {
      if (field.trim() || closedQuote) throw new CsvParseError(en ? "Invalid quotation marks in the CSV." : "Aspas inválidas no CSV.");
      field = "";
      inQuotes = true;
    } else {
      if (closedQuote && char.trim()) throw new CsvParseError(en ? "Unexpected text after quotation marks in the CSV." : "Texto inesperado após aspas no CSV.");
      field += char;
    }
  }
  if (inQuotes) throw new CsvParseError(en ? "The CSV contains unclosed quotation marks." : "O CSV contém aspas não fechadas.");
  pushRow();
  const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase();
  const first = records[0];
  const hasHeader = (first?.length === 2 || first?.length === 3) &&
    ["nome", "name"].includes(normalize(first[0])) &&
    ["escola", "clube", "school", "club"].includes(normalize(first[1]));
  const data = hasHeader ? records.slice(1) : records;
  if (!data.length) throw new CsvParseError(en ? "The CSV contains no competitors." : "O CSV não contém competidores.");
  if (data.length > 60) throw new CsvParseError(en ? "Import at most 60 competitors per file." : "Importe no máximo 60 competidores por arquivo.");
  return data.map((columns, index) => {
    const number = index + (hasHeader ? 2 : 1);
    if (![2, 3].includes(columns.length) || columns.slice(0, 2).some(value => !value || [...value].length > 200 || /[\r\n]/.test(value))) {
      throw new CsvParseError(en ? `Row ${number}: enter a name, school and optional years of practice.` : `Registro ${number}: informe nome, escola e, opcionalmente, anos de prática.`);
    }
    const [name, club, years] = columns;
    const experience = years ? Number(years) : undefined;
    if (years && (!/^\d{1,3}$/.test(years) || Number(years) > 100)) {
      throw new CsvParseError(en ? `Row ${number}: enter a whole number of years from 0 to 100, or leave it blank.` : `Registro ${number}: informe de 0 a 100 anos de prática (número inteiro) ou deixe em branco.`);
    }
    return experience === undefined ? { name, club } : { name, club, experience };
  });
}
