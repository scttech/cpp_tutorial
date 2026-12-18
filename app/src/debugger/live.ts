import type { DebugEnd, DebugFrame, DebugStep, DebugTrace, DebugValue, DebugVar } from "../runner/types";
import { watchProblem } from "./watch";

// Live debugging: the program runs under gdb on the runner and stops where the learner says; each stop arrives as a one-step
// recording of the same shape the recorded debugger uses (runner-image/zth-live.py, runner-service/src/liveProtocol.ts).
// The stops are kept as a recording that grows, so the call stack, the variables and "changed" marks are the recorded
// debugger's own, and only the way forward differs.

/** One stop, as the runner sends it (a recording with a single step). */
export interface Snapshot {
  steps: DebugStep[];
  frames: DebugFrame[];
  globals: DebugVar[][];
  values: DebugValue[];
  watches?: string[];
  watchSets?: [type: string, value: number][][];
  memory?: boolean;
}

/** What the runner says (the "e" of each message). */
export type LiveEvent =
  | { e: "compiled"; ok: boolean; output?: string }
  | { e: "started" }
  | { e: "running" }
  | { e: "stopped"; reason: StopReason; signal?: string; note?: string; trace: Snapshot | null }
  | { e: "output"; s: "out" | "err"; d: string }
  | { e: "breakpoint"; id: number; file?: string; line?: number; error?: string }
  | { e: "console"; id: number; ok: boolean; text: string }
  | { e: "exited"; exitCode?: number; signal?: string }
  | { e: "error"; message: string; paused?: boolean; fatal?: boolean }
  | { e: "limit"; what: string }
  | { e: "ended" }
  | { e: "closed"; reason: string };

export type StopReason = "start" | "step" | "breakpoint" | "watchpoint" | "paused" | "signal" | "refresh";

/** What the browser may ask (the "t" of each message). */
export type LiveCommand =
  | { t: "step" | "next" | "finish" | "continue" | "pause" | "stop" | "eof" }
  | { t: "break"; id: number; file: string; line: number; condition?: string }
  | { t: "unbreak"; id: number }
  | { t: "watches"; list: string[] }
  | { t: "console"; id: number; text: string }
  | { t: "stdin"; d: string };

export interface LiveStart {
  t: "start";
  files: Record<string, string>;
  flags: string[];
  libs?: string[];
  input?: string;
  breakpoints: { id: number; file: string; line: number; condition?: string }[];
  watches: string[];
  memory?: boolean;
}

/** "off": no live session. "starting": connecting, compiling, running to main. "paused": stopped, waiting for a command. */
export type LivePhase = "off" | "starting" | "paused" | "running" | "ended";

export interface ConsoleEntry {
  id: number;
  text: string;
  /** The reply, once it arrives. */
  reply?: string;
  ok?: boolean;
}

export interface LiveState {
  phase: LivePhase;
  /** The stops so far, newest last (the latest MAX_STOPS). Each carries how much output there was when it happened. */
  stops: (Snapshot & { o: number; e: number })[];
  stdout: string;
  stderr: string;
  /** Why the program last stopped. */
  stop: { reason: StopReason; signal?: string; note?: string } | null;
  exit: { exitCode?: number; signal?: string } | null;
  /** The compiler's messages when the program did not build. */
  compileOutput: string | null;
  /** Why the session ended, when the runner ended it (see closedText). */
  closed: string | null;
  /** The last thing the runner could not do (a refused command), shown until the next stop. */
  problem: string | null;
  /** Things the learner should know that are not errors: a breakpoint that could not be set, output that was cut. */
  notices: string[];
  console: ConsoleEntry[];
}

export const MAX_STOPS = 40;
const MAX_OUTPUT = 1_000_000;
const MAX_CONSOLE = 100;

export const initialLive: LiveState = {
  phase: "off",
  stops: [],
  stdout: "",
  stderr: "",
  stop: null,
  exit: null,
  compileOutput: null,
  closed: null,
  problem: null,
  notices: [],
  console: [],
};

export type LiveAction = { kind: "starting" } | { kind: "reset" } | { kind: "event"; ev: LiveEvent } | { kind: "lost" } | { kind: "asked"; id: number; text: string };

const sameList = (a: readonly string[] = [], b: readonly string[] = []) => a.length === b.length && a.every((x, i) => x === b[i]);
const cap = (s: string) => (s.length > MAX_OUTPUT ? s.slice(s.length - MAX_OUTPUT) : s);

