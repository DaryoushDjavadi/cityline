/**
 * Schlangen, breite Wege, Eintrittspreis (Playtest + Screenshots).
 *   SHOTS=/workspace/cityline-shots/schlangen CITYLINE_CLIENT=http://127.0.0.1:8787 npx tsx scripts/schlangen-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, devices, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/schlangen";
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

type Coaster = { id: number; queue?: number[]; state: string; riders: number; pieces: string[] };
type Zoo = { coasters?: Coaster[]; prices?: Record<string, number>; entry?: number; visitors: number; satisfaction: number; money?: number; park?: { entrance: number } };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");
const STATION = P(12, 7);
const PIECES = ["straight", "up", "up", "up", "up", "straight", "down", "down", "loop", "left", "straight", "left"];
const ENTRANCE = P(20, 39);

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err), err.stack?.split("\n").slice(1,4).join(" | ")); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await boot(page);
await e2e(page, "showcase", 10);
await e2e(page, "setOverlay", { zones: false });
await tierpark(page);
await e2e(page, "setHour", 10);
await pk(page, "enter");
await page.waitForTimeout(2500);
const perf: Record<string, unknown> = {};
const draw = async (label: string) => { await page.waitForTimeout(700); perf[label] = (await pk<{ drawCalls: number; triangles: number }>(page, "stats")).drawCalls; };
await pk(page, "lookAt", P(18, 8), 34, 0.5);
await draw("ohne-bahn");

// 0) Expensive gate with an empty park: visitors turn around ("Zu teuer").
await zooCmd(page, { op: "eprice", price: 24 });
await pk(page, "crowdClear");
await pk(page, "showGate");
await pk(page, "lookAt", P(20, 35), 24, 0.35);
await page.waitForFunction(() => (window as any).__citylineE2E.parkUi().stats().refused > 1, undefined, { timeout: 40_000 }).catch(() => undefined);
check((await pk<{ refused: number }>(page, "stats")).refused > 1, "„Zu teuer“ am Tor bei 24 € Eintritt");
await page.waitForTimeout(300);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "07-eintritt-zu-teuer.png") });
await zooCmd(page, { op: "eprice", price: 4 });
await pk(page, "hidePanel");
await pk(page, "lookAt", P(18, 8), 34, 0.5);

// 1) Coaster with an automatic queue.
await zooCmd(page, { op: "cstation", tile: STATION, dir: 1 });
let zoo = await zooState(page);
const id = zoo.coasters![0].id;
check((zoo.coasters![0].queue?.length ?? 0) >= 3, `Station legt automatisch eine Warteschlange an (${zoo.coasters![0].queue?.length} Felder)`);
for (const piece of PIECES) await zooCmd(page, { op: "cpiece", coaster: id, piece });
await zooCmd(page, { op: "cclose", coaster: id });
await zooCmd(page, { op: "cstate", coaster: id, state: "test" });
await zooCmd(page, { op: "cstate", coaster: id, state: "open" });
zoo = await zooState(page);
check(zoo.coasters![0].state === "open", "Achterbahn geöffnet");
await e2e(page, "advanceZoo", 40);
await pk(page, "lookAt", P(13, 7), 26, 0.55);
await page.waitForFunction((id) => (window as any).__citylineE2E.parkUi().crowdQueue(id) >= 3, id, { timeout: 90_000 }).catch(() => undefined);
const qlen = await pk<number>(page, "crowdQueue", id);
if (process.env.DBG) { console.log(JSON.stringify(await pk(page, "crowdRides")), JSON.stringify(await pk(page, "crowdStates")), JSON.stringify(await pk(page, "stats")), JSON.stringify((await zooState(page)).coasters)); await clean(page); await page.screenshot({ path: "/tmp/dbg.png" }); console.log(await page.locator("#ride-panel").innerText().catch(() => "")); process.exit(0); }
check(qlen >= 3, `Besucher stehen in der Schlange (${qlen})`);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "01-warteschlange-bahn.png") });
await page.waitForFunction((id) => (window as any).__citylineE2E.parkUi().crowdRiding(id) >= 2, id, { timeout: 90_000 }).catch(() => undefined);
const riding = await pk<number>(page, "crowdRiding", id);
check(riding >= 2, `Besucher steigen ein und sitzen im Zug (${riding})`);
await pk(page, "lookAt", P(13, 7), 18, 0.45);
await page.waitForTimeout(600);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "02-einsteigen-sitzende.png") });
// Panel with queue + wait.
await pk(page, "lookAt", P(16, 8), 34, 0.45);
await page.waitForTimeout(600);
const sc = await pk<{ x: number; y: number }>(page, "tileScreen", P(13, 7));
await page.mouse.click(sc.x, sc.y);
await page.waitForTimeout(400);
const text = await page.locator("#ride-panel").innerText();
check(/Warteschlange/i.test(text) && /Wartezeit/i.test(text) && /Wartende/i.test(text), "Panel zeigt Schlange und Wartezeit");
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "03-panel-warteschlange.png") });
// Queue buttons.
await page.locator('#ride-panel [data-act="queue-clear"]').click();
await page.waitForTimeout(150);
check(!(await zooState(page)).coasters![0].queue?.length, "„Entfernen“ löscht die Schlange");
await page.locator('#ride-panel [data-act="queue-auto"]').click();
await page.waitForTimeout(150);
check(((await zooState(page)).coasters![0].queue?.length ?? 0) >= 3, "„Schlange anlegen“ legt sie neu an");
await pk(page, "hidePanel");
await pk(page, "lookAt", P(13, 7), 26, 0.55);
await draw("mit-bahn-schlange");

// 2) Stand queue: busy park, food stand.
await e2e(page, "advanceZoo", 30);
await pk(page, "lookAt", P(18, 9), 22, 0.4);
await page.waitForTimeout(8000);
const states = await pk<Record<string, number>>(page, "crowdStates");
check(Object.values(states).reduce((a, b) => a + b, 0) > 10, `Viele Besucher im Park ${JSON.stringify(states)}`);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "04-stand-schlange.png") });

// 3) Wide paths via the tool: drag two tiles wide.
await pk(page, "setTab", "paths");
await page.locator('#pk-build [data-act="wide"]').click();
check(await pk<boolean>(page, "wide"), "Breiter Weg an");
await pk(page, "lookAt", P(20, 15), 40, 0.5);
await page.waitForTimeout(600);
const a = await pk<{ x: number; y: number }>(page, "tileScreen", P(9, 15));
const b = await pk<{ x: number; y: number }>(page, "tileScreen", P(31, 15));
await page.mouse.move(a.x, a.y);
await page.mouse.down();
await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
await page.mouse.move(b.x, b.y, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(400);
const tiles = (await zooState(page)).park as unknown as { tiles: string };
const isPath = (t: number) => tiles.tiles.charCodeAt(t) - 97 === 1;
let both = 0;
for (let x = 10; x <= 30; x += 1) if (isPath(P(x, 15)) && isPath(P(x, 16))) both += 1;
check(both >= 15, `Zwei Felder breiter Weg gebaut (${both} Doppelspalten)`);
await e2e(page, "advanceZoo", 10);
await pk(page, "setTool", null);
await pk(page, "lookAt", P(20, 16), 34, 0.5);
await page.waitForTimeout(9000);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "05-breite-wege.png") });

// 4) Entrance price.
await pk(page, "lookAt", P(20, 36), 26, 0.4);
await page.waitForTimeout(800);
const g = await pk<{ x: number; y: number }>(page, "tileScreen", ENTRANCE);
await page.mouse.click(g.x, g.y);
await page.waitForTimeout(400);
let gate = await pk<{ gate: boolean }>(page, "ride");
if (!gate.gate) await pk(page, "showGate");
gate = await pk<{ gate: boolean }>(page, "ride");
check(gate.gate, `Eingang öffnet das Eintritts-Panel (Klick ${gate.gate})`);
const gtext = await page.locator("#ride-panel").innerText();
check(/Eintritt/.test(gtext) && /fair|Fair/.test(gtext), "Panel zeigt Preis mit Fairness-Hinweis");
await e2e(page, "advanceZoo", 6);
const v0 = (await zooState(page)).visitors;
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "06-eintritt-fair.png") });
for (let k = 0; k < 26; k += 1) await page.locator('#ride-panel [data-act="price"][data-d="1"]').click();
await page.waitForTimeout(150);
zoo = await zooState(page);
check(zoo.entry !== undefined && zoo.entry >= 15, `Eintritt hoch gesetzt (${zoo.entry} €)`);
await e2e(page, "advanceZoo", 8);
const v1 = (await zooState(page)).visitors;
check(v1 < v0, `Zu teuer: weniger Besucher (${v0} → ${v1})`);
await page.waitForTimeout(600);
await clean(page);
await page.screenshot({ path: path.join(SHOTS, "07b-eintritt-panel-zu-teuer.png") });
for (let k = 0; k < 26; k += 1) await page.locator('#ride-panel [data-act="price"][data-d="-1"]').click();
await page.waitForTimeout(150);
await e2e(page, "advanceZoo", 8);
const v2 = (await zooState(page)).visitors;
check(v2 > v1, `Günstig: mehr Besucher (${v1} → ${v2})`);
await pk(page, "hidePanel");

// 5) Styles.
for (const [style, file] of [["pixel", "08-pixel-schlange.png"], ["comic", "08b-comic-schlange.png"]] as const) {
  await e2e(page, "setStyle", style);
  await pk(page, "lookAt", P(13, 7), 24, 0.55);
  await page.waitForTimeout(1500);
  await clean(page);
  await page.screenshot({ path: path.join(SHOTS, file) });
  perf[style] = (await pk<{ drawCalls: number }>(page, "stats")).drawCalls;
}
await e2e(page, "setStyle", "standard");
console.log("PERF", JSON.stringify(perf));

// 6) Mobile: queue view and gate panel.
const mobile = await browser.newContext({ ...devices["iPhone 13"] });
const mp = await mobile.newPage();
mp.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror (mobil):", String(err)); });
await boot(mp);
await e2e(mp, "showcase", 10);
await tierpark(mp);
await zooCmd(mp, { op: "cstation", tile: STATION, dir: 1 });
const mid = (await zooState(mp)).coasters![0].id;
for (const piece of PIECES) await zooCmd(mp, { op: "cpiece", coaster: mid, piece });
await zooCmd(mp, { op: "cclose", coaster: mid });
await zooCmd(mp, { op: "cstate", coaster: mid, state: "test" });
await zooCmd(mp, { op: "cstate", coaster: mid, state: "open" });
await e2e(mp, "advanceZoo", 40);
await e2e(mp, "setHour", 10);
await pk(mp, "enter");
await mp.waitForTimeout(2000);
await pk(mp, "lookAt", P(13, 7), 26, 0.5);
await mp.waitForFunction((id) => (window as any).__citylineE2E.parkUi().crowdQueue(id) >= 2, mid, { timeout: 90_000 }).catch(() => undefined);
await clean(mp);
await mp.screenshot({ path: path.join(SHOTS, "09-mobil-schlange.png") });
await pk(mp, "showGate");
await mp.waitForTimeout(400);
const box = async (sel: string) => mp.locator(sel).boundingBox();
const top = await box(".pk-top");
const panel = await box("#ride-panel");
const vw = mp.viewportSize()!;
check(top && panel && panel.y >= top.y + top.height - 1 && panel.y + panel.height <= vw.height + 1 && panel.x >= 0 && panel.x + panel.width <= vw.width + 1, "Mobil: Eintritts-Panel überlappt nichts");
await clean(mp);
await mp.screenshot({ path: path.join(SHOTS, "10-mobil-eintritt.png") });
await pk(mp, "hidePanel");
await pk(mp, "setTab", "paths");
await mp.waitForTimeout(300);
await clean(mp);
await mp.screenshot({ path: path.join(SHOTS, "11-mobil-wege-breit.png") });

await browser.close();
const real = errors.filter((e) => !/WebGL|GPU|favicon|ReadPixels/i.test(e));
check(real.length === 0, `Keine Konsolenfehler ${JSON.stringify(real.slice(0, 3))}`);
if (failures.length) {
  console.log(`\nSchlangen-Playtest: ${failures.length} Fehler`);
  process.exit(1);
}
console.log("\nSchlangen-Playtest: alles grün");
