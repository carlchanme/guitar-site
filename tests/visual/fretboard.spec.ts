// Functional guard for /fretboard/: corrupt or hostile localStorage must not break
// the page or inject markup, and a quiz round must still work. No screenshots.
import { test, expect } from "@playwright/test";

const STORE = "fretboard-trainer-v1";
const BAD: [string, string][] = [
  ["strings is a number", JSON.stringify({ cards: {}, streak: { count: 0, last: null }, settings: { strings: 5, fretMin: 0, fretMax: 12, keysFirstOnly: true } })],
  ["markup in a card box", JSON.stringify({ cards: { "0:1": { box: "<img src=x onerror=window.__pwned=1>", due: "2026-12-13" } }, streak: { count: 0, last: null }, settings: { strings: [0], fretMin: 0, fretMax: 12, keysFirstOnly: true } })],
  ["not json", "{{{"],
];

for (const [name, value] of BAD) {
  test(`corrupt storage (${name}): no page error, no injected markup, a quiz round works`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [STORE, value]);
    await page.goto("/fretboard/", { waitUntil: "networkidle" });
    await expect(page.locator("#ft-status")).toContainText("Review:");
    expect(await page.locator("#ft-map img").count()).toBe(0);
    await page.locator('.tab[data-goto="quiz"]').click();
    await expect(page.locator(".qc").first()).toBeVisible();
    await page.locator(".qc").first().click();
    await expect(page.locator("#q-feedback")).not.toBeEmpty();
    expect(await page.evaluate(() => (window as any).__pwned)).toBeUndefined();
    expect(errors).toEqual([]);
  });
}

// Every shape board fits the phone column: no dot is clipped and nothing scrolls sideways.
test("shape and key-quiz boards fit at 390px: every dot inside the wrapper, no sideways scroll", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "the 390px column is the mobile project");
  await page.goto("/fretboard/#shapes", { waitUntil: "networkidle" });
  const check = async (wrap: string, what: string) => {
    const bad = await page.evaluate((sel) => {
      const w = document.querySelector(sel) as HTMLElement;
      const r = w.getBoundingClientRect();
      const out: string[] = [];
      if (w.scrollWidth > w.clientWidth + 1) out.push(`scrollWidth ${w.scrollWidth} > ${w.clientWidth}`);
      const dots = w.querySelectorAll(".dot circle");
      if (!dots.length) out.push("no dots");
      dots.forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.left < r.left - 0.5 || b.right > r.right + 0.5) out.push(`dot at ${b.left.toFixed(0)}-${b.right.toFixed(0)} outside ${r.left.toFixed(0)}-${r.right.toFixed(0)}`);
      });
      return out;
    }, wrap);
    expect(bad, what).toEqual([]);
  };
  let boards = 0;
  for (const family of ["caged", "triad", "minor", "major", "lesson3"]) {
    await page.selectOption("#s-family", family);
    const variants = await page.locator("#s-variant option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    for (const key of family === "lesson3" ? [7] : [7, 4, 0, 5, 10]) {
      if (family !== "lesson3") await page.click(`.keybtn[data-key="${key}"]`);
      for (const v of variants) {
        if (family !== "lesson3") await page.selectOption("#s-variant", v);
        await check("#s-board", `${family} key ${key} variant ${v}`);
        boards++;
      }
    }
  }
  expect(boards).toBeGreaterThan(100);
  await page.click('.tab[data-goto="keys"]');
  for (let i = 0; i < 25; i++) {
    await check("#k-board", `key quiz (which key) round ${i}`);
    await page.locator(".kc").first().click();
    await check("#k-board", `key quiz (which key) answered ${i}`);
    await page.click("#k-next");
  }
  await page.selectOption("#k-type", "fret");
  for (let i = 0; i < 15; i++) {
    await page.locator(".kf").first().click();
    await check("#k-board", `key quiz (which fret) answered ${i}`);
    await page.click("#k-next");
  }
});

