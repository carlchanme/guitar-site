import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  OPEN_PCS, allPositions, explain, flatAlias, makeChoices, noteAt, noteName, octaveUp, positionsOf, mod12,
} from "../../src/lib/theory";
import { fresh, parseSaved } from "../../src/lib/store";
import { addDays, bumpStreak, dueCount, grade, liveStreak, pickNext, status, summary } from "../../src/lib/srs";
import {
  CAGED_FORMS, INVERSIONS, LESSON3_ORDER, TRIAD_SETS, cagedLadder, cagedPosition, cagedShape, fitsNeck, keyFromCaged,
  lesson3Shape, maxFret, minFret, pentatonicBox, triadShape,
} from "../../src/lib/shapes";

const pcs = (dots: { string: number; fret: number }[]) => dots.map((d) => noteAt(d.string, d.fret));
const KEYS = [...Array(12).keys()];
const triad = (k: number) => new Set([0, 4, 7].map((i) => mod12(k + i)));
const frets = (form: any, key: number) =>
  [0, 1, 2, 3, 4, 5].map((st) => cagedShape(form, key).dots.find((d) => d.string === st)?.fret ?? "x").join(" ");

describe("notes on the neck", () => {
  it("open strings are E A D G B E", () => {
    expect(OPEN_PCS.map(noteName)).toEqual(["E", "A", "D", "G", "B", "E"]);
  });
  it("known landmarks", () => {
    expect(noteName(noteAt(3, 4))).toBe("B"); // G string, fret 4
    expect(noteName(noteAt(0, 3))).toBe("G");
    expect(noteName(noteAt(1, 5))).toBe("D");
    expect(noteName(noteAt(5, 1))).toBe("F");
    expect(noteName(noteAt(4, 1))).toBe("C");
  });
  it("low E string spells the chromatic scale from E", () => {
    expect([...Array(13).keys()].map((f) => noteName(noteAt(0, f))).join(" ")).toBe("E F F# G G# A A# B C C# D D# E");
  });
  it("no sharp between B-C or E-F", () => {
    expect(noteName(noteAt(0, 1))).toBe("F");
    expect(noteName(noteAt(1, 1))).toBe("A#");
    expect(noteName(noteAt(1, 2))).toBe("B");
    expect(noteName(noteAt(1, 3))).toBe("C");
  });
  it("flat aliases", () => {
    expect(flatAlias(10)).toBe("Bb");
    expect(flatAlias(0)).toBeNull();
    expect(flatAlias(6)).toBe("Gb");
  });
  it("78 positions across frets 0-12", () => expect(allPositions().length).toBe(78));
  it("positionsOf finds every spot, on every string", () => {
    for (const pc of KEYS) {
      const ps = positionsOf(pc);
      for (const p of ps) expect(noteAt(p.string, p.fret)).toBe(pc);
      expect(new Set(ps.map((p) => p.string)).size).toBe(6);
    }
    expect(positionsOf(7).length).toBe(7); // G: E3 A10 D5 G0 G12 B8 e3
    expect(positionsOf(4).length).toBe(8); // E: E0 E12 A7 D2 G9 B5 e0 e12
  });
  it("5th-fret rule, with the G to B exception at fret 4", () => {
    expect(noteAt(0, 5)).toBe(OPEN_PCS[1]);
    expect(noteAt(1, 5)).toBe(OPEN_PCS[2]);
    expect(noteAt(2, 5)).toBe(OPEN_PCS[3]);
    expect(noteAt(3, 4)).toBe(OPEN_PCS[4]);
    expect(noteAt(4, 5)).toBe(OPEN_PCS[5]);
    expect(noteAt(3, 5)).not.toBe(OPEN_PCS[4]);
  });
  it("octave shapes: +2 strings, +2 frets, +3 across G to B", () => {
    for (const p of allPositions()) {
      const up = octaveUp(p);
      if (!up) { expect(p.string).toBeGreaterThanOrEqual(4); continue; }
      expect(noteAt(up.string, up.fret)).toBe(noteAt(p.string, p.fret));
    }
    expect(octaveUp({ string: 0, fret: 3 })).toEqual({ string: 2, fret: 5 });
    expect(octaveUp({ string: 2, fret: 2 })).toEqual({ string: 4, fret: 5 });
  });
  it("explain matches the brief's example", () => {
    expect(explain({ string: 3, fret: 4 })).toBe("G string, fret 4 = G + 4 half steps = B.");
    expect(explain({ string: 0, fret: 0 })).toBe("Open low E string = E.");
    expect(explain({ string: 1, fret: 1 })).toContain("= A# (Bb)");
  });
  it("makeChoices has the answer, is sorted and distinct", () => {
    for (let i = 0; i < 50; i++) {
      const c = makeChoices(i % 12);
      expect(c.length).toBe(6);
      expect(new Set(c).size).toBe(6);
      expect(c).toContain(i % 12);
      expect([...c].sort((a, b) => a - b)).toEqual(c);
    }
  });
});

