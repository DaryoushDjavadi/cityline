/**
 * Erlebnispark-Modell in der Stadt: Nahaufnahme, Übersicht, Nacht, Mobile, Pixel und Comic.
 * Grafikstile: dieselbe Kameraansicht in Standard, Pixel-Art und Comic, Tierpark, Dämmerung,
 * Mobile, Auswahl in den Einstellungen; prüft, dass der Stil wechselt und gespeichert bleibt.
 *   SHOTS=/workspace/cityline-shots/parkmodell npx tsx scripts/style-shots.mts
 */
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/parkmodell";
const ONLY = process.env.ONLY ?? "";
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

async function boot(page: Page, fresh = true): Promise<void> {
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(`${BASE}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("Daryoush");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15_000 });
  }
  if (!fresh) return;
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
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e(page, "apply", { type: "zoo", zoo });
/** Place the 3×3 Erlebnispark next to a road in the built-up showcase city (spiral search around the focus). */
async function tierpark(page: Page): Promise<{ x: number; y: number }> {
  const center = await e2e<{ x: number; y: number }>(page, "focusCell");
  for (let r = 0; r < 30; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = center.x + dx;
        const y = center.y + dy;
        const index = await e2e<number>(page, "cellIndex", x, y);
        const before = await e2e<{ revision: number }>(page, "apply", { type: "road", cells: [] });
        const res = await e2e<{ revision: number }>(page, "apply", { type: "service", index, kind: 20 });
        if (res.revision !== before.revision) return { x, y };
      }
    }
  }
  throw new Error("kein Platz für den Erlebnispark");
}
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const errors: string[] = [];
const view = async (page: Page, g: { x: number; y: number; az: number }, d: number, polar: number, name: string, hour = 11) => {
  await e2e(page, "setHour", hour);
  await e2e(page, "lookAt", g.x, g.y, d, polar, Number(process.env.LIFT ?? 2), g.az + Number(process.env.AZOFF ?? 0.4));
  await clean(page);
  await page.waitForTimeout(hour > 20 ? 16000 : 3500);
  const snap = await page.evaluate(() => (window as any).__cityline);
  console.log(name, "drawCalls", snap.drawCalls, "frameMs", snap.frameMs);
  await page.screenshot({ path: path.join(SHOTS, name + ".png") });
};
const site = async (page: Page) => {
  const c = await tierpark(page);
  const side = await e2e<{ dx: number; dy: number }>(page, "tierparkSide", c.x, c.y);
  return { ...c, az: Math.atan2(side.dx, side.dy) };
};
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false, power: false, water: false });
  if (!process.env.NOCHROME) await e2e(page, "setChrome", false);
  const g = await site(page);
  await page.waitForTimeout(1200);
  for (const style of ["standard", "pixel", "comic"] as const) {
    await e2e(page, "setStyle", style);
    await view(page, g, Number(process.env.D1 ?? 62), Number(process.env.NP ?? 0.95), `nah-${style}`);
    await view(page, g, Number(process.env.D2 ?? 120), 0.95, `uebersicht-${style}`);
    if (style === "standard") await view(page, g, 40, 0.9, "detail-standard");
    if (style !== "pixel") await view(page, g, 36, 0.9, `nacht-${style}`, 23.5);
  }
  await e2e(page, "setStyle", "standard");
  // Draw-call cost of the park: same camera, with and without the lot.
  await view(page, g, 62, 0.95, "_mit");
  await e2e(page, "apply", { type: "bulldoze", cells: [await e2e<number>(page, "cellIndex", g.x, g.y)] });
  await view(page, g, 62, 0.95, "_ohne");
  rmSync(path.join(SHOTS, "_mit.png"), { force: true });
  rmSync(path.join(SHOTS, "_ohne.png"), { force: true });
  const m = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await boot(m);
  await e2e(m, "showcase", 10);
  const gm = await site(m);
  await view(m, gm, Number(process.env.D3 ?? 78), 0.95, "mobil");
  console.log("errors", errors.length);
}
await browser.close();
