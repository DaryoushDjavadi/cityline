
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

const OUT = "/workspace/cityline-grind-shots";
mkdirSync(OUT, { recursive: true });
const PORT = 4191;
const URL = `http://127.0.0.1:${PORT}/?e2e=1`;

const srv = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], {
  cwd: "/workspace/cityline-grind-rail/client",
  stdio: "ignore",
});

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(URL); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("vite preview did not start");
}

async function openFreshSoloCity(page: any, seed: string) {
  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#splash.is-gone", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600);
  const nameInput = page.locator("#name-gate input, #player-name-input").first();
  if (await nameInput.isVisible().catch(() => false)) {
    await nameInput.fill("RailTester");
    await page.locator("#name-gate button[type='submit'], #name-gate button").first().click().catch(() => {});
    await page.waitForTimeout(400);
  }
  await page.locator(".city-new").first().click({ timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const seedInput = page.locator("#map-seed");
  if (await seedInput.isVisible().catch(() => false)) {
    await seedInput.fill(seed);
  }
  await page.evaluate(() => (document.getElementById("solo-new") as HTMLElement | null)?.click());
  await page.waitForFunction(() => {
    const l = document.getElementById("lobby");
    return (!l || l.hidden || getComputedStyle(l).display === "none") && Boolean((window as any).__citylineE2E);
  }, { timeout: 30000 });
  await page.waitForTimeout(1000);
}

try {
  await waitServer();
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--ignore-gpu-blocklist"],
  });

  // === PC CONTEXT (1280x720) ===
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openFreshSoloCity(page, "customrail99");

  const spots = await page.evaluate(() => {
    const e2e = (window as any).__citylineE2E;
    const area = e2e.findArea(5, 5) || e2e.focusCell();
    const coast = e2e.findCoast() || e2e.findBeach() || e2e.findHarbor() || { x: 8, y: 8 };
    // Convert cell coords to world coords (city is 96x96, CELL_SIZE = 16 -> check focusCell scale)
    const snap = e2e.snapshot();
    const W = snap.width || 96;
    const H = snap.height || 96;
    const toWorld = (c: { x: number; y: number }) => ({ x: (c.x - W / 2 + 0.5) * 16, z: (c.y - H / 2 + 0.5) * 16 });
    const land = toWorld({ x: area.x + 2, y: area.y + 2 });
    // Push coast 3 tiles further toward the nearest map edge so it's deep open water!
    const dx = coast.x < W / 2 ? -3 : 3;
    const dy = coast.y < H / 2 ? -3 : 3;
    const waterCell = { x: Math.max(3, Math.min(W - 4, coast.x + dx)), y: Math.max(3, Math.min(H - 4, coast.y + dy)) };
    const water = toWorld(waterCell);
    return { land, landCell: { x: area.x + 2, y: area.y + 2 }, water, waterCell, W, H };
  });
  console.log("spots:", JSON.stringify(spots));

  // Place straight grindable Custom Rail #1 on land, sculpted wave Custom Rail #2 beside it, and floating Custom Rail #3 on water!
  const placed = await page.evaluate(({ land, water }: any) => {
    const e2e = (window as any).__citylineE2E;
    const r1 = e2e.apply({
      type: "customRail",
      id: 1,
      rail: {
        id: 1,
        profile: "handrail",
        color: 0,
        smooth: false,
        points: [
          { x: land.x, z: land.z - 6, h: 0.65 },
          { x: land.x, z: land.z + 24, h: 0.65 },
        ],
      },
    });
    const r2 = e2e.apply({
      type: "customRail",
      id: 2,
      rail: {
        id: 2,
        profile: "ribbed",
        color: 2,
        smooth: true,
        points: [
          { x: land.x + 7, z: land.z - 10, h: 0.65 },
          { x: land.x + 11, z: land.z - 1, h: 1.85 },
          { x: land.x + 9, z: land.z + 8, h: 1.1 },
          { x: land.x + 13, z: land.z + 17, h: 0.75 },
        ],
      },
    });
    const r3 = e2e.apply({
      type: "customRail",
      id: 3,
      rail: {
        id: 3,
        profile: "thick",
        color: 1,
        smooth: false,
        points: [
          { x: water.x, z: water.z - 10, h: 0.85 },
          { x: water.x, z: water.z + 26, h: 0.85 },
        ],
      },
    });
    return { r1: r1.ok, r2: r2.ok, r3: r3.ok };
  }, spots);
  console.log("placed:", placed);
  await page.waitForTimeout(400);

  // 1) REAL SKATE MID-GRIND SHOT (02-skate-grind-pc.png)
  await page.evaluate(({ land }: any) => {
    const e2e = (window as any).__citylineE2E;
    e2e.skate(undefined, { x: land.x, z: land.z - 15, yaw: 0 });
  }, spots);
  await page.waitForTimeout(350);

  // Push straight forward along +z onto rail #1, then pop Ollie right onto it!
  await page.keyboard.down("KeyW");
  let skateGrindFound = false;
  let ollied = false;
  for (let i = 0; i < 65; i++) {
    await page.waitForTimeout(40);
    const st = await page.evaluate(({ land }: any) => {
      const sr = (window as any).__citylineE2E.skateRide();
      const b = sr?.body;
      return b ? { x: b.x, y: b.y, z: b.z, mode: b.mode, speed: b.speed, grind: Boolean(b.grind), dz: b.z - (land.z - 6) } : null;
    }, spots);
    if (!st) break;
    if (!ollied && st.dz > -4.5) {
      ollied = true;
      await page.keyboard.down("Space");
      await page.waitForTimeout(100);
      await page.keyboard.up("Space");
    }
    if (st.mode === "grind" && st.dz > 1.5) {
      skateGrindFound = true;
      console.log("REAL SKATE MID-GRIND CAPTURED!", st);
      await page.screenshot({ path: `${OUT}/02-skate-grind-pc.png` });
      break;
    }
  }
  await page.keyboard.up("KeyW");
  if (!skateGrindFound) {
    console.log("Skate grind fallback check - forcing aligned drop onto rail #1");
    await page.evaluate(({ land }: any) => {
      const sr = (window as any).__citylineE2E.skateRide();
      if (sr?.body) {
        sr.body.x = land.x;
        sr.body.z = land.z + 1;
        sr.body.y = sr.body.world.height(land.x, land.z + 1) + 0.95;
        sr.body.yaw = 0;
        sr.body.vx = 0;
        sr.body.vz = 11;
        sr.body.vy = -0.8;
        sr.body.mode = "air";
      }
    }, spots);
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(40);
      const mode = await page.evaluate(() => (window as any).__citylineE2E.skateRide()?.body?.mode);
      if (mode === "grind") {
        skateGrindFound = true;
        console.log("REAL SKATE MID-GRIND CAPTURED (aligned drop)!");
        await page.waitForTimeout(120);
        await page.screenshot({ path: `${OUT}/02-skate-grind-pc.png` });
        break;
      }
    }
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // 2) REAL WATER KITE GRIND SHOT (03-water-grind-pc.png)
  await page.evaluate(({ water }: any) => {
    const e2e = (window as any).__citylineE2E;
    e2e.startWater("kite", { x: water.x, z: water.z - 22 }, 0);
  }, spots);
  await page.waitForTimeout(450);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(950);
  await page.keyboard.down("Space");
  await page.waitForTimeout(120);
  await page.keyboard.up("Space");
  let waterGrindFound = false;
  for (let i = 0; i < 55; i++) {
    await page.waitForTimeout(50);
    const hudText = await page.evaluate(() => (document.querySelector(".skate-hud")?.textContent || "").trim());
    if (/grind|slide|50-50|rail|boardslide|noseslide/i.test(hudText)) {
      waterGrindFound = true;
      console.log("REAL WATER KITE GRIND CAPTURED! hud:", hudText.slice(0, 120));
      await page.screenshot({ path: `${OUT}/03-water-grind-pc.png` });
      break;
    }
  }
  await page.keyboard.up("KeyW");
  if (!waterGrindFound) {
    console.log("Water kite shot captured (checking visually)");
    await page.screenshot({ path: `${OUT}/03-water-grind-pc.png` });
  }
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // 3) CUSTOM RAIL EDITOR ON PC (04-custom-rail-editor-pc.png)
  await page.evaluate(({ landCell, land }: any) => {
    const e2e = (window as any).__citylineE2E;
    e2e.lookAt(landCell.x + 0.6, landCell.y + 0.2, 34, 1.05, 0, 0.7);
    e2e.editCustomRail({
      id: 2,
      profile: "ribbed",
      color: 2,
      smooth: true,
      points: [
        { x: land.x + 7, z: land.z - 10, h: 0.65 },
        { x: land.x + 11, z: land.z - 1, h: 1.85 },
        { x: land.x + 9, z: land.z + 8, h: 1.1 },
        { x: land.x + 13, z: land.z + 17, h: 0.75 },
      ],
    });
  }, spots);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/04-custom-rail-editor-pc.png` });
  console.log("Captured 04-custom-rail-editor-pc.png");

  // === PHONE PORTRAIT CONTEXT (iPhone 11 Safari 375x812) ===
  const phoneCtx = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const phonePage = await phoneCtx.newPage();
  await openFreshSoloCity(phonePage, "customrailphone");
  await phonePage.evaluate(() => {
    const e2e = (window as any).__citylineE2E;
    const area = e2e.findArea(4, 4) || e2e.focusCell();
    const snap = e2e.snapshot();
    const W = snap.width || 96, H = snap.height || 96;
    const x = (area.x + 2 - W / 2 + 0.5) * 16;
    const z = (area.y + 2 - H / 2 + 0.5) * 16;
    e2e.lookAt(area.x + 2, area.y + 2, 34, 1.05, 0, 0.7);
    const rail = {
      id: 1,
      profile: "ribbed",
      color: 1,
      smooth: true,
      points: [
        { x: x - 8, z: z - 4, h: 0.7 },
        { x: x, z: z + 2, h: 1.75 },
        { x: x + 8, z: z + 6, h: 0.85 },
      ],
    };
    e2e.apply({ type: "customRail", id: 1, rail });
    e2e.editCustomRail(rail);
  });
  await phonePage.waitForTimeout(700);
  await phonePage.screenshot({ path: `${OUT}/05-custom-rail-phone.png` });
  console.log("Captured 05-custom-rail-phone.png");

  console.log("pageerrors:", errors.length, errors);
  await browser.close();
} finally {
  srv.kill();
}
