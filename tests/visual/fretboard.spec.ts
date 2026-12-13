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
