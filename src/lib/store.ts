// What the trainer keeps in localStorage, and the check that decides whether
// stored data can be trusted. Anything that is not exactly the expected shape
// is thrown away whole: a hand-edited or corrupt value must never reach the page.
import type { Cards, Streak } from "./srs";

export type Settings = { strings: number[]; fretMin: number; fretMax: number; keysFirstOnly: boolean };
export type Saved = { cards: Cards; streak: Streak; settings: Settings };

export const fresh = (): Saved => ({
  cards: {},
  streak: { count: 0, last: null },
  settings: { strings: [0, 1], fretMin: 0, fretMax: 12, keysFirstOnly: true },
});

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// Returns clean data, or fresh() when anything is off.
export function parseSaved(raw: string | null): Saved {
  if (!raw) return fresh();
  try {
    const p: unknown = JSON.parse(raw);
    if (!isObj(p) || !isObj(p.cards) || !isObj(p.streak) || !isObj(p.settings)) return fresh();
    const cards: Cards = {};
    for (const [k, c] of Object.entries(p.cards)) {
      if (!/^[0-5]:(\d|1[0-2])$/.test(k) || !isObj(c) || !isInt(c.box, 1, 5) || !isDate(c.due)) return fresh();
      cards[k] = { box: c.box, due: c.due };
    }
    const { count, last } = p.streak;
    if (!isInt(count, 0, 100000) || !(last === null || isDate(last))) return fresh();
    const { strings, fretMin, fretMax, keysFirstOnly } = p.settings;
    if (!Array.isArray(strings) || !strings.length || strings.length > 6 || !strings.every((s) => isInt(s, 0, 5))) return fresh();
    if (!isInt(fretMin, 0, 12) || !isInt(fretMax, 0, 12) || fretMin > fretMax || typeof keysFirstOnly !== "boolean") return fresh();
    return { cards, streak: { count, last }, settings: { strings: [...new Set(strings as number[])], fretMin, fretMax, keysFirstOnly } };
  } catch {
    return fresh();
  }
}
