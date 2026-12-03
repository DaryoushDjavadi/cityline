/**
 * HOLD #47: standing Riesenrad (axle spin) and Autoscooter cars.
 *   CITYLINE_CLIENT=http://127.0.0.1:8841 SHOTS=/workspace/cityline-shots/flachfahrgeschaefte npx tsx scripts/flachfahrgeschaefte-hold-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8841";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/flachfahrgeschaefte";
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
const HABITAT = P(15, 9);
const CAROUSEL = P(18, 18);
const WHEEL = P(21, 18);
const BUMPER = P(17, 21);
const okZoo = (res: { ok?: boolean; reason?: string } | null | undefined) => Boolean(res) && res?.ok !== false && !res?.reason;
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });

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
  await clean(page);
  const vp = page.viewportSize();
  if (vp) await page.mouse.move(vp.width / 2, 24);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name) });
};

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
  const park = await e2e<{ reason?: string }>(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  check(!park?.reason, `Erlebnispark gesetzt (${JSON.stringify(park)})`);
  await waitPark(page);
  for (const cells of [line(20, 8, 20, 38), line(16, 20, 24, 20)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT] })), "Savanne gesetzt");
  for (const species of ["giraffe", "zebra", "zebra"]) {
    check(okZoo(await zooCmd(page, { op: "buy", cell: HABITAT, species, origin: "breeder" })), `Tier ${species}`);
  }
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "drink", cells: [P(19, 21)] })), "Getränkestand");
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "food", cells: [P(21, 22)] })), "Essensstand");
  await e2e(page, "advanceZoo", 12);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
    await page.waitForTimeout(400);
  }
  check(await page.locator(".pk-walkbtn").isVisible(), "Park offen");
}

type Flat = { id: number; kind: string; tile: number; state: string };
const zooState = (page: Page) => e2e<{ flats?: Flat[] }>(page, "zoo");

async function placeOpen(page: Page): Promise<{ carousel?: number; wheel?: number; bumper?: number }> {
  const ids: { carousel?: number; wheel?: number; bumper?: number } = {};
  for (const [kind, tile] of [["carousel", CAROUSEL], ["wheel", WHEEL], ["bumper", BUMPER]] as const) {
    check(okZoo(await zooCmd(page, { op: "fplace", kind, tile })), `${kind} gesetzt`);
    const id = (await zooState(page)).flats?.find((f) => f.tile === tile)?.id;
    if (id !== undefined) {
      ids[kind] = id;
      check(okZoo(await zooCmd(page, { op: "cstate", coaster: id, state: "open" })), `${kind} geöffnet`);
    }
  }
  await e2e(page, "advanceZoo", 24);
  return ids;
}

async function cropWheel(page: Page, name: string): Promise<void> {
  const at = await pk<{ x: number; y: number } | null>(page, "tileScreen", WHEEL);
  if (!at) throw new Error("wheel not on screen");
  const box = await page.locator("#park-canvas").boundingBox();
  const x = Math.max(0, Math.round((box?.x ?? 0) + at.x - 220));
  const y = Math.max(0, Math.round((box?.y ?? 0) + at.y - 260));
  await page.screenshot({ path: path.join(SHOTS, name), clip: { x, y, width: 440, height: 440 } });
}

async function cropBumper(page: Page, name: string): Promise<void> {
  const at = await pk<{ x: number; y: number } | null>(page, "tileScreen", BUMPER);
  if (!at) throw new Error("bumper not on screen");
  const box = await page.locator("#park-canvas").boundingBox();
  const x = Math.max(0, Math.round((box?.x ?? 0) + at.x - 200));
  const y = Math.max(0, Math.round((box?.y ?? 0) + at.y - 200));
  await page.screenshot({ path: path.join(SHOTS, name), clip: { x, y, width: 400, height: 400 } });
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });

await boot(page);
await e2e(page, "showcase", 10);
await e2e(page, "setOverlay", { zones: false });
await setup(page);
await e2e(page, "setHour", 11);
await openPark(page);
const ids = await placeOpen(page);

await pk(page, "lookAt", WHEEL, 16, 0.8);
if (ids.wheel !== undefined) await pk(page, "showFlat", ids.wheel);
await page.waitForTimeout(800);
await shot(page, "desktop-06a-riesenrad-offen.png");
await cropWheel(page, "_hold-06a-rad.png");
// Several real seconds later: the disc must have turned but still sit on the A-frame.
await page.waitForTimeout(4000);
await shot(page, "desktop-06b-riesenrad-offen-spaeter.png");
await cropWheel(page, "_hold-06b-rad.png");

await pk(page, "lookAt", P(19, 19), 26, 0.55);
if (ids.bumper !== undefined) await pk(page, "showFlat", ids.bumper);
await page.waitForTimeout(800);
await shot(page, "desktop-08-drei-ohne-geist.png");
await cropWheel(page, "_hold-08-rad.png");
await cropBumper(page, "_hold-08-auto.png");

if (await page.locator("#ride-panel").isVisible()) {
  await page.locator('#ride-panel [data-act="rp-close"]').click();
  await page.waitForTimeout(200);
}
check(!(await page.locator("#ride-panel").isVisible()), "Desktop: Fenster zu");
await shot(page, "desktop-09-zu.png");
await cropWheel(page, "_hold-09-rad.png");

// Closed wheel must still stand on the A-frame (no tumbled leftover pose).
if (ids.wheel !== undefined) {
  check(okZoo(await zooCmd(page, { op: "cstate", coaster: ids.wheel, state: "closed" })), "Riesenrad geschlossen");
  await pk(page, "lookAt", WHEEL, 16, 0.8);
  await page.waitForTimeout(600);
  await shot(page, "desktop-10-riesenrad-geschlossen.png");
  await cropWheel(page, "_hold-10-rad-zu.png");
  await zooCmd(page, { op: "cstate", coaster: ids.wheel, state: "open" });
}

// Phone / landscape: open wheel
const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
await boot(phone);
await e2e(phone, "showcase", 10);
await e2e(phone, "setOverlay", { zones: false });
await setup(phone);
await e2e(phone, "setHour", 11);
await openPark(phone);
const phoneIds = await placeOpen(phone);
if (await phone.locator("#ride-panel").isVisible()) await phone.locator('#ride-panel [data-act="rp-close"]').click();
await pk(phone, "lookAt", WHEEL, 18, 0.85);
await phone.waitForTimeout(700);
await shot(phone, "hoch-04-riesenrad-offen.png");
await cropWheel(phone, "_hold-hoch-rad.png");
await phone.close();

const land = await browser.newPage({ viewport: { width: 844, height: 390 } });
await boot(land);
await e2e(land, "showcase", 10);
await e2e(land, "setOverlay", { zones: false });
await setup(land);
await e2e(land, "setHour", 11);
await openPark(land);
const landIds = await placeOpen(land);
if (await land.locator("#ride-panel").isVisible()) await land.locator('#ride-panel [data-act="rp-close"]').click();
await pk(land, "lookAt", WHEEL, 18, 0.85);
await land.waitForTimeout(700);
await shot(land, "quer-04-riesenrad-offen.png");
await cropWheel(land, "_hold-quer-rad.png");
await land.close();

await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} checks failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nflachfahrgeschaefte-hold-shots: all checks ok");
