import { describe, expect, it } from "vitest";
import { AUTO_PAUSE_MS, DEFAULT_PREF, MIN_GAP_MS, autoDelay, fresh, group, parsePref, sameFiles } from "./model";
import type { Finding } from "../../../code-safety/src/index.ts";

const base = { on: true, auto: true, available: true, busy: false, dirty: true, hasCode: true, lastRunAt: 0, now: 100_000 };

describe("parsePref", () => {
  it("falls back to the defaults", () => {
    expect(parsePref(null)).toEqual(DEFAULT_PREF);
    expect(parsePref("{not json")).toEqual(DEFAULT_PREF);
  });
  it("drops unknown standards and never leaves none selected", () => {
    expect(parsePref(JSON.stringify({ on: true, standards: ["cert", "bogus"] })).standards).toEqual(["cert"]);
    expect(parsePref(JSON.stringify({ standards: ["bogus"] })).standards).toEqual(DEFAULT_PREF.standards);
  });
  it("keeps auto on unless it was turned off", () => {
    expect(parsePref("{}").auto).toBe(true);
    expect(parsePref('{"auto":false}').auto).toBe(false);
  });
});

describe("autoDelay", () => {
  it("waits for a pause in typing", () => expect(autoDelay(base)).toBe(AUTO_PAUSE_MS));
  it("keeps the minimum gap between runs", () => expect(autoDelay({ ...base, lastRunAt: 98_000 })).toBe(98_000 + MIN_GAP_MS - 100_000));
  it("does not run when off, unavailable, busy, unchanged or empty", () => {
    for (const o of [{ on: false }, { auto: false }, { available: false }, { busy: true }, { dirty: false }, { hasCode: false }]) expect(autoDelay({ ...base, ...o })).toBeNull();
  });
});

describe("fresh", () => {
  const items = [{ file: "a.cpp", n: 1 }, { file: "b.cpp", n: 2 }, { file: "c.cpp", n: 3 }];
  it("keeps results only for files that still match what was analysed", () => {
    expect(fresh(items, { "a.cpp": "x", "b.cpp": "y" }, { "a.cpp": "x", "b.cpp": "changed", "c.cpp": "z" }).map((i) => i.n)).toEqual([1]);
  });
});

describe("sameFiles / group", () => {
  it("compares file maps", () => {
    expect(sameFiles({ a: "1" }, { a: "1" })).toBe(true);
    expect(sameFiles({ a: "1" }, { a: "2" })).toBe(false);
    expect(sameFiles({ a: "1" }, { a: "1", b: "" })).toBe(false);
  });
  it("groups by severity, most severe first, skipping empty groups", () => {
    const f = (severity: Finding["severity"]) => ({ severity }) as Finding;
    expect(group([f("low"), f("high"), f("low")]).map((g) => [g.severity, g.items.length])).toEqual([["high", 1], ["low", 2]]);
  });
});
