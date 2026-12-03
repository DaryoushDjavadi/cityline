/**
 * Erhöhte Achterbahn über Gehege: gültiger Geist, verweigerte Boden/Station, gebaute
 * Strecke mit Stützen auf der Wiese, nicht im Gehege; verweigerte Stütze ohne freien Boden.
 * Desktop 1280×800, Handy hoch 390×844, quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/schienen-ueber-gehege npx tsx scripts/schienen-ueber-gehege-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/schienen-ueber-gehege";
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
const HABITAT = P(21, 27);
const STATION = P(19, 33);
const HABITAT2 = P(28, 16);
const STATION2 = P(34, 23);
const STATION_LOOP_GRASS = P(25, 33);
const STATION_LOOP_HAB = P(13, 33);
const HABITAT_LOOP = P(0, 31);
const okZoo = (res: { ok?: boolean; reason?: string } | null | undefined) => Boolean(res) && res?.ok !== false && !res?.reason;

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
  await e2e(page, "dismissUi").catch(() => undefined);
  await page.evaluate(() => {
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status", "#quest"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}

const shot = async (page: Page, name: string) => {
  // Built-track shots: back to the select tool (real click) so no station-placement ghost stays in view.
  if (/^(hoch-|quer-)?0(4|6|7)/.test(name)) {
    await page.locator('#pk-build [data-act="select"]').first().click({ timeout: 3000 }).catch(() => undefined);
    await page.waitForTimeout(250);
  }
  await clean(page);
  // Station-placement ghosts follow the hover; keep the pointer on the tile for 02.
  // Other shots park on the top bar so a leftover station ghost is not in the picture.
  if (!/^(hoch-|quer-)?02-/.test(name)) {
    const vp = page.viewportSize();
    if (vp) await page.mouse.move(vp.width / 2, 24);
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: path.join(SHOTS, name) });
};

/** Visible park rectangle not covered by the top bar or the ride panel. */
async function visiblePark(page: Page): Promise<{ left: number; right: number; top: number; bottom: number; midX: number; midY: number }> {
  const vp = page.viewportSize()!;
  const topBar = await page.locator(".pk-top").boundingBox();
  const panel = await page.locator("#ride-panel").boundingBox();
  let left = 8;
  let right = vp.width - 8;
  let top = (topBar ? topBar.y + topBar.height : 56) + 8;
  let bottom = vp.height - 8;
  if (panel && (await page.locator("#ride-panel").isVisible().catch(() => false))) {
    const coversWidth = panel.width >= vp.width * 0.7;
    const sitsRight = panel.x > vp.width * 0.35;
    if (coversWidth) bottom = Math.min(bottom, panel.y - 8);
    else if (sitsRight) right = Math.min(right, panel.x - 8);
    else bottom = Math.min(bottom, panel.y - 8);
  }
  return { left, right, top, bottom, midX: (left + right) / 2, midY: (top + bottom) / 2 };
}

/** Pan with lookAtWorld until `tile` sits in the unobstructed park (above / beside the ride panel). */
async function frameTileInPark(page: Page, tile: number, distance: number, azimuth: number, aimYFrac = 0.42): Promise<{ x: number; y: number } | null> {
  await pk(page, "lookAt", tile, distance, azimuth);
  await page.waitForTimeout(200);
  let pos: { x: number; y: number } | null = null;
  let lastCam: { x: number; z: number; distance: number } | null = null;
  let lastGood: { x: number; y: number } | null = null;
  for (let i = 0; i < 10; i += 1) {
    const safe = await visiblePark(page);
    pos = await pk<{ x: number; y: number } | null>(page, "tileScreen", tile);
    if (!pos) break;
    const inSafe = pos.x >= safe.left && pos.x <= safe.right && pos.y >= safe.top && pos.y <= safe.bottom;
    if (inSafe) lastGood = pos;
    else if (lastCam && lastGood) {
      // A step walked the tile off the visible park; revert and stop.
      await pk(page, "lookAtWorld", lastCam.x, lastCam.z, lastCam.distance, azimuth);
      await page.waitForTimeout(80);
      pos = lastGood;
      break;
    }
    const aimX = safe.midX;
    const aimY = safe.top + (safe.bottom - safe.top) * aimYFrac;
    const errX = pos.x - aimX;
    const errY = pos.y - aimY;
    if (Math.abs(errX) < 28 && Math.abs(errY) < 28) break;
    const cam = await pk<{ x: number; z: number; distance: number } | null>(page, "camera");
    const vp = page.viewportSize();
    if (!cam || !vp) break;
    lastCam = cam;
    // Dampen so a compact inset / view-offset does not overshoot off screen.
    const k = (cam.distance * 1.15) / Math.max(320, vp.height);
    const cos = Math.cos(azimuth);
    const sin = Math.sin(azimuth);
    const dx = -errX * 0.45;
    const dy = -errY * 0.45;
    await pk(page, "lookAtWorld", cam.x + (-dx * cos - dy * sin) * k, cam.z + (dx * sin - dy * cos) * k, cam.distance, azimuth);
    await page.waitForTimeout(80);
  }
  return pos;
}

