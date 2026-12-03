/**
 * Schlangen, breite Wege, Eintrittspreis (Playtest + Screenshots).
 *   SHOTS=/workspace/cityline-shots/habitat-panel CITYLINE_CLIENT=http://127.0.0.1:8787 npx tsx scripts/schlangen-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, devices, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/habitat-panel";
mkdirSync(SHOTS, { recursive: true });
const failures: string[] = [];
const check = (ok: unknown, label: string) => {
  if (!ok) failures.push(label);
  console.log(`${ok ? "✓" : "✗"} ${label}`);
};
type E2E = Record<string, (...args: any[]) => any>;
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E[name] as (...a: unknown[]) => unknown)(...args), { name, args }) as Promise<T>;
const pk = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E.parkUi() as Record<string, (...a: unknown[]) => unknown>)[name](...args), { name, args }) as Promise<T>;
const P = (x: number, y: number) => y * 40 + x;
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};

async function boot(page: Page): Promise<void> {
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(`${BASE}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("Daryoush");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15_000 });
  }
  await page.locator("#lobby-create > summary").click().catch(() => undefined);
  await page.locator("#map-seed").fill("1842");
  await page.locator("#solo-new").click();
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForFunction(() => Boolean((window as Window & { __cityline?: { ready?: boolean } }).__cityline?.ready), undefined, { timeout: 40_000 });
}
async function clean(page: Page): Promise<void> {
  await e2e(page, "dismissUi");
  await page.evaluate(() => {
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });

/** Park with habitats in the south, paths, stands, decor – and a free strip in the north for the coaster. */
async function tierpark(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  for (const cells of [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  const habitats: [string, number][] = [["savanne", P(15, 33)], ["wald", P(21, 33)], ["wasser", P(15, 26)], ["polar", P(21, 26)], ["wiese", P(9, 21)], ["savanne", P(26, 21)], ["wald", P(21, 10)], ["wiese", P(14, 10)]];
  for (const [kind, cell] of habitats) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31), P(9, 19), P(17, 9)]], ["drink", [P(21, 31), P(31, 19), P(19, 9)]], ["souvenir", [P(19, 21)]], ["toilet", [P(21, 19)]], ["bench", [P(19, 19), P(14, 19), P(26, 19), P(19, 38), P(11, 9)]], ["bin", [P(21, 38), P(16, 21), P(29, 9)]], ["tree", [P(7, 23), P(28, 16), P(35, 26), P(4, 31), P(34, 35), P(6, 36), P(10, 30), P(31, 30), P(6, 3), P(9, 2), P(29, 2), P(33, 5), P(35, 2), P(26, 1)]], ["flowers", [P(18, 38), P(22, 38), P(19, 25), P(21, 25), P(13, 21), P(25, 19), P(10, 4), P(31, 4)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  const buy = (cell: number, species: string) => zooCmd(page, { op: "buy", cell, species, origin: "breeder" });
  for (const s of ["giraffe", "zebra", "zebra"]) await buy(P(15, 33), s);
  for (const s of ["monkey", "redpanda"]) await buy(P(21, 33), s);
  for (const s of ["flamingo", "flamingo", "otter"]) await buy(P(15, 26), s);
  for (const s of ["penguin", "penguin"]) await buy(P(21, 26), s);
  for (const s of ["goat", "alpaca", "rabbit"]) await buy(P(9, 21), s);
  for (const s of ["elephant", "kangaroo"]) await buy(P(26, 21), s);
  for (const s of ["bear", "wolf"]) await buy(P(21, 10), s);
  for (const s of ["goat", "rabbit"]) await buy(P(14, 10), s);
  await e2e(page, "advanceZoo", 40);
}

const SAV = P(15, 33);
const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

async function run(page: Page, mobile: boolean) {
  const tag = mobile ? "m" : "d";
  const tap = async (sel: string) => (mobile ? page.locator(sel).tap() : page.locator(sel).click());
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await tierpark(page);
  await e2e(page, "setHour", 10);
  await pk(page, "enter");
  await page.waitForTimeout(2000);
  await pk(page, "lookAt", P(17, 30), mobile ? 60 : 80, 0.35);
  await page.waitForTimeout(600);
  const h = await pk<{ x: number; y: number }>(page, "habitatScreen", SAV);
  if (mobile) await page.touchscreen.tap(h.x + 20, h.y + 12); else await page.mouse.click(h.x + 30, h.y + 18);
  await page.waitForFunction(() => !(window as any).__citylineE2E.parkUi().flying(), undefined, { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(1200);
  if (!(await page.locator("#zoo-build").isVisible()) && (await page.locator('#zoo-panel [data-act="list"]').isVisible())) await tap('#zoo-panel [data-act="list"]');
  await page.waitForTimeout(300);
  check(await page.locator("#zoo-panel .zoo-tab").count() === 4, `${tag}: vier Tabs`);
  check(await page.locator("#zoo-build").isVisible(), `${tag}: Übersicht mit Bauen-Knopf`);
  const shot = async (name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, `${tag}-${name}.png`) }); };
  await shot("1-uebersicht");
  await tap('#zoo-panel [data-tab="animals"]');
  await page.waitForTimeout(400);
  check(await page.locator("#zoo-panel .zoo-row .zoo-portrait svg").count() >= 2, `${tag}: Tierliste mit Porträts`);
  await shot("2-tiere");
  await tap('#zoo-panel [data-tab="care"]');
  await page.waitForTimeout(400);
  check(/Auffüllen/.test(await page.locator("#zoo-panel").innerText()), `${tag}: Pflege-Tab`);
  await shot("4-pflege");
  await tap('#zoo-panel [data-tab="build"]');
  await page.waitForTimeout(900);
  check(await page.locator("#zoo-panel .zb-palette").isVisible(), `${tag}: Bauen-Tab zeigt die Palette`);
  await tap('.zb-item[data-id="toy"]');
  await page.waitForTimeout(300);
  await shot("3-bauen");
  await tap('#zoo-panel [data-tab="animals"]');
  await page.waitForTimeout(500);
  await tap("#zoo-panel .zoo-row >> nth=0");
  await page.waitForTimeout(700);
  check(await page.locator("#zoo-panel .zoo-card .zoo-portrait svg").isVisible(), `${tag}: Tierkarte mit Porträt`);
  check(await page.locator('#zoo-panel .zoo-care[data-care="pet"] svg').count() === 1, `${tag}: Pflege-Knöpfe mit gezeichneten Icons`);
  await shot("5-tierkarte");
  const panelText = await page.locator("#zoo-panel").innerText();
  check(!/[\u{1F300}-\u{1FAFF}]/u.test(panelText), `${tag}: keine Emoji im Panel`);
  if (mobile) {
    const box = await page.locator("#zoo-panel").boundingBox();
    const vw = page.viewportSize()!;
    check(box && box.x >= 0 && box.x + box.width <= vw.width + 1 && box.y >= 0 && box.y + box.height <= vw.height + 1, "m: Panel im Bild");
  }
  if (!mobile) {
    // Shop with portraits, and thought bubbles / ride HUD at larger size.
    await page.locator('#zoo-panel [data-act="list"]').click();
    await page.waitForTimeout(300);
    await page.locator("#zoo-open-shop").click();
    await page.waitForTimeout(500);
    await shot("6-shop");
  }
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await run(page, false);
const mctx = await browser.newContext({ ...devices["iPhone 13"] });
await run(await mctx.newPage(), true);
await browser.close();
const real = errors.filter((e) => !/WebGL|GPU|favicon|ReadPixels/i.test(e));
check(real.length === 0, `Keine Konsolenfehler ${JSON.stringify(real.slice(0, 3))}`);
if (failures.length) { console.log(`\nHabitat-Playtest: ${failures.length} Fehler`); process.exit(1); }
console.log("\nHabitat-Playtest: alles grün");
