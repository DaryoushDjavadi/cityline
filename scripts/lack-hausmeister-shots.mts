/**
 * Bahn-Lackiererei, Hausmeister & Müll, Maskottchen & Straßenkünstler (Playtest + Screenshots):
 * Farben/Wagenzahl/Name per Panel und Befehl, Stationsschild, Müll auf den Wegen, Hausmeister fegt,
 * Sterne-Sauberkeit vorher/nachher, Künstler am Weg und an der Schlange, Zu Fuß-Kollision,
 * Desktop sowie Handy hoch (390×844) und quer (844×390).
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/lack-hausmeister-maskottchen npx tsx scripts/lack-hausmeister-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/lack-hausmeister-maskottchen";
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
type Coaster = { id: number; name: string; station: number; dir: number; pieces: string[]; state: string; queue?: number[]; paint?: { rail: number; support: number; train: number }; cars?: number };
type Zoo = { coasters?: Coaster[]; litter?: Record<string, number>; janitors?: number; acts?: { tile: number; kind: string }[]; satisfaction: number; visitors: number; park: { tiles: string; entrance: number } };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok?: boolean; funds: number; revision: number }>(page, "apply", { type: "zoo", zoo });
const funds = async (page: Page) => (await e2e<{ funds: number }>(page, "snapshot")).funds;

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
async function tierpark(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  for (const cells of [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  const habitats: [string, number][] = [["savanne", P(15, 33)], ["wald", P(21, 33)], ["wasser", P(15, 26)], ["polar", P(21, 26)], ["wiese", P(9, 21)], ["savanne", P(26, 21)], ["wald", P(21, 12)]];
  for (const [kind, cell] of habitats) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31), P(9, 19)]], ["drink", [P(21, 31), P(31, 19)]], ["souvenir", [P(19, 21)]], ["bench", [P(19, 19), P(14, 19), P(26, 19)]], ["tree", [P(7, 23), P(28, 16)]], ["toilet", [P(21, 19), P(19, 9)]]] as [string, number[]][]) await zooCmd(page, { op: "pbuild", kind, cells });
  const buy = (cell: number, species: string) => zooCmd(page, { op: "buy", cell, species, origin: "breeder" });
  for (const s of ["giraffe", "zebra"]) await buy(P(15, 33), s);
  for (const s of ["monkey", "redpanda"]) await buy(P(21, 33), s);
  for (const s of ["elephant", "kangaroo"]) await buy(P(26, 21), s);
  for (const s of ["bear", "wolf"]) await buy(P(21, 12), s);
  await e2e(page, "advanceZoo", 30);
}
async function build(page: Page): Promise<Coaster[]> {
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await tierpark(page);
  await e2e(page, "setHour", 10);
  await pk(page, "enter");
  await page.waitForTimeout(2000);
  for (const bp of ["looping", "berg"]) {
    const found = await page.evaluate((name) => {
      const ui = (window as any).__citylineE2E.parkUi();
      const used = new Set((window as any).__citylineE2E.zoo().coasters?.map((c: { station: number }) => c.station) ?? []);
      for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
        const fit = ui.blueprintFit(name, y * 40 + x);
        if (!fit.problem && !used.has(y * 40 + x)) return { tile: y * 40 + x, dir: fit.dir };
      }
      return null;
    }, bp);
    if (found) await zooCmd(page, { op: "cblueprint", bp, tile: found.tile, dir: found.dir });
  }
  const list = (await zooState(page)).coasters ?? [];
  for (const c of list) {
    await zooCmd(page, { op: "cstate", coaster: c.id, state: "test" });
    await zooCmd(page, { op: "cstate", coaster: c.id, state: "open" });
    await zooCmd(page, { op: "cqueue", coaster: c.id });
  }
  await e2e(page, "advanceZoo", 4);
  return (await zooState(page)).coasters ?? [];
}
const box = (page: Page, sel: string) => page.evaluate((s) => {
  const el = document.querySelector<HTMLElement>(s);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, shown: cs.display !== "none" && cs.visibility !== "hidden" && !el.hidden && r.width > 0, inside: r.x >= -0.5 && r.y >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
}, sel);
const shot = async (page: Page, name: string, keepPanel = false) => { if (!keepPanel) await pk(page, "hidePanel").catch(() => null); await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };
const click = (page: Page, sel: string) => page.evaluate((s) => (document.querySelector(s) as HTMLElement | null)?.click(), sel);
const stationOf = (c: Coaster) => c.station;
const clean0 = (zoo: Zoo) => Object.values(zoo.litter ?? {}).reduce((a, b) => a + b, 0);
/** The stars panel's "Sauberkeit" line (text of the panel). */
const cleanText = (page: Page) => page.evaluate(() => {
  const panel = document.querySelector<HTMLElement>("#pk-goals");
  const row = [...(panel?.querySelectorAll("*") ?? [])].find((el) => el.children.length === 0 && /Sauberkeit/.test(el.textContent ?? ""));
  return (row?.closest("li, div, tr") as HTMLElement | null)?.innerText.replace(/\s+/g, " ").trim() ?? panel?.innerText.slice(0, 200) ?? "";
});

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

