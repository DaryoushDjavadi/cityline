// Isometric city comparison: same save (seed 1842 look showcase) and cameras on any client build.
// BASE=http://127.0.0.1:8812 PREFIX=iso OUT=/workspace/cityline-shots/egoperspektive npx tsx scripts/iso-compare.mts
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.BASE ?? "http://127.0.0.1:8812";
const PREFIX = process.env.PREFIX ?? "iso";
const OUT = process.env.OUT ?? "/workspace/cityline-shots/egoperspektive";
mkdirSync(OUT, { recursive: true });
const E = <T,>(page: Page, name: string, ...args: unknown[]) => page.evaluate(({ name, args }) => (window as unknown as { __citylineE2E: Record<string, (...a: unknown[]) => unknown> }).__citylineE2E[name](...args), { name, args }) as Promise<T>;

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
  await E(page, "dismissUi");
  await page.evaluate(() => { for (const id of ["#life-toast", "#toast", "#pk-toast", "#status"]) { const el = document.querySelector<HTMLElement>(id); if (el) el.hidden = true; } });
}

const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
for (const [tag, w, h, mobile] of [["desk", 1280, 800, false], ["mobil", 390, 844, true]] as const) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  await boot(page);
  await E(page, "showcase", 9);
  await page.waitForTimeout(1500);
  await clean(page);
  const width = await E<number>(page, "cellIndex", 0, 1);
  const cx = Math.round(width / 2 - 12);
  const cy = Math.round(width / 2 - 2);
  const shot = (name: string) => page.screenshot({ path: path.join(OUT, `${PREFIX}-${name}.png`) });
  if (!mobile) {
    await shot("uebersicht");
    await E(page, "lookAt", cx, cy, 34, 0.95, 0, 0.6);
    await page.waitForTimeout(900);
    await shot("strasse");
    await E(page, "lookAt", cx, cy, 20, 0.9, 0, 0.6);
    await page.waitForTimeout(900);
    await shot("nah");
    await E(page, "lookAt", cx, cy, 34, 0.95, 0, 0.6);
    await E(page, "setHour", 22);
    await page.waitForTimeout(1800);
    await shot("nacht");
  } else {
    await E(page, "lookAt", cx, cy, 34, 0.95, 0, 0.6);
    await page.waitForTimeout(900);
    await shot("mobil");
  }
  await ctx.close();
}
await browser.close();
