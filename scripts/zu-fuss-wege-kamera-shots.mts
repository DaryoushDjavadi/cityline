/**
 * Zu Fuß nur auf Wegen im Erlebnispark, und Mitfahren aus dem Gehmodus ohne Kameraruckeln.
 * Desktop sowie Handy hoch (390×844) und quer (844×390). Stadt-Walk unverändert.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/zu-fuss-wege-kamera npx tsx scripts/zu-fuss-wege-kamera-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/zu-fuss-wege-kamera";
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
type WS = { active: boolean; x: number; z: number; y: number; yaw: number; pitch: number; locked: boolean; blocked: boolean; walking: boolean; tile: number; code: number };
const parkWalk = (page: Page) => pk<WS>(page, "walkState");
const hold = async (page: Page, key: string, ms: number) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await page.waitForTimeout(120); };
const HALF = 40;
const tileOf = (x: number, z: number) => {
  const tx = Math.floor((x + HALF) / 2);
  const ty = Math.floor((z + HALF) / 2);
  return { tx, ty, tile: ty * 40 + tx };
};
const codeAt = async (page: Page, x: number, z: number) => {
  const { tile } = tileOf(x, z);
  return page.evaluate(async (t) => {
    const zoo = (window as unknown as { __citylineE2E: { zoo(): { park?: { tiles: string } } | null } }).__citylineE2E.zoo();
    const raw = zoo?.park?.tiles.charCodeAt(t) ?? 0;
    // Stored codes are 'a' + TILE; occupancy may mark a queue as path even if the string is grass.
    return raw - 97;
  }, tile);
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
const shot = async (page: Page, name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };

type Coaster = { id: number; name: string; station: number; dir: number; pieces: string[]; state: string; queue?: number[] };
const zooState = (page: Page) => e2e<{ coasters?: Coaster[]; park?: { tiles: string } }>(page, "zoo");

async function tierpark(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await e2e(page, "advanceZoo", 1);
    const ready = await page.evaluate(() => Boolean((window as unknown as { __citylineE2E: { zoo(): { park?: unknown } | null } }).__citylineE2E.zoo()?.park));
    if (ready) break;
    await page.waitForTimeout(200);
  }
  const paths = [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)];
  for (let attempt = 0; attempt < 5; attempt += 1) {
    for (const cells of paths) await zooCmd(page, { op: "pbuild", kind: "path", cells });
    const code = await page.evaluate(() => {
      const tiles = (window as unknown as { __citylineE2E: { zoo(): { park?: { tiles: string } } | null } }).__citylineE2E.zoo()?.park?.tiles;
      return tiles ? tiles.charCodeAt(16 * 40 + 20) - 97 : -1;
    });
    if (code === 1) break;
    console.log(`warn: Wege noch nicht gebaut (Feld 20,16 = ${code}), Versuch ${attempt + 1}`);
    await page.waitForTimeout(400);
  }
  for (const [kind, cell] of [["savanne", P(15, 33)], ["wald", P(21, 33)], ["wiese", P(9, 21)]] as [string, number][]) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31)]], ["flowers", [P(19, 16), P(18, 20)]], ["tree", [P(7, 23)]], ["bench", [P(19, 24)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  for (const s of ["giraffe", "zebra"]) await zooCmd(page, { op: "buy", cell: P(15, 33), species: s, origin: "breeder" });
  await e2e(page, "advanceZoo", 8);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(800);
}

async function placeRide(page: Page): Promise<Coaster> {
  const found = await page.evaluate(() => {
    const ui = (window as unknown as { __citylineE2E: { parkUi(): { blueprintFit: (name: string, tile: number) => { problem?: string; dir: number } }; zoo(): { coasters?: { station: number }[] } } }).__citylineE2E;
    const used = new Set(ui.zoo().coasters?.map((c) => c.station) ?? []);
    for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
      const fit = ui.parkUi().blueprintFit("looping", y * 40 + x);
      if (!fit.problem && !used.has(y * 40 + x)) return { tile: y * 40 + x, dir: fit.dir };
    }
    return null;
  });
  if (!found) throw new Error("keine Stelle für den Looping-Blitz");
  await zooCmd(page, { op: "cblueprint", bp: "looping", tile: found.tile, dir: found.dir });
  const list = (await zooState(page)).coasters ?? [];
  const ride = list[list.length - 1];
  await zooCmd(page, { op: "cstate", coaster: ride.id, state: "open" });
  await e2e(page, "advanceZoo", 4);
  await page.waitForTimeout(800);
  return ride;
}

async function boardRide(page: Page, id: number): Promise<boolean> {
  for (let k = 0; k < 25; k += 1) {
    if (await pk<boolean>(page, "startRide", id)) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

const sampleRide = (page: Page, ms: number) => page.evaluate((ms) => new Promise<{ n: number; jump: number; walkOn: number; yMin: number; yMax: number; preset: number }>((resolve) => {
  const ui = (window as unknown as { __citylineE2E: { parkUi(): { rideCam: () => { x: number; y: number; z: number; preset: number } | null; walkState: () => { active: boolean; walking: boolean } } } }).__citylineE2E.parkUi();
  const out = { n: 0, jump: 0, walkOn: 0, yMin: 1e9, yMax: -1e9, preset: -1 };
  let last: { x: number; y: number; z: number } | null = null;
  const t0 = performance.now();
  const tick = () => {
    const c = ui.rideCam();
    const w = ui.walkState();
    if (w.active || w.walking) out.walkOn += 1;
    if (c) {
      out.n += 1;
      out.preset = c.preset;
      out.yMin = Math.min(out.yMin, c.y);
      out.yMax = Math.max(out.yMax, c.y);
      if (last) out.jump = Math.max(out.jump, Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z));
      last = c;
    }
    if (performance.now() - t0 < ms) requestAnimationFrame(tick);
    else resolve(out);
  };
  tick();
}), ms);

async function runPark(page: Page, tag: string, mobile: boolean): Promise<void> {
  const prefix = tag ? `${tag}-` : "";
  const onPath = (s: WS) => s.code === 1 || s.code === 2; // occupancy: TILE.path or TILE.entrance
  const label = tag || "Desktop";

  // Enter from a view of grass / flower bed: must land on a path (sand under the feet).
  await pk(page, "lookAt", P(19, 16), 11, 0.95);
  await page.waitForTimeout(500);
  await shot(page, `${prefix}05-vor-start-wiese.png`);
  check(await pk<boolean>(page, "walkEnter"), `${label}: Zu Fuß startet`);
  let w = await parkWalk(page);
  check(w.active && w.walking && w.y > 1.2 && w.y < 2.4, `${label}: Start in Augenhöhe auf dem Boden (${w.y.toFixed(2)})`);
  check(!w.blocked, `${label}: Start ist nicht blockiert`);
  check(onPath(w), `${label}: Start auf einem Weg (occupancy=${w.code}, ${tileOf(w.x, w.z).tx},${tileOf(w.x, w.z).ty})`);
  // Look down along the path so the landing surface is visible (do not leave the landed tile).
  const landed = tileOf(w.x, w.z);
  await pk(page, "walkAt", landed.tx, landed.ty, 0, -0.95);
  await page.waitForTimeout(300);
  w = await parkWalk(page);
  check(onPath(w) && !w.blocked, `${label}: nach dem Blickwechsel weiter auf dem Weg (occupancy=${w.code})`);
  await shot(page, `${prefix}06-start-auf-weg.png`);

  // Path edge: look along the path (sand fills the foreground), then strafe west into the flower bed.
  await pk(page, "walkAt", 20, 16, 0, -0.28);
  await page.waitForTimeout(350);
  const before = await parkWalk(page);
  const beforeFeet = tileOf(before.x, before.z);
  check(onPath(before) && beforeFeet.tx === 20, `${label}: vorher auf dem Weg (occupancy=${before.code}, tx=${beforeFeet.tx})`);
  await shot(page, `${prefix}01-wegkante-vorher.png`);
  await hold(page, "a", 1800);
  const after = await parkWalk(page);
  const afterFeet = tileOf(after.x, after.z);
  const towardGrass = before.x - after.x; // west is −x
  check(!after.blocked && after.active, `${label}: nach dem Versuch nicht blockiert`);
  check(towardGrass > 0.2 && towardGrass < 0.85, `${label}: bleibt auf dem Weg, gleitet an der Kante (${towardGrass.toFixed(2)} nach Westen)`);
  check(Math.abs(after.z - before.z) < 0.6, `${label}: gleitet entlang der Kante, nicht seitlich ins Gras`);
  check(onPath(after) && afterFeet.tx === 20, `${label}: nachher auf dem Weg-Feld (occupancy=${after.code}, tx=${afterFeet.tx})`);
  await shot(page, `${prefix}02-wegkante-nachher.png`);

  // Look down at the pavement under / in front of the feet: sand before and after pressing into the bed.
  await pk(page, "walkAt", 20, 16, 0, -1.0);
  await page.waitForTimeout(300);
  const downBefore = await parkWalk(page);
  const downBeforeFeet = tileOf(downBefore.x, downBefore.z);
  check(onPath(downBefore) && downBeforeFeet.tx === 20, `${label}: Blick nach unten vorher auf dem Weg (occupancy=${downBefore.code}, tx=${downBeforeFeet.tx})`);
  await shot(page, `${prefix}03-blick-unten-vorher.png`);
  await hold(page, "a", 1800);
  const downAfter = await parkWalk(page);
  const downAfterFeet = tileOf(downAfter.x, downAfter.z);
  check(!downAfter.blocked && onPath(downAfter) && downAfterFeet.tx === 20, `${label}: Blick nach unten nachher auf dem Weg (occupancy=${downAfter.code}, tx=${downAfterFeet.tx})`);
  check(downBefore.x - downAfter.x > 0.2 && downBefore.x - downAfter.x < 0.85, `${label}: Blick nach unten: an der Kante geblieben (${(downBefore.x - downAfter.x).toFixed(2)} nach Westen)`);
  await shot(page, `${prefix}04-blick-unten-nachher.png`);

  // Board from walk.
  const ride = ((await zooState(page)).coasters ?? [])[0];
  check(!!ride, `${tag || "Desktop"}: Bahn steht`);
  const st = ride.station;
  const sx = st % 40;
  const sy = Math.floor(st / 40);
  const yawTo = (tx: number, ty: number) => Math.atan2(tx - sx, ty - sy);
  let stand: { x: number; y: number; yaw: number } | null = null;
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 2], [0, -2], [2, 0], [-2, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const tx = sx + dx;
    const ty = sy + dy;
    if (tx < 0 || ty < 0 || tx >= 40 || ty >= 40) continue;
    const yaw = yawTo(tx, ty);
    await pk(page, "walkAt", tx, ty, yaw, -0.08);
    const here = await parkWalk(page);
    if (!here.blocked && (here.code === 1 || here.code === 2)) { stand = { x: tx, y: ty, yaw }; break; }
  }
  if (!stand) {
    stand = { x: 20, y: 16, yaw: yawTo(20, 16) };
    await pk(page, "walkAt", stand.x, stand.y, stand.yaw, -0.08);
  }
  await page.waitForTimeout(400);
  const pre = await parkWalk(page);
  check(pre.active && !pre.blocked, `${tag || "Desktop"}: vor dem Einsteigen auf dem Weg`);
  await shot(page, `${prefix}10-vor-einsteigen.png`);
  const boarded = await boardRide(page, ride.id);
  check(boarded, `${tag || "Desktop"}: Einsteigen aus Zu Fuß`);
  const midWalk = await parkWalk(page);
  check(!midWalk.active && !midWalk.walking, `${tag || "Desktop"}: Gehmodus ist aus, sobald die Fahrt läuft`);
  check((await pk<number>(page, "riding")) === ride.id, `${tag || "Desktop"}: Sitzkamera aktiv`);
  const cam0 = await pk<{ preset: number; name: string; blend: number } | null>(page, "rideCam");
  check(cam0?.preset === 0 && cam0.name === "Im Sitz", `${tag || "Desktop"}: Start im Sitz wie beim normalen Einsteigen`);
  // Wait until the train has left the station so the seat view is readable.
  for (let k = 0; k < 20; k += 1) {
    const kmh = await pk<number>(page, "rideKmh");
    if (kmh > 18) break;
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(200);
  await shot(page, `${prefix}11-im-sitz.png`);
  const samples = await sampleRide(page, 700);
  check(samples.n >= 8 && samples.walkOn === 0, `${tag || "Desktop"}: Walk-Kamera bleibt aus (${samples.n} Frames, Walk ${samples.walkOn})`);
  check(samples.jump < 6.5, `${tag || "Desktop"}: Kamera springt nicht zwischen Weg und Zug (max ${samples.jump.toFixed(2)})`);
  // C / camera switch still works.
  await page.keyboard.press("KeyC");
  await page.waitForTimeout(200);
  const cam1 = await pk<{ preset: number } | null>(page, "rideCam");
  check(!!cam1 && cam1.preset !== 0, `${tag || "Desktop"}: C wechselt die Kamera (${cam1?.preset})`);
  await pk(page, "setRideCam", 0);
  await page.waitForTimeout(150);
  const camBack = await pk<{ preset: number; name: string } | null>(page, "rideCam");
  check(camBack?.preset === 0, `${tag || "Desktop"}: zurück im Sitz (${camBack?.name})`);
  void mobile;
  await pk(page, "stopRide");
  await page.waitForTimeout(400);
  const back = await parkWalk(page);
  check(back.active && back.walking, `${tag || "Desktop"}: nach Aussteigen wieder Zu Fuß`);
  check(back.y > 1.2 && back.y < 2.4, `${tag || "Desktop"}: wieder auf dem Boden, nicht in der Luft (${back.y.toFixed(2)})`);
  check(!back.blocked, `${tag || "Desktop"}: Stand nach der Fahrt ist frei`);
  const feet = tileOf(back.x, back.z);
  check((back.code === 1 || back.code === 2) && !back.blocked, `${tag || "Desktop"}: nach der Fahrt auf einem Weg (${feet.tx},${feet.ty} occupancy=${back.code})`);
  await shot(page, `${prefix}12-nach-aussteigen.png`);
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

// ================================================================ desktop
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  // City walk still starts on a street.
  await page.locator("#toggle-walk").click();
  await page.waitForTimeout(600);
  const city = await e2e<{ active: boolean; onRoad?: boolean; blocked: boolean; y: number }>(page, "walkState");
  check(city.active && !city.blocked, "Stadt: Zu Fuß startet");
  check(city.onRoad !== false, "Stadt: Start weiterhin auf der Straße / dem Gehweg");
  await shot(page, "00-stadt-strasse.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(!(await e2e<{ active: boolean }>(page, "walkState")).active, "Stadt: Esc beendet Zu Fuß");

  await tierpark(page);
  await openPark(page);
  await placeRide(page);
  await runPark(page, "", false);
  await page.close();
}

// ================================================================ mobile
for (const [w, h, tag] of (process.env.DESKTOP_ONLY ? [] : [[390, 844, "hoch"], [844, 390, "quer"]]) as readonly [number, number, string][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(m);
  await e2e(m, "showcase", 10);
  await e2e(m, "setOverlay", { zones: false });
  await tierpark(m);
  await openPark(m);
  await placeRide(m);
  await runPark(m, tag, true);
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
