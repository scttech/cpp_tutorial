import { describe, expect, it } from "vitest";
import { TOPICS, combine, coverage, engineFindings, engineRequest, evidenceReport, fingerprint, isTop25, patternFindings, topicsFor, topicByEngine, STANDARD_IDS } from "../src/index.ts";
import { blank } from "../src/blank.ts";
import type { StandardId } from "../src/index.ts";

const ALL: StandardId[] = STANDARD_IDS;
const hits = (src: string, std: StandardId[] = ALL) => patternFindings({ "main.cpp": src }, std).map((f) => f.topic);

describe("catalog", () => {
  it("has unique topic ids", () => {
    expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length);
  });
  it("gives every topic a way to be detected", () => {
    for (const t of TOPICS) expect(t.detect.length + t.patterns.length, t.id).toBeGreaterThan(0);
  });
  it("maps each engine check to exactly one topic", () => {
    const seen = new Map<string, string>();
    for (const t of TOPICS)
      for (const d of t.detect) {
        const key = `${d.tool}:${d.check}`;
        expect(seen.get(key), `${key} is in ${seen.get(key)} and ${t.id}`).toBeUndefined();
        seen.set(key, t.id);
      }
  });
  it("uses well-formed rule ids and CWE numbers", () => {
    const shapes: Record<string, RegExp> = {
      cert: /^[A-Z]{3}\d{2}-(C|CPP)$/,
      "misra-cpp-2023": /^\d+\.\d+\.\d+$/,
      autosar: /^M?[A-Z]?\d+-\d+-\d+$/,
      "misra-c": /^(Dir )?\d+\.\d+$/,
      "misra-cpp-2008": /^\d+-\d+-\d+$/,
    };
    for (const t of TOPICS) {
      for (const c of t.cwe) expect(Number.isInteger(c) && c > 0, t.id).toBe(true);
      for (const [std, rs] of Object.entries(t.refs))
        for (const r of rs ?? []) expect(r.id, `${t.id} ${std}`).toMatch(shapes[std]!);
    }
  });
  it("finds a topic from an engine check", () => {
    expect(topicByEngine("cppcheck", "nullPointer")?.id).toBe("null-deref");
    expect(topicByEngine("clang-tidy", "nope")).toBeUndefined();
  });
  it("pins the CWE Top 25", () => {
    expect(isTop25(787)).toBe(true);
    expect(isTop25(1077)).toBe(false);
  });
});

describe("selection", () => {
  it("narrows the topics to the selected standards", () => {
    const cert = topicsFor(["cert"]);
    expect(cert.length).toBeGreaterThan(10);
    expect(cert.every((t) => t.refs.cert)).toBe(true);
    expect(topicsFor(["do-178c"]).length).toBe(TOPICS.length);
  });
  it("asks the engines only for what the selection needs", () => {
    const req = engineRequest(["cert"]);
    expect(req.cppcheck).toBe(true);
    expect(req.tidy).toContain("cert-err34-c");
    expect(req.tidy).not.toContain("misc-no-recursion"); // MISRA/AUTOSAR only
    expect(new Set(req.tidy).size).toBe(req.tidy.length);
  });
});

describe("patterns", () => {
  it("flags the classic dangerous calls", () => {
    expect(hits('char b[8]; gets(b); strcpy(b, s); system("ls"); int n = atoi(s); rand();')).toEqual(
      expect.arrayContaining(["gets", "unbounded-copy", "command-injection", "unchecked-string-conversion", "weak-random"]),
    );
  });
  it("ignores comments and string contents", () => {
    expect(hits("// gets(buf);\n/* strcpy(a, b); */\nconst char* m = \"call system(x)\";")).toEqual([]);
  });
  it("does not trip on member functions or lookalikes", () => {
    expect(hits("obj.rand(); my_gets(); std::string s; s.system();")).toEqual([]);
  });
  it("gives line and column", () => {
    const [f] = patternFindings({ "main.cpp": "int main() {\n  gets(b);\n}\n" }, ALL);
    expect([f?.line, f?.column]).toEqual([2, 3]);
  });
  it("sees scanf %s, hard-coded secrets and a variable format string", () => {
    const found = hits('scanf("%s", buf); const char* password = "hunter22"; printf(msg);');
    expect(found).toEqual(expect.arrayContaining(["scanf-string", "hardcoded-secret", "format-string"]));
    expect(hits('scanf("%63s", buf); printf("%s", msg); const char* password = getenv("P");')).toEqual([]);
  });
  it("sees C-style casts but not sizeof(int), (void)x or a function call", () => {
    expect(hits("int n = (int)x; char* p = (char*)malloc(4);")).toContain("c-style-cast");
    expect(hits("auto n = sizeof(int) * 4; (void)x; foo(int) ; f(a)(b);")).not.toContain("c-style-cast");
  });
  it("sees goto, union, raw new/delete, function-like macros", () => {
    const found = hits("#define SQ(x) ((x)*(x))\nunion U { int a; float b; };\nvoid f(){ int* p = new int; delete p; goto end; end:; }");
    expect(found).toEqual(expect.arrayContaining(["function-macro", "union", "raw-new-delete", "goto"]));
  });
  it("does not call placement new or a deleted function raw new/delete", () => {
    expect(hits("void f(){ new (buf) T; }\nstruct S { S(const S&) = delete; };")).not.toContain("raw-new-delete");
  });
  it("sees floating-point equality", () => {
    expect(hits("if (x == 0.1) {}")).toContain("float-equality");
    expect(hits("if (x == 1) {} if (y <= 0.5) {}")).not.toContain("float-equality");
  });
  it("only reports topics of the selected standards", () => {
    expect(hits("void f(){ goto a; a:; }", ["cert"])).toEqual([]);
    expect(hits("void f(){ goto a; a:; }", ["autosar"])).toEqual(["goto"]);
  });
  it("lists only the selected standards' rules on a finding", () => {
    const [f] = patternFindings({ "main.cpp": "gets(b);" }, ["cert"]);
    expect(Object.keys(f!.refs)).toEqual(["cert"]);
    expect(f!.cwe).toContain(242);
  });
  it("copes with raw strings and digit separators", () => {
    expect(hits('auto s = R"x(gets(a); )x"; int big = 1\'000; gets(b);')).toEqual(["gets"]);
  });
});

