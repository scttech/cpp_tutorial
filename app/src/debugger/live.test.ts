import { describe, expect, it } from "vitest";
import { bpId, breakpointCommands, closedText, consoleProblem, initialLive, liveEnd, liveReducer, mergeStops, stopText } from "./live";
import type { LiveAction, LiveEvent, LiveState, Snapshot } from "./live";
import { view } from "./trace";

/** A stop: main at `line` with one variable x = `x`, and one watch `w` = `watch`. */
const snap = (line: number, x: string, watch?: string, watches: string[] = watch === undefined ? [] : ["x * 2"]): Snapshot => ({
  steps: [{ s: [0], d: 1, g: -1, o: 0, e: 0, ...(watch === undefined ? {} : { w: 0 }) }],
  frames: [{ fn: "main", file: "main.cpp", line, vars: [["x", "int", 0]] }],
  globals: [],
  values: watch === undefined ? [{ v: x }] : [{ v: x }, { v: watch }],
  watches,
  watchSets: watch === undefined ? [] : [[["int", 1]]],
});
const ev = (e: LiveEvent): LiveAction => ({ kind: "event", ev: e });
const run = (actions: LiveAction[], from: LiveState = initialLive) => actions.reduce(liveReducer, from);
const stopped = (trace: Snapshot | null, reason: "start" | "step" | "breakpoint" | "refresh" = "step"): LiveAction => ev({ e: "stopped", reason, trace });

describe("liveReducer", () => {
  it("goes from starting, to paused at each stop, to running, to ended", () => {
    let s = run([{ kind: "starting" }]);
    expect(s.phase).toBe("starting");
    s = run([ev({ e: "compiled", ok: true }), ev({ e: "started" }), stopped(snap(5, "1"), "start")], s);
    expect(s.phase).toBe("paused");
    expect(s.stops).toHaveLength(1);
    s = run([ev({ e: "running" })], s);
    expect(s.phase).toBe("running");
    s = run([stopped(snap(6, "2"))], s);
    expect(s.phase).toBe("paused");
    expect(s.stops).toHaveLength(2);
    s = run([ev({ e: "exited", exitCode: 3 }), ev({ e: "closed", reason: "ended" })], s);
    expect(s).toMatchObject({ phase: "ended", exit: { exitCode: 3 }, closed: "ended" });
  });

  it("keeps what the program printed, and how much there was at each stop", () => {
    const s = run([
      ev({ e: "output", s: "out", d: "ab" }),
      stopped(snap(5, "1")),
      ev({ e: "output", s: "out", d: "cd" }),
      ev({ e: "output", s: "err", d: "!" }),
      stopped(snap(6, "2")),
    ]);
    expect(s.stdout).toBe("abcd");
    expect(s.stderr).toBe("!");
    expect(s.stops.map((t) => [t.o, t.e])).toEqual([
      [2, 0],
      [4, 1],
    ]);
  });

  it("reports a program that did not compile", () => {
    const s = run([{ kind: "starting" }, ev({ e: "compiled", ok: false, output: "main.cpp:1: error" }), ev({ e: "closed", reason: "ended" })]);
    expect(s).toMatchObject({ phase: "ended", compileOutput: "main.cpp:1: error", stops: [] });
  });

  it("a stop with no code of the learner's keeps the earlier stops", () => {
    const s = run([stopped(snap(5, "1")), stopped(null)]);
    expect(s.stops).toHaveLength(1);
    expect(s.phase).toBe("paused");
  });

  it("a refresh replaces the newest stop instead of adding one, unless the watches changed", () => {
    let s = run([stopped(snap(5, "1")), stopped(snap(6, "2"))]);
    s = run([stopped(snap(6, "2", "4"), "refresh")], s);
    expect(s.stops).toHaveLength(1); // the watches changed: the history starts again
    s = run([stopped(snap(7, "3", "6")), stopped(snap(7, "3", "6"), "refresh")], s);
    expect(s.stops).toHaveLength(2);
    expect(s.stop?.reason).toBe("step");
  });

  it("keeps only the latest stops", () => {
    const s = run(Array.from({ length: 60 }, (_, i) => stopped(snap(i + 1, String(i)))));
    expect(s.stops).toHaveLength(40);
    expect(s.stops.at(-1)!.frames[0]!.line).toBe(60);
  });

  it("shows a refused command and a breakpoint that could not be set, then a stop clears the first", () => {
    let s = run([ev({ e: "error", message: "too many commands", paused: true }), ev({ e: "breakpoint", id: 3, error: "no code on that line" })]);
    expect(s).toMatchObject({ problem: "too many commands", notices: ["no code on that line"], phase: "paused" });
    s = run([ev({ e: "running" })], s);
    expect(s.problem).toBeNull();
  });

  it("matches console replies to what was asked", () => {
    const s = run([{ kind: "asked", id: 1, text: "print x" }, { kind: "asked", id: 2, text: "bt" }, ev({ e: "console", id: 2, ok: true, text: "#0 main\n" }), ev({ e: "console", id: 1, ok: false, text: "No symbol" })]);
    expect(s.console).toEqual([
      { id: 1, text: "print x", reply: "No symbol", ok: false },
      { id: 2, text: "bt", reply: "#0 main\n", ok: true },
    ]);
  });

  it("a lost connection ends a live session but not an ended one, and a reset forgets everything", () => {
    expect(run([{ kind: "lost" }], run([stopped(snap(5, "1"))]))).toMatchObject({ phase: "ended", closed: "lost" });
    expect(run([ev({ e: "closed", reason: "idle" }), { kind: "lost" }], run([stopped(snap(5, "1"))])).closed).toBe("idle");
    expect(run([{ kind: "reset" }], run([stopped(snap(5, "1"))]))).toEqual(initialLive);
    expect(run([{ kind: "lost" }]).phase).toBe("off");
  });
});