export function liveReducer(s: LiveState, a: LiveAction): LiveState {
  switch (a.kind) {
    case "starting":
      return { ...initialLive, phase: "starting" };
    case "reset":
      return initialLive;
    case "lost":
      return s.phase === "off" || s.phase === "ended" ? s : { ...s, phase: "ended", closed: s.closed ?? "lost" };
    case "asked":
      return { ...s, console: [...s.console, { id: a.id, text: a.text }].slice(-MAX_CONSOLE) };
    case "event":
      return onEvent(s, a.ev);
  }
}

function onEvent(s: LiveState, ev: LiveEvent): LiveState {
  switch (ev.e) {
    case "compiled":
      return ev.ok ? s : { ...s, phase: "ended", compileOutput: ev.output ?? "" };
    case "running":
      return { ...s, phase: "running", problem: null };
    case "stopped": {
      const stop = { reason: ev.reason, ...(ev.signal ? { signal: ev.signal } : {}), ...(ev.note ? { note: ev.note } : {}) };
      const snap = ev.trace ? { ...ev.trace, o: s.stdout.length, e: s.stderr.length } : null;
      let stops = s.stops;
      if (snap) {
        // another list of watches makes the earlier stops' watch values not line up with these: start the history again
        const changed = stops.length > 0 && !sameList(stops.at(-1)!.watches, snap.watches);
        stops = ev.reason === "refresh" && !changed ? [...stops.slice(0, -1), snap] : [...(changed ? [] : stops), snap].slice(-MAX_STOPS);
      }
      return { ...s, phase: "paused", stops, stop: ev.reason === "refresh" ? s.stop : stop, problem: null };
    }
    case "output":
      return ev.s === "out" ? { ...s, stdout: cap(s.stdout + ev.d) } : { ...s, stderr: cap(s.stderr + ev.d) };
    case "breakpoint":
      return ev.error ? { ...s, notices: [...s.notices, ev.error].slice(-5) } : s;
    case "console":
      return { ...s, console: s.console.map((c) => (c.id === ev.id ? { ...c, reply: ev.text, ok: ev.ok } : c)) };
    case "exited":
      return { ...s, phase: "ended", exit: { ...(ev.exitCode !== undefined ? { exitCode: ev.exitCode } : {}), ...(ev.signal ? { signal: ev.signal } : {}) } };
    case "error":
      return { ...s, problem: ev.message, phase: ev.paused ? "paused" : s.phase };
    case "limit":
      return { ...s, notices: [...s.notices, ev.what === "output" ? "The program printed too much, so it was stopped." : "The session reached its time limit."].slice(-5) };
    case "closed":
      return { ...s, closed: ev.reason, phase: s.phase === "off" ? s.phase : "ended" };
    case "started":
    case "ended":
      return s;
  }
}

/** How a runner-ended session is explained. "stopped", "ended" and "client" are the learner's own doing or the program's end. */
export function closedText(reason: string, limits?: { idleMs: number; totalMs: number }): string | null {
  const min = (ms: number) => `${Math.round(ms / 60_000)} minute${Math.round(ms / 60_000) === 1 ? "" : "s"}`;
  switch (reason) {
    case "idle":
      return `The live session ended because nothing was done for ${min(limits?.idleMs ?? 120_000)}. Start it again to carry on.`;
    case "time":
      return `The live session ended at its time limit of ${min(limits?.totalMs ?? 600_000)}. Start it again to carry on.`;
    case "slow":
      return "The live session ended because the page was not keeping up with the program's output.";
    case "flood":
      return "The live session ended because too many commands arrived at once.";
    case "lost":
      return "The connection to the runner was lost, so the live session ended.";
    case "shutdown":
      return "The runner is stopping, so the live session ended.";
    case "error":
      return "The live session ended because of a problem on the runner.";
    default:
      return null;
  }
}

/** The stops as one recording the debugger can show: each stop's tables are appended to the others', with the ids moved along. */
export function mergeStops(stops: LiveState["stops"], end: DebugEnd): DebugTrace {
  const trace: DebugTrace = { steps: [], frames: [], globals: [], values: [], watches: [], watchSets: [], conditions: [], conditionErrors: [], memory: false, end };
  stops.forEach((snap, k) => {
    const fo = trace.frames.length;
    const go = trace.globals.length;
    const vo = trace.values.length;
    const wo = trace.watchSets!.length;
    const mapVars = (vars: DebugVar[]): DebugVar[] => vars.map(([n, t, v]) => [n, t, v + vo]);
    trace.values.push(...snap.values);
    trace.frames.push(...snap.frames.map((f) => ({ ...f, vars: f.vars ? mapVars(f.vars) : f.vars })));
    trace.globals.push(...snap.globals.map(mapVars));
    trace.watchSets!.push(...(snap.watchSets ?? []).map((set) => set.map(([t, v]): [string, number] => [t, v + vo])));
    trace.watches = snap.watches ?? [];
    trace.memory = snap.memory === true;
    const last = k === stops.length - 1;
    for (const st of snap.steps) {
      trace.steps.push({
        ...st,
        s: st.s.map((id) => id + fo),
        g: st.g < 0 ? st.g : st.g + go,
        // the newest stop shows all the output there is, also what the program printed since
        o: last ? Number.MAX_SAFE_INTEGER : snap.o,
        e: last ? Number.MAX_SAFE_INTEGER : snap.e,
        ...(st.w !== undefined ? { w: st.w + wo } : {}),
      });
    }
  });
  return trace;
}

