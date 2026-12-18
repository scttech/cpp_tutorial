// Requires Docker and the `zth-sandbox` image (docker build -t zth-sandbox ../runner-image).
// These are the "attack" tests: hostile programs must be contained and reported, not crash the service.
import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { config } from "../../src/config.js";
import { DockerSandbox } from "../../src/sandbox.js";
import { buildServer } from "../../src/server.js";

let app: Awaited<ReturnType<typeof buildServer>>;
const docker = new Docker();

async function run(source: string, opts: { flags?: string[]; wallMs?: number; stdin?: string; extra?: Record<string, string>; mode?: string; watches?: string[]; conditions?: { file: string; line: number; expr: string }[]; memory?: boolean } = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/run",
    payload: {
      mode: opts.mode ?? "run",
      userFiles: { "main.cpp": source, ...(opts.extra ?? {}) },
      flags: opts.flags ?? ["-std=c++20", "-pthread"],
      stdin: opts.stdin,
      watches: opts.watches,
      conditions: opts.conditions,
      memory: opts.memory,
      limits: { wallMs: opts.wallMs ?? 3000, memoryMb: 128 },
    },
  });
  expect(res.statusCode).toBe(200);
  return res.json();
}

async function leftoverSandboxes() {
  return (await docker.listContainers({ all: true, filters: { label: ["zth.sandbox=1"] } })).length;
}

beforeAll(async () => {
  app = await buildServer({ sandbox: new DockerSandbox(docker, config), config, logger: false });
});
afterAll(async () => {
  await app.close();
});

describe("functional", () => {
  it("compiles, runs, and passes stdin through", async () => {
    const r = await run(
      `#include <iostream>
#include <string>
int main(){ std::string s; std::cin >> s; std::cout << "hi " << s; }`,
      { stdin: "bob" },
    );
    expect(r).toMatchObject({ compiled: true, stdout: "hi bob", exitCode: 0, timedOut: false });
  });
  it("supports exceptions", async () => {
    const r = await run(`#include <iostream>
#include <stdexcept>
int main(){ try { throw std::runtime_error("boom"); } catch (const std::exception& e) { std::cout << e.what(); } }`);
    expect(r.stdout).toBe("boom");
  });
  it("returns structured diagnostics for compile errors", async () => {
    const r = await run(`int main(){ int x = "s"; }`);
    expect(r.compiled).toBe(false);
    expect(r.diagnostics.some((d: { severity: string; line: number }) => d.severity === "error" && d.line === 1)).toBe(true);
  });
  it("reports a crash signal", async () => {
    const r = await run(`#include <csignal>
int main(){ std::raise(SIGSEGV); }`);
    expect(r.signal).toBe("SIGSEGV");
  });
  it("test mode compiles hidden tests with user code", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/run",
      payload: {
        mode: "test",
        userFiles: { "solution.hpp": "inline int add(int a,int b){return a+b;}" },
        testFiles: {
          "test.cpp": `#include <cstdio>
#include "solution.hpp"
int main(){ std::printf("@@ZTH {\\"event\\":\\"test\\",\\"name\\":\\"add\\",\\"tier\\":\\"works\\",\\"status\\":\\"%s\\"}\\n", add(2,3)==5?"pass":"fail"); }`,
        },
        flags: ["-std=c++20"],
      },
    });
    expect(res.json().tests).toEqual([{ name: "add", status: "pass", tier: "works" }]);
  });
});

