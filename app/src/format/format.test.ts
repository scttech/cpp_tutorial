import { beforeAll, describe, expect, it } from "vitest";
import * as node from "@wasm-fmt/clang-format/node";
import { formatLines, formatSource, setFormatterLoader } from "./format";
import { DEFAULT_STYLE, SAMPLE, STYLES, styleOf } from "./styles";
import type { StyleId } from "./styles";

beforeAll(() => setFormatterLoader(async () => node as never));

const fmt = (style: StyleId, src = SAMPLE) => formatSource(src, "main.cpp", style);

describe("the presets", () => {
  it("default to Google and every one has a distinct id and a sensible indent", () => {
    expect(DEFAULT_STYLE).toBe("google");
    expect(new Set(STYLES.map((s) => s.id)).size).toBe(STYLES.length);
    for (const s of STYLES) expect([2, 4]).toContain(s.indent);
  });

  it.each(STYLES.map((s) => [s.id]))("%s: formats the sample, is stable when applied twice, and indents by its own width", async (id) => {
    const once = await fmt(id as StyleId);
    expect(await fmt(id as StyleId, once)).toBe(once);
    const indents = once.split("\n").map((l) => /^ */.exec(l)![0].length).filter((n) => n > 0);
    expect(Math.min(...indents) % styleOf(id as StyleId).indent).toBe(0);
    expect(once).toContain("int sum = bonus;");
  });

  it("really differ where the Settings text says they do", async () => {
    expect(await fmt("google")).toContain("int* ptr;");
    expect(await fmt("llvm")).toContain("int *ptr;");
    expect(await fmt("microsoft")).toMatch(/total\(const std::vector<int> &values, int bonus\)\n\{/); // Allman
    expect(await fmt("google")).toMatch(/int bonus\) \{\n/); // braces stay on the line
    expect(await fmt("mozilla")).toMatch(/int bonus\)\n\{/); // a function's brace moves down
    expect(await fmt("gnu")).toMatch(/total \(const/); // a space before the parenthesis
    expect(await fmt("stroustrup")).toMatch(/\}\n\s*else \{/); // else starts a new line
    expect(await fmt("google")).toMatch(/\} else \{/);
  });
});

describe("formatLines", () => {
  it("changes only the lines asked for", async () => {
    const src = "int  a=1;\nint  b=2;\nint  c=3;\n";
    expect(await formatLines(src, 2, 2, "main.cpp", "google")).toBe("int  a=1;\nint b = 2;\nint  c=3;\n");
  });
});
