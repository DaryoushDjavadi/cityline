/**
 * Zu Fuß / Ego-Ansicht (Playtest + Screenshots), Stadt und Erlebnispark, Desktop und Mobile:
 * Knopf, Steuerung, Kollision, HUD, Panels per Klick, Hinweistafel, Nacht, Draw-Calls.
 *   SHOTS=/workspace/cityline-shots/egoperspektive npx tsx scripts/ego-shots.mts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/egoperspektive";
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
const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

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
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ funds: number }>(page, "apply", { type: "zoo", zoo });

/** A Tierpark service at the end of a short road (the park itself is built by tierpark()). */
async function parkCity(page: Page): Promise<void> {
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  const spot = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  await e2e(page, "apply", { type: "road", cells: [await idx(spot.x, spot.y + 3), await idx(spot.x + 1, spot.y + 3), await idx(spot.x + 2, spot.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(spot.x + 1, spot.y + 1), kind: 20 });
}
async function waitPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await e2e(page, "advanceZoo", 1);
    const ready = await page.evaluate(() => Boolean((window as unknown as { __citylineE2E: { zoo(): { park?: unknown } | null } }).__citylineE2E.zoo()?.park));
    if (ready) return;
    await wait(page, 200);
  }
  throw new Error("Tierpark nicht bereit");
}

async function tierpark(page: Page): Promise<void> {
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await waitPark(page);
  const paths = [line(20, 4, 20, 36), line(5, 20, 35, 20), line(8, 8, 32, 8)];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    for (const cells of paths) await zooCmd(page, { op: "pbuild", kind: "path", cells });
    const code = await page.evaluate(() => {
      const tiles = (window as unknown as { __citylineE2E: { zoo(): { park?: { tiles: string } } | null } }).__citylineE2E.zoo()?.park?.tiles;
      return tiles ? tiles.charCodeAt(8 * 40 + 20) - 97 : -1;
    });
    if (code === 1) break;
    console.log(`warn: Wege noch nicht gebaut (Feld 20,8 = ${code}), Versuch ${attempt + 1}`);
    await wait(page, 400);
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    for (const [kind, cell] of [["wald", P(21, 33)], ["savanne", P(15, 26)], ["wiese", P(21, 14)]] as [string, number][]) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
    const habitats = await page.evaluate(() => (window as unknown as { __citylineE2E: { zoo(): { habitats: unknown[] } | null } }).__citylineE2E.zoo()?.habitats.length ?? 0);
    if (habitats >= 3) break;
    console.log(`warn: Gehege noch nicht gebaut (${habitats}), Versuch ${attempt + 1}`);
    await wait(page, 1000);
  }
  for (const [kind, cells] of [["food", [P(19, 31)]], ["bench", [P(19, 24), P(21, 24)]], ["tree", [P(7, 23), P(28, 16), P(35, 26), P(6, 3), P(29, 2)]], ["flowers", [P(18, 38), P(19, 12)]], ["toilet", [P(23, 21)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  const buy = (cell: number, species: string) => zooCmd(page, { op: "buy", cell, species, origin: "breeder" });
  const buys: unknown[] = [];
  for (const s of ["monkey", "redpanda"]) buys.push(await buy(P(21, 33), s));
  for (const s of ["giraffe", "zebra"]) buys.push(await buy(P(15, 26), s));
  await e2e(page, "advanceZoo", 30);
  await page.waitForFunction(() => { const z = (window as unknown as { __citylineE2E: { zoo(): { animals?: unknown[] } | null } }).__citylineE2E.zoo(); return Boolean(z && (z.animals?.length ?? 0) >= 4); }, undefined, { timeout: 15_000 }).catch(async () => console.log("warn: Tierpark-Zustand noch nicht synchron", JSON.stringify(await page.evaluate(() => { const z = (window as unknown as { __citylineE2E: { zoo(): { animals: unknown[]; habitats: unknown[] } | null } }).__citylineE2E.zoo(); return z && { a: z.animals.length, h: z.habitats.length }; })), JSON.stringify(buys)));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 });
  await wait(page, 1500);
 
}

type WS = { active: boolean; x: number; z: number; y: number; yaw: number; pitch: number; locked: boolean; blocked: boolean; walking?: boolean; onRoad: boolean; beside: number };
const cityWalk = (page: Page) => e2e<WS>(page, "walkState");
const parkWalk = (page: Page) => pk<WS>(page, "walkState");
const hold = async (page: Page, key: string, ms: number) => { await page.keyboard.down(key); await wait(page, ms); await page.keyboard.up(key); await wait(page, 120); };
const dist = (a: WS, b: WS) => Math.hypot(a.x - b.x, a.z - b.z);
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __cityline: { drawCalls: number; triangles: number } }).__cityline);
const parkCalls = async (page: Page) => (await pk<{ drawCalls: number; triangles?: number }>(page, "stats")) ;
/** Mean brightness 0..1 of a screenshot. */
async function luminance(page: Page): Promise<number> {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 160; c.height = 100;
    const g = c.getContext("2d")!;
    g.drawImage(img, 0, 0, 160, 100);
    const d = g.getImageData(0, 0, 160, 100).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
    return sum / (d.length / 4);
  }, png);
}
const shot = async (p: Page, name: string) => { await clean(p); await p.screenshot({ path: path.join(SHOTS, name) }); };
const inScreen = (page: Page, sel: string) => page.evaluate((s) => {
  const el = document.querySelector<HTMLElement>(s);
  if (!el) return { ok: false, why: "fehlt" };
  const b = el.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  const cs = getComputedStyle(el);
  const visible = cs.display !== "none" && cs.visibility !== "hidden" && b.width > 0;
  return { ok: visible && b.left >= -0.5 && b.top >= -0.5 && b.right <= vw + 0.5 && b.bottom <= vh + 0.5, w: Math.round(b.width), h: Math.round(b.height), why: visible ? "außerhalb" : "unsichtbar" };
}, sel);

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

