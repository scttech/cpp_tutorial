import { describe, expect, it } from "vitest";
import { lineHunks } from "./diff";

describe("lineHunks", () => {
  it("finds nothing when the text is the same (the final newline included or not)", () => {
    expect(lineHunks("a\nb\n", "a\nb\n")).toEqual([]);
    expect(lineHunks("a\r\nb\r\n", "a\nb\n")).toEqual([]);
  });
  it("reports a changed line", () => {
    expect(lineHunks("int a=1;\nint b = 2;\n", "int a = 1;\nint b = 2;\n")).toEqual([{ start: 1, end: 1, lines: ["int a = 1;"] }]);
  });
  it("reports one line written as two (a brace moved down)", () => {
    expect(lineHunks("void f() {\n  g();\n}\n", "void f()\n{\n  g();\n}\n")).toEqual([{ start: 1, end: 1, lines: ["void f()", "{"] }]);
  });
  it("reports a removed line and an inserted line", () => {
    expect(lineHunks("a\n\n\nb\n", "a\n\nb\n")).toEqual([{ start: 3, end: 3, lines: [] }]);
    expect(lineHunks("a\nb\n", "a\n\nb\n")).toEqual([{ start: 2, end: 1, lines: [""] }]);
  });
  it("keeps separate runs apart", () => {
    const h = lineHunks("a=1;\nok;\nb=2;\n", "a = 1;\nok;\nb = 2;\n");
    expect(h.map((x) => [x.start, x.end])).toEqual([
      [1, 1],
      [3, 3],
    ]);
  });
  it("applying every hunk gives the formatted text", () => {
    const before = "int main(){\nint x=1;\nif(x){\nreturn 0;}\n}\n";
    const after = "int main() {\n  int x = 1;\n  if (x) {\n    return 0;\n  }\n}\n";
    const lines = before.split("\n").slice(0, -1);
    for (const h of lineHunks(before, after).reverse()) lines.splice(h.start - 1, h.end - h.start + 1, ...h.lines);
    expect(lines.join("\n") + "\n").toBe(after);
  });
});
