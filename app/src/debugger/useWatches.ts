import { useState } from "react";
import { MAX_WATCHES, watchProblem } from "./watch";

// The expressions the learner watches while debugging: kept between visits (and shared by the Playground and the lessons,
// since a loop counter is `i` everywhere).

const KEY = "zth.debugger.watches";

function load(): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((w): w is string => typeof w === "string" && watchProblem(w) === undefined).slice(0, MAX_WATCHES) : [];
  } catch {
    return [];
  }
}

export interface Watches {
  list: string[];
  /** The list with this expression added, or why it cannot be (a message). The caller applies it with set(). */
  with(expr: string): { list: string[] } | { problem: string };
  set(list: string[]): void;
}

export function useWatches(): Watches {
  const [list, setList] = useState<string[]>(load);
  const set = (next: string[]) => {
    setList(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: the watches last until the page is closed */
    }
  };
  const withExpr = (expr: string) => {
    const e = expr.trim();
    const problem = watchProblem(e);
    if (problem) return { problem };
    if (list.includes(e)) return { problem: "You are already watching that." };
    if (list.length >= MAX_WATCHES) return { problem: `You can watch up to ${MAX_WATCHES} expressions. Remove one first.` };
    return { list: [...list, e] };
  };
  return { list, with: withExpr, set };
}