if (!process.env.MOBILE_ONLY) {
// ================================================================ desktop
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
let a: WS;
let b: WS;
await boot(page);
await parkCity(page);
await clean(page);
// ================================================================ park
await tierpark(page);
check((await page.locator(".pk-walkbtn").count()) === 1 && (await page.locator(".pk-walkbtn").isVisible()), "Park: Knopf „Zu Fuß“ in der Leiste");
check((await page.locator(".pk-fbbtn").count()) === 1, "Park: Knopf „Feedback“ bleibt");
const board = await pk<{ tile: number; x: number; z: number } | null>(page, "boardAt");
check(!!board, "Park: Hinweistafel steht im Park");
// The board's tile is reserved: nothing can be built on it and clearing it does nothing.
{
  const tileCode = async (t: number) => (await e2e<{ park: { tiles: string } }>(page, "zoo")).park.tiles.charCodeAt(t);
  const grass = await tileCode(P(2, 2));
  for (const kind of ["path", "toilet", "tree", "bench", "flowers", "food"]) await zooCmd(page, { op: "pbuild", kind, cells: [board!.tile] });
  await zooCmd(page, { op: "pclear", cells: [board!.tile] });
  check((await tileCode(board!.tile)) === grass && (await pk<{ tile: number } | null>(page, "boardAt"))?.tile === board!.tile, "Park: Tafel-Feld ist reserviert (nichts baubar, Abriss ändert nichts)");
}
await pk(page, "lookAt", board!.tile, 22, 0.35);
await wait(page, 600);
await shot(page, "07-hinweistafel-3d.png");
const parkOverview = await parkCalls(page);
// Click the 3D board in the normal view.
await pk(page, "lookAt", board!.tile, 22, 0.9);
await page.locator(".pk-walkbtn").click();
await wait(page, 600);
let p = await parkWalk(page);
check(p.active && p.walking, "Park: Zu Fuß aktiv, Kamera in Augenhöhe");
check(p.y > 1.2 && p.y < 2.4, `Park: Augenhöhe (${p.y.toFixed(2)})`);
check(await page.evaluate(() => document.body.dataset.walk === "on"), "Park: Oberfläche im Gehmodus");
check(!(await page.locator(".pk-top").isVisible()), "Park: obere Leiste ausgeblendet");
check(await page.locator("#walk-hud-park .walk-exit").isVisible(), "Park: Beenden-Knopf sichtbar");
check((await page.evaluate(() => { const w = document.querySelector(".walking"); if (!w) return null; const el = document.createElement("div"); el.className = "pk-think"; w.append(el); const d = getComputedStyle(el).display; el.remove(); return d; })) === "none", "Park: Gedankenblasen beim Gehen ausgeblendet");
// Walk along the main path.
await pk(page, "walkAt", 20, 8, Math.PI, -0.05);
await wait(page, 400);
a = await parkWalk(page);
await hold(page, "w", 2000);
b = await parkWalk(page);
check(!b.blocked && dist(a, b) > 5 && Math.abs(b.x - a.x) < 1.6, `Park: den Weg entlang (${dist(a, b).toFixed(1)} Einheiten)`);
await shot(page, "02-park-weg.png");
const walkPark = await parkCalls(page);
// Habitat fence blocks.
await pk(page, "walkAt", 20, 33, -Math.PI / 2, -0.12);
await wait(page, 400);
a = await parkWalk(page);
await hold(page, "w", 2000);
b = await parkWalk(page);
check(!b.blocked && dist(a, b) < 2, `Park: Gehege hält auf (${dist(a, b).toFixed(1)} Einheiten)`);
// Click the habitat in the middle of the screen → panel.
check(await pk(page, "walkPickCenter"), "Park: Gehege per Klick öffnen");
await wait(page, 500);
check(await page.locator("#zoo-panel").isVisible(), "Park: Gehege-Panel offen");
await shot(page, "03b-gehege-panel.png");
await page.evaluate(() => document.querySelector<HTMLElement>("#zoo-close")!.click());
await pk(page, "walkAt", 20, 29, -2.9, -0.1);
await wait(page, 500);
await shot(page, "03-gehege-nah.png");
await pk(page, "hidePanel");
// Stand.
await pk(page, "walkAt", 20, 31, Math.PI / 2, -0.1);
await wait(page, 300);
check(await pk(page, "walkPickCenter"), "Park: Stand per Klick öffnen");
await wait(page, 400);
await shot(page, "05-stand-panel.png");
await pk(page, "hidePanel");
// Notice board: face it from a path in front (by+2 is outside the park at the south gate).
const bx = board!.tile % 40, by = Math.floor(board!.tile / 40);
for (const [dx, dy] of [[-2, 0], [-1, 0], [0, -2], [0, -1], [2, 0], [1, 0], [-2, -1], [-2, 1], [0, 1], [2, -1]]) {
  const tx = bx + dx, ty = by + dy;
  if (tx < 0 || ty < 0 || tx >= 40 || ty >= 40) continue;
  await pk(page, "walkAt", tx, ty, Math.atan2(tx - bx, ty - by), 0.0);
  await wait(page, 200);
  const here = await parkWalk(page);
  if (!here.blocked) break;
}
await wait(page, 200);
check(await pk(page, "walkPickCenter"), "Park: Hinweistafel besuchen (Klick öffnet Feedback-Tafel)");
await wait(page, 500);
check(await page.locator("#pk-fb").isVisible(), "Park: Feedback-Tafel offen");
await shot(page, "06-tafel-zu-fuss.png");
const toiletText = await page.locator("#pk-fb").innerText();
check(toiletText.length > 50, "Tafel hat Kommentare");
{
  const gos = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#pk-fb .fb-c")].filter((c) => /Toilette/i.test(c.textContent ?? "")).map((c) => c.querySelector(".fb-go")?.textContent?.trim() ?? ""));
  console.log("Toiletten-Kommentare:", JSON.stringify(gos));
  check(gos.length > 0 && gos.every((g) => g === "Zeigen: Toilette"), `Park: Toiletten-Kommentare zeigen auf die Toilette (${gos.join(" | ")})`);
}
await pk(page, "toggleBoard", false);
// (The park scene has no day/night cycle: the light is constant, so there is no park night.)
await pk(page, "walkAt", 20, 12, Math.PI, -0.05);
// Escape returns to the previous park camera.
await page.keyboard.press("Escape");
await wait(page, 500);
check(!(await parkWalk(page)).active && !(await parkWalk(page)).walking, "Park: Esc beendet, Parkkamera zurück");
check(await page.locator(".pk-top").isVisible(), "Park: Leiste wieder da");
const back = await parkCalls(page);
console.log(`Draw-Calls Park: normal ${parkOverview.drawCalls} · zu Fuß ${walkPark.drawCalls} · danach ${back.drawCalls}`);
check(walkPark.drawCalls <= parkOverview.drawCalls * 1.3 + 40, "Park: Draw-Calls zu Fuß nicht höher");
// Board click without walking.
await pk(page, "lookAt", board!.tile, 18, 1.0);
await wait(page, 800);
// Exit button in park.
await page.locator(".pk-walkbtn").click();
await wait(page, 300);
check((await parkWalk(page)).active, "Park: erneut Zu Fuß");
await page.evaluate(() => document.querySelector<HTMLElement>("#walk-hud-park .walk-exit")!.click());
await wait(page, 300);
check(!(await parkWalk(page)).active, "Park: Beenden-Knopf beendet");
// ================================================================ city (real houses: the look showcase)
await pk(page, "leave");
await e2e(page, "showcase", 9);
await wait(page, 1500);
await clean(page);
const overview = await calls(page);
check(await page.locator("#toggle-walk").isVisible(), "Stadt: Knopf „Zu Fuß“ sichtbar");
await page.locator("#toggle-walk").click();
await wait(page, 700);
a = await cityWalk(page);
check(a.active, "Stadt: Zu Fuß aktiv");
check(a.onRoad && a.beside >= 1 && !a.blocked, `Stadt: Start auf einer Straße zwischen Häusern, nicht in einem Gebäude (Nachbarfelder mit Gebäuden: ${a.beside})`);
check(await page.evaluate(() => document.body.dataset.walk === "on"), "Stadt: Oberfläche im Gehmodus");
check(!(await page.locator("#topbar").isVisible().catch(() => false)), "Stadt: Leiste ausgeblendet");
check(await page.evaluate(() => !document.elementsFromPoint(window.innerWidth / 2, window.innerHeight - 22).some((e) => e.tagName === "FOOTER")), "Stadt: kein dunkler Balken unten (Fußzeile aus)");
check(await page.locator("#walk-hud-city .walk-exit").isVisible(), "Stadt: Beenden-Knopf sichtbar");
check((await page.locator("#toggle-walk").getAttribute("aria-pressed")) === "true", "Stadt: Knopf-Zustand gedrückt");
await wait(page, 300);
await shot(page, "01-stadt-strasse.png");
const walkCity = await calls(page);
// Along the street.
const w0 = await cityWalk(page);
await hold(page, "w", 1000);
const w1 = await cityWalk(page);
check(dist(w0, w1) > 4 && dist(w0, w1) < 9 && !w1.blocked, `Stadt: W geht vorwärts (${dist(w0, w1).toFixed(1)} Einheiten in 1 s)`);
const c0 = await cityWalk(page);
await hold(page, "s", 500);
check(dist(c0, await cityWalk(page)) > 1.5, "Stadt: S geht zurück");
const yawA = (await cityWalk(page)).yaw;
await hold(page, "ArrowLeft", 400);
check(Math.abs((await cityWalk(page)).yaw - yawA) > 0.3, "Stadt: Pfeil links dreht");
// Close to a facade: windows, door, roof overhang; the wall stops us.
const fac = await e2e<{ x: number; z: number } | null>(page, "walkFacade");
check(!!fac, "Stadt: ein Haus mit Straßenseite gefunden");
await wait(page, 500);
await shot(page, "02-stadt-fassade.png");
a = await cityWalk(page);
await hold(page, "w", 2500);
const wall = await cityWalk(page);
const toWall = Math.hypot(fac!.x - wall.x, fac!.z - wall.z);
check(!wall.blocked && dist(a, wall) < 6.5 && toWall > 2.2, `Stadt: Hauswand hält auf (Weg ${dist(a, wall).toFixed(1)}, Abstand zur Hausmitte ${toWall.toFixed(1)}, nicht blockiert)`);
// Slide along the wall.
await e2e(page, "walkFacade");
{
  const s0 = await cityWalk(page);
  await page.keyboard.down("a");
  await page.keyboard.down("w");
  await wait(page, 1200);
  await page.keyboard.up("w");
  await page.keyboard.up("a");
  const s1 = await cityWalk(page);
  check(!s1.blocked && dist(s0, s1) > 1.5, "Stadt: an der Wand entlang gleiten");
}
// Props sit on the terrain (trees, stones).
const ground = await e2e<{ trees: number; stones: number; count: number }>(page, "groundError");
console.log(`Bodenabstand Bäume/Steine: ${ground.trees.toFixed(3)} / ${ground.stones.toFixed(3)} (${ground.count} Teile)`);
check(ground.count > 20 && ground.trees < 0.05 && ground.stones < 0.05, "Stadt: Bäume und Steine stehen auf dem Gelände");
// Mouse look.
const yaw0 = (await cityWalk(page)).yaw;
const canvas = (await page.locator("#view").boundingBox())!;
await page.mouse.move(canvas.x + 640, canvas.y + 400);
await page.mouse.down();
await page.mouse.move(canvas.x + 760, canvas.y + 410, { steps: 6 });
await page.mouse.up();
await wait(page, 200);
const look = await cityWalk(page);
check(Math.abs(look.yaw - yaw0) > 0.1 || look.locked, "Stadt: Maus dreht den Blick");
// Water + map edge.
const coast = await e2e<{ x: number; y: number } | null>(page, "findCoast");
if (coast) {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    await e2e(page, "walkAt", coast.x, coast.y, yaw, 0);
    await hold(page, "w", 1800);
    if ((await cityWalk(page)).blocked) { check(false, "Stadt: Küste: in Wasser/Hindernis gelaufen"); break; }
  }
  check(!(await cityWalk(page)).blocked, "Stadt: an der Küste nicht ins Wasser gelaufen");
}
const rim = await page.evaluate(() => {
  const E = (window as unknown as { __citylineE2E: E2E }).__citylineE2E;
  for (let k = 8; k < 56; k += 1) {
    if (!E.walkBlockedAt(2, k)) return { x: 2, y: k, yaw: Math.PI / 2 };
    if (!E.walkBlockedAt(61, k)) return { x: 61, y: k, yaw: -Math.PI / 2 };
    if (!E.walkBlockedAt(k, 2)) return { x: k, y: 2, yaw: 0 };
    if (!E.walkBlockedAt(k, 61)) return { x: k, y: 61, yaw: Math.PI };
  }
  return null;
});
if (rim) { await e2e(page, "walkAt", rim.x, rim.y, rim.yaw, 0); await hold(page, "w", 3500); } else console.log("kein Land am Kartenrand auf dieser Karte (siehe walk-tests)");
const edge = await cityWalk(page);
check(!edge.blocked && Math.abs(edge.x) < 320 && Math.abs(edge.z) < 320, "Stadt: Kartenrand hält auf");
// Exit with Escape: previous camera and UI come back.
await page.keyboard.press("Escape");
await wait(page, 500);
check(!(await cityWalk(page)).active, "Stadt: Esc beendet Zu Fuß");
check(await page.locator("#topbar").isVisible(), "Stadt: Leiste wieder da");
check(await page.evaluate(() => document.body.dataset.walk !== "on"), "Stadt: Gehmodus aus");
check((await calls(page)).drawCalls > 0, "Stadt: Kamera zurück, Bild läuft");
await page.locator("#toggle-walk").click();
await wait(page, 300);
check((await cityWalk(page)).active, "Stadt: erneut Zu Fuß");
await page.evaluate(() => document.querySelector<HTMLElement>("#walk-hud-city .walk-exit")!.click());
await wait(page, 300);
check(!(await cityWalk(page)).active, "Stadt: Beenden-Knopf beendet");
console.log(`Draw-Calls Stadt: Übersicht ${overview.drawCalls} · zu Fuß ${walkCity.drawCalls} (Dreiecke ${overview.triangles} → ${walkCity.triangles})`);
check(walkCity.drawCalls <= overview.drawCalls * 1.3 + 40, "Stadt: Draw-Calls zu Fuß nicht höher als in der Übersicht");
// Night, city.
await page.locator("#toggle-walk").click();
await wait(page, 300);
await e2e(page, "walkFacade");
await e2e(page, "setHour", 12);
await wait(page, 1200);
const dayL = await luminance(page);
await e2e(page, "setHour", 22);
await wait(page, 1800);
const nightL = await luminance(page);
console.log(`Helligkeit Stadt: Tag ${dayL.toFixed(3)} · Nacht ${nightL.toFixed(3)}`);
check(nightL > dayL * 0.4, "Stadt: Nacht nur leicht dunkler (nicht schwarz)");
await shot(page, "04-nacht-stadt.png");
await page.keyboard.press("Escape");
await wait(page, 300);
await page.close();
}