describe("containment", () => {
  it("kills an infinite loop", async () => {
    const r = await run(`int main(){ for(;;){} }`, { wallMs: 1000 });
    expect(r.timedOut).toBe(true);
  });
  it("blocks the network", async () => {
    const r = await run(`#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
int main(){ int s=socket(AF_INET,SOCK_STREAM,0); sockaddr_in a{}; a.sin_family=AF_INET; a.sin_port=htons(80); inet_pton(AF_INET,"1.1.1.1",&a.sin_addr); return connect(s,(sockaddr*)&a,sizeof a)==0 ? 0 : 7; }`);
    expect(r, JSON.stringify(r)).toMatchObject({ exitCode: 7 });
  });
  it("contains a fork bomb (pids limit) and the service survives", async () => {
    const r = await run(`#include <unistd.h>
int main(){ for(;;) fork(); }`, { wallMs: 2000 });
    expect(r.timedOut || r.signal !== null || r.exitCode !== 0).toBe(true);
    expect((await app.inject({ method: "GET", url: "/healthz" })).statusCode).toBe(200);
  }, 30_000);
  it("contains a memory hog (cgroup limit)", async () => {
    const r = await run(`#include <cstdlib>
#include <cstring>
int main(){ for(;;){ char* p=(char*)std::malloc(1<<20); if(p) std::memset(p,1,1<<20); } }`, { wallMs: 5000 });
    expect(r.exitCode === 0 && !r.timedOut).toBe(false);
  }, 30_000);
  it("caps huge output", async () => {
    const r = await run(`#include <cstdio>
int main(){ for(int i=0;i<2000000;i++) std::puts("xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"); }`, { wallMs: 5000 });
    expect(r.stdout.length).toBeLessThan(70_000);
    expect(r.stdout).toContain("[output truncated]");
  }, 30_000);
  it("cannot write outside the tmpfs (read-only rootfs)", async () => {
    const r = await run(`#include <cstdio>
int main(){ FILE* f = std::fopen("/etc/pwned","w"); std::puts(f ? "WROTE" : "denied"); }`);
    expect(r.stdout.trim(), JSON.stringify(r)).toBe("denied");
  });
  it("runs as an unprivileged user", async () => {
    const r = await run(`#include <unistd.h>
#include <cstdio>
int main(){ std::printf("%d", (int)getuid()); }`);
    expect(r.stdout).toBe("10001");
  });
  it("leaves no containers behind", async () => {
    expect(await leftoverSandboxes()).toBe(0);
  });
});