describe("CAGED shapes", () => {
  it("every sounding note is a chord tone and all three tones appear, in all 12 keys", () => {
    for (const form of CAGED_FORMS) for (const key of KEYS) {
      const s = cagedShape(form, key);
      for (const n of pcs(s.dots)) expect(triad(key).has(n), `${form} in ${noteName(key)}`).toBe(true);
      expect(new Set(pcs(s.dots))).toEqual(triad(key));
    }
  });
  it("roots are real roots, and the lowest string is the root where the form says", () => {
    for (const form of CAGED_FORMS) for (const key of KEYS) {
      const s = cagedShape(form, key);
      const lowest = s.dots.reduce((a, d) => (d.string < a.string ? d : a));
      if (form === "E" || form === "G") expect(noteAt(lowest.string, lowest.fret)).toBe(key);
      if (form === "C" || form === "A") { expect(lowest.string).toBe(1); expect(noteAt(1, lowest.fret)).toBe(key); }
      if (form === "D") { expect(lowest.string).toBe(2); expect(noteAt(2, lowest.fret)).toBe(key); }
      expect(noteAt(s.rootString, s.rootFret)).toBe(key);
      expect(s.dots.some((d) => d.root)).toBe(true);
      expect(s.dots.filter((d) => d.root).every((d) => noteAt(d.string, d.fret) === key)).toBe(true);
    }
  });
  it("known open chords", () => {
    expect(frets("C", 0)).toBe("x 3 2 0 1 0");
    expect(frets("A", 9)).toBe("x 0 2 2 2 0");
    expect(frets("G", 7)).toBe("3 2 0 0 0 3");
    expect(frets("E", 4)).toBe("0 2 2 1 0 0");
    expect(frets("D", 2)).toBe("x x 0 2 3 2");
  });
  it("known barre chords", () => {
    expect(frets("E", 5)).toBe("1 3 3 2 1 1"); // F
    expect(frets("E", 7)).toBe("3 5 5 4 3 3"); // G
    expect(frets("A", 11)).toBe("x 2 4 4 4 2"); // B
    expect(frets("C", 5)).toBe("x 8 7 5 6 5"); // F, C form
    expect(frets("G", 9)).toBe("5 4 2 2 2 5"); // A, G form
    expect(frets("D", 7)).toBe("x x 5 7 8 7"); // G, D form
  });
  it("key detection from the root string round-trips for every form and key", () => {
    for (const form of CAGED_FORMS) for (const key of KEYS) {
      const s = cagedShape(form, key);
      expect(keyFromCaged(form, s.rootFret)).toBe(key);
      expect(s.position).toBe(cagedPosition(form, key));
    }
  });
  it("fingers are 1-4 on fretted notes and 0 on open strings only", () => {
    for (const form of CAGED_FORMS) for (const key of KEYS) for (const d of cagedShape(form, key).dots) {
      if (d.fret === 0) expect(d.finger).toBe(0);
      else expect(d.finger >= 1 && d.finger <= 4).toBe(true);
    }
  });
  it("the five forms of C run C A G E D up the neck at 0 3 5 8 10", () => {
    const l = cagedLadder(0);
    expect(l.map((s) => s.title[0]).join("")).toBe("CAGED");
    expect(l.map((s) => s.position)).toEqual([0, 3, 5, 8, 10]);
  });
  it("most forms of each home key fit within fret 12", () => {
    for (const key of [7, 4, 0, 5]) expect(cagedLadder(key).filter(fitsNeck).length).toBeGreaterThanOrEqual(4);
  });
});

