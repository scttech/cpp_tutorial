import { describe, expect, it } from "vitest";
import type { DebugTrace } from "../runner/types";
import { bpKey, describeEnd, describeTestEnd, move, view, withoutProtocol } from "./trace";
import { lineMarks } from "./useDebugger";

// A recorded run of:
//  1 int sq(int n) {
//  2     return n * n;
//  3 }
//  4 int main() {
//  5     int a = sq(2);
//  6     int b = sq(a);
//  7     std::cout << b;
//  8 }
const F = (fn: string, line: number, vars: [string, string, number][] | null = []) => ({ fn, file: "main.cpp", line, vars });
const trace: DebugTrace = {
  values: [{ v: "2" }, { v: "4" }, { v: "16" }, { v: "0" }],
  frames: [
    F("main", 5), //                                       0
    F("sq", 2, [["n", "int", 0]]), //                       1
    F("main", 5), //                                       2 (the caller, while sq runs)
    F("main", 6, [["a", "int", 1]]), //                     3
    F("sq", 2, [["n", "int", 1]]), //                       4
    F("main", 6, [["a", "int", 1]]), //                     5
    F("main", 7, [["a", "int", 1], ["b", "int", 2]]), //    6
    F("main", 8, [["a", "int", 1], ["b", "int", 2]]), //    7
  ],
  globals: [[["calls", "int", 3]], [["calls", "int", 0]]],
  steps: [
    { s: [0], d: 1, g: 0, o: 0, e: 0 }, //    0 main:5
    { s: [1, 2], d: 2, g: 1, o: 0, e: 0 }, // 1 sq:2  (n=2)
    { s: [3], d: 1, g: 1, o: 0, e: 0 }, //    2 main:6
    { s: [4, 5], d: 2, g: 1, o: 0, e: 0 }, // 3 sq:2  (n=4)
    { s: [6], d: 1, g: 1, o: 0, e: 0 }, //    4 main:7
    { s: [7], d: 1, g: 1, o: 2, e: 0 }, //    5 main:8
  ],
  end: { reason: "exited", exitCode: 0 },
};
const out = { stdout: "16", stderr: "" };