describe("sanitizers", () => {
  const SAN = ["-std=c++20", "-fsanitize=address,undefined"];

  it("a clean program runs normally under the sanitizers, inside the 128 MB limit", async () => {
    const r = await run('#include <iostream>\n#include <vector>\nint main(){ std::vector<int> v(1000, 7); std::cout << v[999] << std::endl; }', { flags: SAN });
    expect(r.compiled).toBe(true);
    expect(r.stdout).toBe("7\n");
    expect(r.exitCode).toBe(0);
    expect(r.report).toBeUndefined();
  });

  it("reports a use-after-free with a file and line, and ends with exit code 77", async () => {
    const r = await run("int main() {\n    int* p = new int(5);\n    delete p;\n    return *p;\n}\n", { flags: SAN });
    expect(r.exitCode).toBe(77);
    expect(r.report).toMatchObject({ tool: "AddressSanitizer", kind: "heap-use-after-free" });
    expect(r.report.location).toMatchObject({ file: "main.cpp", line: 4 });
    expect(r.report.freedAt).toMatchObject({ file: "main.cpp", line: 3 });
    expect(r.report.allocatedAt).toMatchObject({ file: "main.cpp", line: 2 });
  });

  it("reports undefined behavior and a leak", async () => {
    const ub = await run("int main(int argc, char**) { int x = 2147483647; x += argc; return x; }", { flags: SAN });
    expect(ub.report).toMatchObject({ tool: "UndefinedBehaviorSanitizer", kind: "signed-integer-overflow" });
    const leak = await run("int main() { int* p = new int[4]; p[0] = 1; p = nullptr; }", { flags: SAN });
    expect(leak.exitCode).toBe(77);
    expect(leak.report).toMatchObject({ tool: "LeakSanitizer", kind: "leak" });
  });

  it("does not look for a report in a build without sanitizers, and a sanitizer flag outside the allow-list is rejected", async () => {
    const plain = await run("int main() { int* p = nullptr; return *p; }");
    expect(plain.report).toBeUndefined();
    const res = await app.inject({
      method: "POST",
      url: "/run",
      payload: { mode: "run", userFiles: { "main.cpp": "int main(){}" }, flags: ["-fsanitize=memory"] },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe("debug mode (the debugger)", () => {
  type Trace = {
    steps: { s: number[]; d: number; g: number; o: number; e: number }[];
    frames: { fn: string; line: number; vars: [string, string, number][] | null }[];
    globals: [string, string, number][][];
    values: { v: string; c?: [string, { v: string }][] }[];
    end: { reason: string; exitCode?: number; signal?: string };
  };
  const debug = (source: string, opts: { stdin?: string; wallMs?: number; watches?: string[]; conditions?: { file: string; line: number; expr: string }[]; memory?: boolean } = {}) =>
    run(source, { mode: "debug", flags: ["-std=c++20", "-Wall", "-pthread", "-fsanitize=address,undefined"], wallMs: opts.wallMs ?? 10_000, stdin: opts.stdin, watches: opts.watches, conditions: opts.conditions, memory: opts.memory });
  /** "line: name=value, ..." for the newest frame of each step. */
  const lines = (t: Trace) =>
    t.steps.map((s) => {
      const f = t.frames[s.s[0]!]!;
      return `${f.fn}:${f.line} ${(f.vars ?? []).map(([n, , v]) => `${n}=${t.values[v]!.v}`).join(", ")}`.trim();
    });

  it("records each line with its variables, the call stack, the output so far, and the exit code", async () => {
    const src = [
      "#include <iostream>",
      "#include <vector>",
      "int twice(int n) {",
      "    return n * 2;",
      "}",
      "int main() {",
      "    std::vector<int> v{1, 2};",
      "    int x = twice(v[1]);",
      '    std::cout << "x=" << x << "\\n";',
      "    return x;",
      "}",
    ].join("\n");
    const r = await debug(src);
    expect(r.compileOutput).toBe("");
    expect(r.compiled).toBe(true);
    expect(r.stdout).toBe("x=4\n");
    expect(r.exitCode).toBe(4);
    const t = r.trace as Trace;
    expect(t.end).toEqual({ reason: "exited", exitCode: 4 });
    expect(lines(t)).toEqual([
      "main:7",
      "main:8 v=std::vector of length 2, capacity 2",
      "twice:4 n=2",
      "main:9 v=std::vector of length 2, capacity 2, x=4",
      "main:10 v=std::vector of length 2, capacity 2, x=4",
      "main:11 v=std::vector of length 2, capacity 2, x=4",
    ]);
    const inTwice = t.steps[2]!;
    expect(inTwice.d).toBe(2);
    expect(t.frames[inTwice.s[1]!]).toMatchObject({ fn: "main", line: 8 });
    expect(t.values[t.frames[t.steps[1]!.s[0]!]!.vars![0]![2]]!.c).toEqual([["[0]", { v: "1" }], ["[1]", { v: "2" }]]);
    expect(r.stdout.slice(0, t.steps[3]!.o)).toBe("");
    expect(r.stdout.slice(0, t.steps[4]!.o)).toBe("x=4\n");
    expect(r.report).toBeUndefined(); // built without the sanitizers it asked for
  }, 60_000);

  it("ends a crash at the line that crashed, with the signal", async () => {
    const r = await debug("struct Node { int v; Node* next; };\nint sum(Node* n) {\n    return n->v + sum(n->next);\n}\nint main() {\n    Node b{2, nullptr}, a{1, &b};\n    return sum(&a);\n}\n");
    const t = r.trace as Trace;
    expect(t.end).toEqual({ reason: "signal", signal: "SIGSEGV" });
    expect(r.signal).toBe("SIGSEGV");
    expect(lines(t).at(-1)).toBe("sum:3 n=0x0");
    expect(t.steps.at(-1)!.d).toBe(4);
  }, 60_000);

  it("stops a program that never ends at the time limit, keeping what it recorded and where it was", async () => {
    const r = await debug("int main() {\n    long n = 0;\n    for (;;) { ++n; }\n}\n", { wallMs: 3000 });
    const t = r.trace as Trace;
    expect(r.timedOut).toBe(true);
    expect(t.end.reason).toBe("time");
    expect(lines(t).at(-1)).toMatch(/^main:3 n=\d+$/);
    expect(await leftoverSandboxes()).toBe(0);
  }, 60_000);

  it("a fast loop over several lines fills the recording up to its step limit (gdb's own echo of each stop must not flood the output cap)", async () => {
    const r = await debug("int main() {\n    long n = 0;\n    while (true) {\n        ++n;\n    }\n}\n");
    const t = r.trace as Trace;
    expect(t.end.reason).toBe("steps");
    expect(t.steps).toHaveLength(5000);
    expect(lines(t).at(-1)).toMatch(/^main:[34] n=\d+$/);
  }, 60_000);

  it("stops a program blocked in a system call (sleep_for) at the time limit", async () => {
    const r = await debug("#include <chrono>\n#include <thread>\nint main() {\n    int x = 1;\n    std::this_thread::sleep_for(std::chrono::seconds(60));\n    return x;\n}\n", { wallMs: 3000 });
    const t = r.trace as Trace;
    expect(t.end.reason).toBe("time");
    expect(lines(t).at(-1)).toBe("main:5 x=1");
  }, 60_000);

  it("passes stdin through and shows global variables", async () => {
    const r = await debug("#include <iostream>\nint total = 0;\nint main() {\n    int a, b;\n    std::cin >> a >> b;\n    total = a + b;\n    std::cout << total;\n}\n", { stdin: "3 4" });
    const t = r.trace as Trace;
    expect(r.stdout).toBe("7");
    const last = t.steps.at(-1)!;
    expect(t.globals[last.g]!.map(([n, , v]) => `${n}=${t.values[v]!.v}`)).toEqual(["total=7"]);
  }, 60_000);

  it("evaluates watch expressions at every step, shares unchanged results, reports the ones that cannot be evaluated, and never changes the run", async () => {
    const src = [
      "#include <vector>",
      "int main() {", //                      2
      "    std::vector<int> v{1, 2, 3};", //  3
      "    int n = 0;", //                    4
      "    for (int x : v) {", //             5
      "        n += x;", //                   6
      "    }", //                             7
      "    return n;", //                     8
      "}",
    ].join("\n");
    const r = await debug(src, { watches: ["n", "v.size()", "n * 2", "nope"] });
    const t = r.trace as Omit<Trace, "steps" | "values"> & { watches: string[]; watchSets: [string, number][][]; steps: { w?: number }[]; values: { v: string; x?: boolean }[] };
    expect(t.watches).toEqual(["n", "v.size()", "n * 2", "nope"]);
    expect(t.end).toEqual({ reason: "exited", exitCode: 6 });
    const at = (i: number) => t.watchSets[t.steps[i]!.w!]!.map(([type, v]) => `${type}|${t.values[v]!.v}${t.values[v]!.x ? " (error)" : ""}`);
    const last = t.steps.length - 1;
    expect(at(last)[0]).toBe("int|6");
    expect(at(last)[2]).toBe("int|12");
    expect(at(last)[3]).toContain("(error)");
    expect(at(last)[3]).toContain("nope");
    // v.size() is a call into the program: the learner's own container answers
    expect(at(last)[1]).toMatch(/^(unsigned )?long\|3$/);
    // a value that did not change between two steps is the same entry (stored once)
    const sets = new Set(t.steps.map((s) => s.w));
    expect(sets.size).toBeLessThan(t.steps.length);
    expect(t.steps.every((s) => s.w !== undefined)).toBe(true);
    expect(r.exitCode).toBe(6);
  }, 90_000);

  it("checks a conditional breakpoint each time the program arrives at its line, and says which conditions held", async () => {
    const src = [
      "#include <vector>",
      "int main() {", //                      2
      "    std::vector<int> v{1, 2, 3};", //  3
      "    int n = 0;", //                    4
      "    for (int x : v) {", //             5
      "        n += x;", //                   6
      "    }", //                             7
      "    return n;", //                     8
      "}",
    ].join("\n");
    const r = await debug(src, {
      conditions: [
        { file: "main.cpp", line: 6, expr: "x == 2" },
        { file: "main.cpp", line: 6, expr: "n > 100" },
        { file: "main.cpp", line: 6, expr: "nope" },
        { file: "main.cpp", line: 8, expr: "n == 6" },
      ],
    });
    const t = r.trace as Omit<Trace, "steps"> & { steps: { s: number[]; c?: number[] }[]; conditions: unknown[]; conditionErrors: (string | null)[] };
    expect(t.conditions).toHaveLength(4);
    const at = (line: number) => t.steps.filter((s) => t.frames[s.s[0]!]!.line === line);
    // three arrivals at line 6: the first and third have x of 1 and 3 (only the unevaluable one holds), the second has x == 2
    expect(at(6).map((s) => s.c ?? [])).toEqual([[2], [0, 2], [2]]);
    expect(at(8).map((s) => s.c ?? [])).toEqual([[3]]);
    expect(t.conditionErrors[0]).toBeNull();
    expect(t.conditionErrors[2]).toContain("nope");
    // a step at a line with no condition records nothing
    expect(at(4).every((s) => s.c === undefined)).toBe(true);
    expect(r.exitCode).toBe(6);
  }, 90_000);

  it("records where values live when the memory view asks: address, size, region and bytes, pointers followed into the heap", async () => {
    const src = [
      "#include <vector>",
      "int g = 5;", //                       2
      "int main() {", //                     3
      "    int n = 258;", //                 4
      "    int* p = new int(7);", //         5
      "    int* q = &n;", //                 6
      "    std::vector<int> v{1, 2, 3};", // 7
      "    *p = 8;", //                      8
      "    delete p;", //                    9
      "    return n + g + *q;", //           10
      "}",
    ].join("\n");
    type Node = { v: string; c?: [string, Node][]; a?: string; z?: number; r?: string; b?: string };
    const r = await debug(src, { memory: true });
    const t = r.trace as Omit<Trace, "values"> & { values: Node[]; memory?: boolean };
    expect(t.memory).toBe(true);
    const step = t.steps.find((s) => t.frames[s.s[0]!]!.line === 9)!;
    const vars = Object.fromEntries(t.frames[step.s[0]!]!.vars!.map(([n, , v]) => [n, t.values[v]!]));
    // an int on the stack: 258 = 0x102, little-endian
    expect(vars.n).toMatchObject({ z: 4, r: "stack", b: "02010000" });
    expect(vars.n!.a).toMatch(/^0x7ff/);
    // a pointer: its own bytes are the address it holds, and the int it points to is on the heap
    expect(vars.p).toMatchObject({ z: 8, r: "stack" });
    const target = vars.p!.c![0]![1];
    expect(target).toMatchObject({ z: 4, r: "heap", b: "08000000" });
    expect(vars.p!.b).toBe(Buffer.from(BigInt(target.a!).toString(16).padStart(16, "0"), "hex").reverse().toString("hex"));
    // a pointer to a local points into the stack, at that variable
    expect(vars.q!.c![0]![1].a).toBe(vars.n!.a);
    expect(vars.q!.c![0]![1].r).toBe("stack");
    // a vector lives on the stack, its elements on the heap
    expect(vars.v).toMatchObject({ z: 24, r: "stack" });
    expect(vars.v!.c![0]![1]).toMatchObject({ z: 4, r: "heap", b: "01000000" });
    // a global is the program's own memory
    const g = t.globals[t.steps.find((s) => s.g >= 0)!.g]!.map(([n, , v]) => [n, t.values[v]!] as const).find(([n]) => n === "g")![1];
    expect(g).toMatchObject({ z: 4, r: "global", b: "05000000" });
    expect(r.exitCode).toBe(9); // 258 + 5 + 258, modulo 256
  }, 90_000);

  it("records no addresses unless the memory view asks", async () => {
    const r = await debug("int main() {\n    int n = 1;\n    return n;\n}\n");
    expect(JSON.stringify(r.trace.values)).not.toContain('"a":');
    expect(r.trace.memory).toBe(false);
  }, 60_000);

  it("refuses a watch that would change the program, before anything runs", async () => {
    for (const w of ["n = 99", "n++", "$rip", "n; n"]) {
      const res = await app.inject({ method: "POST", url: "/run", payload: { mode: "debug", userFiles: { "main.cpp": "int main(){}" }, watches: [w] } });
      expect(res.statusCode, w).toBe(400);
    }
  });

  it("a run with no watches records none", async () => {
    const r = await debug("int main() {\n    return 1;\n}\n");
    expect(r.trace.watches ?? []).toEqual([]);
    expect(r.trace.steps.every((s: { w?: number }) => s.w === undefined)).toBe(true);
  }, 60_000);

  it("a program that kills its debugger gets no recording, and the service carries on", async () => {
    const r = await debug("#include <signal.h>\n#include <unistd.h>\nint main() {\n    kill(getppid(), SIGKILL);\n    return 0;\n}\n");
    expect(r.trace).toBeUndefined();
    const ok = await debug("int main() {\n    return 3;\n}\n");
    expect(ok.trace.end).toEqual({ reason: "exited", exitCode: 3 });
    expect(await leftoverSandboxes()).toBe(0);
  }, 90_000);

  it("is rejected with a flag outside the allow-list, like any run", async () => {
    const res = await app.inject({ method: "POST", url: "/run", payload: { mode: "debug", userFiles: { "main.cpp": "int main(){}" }, flags: ["-fplugin=x.so"] } });
    expect(res.statusCode).toBe(400);
  });
});

describe("debug mode in lessons (several files, one test)", () => {
  type Trace = {
    steps: { s: number[]; d: number }[];
    frames: { fn: string; file: string; line: number; vars: [string, string, number][] | null }[];
    values: { v: string }[];
    end: { reason: string; exitCode?: number; signal?: string };
  };
  const lessonDebug = async (userFiles: Record<string, string>, opts: { testFiles?: Record<string, string>; debugTest?: string; libs?: string[] } = {}) => {
    const res = await app.inject({
      method: "POST",
      url: "/run",
      payload: {
        mode: "debug",
        userFiles,
        testFiles: opts.testFiles ?? {},
        debugTest: opts.debugTest,
        libs: opts.libs ?? [],
        flags: ["-std=c++20", "-Wall", "-Wextra"],
        limits: { wallMs: 10_000, memoryMb: 512 },
      },
    });
    expect(res.statusCode).toBe(200);
    return res.json();
  };
  /** "file:line fn" of the newest frame of each step. */
  const places = (t: Trace) => t.steps.map((s) => t.frames[s.s[0]!]!).map((f) => `${f.file}:${f.line} ${f.fn}`);

  const header = [
    "#pragma once", //                                               1
    "#include <vector>", //                                          2
    "template <class T>", //                                         3
    "T biggest(const std::vector<T>& v) {", //                       4
    "    T best = v[0];", //                                         5
    "    for (const T& x : v)", //                                   6
    "        if (best < x) best = x;", //                            7
    "    return best;", //                                           8
    "}", //                                                          9
    "inline int first(const int* p) {", //                          10
    "    return *p;", //                                            11
    "}", //                                                         12
  ].join("\n");
  const tests = [
    '#include "big.hpp"',
    '#include "zth_test.hpp"',
    "static int helper() { return 41; }",
    'ZTH_TEST("works", "biggest of three") {',
    "    int h = helper();",
    "    ZTH_EXPECT_EQ(biggest(std::vector<int>{3, h, 7}), 99);",
    "}",
    'ZTH_TEST("works", "a \\"quoted\\" name; with $(stuff)") {',
    "    ZTH_EXPECT_EQ(biggest(std::vector<int>{1}), 1);",
    "}",
    'ZTH_TEST("robust", "a null pointer") {',
    "    ZTH_EXPECT_EQ(first(nullptr), 0);",
    "}",
  ].join("\n");

  it("records a read-only main.cpp and the learner's header, template instantiations included", async () => {
    const main = '#include <iostream>\n#include "big.hpp"\nint main() {\n    std::cout << biggest(std::vector<int>{4, 9, 2});\n}\n';
    const r = await lessonDebug({ "big.hpp": header, "main.cpp": main });
    expect(r.stdout).toBe("9");
    const t = r.trace as Trace;
    expect(t.end).toEqual({ reason: "exited", exitCode: 0 });
    const p = places(t);
    expect(p[0]).toBe("main.cpp:4 main");
    expect(p).toContain("big.hpp:5 biggest<int>");
    expect(new Set(t.frames.map((f) => f.file))).toEqual(new Set(["main.cpp", "big.hpp"]));
  }, 60_000);

  it("debugs one test: only the learner's files are recorded, and the result is that test's", async () => {
    const r = await lessonDebug({ "big.hpp": header }, { testFiles: { "test.cpp": tests }, debugTest: "biggest of three" });
    expect(r.compiled).toBe(true);
    const t = r.trace as Trace;
    expect(t.frames.every((f) => f.file === "big.hpp")).toBe(true); // never the hidden test.cpp (helper, the test body)
    expect(places(t)[0]).toBe("big.hpp:5 biggest<int>");
    expect(r.tests).toEqual([expect.objectContaining({ name: "biggest of three", status: "fail", message: "expected 99, got 41" })]);
    expect(r.stdout).toContain('@@ZTH {"event":"test","name":"biggest of three"'); // as written: the steps' offsets count it
    expect(t.end).toEqual({ reason: "exited", exitCode: 1 });
  }, 60_000);

  it("finds a test by any name (quotes, shell characters), and a crash in a test ends at the learner's line", async () => {
    const quoted = await lessonDebug({ "big.hpp": header }, { testFiles: { "test.cpp": tests }, debugTest: 'a "quoted" name; with $(stuff)' });
    expect(quoted.tests).toEqual([expect.objectContaining({ status: "pass" })]);
    const crash = await lessonDebug({ "big.hpp": header }, { testFiles: { "test.cpp": tests }, debugTest: "a null pointer" });
    const t = crash.trace as Trace;
    expect(t.end).toEqual({ reason: "signal", signal: "SIGSEGV" });
    expect(places(t).at(-1)).toBe("big.hpp:11 first");
  }, 90_000);

  it("a test that is not there: nothing recorded, and the harness says so", async () => {
    const r = await lessonDebug({ "big.hpp": header }, { testFiles: { "test.cpp": tests }, debugTest: "no such test" });
    expect(r.trace.steps).toEqual([]);
    expect(r.stdout).toContain('@@ZTH {"event":"missing"}');
    expect(r.tests).toEqual([]);
  }, 60_000);

  it("a test that runs the learner's main(): main.cpp is recorded under its own name", async () => {
    const main = "#include <iostream>\nint main() {\n    int n;\n    std::cin >> n;\n    std::cout << n * 2;\n}\n";
    const t1 = '#include "zth_test.hpp"\nZTH_TEST("works", "doubles") {\n    ZTH_EXPECT_EQ(ZTH_RUN_USER_MAIN("21").out, std::string("42"));\n}\n';
    const r = await lessonDebug({ "main.cpp": main }, { testFiles: { "test.cpp": t1 }, debugTest: "doubles" });
    expect(places(r.trace as Trace)).toEqual(["main.cpp:4 main", "main.cpp:5 main", "main.cpp:6 main"]); // line 3 (int n;) has no code
    expect(r.tests).toEqual([expect.objectContaining({ status: "pass" })]);
  }, 60_000);

  it("a GoogleTest program starts in the first test, not in the framework's registration code", async () => {
    const t1 = '#include <gtest/gtest.h>\n#include "big.hpp"\nTEST(Big, OfThree) {\n    EXPECT_EQ(biggest(std::vector<int>{3, 8, 7}), 8);\n}\n';
    const r = await lessonDebug({ "big.hpp": header, "big_test.cpp": t1 }, { libs: ["gtest"] });
    const p = places(r.trace as Trace);
    expect(p[0]).toMatch(/^big_test\.cpp:4 /);
    expect(p).toContain("big.hpp:5 biggest<int>");
    expect(p.some((x) => /__cxx_global_var_init|AddToRegistry/.test(x))).toBe(false);
    expect(r.stdout).toContain("[  PASSED  ] 1 test");
  }, 60_000);
});