const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });

async function waitPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await e2e(page, "advanceZoo", 1);
    const ready = await page.evaluate(() => Boolean((window as unknown as { __citylineE2E: { zoo(): { park?: unknown } | null } }).__citylineE2E.zoo()?.park));
    if (ready) return;
    await page.waitForTimeout(200);
  }
  throw new Error("Tierpark nicht bereit");
}

async function setup(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  if (!area) throw new Error("Kein freies Feld");
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  const park = await e2e<{ funds?: number; reason?: string }>(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  check(!park?.reason, `Erlebnispark gesetzt (${JSON.stringify(park)})`);
  await waitPark(page);
  // Weg südlich der Station, ohne Weg zwischen Station und Savanne.
  for (const cells of [line(20, 8, 20, 25), line(10, 34, 25, 34), line(20, 34, 20, 36)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
  const savanne = await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT] });
  check(okZoo(savanne), `Savanne gesetzt (${savanne?.reason ?? "ok"})`);
  for (const species of ["giraffe", "zebra", "zebra"]) {
    const buy = await zooCmd(page, { op: "buy", cell: HABITAT, species, origin: "breeder" });
    check(okZoo(buy), `Tier ${species} (${buy?.reason ?? "ok"})`);
  }
  await zooCmd(page, { op: "pbuild", kind: "food", cells: [P(22, 34)] });
  // Zweites Gehege, ringsum Wege: in der Mitte gibt es keine Wiese in Reichweite einer Stütze.
  const boxed = await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT2] });
  check(okZoo(boxed), `Eingeschlossene Savanne gesetzt (${boxed?.reason ?? "ok"})`);
  for (const cells of [line(27, 15, 33, 15), line(27, 21, 33, 21), line(27, 16, 27, 20), line(33, 16, 33, 20)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
  // Drittes Gehege ganz im Westen: ein Looping auf Höhe 2 hätte dort keine legale A-Rahmen-Stütze.
  const loopHab = await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT_LOOP] });
  check(okZoo(loopHab), `Looping-Gehege gesetzt (${loopHab?.reason ?? "ok"})`);
  await e2e(page, "advanceZoo", 8);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(400);
}

async function clickNow(page: Page, sel: string): Promise<boolean> {
  const loc = page.locator(sel).first();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (await loc.count()) {
      const ok = await loc.evaluate((el) => { (el as HTMLElement).click(); return true; }).catch(() => false);
      if (ok) {
        await page.waitForTimeout(180);
        return true;
      }
    }
    await page.waitForTimeout(80);
  }
  return false;
}

const zooState = (page: Page) => e2e<{ coasters?: { id: number; station: number; dir: number; pieces: string[] }[]; habitats?: { cell: number }[]; animals?: { cell: number }[] }>(page, "zoo");

async function buildPiece(page: Page, piece: string): Promise<void> {
  await clickNow(page, `#ride-panel [data-piece="${piece}"]`);
  await clickNow(page, '#ride-panel [data-act="place"]');
  await page.waitForTimeout(80);
}

