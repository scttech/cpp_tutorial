import { describe, expect, it } from "vitest";
import type { DebugTrace, DebugValue } from "../runner/types";
import { memoryAt } from "./memory";

const le = (n: number) => n.toString(16).padStart(16, "0").match(/../g)!.reverse().join("");
const N = 0x7ffe1000;
const HEAP = 0x5555a000;
const int = (a: number, v: number, r: DebugValue["r"], text = String(v)): DebugValue => ({ v: text, a: `0x${a.toString(16)}`, z: 4, r, b: v.toString(16).padStart(8, "0").match(/../g)!.reverse().join("") });
const ptr = (a: number, to: number, kid?: DebugValue): DebugValue => ({ v: `0x${to.toString(16)}`, a: `0x${a.toString(16)}`, z: 8, r: "stack", b: le(to), ...(kid ? { c: [["*", kid]] } : {}) });

// int n = 258; int* p = new int(7); int* q = &n; int* z = nullptr;   then *p = 8 at step 1
const values: DebugValue[] = [
  int(N, 258, "stack"), //                              0 n
  ptr(N + 8, HEAP, int(HEAP, 7, "heap")), //            1 p (step 0)
  ptr(N + 16, N, int(N, 258, "stack")), //              2 q
  ptr(N + 24, 0), //                                    3 z
  ptr(N + 8, HEAP, int(HEAP, 8, "heap")), //            4 p (step 1)
  int(0x404040, 5, "global"), //                        5 a global
];
const frame = (vars: number[]) => ({ fn: "main", file: "main.cpp", line: 9, vars: [["n", "int", 0], ["p", "int *", vars[0]!], ["q", "int *", 2], ["z", "int *", 3]] as [string, string, number][] });
const trace: DebugTrace = {
  steps: [0, 1].map((f) => ({ s: [f], d: 1, g: 0, o: 0, e: 0 })),
  frames: [frame([1]), frame([4])],
  globals: [[["g", "int", 5]]],
  values,
  memory: true,
  end: { reason: "exited", exitCode: 0 },
};

describe("memoryAt", () => {
  const m = memoryAt(trace, 0);
  const cells = Object.fromEntries(m.groups.flatMap((g) => g.cells).map((c) => [c.name, c]));

  it("groups the stack by call, the globals, and the heap that pointers lead to", () => {
    expect(m.groups.map((g) => g.title)).toEqual(["main (selected)", "Globals", "Heap"]);
    expect(m.groups[0]!.cells.map((c) => c.name)).toEqual(["n", "p", "q", "z"]); // by address
    expect(m.groups[2]!.cells.map((c) => c.name)).toEqual(["*p"]);
    expect(cells.n).toMatchObject({ size: 4, region: "stack", bytes: "02010000", type: "int" });
    expect(cells["*p"]).toMatchObject({ size: 4, region: "heap", bytes: "07000000", addr: BigInt(HEAP) });
    expect(cells.g).toMatchObject({ region: "global", bytes: "05000000" });
  });

  it("draws an arrow from each pointer to the cell it leads to, and to nowhere for null", () => {
    const by = Object.fromEntries(m.arrows.map((a) => [a.from.split(":").at(-1), a]));
    expect(by.p).toMatchObject({ to: cells["*p"]!.id, offset: 0 });
    expect(by.q).toMatchObject({ to: cells.n!.id, offset: 0 });
    expect(by.z).toMatchObject({ to: null, address: 0n });
    expect(m.arrows).toHaveLength(3);
  });

  it("knows a pointer's value from its bytes", () => {
    expect(cells.p!.points).toBe(BigInt(HEAP));
    expect(cells.z!.points).toBe(0n);
  });

  it("marks what changed since the previous step, and nothing at the first", () => {
    expect(Object.values(cells).every((c) => !c.changed)).toBe(true);
    const next = memoryAt(trace, 1);
    const changed = next.groups.flatMap((g) => g.cells).filter((c) => c.changed).map((c) => c.name);
    expect(changed).toEqual(["*p"]);
  });

  it("an arrow into the middle of a cell says how far in", () => {
    const into: DebugTrace = { ...trace, values: values.map((v, i) => (i === 2 ? ptr(N + 16, N + 2, int(N, 258, "stack")) : v)) };
    expect(memoryAt(into, 0).arrows.find((a) => a.from.endsWith(":q"))).toMatchObject({ offset: 2 });
  });

  it("is empty for a recording made without the memory option", () => {
    const plain: DebugTrace = { ...trace, memory: false, values: values.map(({ v }) => ({ v })) };
    expect(memoryAt(plain, 0).groups.every((g) => g.cells.length === 0)).toBe(true);
  });
});