/** How the recording ends while it is live: crashed (stopped on a signal), exited, or going on (shown as neither). */
export function liveEnd(s: LiveState): DebugEnd {
  if (s.exit?.signal) return { reason: "signal", signal: s.exit.signal };
  if (s.exit) return { reason: "exited", exitCode: s.exit.exitCode ?? 0 };
  if (s.stop?.reason === "signal" && s.stop.signal) return { reason: "signal", signal: s.stop.signal };
  return { reason: "steps" };
}

/** What the program stopped for, in words. */
export function stopText(s: LiveState, line?: number): string {
  const at = line ? ` at line ${line}` : "";
  switch (s.stop?.reason) {
    case "breakpoint":
      return `Stopped at a breakpoint${at}.`;
    case "watchpoint":
      return `A watched value changed${at}.`;
    case "paused":
      return `Paused${at}.`;
    case "signal":
      return `The program received ${s.stop.signal ?? "a signal"}${at}.`;
    case "start":
      return `Ready at the start of main${at}.`;
    default:
      return line ? `At line ${line}.` : "Paused.";
  }
}

// ---- breakpoints on the runner ----

export interface WantedBreakpoint {
  file: string;
  line: number;
  condition?: string;
}

/** A breakpoint as the runner knows it: its place and condition (a changed condition is a different breakpoint). */
export const bpId = (b: WantedBreakpoint) => `${b.file}:${b.line}:${b.condition ?? ""}`;

/** What to tell the runner so it has exactly these breakpoints. `have` maps what it has (by bpId) to the id it was given. */
export function breakpointCommands(have: ReadonlyMap<string, number>, want: readonly WantedBreakpoint[], nextId: () => number): { commands: LiveCommand[]; now: Map<string, number> } {
  const wanted = new Map(want.map((b) => [bpId(b), b]));
  const commands: LiveCommand[] = [];
  const now = new Map<string, number>();
  for (const [k, id] of have) {
    if (wanted.has(k)) now.set(k, id);
    else commands.push({ t: "unbreak", id });
  }
  for (const [k, b] of wanted) {
    if (now.has(k)) continue;
    const id = nextId();
    now.set(k, id);
    commands.push({ t: "break", id, file: b.file, line: b.line, ...(b.condition ? { condition: b.condition } : {}) });
  }
  return { commands, now };
}

// ---- the console ----
// What a learner may type to gdb; runner-service/src/liveConsole.ts and runner-image/zth-live.py hold the same rule (they have
// the last word, this one tells the learner before the line is sent).

export const CONSOLE_HELP = "print EXPR, print/x EXPR, ptype EXPR, whatis EXPR, x/4dw EXPR, bt, up, down, info locals, info args, watch EXPR, delete N";
const WITH_EXPR = [/^(?:print|p|inspect)(?:\/[xduotacfsz])?\s+(.+)$/, /^(?:ptype|whatis)\s+(.+)$/, /^x(?:\/(?:\d{1,3})?[xduotacfszi]?[bhwg]?)?\s+(.+)$/, /^watch\s+(.+)$/];
const NO_EXPR = [/^(?:bt|backtrace|where)(?:\s+\d{1,3})?$/, /^(?:up|down)(?:\s+\d{1,2})?$/, /^info\s+(?:locals|args)$/, /^delete\s+\d{1,6}$/];

/** Why this console line will not be sent, or undefined. */
export function consoleProblem(raw: string): string | undefined {
  if (/[^\x20-\x7e]/.test(raw.trim())) return "Type one command in plain keyboard characters.";
  const text = raw.trim().split(/\s+/).join(" ");
  if (text === "") return "Type a command.";
  if (text.length > 240) return "That command is too long.";
  for (const re of WITH_EXPR) {
    const m = re.exec(text);
    if (!m) continue;
    const expr = (m[1] ?? "").trim();
    return watchProblem(expr) ?? (expr.startsWith("-") ? "An expression cannot start with -." : undefined);
  }
  if (NO_EXPR.some((re) => re.test(text))) return undefined;
  return `The console accepts: ${CONSOLE_HELP}`;
}
