import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const PORT = 4168;
const SHOTS = "/workspace/cityline-shots-0168";
await mkdir(SHOTS, { recursive: true });

const server = spawn("npx", ["tsx", "server/src/main.ts"], {
  cwd: "/workspace/cityline-0168",
  env: { ...process.env, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});

type E2E = Record<string, (...args: any[]) => any>;
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(
    ({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E[name] as (...a: unknown[]) => unknown)(...args),
    { name, args },
  ) as Promise<T>;

async function waitForServer(url: string, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Server did not start in time");
}

async function startFreshSolo(page: Page): Promise<void> {
  await page.goto(`http://127.0.0.1:${PORT}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("Daryoush");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15000 });
  }
  await page.locator("#lobby-create > summary").click().catch(() => undefined);
  await page.locator("#map-seed").fill("1842").catch(() => undefined);
  await page.locator("#solo-new").click();
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20000 });
  await page.waitForFunction(() => Boolean((window as Window & { __cityline?: { ready?: boolean } }).__cityline?.ready), undefined, { timeout: 30000 });
  await page.waitForTimeout(800);
  await e2e(page, "dismissUi").catch(() => undefined);
  // Pause the background simulation timer so worker ticks never race with E2E setup
  const pauseBtn = page.locator('#time-bar button[data-speed="0"], [data-speed="0"]').first();
  if (await pauseBtn.isVisible().catch(() => false)) {
    await pauseBtn.click().catch(() => undefined);
    await page.waitForTimeout(250);
  }
}

let browser;
try {
  await waitForServer(`http://127.0.0.1:${PORT}/`);
  browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  });

  const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await desktopCtx.newPage();
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console.error: " + msg.text());
  });

  await startFreshSolo(page);

  const area = await page.evaluate(() => {
    const e = (window as any).__citylineE2E;
    const { w } = e.tierparkCells();
    for (let y = 14; y < w - 18; y++) {
      for (let x = 14; x < w - 18; x++) {
        let ok = true;
        for (let dy = 0; dy < 5 && ok; dy++) {
          for (let dx = 0; dx < 7 && ok; dx++) {
            const r = e.placeReason(x + dx, y + dy, "cottage");
            if (r && r !== "Braucht ein Feld direkt an einer Straße.") ok = false;
          }
        }
        if (ok) return { x, y };
      }
    }
    return null;
  });
  assert.ok(area, "Need dry 7x5 inland area");

  const roadY = area.y + 2;
  const homeAX = area.x + 2, homeAY = roadY - 1;
  const homeBX = area.x + 3, homeBY = roadY - 1;
  const farmX = area.x + 5, farmY = roadY - 1;
  const compX = area.x + 4, compY = roadY + 1;

  const { homeA, homeB, compCell } = await page.evaluate(({ area, roadY }) => {
    const e = (window as any).__citylineE2E;
    e.grantTestResources();
    const rc: number[] = [];
    for (let dx = 0; dx < 7; dx++) rc.push(e.cellIndex(area.x + dx, roadY));
    e.apply({ type: "road", cells: rc });
    const powerCell = e.cellIndex(area.x, roadY - 1);
    const waterCell = e.cellIndex(area.x + 1, roadY - 1);
    const homeA = e.cellIndex(area.x + 2, roadY - 1);
    const homeB = e.cellIndex(area.x + 3, roadY - 1);
    const farmCell = e.cellIndex(area.x + 5, roadY - 1);
    const compCell = e.cellIndex(area.x + 4, roadY + 1);
    e.apply({ type: "service", index: powerCell, kind: 1 });
    e.apply({ type: "service", index: waterCell, kind: 2 });
    e.apply({ type: "line", cells: rc });
    e.apply({ type: "build", cells: [homeA], kind: "cottage" });
    e.apply({ type: "build", cells: [homeB], kind: "cottage" });
    e.apply({ type: "build", cells: [farmCell], kind: "farm" });
    e.stepTicks(2);
    return { homeA, homeB, compCell };
  }, { area, roadY });

  await e2e(page, "previewHour", 17.0, "clear").catch(() => undefined);
  await page.waitForTimeout(350);

  // --- SHOT 3: 03-house-upgrade-no-builder.png (NO Baufirma yet!) ---
  await e2e(page, "lookAt", homeAX, homeAY, 24, 0.86, 0.8, 0.35);
  await page.waitForTimeout(400);
  await e2e(page, "inspectCell", homeAX, homeAY);
  await page.locator(".insp-upg-alert").waitFor({ state: "visible", timeout: 5000 });
  const alertVisible = await page.locator(".insp-upg-alert").isVisible();
  assert.equal(alertVisible, true, "Should show Baufirma-nötig alert when no Baufirma exists");
  await page.screenshot({ path: `${SHOTS}/03-house-upgrade-no-builder.png` });
  console.log("Captured 03-house-upgrade-no-builder.png");

  // --- Build Baufirma (ServiceKind.Construction = 25), hire 3 workers, complete 4 upgrades + start 2 active sites! ---
  await page.evaluate(({ compCell, homeA, homeB }) => {
    const e = (window as any).__citylineE2E;
    e.apply({ type: "service", index: compCell, kind: 25 });
    e.apply({ type: "construction", index: compCell, action: "hire" });
    e.apply({ type: "construction", index: compCell, action: "hire" });
    e.apply({ type: "construction", index: compCell, action: "hire" });
    e.apply({ type: "houseUpgrade", index: homeA, upgrade: "pool" });
    e.apply({ type: "houseUpgrade", index: homeA, upgrade: "solar" });
    e.apply({ type: "houseUpgrade", index: homeA, upgrade: "greenhouse" });
    e.stepTicks(20);
    e.apply({ type: "houseUpgrade", index: homeA, upgrade: "pavilion" });
    e.stepTicks(18);
    // Active construction sites so both homeA and Baufirma show live progress & yellow-helmet worker!
    e.apply({ type: "houseUpgrade", index: homeA, upgrade: "garage" });
    e.apply({ type: "houseUpgrade", index: homeB, upgrade: "pool" });
    e.stepTicks(6);
  }, { compCell, homeA, homeB });

  await e2e(page, "inspectCell", homeAX, homeAY);
  await page.waitForFunction(() => document.querySelectorAll(".insp-upg-row.done").length >= 3, undefined, { timeout: 25000 });
  // Start Pavilion & Garage so we see completed Pool+Solar+Greenhouse AND live construction!
  await e2e(page, "apply", { type: "houseUpgrade", index: homeA, upgrade: "pavilion" });
  await e2e(page, "apply", { type: "houseUpgrade", index: homeB, upgrade: "pool" });
  await e2e(page, "setHour", 16.8);
  await page.waitForTimeout(900);

  // --- SHOT 2: 02-house-upgrades-pool.png (bright rear close-up showing completed Pool + Swimmers + Lounger + Solar + Greenhouse + active Pavilion site + Inspector!) ---
  await e2e(page, "lookAt", homeAX + 0.25, homeAY - 0.95, 22, 0.56, 0.0, Math.PI - 0.22);
  await e2e(page, "inspectCell", homeAX, homeAY);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/02-house-upgrades-pool.png` });
  console.log("Captured 02-house-upgrades-pool.png");

  // --- SHOT 1: 01-construction-company.png (bright close-up on 3D Baufirma left-center + open Baufirma inspector right!) ---
  await e2e(page, "setHour", 14.0);
  await e2e(page, "lookAt", compX + 0.55, compY, 21, 0.76, 0.6, 0.35);
  await e2e(page, "inspectCell", compX, compY);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/01-construction-company.png` });
  console.log("Captured 01-construction-company.png");

  // --- SHOT 4: 04-farm-workers.png (bright close-up on Farm wheat fields with visible 3D workers in denim overalls & straw hats!) ---
  await e2e(page, "setHour", 13.5);
  await page.locator("#inspector .close, #close-inspect, #inspector button[aria-label]").first().click({ timeout: 1500 }).catch(() => undefined);
  await e2e(page, "lookAt", farmX, farmY + 0.35, 19, 0.74, 0.4, 0.18);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${SHOTS}/04-farm-workers.png` });
  console.log("Captured 04-farm-workers.png");

  // --- SHOT 5: 05-mobile-375.png (Mobile 375x812 with House Upgrades inspector & untouched #topbar) ---
  await page.setViewportSize({ width: 375, height: 812 });
  await e2e(page, "previewHour", 17.0, "clear").catch(() => undefined);
  await e2e(page, "lookAt", homeAX, homeAY, 22, 0.84, 0.5, Math.PI + 0.35);
  await e2e(page, "inspectCell", homeAX, homeAY);
  await page.waitForTimeout(700);

  const tbRect = await page.evaluate(() => {
    const tb = document.getElementById("topbar");
    const r = tb?.getBoundingClientRect();
    return r ? { w: Math.round(r.width), h: Math.round(r.height), vw: window.innerWidth } : null;
  });
  console.log("Mobile #topbar rect:", JSON.stringify(tbRect));
  await page.screenshot({ path: `${SHOTS}/05-mobile-375.png` });
  assert.ok(tbRect && tbRect.w <= tbRect.vw + 2 && tbRect.h > 20, "#topbar must remain intact on 375x812");
  console.log("Captured 05-mobile-375.png");

  assert.equal(errors.length, 0, "Console/page errors: " + errors.join("; "));
  console.log("ALL 5 PLAYWRIGHT VERIFICATION SCREENSHOTS CAPTURED WITH 0 ERRORS!");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
