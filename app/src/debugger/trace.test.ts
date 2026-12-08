import { describe, expect, it } from "vitest";
import type { DebugTrace } from "../runner/types";
import { describeEnd, move, view } from "./trace";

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
    expect(move(trace, 0, "continue", new Set([2]))).toBe(1);
    expect(move(trace, 1, "continue", new Set([2]))).toBe(3);
    expect(move(trace, 3, "continue", new Set([2]))).toBe(5);
    expect(move(trace, 5, "backContinue", new Set([2]))).toBe(3);
    expect(move(trace, 1, "backContinue", new Set([2]))).toBe(0);
    expect(move(trace, 2, "continue")).toBe(5);
    expect(move(trace, 4, "start")).toBe(0);
    expect(move(trace, 0, "end")).toBe(5);
  });
  it("a breakpoint on a line the program stays on stops once, when it arrives", () => {
    const loop: DebugTrace = { ...trace, frames: [F("main", 3), F("main", 4), F("main", 5)], steps: [0, 1, 1, 1, 2].map((f) => ({ s: [f], d: 1, g: -1, o: 0, e: 0 })) };
    expect(move(loop, 0, "continue", new Set([4]))).toBe(1);
    expect(move(loop, 1, "continue", new Set([4]))).toBe(4);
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