async function pieceInfo(page: Page, piece: string): Promise<{ bad: boolean; text: string }> {
  const sel = `#ride-panel [data-piece="${piece}"]`;
  const bad = await page.locator(sel).evaluate((el) => el.classList.contains("bad"));
  const title = (await page.locator(sel).getAttribute("title")) ?? "";
  const panel = ((await page.locator("#ride-panel").textContent()) ?? "");
  const hint = ((await page.locator("#pk-hint, .pk-hint, #ride-hint").textContent().catch(() => "")) ?? "");
  return { bad, text: `${title} ${panel} ${hint}` };
}

async function closeRide(page: Page): Promise<boolean> {
  // The panel's × is data-act="rp-close". "Schließen" in the editor is close-track (auto-complete).
  // Fertig leaves the editor (no ghost), then × closes the panel.
  if (await page.locator('#ride-panel [data-act="edit-done"]').count()) await clickNow(page, '#ride-panel [data-act="edit-done"]');
  await page.waitForTimeout(250);
  await clickNow(page, '#ride-panel [data-act="rp-close"]');
  await page.locator("#ride-panel").waitFor({ state: "hidden", timeout: 3000 }).catch(() => undefined);
  await page.waitForTimeout(200);
  return !(await page.locator("#ride-panel").isVisible().catch(() => false));
}

async function setStationDir(page: Page, dir: number): Promise<void> {
  await pk(page, "setStationDir", dir);
  await page.waitForTimeout(80);
}

async function hoverTile(page: Page, tile: number): Promise<boolean> {
  const pos = await pk<{ x: number; y: number } | null>(page, "tileScreen", tile);
  if (!pos) return false;
  await page.mouse.move(pos.x, pos.y);
  await page.waitForTimeout(350);
  return true;
}

async function clickTile(page: Page, tile: number): Promise<boolean> {
  const pos = await pk<{ x: number; y: number } | null>(page, "tileScreen", tile);
  if (!pos) return false;
  await page.mouse.click(pos.x, pos.y);
  await page.waitForTimeout(400);
  return true;
}

function inSavanne(tile: number, origin: number): boolean {
  const x = tile % 40;
  const y = Math.floor(tile / 40);
  const ox = origin % 40;
  const oy = Math.floor(origin / 40);
  return x >= ox && x < ox + 5 && y >= oy && y < oy + 5;
}

