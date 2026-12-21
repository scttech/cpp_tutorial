// The vocabulary of the module. Nothing here knows about the course app, the runner or a browser.

export type StandardId = "cwe" | "cert" | "misra-cpp-2023" | "autosar" | "misra-c" | "misra-cpp-2008" | "do-178c";

/** The standards a rule can be cross-referenced to (DO-178C is handled separately: see Topic.objective). */
export type RuleStandardId = Exclude<StandardId, "do-178c">;

export interface Standard {
  id: StandardId;
  name: string;
  /** The edition or list the ids in the catalog were written against. */
  edition: string;
  /** Where the official document lives. We link, we never copy its text. */
  url: string;
  /** What a reader must know before trusting a mapping. */
  note: string;
}

/** A reference to one rule of a standard. `related` marks a looser match: the rule is about the same hazard but not the same check. */
export interface RuleRef {
  id: string;
  related: boolean;
}

export type Severity = "high" | "medium" | "low";

/** What an engine (a tool run inside the sandbox) can detect for a topic. */
export interface Detector {
  tool: "clang-tidy" | "cppcheck";
  check: string;
}

/** A pattern the in-browser matcher looks for. Runs on code with comments (and, unless `text`, string contents) blanked out. */
export interface PatternRule {
  re: RegExp;
  /** Match against the text with string literals kept (comments are always blanked). */
  text?: boolean;
  /** Shown instead of the topic's title for this pattern. */
  message?: string;
}

/** The DO-178C section 6.3.4 review of source code that a topic is evidence for. */
export type Objective = "c" | "d" | "f";

/** One hazard, written once. Rules of every standard, engine checks and patterns that point at it are attached to it. */
export interface Topic {
  id: string;
  title: string;
  /** Why it is a problem. Our own words. */
  why: string;
  /** What to do instead. */
  fix: string;
  severity: Severity;
  cwe: number[];
  refs: Partial<Record<Exclude<RuleStandardId, "cwe">, RuleRef[]>>;
  detect: Detector[];
  patterns: PatternRule[];
  objective: Objective;
}

export interface EngineFinding {
  tool: "clang-tidy" | "cppcheck";
  check: string;
  file: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  cwe?: number;
}

export interface Finding {
  /** Stable within one analysis. */
  id: string;
  /** The catalog topic, or "engine:<tool>/<check>" for something a tool reported that the catalog does not know. */
  topic: string;
  title: string;
  message: string;
  severity: Severity;
  file: string;
  line: number;
  column: number;
  endColumn: number;
  cwe: number[];
  /** Rule ids per standard (only for the standards in use). */
  refs: Partial<Record<Exclude<RuleStandardId, "cwe">, RuleRef[]>>;
  /** Who reported it: "pattern" and/or the tools' check ids. */
  sources: string[];
  why: string;
  fix: string;
  objective: Objective | null;
}

export interface Selection {
  standards: StandardId[];
}
