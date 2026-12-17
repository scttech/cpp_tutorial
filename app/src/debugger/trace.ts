import type { DebugEnd, DebugTrace, DebugValue, DebugVar, TestResult } from "../runner/types";

// Moving through a recorded run. The whole run is recorded first (runner-image/zth-trace.py), so every debugger action is a
// search through the steps, and each has a backwards twin: step back, back over a call, back out to the caller, back to the
// previous breakpoint.

export type Action = "into" | "over" | "out" | "continue" | "back" | "backOver" | "backOut" | "backContinue" | "start" | "end";

/** A breakpoint, as the set of breakpoints holds it: "max_by.hpp:12". */
export const bpKey = (file: string, line: number): string => `${file}:${line}`;

/** What a breakpoint also asks: stop only when `condition` holds there, and only from its `hits`-th (qualifying) arrival on. */
export interface BpRule {
  condition?: string;
  hits?: number;
}

/** The breakpoints Continue stops at: plain "file:line" keys, or keys with a rule each. */
export type BreakpointSet = ReadonlySet<string> | ReadonlyMap<string, BpRule>;

const placeOf = (t: DebugTrace, i: number): string => {
  const f = t.frames[t.steps[i]!.s[0]!]!;
  return bpKey(f.file, f.line);
};

/** The step an action leads to from step i (i itself when there is nowhere to go). Breakpoints are bpKey(file, line). */
export function move(t: DebugTrace, i: number, action: Action, breakpoints: BreakpointSet = new Set()): number {
  const last = t.steps.length - 1;
  if (last < 0) return 0;
  const depth = t.steps[i]!.d;
  const find = (from: number, dir: 1 | -1, ok: (j: number) => boolean, fallback: number) => {
    for (let j = from; j >= 0 && j <= last; j += dir) if (ok(j)) return j;
    return fallback;
  };
  // A breakpoint stops when the program arrives at its line: not again while it stays on that line (a loop written on one
  // line, a callback called from it), only once it has been somewhere else.
  const arrivesAt = stopAt(t, breakpoints);
  switch (action) {
    case "into":
      return Math.min(i + 1, last);
    case "back":
      return Math.max(i - 1, 0);
    case "over": // the next line in this function (or in its caller, after a return), not inside the calls it makes
      return find(i + 1, 1, (j) => t.steps[j]!.d <= depth, last);
    case "backOver":
      return find(i - 1, -1, (j) => t.steps[j]!.d <= depth, 0);
    case "out": // back in the caller
      return find(i + 1, 1, (j) => t.steps[j]!.d < depth, last);
    case "backOut": // the caller, at the line that made this call
      return find(i - 1, -1, (j) => t.steps[j]!.d < depth, 0);
    case "continue":
      return find(i + 1, 1, arrivesAt, last);
    case "backContinue":
      return find(i - 1, -1, arrivesAt, 0);
    case "start":
      return 0;
    case "end":
      return last;
  }
}

/** Whether Continue stops when the program arrives at step j: a breakpoint is on its line, its condition (checked by the recorder
 *  when it arrived) holds, and it has been reached often enough. */
function stopAt(t: DebugTrace, breakpoints: BreakpointSet): (j: number) => boolean {
  const rules: ReadonlyMap<string, BpRule> = breakpoints instanceof Map ? breakpoints : new Map([...breakpoints].map((k) => [k, {}]));
  const arrives = (j: number) => rules.has(placeOf(t, j)) && (j === 0 || placeOf(t, j - 1) !== placeOf(t, j) || t.steps[j - 1]!.d !== t.steps[j]!.d);
  const holds = (j: number) => {
    const rule = rules.get(placeOf(t, j))!;
    if (!rule.condition) return true;
    const f = t.frames[t.steps[j]!.s[0]!]!;
    const idx = (t.conditions ?? []).findIndex((c) => c.file === f.file && c.line === f.line && c.expr === rule.condition);
    return idx < 0 || (t.steps[j]!.c ?? []).includes(idx); // not recorded with this condition: stop rather than skip silently
  };
  const qualifies = (j: number) => arrives(j) && holds(j);
  if (![...rules.values()].some((r) => (r.hits ?? 1) > 1)) return qualifies;
  // "from the Nth arrival on": the arrivals are counted from the start of the recording, per breakpoint
  const ordinal = new Map<number, number>();
  const seen = new Map<string, number>();
  for (let j = 0; j < t.steps.length; j++) {
    if (!qualifies(j)) continue;
    const k = placeOf(t, j);
    seen.set(k, (seen.get(k) ?? 0) + 1);
    ordinal.set(j, seen.get(k)!);
  }
  return (j) => ordinal.has(j) && ordinal.get(j)! >= (rules.get(placeOf(t, j))!.hits ?? 1);
}

/** Why a conditional breakpoint's condition could not be evaluated in this recording: "file:line" -> the debugger's message. */
export function conditionProblems(t: DebugTrace): Map<string, string> {
  const out = new Map<string, string>();
  (t.conditions ?? []).forEach((c, i) => {
    const msg = t.conditionErrors?.[i];
    if (msg) out.set(bpKey(c.file, c.line), msg);
  });
  return out;
}

