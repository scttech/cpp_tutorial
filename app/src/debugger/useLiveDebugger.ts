import { useEffect, useMemo, useRef } from "react";
import type { MutableRefObject } from "react";
import { bpId, breakpointCommands, closedText, consoleProblem, liveEnd, mergeStops, stopText } from "./live";
import type { ConsoleEntry, LivePhase, LiveStart } from "./live";
import { describeEnd } from "./trace";
import type { Action } from "./trace";
import type { useDebugger } from "./useDebugger";
import { useLive, useLiveAvailable } from "./useLive";

type Debugger = ReturnType<typeof useDebugger>;

/** What the debug panel needs to run a live session (instead of the recording's own controls). */
export interface LiveUi {
  phase: LivePhase;
  /** One line on where the program is, for the toolbar. */
  status: string;
  /** Things to say under the toolbar: how the program ended, what went wrong, what was cut. */
  banners: { text: string; problem: boolean }[];
  onResume(command: "step" | "next" | "finish" | "continue"): void;
  onPause(): void;
  onStop(): void;
  onInput(text: string): void;
  onEof(): void;
  console: ConsoleEntry[];
  /** Why the line cannot be sent, or undefined (the reply arrives in `console`). */
  onConsole(text: string): string | undefined;
  /** gdb's own words about the last stop (a watchpoint's old and new value). */
  note?: string;
  onWatches(list: string[]): void;
}

const RESUME: Partial<Record<Action, "step" | "next" | "finish" | "continue">> = { into: "step", over: "next", out: "finish", continue: "continue" };

/** Live debugging for a page that has a debugger (the Playground, the lesson page): starts a session, shows each stop in the
 *  debugger, keeps the runner's breakpoints the same as the editor's, and turns the debugger's keys into commands. */
export function useLiveDebugger(dbg: Debugger, intercept: MutableRefObject<(a: Action) => boolean>, watchList: string[]) {
  const available = useLiveAvailable();
  const { state, start, send, stop, asked } = useLive();
  const active = state.phase !== "off";
  const have = useRef(new Map<string, number>()); // the breakpoints the runner has, by bpId, with the id it was given
  const ids = useRef(0);
  const consoleIds = useRef(0);
  const watchesRef = useRef(watchList);
  watchesRef.current = watchList;

  const trace = useMemo(
    () => (state.stops.length > 0 ? mergeStops(state.stops, liveEnd(state)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the end follows from exit and stop
    [state.stops, state.exit, state.stop],
  );

  // each stop (and what the program prints between stops) goes to the debugger, open at the newest step
  useEffect(() => {
    if (state.phase === "off" || !trace) return;
    dbg.start({ trace, stdout: state.stdout, stderr: state.stderr }, trace.steps.length - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dbg.start is a new function each render
  }, [trace, state.stdout, state.stderr, state.phase]);

  // breakpoints set or removed in the editor reach the runner while the program is stopped
  useEffect(() => {
    if (state.phase !== "paused") return;
    const { commands, now } = breakpointCommands(have.current, dbg.breakpoints, () => ++ids.current);
    for (const c of commands) send(c);
    have.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- send is stable
  }, [state.phase, dbg.breakpoints]);

  intercept.current = (action) => {
    if (state.phase === "off") return false;
    const command = RESUME[action];
    if (command && state.phase === "paused") send({ t: command });
    return true; // the recording's own moves (back, to the start) mean nothing here
  };

  const begin = (what: Pick<LiveStart, "files" | "flags" | "libs" | "input">) => {
    have.current = new Map();
    const breakpoints = dbg.breakpoints.map((b) => {
      const id = ++ids.current;
      have.current.set(bpId(b), id);
      return { id, file: b.file, line: b.line, ...(b.condition ? { condition: b.condition } : {}) };
    });
    void start({ t: "start", ...what, breakpoints, watches: watchesRef.current });
  };

  const end = () => {
    stop();
    dbg.stop();
    have.current = new Map();
  };

  const line = trace ? trace.frames[trace.steps.at(-1)!.s[0]!]?.line : undefined;
  const banners: LiveUi["banners"] = [];
  if (state.phase === "ended") {
    if (state.exit) {
      const e = describeEnd(liveEnd(state), 0);
      banners.push({ text: e.text, problem: e.problem });
    }
    const why = state.closed ? closedText(state.closed) : null;
    if (why) banners.push({ text: why, problem: true });
  }
  if (state.problem) banners.push({ text: state.problem, problem: true });
  for (const n of state.notices) banners.push({ text: n, problem: false });

  const status =
    state.phase === "starting"
      ? "Starting: compiling, then running to the start of main…"
      : state.phase === "running"
        ? "Running… If the program is waiting for input, type it below."
        : state.phase === "paused"
          ? stopText(state, line)
          : "The session has ended.";

  const ui: LiveUi | undefined = active
    ? {
        phase: state.phase,
        status,
        banners,
        onResume: (command) => state.phase === "paused" && send({ t: command }),
        onPause: () => send({ t: "pause" }),
        onStop: end,
        onInput: (text) => send({ t: "stdin", d: text }),
        onEof: () => send({ t: "eof" }),
        console: state.console,
        onConsole: (text) => {
          const problem = consoleProblem(text);
          if (problem) return problem;
          const id = ++consoleIds.current;
          asked(id, text.trim());
          send({ t: "console", id, text });
          return undefined;
        },
        ...(state.stop?.note ? { note: state.stop.note } : {}),
        onWatches: (list) => send({ t: "watches", list }),
      }
    : undefined;

  return { available, active, ui, begin, end, compileOutput: state.compileOutput, hasStops: state.stops.length > 0, phase: state.phase };
}
