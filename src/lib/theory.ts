// Fretboard music logic. Pure: no DOM, no storage, no clock. Standard tuning,
// strings indexed 0 = low E ... 5 = high e (the order fretboard.js uses).
// A pitch class (pc) is 0-11 with C = 0.

export const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLATS: Record<number, string> = { 1: "Db", 3: "Eb", 6: "Gb", 8: "Ab", 10: "Bb" };

export const OPEN_PCS = [4, 9, 2, 7, 11, 4]; // E A D G B E
export const STRING_NAMES = ["E", "A", "D", "G", "B", "e"];
export const STRING_WORDS = ["low E", "A", "D", "G", "B", "high e"];
export const MAX_FRET = 12;

export type Pos = { string: number; fret: number };

export const mod12 = (n: number) => ((n % 12) + 12) % 12;
export const noteName = (pc: number) => SHARPS[mod12(pc)];
export const flatAlias = (pc: number): string | null => FLATS[mod12(pc)] ?? null;
// "A#" or "A# (Bb)" for prose
export const noteLabel = (pc: number) => (flatAlias(pc) ? `${noteName(pc)} (${flatAlias(pc)})` : noteName(pc));

export const noteAt = (string: number, fret: number) => mod12(OPEN_PCS[string] + fret);
export const posKey = (p: Pos) => `${p.string}:${p.fret}`;
export const keyPos = (k: string): Pos => {
  const [string, fret] = k.split(":").map(Number);
  return { string, fret };
};

export function allPositions(strings = [0, 1, 2, 3, 4, 5], fretMin = 0, fretMax = MAX_FRET): Pos[] {
  const out: Pos[] = [];
  for (const string of strings) for (let fret = fretMin; fret <= fretMax; fret++) out.push({ string, fret });
  return out;
}

export function positionsOf(pc: number, fretMin = 0, fretMax = MAX_FRET, strings = [0, 1, 2, 3, 4, 5]): Pos[] {
  return allPositions(strings, fretMin, fretMax).filter((p) => noteAt(p.string, p.fret) === mod12(pc));
}

const stringPhrase = (s: number) => (s === 0 ? "low E string" : s === 5 ? "high e string" : `${STRING_NAMES[s]} string`);

// "G string, fret 4 = G + 4 half steps = B"
export function explain(p: Pos): string {
  const note = noteLabel(noteAt(p.string, p.fret));
  const open = noteName(OPEN_PCS[p.string]);
  if (p.fret === 0) return `Open ${stringPhrase(p.string)} = ${note}.`;
  const cap = stringPhrase(p.string).replace(/^./, (c) => c.toUpperCase());
  return `${cap}, fret ${p.fret} = ${open} + ${p.fret} half step${p.fret === 1 ? "" : "s"} = ${note}.`;
}

// The same note one octave up: two strings higher, two frets higher, except
// that crossing from the G string to B (D->B, G->e) costs three.
export function octaveUp(p: Pos): Pos | null {
  const string = p.string + 2;
  if (string > 5) return null;
  const fret = p.fret + (string >= 4 ? 3 : 2);
  return { string, fret };
}

// Quiz distractors: the right note plus n-1 others, in chromatic order from C.
export function makeChoices(correct: number, n = 6, rng: () => number = Math.random): number[] {
  const set = new Set<number>([mod12(correct)]);
  while (set.size < n) set.add(Math.floor(rng() * 12));
  return [...set].sort((a, b) => a - b);
}

// The twelve keys, the author's home keys (G E C F) first.
export const KEYS_FIRST = [7, 4, 0, 5]; // G E C F: the author's home keys
export const KEYS_ALL = [...KEYS_FIRST, 2, 9, 11, 1, 3, 6, 8, 10];

// Button label: sharp name with its flat alias where guitarists use one, "A#/Bb".
export const shortLabel = (pc: number) => (flatAlias(pc) ? `${noteName(pc)}/${flatAlias(pc)}` : noteName(pc));
