import { describe, expect, it } from "vitest";
import { getLesson } from "../content/loader";
import { allCards } from "./bank";
import { buildBankCards, checkQuestion, parseBank } from "./cards";

const base = { id: "q-one", topic: "Complexity", question: "What is the cost?", choices: ["O(1)", "O(n)"], answer: 1, explain: "Because every element is touched once." };

describe("worked solutions and lesson links on bank questions", () => {
  it("are optional, but checked when present", () => {
    expect(checkQuestion(base)).toEqual([]);
    expect(checkQuestion({ ...base, worked: "1. step one\n2. step two, long enough" })).toEqual([]);
    expect(checkQuestion({ ...base, worked: "short" })).toContain("worked must be a string of at least 20 characters");
    expect(checkQuestion({ ...base, lesson: "Not An Id!" })).toContain("lesson must be a lesson id");
  });
  it("reach the card as `worked` and `learnMore`", () => {
    const yaml = `- id: q-one\n  topic: Complexity\n  question: "What is the cost?"\n  choices: ["O(1)", "O(n)"]\n  answer: 1\n  explain: "Because every element is touched once."\n  worked: |\n    1. Count.\n    2. Keep the biggest term.\n  lesson: core.data-and-memory.big-o\n`;
    const [card] = buildBankCards(parseBank(yaml));
    expect(card).toMatchObject({ worked: "1. Count.\n2. Keep the biggest term.\n", learnMore: "core.data-and-memory.big-o" });
    expect(card!.lessonId).toBeUndefined(); // a link, not a gate: the card is still asked before the lesson is done
  });
});

describe("the real bank", () => {
  const cs = allCards.filter((c) => c.source === "cs");
  it("every card of the worked topics shows its working", () => {
    for (const topic of ["Complexity", "Bits and numbers", "Bit twiddling", "Boolean logic", "Data structures", "Systems basics"]) {
      const cards = cs.filter((c) => c.topic === topic);
      expect(cards.length, topic).toBeGreaterThan(10);
      for (const c of cards) expect(c.worked?.length ?? 0, c.id).toBeGreaterThan(40);
    }
  });
  it("every lesson link points to a real lesson", () => {
    const linked = cs.filter((c) => c.learnMore);
    expect(linked.length).toBeGreaterThan(20);
    for (const c of linked) expect(getLesson(c.learnMore!), `${c.id} -> ${c.learnMore}`).toBeDefined();
  });
  it("the binary search card works it out and links to the Big O lesson", () => {
    const c = cs.find((x) => x.id === "q:big-o-binary-search")!;
    expect(c.worked).toMatch(/n \/ 2ᵏ/);
    expect(c.worked).toMatch(/log₂\(n\)/);
    expect(c.learnMore).toBe("core.data-and-memory.big-o");
    expect(c.explain).not.toMatch(/log2\(/);
  });
});
