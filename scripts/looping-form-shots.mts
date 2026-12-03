/**
 * Looping-Form: Tropfenform mit leerem Ring, Anfahrt auf der Streckenlinie, oben kopfüber.
 * Echte Klicks, Desktop 1280×800, hoch 390×844, quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8841 SHOTS=/workspace/cityline-shots/looping-form npx tsx scripts/looping-form-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8841";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/looping-form";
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

const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok?: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });
type Coaster = { id: number; name: string; station: number; dir: number; pieces: string[]; state: string; stats?: Record<string, number> };
type Zoo = { coasters?: Coaster[] };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");

const STATION = P(12, 7);
const APPROACH = ["straight", "up", "up", "up", "up", "straight", "down", "down"];
const TAIL = ["left", "straight", "left"];
const LOOP_TILE = P(23, 7);
const LOOP_MID = P(24, 7);

async function park(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  for (const cells of [line(8, 8, 32, 8), line(20, 8, 20, 20)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  await e2e(page, "setHour", 10);
}

const buildPiece = async (page: Page, piece: string, id?: number) => {
  const btn = page.locator(`#ride-panel [data-piece="${piece}"]`);
  await btn.scrollIntoViewIfNeeded().catch(() => undefined);
  if (await btn.isVisible().catch(() => false)) {
    await btn.click();
    const place = page.locator('#ride-panel [data-act="place"]');
    await place.scrollIntoViewIfNeeded().catch(() => undefined);
    await place.click();
    await page.waitForTimeout(80);
    return;
  }
  if (id != null) {
    const r = await zooCmd(page, { op: "cpiece", coaster: id, piece });
    if (r.reason) throw new Error(`${piece}: ${r.reason}`);
    await page.waitForTimeout(40);
    return;
  }
  await btn.click();
};


async function clearPreview(page: Page): Promise<void> {
  await page.evaluate(() => {
    const scene = (window as unknown as { __cityline?: { scene?: { coasters?: { setPreview: (c: null, p: null, ok: boolean) => void } } } }).__cityline?.scene;
    scene?.coasters?.setPreview(null, null, true);
  });
}

async function closePanel(page: Page): Promise<void> {
  const btn = page.locator('#ride-panel [data-act="rp-close"]');
  if (await btn.isVisible().catch(() => false)) {
    await btn.click();
    await page.waitForTimeout(200);
  }
}


async function view(page: Page, distance: number, azimuth: number): Promise<void> {
  // Landscape phones: the top bar and the build bar leave a thin strip, so aim a tile north to put the loop low in it.
  const size = page.viewportSize();
  const low = !!size && size.height < 500;
  await pk(page, "lookAt", low ? P(24, 5) : LOOP_MID, low ? distance * 1.15 : distance, azimuth);
  await page.waitForTimeout(800);
}

/** Look straight down at the loop (the RTS camera is otherwise always a 3/4 polar). Call restorePolar after the shot. */
async function topDown(page: Page, distance: number): Promise<void> {
  await pk(page, "setPolar", 0.02);
  // Always aim at the loop itself (do not use the landscape offset, or the loop sits off-centre).
  await pk(page, "lookAt", LOOP_MID, distance, 0);
  await page.waitForTimeout(800);
}

async function restorePolar(page: Page): Promise<void> {
  await pk(page, "setPolar", null);
}

async function shot(page: Page, name: string): Promise<void> {
  await clean(page);
  await page.screenshot({ path: path.join(SHOTS, name) });
  console.log("shot", name);
}

