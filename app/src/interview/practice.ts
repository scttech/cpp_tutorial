import type { Card } from "../warmup/cards";
import { hashString, shuffled } from "../warmup/rand";
import { isDue, overdueDays } from "../warmup/schedule";
import type { Review } from "../warmup/schedule";

/** How many cards one interview practice set asks. */
export const INTERVIEW_SET_SIZE = 10;

/** A box at or above this means the card is mastered (it is asked two weeks or more apart). */
export const MASTERED_BOX = 4;

export interface DeckStats {
  deck: string;
  total: number;
  seen: number;
  mastered: number;
  due: number;
}

/** Per deck: how many cards it has, how many were asked, mastered, and due today. */
export function deckStats(cards: Card[], decks: string[], reviews: Record<string, Review>, today: string): DeckStats[] {
  return decks.map((deck) => {
    const own = cards.filter((c) => c.topic === deck);
    const rs = own.map((c) => reviews[c.id]).filter((r): r is Review => r !== undefined);
    return { deck, total: own.length, seen: rs.length, mastered: rs.filter((r) => r.box >= MASTERED_BOX).length, due: rs.filter((r) => isDue(r, today)).length };
  });
}

/**
 * Practice order: items due for review first (most overdue first), then items never asked (shuffled), then the rest, those
 * due soonest first, so practising ahead of schedule still works once everything was seen. The same inputs on the same day
 * give the same order; `salt` gives a different mix.
 */
export function practiceOrder<T>(items: T[], idOf: (t: T) => string, reviews: Record<string, Review>, today: string, salt = ""): T[] {
  const rev = (t: T) => reviews[idOf(t)];
  const tie = (a: T, b: T) => hashString(idOf(a) + salt) - hashString(idOf(b) + salt);
  const due = items.filter((t) => rev(t) && isDue(rev(t) as Review, today)).sort((a, b) => overdueDays(rev(b) as Review, today) - overdueDays(rev(a) as Review, today) || tie(a, b));
  const fresh = shuffled(items.filter((t) => !rev(t)), hashString(today + salt + "iv"));
  const ahead = items
    .filter((t) => rev(t) && !isDue(rev(t) as Review, today))
    .sort((a, b) => (rev(a) as Review).due.localeCompare((rev(b) as Review).due) || tie(a, b));
  return [...due, ...fresh, ...ahead];
}

/** A practice set of `size` cards from the chosen decks, in practiceOrder. */
export function pickInterview(cards: Card[], decks: ReadonlySet<string>, reviews: Record<string, Review>, today: string, size = INTERVIEW_SET_SIZE, salt = ""): Card[] {
  return practiceOrder(cards.filter((c) => decks.has(c.topic)), (c) => c.id, reviews, today, salt).slice(0, size);
}
