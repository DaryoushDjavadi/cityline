/** Build a road on a 16×16 chunk edge and screenshot desktop + phone portrait. */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const PORT = Number(process.env.LOOK_PORT ?? 4173);
const OUT = process.env.LOOK_OUT ?? "/opt/cursor/artifacts/chunk-seams";
const BASE = process.env.CITYLINE_CLIENT ?? `http://127.0.0.1:${PORT}`;

type E2e = {
  ready?: boolean;
  syncMs?: number;
  paintedCells?: number;
  dirtyChunks?: number;
};

async function waitReady(page: Page): Promise<void> {
  await page.waitForFunction(() => Boolean((window as Window & { __cityline?: { ready?: boolean } }).__cityline?.ready), { timeout: 60_000 });
  await page.waitForTimeout(1200);
}

async function seamShot(page: Page, name: string): Promise<E2e> {
  await waitReady(page);
  const before = await page.evaluate(() => (window as unknown as { __cityline?: E2e }).__cityline ?? {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}-before.png`, type: "png", timeout: 120_000 });
  const after = await page.evaluate(() => {
    const e2e = (window as unknown as {
      __citylineE2E?: {
        apply: (c: unknown) => { funds: number; revision?: number };
        findArea: (w: number, h: number) => { x: number; y: number } | null;
        focusWorld: (x: number, z: number, d?: number) => void;
      };
    }).__citylineE2E;
    if (!e2e) throw new Error("no e2e");
    const width = 128;
    const spot = e2e.findArea(5, 1);
    if (!spot) throw new Error("no grass");
    const cells: number[] = [];
    for (let i = 0; i < 5; i += 1) cells.push(spot.y * width + spot.x + i);
    const placed = e2e.apply({ type: "road", cells });
    const wx = (spot.x + 2 - width / 2 + 0.5) * 10;
    const wz = (spot.y - width / 2 + 0.5) * 10;
    e2e.focusWorld(wx, wz, 48);
    const probe = (window as unknown as { __cityline?: E2e }).__cityline ?? {};
    return { ...probe, revision: placed.revision, funds: placed.funds };
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}-after.png`, type: "png", timeout: 120_000 });
  console.log(`${name} beforeSync=${before.syncMs} afterSync=${after.syncMs} painted=${after.paintedCells} chunks=${after.dirtyChunks} rev=${(after as E2e & { revision?: number }).revision}`);
  return after;
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await desktop.goto(`${BASE}/?preview=look&hud=0&e2e=1&gfx=high&hour=9`, { waitUntil: "networkidle" });
  const d = await seamShot(desktop, "desktop");
  await desktop.close();

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  await phone.goto(`${BASE}/?preview=look&hud=0&e2e=1&gfx=high&hour=9`, { waitUntil: "networkidle" });
  const p = await seamShot(phone, "phone");
  await phone.close();
  await browser.close();
  writeFileSync(`${OUT}/sync.txt`, `desktop syncMs=${d.syncMs} painted=${d.paintedCells} chunks=${d.dirtyChunks}\nphone syncMs=${p.syncMs} painted=${p.paintedCells} chunks=${p.dirtyChunks}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
