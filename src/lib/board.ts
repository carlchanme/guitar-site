// Trainer fretboard: one SVG, drawn at 1 unit = 1 CSS px so a string row is
// 46px tall and a fret column 60px wide (tap targets stay above 44px; the page
// scrolls the board sideways on a phone). Open strings sit in a column left of
// the nut, so fret n is always the space behind wire n. Look follows DESIGN.md
// → Fretboard diagrams: ebony board, ivory nut and tone dots, gold roots only.
import { STRING_NAMES, STRING_WORDS } from "./theory";

export type BoardDot = { string: number; fret: number; label?: string; root?: boolean; dim?: boolean };
export type BoardOpts = {
  fretStart?: number;
  fretEnd?: number;
  dots?: BoardDot[];
  muted?: number[]; // strings to mark ×
  hits?: boolean; // add a 44px+ tap target on every string/fret
  links?: [BoardDot, BoardDot][]; // dashed lines between two dots (octave shapes)
  fw?: number; // fret column width in px (default 60); shape boards shrink it to fit a phone
  ariaLabel?: string;
};

export const BOARD_PAD = { left: 44, open: 44, right: 16 };
const SH = 46, LEFT = 44, OPEN_W = 44, TOP = 26, RIGHT = 16;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export function boardSVG({ fretStart = 0, fretEnd = 12, dots = [], muted = [], hits = false, links = [], fw: FW = 60, ariaLabel = "fretboard" }: BoardOpts): string {
  const showOpen = fretStart === 0;
  const f0 = Math.max(fretStart, 1);
  const nCols = fretEnd - f0 + 1;
  const xNut = LEFT + (showOpen ? OPEN_W : 0);
  const W = xNut + nCols * FW + RIGHT;
  const boardTop = TOP - 14, boardH = SH * 5 + 28;
  const H = boardTop + boardH + 30;
  const y = (st: number) => TOP + (5 - st) * SH;
  const cx = (f: number) => (f === 0 ? xNut - OPEN_W / 2 : xNut + (f - f0) * FW + FW / 2);

  let s = `<svg class="tboard" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(ariaLabel)}">`;
  s += `<rect x="${xNut}" y="${boardTop}" width="${W - RIGHT - xNut}" height="${boardH}" fill="var(--board)" rx="4"/>`;

  // wires: right edge of every column; plus the left edge when the board starts mid-neck
  for (let i = f0 > 1 ? 0 : 1; i <= nCols; i++) {
    const x = xNut + i * FW;
    s += `<line x1="${x}" y1="${boardTop}" x2="${x}" y2="${boardTop + boardH}" stroke="var(--fret)" stroke-width="3"/>`;
  }

  // inlays (hump blocks) and fret numbers
  const block = (x: number, yy: number) =>
    `<rect x="${x - 9}" y="${yy - 5}" width="18" height="10" rx="3" fill="var(--tone)" opacity="0.55"/>` +
    `<rect x="${x - 6}" y="${yy - 5}" width="12" height="1" fill="var(--string)" opacity="0.7"/>`;
  for (let f = f0; f <= fretEnd; f++) {
    const x = cx(f);
    if ([3, 5, 7, 9, 15, 17].includes(f)) s += block(x, (y(2) + y(3)) / 2);
    if (f === 12) s += block(x, (y(1) + y(2)) / 2) + block(x, (y(3) + y(4)) / 2);
    s += `<text x="${x}" y="${boardTop + boardH + 22}" font-size="13" fill="var(--ink-soft)" text-anchor="middle">${f}</text>`;
  }
  if (showOpen) s += `<text x="${cx(0)}" y="${boardTop + boardH + 22}" font-size="13" fill="var(--ink-soft)" text-anchor="middle">open</text>`;

  // strings: thickest at the bottom (low E), wound strings carry a dark line
  for (let st = 0; st < 6; st++) {
    const w = Math.round((1.2 + (5 - st) * 0.44) * 100) / 100;
    const x1 = showOpen ? xNut - OPEN_W + 6 : xNut;
    s += `<line x1="${x1}" y1="${y(st)}" x2="${W - RIGHT}" y2="${y(st)}" stroke="var(--string)" stroke-width="${w}"/>`;
    if (st < 2) s += `<line x1="${x1}" y1="${y(st)}" x2="${W - RIGHT}" y2="${y(st)}" stroke="var(--board)" stroke-width="${Math.round(w * 35) / 100}" opacity="0.4"/>`;
    s += `<text x="${LEFT - 12}" y="${y(st) + 5}" font-size="14" fill="var(--ink-soft)" text-anchor="end">${STRING_NAMES[st]}</text>`;
  }
  if (f0 === 1) s += `<rect x="${xNut - 3}" y="${boardTop}" width="6" height="${boardH}" fill="var(--tone)"/>`;

  for (const [a, b] of links) {
    s += `<line x1="${cx(a.fret)}" y1="${y(a.string)}" x2="${cx(b.fret)}" y2="${y(b.string)}" stroke="var(--tone)" stroke-width="2" stroke-dasharray="5 5" opacity="0.8"/>`;
  }

  for (const st of muted) s += `<text x="${cx(0)}" y="${y(st) + 6}" font-size="18" font-weight="700" text-anchor="middle" fill="var(--ink-soft)">×</text>`;

  for (const d of dots) {
    const op = d.dim ? ' opacity="0.45"' : "";
    s += `<g class="dot" data-string="${d.string}" data-fret="${d.fret}"><circle cx="${cx(d.fret)}" cy="${y(d.string)}" r="17" fill="${d.root ? "var(--root)" : "var(--tone)"}" stroke="var(--accent-ink)" stroke-width="1"${op}/>`;
    s += `<text x="${cx(d.fret)}" y="${y(d.string) + 5}" font-size="14" font-weight="700" text-anchor="middle" fill="var(--accent-ink)"${op}>${esc(d.label ?? "")}</text></g>`;
  }

  if (hits) {
    for (let st = 0; st < 6; st++) {
      for (let f = showOpen ? 0 : f0; f <= fretEnd; f++) {
        const w = f === 0 ? OPEN_W : FW;
        const label = f === 0 ? `${STRING_WORDS[st]} string, open` : `${STRING_WORDS[st]} string, fret ${f}`;
        s += `<rect class="hit" x="${cx(f) - w / 2}" y="${y(st) - SH / 2}" width="${w}" height="${SH}" fill="none" pointer-events="all" role="button" tabindex="0" aria-label="${label}" data-string="${st}" data-fret="${f}"/>`;
      }
    }
  }
  return s + `</svg>`;
}
