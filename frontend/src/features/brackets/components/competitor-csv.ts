export type CsvCompetitor = { name: string; club: string };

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
      if (field.trim() || closedQuote) throw new Error("Aspas inválidas no CSV.");
      field = "";
      inQuotes = true;
    } else {
      if (closedQuote && char.trim()) throw new Error("Texto inesperado após aspas no CSV.");
      field += char;
    }
  }
  if (inQuotes) throw new Error("O CSV contém aspas não fechadas.");
  pushRow();
  const normalize = (value: string) => value.normalize("NFKC").trim().toLowerCase();
  const first = records[0];
  const hasHeader = first?.length === 2 &&
    ["nome", "name"].includes(normalize(first[0])) &&
    ["escola", "clube", "school", "club"].includes(normalize(first[1]));
  const data = hasHeader ? records.slice(1) : records;
  if (!data.length) throw new Error("O CSV não contém competidores.");
  if (data.length > 60) throw new Error("Importe no máximo 60 competidores por arquivo.");
  const identities = new Set<string>();
  return data.map((columns, index) => {
    const number = index + (hasHeader ? 2 : 1);
    if (columns.length !== 2 || columns.some(value => !value || [...value].length > 200 || /[\r\n]/.test(value))) {
      throw new Error(`Registro ${number}: informe exatamente duas colunas, nome e escola (até 200 caracteres cada).`);
    }
    const [name, club] = columns;
    const key = JSON.stringify([name, club].map(value => normalize(value).replace(/\s+/g, " ")));
    if (identities.has(key)) throw new Error(`Registro ${number}: competidor duplicado (${name}).`);
    identities.add(key);
    return { name, club };
  });
}