export interface FrameView {
  fn: string;
  file: string;
  line: number;
  vars: VarView[] | null;
}

export interface VarView {
  name: string;
  type: string;
  value: DebugValue;
  /** Its value is different from the previous step (in the same call). */
  changed: boolean;
  /** It was not there at the previous step of the same call: just declared. */
  isNew: boolean;
}

export interface StepView {
  index: number;
  file: string;
  line: number;
  /** Newest first. */
  stack: FrameView[];
  /** Frames older than the recorded ones (deep recursion). */
  hiddenFrames: number;
  globals: VarView[];
  stdout: string;
  stderr: string;
}

function vars(t: DebugTrace, list: DebugVar[], before: DebugVar[] | null): VarView[] {
  const prev = new Map((before ?? []).map(([n, , v]) => [n, v]));
  return list.map(([name, type, v]) => ({
    name,
    type,
    value: t.values[v] ?? { v: "?" },
    changed: before !== null && prev.has(name) && prev.get(name) !== v,
    isNew: before !== null && !prev.has(name),
  }));
}

/** Everything the debugger shows at step i: the stack with each frame's variables, the globals, the output so far. A variable
 *  is marked as changed against the same frame (the same call, at the same depth) at the previous step. */
export function view(t: DebugTrace, i: number, out: { stdout: string; stderr: string }): StepView {
  const step = t.steps[i]!;
  const prevStep = i > 0 ? t.steps[i - 1]! : null;
  const stack = step.s.map((id, k): FrameView => {
    const f = t.frames[id]!;
    // the same call one step earlier: counted from the bottom of the stack, so a call made or returned from shifts nothing
    const fromBottom = step.d - k;
    const prevK = prevStep ? prevStep.d - fromBottom : -1;
    const prevFrame = prevStep && prevK >= 0 && prevK < prevStep.s.length ? t.frames[prevStep.s[prevK]!]! : null;
    const before = prevFrame && prevFrame.fn === f.fn ? prevFrame.vars : null;
    return { fn: f.fn, file: f.file, line: f.line, vars: f.vars ? vars(t, f.vars, before) : null };
  });
  const globalsAt = (g: number) => (g >= 0 ? t.globals[g]! : []);
  const globals = globalsAt(step.g);
  const prevGlobals = prevStep ? globalsAt(prevStep.g) : null;
  return {
    index: i,
    file: stack[0]!.file,
    line: stack[0]!.line,
    stack,
    hiddenFrames: step.d - step.s.length,
    globals: vars(t, globals, prevGlobals),
    stdout: out.stdout.slice(0, step.o),
    stderr: out.stderr.slice(0, step.e),
  };
}

const SIGNALS: Record<string, string> = {
  SIGSEGV: "a segmentation fault: it read or wrote memory it does not own (a null or dangling pointer, an index out of range?)",
  SIGABRT: "abort: often an exception nobody caught, or a failed assert (see stderr)",
  SIGFPE: "an arithmetic error, such as an integer division by zero",
  SIGBUS: "a bus error: a bad memory access",
  SIGILL: "an illegal instruction (often undefined behaviour, such as falling off the end of a function that returns a value)",
  SIGKILL: "SIGKILL: it was killed, perhaps for using too much memory",
};

/** How the recording ends, in words. */
export function describeEnd(end: DebugEnd, steps: number): { text: string; problem: boolean } {
  switch (end.reason) {
    case "exited":
      return { text: `The program ended with exit code ${end.exitCode ?? 0}.`, problem: false };
    case "signal":
      return { text: `The program crashed here with ${end.signal ? SIGNALS[end.signal] ?? end.signal : "a signal"}.`, problem: true };
    case "time":
      return { text: "The recording stopped at the time limit with the program still running: an endless loop, or a long wait? This is where it was.", problem: true };
    case "steps":
      return { text: `The recording stopped after ${steps.toLocaleString()} steps; the program carried on but is not recorded beyond this point.`, problem: false };
    case "size":
      return { text: "The recording stopped here because it grew too large (many large variables); the program is not recorded beyond this point.", problem: false };
    case "error":
      return { text: end.message ? `The debugger stopped unexpectedly: ${end.message}` : "The debugger stopped unexpectedly.", problem: true };
  }
}

/** The lines a harness test prints for the runner ("@@ZTH {...}"): the debugger shows the test's result instead. */
export const withoutProtocol = (text: string): string =>
  text
    .split("\n")
    .filter((l) => !l.startsWith("@@ZTH "))
    .join("\n");

/** How the recording of one test ends: the test's own verdict when it gave one, else how the program ended. */
export function describeTestEnd(end: DebugEnd, steps: number, result: TestResult | undefined, stdout: string): { text: string; problem: boolean } {
  if (result?.status === "pass") return { text: "The test passed.", problem: false };
  if (result?.status === "fail") return { text: `The test failed: ${result.message ?? "(no message)"}`, problem: true };
  if (stdout.includes('@@ZTH {"event":"missing"}'))
    return { text: "This test was not found among the lesson's tests. Run the tests again, then debug it from the new results.", problem: true };
  return describeEnd(end, steps);
}
