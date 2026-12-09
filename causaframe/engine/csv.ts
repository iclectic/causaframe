import { compileNotes } from "./notes";
import type { CausaDocument } from "./types";

/** A small CSV reader. Quoted commas are honoured. The text is data, never code. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.length > 200_000 ? text.slice(0, 200_000) : text;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n") {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows.slice(0, 500);
}

export function compileCsv(text: string): CausaDocument {
  const rows = parseCsv(text);
  if (rows.length < 2) {
    return compileNotes("title: Empty table\nsummary: The table had no data rows.");
  }
  const header = rows[0].map((name) => name || "column");
  const body = rows.slice(1);
  const numeric = header.findIndex((_, index) => body.every((row) => row[index] === undefined || row[index] === "" || /^-?\d+(\.\d+)?$/.test(row[index])));
  const labelIndex = header.findIndex((_, index) => index !== numeric);
  if (numeric < 0 || labelIndex < 0) {
    return compileNotes("title: Table\nsummary: A numeric column and a label column are both required before a chart is drawn.");
  }
  const lines = [
    `title: ${header[numeric]} by ${header[labelIndex]}`,
    "kicker: Data",
    `summary: Each bar is a row in the table. The number is ${header[numeric]}.`,
    "pattern: spatial-chart",
    `metaphor: Bar height is proportional to ${header[numeric]}. Compare the values in the flat reading. The 3D view keeps a shared baseline and does not use perspective.`,
  ];
  body.forEach((row, index) => {
    const label = (row[labelIndex] || `Row ${index + 1}`).replaceAll('"', "");
    const value = Number(row[numeric]);
    if (!Number.isFinite(value)) return;
    const id = `r${index + 1}`;
    lines.push(`entity ${id} "${label}" kind=quantity value=${value} unit=${header[numeric].replace(/[^a-zA-Z%]/g, "") || "value"}`);
  });
  const doc = compileNotes(lines.join("\n"));
  doc.issues = doc.issues.filter((issue) => issue.code !== "skipped");
  doc.disclaimer = "Drawn from the supplied table. Values were not rescaled except to fit the frame, and the flat reading keeps the original numbers.";
  return doc;
}
