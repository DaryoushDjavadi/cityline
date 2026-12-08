/**
 * Mobile long-press → Zu Fuß context menu smoke check.
 *   npx tsx scripts/walk-longpress-check.mts
 */
import { chromium, type BrowserContext, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:5173";
const failures: string[] = [];
const check = (ok: unknown, label: string) => {
  if (!ok) failures.push(label);
  console.log(`${ok ? "✓" : "✗"} ${label}`);
};
type E2E = Record<string, (...args: any[]) => any>;
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E[name] as (...a: unknown[]) => unknown)(...args), { name, args }) as Promise<T>;
const wait = (page: Page, ms: number) => page.waitForTimeout(ms);

async function boot(page: Page): Promise<void> {
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(`${BASE}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("Langdruck");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15_000 });
  }
  await page.locator("#lobby-create > summary").click().catch(() => undefined);
  await page.locator("#map-seed").fill("1842");
  await page.locator("#solo-new").click();
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForFunction(() => Boolean((window as Window & { __cityline?: { ready?: boolean } }).__cityline?.ready), undefined, { timeout: 40_000 });
}

const sessions = new Map<Page, Awaited<ReturnType<BrowserContext["newCDPSession"]>>>();
async function touch(ctx: BrowserContext, p: Page, type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number, id = 0) {
  let s = sessions.get(p);
  if (!s) {
    s = await ctx.newCDPSession(p);
    sessions.set(p, s);
  }
  await s.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: type === "touchEnd" ? [] : [{ x: x!, y: y!, id }],
  });
}

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();
page.on("pageerror", (err) => console.log("pageerror:", String(err)));

await boot(page);
await e2e(page, "dismissUi");
await wait(page, 300);

check(!(await page.locator("#toggle-walk").isVisible()), "Mobil: Zu-Fuß-Knopf versteckt");

const area = await e2e<{ x: number; y: number } | null>(page, "findArea", 3, 3);
check(!!area, `freie Fläche ${area?.x},${area?.y}`);
if (!area) process.exit(1);

const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
const cells = [
  await idx(area.x, area.y + 1),
  await idx(area.x + 1, area.y + 1),
  await idx(area.x + 2, area.y + 1),
];
await e2e(page, "apply", { type: "road", cells });
await e2e(page, "lookAt", area.x + 1, area.y + 1, 42, 0.95);
await wait(page, 400);
await e2e(page, "dismissUi");

const aim = await e2e<{ x: number; y: number } | null>(page, "cellScreen", area.x + 1, area.y + 1);
check(!!aim && aim.x > 20 && aim.y > 20, `cellScreen ${aim?.x?.toFixed?.(0)},${aim?.y?.toFixed?.(0)}`);
if (!aim) process.exit(1);
const sx = aim.x;
const sy = aim.y;

await touch(ctx, page, "touchStart", sx, sy);
await wait(page, 120);
await touch(ctx, page, "touchEnd");
await wait(page, 200);
check(!(await page.locator(".map-ctx:not([hidden])").count()), "Kurztipp öffnet kein Menü");

await touch(ctx, page, "touchStart", sx, sy);
await wait(page, 700);
const menuOpen = (await page.locator(".map-ctx:not([hidden])").count()) > 0;
check(menuOpen, "Langdruck öffnet Kontextmenü");
await page.screenshot({ path: "/opt/cursor/artifacts/zu-fuss-langdruck-menu.png", fullPage: false });
await touch(ctx, page, "touchEnd");
await wait(page, 200);

const item = page.locator(".map-ctx-item", { hasText: "Zu Fuß" });
check(await item.isVisible(), "Menüeintrag „Zu Fuß“ sichtbar");
await item.tap();
await wait(page, 600);
const walk = await e2e<{ active: boolean }>(page, "walkState");
check(walk.active, "Zu Fuß aktiv nach Menütipp");
await page.screenshot({ path: "/opt/cursor/artifacts/zu-fuss-langdruck-active.png", fullPage: false });

await browser.close();
if (failures.length) {
  console.error(`FAILED (${failures.length}):`, failures.join(" | "));
  process.exit(1);
}
console.log("walk-longpress-check: ok");
