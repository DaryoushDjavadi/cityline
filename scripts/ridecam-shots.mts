/**
 * Mitfahren-Kameras im Erlebnispark (Playtest + Screenshots): fünf fertige Bahnen, auf jeder die Voreinstellungen
 * Im Sitz / Verfolgung / Seitenansicht / Übersicht / Streckenrand wechseln (Knopf, Taste C), weich, ohne in
 * Schiene, Stützen oder Boden zu geraten (Looping-Blitz inklusive), Beenden stellt die Kamera wieder her.
 *   CITYLINE_CLIENT=http://127.0.0.1:8812 SHOTS=/workspace/cityline-shots/mitfahren-kameras npx tsx scripts/ridecam-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8812";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/mitfahren-kameras";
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


type Cam = { preset: number; name: string; x: number; y: number; z: number; track: number; post: number; blend: number; fov: number };
const NAMES = ["Im Sitz", "Verfolgung", "Seitenansicht", "Übersicht", "Streckenrand"];
const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

/** Starts the ride, waiting until the train runs. */
async function boardRide(page: Page, id: number): Promise<boolean> {
  for (let k = 0; k < 25; k += 1) {
    if (await pk<boolean>(page, "startRide", id)) return true;
    await page.waitForTimeout(500);
  }
  console.log('boardRide failed', JSON.stringify((await zooState(page)).coasters?.map((c) => [c.id, c.name, c.state])), await pk(page, 'trainS', id), await pk(page, 'riding'));
  return false;
}

async function build(page: Page): Promise<Coaster[]> {
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await tierpark(page);
  await e2e(page, "setHour", 10);
  await pk(page, "enter");
  await page.waitForTimeout(2000);
  for (const bp of ["looping", "berg", "panorama", "wildemaus", "familie"]) {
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
    console.log(`${bp}: ${found ? `Stelle ${found.tile}` : "keine Stelle"}`);
  }
  for (const c of (await zooState(page)).coasters ?? []) await zooCmd(page, { op: "cstate", coaster: c.id, state: "open" });
  await e2e(page, "advanceZoo", 4);
  await page.waitForTimeout(1500);
  return (await zooState(page)).coasters ?? [];
}

/** Sample the camera every frame for `ms`; returns the worst values. */
const sample = (page: Page, ms: number) => page.evaluate(
  (ms) => new Promise<{ n: number; minY: number; minTrack: number; minPost: number; jump: number; presets: number[] }>((resolve) => {
    const ui = (window as any).__citylineE2E.parkUi();
    const out = { n: 0, minY: 1e9, minTrack: 1e9, minPost: 1e9, jump: 0, presets: [] as number[] };
    let last: { x: number; y: number; z: number } | null = null;
    const t0 = performance.now();
    const tick = () => {
      const c = ui.rideCam();
      if (c) {
        out.n += 1;
        out.minY = Math.min(out.minY, c.y);
        if (c.preset !== 0 || c.blend < 1) { out.minTrack = Math.min(out.minTrack, c.track); out.minPost = Math.min(out.minPost, c.post); }
        if (last) out.jump = Math.max(out.jump, Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z));
        last = c;
        if (!out.presets.includes(c.preset)) out.presets.push(c.preset);
      }
      if (performance.now() - t0 < ms) requestAnimationFrame(tick);
      else resolve(out);
    };
    tick();
  }), ms);

