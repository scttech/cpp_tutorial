import { allLessons } from "../content/loader";
import { buildBankCards, buildDemoCards, parseBank } from "./cards";
import type { Card } from "./cards";

// The warm-up deck: general CS questions from content/warmups/*.yaml, plus one set of cards for every gotcha demo.
// Files named interview-*.yaml are the interview prep decks: they are practised on the Interview page, and join the daily
// warm-up unless the learner turns that off in Settings.
const files = import.meta.glob("../../../content/warmups/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export const isInterviewFile = (path: string) => /(^|\/)interview-[^/]*\.yaml$/.test(path);

const bankCards = Object.keys(files)
  .sort()
  .flatMap((p) => buildBankCards(parseBank(files[p] as string), isInterviewFile(p)));

export const allCards: Card[] = [...buildDemoCards(allLessons), ...bankCards];
export const cardById = new Map(allCards.map((c) => [c.id, c]));

/** The interview cards, and their decks (topics) in the order the files are sorted. */
export const interviewCards: Card[] = allCards.filter((c) => c.interview);
export const interviewDecks: string[] = [...new Set(interviewCards.map((c) => c.topic))];

const withoutInterview = allCards.filter((c) => !c.interview);
/** The cards the daily warm-up draws from. */
export const dailyCards = (includeInterview: boolean): Card[] => (includeInterview ? allCards : withoutInterview);
