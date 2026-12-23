// Steps: a lesson with several tasks is shown one task at a time. Pure helpers, no UI: lesson.md is cut at its step lines, a
// run's tests are sorted into steps by name, and a step is "done" when all of its tests pass.
import type { TestResult } from "../runner/types";
import type { StepMeta } from "./types";

/** `<!-- step: median -->` on a line of its own: the text from here to the next marker belongs to that step. */
export const STEP_MARKER = /^<!--\s*step:\s*([a-z0-9]+(?:-[a-z0-9]+)*)\s*-->\s*$/;

export interface StepText {
  /** Before the first marker: what every step needs to read. */
  intro: string;
  /** Step id to that step's text (without the marker line). A step with no marker has no text. */
  byId: Record<string, string>;
}

/** Cut lesson.md at its step lines. A marker that names a step the lesson does not declare is left in the text it follows. */
export function splitSteps(md: string, steps: readonly StepMeta[]): StepText {
  const known = new Set(steps.map((s) => s.id));
  const out: StepText = { intro: "", byId: {} };
  const parts: string[][] = [[]];
  const ids: (string | null)[] = [null];
  let inFence = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    const id = inFence ? null : STEP_MARKER.exec(line)?.[1];
    if (id && known.has(id)) {
      parts.push([]);
      ids.push(id);
    } else parts[parts.length - 1]!.push(line);
  }
  parts.forEach((lines, i) => {
    const text = lines.join("\n").trim();
    const id = ids[i];
    if (id === null || id === undefined) out.intro = text;
    else out.byId[id] = text;
  });
  return out;
}

/** The step a test belongs to: the one whose prefix its name starts with (the longest, if two do), else undefined (a lesson-wide test). */
export function stepOf(testName: string, steps: readonly StepMeta[]): StepMeta | undefined {
  let best: StepMeta | undefined;
  for (const s of steps) if (testName.startsWith(s.tests) && (!best || s.tests.length > best.tests.length)) best = s;
  return best;
}

/** The test's name as the student should see it inside its step: without the step's prefix. */
export function shortName(testName: string, step: StepMeta | undefined): string {
  return step ? testName.slice(step.tests.length).trimStart() || testName : testName;
}

export interface StepStatus {
  id: string;
  /** Tests of this step in the run. */
  total: number;
  passed: number;
  /** All of its tests ran and passed. */
  done: boolean;
}

/** How each step did in one run, and how the tests that belong to no step did. */
export function stepStatuses(tests: readonly Pick<TestResult, "name" | "status">[], steps: readonly StepMeta[]): { steps: StepStatus[]; rest: { total: number; passed: number } } {
  const counts = new Map<string, { total: number; passed: number }>(steps.map((s) => [s.id, { total: 0, passed: 0 }]));
  const rest = { total: 0, passed: 0 };
  for (const t of tests) {
    const c = (() => {
      const s = stepOf(t.name, steps);
      return s ? counts.get(s.id)! : rest;
    })();
    c.total++;
    if (t.status === "pass") c.passed++;
  }
  return { steps: steps.map((s) => ({ id: s.id, ...counts.get(s.id)!, done: counts.get(s.id)!.total > 0 && counts.get(s.id)!.passed === counts.get(s.id)!.total })), rest };
}

/**
 * The ids of the steps this run proves done. A run the time limit killed proves nothing (a test that never ran is not a pass), and
 * neither does a run that did not compile.
 */
export function stepsPassed(run: { compiled: boolean; timedOut: boolean; tests: readonly Pick<TestResult, "name" | "status">[] }, steps: readonly StepMeta[]): string[] {
  if (!run.compiled || run.timedOut || steps.length === 0) return [];
  return stepStatuses(run.tests, steps).steps.filter((s) => s.done).map((s) => s.id);
}

/** The step that opens first: the first one not done yet, else the first. "" for a lesson without steps. */
export function firstOpenStep(steps: readonly StepMeta[], done: ReadonlySet<string>): string {
  return (steps.find((s) => !done.has(s.id)) ?? steps[0])?.id ?? "";
}

/** The files the editor shows for a step: its own, in lesson order. Every file when the step names none or the id is not a step ("Whole lesson"). */
export function stepFiles(steps: readonly StepMeta[], id: string, all: readonly string[]): string[] {
  const own = steps.find((s) => s.id === id)?.files;
  if (!own || own.length === 0) return [...all];
  return all.filter((n) => own.includes(n));
}
