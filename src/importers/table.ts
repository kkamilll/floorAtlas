const MAX_FILE_MB = 10;

/** Dzieli CSV na komórki; separator (średnik, przecinek, tabulator) rozpoznaje po pierwszym wierszu. */
export function parseCSV(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const separator = [';', '\t', ','].reduce((best, s) =>
    firstLine.split(s).length > firstLine.split(best).length ? s : best
  );

  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = '';
      quoted = true;
    } else if (char === separator || char === '\n') {
      rows.at(-1)!.push(cell);
      cell = '';
      if (char === '\n') rows.push([]);
    } else if (char !== '\r') cell += char;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

/** Excel zapisuje CSV w UTF-8 albo, przy starszym formacie, w Windows-1250. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1250').decode(bytes);
  }
}

function toText(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  // Apostrof przed znakiem formuły dodaje nasz eksport CSV.
  return String(value ?? '')
    .trim()
    .replace(/^'(?=[=+\-@])/, '');
}

/** Wczytuje pierwszy arkusz pliku .xlsx albo plik .csv jako tabelę tekstów, bez pustych wierszy. */
export async function readTable(file: File): Promise<string[][]> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Plik jest za duży (limit: ${MAX_FILE_MB} MB).`);
  if (/\.xls$/i.test(file.name)) {
    throw new Error('Stary format .xls nie jest obsługiwany. Zapisz plik w Excelu jako .xlsx.');
  }

  let rows: unknown[][];
  if (/\.xlsx$/i.test(file.name)) {
    // Osobny fragment kodu, pobierany dopiero przy imporcie. Wariant bez wątków nie wymaga luzowania CSP.
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    try {
      rows = await readSheet(await file.arrayBuffer());
    } catch {
      throw new Error('Nie udało się odczytać pliku Excel. Sprawdź, czy nie jest uszkodzony lub zabezpieczony hasłem.');
    }
  } else {
    rows = parseCSV(decodeText(await file.arrayBuffer()));
  }
  const table = rows.map((row) => row.map(toText)).filter((row) => row.some(Boolean));
  if (table.length < 2) throw new Error('Plik jest pusty. Potrzebny jest wiersz nagłówków i co najmniej jedno urządzenie.');
  return table;
}