describe("triads", () => {
  it("right chord tone on each string, tight grip, every key, set and inversion", () => {
    for (let set = 0; set < TRIAD_SETS.length; set++) for (let inv = 0; inv < INVERSIONS.length; inv++) for (const key of KEYS) {
      const s = triadShape(key, set, inv);
      const want = [[0, 4, 7], [4, 7, 0], [7, 0, 4]][inv].map((i) => mod12(key + i));
      expect(s.dots.map((d) => d.string)).toEqual([...TRIAD_SETS[set].strings]);
      expect(pcs(s.dots)).toEqual(want);
      expect(maxFret(s) - minFret(s)).toBeLessThanOrEqual(4);
      expect(maxFret(s)).toBeLessThanOrEqual(15);
      expect(noteAt(s.rootString, s.rootFret)).toBe(key);
    }
  });
  it("spot checks", () => {
    expect(pcs(triadShape(7, 0, 0).dots).map(noteName)).toEqual(["G", "B", "D"]);
    expect(triadShape(0, 1, 0).dots.map((d) => d.fret)).toEqual([10, 9, 8]); // C on D string 10, E on G string 9, G on B string 8
    expect(pcs(triadShape(7, 1, 1).dots).map(noteName)).toEqual(["B", "D", "G"]);
  });
});

describe("pentatonic boxes", () => {
  const MINOR = [0, 3, 5, 7, 10];
  const MAJ = [0, 2, 4, 7, 9];
  it("minor boxes: only pentatonic notes, two per string, all keys", () => {
    for (const key of KEYS) for (let box = 1; box <= 5; box++) {
      const s = pentatonicBox("minor", key, box);
      const set = new Set(MINOR.map((i) => mod12(key + i)));
      expect(s.dots.length).toBe(12);
      for (let st = 0; st < 6; st++) expect(s.dots.filter((d) => d.string === st).length).toBe(2);
      for (const n of pcs(s.dots)) expect(set.has(n), `minor ${noteName(key)} box ${box}`).toBe(true);
      expect(s.dots.filter((d) => d.root).every((d) => noteAt(d.string, d.fret) === key)).toBe(true);
      expect(minFret(s)).toBeGreaterThanOrEqual(0);
    }
  });
  it("the five boxes cover all five pentatonic notes on every string", () => {
    for (const key of KEYS) for (let st = 0; st < 6; st++) {
      const notes = new Set<number>();
      for (let box = 1; box <= 5; box++) pentatonicBox("minor", key, box).dots.filter((d) => d.string === st).forEach((d) => notes.add(noteAt(st, d.fret)));
      expect(notes.size).toBe(5);
    }
  });
  it("A minor boxes sit where every chart puts them", () => {
    const run = (box: number) => [0, 1, 2, 3, 4, 5].map((st) => pentatonicBox("minor", 9, box).dots.filter((d) => d.string === st).map((d) => d.fret).join(",")).join(" | ");
    expect(run(1)).toBe("5,8 | 5,7 | 5,7 | 5,7 | 5,8 | 5,8");
    expect(run(2)).toBe("8,10 | 7,10 | 7,10 | 7,9 | 8,10 | 8,10");
    expect(run(3)).toBe("10,12 | 10,12 | 10,12 | 9,12 | 10,13 | 10,12");
    expect(pentatonicBox("minor", 9, 1).rootFret).toBe(5);
  });
  it("major boxes: only major pentatonic notes, box 1 holds the root on low E", () => {
    for (const key of KEYS) for (let box = 1; box <= 5; box++) {
      const s = pentatonicBox("major", key, box);
      const set = new Set(MAJ.map((i) => mod12(key + i)));
      for (const n of pcs(s.dots)) expect(set.has(n), `major ${noteName(key)} box ${box}`).toBe(true);
      if (box === 1) expect(s.dots.some((d) => d.string === 0 && d.root)).toBe(true);
    }
  });
  it("fingers: 0 only on open strings, 1-4 elsewhere, in every box and key", () => {
    for (const kind of ["minor", "major"] as const) for (const key of KEYS) for (let box = 1; box <= 5; box++) {
      for (const d of pentatonicBox(kind, key, box).dots) {
        if (d.fret === 0) expect(d.finger, `${kind} ${noteName(key)} box ${box}`).toBe(0);
        else expect(d.finger >= 1 && d.finger <= 4, `${kind} ${noteName(key)} box ${box} finger ${d.finger}`).toBe(true);
      }
    }
  });
  it("one finger never covers two frets, except a declared shift", () => {
    for (const kind of ["minor", "major"] as const) for (const key of KEYS) for (let box = 1; box <= 5; box++) {
      const s = pentatonicBox(kind, key, box);
      const fretsOf = new Map<number, Set<number>>();
      for (const d of s.dots) if (d.fret > 0 && !d.shift) (fretsOf.get(d.finger) ?? fretsOf.set(d.finger, new Set()).get(d.finger)!).add(d.fret);
      for (const [f, frets] of fretsOf) expect(frets.size, `${kind} ${noteName(key)} box ${box} finger ${f}`).toBe(1);
      // within a box, each higher finger plays a higher fret
      const ordered = [...fretsOf.entries()].sort((a, b) => a[0] - b[0]).map(([, fr]) => [...fr][0]);
      expect(ordered).toEqual([...ordered].sort((a, b) => a - b));
    }
  });
  it("only minor box 3 (major box 2) has a shift: the G string, index on the low note and little finger on the high one", () => {
    const shifts = (kind: "minor" | "major", box: number) => pentatonicBox(kind, 9, box).dots.filter((d) => d.shift).map((d) => [d.string, d.fret]);
    expect(shifts("minor", 3)).toEqual([[3, 9], [3, 12]]);
    expect(shifts("major", 2)).toEqual([[3, 6], [3, 9]]);
    for (const box of [1, 2, 4, 5]) expect(shifts("minor", box)).toEqual([]);
    const g = pentatonicBox("minor", 9, 3).dots.filter((d) => d.shift).map((d) => d.finger);
    expect(g).toEqual([1, 4]);
  });
  it("G major pentatonic box 1 sits at frets 2-5", () => {
    const s = pentatonicBox("major", 7, 1);
    expect([minFret(s), maxFret(s)]).toEqual([2, 5]);
  });
});

