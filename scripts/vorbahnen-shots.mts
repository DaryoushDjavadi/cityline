/**
 * Vorlagen-Achterbahnen im Erlebnispark (Playtest + Screenshots): fünf fertige Bahnen in der Leiste
 * mit Vorschau und Bewertung, Geister-Vorschau grün/rot, Drehen (R und Knopf), ganze Bahn mit einem
 * Klick setzen (Station, Strecke, Warteschlange, Kosten), ohne Testfahrt öffnen, Mobile.
 *   CITYLINE_CLIENT=http://127.0.0.1:8787 SHOTS=/workspace/cityline-shots/vorbahnen npx tsx scripts/vorbahnen-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/vorbahnen";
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
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ funds: number; revision: number }>(page, "apply", { type: "zoo", zoo });
const count = async (page: Page) => ((await e2e<{ coasters?: unknown[] }>(page, "zoo")).coasters ?? []).length;

async function tierpark(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  for (const cells of [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  const habitats: [string, number][] = [["savanne", P(15, 33)], ["wald", P(21, 33)], ["wasser", P(15, 26)], ["polar", P(21, 26)], ["wiese", P(9, 21)], ["savanne", P(26, 21)], ["wald", P(21, 12)], ["wiese", P(14, 13)]];
  for (const [kind, cell] of habitats) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31), P(9, 19)]], ["drink", [P(21, 31), P(31, 19)]], ["souvenir", [P(19, 21)]], ["bench", [P(19, 19), P(14, 19), P(26, 19)]], ["tree", [P(7, 23), P(28, 16), P(35, 26), P(4, 31), P(34, 35), P(6, 3), P(9, 2), P(29, 2), P(33, 5), P(35, 2)]], ["flowers", [P(18, 38), P(22, 38), P(10, 4), P(31, 4)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  const buy = (cell: number, species: string) => zooCmd(page, { op: "buy", cell, species, origin: "breeder" });
  for (const s of ["giraffe", "zebra"]) await buy(P(15, 33), s);
  for (const s of ["monkey", "redpanda"]) await buy(P(21, 33), s);
  for (const s of ["elephant", "kangaroo"]) await buy(P(26, 21), s);
  for (const s of ["bear", "wolf"]) await buy(P(21, 12), s);
  await e2e(page, "advanceZoo", 30);
}

type Coaster = { id: number; name: string; station: number; dir: number; pieces: string[]; state: string; queue?: number[]; stats?: Record<string, number> };
type Zoo = { coasters?: Coaster[] };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await boot(page);
await e2e(page, "showcase", 10);
await e2e(page, "setOverlay", { zones: false });
await tierpark(page);
await e2e(page, "setHour", 10);
await pk(page, "enter");
await page.waitForTimeout(2000);
const funds0 = (await e2e<{ funds: number }>(page, "snapshot")).funds;

// 1) The Achterbahn tab: five ready-made layouts with thumbnail, price and ratings.
await pk(page, "setTab", "rides");
await page.waitForTimeout(300);
const cards = await page.locator("#pk-build .pk-bp").count();
check(cards >= 3 && cards <= 5, `${cards} Vorlagen in der Leiste`);
check((await page.locator("#pk-build .pk-bp svg.bp-thumb").count()) === cards, "jede Vorlage hat eine Vorschau-Grafik");
check((await page.locator("#pk-build .pk-bp .bp-num").count()) === cards, "jede Vorlage zeigt Aufregung, Intensität und Übelkeit");
await pk(page, "lookAt", P(20, 6), 70, 0.5);
await page.waitForTimeout(500);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "01-leiste.png") });

// Find places: a fitting one for each layout and one that is blocked by something other than the edge.
const id = "looping";
type Fit = { dir: number; problem: string | null };
const fitAt = (bp: string, tile: number) => pk<Fit>(page, "blueprintFit", bp, tile);
let good = -1;
for (const [x, y] of [[9, 7], [10, 7], [12, 7], [14, 7], [22, 7], [24, 7], [26, 7], [11, 6], [13, 6]]) if (good < 0 && (await fitAt(id, P(x, y))).problem === null) good = P(x, y);
check(good >= 0, `freie Stelle für den Looping-Blitz (${good})`);
let bad = -1;
for (const [x, y] of [[21, 10], [20, 12], [22, 12], [19, 9], [14, 13], [16, 12], [24, 9]]) {
  const fit = await fitAt(id, P(x, y));
  if (bad < 0 && fit.problem && /habitat|blocked|path_low|cross|track/.test(fit.problem)) bad = P(x, y);
}
check(bad >= 0, `blockierte Stelle gefunden (${bad})`);

// 2) Ghost: green where it fits (whole circuit), red on a habitat.
await page.locator(`#pk-build [data-tool="bp:${id}"]`).click();
await pk(page, "lookAt", P(20, 8), 62, 0.55);
await page.waitForTimeout(500);
const hover = async (tile: number) => {
  const at = await pk<{ x: number; y: number }>(page, "tileScreen", tile);
  await page.mouse.move(at.x, at.y);
  await page.mouse.move(at.x + 1, at.y + 1);
  await page.waitForTimeout(350);
  return at;
};
await hover(good);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "02-geist-gruen.png") });
await hover(bad);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "03-geist-rot.png") });
const fitBad = await fitAt(id, bad);
check(!!fitBad.problem, `blockierte Stelle meldet ${fitBad.problem}`);
await page.mouse.click(...(Object.values(await pk<{ x: number; y: number }>(page, "tileScreen", bad)) as [number, number]));
await page.waitForTimeout(300);
check(((await zooState(page)).coasters?.length ?? 0) === 0 && ((await e2e<{ funds: number }>(page, "snapshot")).funds >= funds0 - 1), "Klick auf rote Stelle baut nichts und kostet nichts");

// 3) Rotation: R changes the preferred direction (and the button shows it).
await hover(good);
const d0 = await pk<number>(page, "stationDir");
await page.keyboard.press("KeyR");
await page.waitForTimeout(200);
check((await pk<number>(page, "stationDir")) === (d0 + 1) % 4, "R dreht die Vorlage");
await page.locator('#pk-build [data-act="rot"]').click();
check((await pk<number>(page, "stationDir")) === (d0 + 2) % 4, "Drehen-Knopf dreht ebenfalls");
await page.waitForTimeout(250);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "04-geist-gedreht.png") });
await pk(page, "setTool", `bp:${id}`);
for (let k = 0; k < 4; k += 1) {
  const fit = await fitAt(id, good);
  if (fit.problem === null && fit.dir === (await pk<number>(page, "stationDir"))) break;
  await page.locator('#pk-build [data-act="rot"]').click();
}

// 4) Place it: whole circuit, name, rotation, queue, cost, panel; opens without a test run.
const fitGood = await fitAt(id, good);
await hover(good);
const fundsBefore = (await e2e<{ funds: number }>(page, "snapshot")).funds;
await page.mouse.click(...(Object.values(await pk<{ x: number; y: number }>(page, "tileScreen", good)) as [number, number]));
await page.waitForTimeout(500);
let zoo = await zooState(page);
const made = zoo.coasters?.[0];
check(made && made.name === "Looping-Blitz" && made.station === good && made.dir === fitGood.dir, `Looping-Blitz steht (Richtung ${made?.dir})`);
check(made && made.pieces.length > 20 && made.state === "closed" && made.stats && made.stats.excitement > 0, `komplett, geschlossen, bewertet (${JSON.stringify(made?.stats && { e: made.stats.excitement, i: made.stats.intensity, n: made.stats.nausea })})`);
const funds1 = (await e2e<{ funds: number }>(page, "snapshot")).funds;
check(fundsBefore - funds1 >= 4000 - 1500 && fundsBefore - funds1 <= 4000 + 12 * 15 + 400, `Kosten 4.000 € plus Schlange abgebucht (${Math.round(fundsBefore - funds1)})`);
const ride = await pk<{ open: boolean; editing: boolean; coaster: number }>(page, "ride");
check(ride.open && !ride.editing && ride.coaster === made?.id, "Panel zeigt die fertige Bahn (kein Editor)");
await page.locator('#ride-panel [data-state="open"]').click();
await page.waitForTimeout(200);
check((await zooState(page)).coasters![0].state === "open", "ohne Testfahrt geöffnet");
await pk(page, "lookAt", P(good % 40 + 4, 4), 60, 0.55);
await page.waitForTimeout(1200);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "05-gesetzt.png") });
await zooCmd(page, { op: "cblueprint", bp: id, tile: good, dir: fitGood.dir });
check((await count(page)) === 1, "dieselbe Stelle noch einmal abgelehnt");

// 5) Two more layouts, each turned differently.
for (const bp of ["wildemaus", "familie"]) {
  const found = await page.evaluate((name) => {
    const ui = (window as any).__citylineE2E.parkUi();
    const used = new Set((window as any).__citylineE2E.zoo().coasters.map((c: { station: number }) => c.station));
    for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
      const fit = ui.blueprintFit(name, y * 40 + x);
      if (!fit.problem && !used.has(y * 40 + x)) return { tile: y * 40 + x, dir: fit.dir };
    }
    return null;
  }, bp);
  const spot = found?.tile ?? -1;
  const dir = found?.dir ?? 0;
  const n = await count(page);
  if (spot >= 0) await zooCmd(page, { op: "cblueprint", bp, tile: spot, dir });
  check((await count(page)) === n + 1, `${bp} gesetzt (${spot}, Richtung ${dir})`);
}
zoo = await zooState(page);
check((zoo.coasters?.length ?? 0) === 3 && new Set(zoo.coasters!.map((c) => c.name)).size === 3, `drei Bahnen: ${zoo.coasters?.map((c) => c.name).join(", ")}`);
await pk(page, "setTool", null);
await pk(page, "hidePanel");
await pk(page, "lookAt", P(20, 12), 120, 0.5);
await page.waitForTimeout(1200);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "06-drei-bahnen.png") });

// 7) Mobile.
const mobile = await (await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
mobile.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
await boot(mobile);
await e2e(mobile, "showcase", 10);
await e2e(mobile, "setOverlay", { zones: false });
await tierpark(mobile);
await e2e(mobile, "setHour", 10);
await pk(mobile, "enter");
await mobile.waitForTimeout(1500);
await pk(mobile, "setTab", "rides");
await pk(mobile, "setTool", "bp:berg");
await pk(mobile, "lookAt", P(20, 8), 90, 0.55);
await mobile.waitForTimeout(700);
const m = await mobile.evaluate(() => {
  const b = document.querySelector("#pk-build")!.getBoundingClientRect();
  return { left: b.left, right: b.right, bottom: b.bottom, h: innerHeight, w: innerWidth };
});
check(m.left >= 0 && m.right <= m.w + 1 && m.bottom <= m.h + 1, `Mobil: Leiste liegt im Bild (${JSON.stringify(m)})`);
await clean(mobile);
await mobile.screenshot({ path: path.join(SHOTS, "07-mobil.png") });

const real = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(real.length === 0, `keine Konsolenfehler ${real.slice(0, 3).join(" | ")}`);
await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nvorbahnen: alles ok");
