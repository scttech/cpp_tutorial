import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { parseDiagnostics } from "../src/diagnostics.js";
import { JobQueue, QueueFullError } from "../src/queue.js";
import { buildServer } from "../src/server.js";
import type { Sandbox, SandboxOutput } from "../src/types.js";
import { parseTrace } from "../src/trace.js";
import { normalize, runBodySchema } from "../src/validate.js";
import { extractTestResults } from "../src/zth.js";

describe("parseDiagnostics", () => {
  it("parses errors, warnings and notes, stripping /work/", () => {
    const raw = [
      "/work/main.cpp:3:5: error: use of undeclared identifier 'x'",
      "    3 |     x = 1;",
      "      |     ^",
      "main.cpp:7:1: warning: unused variable 'y' [-Wunused-variable]",
      "main.cpp:2:1: note: declared here",
      "main.cpp:1:10: fatal error: 'nope.h' file not found",
    ].join("\n");
    const d = parseDiagnostics(raw);
    expect(d).toHaveLength(4);
    expect(d[0]).toMatchObject({ severity: "error", file: "main.cpp", line: 3, column: 5 });
    expect(d[1]?.severity).toBe("warning");
    expect(d[2]?.severity).toBe("note");
    expect(d[3]?.severity).toBe("error");
  });
});

describe("parseDiagnostics: linker output", () => {
  it("parses undefined reference, multiple definition and the final link failure", () => {
    const raw = [
      "/usr/bin/ld: /tmp/main-7f4a4e.o: in function `main':",
      "main.cpp:(.text+0x15): undefined reference to `f(int)'",
      "/usr/bin/ld: /tmp/b-a23990.o: in function `g()':",
      "b.cpp:(.text+0x0): multiple definition of `g()'; /tmp/a-8161fb.o:a.cpp:(.text+0x0): first defined here",
      "clang++: error: linker command failed with exit code 1 (use -v to see invocation)",
    ].join("\n");
    const d = parseDiagnostics(raw);
    expect(d).toEqual([
      { severity: "error", file: "main.cpp", line: 0, column: 0, message: "undefined reference to `f(int)'" },
      {
        severity: "error",
        file: "b.cpp",
        line: 0,
        column: 0,
        message: "multiple definition of `g()'; /tmp/a-8161fb.o:a.cpp:(.text+0x0): first defined here",
      },
      { severity: "error", file: "(linker)", line: 0, column: 0, message: "linker command failed with exit code 1 (use -v to see invocation)" },
    ]);
  });
});

describe("extractTestResults", () => {
  it("separates protocol lines from user output", () => {
    const out = [
      "hello",
      '@@ZTH {"event":"test","name":"a","tier":"works","status":"pass","ms":0.3}',
      '@@ZTH {"event":"test","name":"b","tier":"robust","status":"fail","msg":"expected 1, got 2"}',
      "@@ZTH not json",
      '@@ZTH {"event":"summary","passed":1,"failed":1}',
      "world",
    ].join("\n");
    const r = extractTestResults(out);
    expect(r.stdout).toBe("hello\nworld");
    expect(r.tests).toEqual([
      { name: "a", status: "pass", tier: "works", durationMs: 0.3 },
      { name: "b", status: "fail", tier: "robust", message: "expected 1, got 2" },
    ]);
  });
  it("marks results the runner made (analyzers, grading checks), which are not tests the debugger can run", () => {
    const r = extractTestResults('@@ZTH {"event":"test","name":"clang-tidy: no findings","tier":"clean","status":"fail","source":"runner"}');
    expect(r.tests).toEqual([{ name: "clang-tidy: no findings", tier: "clean", status: "fail", source: "runner" }]);
    expect(extractTestResults('@@ZTH {"event":"test","name":"x","status":"pass","source":"evil"}').tests).toEqual([{ name: "x", status: "pass" }]);
  });
});