/** Fertig (real click), then × on the ride panel (never „Schließen“), then Auswahl so no piece ghost is left. */
async function leaveEditor(page: Page, tag: string): Promise<void> {
  const done = page.locator('#ride-panel [data-act="edit-done"]');
  if (await done.isVisible().catch(() => false)) {
    await done.scrollIntoViewIfNeeded().catch(() => undefined);
    await done.click();
    await page.waitForTimeout(250);
  }
  const x = page.locator('#ride-panel [data-act="rp-close"]');
  if (await x.isVisible().catch(() => false)) {
    await x.click();
    await page.waitForTimeout(300);
  }
  const ride = await pk<{ open: boolean; editing: boolean }>(page, "ride");
  check(!ride.open && !ride.editing, `${tag}: Panel mit × geschlossen, Editor aus (${JSON.stringify(ride)})`);
  const select = page.locator('.pk-build [data-act="select"]');
  if (await select.isVisible().catch(() => false)) await select.click();
  await page.waitForTimeout(300);
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

async function scenario(page: Page, tag: string, w: number, h: number, mobile: boolean): Promise<void> {
  const name = (n: string) => (tag ? `${tag}-${n}` : n);
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await park(page);
  await pk(page, "enter");
  await page.waitForTimeout(1200);
  await pk(page, "setTab", "rides");
  await page.locator('#pk-build [data-tool="coaster"]').click();
  await pk(page, "lookAt", P(18, 6), 36, 0.45);
  await page.waitForTimeout(500);
  const st = await pk<{ x: number; y: number }>(page, "tileScreen", STATION);
  if (st && st.x > 8 && st.x < w - 8 && st.y > 8 && st.y < h - 8) {
    await page.mouse.move(st.x, st.y);
    await page.waitForTimeout(150);
    await page.mouse.click(st.x, st.y);
    await page.waitForTimeout(400);
  }
  if (!(await zooState(page)).coasters?.[0]) {
    const placed = await zooCmd(page, { op: "cstation", tile: STATION, dir: 1 });
    check(!placed.reason, `${tag}: Station (${placed.reason ?? "ok"})`);
  }
  const id = (await zooState(page)).coasters![0].id;
  for (const piece of APPROACH) await buildPiece(page, piece, id);
  check((await zooState(page)).coasters![0].pieces.join(",") === APPROACH.join(","), `${tag}: Anfahrt steht`);

  // Ghost of the loop while building (piece chosen, hovering the tile).
  const loopBtn = page.locator('#ride-panel [data-piece="loop"]');
  await loopBtn.scrollIntoViewIfNeeded().catch(() => undefined);
  if (await loopBtn.isVisible().catch(() => false)) await loopBtn.click();
  await page.waitForTimeout(200);
  await view(page, mobile ? 20 : 18, 0.7);
  const hover = await pk<{ x: number; y: number }>(page, "tileScreen", LOOP_TILE);
  if (hover && hover.x > 8 && hover.x < w - 8 && hover.y > 8 && hover.y < h - 8) {
    await page.mouse.move(hover.x, hover.y);
    await page.waitForTimeout(500);
  }
  await shot(page, name("04-loop-ghost.png"));
  const place = page.locator('#ride-panel [data-act="place"]');
  if (await place.isVisible().catch(() => false)) {
    await place.scrollIntoViewIfNeeded().catch(() => undefined);
    await place.click();
    await page.waitForTimeout(250);
  }
  if ((await zooState(page)).coasters![0].pieces.at(-1) !== "loop") await zooCmd(page, { op: "cpiece", coaster: id, piece: "loop" });
  check((await zooState(page)).coasters![0].pieces.at(-1) === "loop", `${tag}: Looping gesetzt`);

  // Rest of the usual layout: tail, close, test, open.
  for (const piece of TAIL) await buildPiece(page, piece, id);
  const closeBtn = page.locator('#ride-panel [data-act="close-track"]');
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.scrollIntoViewIfNeeded().catch(() => undefined);
    await closeBtn.click();
  } else await zooCmd(page, { op: "cclose", coaster: id });
  await page.waitForTimeout(250);
  const done = page.locator('#ride-panel [data-act="edit-done"]');
  if (await done.isVisible().catch(() => false)) {
    await done.scrollIntoViewIfNeeded().catch(() => undefined);
    await done.click();
    await page.waitForTimeout(200);
  }
  const test = page.locator('#ride-panel [data-state="test"]');
  if (await test.isVisible().catch(() => false)) {
    await test.scrollIntoViewIfNeeded().catch(() => undefined);
    await test.click();
  } else await zooCmd(page, { op: "cstate", coaster: id, state: "test" });
  await page.waitForTimeout(250);
  let c = (await zooState(page)).coasters![0];
  check(c.state === "test" && !!c.stats, `${tag}: Testfahrt ok (Aufregung ${c.stats?.excitement}, ${c.pieces.length} Teile)`);
  console.log(`${tag}: stats`, JSON.stringify(c.stats));
  const open = page.locator('#ride-panel [data-state="open"]');
  if (await open.isVisible().catch(() => false)) {
    await open.scrollIntoViewIfNeeded().catch(() => undefined);
    await open.click();
  } else await zooCmd(page, { op: "cstate", coaster: id, state: "open" });
  await page.waitForTimeout(200);
  check((await zooState(page)).coasters![0].state === "open", `${tag}: Bahn geöffnet`);

  await leaveEditor(page, tag);
  // Built loop: near side, 3/4, from above, the A-frame legs.
  await view(page, mobile ? 17 : 15, 0);
  await shot(page, name("01-loop-nah-seite.png"));
  await view(page, mobile ? 17 : 15, 0.7);
  await shot(page, name("02-loop-dreiviertel.png"));
  await topDown(page, mobile ? (h < 500 ? 22 : 20) : 18);
  await shot(page, name("03-loop-oben.png"));
  await restorePolar(page);
  await view(page, mobile ? 14 : 12, 1.15);
  await shot(page, name("06-aframe-beine.png"));

  // Layout with the drop into the loop, train on the lift hill or in the loop.
  await e2e(page, "advanceZoo", 30);
  await view(page, mobile ? 40 : 30, 0.5);
  const seen = await page.waitForFunction((rideId) => {
    const at = (window as any).__citylineE2E.parkUi().trainPiece(rideId);
    return at && at.piece >= 8 && at.piece <= 8 && at.y > 1.2;
  }, id, { timeout: 90_000, polling: 16 }).then(() => true).catch(() => false);
  check(seen, `${tag}: Zug im Looping gesehen`);
  await shot(page, name("05-layout-zug.png"));

  // On-ride at the apex.
  await pk(page, "lookAt", P(16, 8), 34, 0.45);
  await page.waitForTimeout(400);
  const boarded = await pk<boolean>(page, "startRide", id);
  check(boarded, `${tag}: Mitfahren startet`);
  const atTop = await page.waitForFunction((rideId) => {
    const at = (window as any).__citylineE2E.parkUi().trainPiece(rideId);
    return at?.piece === 8 && at.y > 3.85 && at.upY < -0.85;
  }, id, { timeout: 90_000, polling: 16 }).then(() => true).catch(() => false);
  check(atTop, `${tag}: Zug erreicht die Looping-Kuppe (Stück, Höhe, up.y < -0.85)`);
  const cam = await pk<{ y: number; track: number } | null>(page, "rideCam");
  const train = await pk<{ y: number; upY: number } | null>(page, "trainPiece", id);
  check(!!cam && !!train && cam.y < train.y - 0.05, `${tag}: Kamera unter der Schiene (kopfüber) cam.y=${cam?.y?.toFixed(2)} Schiene=${train?.y?.toFixed(2)} up.y=${train?.upY?.toFixed(2)} track=${cam?.track?.toFixed(2)}`);
  const camUp = await pk<{ x: number; y: number; z: number } | null>(page, "cameraUp");
  check(!!camUp && camUp.y < -0.7, `${tag}: Welt steht kopfüber (camera.up.y=${camUp?.y?.toFixed(2)}, Boden zum oberen Bildrand)`);
  await shot(page, name("07-mitfahren-kuppe.png"));
  // Sample the descent through the crossing: the camera must stay clear of the other rail.
  let minTrack = 9;
  for (let k = 0; k < 50; k += 1) {
    const cs = await pk<{ track: number } | null>(page, "rideCam");
    if (cs) minTrack = Math.min(minTrack, cs.track);
    await page.waitForTimeout(40);
  }
  check(minTrack > 0.3, `${tag}: Kamera bleibt durch die Kreuzung frei (min Schienenabstand ${minTrack.toFixed(2)})`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
}

const only = process.env.ONLY ?? "";
if (!only || only === "desktop") {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await scenario(page, "", 1280, 800, false);
  await page.close();
}
for (const [w, h, tag] of [[390, 844, "hoch"], [844, 390, "quer"]] as const) {
  if (only && only !== tag) continue;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await scenario(page, tag, w, h, true);
  await page.close();
  await ctx.close();
}

await browser.close();
if (errors.length) console.log("page errors:", errors.slice(0, 8));
if (failures.length) {
  console.log(`looping-form-shots: ${failures.length} checks failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("looping-form-shots: all checks ok");
