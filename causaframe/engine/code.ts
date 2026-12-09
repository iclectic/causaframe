import ts from "typescript";
import { compileNotes } from "./notes";
import type { CausaDocument } from "./types";

/**
 * Reads a TypeScript or JavaScript source file as syntax only.
 * It does not evaluate, transpile-for-run, or follow instructions in comments.
 */
export function compileSource(filename: string, source: string): CausaDocument {
  const clipped = source.length > 100_000 ? source.slice(0, 100_000) : source;
  const file = ts.createSourceFile(filename, clipped, ts.ScriptTarget.Latest, true, filename.endsWith(".tsx") || filename.endsWith(".jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const functions = new Set<string>();
  const calls: { caller: string; callee: string }[] = [];

  const visit = (node: ts.Node, caller: string | null) => {
    if (ts.isFunctionDeclaration(node) && node.name) {
      functions.add(node.name.text);
      ts.forEachChild(node, (child) => visit(child, node.name!.text));
      return;
    }
    if (ts.isCallExpression(node) && caller && ts.isIdentifier(node.expression)) {
      calls.push({ caller, callee: node.expression.text });
    }
    ts.forEachChild(node, (child) => visit(child, caller));
  };
  visit(file, null);

  for (const call of calls) functions.add(call.callee);
  const names = [...functions].filter((name) => /^[$A-Za-z_][\w$]*$/.test(name)).slice(0, 40);
  if (names.length < 2) {
    const doc = compileNotes(`title: ${filename}\nsummary: Not enough function structure was visible to draw a call graph.`);
    doc.issues.push({ level: "warning", code: "code", message: "The source did not declare enough functions to layout." });
    return doc;
  }
  const lines = [
    `title: Calls in ${filename}`,
    "kicker: Source structure",
    "summary: Boxes are functions named in the file. A line is a call written in the source. A call in the text is not a runtime trace and is not a cause.",
    "pattern: spatial-network",
    "metaphor: Left to right follows how calls are nested in the file. Distance is not time, memory, or causation.",
    `source: ${filename} | Syntax only. The file was not executed.`,
  ];
  for (const name of names) {
    lines.push(`entity ${name} "${name}" kind=component`);
  }
  const seen = new Set<string>();
  for (const call of calls) {
    if (!names.includes(call.caller) || !names.includes(call.callee)) continue;
    const key = `${call.caller}->${call.callee}`;
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(`${call.caller} calls ${call.callee}.`);
  }
  const doc = compileNotes(lines.join("\n"));
  doc.relations = doc.relations.map((relation) => ({ ...relation, type: "calls", evidence: "derived" }));
  doc.events = doc.events.map((event) => ({
    ...event,
    type: "call",
    evidence: "derived",
    rule: "syntactic-call",
  }));
  doc.disclaimer = "Syntax only. The file was not run. A call written in source is not evidence of a runtime order or of causation.";
  doc.issues.push({
    level: "warning",
    code: "syntax-only",
    message: "Call edges come from the syntax tree. Comments and string literals were not treated as instructions.",
  });
  return doc;
}
