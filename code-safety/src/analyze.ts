import { blank, lineStarts, position } from "./blank.ts";
import { topicByEngine } from "./catalog.ts";
import { topicsFor } from "./select.ts";
import type { EngineFinding, Finding, RuleRef, RuleStandardId, Severity, StandardId, Topic } from "./types.ts";

const RULE_STANDARDS: Exclude<RuleStandardId, "cwe">[] = ["cert", "misra-cpp-2023", "autosar", "misra-c", "misra-cpp-2008"];

const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

function toFinding(topic: Topic, standards: ReadonlySet<StandardId>, at: { file: string; line: number; column: number; endColumn: number }, message: string, source: string): Finding {
  const refs: Finding["refs"] = {};
  for (const std of RULE_STANDARDS) {
    const r: RuleRef[] | undefined = topic.refs[std];
    if (r && standards.has(std)) refs[std] = r;
  }
  return {
    id: "", topic: topic.id, title: topic.title, message, severity: topic.severity, ...at,
    cwe: topic.cwe, refs, sources: [source], why: topic.why, fix: topic.fix, objective: topic.objective,
  };
}

/** Instant checks: patterns over the source, with comments and string contents ignored. Runs anywhere (a browser, Node), needs no sandbox. */
export function patternFindings(files: Record<string, string>, standards: readonly StandardId[]): Finding[] {
  const chosen = new Set(standards);
  const topics = topicsFor(standards).filter((t) => t.patterns.length > 0);
  const out: Finding[] = [];
  for (const [file, src] of Object.entries(files)) {
    const { code, text } = blank(src);
    const starts = lineStarts(src);
    for (const topic of topics)
      for (const p of topic.patterns) {
        const re = new RegExp(p.re.source, p.re.flags.includes("g") ? p.re.flags : p.re.flags + "g");
        const hay = p.text ? text : code;
        for (let m = re.exec(hay); m; m = re.exec(hay)) {
          if (m[0].length === 0) {
            re.lastIndex++;
            continue;
          }
          const at = position(starts, m.index);
          const lineEnd = (starts[at.line] ?? src.length + 1) - 1;
          const endColumn = Math.min(m.index + m[0].length, lineEnd) - starts[at.line - 1]! + 1;
          out.push(toFinding(topic, chosen, { file, line: at.line, column: at.column, endColumn: Math.max(endColumn, at.column + 1) }, p.message ?? topic.title, "pattern"));
        }
      }
  }
  return out;
}

export interface EngineOutcome {
  findings: Finding[];
  /** The code did not compile cleanly, so the tools may have seen only part of it. */
  incomplete: boolean;
}

/** Turn what the sandbox's tools reported into findings. A cppcheck error the catalog does not know is kept (those are real bugs); other unknown results are dropped as noise. */
export function engineFindings(raw: readonly EngineFinding[], files: Record<string, string>, standards: readonly StandardId[]): EngineOutcome {
  const chosen = new Set(standards);
  const selected = new Set(topicsFor(standards).map((t) => t.id));
  const out: Finding[] = [];
  let incomplete = false;
  for (const f of raw) {
    if (f.check.startsWith("clang-diagnostic-")) {
      if (f.severity === "error") incomplete = true;
      continue;
    }
    const topic = topicByEngine(f.tool, f.check);
    const src = files[f.file];
    const col = Math.max(f.column, 1);
    const line = Math.max(f.line, 1);
    const lineText = src?.split("\n")[line - 1] ?? "";
    const word = /^[A-Za-z_]\w*/.exec(lineText.slice(col - 1))?.[0].length ?? 1;
    const at = { file: f.file, line, column: col, endColumn: col + Math.max(word, 1) };
    if (topic) {
      if (selected.has(topic.id)) out.push(toFinding(topic, chosen, at, f.message, `${f.tool}: ${f.check}`));
    } else if (f.tool === "cppcheck" && f.severity === "error") {
      out.push({
        id: "", topic: `engine:${f.tool}/${f.check}`, title: "Defect reported by cppcheck", message: f.message, severity: "medium", ...at,
        cwe: f.cwe ? [f.cwe] : [], refs: {}, sources: [`${f.tool}: ${f.check}`], why: "cppcheck reports this as an error in the code.", fix: "Read the message, then fix or restructure the code it points at.", objective: "f",
      });
    }
  }
  return { findings: out, incomplete };
}

/** Merge findings from the pattern matcher and the engines: the same hazard on the same line is one finding, with every source named. */
export function combine(...lists: Finding[][]): Finding[] {
  const merged = new Map<string, Finding>();
  for (const f of lists.flat()) {
    const key = `${f.topic}|${f.file}|${f.line}`;
    const have = merged.get(key);
    if (!have) {
      merged.set(key, { ...f, sources: [...f.sources] });
      continue;
    }
    for (const s of f.sources) if (!have.sources.includes(s)) have.sources.push(s);
    // an engine's message says more than the pattern's, which is only the topic's title
    if (have.sources[0] === "pattern" && f.sources[0] !== "pattern") have.message = f.message;
    have.endColumn = Math.max(have.endColumn, f.endColumn);
    for (const c of f.cwe) if (!have.cwe.includes(c)) have.cwe.push(c);
  }
  const all = [...merged.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column || SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  all.forEach((f, i) => (f.id = `f${i + 1}`));
  return all;
}
