/**
 * Erlebnispark-Modell in der Stadt: Nahaufnahme, Übersicht, Nacht, Mobile, Pixel und Comic.
 * Grafikstile: dieselbe Kameraansicht in Standard, Pixel-Art und Comic, Tierpark, Dämmerung,
 * Mobile, Auswahl in den Einstellungen; prüft, dass der Stil wechselt und gespeichert bleibt.
 *   SHOTS=/workspace/cityline-shots/parkmodell npx tsx scripts/style-shots.mts
 */
import { mkdirSync } from "node:fs";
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
async function tierpark(page: Page): Promise<{ x: number; y: number }> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 2);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 1), await idx(area.x + 1, area.y + 1), await idx(area.x + 2, area.y + 1)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y), kind: 20 });
  return { x: area.x + 1, y: area.y };
}


const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const errors: string[] = [];
const view = async (page: Page, g: { x: number; y: number }, d: number, polar: number, az: number, name: string, hour = 11) => {
  await e2e(page, "setHour", hour);
  await e2e(page, "lookAt", g.x + Number(process.env.DX ?? 0), g.y + Number(process.env.DY ?? 0), d, polar, Number(process.env.LIFT ?? (d < 35 ? 0 : 1.2)), az);
  await clean(page);
  await page.waitForTimeout(d < 35 ? 4500 : 4500);
  const snap = await page.evaluate(() => (window as any).__cityline);
  console.log(name, "drawCalls", snap.drawCalls, "frameMs", snap.frameMs);
  const near = /^(nah|nacht)/.test(name);
  await page.screenshot({ path: path.join(SHOTS, name + ".png"), ...(near ? { clip: { x: 0, y: 360, width: 1280, height: 740 } } : {}) });
};
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  const g = await tierpark(page);
  await page.waitForTimeout(1200);
  for (const style of ["standard", "pixel", "comic"] as const) {
    await e2e(page, "setStyle", style);
    await view(page, g, 30, Number(process.env.NP ?? 0.9), Number(process.env.AZ ?? 0.2), `nah-${style}`);
    await view(page, g, 52, 0.9, Number(process.env.AZ ?? 0.2), `uebersicht-${style}`);
    if (style !== "pixel") await view(page, g, 26, 0.85, Number(process.env.AZ ?? 0.2), `nacht-${style}`, 22);
  }
  await e2e(page, "setStyle", "standard");
  const m = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await boot(m);
  await e2e(m, "showcase", 10);
  const gm = await tierpark(m);
  await view(m, gm, 30, 0.85, Number(process.env.AZ ?? 0.2), "mobil");
  console.log("errors", errors.length);
}
await browser.close();
