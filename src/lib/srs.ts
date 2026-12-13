// Leitner boxes for the neck map. Pure: today is always passed in as
// "YYYY-MM-DD" (the page uses the device's local date).
import { type Pos, posKey } from "./theory";

export type Card = { box: number; due: string };
export type Cards = Record<string, Card>;
export type Status = "new" | "learning" | "known";

// days until next review after landing in box 1..5
export const BOX_DAYS = [0, 1, 2, 4, 8, 16];

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function grade(card: Card | undefined, correct: boolean, today: string): Card {
  const box = correct ? Math.min(5, (card?.box ?? 0) + 1) : 1;
  return { box, due: addDays(today, correct ? BOX_DAYS[box] : 0) };
}

export const status = (card?: Card): Status => (!card ? "new" : card.box >= 3 ? "known" : "learning");
export const isDue = (card: Card | undefined, today: string) => !!card && card.due <= today;
export const dueCount = (cards: Cards, today: string) => Object.values(cards).filter((c) => isDue(c, today)).length;

export function summary(cards: Cards, total: number) {
  let known = 0, learning = 0;
  for (const c of Object.values(cards)) status(c) === "known" ? known++ : learning++;
  return { known, learning, new: total - known - learning };
}

// Next position to ask. Due cards first, then unseen ones, then whatever is
// weakest (lowest box). Never the position just asked unless it is the only one.
export function pickNext(pool: Pos[], cards: Cards, today: string, rng: () => number = Math.random, last?: Pos): Pos | null {
  const candidates = pool.length > 1 && last ? pool.filter((p) => posKey(p) !== posKey(last)) : pool;
  if (!candidates.length) return null;
  const choose = (xs: Pos[]) => xs[Math.floor(rng() * xs.length)];
  const due = candidates.filter((p) => isDue(cards[posKey(p)], today));
  if (due.length) return choose(due);
  const fresh = candidates.filter((p) => !cards[posKey(p)]);
  if (fresh.length) return choose(fresh);
  const lowest = Math.min(...candidates.map((p) => cards[posKey(p)].box));
  return choose(candidates.filter((p) => cards[posKey(p)].box === lowest));
}

export type Streak = { count: number; last: string | null };
export function bumpStreak(s: Streak, today: string): Streak {
  if (s.last === today) return s;
  return { count: s.last === addDays(today, -1) ? s.count + 1 : 1, last: today };
}
// A streak shown on a later day without practice yet is broken only once a
// full day has been missed.
export const liveStreak = (s: Streak, today: string) =>
  s.last === today || s.last === addDays(today, -1) ? s.count : 0;
