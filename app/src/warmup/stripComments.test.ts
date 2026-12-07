import { describe, expect, it } from "vitest";
import { allLessons } from "../content/loader";
import { buildDemoCards } from "./cards";
import { stripComments } from "./stripComments";

describe("stripComments", () => {
  it("removes a trailing // comment and the space before it", () => {
    expect(stripComments('int main() {\n    std::cout << "Hello\\n";   // nothing declared std::cout yet\n}')).toBe('int main() {\n    std::cout << "Hello\\n";\n}');
  });
  it("removes lines that held only a comment, and keeps real blank lines", () => {
    expect(stripComments("// the trap\nint a;\n\n    // more\nint b; /* x */\n")).toBe("int a;\n\nint b;\n");
  });
  it("keeps // and /* inside string and character literals", () => {
    const code = 'auto url = "http://x/*y*/"; char c = \'/\'; auto s = "a\\"//b"; // gone';
    expect(stripComments(code)).toBe('auto url = "http://x/*y*/"; char c = \'/\'; auto s = "a\\"//b";');
  });
  it("keeps raw strings whole", () => {
    expect(stripComments('auto r = R"(// not a comment)"; // gone\nauto q = R"x(a)" // b)x";')).toBe('auto r = R"(// not a comment)";\nauto q = R"x(a)" // b)x";');
  });
  it("digit separators are not character literals", () => {
    expect(stripComments("int big = 1'000'000; // a million\nint h = 0xFF'FF; // gone")).toBe("int big = 1'000'000;\nint h = 0xFF'FF;");
  });
  it("an inline block comment leaves a space between tokens; a multi-line one leaves no blank lines", () => {
    expect(stripComments("int/*x*/a;")).toBe("int a;");
    expect(stripComments("int a;\n/* one\n   two */\nint b;")).toBe("int a;\nint b;");
  });
  it("code without comments is unchanged", () => {
    const code = "#include <iostream>\n\nint main() {\n    int x = 5 / 2;\n    std::cout << x << '\\n';\n}\n";
    expect(stripComments(code)).toBe(code);
  });
});

describe("warm-up cards from the real gotcha demos", () => {
  const cards = buildDemoCards(allLessons);
  it("show their programs without comments", () => {
    expect(cards.length).toBeGreaterThan(100);
    for (const c of cards) {
      const code = c.code ?? "";
      // a comment would start with // or /* outside a literal: check the lines that have no quote at all (literals are tested above)
      for (const l of code.split("\n").filter((x) => !/["']/.test(x))) expect(l, `${c.id}: ${l}`).not.toMatch(/\/\/|\/\*/);
      expect(code.trim().length, c.id).toBeGreaterThan(0);
    }
  });
  it("the hello-world card no longer gives the answer away", () => {
    const card = cards.find((c) => c.lessonId === "core.foundations.hello-world" && /std::cout << "Hello\\n";/.test(c.code ?? "") && c.prompt === "Does this program compile?");
    expect(card?.code).toBeDefined();
    expect(card!.code).not.toContain("nothing declared");
  });
  it("the explanation after the answer still shows the demo with its comments", () => {
    const card = cards.find((c) => c.demo && /\/\//.test(c.demo.bad.code));
    expect(card).toBeDefined();
    expect(card!.demo!.bad.code).toMatch(/\/\//);
  });
});