describe("moving through a recording", () => {
  it("steps into and back one step at a time, stopping at the ends", () => {
    expect(move(trace, 0, "into")).toBe(1);
    expect(move(trace, 5, "into")).toBe(5);
    expect(move(trace, 1, "back")).toBe(0);
    expect(move(trace, 0, "back")).toBe(0);
  });
  it("steps over a call to the next line of the same function, and back over it", () => {
    expect(move(trace, 0, "over")).toBe(2);
    expect(move(trace, 2, "over")).toBe(4);
    expect(move(trace, 4, "backOver")).toBe(2);
    expect(move(trace, 2, "backOver")).toBe(0);
  });
  it("from inside a call, 'over' goes on to the caller when the call ends", () => {
    expect(move(trace, 1, "over")).toBe(2);
  });
  it("steps out to the caller, and back out to the line that made the call", () => {
    expect(move(trace, 3, "out")).toBe(4);
    expect(move(trace, 3, "backOut")).toBe(2);
    expect(move(trace, 4, "out")).toBe(5); // nothing to return to: the end
  });
  it("continues to the next breakpoint, or the end; and back to the previous one, or the start", () => {
    expect(move(trace, 0, "continue", new Set(["main.cpp:2"]))).toBe(1);
    expect(move(trace, 1, "continue", new Set(["main.cpp:2"]))).toBe(3);
    expect(move(trace, 3, "continue", new Set(["main.cpp:2"]))).toBe(5);
    expect(move(trace, 5, "backContinue", new Set(["main.cpp:2"]))).toBe(3);
    expect(move(trace, 1, "backContinue", new Set(["main.cpp:2"]))).toBe(0);
    expect(move(trace, 2, "continue")).toBe(5);
    expect(move(trace, 4, "start")).toBe(0);
    expect(move(trace, 0, "end")).toBe(5);
  });
  it("a breakpoint on a line the program stays on stops once, when it arrives", () => {
    const loop: DebugTrace = { ...trace, frames: [F("main", 3), F("main", 4), F("main", 5)], steps: [0, 1, 1, 1, 2].map((f) => ({ s: [f], d: 1, g: -1, o: 0, e: 0 })) };
    expect(move(loop, 0, "continue", new Set(["main.cpp:4"]))).toBe(1);
    expect(move(loop, 1, "continue", new Set(["main.cpp:4"]))).toBe(4);
  });
  it("a breakpoint belongs to a file: the same line number in another file does not stop", () => {
    // main.cpp calls into a header: frames in lib.hpp at line 2 and main.cpp at line 2
    const two: DebugTrace = {
      ...trace,
      frames: [F("main", 1), { fn: "f", file: "lib.hpp", line: 2, vars: [] }, F("main", 2), F("main", 3)],
      steps: [[0], [1, 0], [2], [3]].map((s) => ({ s, d: s.length, g: -1, o: 0, e: 0 })),
    };
    expect(move(two, 0, "continue", new Set([bpKey("lib.hpp", 2)]))).toBe(1);
    expect(move(two, 0, "continue", new Set([bpKey("main.cpp", 2)]))).toBe(2);
    expect(view(two, 1, out).file).toBe("lib.hpp");
  });
  describe("conditions and hit counts", () => {
    // a loop on line 4 of main, arrived at five times (steps 1, 3, 5, 7, 9; line 3 between), the condition `i == 2` holding on the third
    const rec: DebugTrace = {
      ...trace,
      frames: [F("main", 3), F("main", 4)],
      steps: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1].map((f, k) => ({ s: [f], d: 1, g: -1, o: 0, e: 0, ...(k === 5 ? { c: [0] } : {}) })),
      conditions: [{ file: "main.cpp", line: 4, expr: "i == 2" }],
    };
    const rule = (r: { condition?: string; hits?: number }) => new Map([["main.cpp:4", r]]);
    it("Continue stops only where the condition held", () => {
      expect(move(rec, 0, "continue", rule({ condition: "i == 2" }))).toBe(5);
      expect(move(rec, 5, "continue", rule({ condition: "i == 2" }))).toBe(9); // nowhere else: the end
      expect(move(rec, 9, "backContinue", rule({ condition: "i == 2" }))).toBe(5);
      expect(move(rec, 4, "backContinue", rule({ condition: "i == 2" }))).toBe(0);
    });
    it("a condition that was not recorded stops every time, rather than silently never", () => {
      expect(move(rec, 0, "continue", rule({ condition: "i == 99" }))).toBe(1);
    });
    it("a hit count skips the first arrivals, counting from the start of the recording", () => {
      expect(move(rec, 0, "continue", rule({ hits: 3 }))).toBe(5);
      expect(move(rec, 5, "continue", rule({ hits: 3 }))).toBe(7);
      expect(move(rec, 9, "backContinue", rule({ hits: 3 }))).toBe(7);
      expect(move(rec, 5, "backContinue", rule({ hits: 3 }))).toBe(0);
      expect(move(rec, 0, "continue", rule({ hits: 1 }))).toBe(1);
    });
    it("a hit count counts only the arrivals where the condition held", () => {
      const twice: DebugTrace = { ...rec, steps: rec.steps.map((s, k) => ({ ...s, ...(k === 7 ? { c: [0] } : {}) })) };
      expect(move(twice, 0, "continue", rule({ condition: "i == 2", hits: 2 }))).toBe(7);
      expect(move(twice, 0, "continue", rule({ condition: "i == 2", hits: 3 }))).toBe(9);
    });
    it("plain breakpoints (a set of keys) still work beside rules", () => {
      expect(move(rec, 0, "continue", new Set(["main.cpp:4"]))).toBe(1);
    });
  });
  it("copes with an empty recording", () => {
    expect(move({ ...trace, steps: [] }, 0, "over")).toBe(0);
  });
});

