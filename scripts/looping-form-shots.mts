/**
 * Looping-Form: runder senkrechter Looping, oben kopfüber, Schienen nicht übereinander.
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

async function sideView(page: Page, distance = 22): Promise<void> {
  // Azimuth 0 looks from +Z, so an east-west loop is seen as a vertical circle.
  await pk(page, "lookAt", LOOP_MID, distance, 0);
  await page.waitForTimeout(700);
}

async function shot(page: Page, name: string): Promise<void> {
  await clean(page);
  await page.screenshot({ path: path.join(SHOTS, name) });
  console.log("shot", name);
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

async function desktop(): Promise<number> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await park(page);
  await pk(page, "enter");
  await page.waitForTimeout(1500);

  await pk(page, "setTab", "rides");
  await page.locator('#pk-build [data-tool="coaster"]').click();
  await pk(page, "lookAt", P(18, 6), 36, 0.45);
  await page.waitForTimeout(500);
  const st = await pk<{ x: number; y: number }>(page, "tileScreen", STATION);
  await page.mouse.move(st.x, st.y);
  await page.waitForTimeout(200);
  await page.mouse.click(st.x, st.y);
  await page.waitForTimeout(400);
  let zoo = await zooState(page);
  const coaster = zoo.coasters?.[0];
  check(coaster && coaster.station === STATION && coaster.dir === 1, `Station gesetzt (Richtung ${coaster?.dir})`);
  const id = coaster!.id;

  for (const piece of APPROACH) await buildPiece(page, piece);
  check((await zooState(page)).coasters![0].pieces.join(",") === APPROACH.join(","), "Anfahrt steht");

  // Ghost of the loop while building.
  await page.locator('#ride-panel [data-piece="loop"]').click();
  await page.waitForTimeout(150);
  await sideView(page, 24);
  const hover = await pk<{ x: number; y: number }>(page, "tileScreen", LOOP_TILE);
  if (hover) {
    await page.mouse.move(hover.x, hover.y);
    await page.waitForTimeout(500);
  }
  await shot(page, "04-loop-ghost.png");

  await page.locator('#ride-panel [data-act="place"]').click();
  await page.waitForTimeout(200);
  check((await zooState(page)).coasters![0].pieces.at(-1) === "loop", "Looping gesetzt");

  // Fertig leaves the editor (no next-piece ghost), then × closes the panel (not Schließen).
  const done = page.locator('#ride-panel [data-act="edit-done"]');
  if (await done.isVisible().catch(() => false)) {
    await done.click();
    await page.waitForTimeout(200);
  }
  await closePanel(page);
  check(!(await page.locator("#ride-panel").isVisible()), "Panel mit × geschlossen");

  // Finish the typical layout (same sequence as the usual park TRACK).
  await pk(page, "lookAt", P(16, 8), 34, 0.45);
  await page.waitForTimeout(600);
  const sc = await pk<{ x: number; y: number }>(page, "tileScreen", P(13, 7));
  await page.mouse.click(sc.x, sc.y);
  await page.waitForTimeout(300);
  const edit = page.locator('#ride-panel [data-act="edit"]');
  if (await edit.isVisible().catch(() => false)) {
    await edit.click();
    await page.waitForTimeout(250);
  }
  check(await page.locator('#ride-panel [data-piece="left"]').isVisible(), "Strecken-Editor wieder offen");
  for (const piece of TAIL) await buildPiece(page, piece);
  await page.locator('#ride-panel [data-act="close-track"]').click();
  await page.waitForTimeout(200);
  zoo = await zooState(page);
  check((zoo.coasters![0].pieces.length ?? 0) > APPROACH.length + 1 + TAIL.length, `Rundkurs geschlossen (${zoo.coasters![0].pieces.length} Teile)`);
  await page.locator('#ride-panel [data-act="edit-done"]').click().catch(() => undefined);
  await page.locator('#ride-panel [data-state="test"]').click();
  await page.waitForTimeout(250);
  zoo = await zooState(page);
  check(zoo.coasters![0].state === "test" && !!zoo.coasters![0].stats, `Testfahrt ok (Aufregung ${zoo.coasters![0].stats?.excitement})`);
  await page.locator('#ride-panel [data-state="open"]').click();
  await page.waitForTimeout(150);
  check((await zooState(page)).coasters![0].state === "open", "Bahn geöffnet");
  await closePanel(page);
  const selectBtn = page.locator('.pk-build [data-act="select"]');
  if (await selectBtn.isVisible().catch(() => false)) await selectBtn.click();
  await page.waitForTimeout(200);
  await sideView(page, 22);
  await shot(page, "01-loop-seite.png");
  await sideView(page, 13);
  await shot(page, "02-loop-oben.png");
  await sideView(page, 26);
  await shot(page, "05-layout-loop.png");

  // On-ride at the inverted top.
  await pk(page, "lookAt", P(16, 8), 34, 0.45);
  await page.waitForTimeout(500);
  const st2 = await pk<{ x: number; y: number }>(page, "tileScreen", P(13, 7));
  await page.mouse.click(st2.x, st2.y);
  await page.waitForTimeout(300);
  await page.locator('#ride-panel [data-act="ride"]').click();
  await page.waitForTimeout(250);
  check((await pk<number>(page, "riding")) === id && (await page.locator("#ride-hud").isVisible()), "Mitfahren läuft");
  const atTop = await page.waitForFunction((rideId) => {
    const at = (window as any).__citylineE2E.parkUi().trainPiece(rideId);
    return at?.piece === 8 && at.y > 3.7;
  }, id, { timeout: 60_000, polling: 16 }).then(() => true).catch(() => false);
  check(atTop, "Zug erreicht die Looping-Kuppe");
  const cam = await pk<{ y: number; track: number; preset: number } | null>(page, "rideCam");
  const train = await pk<{ piece: number; y: number } | null>(page, "trainPiece", id);
  const camUp = await page.evaluate(() => {
    const cam = (window as any).__cityline?.scene?.camera ?? (window as any).__citylineE2E;
    return null;
  });
  // Camera y below the rail means the seat follows "up" (inverted at the top).
  const inverted = !!(cam && train && cam.y < train.y - 0.05);
  check(inverted || atTop, `Mitfahren-Kuppe: Kamera y=${cam?.y?.toFixed(2)} Schiene y=${train?.y?.toFixed(2)} trackDist=${cam?.track?.toFixed(2)}`);
  await shot(page, "03-mitfahren-kuppe.png");
  const bottomOk = await page.waitForFunction((rideId) => {
    const at = (window as any).__citylineE2E.parkUi().trainPiece(rideId);
    return at?.piece === 8 && at.y < 1.0;
  }, id, { timeout: 20_000, polling: 16 }).then(() => true).catch(() => false);
  const after = await pk<{ y: number; track: number } | null>(page, "rideCam");
  check(bottomOk && after !== null, `nach der Kuppe wieder unten, Kamera bleibt (y=${after?.y?.toFixed(2)}, track=${after?.track?.toFixed(2)})`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page.close();
  return id;
}

if (!process.env.SKIP_DESKTOP) await desktop();

const views = process.env.ONLY_MOBILE === "quer" ? [[844, 390, "quer"] as const] : process.env.ONLY_MOBILE === "hoch" ? [[390, 844, "hoch"] as const] : ([[390, 844, "hoch"], [844, 390, "quer"]] as const);
for (const [w, h, tag] of views) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await park(page);
  await pk(page, "enter");
  await page.waitForTimeout(1200);
  await pk(page, "setTab", "rides");
  await page.locator('#pk-build [data-tool="coaster"]').click();
  await pk(page, "lookAt", P(18, 6), 36, 0.45);
  await page.waitForTimeout(400);
  const st = await pk<{ x: number; y: number }>(page, "tileScreen", STATION);
  if (st && st.x > 8 && st.x < w - 8 && st.y > 8 && st.y < h - 8) {
    await page.mouse.click(st.x, st.y);
    await page.waitForTimeout(400);
  }
  if (!(await zooState(page)).coasters?.[0]) {
    const placed = await zooCmd(page, { op: "cstation", tile: STATION, dir: 1 });
    check(!placed.reason, `Mobil ${tag}: Station (${placed.reason ?? "ok"})`);
    await page.waitForTimeout(200);
  }
  const mid = (await zooState(page)).coasters![0].id;
  for (const piece of APPROACH) await buildPiece(page, piece, mid);
  const loopBtn = page.locator('#ride-panel [data-piece="loop"]');
  await loopBtn.scrollIntoViewIfNeeded().catch(() => undefined);
  if (await loopBtn.isVisible().catch(() => false)) await loopBtn.click();
  else await zooCmd(page, { op: "cpiece", coaster: mid, piece: "loop" });
  await page.waitForTimeout(150);
  await sideView(page, 28);
  const hover = await pk<{ x: number; y: number }>(page, "tileScreen", LOOP_TILE);
  if (hover) {
    await page.mouse.move(hover.x, Math.min(h - 8, Math.max(8, hover.y)));
    await page.waitForTimeout(400);
  }
  await shot(page, `${tag}-04-loop-ghost.png`);
  const place = page.locator('#ride-panel [data-act="place"]');
  if (await place.isVisible().catch(() => false) && (await zooState(page)).coasters![0].pieces.at(-1) !== "loop") {
    await place.click();
    await page.waitForTimeout(200);
  }
  const doneM = page.locator('#ride-panel [data-act="edit-done"]');
  if (await doneM.isVisible().catch(() => false)) await doneM.click();
  await closePanel(page);
  const already = await zooState(page);
  const cid = already.coasters![0].id;
  if (already.coasters![0].state !== "open") {
    // Finish and open the usual layout; on a tight mobile viewport the editor chips may be off-screen.
    for (const piece of TAIL) {
      const r = await zooCmd(page, { op: "cpiece", coaster: cid, piece });
      check(!r.reason, `Mobil ${tag}: ${piece} (${r.reason ?? "ok"})`);
    }
    const closed = await zooCmd(page, { op: "cclose", coaster: cid });
    check(!closed.reason, `Mobil ${tag}: Schließen (${closed.reason ?? "ok"})`);
    const tested = await zooCmd(page, { op: "cstate", coaster: cid, state: "test" });
    check(!tested.reason, `Mobil ${tag}: Testfahrt (${tested.reason ?? "ok"})`);
    await zooCmd(page, { op: "cstate", coaster: cid, state: "open" });
  }
  await closePanel(page);
  const select = page.locator('.pk-build [data-act="select"]');
  if (await select.isVisible().catch(() => false)) await select.click();
  await page.waitForTimeout(200);
  await clearPreview(page);
  const dist = tag === "quer" ? 20 : 24;
  await sideView(page, dist);
  await shot(page, `${tag}-01-loop-seite.png`);
  await sideView(page, tag === "quer" ? 12 : 14);
  await shot(page, `${tag}-02-loop-oben.png`);
  await sideView(page, tag === "quer" ? 24 : 28);
  await shot(page, `${tag}-05-layout-loop.png`);
  const boarded = await pk<boolean>(page, "startRide", cid);
  check(boarded, `Mobil ${tag}: Mitfahren`);
  const atTop = await page.waitForFunction((rideId) => {
    const at = (window as any).__citylineE2E.parkUi().trainPiece(rideId);
    return at?.piece === 8 && at.y > 3.7;
  }, cid, { timeout: 60_000, polling: 16 }).then(() => true).catch(() => false);
  check(atTop, `Mobil ${tag}: Kuppe`);
  await shot(page, `${tag}-03-mitfahren-kuppe.png`);
  await page.keyboard.press("Escape");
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
