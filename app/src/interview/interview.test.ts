import { describe, expect, it } from "vitest";
import { emptyProgress, MAX_INTERVIEW_NOTE, normalize } from "../state/model";
import { applyGradedReview } from "../state/reviews";
import { allCards, dailyCards, interviewCards, interviewDecks, isInterviewFile } from "../warmup/bank";
import type { Card } from "../warmup/cards";
import { answerGraded } from "../warmup/schedule";
import { eligible, pickSession } from "../warmup/session";
import { behaviouralPrompts, checkOpen, checkPrompt, decksOf, openQuestions, openReviewId } from "./content";
import { deckStats, MASTERED_BOX, pickInterview, practiceOrder } from "./practice";

const TODAY = "2026-12-07";

describe("interview decks", () => {
  it("come from the interview-*.yaml banks and only those", () => {
    expect(isInterviewFile("../../../content/warmups/interview-03-os.yaml")).toBe(true);
    expect(isInterviewFile("../../../content/warmups/complexity.yaml")).toBe(false);
    expect(interviewCards.length).toBeGreaterThanOrEqual(140);
    expect(interviewCards.every((c) => c.source === "cs" && c.interview === true && c.id.startsWith("q:iv-"))).toBe(true);
    expect(allCards.filter((c) => !c.interview).some((c) => c.id.startsWith("q:iv-"))).toBe(false);
  });

  it("are listed in file order", () => {
    expect(interviewDecks).toEqual(["C++ and OOP", "Algorithms compared", "Operating systems", "Computer architecture", "Networking", "Databases and SQL", "Security", "Software engineering"]);
  });

  it("every interview card shows its working", () => {
    expect(interviewCards.filter((c) => !c.worked)).toEqual([]);
  });

  it("join the daily warm-up only when the setting is on", () => {
    expect(dailyCards(true)).toBe(allCards);
    expect(dailyCards(false).some((c) => c.interview)).toBe(false);
    expect(dailyCards(false).length).toBe(allCards.length - interviewCards.length);
    // a brand-new learner (no lesson complete) gets general cards only; with the setting off none of them are interview cards
    const off = pickSession({ cards: dailyCards(false), reviews: {}, completed: new Set(), today: TODAY });
    expect(off.length).toBe(5);
    expect(off.some((c) => c.interview)).toBe(false);
    const on = eligible(dailyCards(true), new Set());
    expect(on.filter((c) => c.interview).length).toBe(interviewCards.length);
  });
});

describe("self-graded answers", () => {
  it("'partly' keeps the box and its spacing", () => {
    expect(answerGraded(undefined, "partly", TODAY)).toEqual({ box: 1, due: "2026-12-08", seen: 1, correct: 0 });
    expect(answerGraded({ box: 3, due: TODAY, seen: 4, correct: 3 }, "partly", TODAY)).toEqual({ box: 3, due: "2026-12-14", seen: 5, correct: 3 });
  });
  it("'right' and 'wrong' work like a card answer", () => {
    expect(answerGraded({ box: 3, due: TODAY, seen: 4, correct: 3 }, "right", TODAY).box).toBe(4);
    expect(answerGraded({ box: 3, due: TODAY, seen: 4, correct: 3 }, "wrong", TODAY)).toMatchObject({ box: 1, due: "2026-12-08" });
  });
  it("count towards the topic's weak spot, except 'partly'", () => {
    const now = new Date(2026, 11, 7, 12);
    const id = openReviewId("explain-raii");
    const wrong = applyGradedReview(emptyProgress(), id, "wrong", now, "topic:C++ and OOP");
    expect(wrong.reviews[id]?.box).toBe(1);
    expect(wrong.weak["topic:C++ and OOP"]).toMatchObject({ misses: 1, run: 0 });
    expect(wrong.events["interview-answered"]?.count).toBe(1);
    expect(wrong.streak.current).toBe(1);
    const partly = applyGradedReview(wrong, id, "partly", now, "topic:C++ and OOP");
    expect(partly.weak["topic:C++ and OOP"]).toEqual(wrong.weak["topic:C++ and OOP"]);
    const right = applyGradedReview(partly, id, "right", now, "topic:C++ and OOP");
    expect(right.weak["topic:C++ and OOP"]?.run).toBe(1);
  });
});

