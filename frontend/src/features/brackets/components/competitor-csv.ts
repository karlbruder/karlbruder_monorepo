export type CsvParseKey =
  | "csvInvalidQuotes"
  | "csvUnexpectedAfterQuotes"
  | "csvUnclosedQuotes"
  | "csvNoCompetitors"
  | "csvTooManyCompetitors"
  | "csvRowMissingFields"
  | "csvRowInvalidYears";

export class CsvParseError extends Error {
  readonly key: CsvParseKey;
  readonly values?: { number: number };

  constructor(key: CsvParseKey, values?: { number: number }) {
    super(key);
    this.name = "CsvParseError";
    this.key = key;
    this.values = values;
  }
}

export type CsvCompetitor = { name: string; club: string; experience?: number };

export function parseCompetitorCsv(source: string): CsvCompetitor[] {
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
      if (field.trim() || closedQuote) throw new CsvParseError("csvInvalidQuotes");
      field = "";
      inQuotes = true;
    } else {
      if (closedQuote && char.trim()) throw new CsvParseError("csvUnexpectedAfterQuotes");
      field += char;
    }
  }
  if (inQuotes) throw new CsvParseError("csvUnclosedQuotes");
  pushRow();
  const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase();
  const first = records[0];
  const hasHeader = (first?.length === 2 || first?.length === 3) &&
    ["nome", "name"].includes(normalize(first[0])) &&
    ["escola", "clube", "school", "club"].includes(normalize(first[1]));
  const data = hasHeader ? records.slice(1) : records;
  if (!data.length) throw new CsvParseError("csvNoCompetitors");
  if (data.length > 60) throw new CsvParseError("csvTooManyCompetitors");
  return data.map((columns, index) => {
    const number = index + (hasHeader ? 2 : 1);
    if (![2, 3].includes(columns.length) || columns.slice(0, 2).some(value => !value || [...value].length > 200 || /[\r\n]/.test(value))) {
      throw new CsvParseError("csvRowMissingFields", { number });
    }
    const [name, club, years] = columns;
    const experience = years ? Number(years) : undefined;
    if (years && (!/^\d{1,3}$/.test(years) || Number(years) > 100)) {
      throw new CsvParseError("csvRowInvalidYears", { number });
    }
    return experience === undefined ? { name, club } : { name, club, experience };
  });
}
