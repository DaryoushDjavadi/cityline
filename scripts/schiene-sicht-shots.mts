/**
 * Erste Schiene sichtbar + Schiene-bauen ohne Scrollen (Desktop):
 * Station setzen → Kamera steiler von oben, Geist sichtbar;
 * kompakte Leiste mit „Schiene bauen“ und Gerade im Viewport ohne Scrollen.
 *   SHOTS=/opt/cursor/artifacts/schiene-sicht npx tsx scripts/schiene-sicht-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/opt/cursor/artifacts/schiene-sicht";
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

const zooCmd = async (page: Page, zoo: Record<string, unknown>) => {
  const before = await e2e<{ revision: number }>(page, "snapshot");
  const result = await e2e(page, "apply", { type: "zoo", zoo });
  // Coop: wait until the server echo advances the city (or local apply already did).
  for (let i = 0; i < 40; i += 1) {
    const snap = await e2e<{ revision: number }>(page, "snapshot");
    if (snap.revision !== before.revision) break;
    await page.waitForTimeout(50);
  }
  return result;
};

async function tierpark(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  const roadCells = [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)];
  await e2e(page, "apply", { type: "road", cells: roadCells });
  await page.waitForTimeout(200);
  const center = await idx(area.x + 1, area.y + 1);
  await e2e(page, "apply", { type: "service", index: center, kind: 20 });
  for (let i = 0; i < 40; i += 1) {
    if ((await e2e<number>(page, "countService", 20)) > 0) break;
    await page.waitForTimeout(50);
  }
  check((await e2e<number>(page, "countService", 20)) > 0, "Erlebnispark steht");
  // Paths for the station (wait for park to exist on the city).
  for (let i = 0; i < 40; i += 1) {
    const zoo = await e2e<{ park?: unknown }>(page, "zoo");
    if (zoo?.park) break;
    await page.waitForTimeout(50);
  }
  for (const cells of [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
await boot(page);
await e2e(page, "setOverlay", { zones: false });
await tierpark(page);
await e2e(page, "setHour", 11);
await pk(page, "enter");
await page.waitForTimeout(1500);

const STATION = P(12, 7);
await zooCmd(page, { op: "cstation", tile: STATION, dir: 1 });
const zoo = await e2e<{ coasters?: { id: number; pieces: string[] }[] }>(page, "zoo");
check(!!zoo.coasters?.[0], `Station gesetzt (${zoo.coasters?.[0]?.id})`);
if (!zoo.coasters?.[0]) {
  await browser.close();
  console.error("FAIL", failures);
  process.exit(1);
}
const id = zoo.coasters[0].id;
await pk(page, "showCoaster", id, true);
await page.waitForTimeout(700);
for (let i = 0; i < 30; i += 1) {
  if (!(await pk<boolean>(page, "flying"))) break;
  await page.waitForTimeout(50);
}
await page.waitForTimeout(200);

const cam = await pk<{ distance: number; polar: number; y: number }>(page, "camera");
check(cam.polar < 0.55, `Erste Schiene: Kamera von oben (polar=${cam.polar.toFixed(2)})`);
check(cam.distance >= 14 && cam.distance <= 20, `Erste Schiene: Abstand nah-mittel (${cam.distance.toFixed(1)})`);

const buildBtn = page.locator("#ride-panel .rp-compact [data-act=\"place\"]").first();
const gerade = page.locator("#ride-panel .rp-compact [data-quick=\"straight\"]");
check(await buildBtn.isVisible(), "Schiene bauen in der kompakten Leiste sichtbar");
check(await gerade.isVisible(), "Gerade in der kompakten Leiste sichtbar");

const panel = page.locator("#ride-panel");
const body = page.locator("#rp-body");
const panelBox = await panel.boundingBox();
const btnBox = await buildBtn.boundingBox();
const bodyScroll = await body.evaluate((el) => el.scrollTop);
check(bodyScroll === 0, "Panel startet ohne Scrollen");
check(!!panelBox && !!btnBox && btnBox.y >= panelBox.y && btnBox.y + btnBox.height <= panelBox.y + panelBox.height + 1, "Schiene bauen liegt im Panel-Viewport");

await e2e(page, "dismissUi");
await page.screenshot({ path: path.join(SHOTS, "01-erste-schiene-oben.png") });

await gerade.click();
await buildBtn.click();
await page.waitForTimeout(500);
for (let i = 0; i < 30; i += 1) {
  if (!(await pk<boolean>(page, "flying"))) break;
  await page.waitForTimeout(50);
}
const after = await e2e<{ coasters?: { pieces: string[] }[] }>(page, "zoo");
check(after.coasters![0].pieces[0] === "straight", "Gerade gebaut ohne Panel-Scroll");
const cam2 = await pk<{ polar: number }>(page, "camera");
check(cam2.polar > 0.75, `Nach erstem Teil wieder Seitenansicht (polar=${cam2.polar.toFixed(2)})`);

await page.screenshot({ path: path.join(SHOTS, "02-nach-gerade.png") });

await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
await page.keyboard.press("ArrowLeft");
await page.waitForTimeout(80);
await page.keyboard.press("ArrowUp");
await page.waitForTimeout(80);
const ride = await pk<{ piece: string }>(page, "ride");
check(ride.piece === "straight", `Pfeil hoch wählt Gerade trotz Panel-Scroll (${ride.piece})`);
const buildStill = await buildBtn.boundingBox();
const panelStill = await panel.boundingBox();
check(!!buildStill && !!panelStill && buildStill.y >= panelStill.y && buildStill.y + buildStill.height <= panelStill.y + panelStill.height + 2, "Schiene bauen bleibt nach Scrollen sticky sichtbar");
await page.screenshot({ path: path.join(SHOTS, "03-sticky-nach-scroll.png") });

await browser.close();
if (failures.length || errors.length) {
  console.error("FAIL", failures, errors.slice(0, 5));
  process.exit(1);
}
console.log(`schiene-sicht-shots: ok → ${SHOTS}`);