async function ridePresets(page: Page, coaster: Coaster, long: boolean): Promise<void> {
  const ok = await boardRide(page, coaster.id);
  check(ok, `${coaster.name}: Mitfahren startet`);
  if (!ok) return;
  await page.waitForTimeout(500);
  check((await pk<Cam>(page, "rideCam")).preset === 0 && (await pk<string>(page, "rideCamLabel")) === "Im Sitz", `${coaster.name}: Start im Sitz (Label „Im Sitz“)`);
  for (let k = 1; k <= 5; k += 1) {
    const before = (await pk<Cam>(page, "rideCam")).preset;
    await page.keyboard.press("KeyC");
    const want = (before + 1) % 5;
    await page.waitForTimeout(80);
    const mid = await pk<Cam>(page, "rideCam");
    let now = mid;
    // The trackside camera may be skipped when the layout has no clear spot.
    const skipped = want === 4 && mid.preset === 0;
    check(mid.preset === want || skipped, `${coaster.name}: C → ${NAMES[want]}${skipped ? " (übersprungen: kein freier Platz)" : ""}`);
    const label = await pk<string>(page, "rideCamLabel");
    check(label === NAMES[mid.preset], `${coaster.name}: Anzeige „${label}“`);
    // Smooth hand-over: a frame never moves further than a train can travel in a frame.
    const during = await sample(page, 1000);
    check(during.jump < 6, `${coaster.name}/${NAMES[mid.preset]}: Übergang weich (größter Sprung ${during.jump.toFixed(2)})`);
    await page.waitForFunction(() => ((window as any).__citylineE2E.parkUi().rideCam()?.blend ?? 1) >= 1, undefined, { timeout: 8000 }).catch(() => undefined);
    now = await pk<Cam>(page, "rideCam");
    check(now.blend >= 1, `${coaster.name}/${NAMES[mid.preset]}: Übergang fertig`);
    const run = await sample(page, long ? 9000 : 2500);
    const limit = mid.preset === 0 ? 0 : 1.2;
    check(run.minY >= 0.7 || mid.preset === 0, `${coaster.name}/${NAMES[mid.preset]}: nie unter dem Boden (min Höhe ${run.minY.toFixed(2)})`);
    check(mid.preset === 0 || (run.minTrack >= limit && run.minPost >= 0.3), `${coaster.name}/${NAMES[mid.preset]}: nicht in Schiene oder Stütze (Schiene ${run.minTrack.toFixed(2)}, Stütze ${run.minPost.toFixed(2)})`);
  }
  check((await pk<Cam>(page, "rideCam")).preset === 0, `${coaster.name}: nach fünf Wechseln wieder im Sitz`);
  await page.locator('#ride-hud [data-act="ride-exit"]').click();
  await page.waitForTimeout(500);
}

// ================================================================ desktop
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
const coasters = await build(page);
check(coasters.length >= 4, `Vorlagenbahnen stehen (${coasters.map((c) => c.name).join(", ")})`);
const looping = coasters.find((c) => c.name === "Looping-Blitz")!;
check(!!looping, "Looping-Blitz vorhanden");
await pk(page, "lookAt", P(20, 14), 70, 0.5);
await page.waitForTimeout(500);
const orbitBefore = await page.evaluate(() => { const c = (window as any).__citylineE2E.parkUi().cameraPose?.(); return c ?? null; });
const screenshotAt = async (name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };

// Screenshots: every preset on the looping coaster
check(await boardRide(page, looping.id), "Looping-Blitz: Mitfahren startet");
await page.waitForTimeout(700);
check(await page.locator("#ride-cam").isVisible(), "Kamera-Knopf sichtbar");
const btn = await page.locator("#ride-cam").boundingBox();
check(!!btn && btn.width >= 150 && btn.height >= 48, `Kamera-Knopf groß genug (${btn?.width}×${btn?.height})`);
await e2e(page, "advanceZoo", 0);
for (const [index, name] of ["00-sitz.png", "01-verfolgung.png", "02-seite.png", "03-uebersicht.png", "04-streckenrand.png"].entries()) {
  if (index > 0) await page.locator("#ride-cam").click();
  await page.waitForTimeout(index === 4 ? 2200 : 1600);
  // Shoot while the train is quick (not on the lift): the shots show the interesting part of the ride.
  await page.waitForFunction(() => parseInt(document.querySelector("#rh-speed")?.textContent ?? "0", 10) >= 30, undefined, { timeout: 25_000 }).catch(() => undefined);
  await page.waitForTimeout(300);
  const cam = await pk<Cam>(page, "rideCam");
  console.log(`Kamera ${index}: ${cam.name} @ ${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.z.toFixed(1)}`);
  check(cam.preset === index || (index === 4 && cam.preset === 0), `Knopf wechselt zu ${NAMES[index]}`);
  await screenshotAt(name);
}
await page.locator('#ride-hud [data-act="ride-exit"]').click();
await page.waitForTimeout(600);
check(!(await page.locator("#ride-cam").isVisible()), "Kamera-Knopf nach dem Aussteigen weg");
const after = await page.evaluate(() => (window as any).__citylineE2E.parkUi().cameraPose?.() ?? null);
check(JSON.stringify(orbitBefore) === JSON.stringify(after), "Kamera nach dem Aussteigen wie vorher");
await screenshotAt("05-nach-aussteigen.png");

