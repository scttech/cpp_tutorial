import { DEFAULT_STANDARDS, STANDARD_IDS } from "../../../code-safety/src/index.ts";
import type { Finding, StandardId } from "../../../code-safety/src/index.ts";

// The Safety panel's logic without React: what is remembered, when the engines may run, which of their results still fit the text.

/** How long typing must pause before the instant (pattern) checks are redone. */
export const PATTERN_DEBOUNCE_MS = 300;
/** How long typing must pause before the engines run by themselves. */
export const AUTO_PAUSE_MS = 2500;
/** The least time between two automatic engine runs, however the learner types (each run starts a container). */
export const MIN_GAP_MS = 5000;

export interface SafetyPref {
  /** The Safety panel is open: markers are drawn and (with `auto`) the engines run by themselves. */
  on: boolean;
  auto: boolean;
  standards: StandardId[];
}

export const DEFAULT_PREF: SafetyPref = { on: false, auto: true, standards: DEFAULT_STANDARDS };

export function parsePref(raw: string | null): SafetyPref {
  if (!raw) return DEFAULT_PREF;
  try {
    const v = JSON.parse(raw) as Partial<SafetyPref>;
    const standards = Array.isArray(v.standards) ? v.standards.filter((s): s is StandardId => STANDARD_IDS.includes(s as StandardId)) : [];
    return { on: v.on === true, auto: v.auto !== false, standards: standards.length > 0 ? standards : DEFAULT_PREF.standards };
  } catch {
    return DEFAULT_PREF;
  }
}

/** The engines' results only describe the text they were run on: drop those for a file that has been edited since. */
export function fresh<T extends { file: string }>(items: readonly T[], analysed: Record<string, string>, current: Record<string, string>): T[] {
  return items.filter((f) => analysed[f.file] !== undefined && analysed[f.file] === current[f.file]);
}

export const sameFiles = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/** Milliseconds until the engines should run by themselves, or null when they should not. */
export function autoDelay(o: { on: boolean; auto: boolean; available: boolean; busy: boolean; dirty: boolean; hasCode: boolean; lastRunAt: number; now: number }): number | null {
  if (!o.on || !o.auto || !o.available || o.busy || !o.dirty || !o.hasCode) return null;
  return Math.max(AUTO_PAUSE_MS, o.lastRunAt + MIN_GAP_MS - o.now);
}

export interface Group {
  severity: Finding["severity"];
  label: string;
  items: Finding[];
}

export function group(findings: readonly Finding[]): Group[] {
  const labels = { high: "High", medium: "Medium", low: "Low" } as const;
  return (["high", "medium", "low"] as const)
    .map((severity) => ({ severity, label: labels[severity], items: findings.filter((f) => f.severity === severity) }))
    .filter((g) => g.items.length > 0);
}
