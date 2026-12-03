/**
 * Bau-Menü behält die Scroll-Position: Stadt- und Park-Leiste (Desktop schmal + iPhone) werden
 * gescrollt, danach ändern sich Geld und Spielstand (Neuzeichnen) – die Position darf sich nicht ändern.
 *   npx tsx scripts/scroll-playtest.mts
 */
import { chromium, devices, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const failures: string[] = [];
const check = (ok: unknown, label: string) => { if (!ok) failures.push(label); console.log(`${ok ? "✓" : "✗"} ${label}`); };
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as any).__citylineE2E[name] as any)(...args), { name, args }) as Promise<T>;

async function boot(page: Page): Promise<void> {
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(`${BASE}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) { await page.locator("#gate-name").fill("Daryoush"); await page.locator("#gate-enter").click(); await gate.waitFor({ state: "hidden" }); }
  await page.locator("#lobby-create > summary").click().catch(() => undefined);
  await page.locator("#map-seed").fill("1842");
  await page.locator("#solo-new").click();
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForFunction(() => Boolean((window as any).__cityline?.ready), undefined, { timeout: 40_000 });
}

/** Scrollable pieces (class names) inside a root, scrolled to their middle. */
const scrollAll = (page: Page, root: string) => page.evaluate((root) => {
  const out: Record<string, number> = {};
  for (const el of document.querySelectorAll<HTMLElement>(`${root}, ${root} *`)) {
    const key = el.className && typeof el.className === "string" ? el.className.split(" ")[0] : el.tagName;
    if (el.scrollWidth > el.clientWidth + 8 && getComputedStyle(el).overflowX !== "visible") { el.scrollLeft = Math.round((el.scrollWidth - el.clientWidth) / 2); out[`${key}.x`] = el.scrollLeft; }
    if (el.scrollHeight > el.clientHeight + 8 && getComputedStyle(el).overflowY !== "visible") { el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) / 2); out[`${key}.y`] = el.scrollTop; }
  }
  return out;
}, root);
const readAll = (page: Page, root: string, keys: string[]) => page.evaluate(({ root, keys }) => {
  const out: Record<string, number> = {};
  for (const el of document.querySelectorAll<HTMLElement>(`${root}, ${root} *`)) {
    const key = el.className && typeof el.className === "string" ? el.className.split(" ")[0] : el.tagName;
    if (keys.includes(`${key}.x`)) out[`${key}.x`] = el.scrollLeft;
    if (keys.includes(`${key}.y`)) out[`${key}.y`] = el.scrollTop;
  }
  return out;
}, { root, keys });

const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
for (const [name, ctxOptions] of [["Desktop schmal", { viewport: { width: 700, height: 700 } }], ["iPhone 13", { ...devices["iPhone 13"] }]] as const) {
  const ctx = await browser.newContext(ctxOptions);
  const page = await ctx.newPage();
  await boot(page);
  await e2e(page, "dismissUi");
  // City build bar.
  await page.evaluate(() => { const tab = [...document.querySelectorAll<HTMLElement>(".build-tab")].find((el) => el.dataset.category === "work") ?? document.querySelector<HTMLElement>(".build-tab"); tab?.click(); });
  await page.waitForTimeout(400);
  // Make the active palette small enough to scroll whatever the viewport (the logic is what is tested).
  await page.evaluate(() => { const g = document.querySelector<HTMLElement>(".build-grid:not([hidden])"); if (g) { g.style.maxHeight = "70px"; g.style.overflowY = "auto"; } });
  const cityScrolled = await scrollAll(page, ".build-grid:not([hidden])");
  const keys = Object.keys(cityScrolled);
  console.log(name, "Stadt scrollbar:", JSON.stringify(cityScrolled));
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3)] });
  await page.waitForTimeout(3500);
  const cityAfter = await readAll(page, ".build-grid:not([hidden])", keys);
  check(keys.length === 0 || keys.every((k) => Math.abs(cityAfter[k] - cityScrolled[k]) <= 1), `${name}: Stadt-Bauleiste springt nicht zurück (${JSON.stringify(cityAfter)})`);
  // Park build bar.
  await e2e(page, "showcase", 10);
  const area2 = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  await e2e(page, "apply", { type: "road", cells: [await idx(area2.x, area2.y + 3), await idx(area2.x + 1, area2.y + 3), await idx(area2.x + 2, area2.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area2.x + 1, area2.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  await e2e(page, "zoo");
  await page.evaluate(() => (window as any).__citylineE2E.parkUi().enter());
  await page.waitForTimeout(800);
  await page.addStyleTag({ content: "#pk-build .pk-items { max-width: 180px !important; overflow-x: auto !important; flex-wrap: nowrap !important; }" });
  const parkScrolled = await scrollAll(page, "#pk-build");
  const pkeys = Object.keys(parkScrolled);
  console.log(name, await page.evaluate(() => JSON.stringify({ items: !!document.querySelector("#pk-build .pk-items"), w: document.querySelector<HTMLElement>("#pk-build .pk-items")?.scrollWidth, c: document.querySelector<HTMLElement>("#pk-build .pk-items")?.clientWidth, grid: document.querySelectorAll(".build-grid:not([hidden])").length })));
  console.log(name, "Park scrollbar:", JSON.stringify(parkScrolled));
  await e2e(page, "apply", { type: "zoo", zoo: { op: "pbuild", kind: "path", cells: [20 * 40 + 20, 21 * 40 + 20] } });
  await page.waitForTimeout(500);
  await e2e(page, "apply", { type: "zoo", zoo: { op: "pbuild", kind: "path", cells: [22 * 40 + 20] } });
  await page.waitForTimeout(1500);
  // Picking a tool re-renders the bar: the scroll position has to stay (this is what jumped back).
  await page.evaluate(() => document.querySelectorAll<HTMLElement>("#pk-build .pk-item")[3]?.click());
  await page.waitForTimeout(400);
  check(await page.evaluate(() => document.querySelector("#pk-build .pk-item.on") !== null), `${name}: Werkzeug gewählt`);
  const parkAfter = await readAll(page, "#pk-build", pkeys);
  check(pkeys.length > 0, `${name}: Park-Leiste ist scrollbar`);
  check(pkeys.every((k) => Math.abs(parkAfter[k] - parkScrolled[k]) <= 1), `${name}: Park-Bauleiste springt nicht zurück (${JSON.stringify(parkAfter)} vs ${JSON.stringify(parkScrolled)})`);
  await ctx.close();
}
await browser.close();
if (failures.length) { console.log(`\n${failures.length} Fehler`); process.exit(1); }
console.log("scroll-playtest ok");