describe("validation", () => {
  const ok = { userFiles: { "main.cpp": "int main(){}" } };
  it("accepts a minimal request and applies defaults", () => {
    const n = normalize(runBodySchema.parse({ ...ok, flags: ["-std=c++20", "-Wall"] }), config);
    expect(n.limits.wallMs).toBe(5000);
    expect(n.mode).toBe("run");
  });
  it("clamps limits to server ceilings", () => {
    const n = normalize(runBodySchema.parse({ ...ok, limits: { wallMs: 999999, memoryMb: 99999 } }), config);
    expect(n.limits.wallMs).toBe(config.ceilings.wallMs);
    expect(n.limits.memoryMb).toBe(config.ceilings.memoryMb);
  });
  it.each([["-fplugin=/x.so"], ["@/etc/passwd"], ["-o/etc/x"], ["--sysroot=/"], ["-I/etc"], ["-std=c++20;ls"]])(
    "rejects dangerous flag %s",
    (flag) => {
      expect(runBodySchema.safeParse({ ...ok, flags: [flag] }).success).toBe(false);
    },
  );
  it("accepts libs, analyzers and the grade mode", () => {
    const n = normalize(
      runBodySchema.parse({ ...ok, mode: "grade", libs: ["gtest", "catch2"], analyzers: [{ tool: "clang-tidy", files: ["a.cpp"], checks: "bugprone-*,-bugprone-easily-swappable-parameters" }] }),
      config,
    );
    expect(n.mode).toBe("grade");
    expect(n.libs).toEqual(["gtest", "catch2"]);
    expect(n.analyzers[0]?.tool).toBe("clang-tidy");
  });
  it("defaults libs and analyzers to none", () => {
    const n = normalize(runBodySchema.parse(ok), config);
    expect(n.libs).toEqual([]);
    expect(n.analyzers).toEqual([]);
  });
  it.each([
    [{ libs: ["boost"] }],
    [{ analyzers: [{ tool: "rm", files: ["a.cpp"] }] }],
    [{ analyzers: [{ tool: "clang-tidy", files: ["../a.cpp"] }] }],
    [{ analyzers: [{ tool: "clang-tidy", files: ["a.cpp"], checks: "x$(id)" }] }],
    [{ analyzers: [{ tool: "clang-tidy", files: [] }] }],
    [{ mode: "compile" }],
  ])("rejects %j", (extra) => {
    expect(runBodySchema.safeParse({ ...ok, ...extra }).success).toBe(false);
  });
  it("passes on the watch expressions, only in debug mode, and only ones that look without changing", () => {
    const watched = (watches: string[], mode = "debug") => runBodySchema.safeParse({ ...ok, mode, watches });
    const good = ["n", "v.size()", "arr[i] * 2", "*p", "p->next->value", "a <= b && c != d", "x == 3", "arr@3", "'a'", "(n << 2) >= 4"];
    for (const w of good) expect(watched([w]).success, w).toBe(true);
    const bad = ["", "  ", "x = 5", "i++", "--i", "x += 1", "x <<= 1", "x >>= 1", "$rip", "$_exitcode", "a; b", "`ls`", '"abc"', "x".repeat(201), "tab\there"];
    for (const w of bad) expect(watched([w]).success, w).toBe(false);
    expect(watched(Array.from({ length: 9 }, (_, i) => `v${i}`)).success).toBe(false);
    expect(watched(["n"], "run").success).toBe(false);
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug", watches: ["n", "v.size()"] }), config).watches).toEqual(["n", "v.size()"]);
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug" }), config).watches).toBeUndefined();
  });
  it("passes on conditional breakpoints, only in debug mode, only with a condition that looks without changing", () => {
    const cond = (conditions: unknown[], mode = "debug") => runBodySchema.safeParse({ ...ok, mode, conditions });
    expect(cond([{ file: "main.cpp", line: 6, expr: "x == 2" }, { file: "src/a.hpp", line: 1, expr: "p != nullptr && p->n > 3" }]).success).toBe(true);
    for (const bad of [
      { file: "main.cpp", line: 6, expr: "x = 2" },
      { file: "main.cpp", line: 6, expr: "" },
      { file: "main.cpp", line: 0, expr: "x" },
      { file: "../etc/passwd", line: 1, expr: "x" },
      { file: "main.cpp; rm", line: 1, expr: "x" },
      { file: "main.cpp", line: 1.5, expr: "x" },
    ])
      expect(cond([bad]).success, JSON.stringify(bad)).toBe(false);
    expect(cond(Array.from({ length: 9 }, (_, i) => ({ file: "main.cpp", line: i + 1, expr: "x" }))).success).toBe(false);
    expect(cond([{ file: "main.cpp", line: 6, expr: "x" }], "run").success).toBe(false);
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug", conditions: [{ file: "main.cpp", line: 6, expr: "x == 2" }] }), config).conditions).toEqual([{ file: "main.cpp", line: 6, expr: "x == 2" }]);
  });
  it("passes on the memory flag, only in debug mode", () => {
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug", memory: true }), config).memory).toBe(true);
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug" }), config).memory).toBeUndefined();
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug", memory: false }), config).memory).toBeUndefined();
    expect(runBodySchema.safeParse({ ...ok, mode: "run", memory: true }).success).toBe(false);
    expect(runBodySchema.safeParse({ ...ok, mode: "debug", memory: "yes" }).success).toBe(false);
  });
  it("passes on the test to debug, only in debug mode", () => {
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug", debugTest: 'a "quoted" name; with $(stuff)' }), config).debugTest).toBe('a "quoted" name; with $(stuff)');
    expect(normalize(runBodySchema.parse({ ...ok, mode: "debug" }), config).debugTest).toBeUndefined();
    expect(runBodySchema.safeParse({ ...ok, mode: "test", debugTest: "t" }).success).toBe(false);
    expect(runBodySchema.safeParse({ ...ok, mode: "debug", debugTest: "" }).success).toBe(false);
    expect(runBodySchema.safeParse({ ...ok, mode: "debug", debugTest: "x".repeat(501) }).success).toBe(false);
  });
  it.each([["../evil.cpp"], ["/abs.cpp"], ["a b.cpp"], [""]])("rejects file name %j", (name) => {
    expect(runBodySchema.safeParse({ userFiles: { [name]: "x" } }).success).toBe(false);
  });
});