describe("mergeStops", () => {
  it("makes one recording the debugger can show, with each stop's values its own", () => {
    const s = run([stopped(snap(5, "1")), stopped(snap(6, "2")), stopped(snap(7, "3"))]);
    const t = mergeStops(s.stops, liveEnd(s));
    expect(t.steps).toHaveLength(3);
    const out = { stdout: "", stderr: "" };
    for (const [i, [line, x]] of [[5, "1"], [6, "2"], [7, "3"]].entries()) {
      const v = view(t, i, out);
      expect(v.line).toBe(line);
      expect(v.stack[0]!.vars![0]!.value.v).toBe(x);
    }
    expect(view(t, 1, out).stack[0]!.vars![0]).toMatchObject({ changed: true, isNew: false });
  });

  it("moves watch values along too, and shows all the output on the newest stop", () => {
    const s = run([stopped(snap(5, "1", "2")), ev({ e: "output", s: "out", d: "hello" }), stopped(snap(6, "2", "4"))]);
    const t = mergeStops(s.stops, liveEnd(s));
    expect(t.watches).toEqual(["x * 2"]);
    expect(t.watchSets!.map((set) => t.values[set[0]![1]]!.v)).toEqual(["2", "4"]);
    expect(t.steps.map((st) => st.w)).toEqual([0, 1]);
    const out = { stdout: "hello", stderr: "" };
    expect(view(t, 0, out).stdout).toBe(""); // nothing had been printed at the first stop
    expect(view(t, 1, out).stdout).toBe("hello");
  });

  it("shows later output on the newest stop without a new stop", () => {
    const s = run([stopped(snap(5, "1"))]);
    expect(view(mergeStops(s.stops, liveEnd(s)), 0, { stdout: "abc", stderr: "" }).stdout).toBe("abc");
  });
});

describe("liveEnd and texts", () => {
  it("is neither exited nor crashed while the program is stopped, and says how it ended afterwards", () => {
    const stoppedState = run([stopped(snap(5, "1"))]);
    expect(liveEnd(stoppedState).reason).toBe("steps");
    expect(liveEnd(run([ev({ e: "exited", exitCode: 4 })]))).toEqual({ reason: "exited", exitCode: 4 });
    expect(liveEnd(run([ev({ e: "exited", signal: "SIGSEGV" })]))).toEqual({ reason: "signal", signal: "SIGSEGV" });
    expect(liveEnd(run([ev({ e: "stopped", reason: "signal", signal: "SIGSEGV", trace: snap(5, "1") })]))).toEqual({ reason: "signal", signal: "SIGSEGV" });
  });
  it("explains why a session was ended", () => {
    expect(closedText("idle", { idleMs: 120_000, totalMs: 600_000 })).toMatch(/2 minutes/);
    expect(closedText("time", { idleMs: 120_000, totalMs: 600_000 })).toMatch(/10 minutes/);
    expect(closedText("lost")).toMatch(/connection/);
    expect(closedText("stopped")).toBeNull();
    expect(closedText("ended")).toBeNull();
  });
  it("says what the program stopped for", () => {
    expect(stopText(run([ev({ e: "stopped", reason: "breakpoint", trace: null })]), 9)).toBe("Stopped at a breakpoint at line 9.");
    expect(stopText(run([ev({ e: "stopped", reason: "signal", signal: "SIGSEGV", trace: null })]), 2)).toMatch(/SIGSEGV/);
  });
});

describe("breakpointCommands", () => {
  const ids = () => {
    let n = 10;
    return () => ++n;
  };
  it("sets the ones the runner lacks and clears the ones it should not have", () => {
    const have = new Map([[bpId({ file: "a.cpp", line: 1 }), 1], [bpId({ file: "a.cpp", line: 2 }), 2]]);
    const { commands, now } = breakpointCommands(have, [{ file: "a.cpp", line: 2 }, { file: "a.cpp", line: 9, condition: "i == 3" }], ids());
    expect(commands).toEqual([
      { t: "unbreak", id: 1 },
      { t: "break", id: 11, file: "a.cpp", line: 9, condition: "i == 3" },
    ]);
    expect([...now.values()].sort((a, b) => a - b)).toEqual([2, 11]);
  });
  it("treats a changed condition as removing one breakpoint and setting another, and says nothing when nothing changed", () => {
    const have = new Map([[bpId({ file: "a.cpp", line: 4, condition: "i == 1" }), 5]]);
    const changed = breakpointCommands(have, [{ file: "a.cpp", line: 4, condition: "i == 2" }], ids());
    expect(changed.commands.map((c) => c.t)).toEqual(["unbreak", "break"]);
    expect(breakpointCommands(have, [{ file: "a.cpp", line: 4, condition: "i == 1" }], ids()).commands).toEqual([]);
  });
});

describe("consoleProblem", () => {
  it.each(["print x", "p x", "print/x x", "ptype v", "whatis x", "x/4dw &x", "bt", "up", "down 2", "info locals", "info args", "watch total", "print v.size()"])("accepts %s", (t) => expect(consoleProblem(t)).toBeUndefined());
  it.each(["shell ls", "!ls", "python print(1)", "set var x = 1", "call f()", "print x = 3", "print $rip", 'print "a"', "print x; shell id", "print x\nshell id", "run", "source f", "", "print -pretty -- x"])(
    "refuses %j",
    (t) => expect(consoleProblem(t)).toBeDefined(),
  );
});
