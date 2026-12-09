import { describe, expect, it } from "vitest";
import { filesInTreeOrder, searchFiles } from "./searchFiles";

const files = {
  "main.cpp": "int main() {\n  return run();\n}\n",
  "tally/budget.cpp": "Budget::check(a)\n  check(b); // Check\r\nrecheck(c)\n",
  "tally/ledger.cpp": "nothing here\n",
  "README.md": "Run the CHECK command.\n",
};
const plain = { matchCase: false, wholeWord: false };

describe("filesInTreeOrder", () => {
  it("lists folders before the files at the top level, like the tree", () => {
    expect(filesInTreeOrder(Object.keys(files))).toEqual(["tally/budget.cpp", "tally/ledger.cpp", "main.cpp", "README.md"]);
  });
});

describe("searchFiles", () => {
  it("finds every match with its line and column, in tree order", () => {
    const r = searchFiles(files, "check", plain);
    expect(r.files.map((f) => f.file)).toEqual(["tally/budget.cpp", "README.md"]);
    expect(r.files[0]!.matches.map((m) => [m.line, m.column])).toEqual([
      [1, 9],
      [2, 3],
      [2, 16],
      [3, 3],
    ]);
    expect(r.total).toBe(5);
    expect(r.truncated).toBe(false);
  });

  it("strips the carriage return from a line's text", () => {
    const m = searchFiles(files, "Check", { matchCase: true, wholeWord: false }).files[0]!.matches;
    expect(m).toHaveLength(1);
    expect(m[0]!.text).toBe("  check(b); // Check");
  });

  it("can match case", () => {
    const r = searchFiles(files, "CHECK", { matchCase: true, wholeWord: false });
    expect(r.files.map((f) => f.file)).toEqual(["README.md"]);
  });

  it("can match whole words only (not recheck)", () => {
    const r = searchFiles(files, "check", { matchCase: false, wholeWord: true });
    expect(r.files[0]!.matches.map((m) => [m.line, m.column])).toEqual([
      [1, 9],
      [2, 3],
      [2, 16],
    ]);
  });

  it("finds several matches on one line without overlapping", () => {
    expect(searchFiles({ "a.cpp": "aaaa" }, "aa", plain).total).toBe(2);
  });

  it("finds nothing for an empty query or no match", () => {
    expect(searchFiles(files, "", plain)).toEqual({ files: [], total: 0, truncated: false });
    expect(searchFiles(files, "zzz", plain).files).toEqual([]);
  });

  it("treats the query as plain text, not a pattern", () => {
    expect(searchFiles({ "a.cpp": "f(x) a.b" }, "(x)", plain).total).toBe(1);
    expect(searchFiles({ "a.cpp": "a.b axb" }, "a.b", plain).total).toBe(1);
  });

  it("stops at the limit and says so", () => {
    const r = searchFiles({ "a.cpp": "x\n".repeat(10) }, "x", plain, 4);
    expect(r.total).toBe(4);
    expect(r.truncated).toBe(true);
    expect(r.files[0]!.matches).toHaveLength(4);
  });
});