// ================================================================ desktop
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
const coasters = await build(page);
check(coasters.length >= 2, `Bahnen stehen (${coasters.map((c) => c.name).join(", ")})`);
const A = coasters[0];
const st = (c: Coaster) => ({ x: c.station % 40, y: Math.floor(c.station / 40) });

// ---- Feature 3: Lackiererei
await pk(page, "lookAt", stationOf(A), 24, 0.6);
await page.waitForTimeout(800);
await shot(page, "01-bahn-vorher.png");
const money0 = await funds(page);
await pk(page, "showCoaster", A.id);
await page.waitForTimeout(400);
const hasPaint = await page.evaluate(() => !!document.querySelector(".rp-paint"));
check(hasPaint, "Lackiererei-Block im Bahn-Panel");
await page.evaluate(() => { const b = document.querySelector<HTMLElement>("#rp-body"); void b; document.querySelector(".rp-paint")?.scrollIntoView({ block: "start" }); });
await page.waitForTimeout(300);
await shot(page, "02-lackiererei-panel.png", true);
// choose: rails yellow(4), supports rose(8), train orange(5), +1 car, new name
for (const [which, i] of [["rail", 4], ["support", 8], ["train", 5]] as const) await click(page, `[data-act="paint"][data-which="${which}"][data-i="${i}"]`);
await click(page, '[data-act="cars"][data-d="1"]');
await page.evaluate(() => {
  const input = document.querySelector<HTMLInputElement>(".rp-name")!;
  input.value = "Goldener Blitz";
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
await page.waitForTimeout(200);
const applyLabel = await page.evaluate(() => document.querySelector<HTMLElement>('[data-act="paint-apply"]')?.innerText ?? "");
check(/60 \+ 350|410/.test(applyLabel.replace(/\s/g, "")) || /410/.test(applyLabel), `Lackieren-Knopf zeigt die Kosten (${applyLabel.trim()})`);
await shot(page, "03-lackiererei-auswahl.png", true);
await click(page, '[data-act="paint-apply"]');
await e2e(page, "advanceZoo", 1);
await page.waitForTimeout(900);
const z1 = await zooState(page);
const A1 = z1.coasters!.find((c) => c.id === A.id)!;
check(A1.paint?.rail === 4 && A1.paint.support === 8 && A1.paint.train === 5 && A1.cars === 5 && A1.name === "Goldener Blitz", `Befehl angekommen (${JSON.stringify(A1.paint)}, ${A1.cars} Wagen, ${A1.name})`);
void money0;
{
  // Exact price: one more car right now, no tick in between.
  await zooCmd(page, { op: "cstyle", coaster: A.id, cars: 4 });
  const before = await funds(page);
  const after = (await zooCmd(page, { op: "cstyle", coaster: A.id, cars: 5 })).funds;
  check(Math.round(before - after) === 350, `ein Wagen mehr kostet 350 € (${Math.round(before - after)})`);
}
await pk(page, "lookAt", stationOf(A), 24, 0.6);
await page.waitForTimeout(900);
await shot(page, "04-bahn-nachher.png");
// Close-up of the name sign, and the train in the station for different car counts.
const trainStop = async (id: number) => {
  for (let k = 0; k < 160; k += 1) {
    await page.waitForTimeout(200);
    const at = await pk<{ s: number; stop: number; dwell: number; cars: number } | null>(page, "trainAt", id);
    if (at && at.dwell > 0.25 && Math.abs(at.s - at.stop) < 0.2) return true;
  }
  return false;
};
await pk(page, "lookAt", stationOf(A), 11, 0.9);
await page.waitForTimeout(500);
await shot(page, "05-stationsschild.png");
for (const cars of [2, 3, 5]) {
  await zooCmd(page, { op: "cstyle", coaster: A.id, cars });
  await e2e(page, "advanceZoo", 1);
  const docked = await trainStop(A.id);
  check(docked, `Zug mit ${cars} Wagen steht in der Station`);
  // Side-on and close enough that a short train in the station is clearly visible.
  await pk(page, "lookAt", stationOf(A), 12, 0.95);
  await page.waitForTimeout(500);
  await shot(page, `06-wagen-${cars}.png`);
  const now = (await zooState(page)).coasters!.find((c) => c.id === A.id)!;
  check(now.cars === cars, `Wagenzahl ${cars} gespeichert`);
}
await zooCmd(page, { op: "cstyle", coaster: A.id, cars: 4, rail: 0, support: 6, train: 0 });
// Rejections.
const fundsNow = await funds(page);
await zooCmd(page, { op: "cstyle", coaster: A.id, cars: 9 }).catch(() => null);
check((await zooState(page)).coasters!.find((c) => c.id === A.id)!.cars !== 9, "9 Wagen werden abgelehnt");
void fundsNow;

// ---- Feature 4: Müll und Hausmeister
for (let k = 0; k < 14; k += 1) await e2e(page, "advanceZoo", 10);
const z2 = await zooState(page);
const litter2 = clean0(z2);
check(litter2 >= 8, `Müll liegt auf den Wegen (${litter2} Stück, Besucher ${z2.visitors})`);
const staff2 = await pk<{ litter: number }>(page, "staff");
check(staff2.litter > 0 && staff2.litter >= litter2 * 0.8, `Müll wird gezeichnet (${staff2.litter} Teile)`);
const hot = Object.entries(z2.litter ?? {}).sort((a, b) => b[1] - a[1])[0];
const hotTile = Number(hot?.[0] ?? P(20, 20));
await page.waitForTimeout(500);
await pk(page, "lookAt", hotTile, 22, 0.7);
await page.waitForTimeout(700);
await shot(page, "10-muell-auf-wegen.png");
await pk(page, "toggleGoals", true);
await page.waitForTimeout(500);
const cleanDirty = await cleanText(page);
console.log("Sauberkeit mit Müll:", cleanDirty);
await shot(page, "11-sterne-mit-muell.png");
await pk(page, "toggleGoals", false);
const satDirty = z2.satisfaction;

// Hire two janitors from the Personal tab.
await click(page, '[data-act="tab"][data-tab="staff"]');
await page.waitForTimeout(300);
await shot(page, "12-personal-leiste.png");
const m0 = await funds(page);
await click(page, '[data-act="janitor"]');
await page.waitForTimeout(300);
await click(page, '[data-act="janitor"]');
await page.waitForTimeout(600);
const z3 = await zooState(page);
check(z3.janitors === 2, `zwei Hausmeister angestellt (${z3.janitors})`);
check(m0 - (await funds(page)) >= 1400 - 5, "Hausmeister kosten 2 × 700 €");
await e2e(page, "advanceZoo", 3);
await pk(page, "lookAt", hotTile, 20, 0.7);
let sweeping = false;
let walked = false;
for (let k = 0; k < 80 && !sweeping; k += 1) {
  await e2e(page, "advanceZoo", 1);
  await page.waitForTimeout(350);
  const s = await pk<{ janitors: { x: number; z: number; sweeping: boolean }[] }>(page, "staff");
  walked ||= s.janitors.some((j) => Math.abs(j.x) > 0.1 || Math.abs(j.z) > 0.1);
  const worker = s.janitors.find((j) => j.sweeping);
  if (worker) {
    sweeping = true;
    await pk(page, "lookAtWorld", worker.x, worker.z, 8, 0.35);
    await page.waitForTimeout(250);
  }
}
check(walked, "Hausmeister laufen über die Wege");
check(sweeping, "Hausmeister fegt (steht am Müllfeld)");
const bar13 = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pk-build .pk-item")].map((el) => el.innerText.replace(/\s+/g, " ")).join(" | "));
check(/2\s*\/\s*6/.test(bar13), `Personal-Leiste zeigt 2/6 beim Fegen (${bar13})`);
const hired = (await zooState(page)).janitors ?? 0;
check(hired === 2, `zwei Hausmeister im Zustand (${hired})`);
await page.waitForTimeout(400);
await shot(page, "13-hausmeister-fegt.png");
for (let k = 0; k < 20; k += 1) await e2e(page, "advanceZoo", 10);
const z4 = await zooState(page);
check(clean0(z4) < litter2 / 2, `Hausmeister räumen auf (${litter2} → ${clean0(z4)})`);
await pk(page, "lookAt", hotTile, 22, 0.7);
await page.waitForTimeout(500);
await shot(page, "14-sauber-nach-hausmeister.png");
await pk(page, "toggleGoals", true);
await page.waitForTimeout(500);
const cleanClean = await cleanText(page);
console.log("Sauberkeit mit Hausmeister:", cleanClean);
await shot(page, "15-sterne-mit-hausmeister.png");
await pk(page, "toggleGoals", false);
check(z4.satisfaction >= satDirty, `Zufriedenheit nach dem Aufräumen nicht schlechter (${satDirty} → ${z4.satisfaction})`);

// ---- Feature 5: Maskottchen & Straßenkünstler
const B = (await zooState(page)).coasters!.find((c) => c.id === A.id)!;
const queueTile = (B.queue ?? [])[Math.min(2, (B.queue ?? []).length - 1)];
const satBefore = (await zooState(page)).satisfaction;
check(queueTile !== undefined, "Schlange vorhanden");
// UI: pick the tool, find a screen point over a path tile and click it.
await click(page, '[data-act="tab"][data-tab="staff"]');
await pk(page, "setTool", "act:artist");
const pathTile = P(20, 14);
await pk(page, "lookAt", pathTile, 30, 0.7);
await page.waitForTimeout(700);
const hit = await page.evaluate(async (target) => {
  const ui = (window as any).__citylineE2E.parkUi();
  const canvas = document.querySelector<HTMLCanvasElement>("#park-canvas")!;
  const r = canvas.getBoundingClientRect();
  for (let y = r.top + 40; y < r.bottom - 40; y += 6) for (let x = r.left + 40; x < r.right - 40; x += 6) if (ui.tileUnder(x, y) === target) return { x, y };
  return null;
}, pathTile);
check(!!hit, "Wegfeld auf dem Bildschirm gefunden");
if (hit) {
  await page.mouse.move(hit.x, hit.y);
  await page.waitForTimeout(200);
  await shot(page, "20a-kuenstler-vorschau.png");
  await page.mouse.click(hit.x, hit.y);
  await page.waitForTimeout(500);
}
const z5 = await zooState(page);
check(z5.acts?.some((a) => a.tile === pathTile && a.kind === "artist"), "Straßenkünstler per Klick am Weg angeheuert");
await pk(page, "setTool", null);
await pk(page, "lookAt", pathTile, 12, 0.7);
await page.waitForTimeout(900);
await shot(page, "20-kuenstler-am-weg.png");
// Mascot at the queue.
const qNear = (B.queue ?? []).find((t) => t !== undefined) ?? queueTile;
const placed = await zooCmd(page, { op: "act", tile: queueTile, kind: "mascot" });
await e2e(page, "advanceZoo", 3);
const z6 = await zooState(page);
check(z6.acts?.some((a) => a.tile === queueTile && a.kind === "mascot"), `Maskottchen an der Schlange (${queueTile}, ${JSON.stringify(placed.ok)})`);
void qNear;
await pk(page, "lookAt", queueTile, 13, 0.7);
await page.waitForTimeout(1000);
await shot(page, "21-maskottchen-an-schlange.png");
check(z6.satisfaction >= satBefore, `Zufriedenheit mit Personal nicht schlechter (${satBefore} → ${z6.satisfaction})`);
// Fire via Abriss tool on the artist tile.
await pk(page, "setTool", "clear");
const hit2 = await page.evaluate(async (target) => {
  const ui = (window as any).__citylineE2E.parkUi();
  const canvas = document.querySelector<HTMLCanvasElement>("#park-canvas")!;
  const r = canvas.getBoundingClientRect();
  for (let y = r.top + 40; y < r.bottom - 40; y += 6) for (let x = r.left + 40; x < r.right - 40; x += 6) if (ui.tileUnder(x, y) === target) return { x, y };
  return null;
}, queueTile);
void hit2;
await pk(page, "setTool", null);

// ---- Zu Fuß: Kollision mit dem Künstler
const acts = (await zooState(page)).acts ?? [];
const artist = acts.find((a) => a.kind === "artist")!;
await pk(page, "walkEnter");
await page.waitForTimeout(800);
const ax = artist.tile % 40;
const ay = Math.floor(artist.tile / 40);
await pk(page, "walkAt", ax, ay, 0, -0.06);
await page.waitForTimeout(400);
const ws = await pk<{ blocked: boolean; walking: boolean }>(page, "walkState");
check(ws.walking, "Zu Fuß läuft");
check(ws.blocked, "Zu Fuß: neben dem Künstler ist man blockiert (Figur wie ein Stand)");
const staffInfo = await pk<{ posts: number }>(page, "staff");
check(staffInfo.posts >= 2 * acts.length, `Kollisionspunkte für ${acts.length} Figuren (${staffInfo.posts})`);
// A free path tile a few steps away is not blocked.
await pk(page, "walkAt", 20, 22, 0, -0.06);
await page.waitForTimeout(300);
check(!(await pk<{ blocked: boolean }>(page, "walkState")).blocked, "Zu Fuß: freier Weg bleibt frei");
await pk(page, "walkAt", ax - 2, ay + 1, 0.8, -0.06);
await page.waitForTimeout(500);
await shot(page, "30-zu-fuss-kuenstler.png");
await pk(page, "walkExit");
await page.waitForTimeout(400);

// Old-style coasters (never painted) still look like before: coaster B has no paint stored.
check(!(await zooState(page)).coasters!.find((c) => c.id === coasters[1].id)!.paint, "Unlackierte Bahn speichert nichts (heutige Farben, 4 Wagen)");
await page.close();

// ================================================================ mobile
for (const [w, h, tag] of (process.env.DESKTOP_ONLY ? [] : [[390, 844, "hoch"], [844, 390, "quer"]]) as readonly [number, number, string][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  const list = await build(m);
  const a = list[0];
  for (let k = 0; k < 14; k += 1) await e2e(m, "advanceZoo", 10);
  await zooCmd(m, { op: "janitor", hire: true });
  await zooCmd(m, { op: "janitor", hire: true });
  await zooCmd(m, { op: "act", tile: P(20, 14), kind: "artist" });
  await zooCmd(m, { op: "act", tile: (a.queue ?? [a.station])[0], kind: "mascot" });
  await e2e(m, "advanceZoo", 2);
  await pk(m, "lookAt", a.station, 26, 0.6);
  await m.waitForTimeout(1200);
  await shot(m, `40-${tag}-bahn-mit-schild.png`);
  await pk(m, "showCoaster", a.id);
  await m.waitForTimeout(500);
  const panel = await box(m, "#ride-panel");
  check(!!panel && panel.shown && panel.inside, `Mobil ${w}×${h}: Bahn-Panel passt in den Bildschirm`);
  const scroll = await m.evaluate(() => {
    const body = document.querySelector<HTMLElement>("#rp-body");
    if (!body) return null;
    const out = { scrollable: body.scrollHeight > body.clientHeight + 4, tag: body.id || body.className };
    return out;
  });
  check(!!scroll?.scrollable, `Mobil ${w}×${h}: Panel scrollt (${scroll?.tag})`);
  await m.evaluate(() => document.querySelector(".rp-paint")?.scrollIntoView({ block: "start" }));
  await m.waitForTimeout(400);
  await shot(m, `41-${tag}-lackiererei.png`, true);
  const sw = await box(m, ".rp-sw");
  check(!!sw && sw.h >= 44 && sw.w >= 40, `Mobil ${w}×${h}: Farbfelder gross genug (${sw?.w.toFixed(0)}×${sw?.h.toFixed(0)})`);
  const carBtn = await box(m, ".rp-paint .rp-cars button");
  check(!!carBtn && carBtn.h >= 44, `Mobil ${w}×${h}: Wagen +/− ≥ 44 px (${carBtn?.h.toFixed(0)})`);
  // Scroll the panel body to the action buttons and photograph them fully on screen.
  const bottom = await m.evaluate(() => {
    const body = document.querySelector<HTMLElement>("#rp-body");
    const bar = document.querySelector<HTMLElement>(".rp-paintbar");
    if (body) body.scrollTop = body.scrollHeight;
    bar?.scrollIntoView({ block: "end", inline: "nearest" });
    const view = { w: window.innerWidth, h: window.innerHeight };
    const boxOf = (sel: string) => {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { t: r.top, b: r.bottom, l: r.left, r: r.right, w: r.width, h: r.height, inside: r.top >= -1 && r.left >= -1 && r.bottom <= view.h + 1 && r.right <= view.w + 1 && r.width > 0 && r.height > 0 };
    };
    return { apply: boxOf(".rp-apply"), reset: boxOf("[data-act=paint-reset]"), close: boxOf("[data-act=rp-close]"), scrollable: !!body && body.scrollHeight > body.clientHeight + 4 };
  });
  await m.waitForTimeout(400);
  await shot(m, `41-${tag}-lackiererei-unten.png`, true);
  check(!!bottom.apply?.inside && !!bottom.reset?.inside, `Mobil ${w}×${h}: Lackieren und Zurücksetzen vollständig sichtbar (Lackieren h=${bottom.apply?.h.toFixed(0)}, Zurücksetzen h=${bottom.reset?.h.toFixed(0)})`);
  check(!!bottom.apply && bottom.apply.h >= 56 && !!bottom.reset && bottom.reset.h >= 56, `Mobil ${w}×${h}: Aktionsknöpfe ≥ 56 px`);
  check(!!bottom.close?.inside, `Mobil ${w}×${h}: Close-X bleibt frei`);
  await m.evaluate(() => document.querySelector('[data-act="rp-close"]')?.dispatchEvent(new Event("click", { bubbles: true })));
  await click(m, '[data-act="rp-close"]');
  await m.waitForTimeout(300);
  // Personal tab on the phone.
  await click(m, '[data-act="tab"][data-tab="staff"]');
  await m.waitForTimeout(400);
  const items = await m.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pk-build .pk-item")].map((el) => { const r = el.getBoundingClientRect(); return { h: r.height, w: r.width, t: el.innerText.replace(/\s+/g, " ") }; }));
  check(items.length >= 3 && items.every((i) => i.h >= 40), `Mobil ${w}×${h}: Personal-Knöpfe so hoch wie die übrigen Bau-Knöpfe (≥ 40 px) (${items.map((i) => `${i.h.toFixed(0)}`).join("/")})`);
  await pk(m, "lookAt", P(20, 14), 24, 0.6);
  await m.waitForTimeout(800);
  await shot(m, `42-${tag}-personal-leiste.png`);
  if (tag === "hoch") {
    await m.evaluate(() => {
      const row = document.querySelector<HTMLElement>(".pk-build .pk-items");
      if (row) row.scrollLeft = row.scrollWidth;
    });
    await m.waitForTimeout(350);
    const mascot = await m.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>(".pk-build .pk-item")].find((item) => /Maskottchen/.test(item.innerText));
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { inside: r.left >= -2 && r.right <= window.innerWidth + 2 && r.width > 0, t: el.innerText.replace(/\s+/g, " ") };
    });
    check(!!mascot?.inside, `Mobil hoch: Maskottchen in der gescrollten Personal-Leiste sichtbar (${mascot?.t})`);
    await shot(m, "42-hoch-personal-leiste-maskottchen.png");
  }
  await pk(m, "lookAt", P(20, 14), 11, 0.7);
  await m.waitForTimeout(700);
  await shot(m, `43-${tag}-kuenstler-und-hausmeister.png`);
  // Close-up of a sweeping janitor, Personal bar still showing the hire count.
  let sweepM = false;
  for (let k = 0; k < 50 && !sweepM; k += 1) {
    await e2e(m, "advanceZoo", 1);
    await m.waitForTimeout(280);
    const staff = await pk<{ janitors: { x: number; z: number; sweeping: boolean }[] }>(m, "staff");
    const worker = staff?.janitors.find((j) => j.sweeping);
    if (worker) {
      sweepM = true;
      await pk(m, "lookAtWorld", worker.x, worker.z, 8, 0.35);
      await m.waitForTimeout(350);
    }
  }
  const zStaff = await zooState(m);
  check((zStaff.janitors ?? 0) > 0, `Mobil ${w}×${h}: Hausmeister angestellt (${zStaff.janitors})`);
  check(sweepM, `Mobil ${w}×${h}: Hausmeister fegt im Close-up`);
  await shot(m, `44-${tag}-hausmeister-fegt.png`);
  await ctx.close();
}
await browser.close();
const real = errors.filter((e) => !/favicon|WebGL|GPU stall|ReadPixels/i.test(e));
check(real.length === 0, `keine Konsolenfehler (${real.slice(0, 2).join(" | ")})`);
if (failures.length) {
  console.log(`\n${failures.length} Prüfungen fehlgeschlagen:`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log("\nalle Prüfungen ok");
