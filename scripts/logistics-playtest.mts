import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";

const PORT = 4146;
const SHOTS = "/workspace/cityline-shots-0146";
await mkdir(SHOTS, { recursive: true });

const server = spawn("npx", ["tsx", "server/src/main.ts"], {
  cwd: "/workspace/cityline-0146",
  env: { ...process.env, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});

type E2E = Record<string, (...args: any[]) => any>;
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E[name] as (...a: unknown[]) => unknown)(...args), { name, args }) as Promise<T>;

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

let browser;
try {
  await waitForServer("http://127.0.0.1:" + PORT + "/");
  browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
  });

  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });

  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console.error: " + msg.text());
  });

  await page.goto("http://127.0.0.1:" + PORT + "/?e2e=1&gfx=high", { waitUntil: "networkidle" });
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

  // Dismiss any welcome/quest toasts for crisp screenshots
  await e2e(page, "dismissUi").catch(() => undefined);
  // Set clear midday look so screenshots are bright and sharp
  await e2e(page, "previewHour", 13, "clear").catch(() => undefined);

  // 1. Open build menu & select Logistik tab
  const logiTab = page.locator("#build-tab-logistics");
  if (!(await logiTab.isVisible().catch(() => false))) {
    const toggle = page.locator("#toggle-rail").first();
    if (await toggle.isVisible().catch(() => false)) {
      await toggle.click();
      await page.waitForTimeout(250);
    }
  }
  await logiTab.click();
  await page.waitForTimeout(450);

  const tabMetrics = await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll<HTMLElement>("#build-tabs .build-tab"));
    return tabs.map((t) => {
      const r = t.getBoundingClientRect();
      return {
        id: t.id,
        text: t.textContent?.trim(),
        left: Math.round(r.left),
        right: Math.round(r.right),
        width: Math.round(r.width),
        height: Math.round(r.height),
        clipped: r.right > window.innerWidth + 1 || r.left < -1,
      };
    });
  });
  console.log("TAB METRICS (375px):", JSON.stringify(tabMetrics));
  assert.equal(tabMetrics.length, 4, "Expected 4 clear build tabs");
  assert.ok(tabMetrics.every((t) => !t.clipped), "No build tab should be clipped on 375px");

  await page.screenshot({ path: SHOTS + "/01-build-menu-logistics.png" });

  // 2. Build a connected logistics town
  const inland = await e2e<{ x: number; y: number }>(page, "findInland");
  assert.ok(inland, "Need inland spot");
  const area = { x: inland.x, y: inland.y };
  await e2e(page, "lookAt", area.x + 4, area.y + 2, 70, 0.8);
  assert.ok(area, "Need free land area");
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);

  // Give funds & wood so we can build the full chain
  await e2e(page, "setFunds", 250000).catch(() => undefined);
  await page.evaluate(() => {
    const e = (window as unknown as Record<string, any>).__citylineE2E;
    e.grant?.(250000);
  });

  const road: number[] = [];
  for (let dx = 0; dx <= 9; dx++) road.push(await idx(area.x + dx, area.y + 2));
  for (let dy = 3; dy <= 5; dy++) {
    road.push(await idx(area.x, area.y + dy));
    road.push(await idx(area.x + 9, area.y + dy));
  }
  for (let dx = 0; dx <= 9; dx++) road.push(await idx(area.x + dx, area.y + 5));

  console.log("ROAD APPLY:", JSON.stringify(await e2e(page, "apply", { type: "road", cells: road })));
  console.log("POWER APPLY:", JSON.stringify(await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 1 })));
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 2, area.y + 1), kind: 2 }); // Water
  await e2e(page, "apply", { type: "line", cells: road.slice(0, 10) });

  const depotX = area.x + 4, depotY = area.y + 1;
  const lumberX = area.x + 6, lumberY = area.y + 1;
  const farmX = area.x + 7, farmY = area.y + 1;
  const mineX = area.x + 8, mineY = area.y + 1;
  const factoryX = area.x + 2, factoryY = area.y + 3;
  const shopX = area.x + 5, shopY = area.y + 3;
  const home1X = area.x + 7, home1Y = area.y + 3;

  // Build with REAL starting budget (40k €, 50 wood)!
  const results = [
    ["lumber", await e2e(page, "apply", { type: "build", cells: [await idx(lumberX, lumberY)], kind: "lumber" })],
    ["spedition", await e2e(page, "apply", { type: "service", index: await idx(depotX, depotY), kind: 24 })],
    ["farm", await e2e(page, "apply", { type: "build", cells: [await idx(farmX, farmY)], kind: "farm" })],
    ["mine", await e2e(page, "apply", { type: "build", cells: [await idx(mineX, mineY)], kind: "mine" })],
    ["workshop", await e2e(page, "apply", { type: "build", cells: [await idx(factoryX, factoryY)], kind: "workshop" })],
    ["shop", await e2e(page, "apply", { type: "build", cells: [await idx(shopX, shopY)], kind: "shop" })],
    ["cottage", await e2e(page, "apply", { type: "build", cells: [await idx(home1X, home1Y)], kind: "cottage" })],
  ];
  console.log("AREA:", JSON.stringify(area));
  console.log("STATS:", JSON.stringify(await e2e(page, "stats")));
  console.log("ROAD CELL INFO:", JSON.stringify(await e2e(page, "cellInfo", await idx(area.x + 4, area.y + 2))));
  console.log("DEPOT CELL INFO:", JSON.stringify(await e2e(page, "cellInfo", await idx(depotX, depotY))));
  console.log("STATUS TEXT:", await page.locator("#status").innerText().catch(() => ""));
  console.log("BUILD RESULTS:", JSON.stringify(results));

  // Close build menu, focus Spedition, open Spedition inspector
  await page.locator("#toggle-rail").click();
  await page.waitForTimeout(200);
  await e2e(page, "lookAt", depotX, depotY, 54, 0.85).catch(() => undefined);
  await e2e(page, "inspectCell", depotX, depotY);
  await page.waitForTimeout(450);

  // 3. Hire 3 drivers via real UI clicks!
  const hireBtn = page.locator('[data-action="hire-driver"]');
  await hireBtn.waitFor({ state: "visible", timeout: 5000 });
  for (let i = 0; i < 3; i++) {
    await hireBtn.click();
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(450);

  const depotText = await page.locator("#inspector").innerText();
  console.log("SPEDITION INSPECTOR:", depotText.replace(/\s+/g, " ").slice(0, 320));
  assert.ok(depotText.includes("3 / 4"), "Expected 3 / 4 drivers in Spedition inspector");

  // Dismiss transient achievement toast if it popped during setup
  await page.evaluate(() => {
    for (const sel of ["#ach-toast", "#life-toast", "#toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) el.hidden = true;
    }
    const closeBtns = document.querySelectorAll<HTMLElement>(".toast-close, .rank-close, .ach-close");
    closeBtns.forEach((b) => b.click());
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: SHOTS + "/02-spedition-inspector.png" });

  // 4. Close inspector & let simulation run several cycles
  await page.locator("#insp-close").click();
  await page.waitForTimeout(7000);

  const debugAfter = await e2e<Record<string, number>>(page, "logisticsDebug");
  console.log("LOGISTICS DEBUG AFTER 7s:", JSON.stringify(debugAfter));
  assert.ok(debugAfter.trucks >= 1, "Expected active trucks on roads");
  assert.ok(debugAfter.renderedTrucks >= 1, "Expected rendered 3D trucks");

  // 5. Frame a moving 3D truck and TAP it on the canvas!
  const framed = await e2e<boolean>(page, "lookAtTruck", 34, 0.82);
  assert.equal(framed, true, "Should frame a moving truck");
  await page.waitForTimeout(250);
  const tapPos = await e2e<{ x: number; y: number; id: number } | null>(page, "firstTruckScreen");
  console.log("TRUCK SCREEN POS:", JSON.stringify(tapPos));
  assert.ok(tapPos, "Expected a truck visible on screen");
  await page.mouse.click(tapPos.x, tapPos.y);
  await page.waitForTimeout(450);

  const inspectKind = await page.evaluate(() => document.getElementById("inspector")?.dataset.kind ?? "");
  const truckCardText = await page.locator("#inspector").innerText();
  console.log("CLICKED TRUCK INSPECT KIND:", inspectKind);
  console.log("TRUCK CARD:", truckCardText.replace(/\s+/g, " ").slice(0, 320));
  assert.equal(inspectKind, "truck", "Clicking 3D truck must open truck card");

  await page.screenshot({ path: SHOTS + "/03-truck-clicked.png" });

  // Verify supply-chain banner on Factory
  await e2e(page, "inspectCell", factoryX, factoryY);
  await page.waitForTimeout(300);
  const factorySupply = await page.locator(".insp-supply-line").innerText();
  console.log("FACTORY SUPPLY LINE:", factorySupply);
  assert.ok(factorySupply.includes("Waren"), "Factory should display supply-chain banner");

  // 6. Close inspector & take scenic city logistics overview screenshot
  await page.locator("#insp-close").click();
  await page.evaluate(() => {
    const st = document.getElementById("status");
    if (st) st.hidden = true;
  });
  await e2e(page, "lookAt", area.x + 5, area.y + 2, 86, 0.76).catch(() => undefined);
  await page.waitForTimeout(650);
  await page.screenshot({ path: SHOTS + "/04-city-logistics-overview.png" });

  console.log("CONSOLE/PAGE ERRORS:", errors.length, errors);
  assert.equal(errors.length, 0, "Unexpected errors: " + errors.join("; "));
  console.log("PLAYTEST PASSED!");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}