describe("practice order", () => {
  const card = (id: string, topic = "T"): Card => ({ id, source: "cs", topic, prompt: id, choices: ["a", "b"], answer: 0, explain: "", interview: true });
  const cards = ["a", "b", "c", "d", "e"].map((x) => card(x));
  const reviews = {
    a: { box: 2, due: "2026-12-01", seen: 1, correct: 1 }, // 6 days overdue
    b: { box: 2, due: "2026-12-06", seen: 1, correct: 1 }, // 1 day overdue
    c: { box: 4, due: "2027-01-01", seen: 3, correct: 3 }, // later
    d: { box: 3, due: "2026-12-20", seen: 2, correct: 2 }, // sooner than c
  };

  it("puts due items first (most overdue first), then new ones, then the rest by due date", () => {
    expect(practiceOrder(cards, (c) => c.id, reviews, TODAY).map((c) => c.id)).toEqual(["a", "b", "e", "d", "c"]);
  });
  it("is the same for the same day", () => {
    const many = Array.from({ length: 30 }, (_, i) => card(`n${i}`));
    expect(practiceOrder(many, (c) => c.id, {}, TODAY)).toEqual(practiceOrder(many, (c) => c.id, {}, TODAY));
    expect(practiceOrder(many, (c) => c.id, {}, TODAY, "1")).not.toEqual(practiceOrder(many, (c) => c.id, {}, TODAY));
  });
  it("picks only the chosen decks, up to the set size", () => {
    const mixed = [card("x1", "X"), card("x2", "X"), card("y1", "Y")];
    expect(pickInterview(mixed, new Set(["X"]), {}, TODAY).map((c) => c.topic)).toEqual(["X", "X"]);
    expect(pickInterview(interviewCards, new Set(interviewDecks), {}, TODAY)).toHaveLength(10);
  });
  it("counts seen, mastered and due per deck", () => {
    const r = { ...reviews, c: { ...reviews.c, box: MASTERED_BOX } };
    expect(deckStats(cards, ["T"], r, TODAY)).toEqual([{ deck: "T", total: 5, seen: 4, mastered: 1, due: 2 }]);
  });
  it("reads the decks from the address", () => {
    expect(decksOf("all")).toEqual(new Set(interviewDecks));
    expect(decksOf("Networking,Security,Nope")).toEqual(new Set(["Networking", "Security"]));
  });
});

describe("open questions and behavioural prompts", () => {
  it("are all loaded (none dropped as malformed), with unique ids", () => {
    expect(openQuestions.length).toBeGreaterThanOrEqual(32);
    expect(behaviouralPrompts.length).toBeGreaterThanOrEqual(12);
    expect(new Set(openQuestions.map((q) => q.id)).size).toBe(openQuestions.length);
    expect(new Set(behaviouralPrompts.map((q) => q.id)).size).toBe(behaviouralPrompts.length);
  });
  it("cover every deck", () => {
    for (const d of interviewDecks) expect(openQuestions.some((q) => q.topic === d)).toBe(true);
  });
  it("are checked", () => {
    expect(checkOpen({ id: "x", topic: "Nope", question: "short", points: [], answer: "" }, interviewDecks)).toHaveLength(4);
    expect(checkPrompt({ id: "Bad Id", prompt: "Tell me about it, please.", looking: "x", tips: "no" })).toHaveLength(3);
  });
});

describe("saved interview progress", () => {
  it("defaults and normalizes", () => {
    expect(emptyProgress().settings.interviewDaily).toBe(true);
    expect(normalize({}).interview).toEqual({ notes: {}, practised: {} });
    const p = normalize({
      settings: { interviewDaily: false },
      interview: { notes: { a: "story", b: "", c: 5, d: "x".repeat(MAX_INTERVIEW_NOTE + 10) }, practised: { a: "2026-12-01", b: "yesterday" } },
    });
    expect(p.settings.interviewDaily).toBe(false);
    expect(p.interview.notes).toEqual({ a: "story", d: "x".repeat(MAX_INTERVIEW_NOTE) });
    expect(p.interview.practised).toEqual({ a: "2026-12-01" });
    expect(normalize({ settings: { interviewDaily: "no" } }).settings.interviewDaily).toBe(true);
  });
});
