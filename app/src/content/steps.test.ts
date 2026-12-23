import { describe, expect, it } from "vitest";
import { firstOpenStep, shortName, splitSteps, stepFiles, stepOf, stepsPassed, stepStatuses } from "./steps";
import type { StepMeta } from "./types";

const steps: StepMeta[] = [
  { id: "mean", title: "mean", tests: "mean:" },
  { id: "median", title: "median", tests: "median:" },
];
const t = (name: string, status: "pass" | "fail" = "pass") => ({ name, status });

describe("splitSteps", () => {
  it("puts the text before the first marker in the intro and each marker's text under its id", () => {
    const md = "# Title\n\nintro\n\n<!-- step: mean -->\n\n## Mean\n\ntext\n\n<!--step:median-->\nmedian text\n";
    const s = splitSteps(md, steps);
    expect(s.intro).toBe("# Title\n\nintro");
    expect(s.byId.mean).toBe("## Mean\n\ntext");
    expect(s.byId.median).toBe("median text");
  });
  it("a lesson text with no markers is all intro", () => {
    expect(splitSteps("just text", steps)).toEqual({ intro: "just text", byId: {} });
  });
  it("leaves a marker for an undeclared step in the text, and ignores a marker inside a code fence", () => {
    const md = "intro\n<!-- step: nope -->\n```\n<!-- step: mean -->\n```\n<!-- step: mean -->\nreal";
    const s = splitSteps(md, steps);
    expect(s.intro).toContain("<!-- step: nope -->");
    expect(s.intro).toContain("<!-- step: mean -->"); // the one in the fence
    expect(s.byId.mean).toBe("real");
  });
  it("copes with Windows line endings", () => {
    expect(splitSteps("a\r\n<!-- step: mean -->\r\nb\r\n", steps).byId.mean).toBe("b");
  });
});

describe("stepOf and shortName", () => {
  it("matches by name prefix, the longest prefix winning, and says nothing for a lesson-wide test", () => {
    expect(stepOf("mean: of {1, 2}", steps)?.id).toBe("mean");
    expect(stepOf("an update is O(1)", steps)).toBeUndefined();
    const nested: StepMeta[] = [...steps, { id: "mean-empty", title: "x", tests: "mean: empty" }];
    expect(stepOf("mean: empty vector", nested)?.id).toBe("mean-empty");
  });
  it("hides the prefix inside the step, and never produces an empty name", () => {
    expect(shortName("mean: of {1, 2}", steps[0])).toBe("of {1, 2}");
    expect(shortName("mean:", steps[0])).toBe("mean:");
    expect(shortName("plain", undefined)).toBe("plain");
  });
});

describe("stepStatuses and stepsPassed", () => {
  const tests = [t("mean: a"), t("mean: b"), t("median: a"), t("median: b", "fail"), t("clean: no raw new")];
  it("counts each step, and the tests that belong to none", () => {
    const s = stepStatuses(tests, steps);
    expect(s.steps).toEqual([
      { id: "mean", total: 2, passed: 2, done: true },
      { id: "median", total: 2, passed: 1, done: false },
    ]);
    expect(s.rest).toEqual({ total: 1, passed: 1 });
  });
  it("a step with no tests in the run is not done", () => {
    expect(stepStatuses([t("mean: a")], steps).steps[1]).toMatchObject({ total: 0, done: false });
  });
  it("proves steps done only from a run that compiled and was not cut off", () => {
    expect(stepsPassed({ compiled: true, timedOut: false, tests }, steps)).toEqual(["mean"]);
    expect(stepsPassed({ compiled: false, timedOut: false, tests }, steps)).toEqual([]);
    expect(stepsPassed({ compiled: true, timedOut: true, tests }, steps)).toEqual([]);
    expect(stepsPassed({ compiled: true, timedOut: false, tests }, [])).toEqual([]);
  });
});

describe("stepFiles and firstOpenStep", () => {
  const withFiles: StepMeta[] = [
    { id: "a", title: "A", tests: "a:", files: ["a.cpp", "x.hpp"] },
    { id: "b", title: "B", tests: "b:", files: ["b.cpp"] },
  ];
  const all = ["a.cpp", "b.cpp", "x.hpp", "main.cpp"];
  it("shows a step's own files, in lesson order", () => {
    expect(stepFiles(withFiles, "a", all)).toEqual(["a.cpp", "x.hpp"]);
    expect(stepFiles(withFiles, "b", all)).toEqual(["b.cpp"]);
  });
  it("shows every file for the whole lesson, an unknown id, or a step that names none", () => {
    expect(stepFiles(withFiles, "all", all)).toEqual(all);
    expect(stepFiles([{ id: "c", title: "C", tests: "c:" }], "c", all)).toEqual(all);
  });
  it("opens on the first step not done, else the first, else nothing", () => {
    expect(firstOpenStep(withFiles, new Set(["a"]))).toBe("b");
    expect(firstOpenStep(withFiles, new Set(["a", "b"]))).toBe("a");
    expect(firstOpenStep([], new Set())).toBe("");
  });
});
