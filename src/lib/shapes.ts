// Movable shapes, built from theory so every dot is a computed note, not a
// typed one. Strings: 0 = low E ... 5 = high e. finger 0 = open string.
import { MAX_FRET, mod12, noteAt } from "./theory";

export type ShapeDot = { string: number; fret: number; finger: number; root: boolean; shift?: boolean };
export type Shape = {
  id: string;
  title: string;
  keyPc: number;
  dots: ShapeDot[];
  muted: number[]; // strings not played
  rootString: number; // string the shape is named for (lowest root)
  rootFret: number; // fret of the root on that string
  position: number; // where the hand sits (barre fret / lowest fret)
};

export const minFret = (s: Shape) => Math.min(...s.dots.map((d) => d.fret));
export const maxFret = (s: Shape) => Math.max(...s.dots.map((d) => d.fret));
export const fitsNeck = (s: Shape) => maxFret(s) <= MAX_FRET;

const isRoot = (string: number, fret: number, key: number) => noteAt(string, fret) === key;

// ---------- CAGED major chord forms ----------
// off = fret in the open chord, -1 = muted. fingers = movable (barred) fingering;
// open = fingering of the open chord. Moving a form up by s frets turns each
// open string into a fretted note at fret s, held by the index finger (barre).
export const CAGED_FORMS = ["C", "A", "G", "E", "D"] as const;
export type Form = (typeof CAGED_FORMS)[number];

const FORMS: Record<Form, { rootPc: number; rootString: number; off: number[]; fingers: number[]; open: number[] }> = {
  C: { rootPc: 0, rootString: 1, off: [-1, 3, 2, 0, 1, 0], fingers: [0, 4, 3, 1, 2, 1], open: [0, 3, 2, 0, 1, 0] },
  A: { rootPc: 9, rootString: 1, off: [-1, 0, 2, 2, 2, 0], fingers: [0, 1, 3, 3, 3, 1], open: [0, 0, 1, 2, 3, 0] },
  G: { rootPc: 7, rootString: 0, off: [3, 2, 0, 0, 0, 3], fingers: [3, 2, 1, 1, 1, 4], open: [3, 2, 0, 0, 0, 4] },
  E: { rootPc: 4, rootString: 0, off: [0, 2, 2, 1, 0, 0], fingers: [1, 3, 4, 2, 1, 1], open: [0, 2, 3, 1, 0, 0] },
  D: { rootPc: 2, rootString: 2, off: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 1, 2, 4, 3], open: [0, 0, 0, 1, 3, 2] },
};

export const formRootString = (f: Form) => FORMS[f].rootString;
// where the form sits for a key: 0 = open position, else the barre fret
export const cagedPosition = (form: Form, key: number) => mod12(key - FORMS[form].rootPc);

export function cagedShape(form: Form, key: number): Shape {
  const F = FORMS[form];
  const s = cagedPosition(form, key);
  const dots: ShapeDot[] = [];
  const muted: number[] = [];
  F.off.forEach((o, string) => {
    if (o < 0) return muted.push(string);
    const fret = o + s;
    dots.push({ string, fret, finger: s === 0 ? F.open[string] : F.fingers[string], root: isRoot(string, fret, key) });
  });
  return {
    id: `caged-${form}-${key}`,
    title: `${form} form`,
    keyPc: mod12(key),
    dots,
    muted,
    rootString: F.rootString,
    rootFret: F.off[F.rootString] + s,
    position: s,
  };
}

// All five forms for a key, ordered up the neck from the nut.
export function cagedLadder(key: number): Shape[] {
  return CAGED_FORMS.map((f) => cagedShape(f, key)).sort((a, b) => a.position - b.position);
}

// Detect the key from where a form sits: the root string's fret names it.
export const keyFromCaged = (form: Form, rootFret: number) => noteAt(FORMS[form].rootString, rootFret);

// ---------- major triads on string sets ----------
export const TRIAD_SETS = [
  { id: "G-B-e", strings: [3, 4, 5] },
  { id: "D-G-B", strings: [2, 3, 4] },
  { id: "A-D-G", strings: [1, 2, 3] },
] as const;
export const INVERSIONS = ["Root position", "1st inversion", "2nd inversion"] as const;
// chord tone (0 root, 4 third, 7 fifth) on the low, middle, high string of the set
const INVERSION_TONES = [
  [0, 4, 7],
  [4, 7, 0],
  [7, 0, 4],
];

