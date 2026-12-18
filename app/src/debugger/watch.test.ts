import { describe, expect, it } from "vitest";
import type { DebugTrace } from "../runner/types";
import { printFromTrace, stepOfChange, watchProblem, watchViews } from "./watch";

// "n" and "v.size()" watched over 6 steps: n is 0 0 1 1 3 6, the size is always 3, and at step 0 n is not in scope yet.
const trace: DebugTrace = {
  steps: [0, 1, 2, 2, 3, 4].map((w) => ({ s: [0], d: 1, g: -1, o: 0, e: 0, w })),
  frames: [{ fn: "main", file: "main.cpp", line: 1, vars: [] }],
  globals: [],
  values: [{ v: "No symbol \"n\" in current context.", x: true }, { v: "3" }, { v: "0" }, { v: "1" }, { v: "3" }, { v: "6" }],
  watches: ["n", "v.size()"],
  watchSets: [
    [["", 0], ["unsigned long", 1]], // 0: n is not there yet
    [["int", 2], ["unsigned long", 1]], // 1: n = 0
    [["int", 3], ["unsigned long", 1]], // 2: n = 1
    [["int", 4], ["unsigned long", 1]], // 3: n = 3
    [["int", 5], ["unsigned long", 1]], // 4: n = 6
  ],
  end: { reason: "exited", exitCode: 0 },
};

describe("watchProblem", () => {
  it.each(["n", "v.size()", "arr[i] * 2", "*p", "p->next->value", "a <= b && c != d", "x == 3", "arr@3", "'a'", "(n << 2) >= 4"])("accepts %s", (e) => {
    expect(watchProblem(e)).toBeUndefined();
  });
  it.each(["", "   ", "x = 5", "i++", "--i", "x += 1", "x <<= 1", "x >>= 1", "$rip", "a; b", "`ls`", '"abc"', "x".repeat(201), "tab\there"])("refuses %j", (e) => {
    expect(watchProblem(e)).toBeTypeOf("string");
  });
});

describe("watchViews", () => {
  it("gives each watch its type and value at the step, an error as an error, and marks what changed", () => {
    const a = watchViews(trace, 0);
    expect(a.map((w) => [w.expr, w.value.v, w.error, w.changed])).toEqual([
      ["n", 'No symbol "n" in current context.', true, false],
      ["v.size()", "3", false, false],
    ]);
    const b = watchViews(trace, 1);
    expect(b[0]).toMatchObject({ type: "int", error: false, changed: true }); // from an error to 0
    expect(b[1]!.changed).toBe(false);
    expect(watchViews(trace, 3)[0]!.changed).toBe(false); // 1 and 1: the same entry (steps 2 and 3 share watch set 2)
    expect(watchViews(trace, 4)[0]).toMatchObject({ changed: true });
  });
  it("is empty with nothing watched", () => {
    expect(watchViews({ ...trace, watches: undefined, watchSets: undefined }, 2)).toEqual([]);
  });
});

describe("stepOfChange", () => {
  it("goes to the step where the value next changes, and where it changed to what it is now", () => {
    expect(stepOfChange(trace, 0, 0, 1)).toBe(1);
    expect(stepOfChange(trace, 1, 0, 1)).toBe(2);
    expect(stepOfChange(trace, 2, 0, 1)).toBe(4);
    expect(stepOfChange(trace, 5, 0, 1)).toBeNull(); // the last value: it never changes again
    expect(stepOfChange(trace, 3, 0, -1)).toBe(2); // n became 1 at step 2
    expect(stepOfChange(trace, 2, 0, -1)).toBe(1); // already there: the change before
    expect(stepOfChange(trace, 0, 0, -1)).toBeNull();
  });
  it("ignores the steps where the expression cannot be evaluated (a callee where the variable is not in scope)", () => {
    // n: 0, then an error while inside a call, then 0 again after it returns, then 5
    const t: DebugTrace = {
      ...trace,
      steps: [1, 0, 0, 1, 5].map((w) => ({ s: [0], d: 1, g: -1, o: 0, e: 0, w })),
      watchSets: [[["", 0]], [["int", 2]], [], [], [], [["int", 5]]],
      watches: ["n"],
    };
    expect(stepOfChange(t, 0, 0, 1)).toBe(4); // not to the error steps, and not to 0 again after them
    expect(stepOfChange(t, 2, 0, -1)).toBeNull(); // 0 was there from the first step
    expect(watchViews(t, 1)[0]).toMatchObject({ error: true, changed: false });
  });
  it("never moves for a value that never changes", () => {
    expect(stepOfChange(trace, 2, 1, 1)).toBeNull();
    expect(stepOfChange(trace, 2, 1, -1)).toBeNull();
  });
});

describe("printFromTrace", () => {
  it("reads an expression's value at a step from the recording, with where the program was", () => {
    const t: DebugTrace = { ...trace, frames: [{ fn: "main", file: "main.cpp", line: 7, vars: [] }] };
    expect(printFromTrace(t, 5, "n", 3)).toMatchObject({ id: 3, expr: "n", type: "int", step: 6, place: "main.cpp:7", error: false, value: { v: "6" } });
    expect(printFromTrace(t, 0, "n", 1)).toMatchObject({ error: true, type: "" });
  });
  it("is null for an expression the recording did not evaluate, or a step that is not there", () => {
    expect(printFromTrace(trace, 2, "m", 1)).toBeNull();
    expect(printFromTrace(trace, 99, "n", 1)).toBeNull();
  });
});