// Name the note and Find every: the whole 0-12 neck fits the wrapper wherever frets can stay >= 44px.
for (const width of [1600, 1440, 768]) {
  test(`quiz and find boards fit at ${width}px: no sideways scroll, open column and fret 12 fully visible`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "viewport is set per test on the desktop project");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/fretboard/#quiz", { waitUntil: "networkidle" });
    const fits = async (sel: string, what: string) => {
      const r = await page.evaluate((s) => {
        const w = document.querySelector(s) as HTMLElement;
        const wr = w.getBoundingClientRect();
        const svg = w.querySelector("svg") as SVGElement;
        const sr = svg.getBoundingClientRect();
        const bad: string[] = [];
        // 104px of padding + open column + 12 frets of 44px: narrower wrappers scroll by design
        if (w.clientWidth < 632) return { bad, hits: 1 };
        if (w.scrollWidth > w.clientWidth) bad.push(`scrollWidth ${w.scrollWidth} > ${w.clientWidth}`);
        if (sr.left < wr.left - 0.5 || sr.right > wr.right + 0.5) bad.push(`svg ${sr.left}-${sr.right} outside ${wr.left}-${wr.right}`);
        const hits = [...w.querySelectorAll<SVGElement>('.hit[data-fret="12"], .hit[data-fret="0"]')];
        hits.forEach((h) => { const b = h.getBoundingClientRect(); if (b.left < wr.left - 0.5 || b.right > wr.right + 0.5) bad.push(`hit f${h.getAttribute("data-fret")} outside`); });
        return { bad, hits: hits.length };
      }, sel);
      expect(r.bad, what).toEqual([]);
      return r.hits;
    };
    await fits("#q-board", "name the note");
    await page.locator(".qc").first().click();
    await fits("#q-board", "name the note answered");
    await page.click('.tab[data-goto="find"]');
    expect(await fits("#f-board", "find every")).toBeGreaterThan(0);
    if (width === 768) {
      await page.setViewportSize({ width: 700, height: 900 });
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => (document.querySelector("#f-board") as HTMLElement).clientWidth), "wrapper still wide enough to fit").toBeGreaterThanOrEqual(632);
      await fits("#f-board", "find every after resize 768 to 700");
      await page.click('.tab[data-goto="quiz"]');
      await fits("#q-board", "name the note after resize 768 to 700");
    }
  });
}

test("quiz and find boards at 390px: 44x46 targets and the quiz dot is in view", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "the 390px column is the mobile project");
  await page.goto("/fretboard/#quiz", { waitUntil: "networkidle" });
  for (let i = 0; i < 12; i++) {
    const ok = await page.evaluate(() => {
      const w = document.querySelector("#q-board") as HTMLElement;
      const r = w.getBoundingClientRect();
      const b = (w.querySelector(".dot circle") as SVGElement).getBoundingClientRect();
      return b.left >= r.left - 0.5 && b.right <= r.right + 0.5;
    });
    expect(ok, `quiz dot in view, round ${i}`).toBe(true);
    await page.locator(".qc").first().click();
    await page.click("#q-next");
  }
  await page.click('.tab[data-goto="find"]');
  const sizes = await page.evaluate(() => [...document.querySelectorAll<SVGElement>("#f-board .hit")].map((h) => { const b = h.getBoundingClientRect(); return [b.width, b.height]; }));
  expect(sizes.length).toBeGreaterThan(0);
  for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(43.5); expect(h).toBeGreaterThanOrEqual(45.5); }
});

// A board drawn while its tab was open must redraw when the window resizes while the tab is hidden.
test("hidden-tab resize: boards redraw to the new width when the tab is reopened", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "viewport is set per test on the desktop project");
  await page.setViewportSize({ width: 844, height: 900 });
  await page.goto("/fretboard/#quiz", { waitUntil: "networkidle" });
  await page.click('.tab[data-goto="find"]');
  await page.click('.tab[data-goto="map"]');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(400);
  const inView = (sel: string, dot: string) => page.evaluate(([s, d]) => {
    const w = document.querySelector(s) as HTMLElement;
    const r = w.getBoundingClientRect();
    const out: string[] = [];
    const svg = w.querySelector("svg") as SVGElement;
    // 44px frets (not the 60px+ drawn at 844) prove the redraw happened
    if (Math.round(svg.getBoundingClientRect().width) > 44 * 12 + 104 + 2) out.push(`stale svg width ${svg.getBoundingClientRect().width}`);
    const el = d ? w.querySelector(d) : null;
    if (el) { const b = el.getBoundingClientRect(); if (b.left < r.left - 0.5 || b.right > r.right + 0.5) out.push("dot out of view"); }
    return out;
  }, [sel, dot]);
  await page.click('.tab[data-goto="quiz"]');
  expect(await inView("#q-board", ".dot circle"), "quiz").toEqual([]);
  await page.click('.tab[data-goto="map"]');
  await page.click('.tab[data-goto="find"]');
  expect(await inView("#f-board", ""), "find").toEqual([]);
});