// ================================================================ mobile
const sessions = new WeakMap<Page, Awaited<ReturnType<BrowserContext["newCDPSession"]>>>();
async function touch(ctx: BrowserContext, p: Page, type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number, id = 1) {
  let s = sessions.get(p);
  if (!s) { s = await ctx.newCDPSession(p); sessions.set(p, s); }
  await s.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x!, y: y!, id }] });
}
/** Screenshot while a finger is down: Playwright's own screenshot would cancel the touch, so ask the page directly. */
async function cdpShot(ctx: BrowserContext, p: Page, name: string) {
  let s = sessions.get(p);
  if (!s) { s = await ctx.newCDPSession(p); sessions.set(p, s); }
  const { data } = await s.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  writeFileSync(path.join(SHOTS, name), Buffer.from(data, "base64"));
}
for (const [w, h] of [[390, 844], [844, 390]] as const) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(m);
  await parkCity(m);
  await clean(m);
  const tag = `${w}x${h}`;
  // park
  await tierpark(m);
  await wait(m, 1200);
  const pb = await inScreen(m, ".pk-walkbtn");
  check(pb.ok && (pb.h ?? 0) >= 32 && (pb.w ?? 0) >= 32, `Mobil ${tag}: Park-Knopf „Zu Fuß“ im Bild (${pb.w}×${pb.h})`);
  await m.locator(".pk-walkbtn").tap();
  await wait(m, 500);
  check((await parkWalk(m)).active, `Mobil ${tag}: Park Zu Fuß aktiv`);
  await pk(m, "walkAt", 20, 12, Math.PI, -0.05);
  await wait(m, 400);
  const pst = (await m.locator("#walk-hud-park .walk-stick").boundingBox())!;
  const px = pst.x + pst.width / 2, py = pst.y + pst.height / 2;
  const q0 = await parkWalk(m);
  await touch(ctx, m, "touchStart", px, py);
  for (let k = 1; k <= 8; k += 1) await touch(ctx, m, "touchMove", px, py - k * 5);
  await wait(m, 1200);
  const q1 = await parkWalk(m);
  check(dist(q0, q1) > 1.5 && !q1.blocked, `Mobil ${tag}: Park Steuerknüppel (${dist(q0, q1).toFixed(1)} Einheiten)`);
  if (w < h) await cdpShot(ctx, m, "05-mobil-joystick-park.png");
  await touch(ctx, m, "touchEnd");
  // tap a habitat
  await pk(m, "walkAt", 20, 33, -Math.PI / 2, -0.12);
  await wait(m, 400);
  const cv = (await m.locator("#park-canvas").boundingBox())!;
  await m.touchscreen.tap(cv.x + cv.width / 2, cv.y + cv.height / 2);
  await wait(m, 600);
  const panelVisible = await m.evaluate(() => { const e = document.querySelector<HTMLElement>("#zoo-panel"); return !!e && !e.hidden && e.getBoundingClientRect().height > 40; });
  check(panelVisible, `Mobil ${tag}: Tippen auf Gehege öffnet das Panel`);
  check(!(await inScreen(m, "#walk-hud-park .walk-stick")).ok, `Mobil ${tag}: Steuerknüppel weicht dem Panel`);
  if (w < h) await m.screenshot({ path: path.join(SHOTS, "05-mobil-gehege-panel.png") });
  await pk(m, "walkExit");
  await pk(m, "leave");
  await e2e(m, "showcase", 9);
  await wait(m, 1500);
  await clean(m);
  const btn = await inScreen(m, "#toggle-walk");
  check(btn.ok && (btn.h ?? 0) >= 32, `Mobil ${tag}: Knopf „Zu Fuß“ im Bild und groß genug (${btn.w}×${btn.h})`);
  // Tap the dock button (the dock may need the more-menu: use dispatch click if hidden).
  await m.locator("#toggle-walk").tap();
  await wait(m, 500);
  check((await cityWalk(m)).active, `Mobil ${tag}: Stadt Zu Fuß aktiv`);
  await wait(m, 500);
  const ms = await cityWalk(m);
  check(ms.onRoad && ms.beside >= 1 && !ms.blocked, `Mobil ${tag}: Start auf einer Straße zwischen Häusern`);
  const ex = await inScreen(m, "#walk-hud-city .walk-exit");
  check(ex.ok && (ex.h ?? 0) >= 40, `Mobil ${tag}: Beenden-Knopf im Bild (${ex.w}×${ex.h})`);
  const st = await inScreen(m, "#walk-hud-city .walk-stick");
  check(st.ok && (st.w ?? 0) >= 100, `Mobil ${tag}: Steuerknüppel im Bild (${st.w}×${st.h})`);
  const box = (await m.locator("#walk-hud-city .walk-stick").boundingBox())!;
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const s0 = await cityWalk(m);
  await touch(ctx, m, "touchStart", cx, cy);
  for (let k = 1; k <= 8; k += 1) await touch(ctx, m, "touchMove", cx, cy - k * 5);
  await wait(m, 1000);
  const s1 = await cityWalk(m);
  check(dist(s0, s1) > 2 && !s1.blocked, `Mobil ${tag}: Steuerknüppel bewegt (${dist(s0, s1).toFixed(1)} Einheiten)`);
  if (w < h) await cdpShot(ctx, m, "05-mobil-joystick-stadt.png");
  await touch(ctx, m, "touchEnd");
  await wait(m, 300);
  const s2 = await cityWalk(m);
  await wait(m, 500);
  check(dist(s2, await cityWalk(m)) < 0.3, `Mobil ${tag}: Loslassen hält an`);
  // drag to look
  const y0 = (await cityWalk(m)).yaw;
  await touch(ctx, m, "touchStart", w * 0.7, h * 0.4, 2);
  for (let k = 1; k <= 8; k += 1) await touch(ctx, m, "touchMove", w * 0.7 + k * 14, h * 0.4, 2);
  await touch(ctx, m, "touchEnd");
  await wait(m, 200);
  check(Math.abs((await cityWalk(m)).yaw - y0) > 0.1, `Mobil ${tag}: Wischen dreht den Blick`);
  const xb = (await m.locator("#walk-hud-city .walk-exit").boundingBox())!;
  await touch(ctx, m, "touchStart", xb.x + xb.width / 2, xb.y + xb.height / 2, 3);
  await wait(m, 90);
  await touch(ctx, m, "touchEnd");
  await wait(m, 300);
  check(!(await cityWalk(m)).active, `Mobil ${tag}: Beenden per Tippen`);
  // facade close-up and night on the phone
  await m.locator("#toggle-walk").tap();
  await wait(m, 500);
  await e2e(m, "walkFacade");
  await wait(m, 500);
  if (w < h) await cdpShot(ctx, m, "05-mobil-stadt-fassade.png");
  await e2e(m, "setHour", 22);
  await wait(m, 1500);
  if (w < h) await cdpShot(ctx, m, "05-mobil-stadt-nacht.png");
  await e2e(m, "setHour", 9);
  await e2e(m, "walkExit");
  await ctx.close();
}

check(errors.filter((e) => !/WebGL|GPU|pointer lock|Pointer lock/i.test(e)).length === 0, `Keine Konsolenfehler (${errors.slice(0, 3).join(" | ")})`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} Fehler:`); for (const f of failures) console.log(" -", f); process.exit(1); }
console.log("\nEgo-Playtest ok");
