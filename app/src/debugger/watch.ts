import type { DebugTrace } from "../runner/types";

// Watch expressions: typed by the learner, evaluated by the debugger at every step of a recording. The same rule is applied by
// runner-service/src/watch.ts (which rejects a request) and runner-image/zth-trace.py (which has the last word); it is repeated
// here so that the learner is told straight away, before a run is wasted.

export const MAX_WATCHES = 8;
export const MAX_WATCH_LENGTH = 200;

/** Why this expression cannot be watched, or undefined when it can. */
export function watchProblem(expr: string): string | undefined {
  if (expr.trim() === "") return "Type an expression to watch.";
  if (expr.length > MAX_WATCH_LENGTH) return `A watch can be at most ${MAX_WATCH_LENGTH} characters.`;
  if (/[^\x20-\x7e]/.test(expr)) return "A watch can only use plain keyboard characters.";
  if (/[$`;"]/.test(expr)) return "A watch cannot use $, `, ; or double quotes.";
  if (expr.includes("++") || expr.includes("--") || /(<<|>>|[-+*/%&|^])=/.test(expr) || expr.replace(/==|!=|<=|>=/g, "  ").includes("="))
    return "A watch only looks at the program; it cannot change it (no =, ++ or --).";
  return undefined;
}

export interface WatchView {
  expr: string;
  /** "" when the expression could not be evaluated here. */
  type: string;
  value: { v: string; c?: [string, WatchView["value"]][]; more?: number };
  /** The expression could not be evaluated at this step (a variable that is not in scope yet, say). */
  error: boolean;
  /** Its value differs from the previous step. */
  changed: boolean;
}

/** The watched expressions at step i, with each one marked when its value differs from step i - 1. */
export function watchViews(t: DebugTrace, i: number): WatchView[] {
  const names = t.watches ?? [];
  const at = (k: number) => {
    const w = t.steps[k]?.w;
    return w === undefined ? null : (t.watchSets?.[w] ?? null);
  };
  const now = at(i);
  const before = i > 0 ? at(i - 1) : null;
  return names.map((expr, n) => {
    const cur = now?.[n];
    const value = (cur && t.values[cur[1]]) || { v: "?" };
    return { expr, type: cur?.[0] ?? "", value, error: value.x === true, changed: before !== null && cur !== undefined && value.x !== true && before[n]?.[1] !== cur[1] };
  });
}

/** The steps where watch n took a value it had not had just before: its runs of equal results, ignoring the steps where it could
 *  not be evaluated (inside a function where the variable is not in scope, say), which are not a change of the value. */
function runsOf(t: DebugTrace, n: number): { id: number; start: number }[] {
  const runs: { id: number; start: number }[] = [];
  t.steps.forEach((step, k) => {
    const entry = step.w === undefined ? undefined : t.watchSets?.[step.w]?.[n];
    if (!entry || t.values[entry[1]]?.x) return;
    if (runs.at(-1)?.id !== entry[1]) runs.push({ id: entry[1], start: k });
  });
  return runs;
}

/** The step where watch n next changes (dir 1), or where it changed to the value it has now (dir -1; from there, to the change
 *  before). A value that is there from the first step was not changed to, so that is not a change. null when there is none. */
export function stepOfChange(t: DebugTrace, i: number, n: number, dir: 1 | -1): number | null {
  const runs = runsOf(t, n);
  if (dir === 1) return runs.find((r) => r.start > i)?.start ?? null;
  const at = runs.findLastIndex((r) => r.start <= i);
  if (at < 0) return null;
  const found = runs[at]!.start < i ? runs[at]!.start : (runs[at - 1]?.start ?? 0);
  return found > 0 ? found : null;
}

/** One expression the learner asked to print at one step: what it was then. It stays in the list as the learner steps on. */
export interface PrintEntry {
  id: number;
  expr: string;
  type: string;
  value: WatchView["value"];
  error: boolean;
  /** 1-based, as the debugger counts steps. */
  step: number;
  /** "main.cpp:7": where the program was. */
  place: string;
}

/** The value of an expression at step i, read from the recording, when the recording has it (it was watched when it was made). */
export function printFromTrace(t: DebugTrace, i: number, expr: string, id: number): PrintEntry | null {
  const view = watchViews(t, i).find((w) => w.expr === expr);
  const step = t.steps[i];
  if (!view || !step) return null;
  const f = t.frames[step.s[0]!];
  return { id, expr, type: view.type, value: view.value, error: view.error, step: i + 1, place: f ? `${f.file}:${f.line}` : "" };
}