export function triadShape(key: number, set: number, inversion: number): Shape {
  const strings = [...TRIAD_SETS[set].strings];
  const wanted = INVERSION_TONES[inversion].map((iv) => mod12(key + iv));
  const options = strings.map((st, i) => {
    const frets: number[] = [];
    for (let f = 0; f <= MAX_FRET + 3; f++) if (noteAt(st, f) === wanted[i]) frets.push(f);
    return frets;
  });
  // the tightest grip, then the lowest on the neck
  let best: number[] | null = null;
  let bestScore = Infinity;
  for (const a of options[0]) for (const b of options[1]) for (const c of options[2]) {
    const score = (Math.max(a, b, c) - Math.min(a, b, c)) * 100 + Math.max(a, b, c);
    if (score < bestScore) { bestScore = score; best = [a, b, c]; }
  }
  const frets = best!;
  const distinct = [...new Set(frets)].sort((x, y) => x - y);
  const dots: ShapeDot[] = strings.map((string, i) => ({
    string,
    fret: frets[i],
    finger: frets[i] === 0 ? 0 : distinct.filter((f) => f > 0).indexOf(frets[i]) + 1,
    root: isRoot(string, frets[i], key),
  }));
  const rootDot = dots.find((d) => d.root)!;
  return {
    id: `triad-${TRIAD_SETS[set].id}-${inversion}-${key}`,
    title: `${TRIAD_SETS[set].id} · ${INVERSIONS[inversion]}`,
    keyPc: mod12(key),
    dots,
    muted: [0, 1, 2, 3, 4, 5].filter((s) => !strings.includes(s)),
    rootString: rootDot.string,
    rootFret: rootDot.fret,
    position: Math.min(...frets),
  };
}

// ---------- pentatonic boxes ----------
// Five boxes of the minor pentatonic, as fret offsets from the root on the low E
// string, two notes per string. `fingers` maps an offset to the finger that plays
// it: one finger per fret. Box 3 is the exception: on the G string (a declared
// `shift` string) the index takes the lower note and the little finger the upper
// one, a three-fret stretch, while every other string is held at the box's 5th offset.
const BOXES: { off: [number, number][]; fingers: Record<number, number>; shift?: { string: number; fingers: Record<number, number> } }[] = [
  { off: [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]], fingers: { 0: 1, 2: 3, 3: 4 } },
  { off: [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]], fingers: { 2: 1, 3: 2, 4: 3, 5: 4 } },
  { off: [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]], fingers: { 5: 1, 7: 3, 8: 4 }, shift: { string: 3, fingers: { 4: 1, 7: 4 } } },
  { off: [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]], fingers: { 7: 1, 8: 2, 9: 3, 10: 4 } },
  { off: [[10, 12], [10, 12], [9, 12], [9, 12], [10, 12], [10, 12]], fingers: { 9: 1, 10: 2, 11: 3, 12: 4 } },
];
// A major pentatonic is the minor pentatonic of its relative minor (3 semitones
// down). Numbered from the box that holds the root on the low E string.
const MAJOR_BOX_TO_MINOR = [2, 3, 4, 5, 1];

export function pentatonicBox(kind: "minor" | "major", key: number, box: number): Shape {
  const minorKey = kind === "minor" ? mod12(key) : mod12(key + 9);
  const minorBox = kind === "minor" ? box : MAJOR_BOX_TO_MINOR[box - 1];
  const B = BOXES[minorBox - 1];
  let base = mod12(minorKey - 4); // fret of the minor root on the low E string
  let lowest = base + Math.min(...B.off.map((o) => o[0]));
  while (lowest >= 12) { base -= 12; lowest -= 12; }
  const dots: ShapeDot[] = [];
  B.off.forEach((pair, string) => {
    for (const o of pair) {
      const fret = base + o;
      const sh = B.shift?.string === string;
      dots.push({ string, fret, finger: fret === 0 ? 0 : (sh ? B.shift!.fingers : B.fingers)[o], root: isRoot(string, fret, key), ...(sh && fret > 0 ? { shift: true } : {}) });
    }
  });
  const rootOnLowE = dots.find((d) => d.string === 0 && d.root);
  const rootDot = rootOnLowE ?? dots.find((d) => d.root)!;
  return {
    id: `pent-${kind}-${box}-${key}`,
    title: `${kind === "minor" ? "Minor" : "Major"} pentatonic · box ${box}`,
    keyPc: mod12(key),
    dots,
    muted: [],
    rootString: rootDot.string,
    rootFret: rootDot.fret,
    position: base + Math.min(...B.off.map((x) => x[0])),
  };
}

// ---------- Lesson 3: the G hexatonic shape, frets 2-5 (BRIEF.md table, in play order) ----------
export const LESSON3_ORDER: Pos3[] = [
  [0, 3], [0, 5], [1, 2], [1, 3], [1, 5], [2, 2], [2, 5], [3, 2], [3, 4], [3, 5], [4, 3], [4, 5], [5, 3],
];
type Pos3 = [number, number];

export function lesson3Shape(): Shape {
  const dots: ShapeDot[] = LESSON3_ORDER.map(([string, fret], i) => ({ string, fret, finger: i + 1, root: isRoot(string, fret, 7) }));
  return { id: "lesson-3", title: "Lesson 3 · G hexatonic, frets 2–5", keyPc: 7, dots, muted: [], rootString: 0, rootFret: 3, position: 2 };
}

// The name of the root as a question answer: which fret, on which string.
export const rootDot = (s: Shape) => s.dots.find((d) => d.string === s.rootString && d.fret === s.rootFret)!;
