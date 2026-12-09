import { readFileSync, writeFileSync } from "node:fs";
import { compileCache, type ResidentLevel } from "../engine/cache";
import { compileSource } from "../engine/code";
import { compileCsv } from "../engine/csv";
import { compileNotes } from "../engine/notes";
import { hasErrors, report } from "../engine/validate";
import type { CausaDocument } from "../engine/types";

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function printReport(doc: CausaDocument) {
  const issues = report(doc);
  for (const issue of issues) console.log(`${issue.level}\t${issue.code}\t${issue.message}`);
  const out = arg("--out");
  if (out) writeFileSync(out, JSON.stringify(doc, null, 2));
  console.log(`${doc.id}\t${doc.duration.toFixed(2)}s\t${doc.pattern}\t${hasErrors(issues) ? "invalid" : "ok"}`);
  if (hasErrors(issues)) process.exitCode = 1;
}

function compileFile(file: string): CausaDocument {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".json")) {
    const parsed = JSON.parse(text) as CausaDocument;
    if (parsed.format !== "causaframe") throw new Error("JSON is not a CausaFrame document.");
    return parsed;
  }
  if (file.endsWith(".csv") || file.endsWith(".tsv")) return compileCsv(text);
  if (/\.(ts|tsx|js|jsx)$/.test(file)) return compileSource(file, text);
  return compileNotes(text);
}

const [command, file] = process.argv.slice(2);
const resident = arg("--resident");
if (command === "cache") {
  const level = resident === "l1" || resident === "l2" || resident === "l3" || resident === "dram" ? resident : "l3";
  printReport(compileCache({ resident: level as ResidentLevel }));
} else if ((command === "compile" || command === "validate") && file && !file.startsWith("--")) {
  printReport(compileFile(file));
} else {
  console.log(`Usage:
  npm run cf -- cache --resident l3 [--out scene.json]
  npm run cf -- compile <file>
  npm run cf -- validate <file>

Files: .md .txt .cf notes, .csv tables, .ts/.js source (syntax only), .json scene projects.`);
  process.exitCode = command ? 1 : 0;
}