describe("Lesson 3 shape matches BRIEF.md exactly", () => {
  const brief = readFileSync(new URL("../../BRIEF.md", import.meta.url), "utf8");
  const rows = [...brief.matchAll(/^\| (\d+) \| (low E|A|D|G|B|high e) \| (\d+) \| ([A-G]#?)( \(.*\))? \|$/gm)];
  const STR: Record<string, number> = { "low E": 0, A: 1, D: 2, G: 3, B: 4, "high e": 5 };
  it("13 rows in the table", () => expect(rows.length).toBe(13));
  it("same string, fret and note, in the same order", () => {
    rows.forEach((m, i) => {
      expect(Number(m[1])).toBe(i + 1);
      expect(LESSON3_ORDER[i]).toEqual([STR[m[2]], Number(m[3])]);
      expect(noteName(noteAt(STR[m[2]], Number(m[3])))).toBe(m[4]);
    });
  });
  it("roots are the three Gs and the shape stays in frets 2-5", () => {
    const s = lesson3Shape();
    expect(s.dots.filter((d) => d.root).map((d) => d.finger)).toEqual([1, 7, 13]);
    expect([minFret(s), maxFret(s)]).toEqual([2, 5]);
  });
});

describe("spaced repetition", () => {
  const today = "2026-12-13";
  it("addDays crosses month and year", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("correct climbs a box and pushes the due date; wrong drops to box 1, due today", () => {
    let c = grade(undefined, true, today);
    expect(c).toEqual({ box: 1, due: "2026-12-14" });
    c = grade(c, true, today);
    expect(c).toEqual({ box: 2, due: "2026-12-15" });
    c = grade(c, true, today);
    expect(c).toEqual({ box: 3, due: "2026-12-17" });
    expect(status(c)).toBe("known");
    c = grade(c, false, today);
    expect(c).toEqual({ box: 1, due: today });
    expect(status(c)).toBe("learning");
    for (let i = 0; i < 9; i++) c = grade(c, true, today);
    expect(c.box).toBe(5);
    expect(c.due).toBe("2026-12-29");
  });
  it("wrong on a new position starts it in box 1, due now", () => {
    expect(grade(undefined, false, today)).toEqual({ box: 1, due: today });
  });
  it("status and counts", () => {
    expect(status(undefined)).toBe("new");
    const cards = { "0:1": { box: 1, due: today }, "0:2": { box: 4, due: "2027-01-01" }, "0:3": { box: 2, due: "2026-12-12" } };
    expect(summary(cards, 78)).toEqual({ known: 1, learning: 2, new: 75 });
    expect(dueCount(cards, today)).toBe(2);
  });
  it("pickNext: due first, then new, then weakest; avoids the last position", () => {
    const pool = [{ string: 0, fret: 1 }, { string: 0, fret: 2 }, { string: 0, fret: 3 }];
    const cards = { "0:1": { box: 3, due: "2027-01-01" }, "0:2": { box: 1, due: today } };
    expect(pickNext(pool, cards, today, () => 0)).toEqual({ string: 0, fret: 2 }); // due
    expect(pickNext(pool, { "0:1": cards["0:1"] }, today, () => 0)).toEqual({ string: 0, fret: 2 }); // new
    const all = { "0:1": { box: 3, due: "2027-01-01" }, "0:2": { box: 2, due: "2027-01-01" }, "0:3": { box: 4, due: "2027-01-01" } };
    expect(pickNext(pool, all, today, () => 0)).toEqual({ string: 0, fret: 2 }); // weakest
    expect(pickNext(pool, {}, today, () => 0, { string: 0, fret: 1 })).toEqual({ string: 0, fret: 2 });
    expect(pickNext([pool[0]], {}, today, () => 0, pool[0])).toEqual(pool[0]);
    expect(pickNext([], {}, today)).toBeNull();
  });
  it("streak: same day no change, next day +1, gap resets", () => {
    let s = bumpStreak({ count: 0, last: null }, today);
    expect(s).toEqual({ count: 1, last: today });
    expect(bumpStreak(s, today)).toEqual(s);
    s = bumpStreak(s, "2026-12-14");
    expect(s.count).toBe(2);
    s = bumpStreak(s, "2026-12-17");
    expect(s.count).toBe(1);
    expect(liveStreak({ count: 5, last: "2026-12-12" }, today)).toBe(5);
    expect(liveStreak({ count: 5, last: "2026-12-10" }, today)).toBe(0);
  });
});

describe("stored data is validated", () => {
  it("round-trips good data", () => {
    const good = { cards: { "0:3": { box: 2, due: "2026-12-15" } }, streak: { count: 2, last: "2026-12-13" }, settings: { strings: [0, 1], fretMin: 0, fretMax: 12, keysFirstOnly: true } };
    expect(parseSaved(JSON.stringify(good))).toEqual(good);
    expect(parseSaved(null)).toEqual(fresh());
  });
  it("falls back to fresh on anything off", () => {
    const base = () => ({ cards: {}, streak: { count: 0, last: null }, settings: { strings: [0], fretMin: 0, fretMax: 12, keysFirstOnly: true } });
    const bad: unknown[] = [
      "not json", "null", "[]", "{}", '{"settings":{"strings":5}}',
      { ...base(), settings: { ...base().settings, strings: [] } },
      { ...base(), settings: { ...base().settings, strings: [9] } },
      { ...base(), settings: { ...base().settings, strings: [0.5] } },
      { ...base(), settings: { ...base().settings, fretMin: 5, fretMax: 2 } },
      { ...base(), settings: { ...base().settings, fretMax: "12" } },
      { ...base(), cards: { "0:1": { box: "<img src=x onerror=alert(1)>", due: "2026-12-13" } } },
      { ...base(), cards: { "0:1": { box: 9, due: "2026-12-13" } } },
      { ...base(), cards: { "0:1": { box: 1, due: "tomorrow" } } },
      { ...base(), cards: { "9:99": { box: 1, due: "2026-12-13" } } },
      { ...base(), streak: { count: -1, last: null } },
      { ...base(), streak: { count: 1, last: 5 } },
    ];
    for (const b of bad) expect(parseSaved(typeof b === "string" ? b : JSON.stringify(b)), JSON.stringify(b)).toEqual(fresh());
  });
});
