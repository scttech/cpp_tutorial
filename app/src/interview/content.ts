import { parse } from "yaml";
import { interviewDecks } from "../warmup/bank";

// Interview prep content besides the multiple-choice decks (those are warm-up banks, content/warmups/interview-*.yaml):
//  - content/interview/open.yaml: "say it out loud" questions, answered in your head or aloud, then checked against a
//    model answer and self-graded;
//  - content/interview/behavioural.yaml: behavioural prompts, prepared as STAR stories (notes are saved, not graded).

export interface OpenQuestion {
  id: string;
  /** One of the interview decks: it groups the question with that deck's cards (and its weak spot). */
  topic: string;
  question: string;
  /** The key points a good answer covers. */
  points: string[];
  /** The model answer (Markdown). */
  answer: string;
  /** A lesson that teaches this. */
  lesson?: string;
}

export interface BehaviouralPrompt {
  id: string;
  prompt: string;
  /** What the interviewer is listening for. */
  looking: string;
  tips: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const strList = (v: unknown, min: number, max: number) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => typeof x === "string" && x.trim() !== "");

/** Problems with one open question (empty when fine). `decks` are the topics it may name. */
export function checkOpen(q: unknown, decks: readonly string[]): string[] {
  if (!isObj(q)) return ["not a mapping"];
  const bad: string[] = [];
  if (typeof q.id !== "string" || !KEBAB.test(q.id)) bad.push("id must be kebab-case");
  if (typeof q.topic !== "string" || !decks.includes(q.topic)) bad.push(`topic must be one of the interview decks (${decks.join(", ")})`);
  if (typeof q.question !== "string" || q.question.trim().length < 12) bad.push("question must be a string of at least 12 characters");
  if (!strList(q.points, 2, 8)) bad.push("points must be 2 to 8 non-empty strings");
  if (typeof q.answer !== "string" || q.answer.trim().length < 80) bad.push("answer must be a string of at least 80 characters");
  if (q.lesson !== undefined && (typeof q.lesson !== "string" || !/^[a-z0-9.-]+$/.test(q.lesson))) bad.push("lesson must be a lesson id");
  return bad;
}

/** Problems with one behavioural prompt (empty when fine). */
export function checkPrompt(q: unknown): string[] {
  if (!isObj(q)) return ["not a mapping"];
  const bad: string[] = [];
  if (typeof q.id !== "string" || !KEBAB.test(q.id)) bad.push("id must be kebab-case");
  if (typeof q.prompt !== "string" || q.prompt.trim().length < 12) bad.push("prompt must be a string of at least 12 characters");
  if (typeof q.looking !== "string" || q.looking.trim().length < 20) bad.push("looking must be a string of at least 20 characters");
  if (!strList(q.tips, 1, 6)) bad.push("tips must be 1 to 6 non-empty strings");
  return bad;
}

/** The entries of a YAML list that pass `check` (the validator reports the others). */
export function parseList<T>(text: string, check: (q: unknown) => string[]): T[] {
  let doc: unknown;
  try {
    doc = parse(text);
  } catch {
    return [];
  }
  return Array.isArray(doc) ? (doc.filter((q) => check(q).length === 0) as T[]) : [];
}

const files = import.meta.glob("../../../content/interview/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const fileText = (name: string) => Object.entries(files).find(([p]) => p.endsWith(`/${name}`))?.[1] ?? "";

export const openQuestions: OpenQuestion[] = parseList<OpenQuestion>(fileText("open.yaml"), (q) => checkOpen(q, interviewDecks));
export const behaviouralPrompts: BehaviouralPrompt[] = parseList<BehaviouralPrompt>(fileText("behavioural.yaml"), checkPrompt);

/** The review id of an open question (kept apart from the card ids in progress.reviews). */
export const openReviewId = (id: string) => `o:${id}`;

/** The interview decks named in `?interview=` (comma-separated, or "all"); unknown names are dropped. */
export const decksOf = (param: string): Set<string> =>
  new Set(param === "all" ? interviewDecks : param.split(",").map((d) => d.trim()).filter((d) => interviewDecks.includes(d)));