async function story(page: Page, prefix: string, viewport: string): Promise<void> {
  await openPark(page);
  const zoom = viewport === "desktop" ? 36 : viewport === "quer" ? 32 : 30;
  const tight = viewport === "desktop" ? 24 : 20;

  await pk(page, "setTab", "rides");
  await clickNow(page, '#pk-build [data-tool="coaster"]');
  await page.waitForTimeout(200);

  // (2) Station footprint on the inhabited habitat is invalid (red ghost).
  await pk(page, "lookAt", P(23, 29), viewport === "hoch" ? 26 : 32, 0.48);
  await page.waitForTimeout(400);
  check(await hoverTile(page, P(23, 29)), `${viewport}: Habitat-Kachel auf dem Bildschirm`);
  const before = await zooState(page);
  check((before.animals ?? []).length >= 1, `${viewport}: Tiere im Gehege (${(before.animals ?? []).length})`);
  // Re-hover immediately before the shot; shot() keeps the pointer on the tile (no top-bar park).
  await hoverTile(page, P(23, 29));
  await page.waitForTimeout(200);
  await shot(page, `${prefix}02-station-auf-gehege.png`);
  await clickTile(page, P(23, 29));
  const afterClick = await zooState(page);
  check(!(afterClick.coasters ?? []).some((c) => inSavanne(c.station, HABITAT)), `${viewport}: Station im Gehege wurde nicht gesetzt`);

  // Legal station south of the habitat, by a real click.
  await pk(page, "lookAt", STATION, 34, 0.55);
  await page.waitForTimeout(300);
  check(await clickTile(page, STATION), `${viewport}: Stations-Kachel auf dem Bildschirm`);
  const placed = await zooState(page);
  const coaster = placed.coasters?.[0];
  check(coaster && coaster.station === STATION, `${viewport}: Station per Klick gesetzt (Station ${coaster?.station}, dir ${coaster?.dir})`);
  const ride = await pk<{ open: boolean; editing: boolean }>(page, "ride");
  check(ride.open && ride.editing, `${viewport}: Strecken-Editor offen`);

  // Ground-level approach: left (north) onto grass, next straight lands in the habitat.
  await buildPiece(page, "left");
  await clickNow(page, '#ride-panel [data-piece="straight"]');
  const firstStraight = await pieceInfo(page, "straight");
  if (!firstStraight.bad) await clickNow(page, '#ride-panel [data-act="place"]');
  await clickNow(page, '#ride-panel [data-piece="straight"]');
  const ground = await pieceInfo(page, "straight");
  check(ground.bad, `${viewport}: Bodenstück auf dem Gehege ist ungültig („${ground.text.slice(0, 90)}“)`);
  check(/Gehege|Höhe 2/i.test(ground.text), `${viewport}: ehrlicher Grund für das Bodenstück („${ground.text.replace(/\s+/g, " ").slice(0, 120)}“)`);
  await pk(page, "lookAt", P(22, 31), viewport === "hoch" ? 24 : zoom, 0.48);
  await page.waitForTimeout(350);
  await shot(page, `${prefix}02b-bodenstueck-auf-gehege.png`);

  // Undo the ground approach and climb, then turn north toward the habitat.
  for (let i = 0; i < 6; i += 1) await clickNow(page, '#ride-panel [data-act="undo"]');
  await page.waitForTimeout(200);
  for (const piece of ["up", "up", "left", "straight"] as const) await buildPiece(page, piece);
  let built = await zooState(page);
  check((built.coasters?.[0]?.pieces.join(",") ?? "").startsWith("up,up,left,straight"), `${viewport}: Anfahrt gebaut (${built.coasters?.[0]?.pieces.join(",")})`);

  // (1) Elevated ghost valid over the habitat (next straight is (24,31)).
  await pk(page, "lookAt", P(24, 30), viewport === "hoch" ? 24 : 32, 0.45);
  await page.waitForTimeout(350);
  await clickNow(page, '#ride-panel [data-piece="straight"]');
  await page.waitForTimeout(250);
  const elevated = await pieceInfo(page, "straight");
  check(!elevated.bad, `${viewport}: erhöhte Gerade über dem Gehege ist gültig (grüner Geist)`);
  await shot(page, `${prefix}01-geist-ueber-gehege.png`);

  // (3) Build two more straights so the span over the sand is obvious.
  await clickNow(page, '#ride-panel [data-act="place"]');
  await buildPiece(page, "straight");
  await buildPiece(page, "straight");
  built = await zooState(page);
  const pieces = built.coasters?.[0]?.pieces ?? [];
  check(pieces.filter((p) => p === "straight").length >= 4, `${viewport}: Strecke über dem Gehege steht (${pieces.join(",")})`);
  if (viewport === "hoch") await closeRide(page);
  await pk(page, "lookAt", P(24, 29), viewport === "hoch" ? 22 : 30, 0.4);
  await page.waitForTimeout(400);
  await shot(page, `${prefix}03-strecke-ueber-gehege.png`);

  // (4a) Close-up: supports stand on the grass just outside the fence, not in the habitat.
  if (viewport !== "hoch" && (await page.locator("#ride-panel").isVisible().catch(() => false))) await closeRide(page);
  await pk(page, "lookAt", P(26, 29), tight, 0.32);
  await page.waitForTimeout(400);
  await shot(page, `${prefix}04-stuetzen-neben-gehege.png`);

  // (4b) Second coaster: elevated track over a path-ringed habitat has no legal support foot in the middle.
  await pk(page, "setTab", "rides");
  await clickNow(page, '#pk-build [data-tool="coaster"]');
  await page.waitForTimeout(200);
  await pk(page, "lookAt", STATION2, 34, 0.55);
  await page.waitForTimeout(300);
  check(await clickTile(page, STATION2), `${viewport}: zweite Station angeklickt`);
  const two = await zooState(page);
  const second = two.coasters?.find((c) => c.station === STATION2);
  check(Boolean(second), `${viewport}: zweite Station gesetzt (dir ${second?.dir}, Stationen: ${(two.coasters ?? []).map((c) => c.station).join(",")})`);
  if (second) {
    // Climb on the grass east of the ring, turn west, fly over the path, then into the habitat.
    // The center tile (30,18) has no grass within 3 tiles.
    for (const piece of ["up", "up", "left", "straight", "straight", "straight"] as const) await buildPiece(page, piece);
    await clickNow(page, '#ride-panel [data-piece="straight"]');
    await page.waitForTimeout(250);
    const blocked = await pieceInfo(page, "straight");
    check(blocked.bad, `${viewport}: Stütze ohne freien Boden wird verweigert („${blocked.text.replace(/\s+/g, " ").slice(0, 100)}“)`);
    check(/Stütze|freien Boden|nicht im Gehege/i.test(blocked.text), `${viewport}: ehrlicher Grund für die Stütze („${blocked.text.replace(/\s+/g, " ").slice(0, 120)}“)`);
    await pk(page, "lookAt", P(30, 18), viewport === "hoch" ? 24 : 30, 0.42);
    await page.waitForTimeout(350);
    await shot(page, `${prefix}05-stuetze-verweigert.png`);
  }

  // Re-shoot the straight-over-habitat track with the panel closed (regular posts must not regress).
  const closed06 = await closeRide(page);
  if (viewport === "desktop" || viewport === "hoch") {
    check(closed06, `${viewport}: Ride-Panel per × (rp-close) geschlossen`);
  }
  await pk(page, "lookAt", P(24, 29), viewport === "desktop" ? 22 : viewport === "hoch" ? 20 : 28, 0.38);
  await page.waitForTimeout(400);
  await shot(page, `${prefix}06-strecke-ueber-gehege-ohne-panel.png`);

  // Loop at height 2 on open grass, east of the first station.
  await pk(page, "setTab", "rides");
  await clickNow(page, '#pk-build [data-tool="coaster"]');
  await page.waitForTimeout(200);
  await setStationDir(page, 1);
  await pk(page, "lookAt", STATION_LOOP_GRASS, 34, 0.55);
  await page.waitForTimeout(300);
  check(await clickTile(page, STATION_LOOP_GRASS), `${viewport}: Looping-Station auf der Wiese angeklickt`);
  const grassRide = (await zooState(page)).coasters?.find((c) => c.station === STATION_LOOP_GRASS);
  check(Boolean(grassRide), `${viewport}: Looping-Station auf der Wiese gesetzt (dir ${grassRide?.dir})`);
  if (grassRide) {
    for (const piece of ["up", "up", "up", "up", "up", "up", "straight", "down", "down"] as const) await buildPiece(page, piece);
    await clickNow(page, '#ride-panel [data-piece="loop"]');
    await page.waitForTimeout(250);
    const looping = await pieceInfo(page, "loop");
    check(!looping.bad, `${viewport}: Looping auf der Wiese ist gültig (${looping.bad ? looping.text.replace(/\s+/g, " ").slice(0, 80) : "passt"})`);
    await clickNow(page, '#ride-panel [data-act="place"]');
    await page.waitForTimeout(300);
    const afterLoop = await zooState(page);
    const builtLoop = afterLoop.coasters?.find((c) => c.station === STATION_LOOP_GRASS);
    check(builtLoop?.pieces.includes("loop"), `${viewport}: Looping auf der Wiese gebaut (${builtLoop?.pieces.join(",")})`);
    const closed07 = await closeRide(page);
    if (viewport === "hoch") check(closed07, `${viewport}: Panel für den Looping-Nahblick geschlossen`);
    await pk(page, "lookAt", P(36, 33), viewport === "desktop" ? 18 : 16, 0.28);
    await page.waitForTimeout(400);
    await shot(page, `${prefix}07-looping-auf-wiese.png`);
    await pk(page, "lookAt", P(36, 33), viewport === "desktop" ? 12 : 11, 0.22);
    await page.waitForTimeout(350);
    await shot(page, `${prefix}07b-looping-stuetzen.png`);
  }

  // Loop whose A-frame would stand in a habitat: red ghost and honest reason.
  await pk(page, "setTab", "rides");
  await clickNow(page, '#pk-build [data-tool="coaster"]');
  await page.waitForTimeout(200);
  await setStationDir(page, 3);
  await pk(page, "lookAt", STATION_LOOP_HAB, 34, 0.55);
  await page.waitForTimeout(300);
  check(await clickTile(page, STATION_LOOP_HAB), `${viewport}: Looping-Station Richtung Gehege angeklickt`);
  const habRide = (await zooState(page)).coasters?.find((c) => c.station === STATION_LOOP_HAB);
  check(Boolean(habRide) && habRide?.dir === 3, `${viewport}: Looping-Station nach Westen gesetzt (dir ${habRide?.dir})`);
  if (habRide?.dir === 3) {
    for (const piece of ["up", "up", "up", "up", "up", "up", "straight", "down", "down"] as const) await buildPiece(page, piece);
    await clickNow(page, '#ride-panel [data-piece="loop"]');
    await page.waitForTimeout(250);
    const denied = await pieceInfo(page, "loop");
    check(denied.bad, `${viewport}: Looping über dem Gehege wird verweigert („${denied.text.replace(/\s+/g, " ").slice(0, 100)}“)`);
    check(/Stütze|freien Boden|nicht im Gehege/i.test(denied.text) && !/Schwung/i.test(denied.text), `${viewport}: ehrlicher Grund für den Looping-A-Rahmen („${denied.text.replace(/\s+/g, " ").slice(0, 120)}“)`);
    // Frame the red teardrop in the unobstructed park (not under the ride panel). Keep the editor open.
    const loopTile = P(1, 33);
    // Hoch/quer: sit the loop feet near the bottom of the visible park so the tall teardrop
    // has room above the panel (and is not clipped by the top bar). Desktop keeps the wide 3/4 view.
    const loopZoom = viewport === "desktop" ? 28 : viewport === "hoch" ? 22 : 20;
    const aimY = viewport === "hoch" ? 0.82 : viewport === "quer" ? 0.52 : 0.4;
    const loopPos = await frameTileInPark(page, loopTile, loopZoom, 0.4, aimY);
    const safe = await visiblePark(page);
    const loopOnScreen = Boolean(loopPos) && loopPos!.x >= safe.left && loopPos!.x <= safe.right && loopPos!.y >= safe.top && loopPos!.y <= safe.bottom;
    check(loopOnScreen, `${viewport}: Looping-Geist liegt im freien Parkbereich (${loopPos ? `${Math.round(loopPos.x)},${Math.round(loopPos.y)}` : "kein Bildschirmort"} in ${Math.round(safe.left)}-${Math.round(safe.right)}×${Math.round(safe.top)}-${Math.round(safe.bottom)})`);
    await page.waitForTimeout(200);
    await shot(page, `${prefix}08-looping-ueber-gehege.png`);
  }
}

async function runViewport(prefix: string, width: number, height: number, label: string): Promise<void> {
  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: label === "desktop" ? 1 : 2 });
  const logs: string[] = [];
  page.on("pageerror", (err) => logs.push(String(err)));
  await boot(page);
  await setup(page);
  await story(page, prefix, label);
  check(logs.length === 0, `${label}: keine Seitenfehler (${logs.join(" | ")})`);
  await browser.close();
}

async function main(): Promise<void> {
  const only = (process.env.CITYLINE_VIEWPORTS ?? "desktop,hoch,quer").split(",").map((s) => s.trim());
  if (only.includes("desktop")) await runViewport("", 1280, 800, "desktop");
  if (only.includes("hoch")) await runViewport("hoch-", 390, 844, "hoch");
  if (only.includes("quer")) await runViewport("quer-", 844, 390, "quer");
  if (failures.length) {
    console.log(`\n${failures.length} Prüfungen fehlgeschlagen:`);
    for (const row of failures) console.log(`  ✗ ${row}`);
    process.exit(1);
  }
  console.log("alle Prüfungen ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
