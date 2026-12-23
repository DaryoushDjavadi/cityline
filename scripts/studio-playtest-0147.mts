import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PORT = 5197;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = "/workspace/cityline-shots-0147";
fs.mkdirSync(SHOTS, { recursive: true });

async function waitForServer(url: string, timeoutMs = 25000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error("Vite server did not start in time");
}

async function main(): Promise<void> {
  const vite = spawn("npx", ["vite", "--port", String(PORT), "--host", "127.0.0.1", "--strictPort"], {
    cwd: "/workspace/cityline-0147/client",
    stdio: "pipe",
  });
  try {
    await waitForServer(BASE);
    const browser = await chromium.launch({
      args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
    });
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.addInitScript({ content: "window.__name = (fn) => fn; localStorage.setItem('cityline-name', 'Studio');" });

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("ERR_CONNECTION_REFUSED")) {
        consoleErrors.push(msg.text());
        console.error("[BROWSER ERR]", msg.text());
      }
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));

    await page.goto(`${BASE}/?e2e=1&preview=look&run=1&hour=10&gfx=high`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean((window as any).__cityline?.ready && (window as any).__citylineE2E), { timeout: 60000 });
    await page.waitForTimeout(2500);

    const setupInfo = await page.evaluate(() => {
      const e2e = (window as any).__citylineE2E;
      e2e.grantTestResources();
      e2e.setProgress({ rank: 3 });
      e2e.dismissUi?.();
      const area = e2e.findArea(9, 4);
      if (!area) return { ok: false, reason: "no area" };
      const { x, y } = area;
      const roadY = y + 2;
      const roadCells: number[] = [];
      for (let dx = 0; dx < 9; dx += 1) roadCells.push(e2e.cellIndex(x + dx, roadY));
      e2e.runCmd({ type: "road", cells: roadCells });
      e2e.runCmd({ type: "service", index: e2e.cellIndex(x, roadY - 1), kind: 1 });
      e2e.runCmd({ type: "service", index: e2e.cellIndex(x + 1, roadY - 1), kind: 2 });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 2, roadY - 1)], kind: "farm" });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 3, roadY - 1)], kind: "mine" });
      const depotIdx = e2e.cellIndex(x + 4, roadY - 1);
      e2e.runCmd({ type: "service", index: depotIdx, kind: 24 });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 5, roadY - 1)], kind: "factory" });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 6, roadY - 1)], kind: "shop" });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 7, roadY - 1)], kind: "lumber" });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 3, roadY + 1)], kind: "cottage" });
      e2e.runCmd({ type: "build", cells: [e2e.cellIndex(x + 5, roadY + 1)], kind: "cottage" });
      e2e.runCmd({ type: "service", index: e2e.cellIndex(x + 2, roadY + 1), kind: 10 });
      e2e.runCmd({ type: "service", index: e2e.cellIndex(x + 4, roadY + 1), kind: 10 });
      e2e.runCmd({ type: "service", index: e2e.cellIndex(x + 6, roadY + 1), kind: 10 });
      e2e.runCmd({ type: "logistics", index: depotIdx, action: "hire" });
      e2e.runCmd({ type: "logistics", index: depotIdx, action: "hire" });
      e2e.lookAt(x + 3.2, roadY - 0.3, 40, 0.94, 2.4, 0.22);
      return { ok: true, x, y, roadY, depotIdx };
    });
    console.log("SETUP:", JSON.stringify(setupInfo));
    await page.waitForTimeout(1400);
    // Cleanly dismiss any quest/achievement toast for unobstructed 3D inspection
    await page.evaluate(() => {
      for (const sel of ["#life-toast", "#toast", "#pk-toast", ".quest-nudge", ".order-toast", ".milestone-toast"]) {
        document.querySelectorAll<HTMLElement>(sel).forEach((el) => { el.style.display = "none"; });
      }
      // Also hide any cream reward popup card that might have popped on building placement
      document.querySelectorAll<HTMLElement>("div").forEach((el) => {
        if (el.textContent?.includes("AUFTRAG ERLEDIGT") && el.offsetHeight > 60 && el.offsetHeight < 260) {
          el.style.display = "none";
        }
      });
    });

    // 1. Daytime close-up of Farm, Mine, Spedition & Street Lanterns + 2-frame animation verification
    const shotA = await page.screenshot({ path: path.join(SHOTS, "01-farm-mine-day.png") });
    await page.waitForTimeout(1200);
    const shotB = await page.screenshot();
    let diffBytes = 0;
    const minLen = Math.min(shotA.length, shotB.length);
    for (let i = 0; i < minLen; i += 1) if (shotA[i] !== shotB[i]) diffBytes += 1;
    console.log("ANIMATION VERIFICATION (locked camera, 1.2s apart):", JSON.stringify({
      lenA: shotA.length, lenB: shotB.length, diffBytes, animated: shotA.length !== shotB.length || diffBytes > 500,
    }));

    // 2. Nighttime close-up (hour = 22)
    await page.evaluate(() => (window as any).__citylineE2E.previewHour(22, "clear"));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SHOTS, "02-farm-mine-night.png") });

    // 3. Driving 3D trucks + live Parkschild Delivery Popup!
    await page.evaluate((info: any) => {
      const e2e = (window as any).__citylineE2E;
      e2e.previewHour(11, "clear");
      e2e.lookAt(info.x + 4.8, info.roadY - 0.5, 58, 0.92, 3.2, 0.2);
    }, setupInfo);
    await page.waitForTimeout(550);
    let popupText = "";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await page.evaluate(() => (window as any).__citylineE2E.stepTicks(1));
      await page.waitForTimeout(180);
      popupText = await page.evaluate(() => {
        const el = document.querySelector(".cl-delivery-pop");
        return el ? (el.textContent ?? "") : "";
      });
      if (popupText) break;
    }
    const logDbg = await page.evaluate(() => ({
      dbg: (window as any).__citylineE2E.logisticsDebug(),
      hostChildren: document.querySelector(".cl-delivery-popups")?.children.length ?? -1,
    }));
    console.log("DELIVERY POPUP CAPTURED:", popupText || "(none)", JSON.stringify(logDbg));
    await page.screenshot({ path: path.join(SHOTS, "03-logistics-delivery-feedback.png") });

    // 4. Close-up of individualized City Residents
    const framedRes = await page.evaluate(() => {
      const e2e = (window as any).__citylineE2E;
      return { ok: e2e.lookAtResident(14, 1.06), life: e2e.life() };
    });
    console.log("RESIDENTS FRAMED:", JSON.stringify(framedRes));
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(SHOTS, "04-residents-closeup.png") });

    // 5. Mobile City HUD + Build Menu open (375x812)
    await page.evaluate((info: any) => {
      const e2e = (window as any).__citylineE2E;
      e2e.lookAt(info.x + 4, info.roadY, 48, 0.92, 3.2, 0.35);
      const dockBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("#dock button, .dock button"));
      const buildBtn = dockBtns.find((b) => /bau/i.test(b.title || b.getAttribute("aria-label") || b.textContent || "")) ?? dockBtns[dockBtns.length - 1];
      if (buildBtn) buildBtn.click();
    }, setupInfo);
    await page.waitForTimeout(700);
    const perfAndHud = await page.evaluate(() => {
      const p = (window as any).__cityline ?? {};
      const tb = document.querySelector("#topbar")?.getBoundingClientRect();
      return {
        frameMs: Number((p.frameMs ?? 0).toFixed(2)),
        updateMs: Number((p.updateMs ?? 0).toFixed(2)),
        topbar: tb ? { w: Math.round(tb.width), h: Math.round(tb.height) } : null,
      };
    });
    console.log("PERF & HUD (Mobile 375x812):", JSON.stringify(perfAndHud));
    await page.screenshot({ path: path.join(SHOTS, "05-city-mobile-ux.png") });

    // 6. Erlebnispark view (375x812) — find valid Tierpark spot around focus & open it
    const openedPark = await page.evaluate(() => {
      const e2e = (window as any).__citylineE2E;
      e2e.setProgress({ rank: 3 });
      if (e2e.openParkView()) return { ok: true, existed: true };
      const center = e2e.focusCell();
      for (let r = 0; r < 28; r += 1) {
        for (let dy = -r; dy <= r; dy += 1) {
          for (let dx = -r; dx <= r; dx += 1) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x = center.x + dx;
            const y = center.y + dy;
            if (x < 3 || y < 3 || x > 60 || y > 60) continue;
            const idx = e2e.cellIndex(x, y);
            const res = e2e.runCmd({ type: "service", index: idx, kind: 20 });
            if (res.ok) {
              e2e.stepTicks(2);
              const opened = e2e.openParkView();
              return { ok: opened, placedAt: { x, y } };
            }
          }
        }
      }
      return { ok: false, reason: "no valid tierpark spot" };
    });
    console.log("PARK OPENED:", JSON.stringify(openedPark));
    if (openedPark.ok) {
      await page.waitForTimeout(3000);
      await page.screenshot({ path: path.join(SHOTS, "06-park-overview.png") });
    }

    console.log("CONSOLE ERRORS:", consoleErrors.length, consoleErrors);
    console.log("PAGE ERRORS:", pageErrors.length, pageErrors);

    await browser.close();
  } finally {
    vite.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