// Clearance sweep: looping coaster fully, the others shorter.
for (const coaster of coasters) await ridePresets(page, coaster, coaster.name === "Looping-Blitz" || coaster.name === "Bergbahn");
// Esc leaves the ride, keeps working with the camera key outside a ride.
await boardRide(page, looping.id);
await page.waitForTimeout(400);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.keyboard.press("KeyC");
check((await pk(page, "rideCam")) === null, "C außerhalb der Fahrt tut nichts, Esc steigt aus");
check((await boardRide(page, looping.id)) && (await pk<Cam>(page, "rideCam")).preset === 0, "neue Fahrt beginnt wieder im Sitz");
await page.keyboard.press("Escape");
await page.waitForTimeout(300);
await page.close();

// ================================================================ mobile
for (const [w, h, tag] of [[390, 844, "hoch"], [844, 390, "quer"]] as const) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  const list = await build(m);
  const bahn = list.find((c) => c.name === "Looping-Blitz") ?? list[0];
  await pk(m, "lookAt", P(20, 14), 70, 0.5);
  await m.waitForTimeout(400);
  check(await boardRide(m, bahn.id), `Mobil ${w}×${h}: Mitfahren startet`);
  await m.waitForTimeout(900);
  const inside = async (sel: string) => m.evaluate((s) => {
    const el = document.querySelector<HTMLElement>(s);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, ok: r.width > 0 && r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
  }, sel);
  for (let k = 0; k < 5; k += 1) {
    const box = await inside("#ride-cam");
    const hud = await inside("#ride-hud");
    check(!!box && box.ok && box.w >= 44 && box.h >= 48, `Mobil ${w}×${h}: Kamera-Knopf im Bild und groß (${box?.w.toFixed(0)}×${box?.h.toFixed(0)})`);
    check(!!box && !!hud && (box.y >= hud.y + hud.h || box.x >= hud.x + hud.w || box.x + box.w <= hud.x || box.y + box.h <= hud.y), `Mobil ${w}×${h}: Knopf überlappt die Leiste nicht`);
    await clean(m);
    await m.screenshot({ path: path.join(SHOTS, `06-mobil-${tag}-${k}-${["sitz", "verfolgung", "seite", "uebersicht", "streckenrand"][(await pk<Cam>(m, "rideCam")).preset]}.png`) });
    const was = (await pk<Cam>(m, "rideCam")).preset;
    await m.locator("#ride-cam").tap();
    await m.waitForTimeout(1500);
    const is = await pk<Cam>(m, "rideCam");
    check(is.preset !== was, `Mobil ${w}×${h}: Tippen wechselt (${NAMES[was]} → ${NAMES[is.preset]})`);
  }
  const run = await sample(m, 4000);
  check(run.minY >= 0.7, `Mobil ${w}×${h}: nie unter dem Boden`);
  await m.locator('#ride-hud [data-act="ride-exit"]').tap();
  await m.waitForTimeout(400);
  await ctx.close();
}

check(errors.length === 0, `Keine Konsolenfehler (${errors.slice(0, 3).join(" | ")})`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} Fehler:\n- ${failures.join("\n- ")}`); process.exit(1); }
console.log("\nRide-Kamera-Playtest ok");