describe("JobQueue", () => {
  it("limits concurrency and rejects when the wait queue is full", async () => {
    const q = new JobQueue(1, 1);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const first = q.run(() => gate);
    const second = q.run(async () => "second");
    await expect(q.run(async () => "third")).rejects.toBeInstanceOf(QueueFullError);
    expect(q.stats).toEqual({ running: 1, queued: 1 });
    release();
    await first;
    expect(await second).toBe("second");
    expect(q.stats).toEqual({ running: 0, queued: 0 });
  });
});

describe("POST /run (fake sandbox)", () => {
  const fake: Sandbox = {
    async execute(): Promise<SandboxOutput> {
      return {
        compiled: true,
        compileOutput: "main.cpp:1:1: warning: w",
        stdout: 'hi\n@@ZTH {"event":"test","name":"t","status":"pass"}',
        stderr: "",
        exitCode: 0,
        signal: null,
        timedOut: false,
        compileMs: 5,
        runMs: 1,
      };
    },
  };
  it("returns a RunResult with diagnostics and parsed tests", async () => {
    const app = await buildServer({ sandbox: fake, config, logger: false });
    const res = await app.inject({
      method: "POST",
      url: "/run",
      payload: { userFiles: { "main.cpp": "int main(){}" }, flags: ["-std=c++20"] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.stdout).toBe("hi");
    expect(body.tests).toEqual([{ name: "t", status: "pass" }]);
    expect(body.diagnostics[0].severity).toBe("warning");
    await app.close();
  });
  it("answers the site at localhost and at 127.0.0.1 (different origins to a browser), and no one else", async () => {
    const app = await buildServer({ sandbox: fake, config, logger: false });
    const allowed = async (origin: string) => (await app.inject({ method: "GET", url: "/healthz", headers: { origin } })).headers["access-control-allow-origin"];
    expect(await allowed("http://localhost:5173")).toBe("http://localhost:5173");
    expect(await allowed("http://127.0.0.1:5173")).toBe("http://127.0.0.1:5173");
    expect(await allowed("http://evil.example")).toBeUndefined();
    await app.close();
  });
  it("400s on a bad request", async () => {
    const app = await buildServer({ sandbox: fake, config, logger: false });
    const res = await app.inject({ method: "POST", url: "/run", payload: { userFiles: { "../x.cpp": "" } } });
    expect(res.statusCode).toBe(400);
    await app.close();
  });
});

describe("debug recordings", () => {
  const good = () => ({
    steps: [
      { s: [0], d: 1, g: -1, o: 0, e: 0 },
      { s: [1, 0], d: 2, g: 0, o: 3, e: 0 },
    ],
    frames: [
      { fn: "main", file: "main.cpp", line: 4, vars: [["v", "std::vector<int>", 0]] },
      { fn: "f", file: "main.cpp", line: 2, vars: null },
    ],
    globals: [[["g_count", "int", 1]]],
    values: [{ v: "std::vector of length 2", c: [["[0]", { v: "1" }], ["[1]", { v: "2" }]] }, { v: "0" }],
    end: { reason: "exited", exitCode: 0 },
  });

  it("accepts a well-formed recording", () => {
    expect(parseTrace(good())).toEqual(good());
  });
  it.each([
    ["a frame id that does not exist", (t: ReturnType<typeof good>) => void (t.steps[1]!.s = [7])],
    ["a value id that does not exist", (t: ReturnType<typeof good>) => void (t.frames[0]!.vars![0]![2] = 9)],
    ["a globals id that does not exist", (t: ReturnType<typeof good>) => void (t.steps[0]!.g = 3)],
    ["a depth smaller than the stack", (t: ReturnType<typeof good>) => void (t.steps[1]!.d = 1)],
    ["an unknown end", (t: ReturnType<typeof good>) => void ((t.end as { reason: string }).reason = "nope")],
    ["a signal that is not a signal name", (t: ReturnType<typeof good>) => void Object.assign(t.end, { reason: "signal", signal: "<b>x</b>" })],
    ["an overlong value", (t: ReturnType<typeof good>) => void (t.values[1]!.v = "x".repeat(5000))],
  ])("rejects %s", (_, spoil) => {
    const t = good();
    spoil(t);
    expect(parseTrace(t)).toBeUndefined();
  });
  it("rejects what is not a recording", () => {
    expect(parseTrace(null)).toBeUndefined();
    expect(parseTrace("trace")).toBeUndefined();
    expect(parseTrace({ steps: [] })).toBeUndefined();
  });

  const sandboxWith = (trace: unknown): Sandbox => ({
    async execute(job) {
      expect(job.mode).toBe("debug");
      return { compiled: true, compileOutput: "", stdout: "hi\n", stderr: "", exitCode: 0, signal: null, timedOut: false, compileMs: 1, runMs: 1, trace };
    },
  });
  const debugRun = async (sandbox: Sandbox) => {
    const app = await buildServer({ sandbox, config, logger: false });
    const res = await app.inject({ method: "POST", url: "/run", payload: { mode: "debug", userFiles: { "main.cpp": "int main(){}" } } });
    await app.close();
    return res;
  };
  it("are passed on in a debug run's result", async () => {
    const res = await debugRun(sandboxWith(good()));
    expect(res.statusCode).toBe(200);
    expect(res.json().trace).toEqual(good());
  });
  it("keep the program's output as written (the steps count into it), and give the debugged test's result", async () => {
    const line = '@@ZTH {"event":"test","name":"t","tier":"works","status":"fail","msg":"m"}';
    let seen: string | undefined;
    const sandbox: Sandbox = {
      async execute(job) {
        seen = job.debugTest;
        return { compiled: true, compileOutput: "", stdout: `${line}\n`, stderr: "", exitCode: 1, signal: null, timedOut: false, compileMs: 1, runMs: 1, trace: good() };
      },
    };
    const app = await buildServer({ sandbox, config, logger: false });
    const res = await app.inject({ method: "POST", url: "/run", payload: { mode: "debug", debugTest: "t", userFiles: { "a.hpp": "" }, testFiles: { "test.cpp": "" } } });
    await app.close();
    expect(seen).toBe("t");
    expect(res.json().stdout).toBe(`${line}\n`);
    expect(res.json().tests).toEqual([{ name: "t", tier: "works", status: "fail", message: "m" }]);
  });
  it("are dropped, not passed on, when they fail the check", async () => {
    const res = await debugRun(sandboxWith({ ...good(), steps: "lots" }));
    expect(res.statusCode).toBe(200);
    expect(res.json().trace).toBeUndefined();
    expect(res.json().stdout).toBe("hi\n");
  });
});
