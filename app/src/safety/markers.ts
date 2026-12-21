import type * as Monaco from "monaco-editor";
import type { Finding } from "../../../code-safety/src/index.ts";

export const SAFETY_OWNER = "safety";

const SEVERITY = { high: 4, medium: 4, low: 2 } as const; // Monaco's Warning and Info: the compiler's red squiggles stay the compiler's

const refText = (f: Finding): string =>
  [f.cwe.length ? `CWE-${f.cwe.join(", CWE-")}` : "", ...Object.values(f.refs).flatMap((rs) => rs.filter((r) => !r.related).map((r) => r.id))].filter(Boolean).join(" · ");

/** Show the findings of one file as squiggles (under their own owner, so the compiler's markers are untouched). */
export function setSafetyMarkers(monaco: typeof Monaco, model: Monaco.editor.ITextModel, file: string, findings: readonly Finding[]): void {
  const markers = findings
    .filter((f) => f.file === file && f.line >= 1 && f.line <= model.getLineCount())
    .map((f) => ({
      severity: SEVERITY[f.severity],
      source: "Safety",
      message: `${f.title}\n${f.message !== f.title ? f.message + "\n" : ""}${f.fix}${refText(f) ? `\n[${refText(f)}]` : ""}`,
      startLineNumber: f.line,
      startColumn: f.column,
      endLineNumber: f.line,
      endColumn: Math.max(f.endColumn, f.column + 1),
    }));
  monaco.editor.setModelMarkers(model, SAFETY_OWNER, markers);
}
