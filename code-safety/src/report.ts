import { OBJECTIVES, STANDARDS, isTop25, ruleUrl, standard } from "./standards.ts";
import { topicsFor } from "./select.ts";
import type { Finding, Objective, RuleStandardId, StandardId } from "./types.ts";

export interface ReportInput {
  files: Record<string, string>;
  findings: Finding[];
  standards: StandardId[];
  /** Which engines ran. "pattern" is the in-browser matcher. */
  ran: { patterns: boolean; clangTidy: boolean; cppcheck: boolean };
  /** An ISO date-time. */
  when: string;
  incomplete?: boolean;
}

/** FNV-1a over the files in name order: lets a reader see that two reports were made from the same text. It is a fingerprint, not a security hash. */
export function fingerprint(files: Record<string, string>): string {
  let h = 0x811c9dc5;
  for (const name of Object.keys(files).sort()) {
    for (const ch of name + "\0" + files[name] + "\0") {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193);
    }
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** How much of each standard the catalog touches. Counts are rules named in the catalog, not the size of the standard. */
export function coverage(standards: readonly StandardId[]): { standard: StandardId; exact: number; related: number; cwes: number }[] {
  const topics = topicsFor(standards);
  return standards
    .filter((s) => s !== "do-178c")
    .map((s) => {
      const exact = new Set<string>();
      const related = new Set<string>();
      const cwes = new Set<number>();
      for (const t of topics) {
        if (s === "cwe") for (const c of t.cwe) cwes.add(c);
        else for (const r of t.refs[s as Exclude<RuleStandardId, "cwe">] ?? []) (r.related ? related : exact).add(r.id);
      }
      for (const id of exact) related.delete(id);
      return { standard: s, exact: exact.size, related: related.size, cwes: cwes.size };
    });
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function refLine(f: Finding): string {
  const parts: string[] = [];
  if (f.cwe.length) parts.push("CWE " + f.cwe.map((c) => `${c}${isTop25(c) ? " (Top 25)" : ""}`).join(", "));
  for (const [std, rs] of Object.entries(f.refs) as [RuleStandardId, { id: string; related: boolean }[]][])
    parts.push(`${standard(std).name}: ` + rs.map((r) => r.id.replace(/^~/, "") + (r.related ? " (related)" : "")).join(", "));
  return parts.join("; ");
}

/** An evidence report in Markdown: what was checked, what was found, and how that bears on the DO-178C source-code review objectives. */
export function evidenceReport(input: ReportInput): string {
  const { findings, standards } = input;
  const topics = topicsFor(standards);
  const L: string[] = [];
  L.push("# Static analysis report", "");
  L.push(`- Date: ${input.when}`);
  L.push(`- Source fingerprint (FNV-1a): \`${fingerprint(input.files)}\` over ${Object.keys(input.files).length} file(s): ${Object.keys(input.files).sort().join(", ")}`);
  L.push(`- Engines: ${[input.ran.patterns && "built-in patterns", input.ran.clangTidy && "clang-tidy", input.ran.cppcheck && "cppcheck"].filter(Boolean).join(", ") || "none"}`);
  L.push(`- Standards selected: ${standards.map((s) => standard(s).name).join("; ")}`);
  L.push(`- Hazard topics checked: ${topics.length}`);
  if (input.incomplete) L.push("- **The code did not compile cleanly, so the tools may have analysed only part of it. Fix the compile errors and run again.**");
  L.push("");
  L.push("## Result", "");
  if (findings.length === 0) L.push("The configured checks reported **no findings**. That means these checks found nothing; it is not evidence that the code is free of defects or compliant with any standard.", "");
  else {
    const n = (s: string) => findings.filter((f) => f.severity === s).length;
    L.push(`${findings.length} finding(s): ${n("high")} high, ${n("medium")} medium, ${n("low")} low.`, "");
    L.push("| # | Where | Severity | Finding | References |", "|---|---|---|---|---|");
    findings.forEach((f, i) => L.push(`| ${i + 1} | ${cell(f.file)}:${f.line} | ${f.severity} | ${cell(f.title)}: ${cell(f.message)} | ${cell(refLine(f))} |`));
    L.push("");
  }
  if (standards.includes("do-178c")) {
    L.push("## DO-178C source-code review objectives", "");
    L.push("DO-178C (section 6.3.4, Table A-5) asks for a review of the source code against several objectives. Automated checks can contribute evidence to three of them. They do not replace the review, and they do not touch requirements compliance, architecture compliance or traceability.", "");
    L.push("| Objective | Table A-5 | Hazard topics checked | Findings |", "|---|---|---|---|");
    for (const o of Object.keys(OBJECTIVES) as Objective[]) {
      const meta = OBJECTIVES[o];
      L.push(`| ${meta.section} ${meta.title} | ${meta.tableA5} | ${topics.filter((t) => t.objective === o).length} | ${findings.filter((f) => f.objective === o).length} |`);
    }
    L.push("");
    L.push("### Tool qualification (DO-330)", "");
    L.push("This tool is **not qualified**. Its output must be reviewed by a person, and it cannot be used to eliminate or reduce any verification activity. If a project wanted to take credit for it, DO-330 would apply: a verification tool that cannot insert errors into the software falls under criterion 3, which calls for tool qualification level 5 (TQL-5) at software levels A to D. Confirm the level with your certification liaison; this document does not claim it.", "");
  }
  L.push("## What the checks cover", "");
  L.push("Counts are rules named by this catalog, not the size of each standard. Many rules in every standard need a human, a design view or whole-program analysis and are not checked here at all.", "");
  L.push("| Standard | Edition | Rules checked (exact) | Rules touched (related) |", "|---|---|---|---|");
  for (const c of coverage(standards)) {
    const s = standard(c.standard);
    L.push(`| [${s.name}](${s.url}) | ${cell(s.edition)} | ${c.standard === "cwe" ? `${c.cwes} weakness ids` : c.exact} | ${c.standard === "cwe" ? "" : c.related} |`);
  }
  L.push("");
  L.push("## Limits", "");
  L.push("- A result with no findings is **not** a statement of compliance with MISRA, AUTOSAR, CERT, CWE or DO-178C.");
  L.push("- Rule texts are not reproduced. Each id links to, or names, the official document; the wording in this report is our own paraphrase.");
  L.push("- The mapping of findings to rule ids was written from the published numbering and has not been audited against the licensed documents. Review it before relying on it.");
  L.push(`- ${standard("cwe").edition}.`);
  L.push("- Findings that carry a CWE id from cppcheck use cppcheck's own mapping.");
  L.push("", "## Rule references", "");
  const seen = new Set<string>();
  for (const f of findings)
    for (const [std, rs] of Object.entries(f.refs) as [RuleStandardId, { id: string }[]][])
      for (const r of rs) {
        const key = std + r.id;
        if (seen.has(key)) continue;
        seen.add(key);
        L.push(`- ${standard(std).name} ${r.id.replace(/^~/, "")}: ${ruleUrl(std, r.id)}`);
      }
  if (seen.size === 0) L.push("(none)");
  L.push("");
  void STANDARDS;
  return L.join("\n");
}