describe("what a step shows", () => {
  it("the stack, newest first, with each frame's variables, the globals and the output so far", () => {
    const v = view(trace, 3, out);
    expect(v.line).toBe(2);
    expect(v.stack.map((f) => `${f.fn}:${f.line}`)).toEqual(["sq:2", "main:6"]);
    expect(v.stack[0]!.vars!.map((x) => `${x.name}=${x.value.v}`)).toEqual(["n=4"]);
    expect(v.globals.map((x) => `${x.name}=${x.value.v}`)).toEqual(["calls=2"]);
    expect(v.stdout).toBe("");
    expect(view(trace, 5, out).stdout).toBe("16");
    expect(v.hiddenFrames).toBe(0);
  });
  it("marks a variable just declared as new, and a value different from the previous step of the same call as changed", () => {
    const atLine7 = view(trace, 4, out).stack[0]!.vars!;
    expect(atLine7.find((x) => x.name === "b")).toMatchObject({ isNew: true, changed: false });
    expect(atLine7.find((x) => x.name === "a")).toMatchObject({ isNew: false, changed: false });
    // main at step 2 is the same call as main (the caller) at step 1, one frame down: a has just been assigned
    expect(view(trace, 2, out).stack[0]!.vars![0]).toMatchObject({ name: "a", isNew: true });
    expect(view(trace, 1, out).globals[0]).toMatchObject({ name: "calls", changed: true });
    expect(view(trace, 0, out).globals[0]).toMatchObject({ changed: false, isNew: false });
  });
  it("a new call marks nothing (there is nothing to compare with)", () => {
    expect(view(trace, 1, out).stack[0]!.vars![0]).toMatchObject({ name: "n", isNew: false, changed: false });
  });
  it("counts the frames too deep to record", () => {
    const deep: DebugTrace = { ...trace, steps: [{ s: [1, 2], d: 70, g: -1, o: 0, e: 0 }] };
    expect(view(deep, 0, out).hiddenFrames).toBe(68);
  });
});

describe("how a recording ends", () => {
  it("in words", () => {
    expect(describeEnd({ reason: "exited", exitCode: 3 }, 10)).toEqual({ text: "The program ended with exit code 3.", problem: false });
    expect(describeEnd({ reason: "signal", signal: "SIGSEGV" }, 10).text).toMatch(/segmentation fault/);
    expect(describeEnd({ reason: "signal", signal: "SIGXCPU" }, 10).text).toMatch(/SIGXCPU/);
    expect(describeEnd({ reason: "time" }, 10)).toMatchObject({ problem: true });
    expect(describeEnd({ reason: "steps" }, 5000).text).toMatch(/5,000 steps/);
  });
});

describe("debugging one test", () => {
  const pass = { name: "t", status: "pass" as const };
  const fail = { name: "t", status: "fail" as const, message: "expected 3, got 2" };
  it("ends with the test's verdict", () => {
    expect(describeTestEnd({ reason: "exited", exitCode: 0 }, 5, pass, "")).toEqual({ text: "The test passed.", problem: false });
    expect(describeTestEnd({ reason: "exited", exitCode: 1 }, 5, fail, "")).toEqual({ text: "The test failed: expected 3, got 2", problem: true });
  });
  it("without a verdict: how the program ended (a crash), or that the test is not there", () => {
    expect(describeTestEnd({ reason: "signal", signal: "SIGSEGV" }, 5, undefined, "").text).toMatch(/segmentation fault/);
    expect(describeTestEnd({ reason: "exited", exitCode: 2 }, 0, undefined, '@@ZTH {"event":"missing"}\n').text).toMatch(/not found/);
    expect(describeTestEnd({ reason: "exited", exitCode: 2 }, 3, undefined, "").text).toMatch(/exit code 2/);
  });
  it("hides the harness's protocol lines from the output", () => {
    expect(withoutProtocol('hello\n@@ZTH {"event":"test"}\nbye')).toBe("hello\nbye");
  });
});

describe("the editor's marks", () => {
  const session = { trace, ...out };
  it("mark the current line, and the selected caller's line, in their files", () => {
    expect(lineMarks(null, 0, 0)).toEqual([]);
    expect(lineMarks(session, 3, 0).map((m) => `${m.file}:${m.line} ${m.cls}`)).toEqual(["main.cpp:2 dbg-line"]);
    expect(lineMarks(session, 3, 1).map((m) => `${m.file}:${m.line} ${m.cls}`)).toEqual(["main.cpp:2 dbg-line", "main.cpp:6 dbg-line caller"]);
  });
  it("a crash marks the last line as the crash", () => {
    const crashed = { ...session, trace: { ...trace, end: { reason: "signal" as const, signal: "SIGSEGV" } } };
    expect(lineMarks(crashed, 5, 0)[0]!.cls).toBe("dbg-line crash");
    expect(lineMarks(crashed, 4, 0)[0]!.cls).toBe("dbg-line");
  });
});