describe("blank", () => {
  it("keeps offsets", () => {
    const src = 'a /* x\ny */ "s\\"t" // c\nb';
    const { code, text } = blank(src);
    expect(code.length).toBe(src.length);
    expect(code.split("\n").length).toBe(3);
    expect(text).toContain('"s\\"t"');
    expect(code).not.toContain("s\\");
  });
});

describe("engine findings", () => {
  const files = { "main.cpp": "int main() { int* q = nullptr; *q = 1; }\n" };
  const raw = [
    { tool: "cppcheck" as const, check: "nullPointer", file: "main.cpp", line: 1, column: 36, severity: "error" as const, message: "Null pointer dereference: q", cwe: 476 },
    { tool: "clang-tidy" as const, check: "clang-analyzer-core.NullDereference", file: "main.cpp", line: 1, column: 36, severity: "warning" as const, message: "Dereference of null pointer" },
    { tool: "cppcheck" as const, check: "constVariablePointer", file: "main.cpp", line: 1, column: 20, severity: "warning" as const, message: "can be const", cwe: 398 },
    { tool: "cppcheck" as const, check: "somethingNew", file: "main.cpp", line: 1, column: 1, severity: "error" as const, message: "a new bug", cwe: 123 },
    { tool: "clang-tidy" as const, check: "clang-diagnostic-error", file: "main.cpp", line: 1, column: 1, severity: "error" as const, message: "expected ';'" },
  ];
  it("maps checks onto topics, keeps unknown cppcheck errors, drops unknown warnings", () => {
    const out = engineFindings(raw, files, ["cert"]);
    expect(out.findings.map((f) => f.topic)).toEqual(["null-deref", "null-deref", "engine:cppcheck/somethingNew"]);
    expect(out.incomplete).toBe(true);
  });
  it("merges the same hazard reported by two tools on one line", () => {
    const merged = combine(engineFindings(raw, files, ["cert"]).findings);
    const nd = merged.filter((f) => f.topic === "null-deref");
    expect(nd).toHaveLength(1);
    expect(nd[0]!.sources).toEqual(["cppcheck: nullPointer", "clang-tidy: clang-analyzer-core.NullDereference"]);
    expect(merged.map((f) => f.id)).toEqual(["f1", "f2"]);
  });
  it("prefers an engine's message to a pattern's", () => {
    const p = patternFindings({ "main.cpp": "gets(b);" }, ["cert"]);
    const e = engineFindings([{ tool: "clang-tidy", check: "clang-analyzer-security.insecureAPI.gets", file: "main.cpp", line: 1, column: 1, severity: "warning", message: "Call to gets is insecure" }], { "main.cpp": "gets(b);" }, ["cert"]).findings;
    const [f] = combine(p, e);
    expect(f!.message).toBe("Call to gets is insecure");
    expect(f!.sources).toEqual(["pattern", "clang-tidy: clang-analyzer-security.insecureAPI.gets"]);
  });
  it("leaves out topics the selection does not cover", () => {
    expect(engineFindings(raw.slice(0, 1), files, ["misra-cpp-2008"]).findings.map((f) => f.topic)).toEqual([]); // 0-3-2 is not for null deref
  });
});

describe("report", () => {
  const files = { "main.cpp": "int main(){ char b[4]; gets(b); }" };
  const findings = combine(patternFindings(files, ALL));
  const report = evidenceReport({ files, findings, standards: ALL, ran: { patterns: true, clangTidy: false, cppcheck: false }, when: "2026-01-01T00:00:00Z" });
  it("states findings, objectives and the qualification position", () => {
    expect(report).toContain("1 finding(s)");
    expect(report).toContain("gets() cannot be used safely");
    expect(report).toContain("6.3.4.d");
    expect(report).toContain("**not qualified**");
    expect(report).toContain("TQL-5");
  });
  it("never claims compliance", () => {
    const clean = evidenceReport({ files, findings: [], standards: ALL, ran: { patterns: true, clangTidy: true, cppcheck: true }, when: "x" });
    expect(clean).toContain("no findings");
    expect(clean).toContain("not evidence");
    expect(clean).not.toMatch(/\bcompliant\b(?! with)/i);
  });
  it("has a stable fingerprint that changes with the text", () => {
    expect(fingerprint({ a: "x" })).toBe(fingerprint({ a: "x" }));
    expect(fingerprint({ a: "x" })).not.toBe(fingerprint({ a: "y" }));
  });
  it("counts coverage per standard", () => {
    const c = coverage(["cert", "cwe"]);
    expect(c.find((x) => x.standard === "cert")!.exact).toBeGreaterThan(10);
    expect(c.find((x) => x.standard === "cwe")!.cwes).toBeGreaterThan(20);
  });
});
