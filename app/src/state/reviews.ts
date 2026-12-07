import { answer, answerGraded } from "../warmup/schedule";
import type { Grade } from "../warmup/schedule";
import { recordAnswer } from "../warmup/weak";
import type { Progress } from "./model";
import { bumpActivity } from "./activity";
import { bumpEvent } from "./recorder";
import { localDate, touchStreak } from "./streak";

/**
 * Fold one answered warm-up card into the progress: the card's review box and due date, the "warmup-answered" and
 * "warmup-correct" counters (the Warm-Up badges read the second), and the streak (a warm-up counts as a day of practice).
 * Pure and deterministic given `now`.
 */
export function applyReview(state: Progress, cardId: string, correct: boolean, now: Date, unit?: string): Progress {
  const today = localDate(now);
  const iso = now.toISOString();
  let next: Progress = { ...state, reviews: { ...state.reviews, [cardId]: answer(state.reviews[cardId], correct, today) } };
  if (unit) next = { ...next, weak: recordAnswer(state.weak, unit, correct, today) };
  next = bumpActivity(next, today, "warmups");
  next = bumpEvent(next, "warmup-answered", iso);
  if (correct) next = bumpEvent(next, "warmup-correct", iso);
  return { ...next, streak: touchStreak(next.streak, today) };
}

/**
 * A self-graded answer to an open interview question. "right" and "wrong" count like a warm-up card (and towards the topic's
 * weak spot); "partly" keeps the question where it is and leaves the weak-spot tally alone.
 */
export function applyGradedReview(state: Progress, id: string, grade: Grade, now: Date, unit?: string): Progress {
  const today = localDate(now);
  const iso = now.toISOString();
  let next: Progress = { ...state, reviews: { ...state.reviews, [id]: answerGraded(state.reviews[id], grade, today) } };
  if (unit && grade !== "partly") next = { ...next, weak: recordAnswer(state.weak, unit, grade === "right", today) };
  next = bumpActivity(next, today, "warmups");
  next = bumpEvent(next, "interview-answered", iso);
  return { ...next, streak: touchStreak(next.streak, today) };
}
