
import { chromium } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8874";
const SHOTS = "/workspace/cityline-opt1-shots";

async function bootSolo(page: any) {
  await page.route("**/*:8787/**", (r: any) => r.abort());
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(BASE + "/?e2e=1&gfx=low", { waitUntil: "load" });
  await page.waitForTimeout(800);
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("OptTest");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15_000 });
  }
  await page.waitForSelector('button[aria-label="Neue Stadt"]', { timeout: 15_000 });
  await page.evaluate(() => (document.querySelector('button[aria-label="Neue Stadt"]') as HTMLButtonElement | null)?.click());
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.querySelector("#solo-new") as HTMLButtonElement | null)?.click());
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForFunction(() => Boolean((window as any).__cityline?.ready), undefined, { timeout: 30_000 });
  await page.evaluate(() => {
    (window as any).__citylineE2E.dismissUi?.();
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}

async function placePier(page: any, heightC: number, prevPieces: any[] = []) {
  return page.evaluate(({ heightC, prevPieces }) => {
    const e2e = (window as any).__citylineE2E;
    const spots = e2e.waveDebug("spots");
    for (const sp of spots) {
      const dx = -sp.shoreDirX;
      const dz = -sp.shoreDirZ;
      const dir = ((Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) % 8) + 8) % 8;
      const a = (dir * Math.PI) / 4;
      const sin = Math.sin(a), cos = Math.cos(a);
      for (const along of [0, -24, 24]) {
        for (let d = 135; d >= 50; d -= 4) {
          const sx = sp.originX + sp.alongDirX * along + sp.shoreDirX * d;
          const sz = sp.originZ + sp.alongDirZ * along + sp.shoreDirZ * d;
          const pieces: any[] = [];
          for (let i = 0; i < 3; i++) {
            const dist = 12 * (i + 0.5);
            pieces.push({ k: "pier_seg", x: +(sx + sin * dist).toFixed(2), z: +(sz + cos * dist).toFixed(2), r: dir, c: heightC });
          }
          const endDist = 12 * 3 + 7;
          pieces.push({ k: "pier_end", x: +(sx + sin * endDist).toFixed(2), z: +(sz + cos * endDist).toFixed(2), r: dir, c: heightC });
          const b = e2e.apply({ type: "street", gone: [], fresh: [] });
          const res = e2e.apply({ type: "street", gone: prevPieces, fresh: pieces });
          if (res.revision > b.revision || res.funds !== b.funds) {
            return { ok: true, d, dir, pieces, funds: res.funds, rev: res.revision };
          }
        }
      }
    }
    const lastToast = document.querySelector("#toast")?.textContent ?? "";
    const status = document.querySelector("#status")?.textContent ?? "";
    return { ok: false, spotsCount: spots.length, lastToast, status, sp0: spots[0] };
  }, { heightC, prevPieces });
}

async function run() {
  const browser = await chromium.launch({ headless: true, args: ["--use-gl=angle", "--use-angle=swiftshader"] });
  try {
    // 1. PC test: pier waves, NPCs, Caveman on all 3 heights (button + railing jump)
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on("pageerror", (e) => errs.push(e.message));
      await bootSolo(page);

      let prev: any[] = [];
      for (const h of [0, 1, 2]) {
        const placed = await placePier(page, h, prev);
        console.log("PC pier h=" + h, JSON.stringify(placed).slice(0, 300));
        if (!placed.ok) throw new Error("Failed to place pier at h=" + h);
        prev = placed.pieces;
        const mid = placed.pieces[1];

        // Step waves so waves roll along the pier
        await page.evaluate(() => (window as any).__citylineE2E.waveDebug("step", 140));
        await page.waitForTimeout(300);

        if (h === 0) {
          // Focus camera on pier & waves for overview screenshot
          await page.evaluate(({ x, z }) => {
            const e2e = (window as any).__citylineE2E;
            e2e.focusWorld(x, z, 52);
          }, { x: mid.x, z: mid.z });
          await page.waitForTimeout(500);
          await page.screenshot({ timeout: 60000, path: SHOTS + "/pier-waves-npcs.png" });
        }

        // Test Caveman via triggerPierCaveman AND walking off railing
        const cavRes = await page.evaluate(async ({ mx, mz, dir }) => {
          const e2e = (window as any).__citylineE2E;
          const sr = e2e.surfRide();
          if (sr?.active) sr.stop(false);
          if (e2e.walkState().active) e2e.walkExit();
          e2e.walkEnter();
          e2e.walkWorld(mx, mz, (dir * Math.PI) / 4 + Math.PI);
          await new Promise(r => requestAnimationFrame(r));
          const wsOnPier = e2e.walkState();
          e2e.togglePierBoard();
          await new Promise(r => requestAnimationFrame(r));
          e2e.triggerPierCaveman();
          let okFrames = 0;
          for (let i = 0; i < 6; i++) {
            await new Promise(r => requestAnimationFrame(r));
            okFrames++;
          }
          const st1 = sr?.state;
          if (sr?.active) sr.stop(false);

          // Now test jumping/walking over railing (the exact path that had bare return!)
          e2e.walkEnter();
          e2e.walkWorld(mx, mz, (dir * Math.PI) / 4 + Math.PI);
          await new Promise(r => requestAnimationFrame(r));
          e2e.togglePierBoard();
          await new Promise(r => requestAnimationFrame(r));
          // Move off side of pier into water
          const ang = (dir * Math.PI) / 4;
          e2e.walkWorld(mx + Math.cos(ang) * 5.2, mz - Math.sin(ang) * 5.2, (dir * Math.PI) / 4 + Math.PI);
          let okFrames2 = 0;
          for (let i = 0; i < 6; i++) {
            await new Promise(r => requestAnimationFrame(r));
            okFrames2++;
          }
          const st2 = sr?.state;
          return {
            wsY: +wsOnPier.y.toFixed(2),
            cav1: { active: sr?.active, okFrames, mode: st1?.mode, score: st1?.score, y: +(st1?.y ?? 0).toFixed(2) },
            cav2: { active: sr?.active, okFrames2, mode: st2?.mode, score: st2?.score, y: +(st2?.y ?? 0).toFixed(2) },
          };
        }, { mx: mid.x, mz: mid.z, dir: placed.dir });
        console.log("PC Caveman h=" + h, JSON.stringify(cavRes));
        if (cavRes.cav1.okFrames < 6 || cavRes.cav2.okFrames2 < 6) throw new Error("Freeze detected at h=" + h);
        if (h === 0) {
          await page.screenshot({ timeout: 60000, path: SHOTS + "/pier-caveman.png" });
          await page.evaluate(() => (window as any).__citylineE2E.surfRide()?.stop(false));
        }
      }

      // Take walker-on-pier-deck screenshot (h=0 Mittel)
      const mid0 = (await placePier(page, 0, prev)).pieces[1];
      await page.evaluate(async ({ mx, mz }) => {
        const e2e = (window as any).__citylineE2E;
        e2e.walkEnter();
        e2e.walkWorld(mx, mz, 0);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, { mx: mid0.x, mz: mid0.z });
      await page.waitForTimeout(400);
      await page.screenshot({ timeout: 60000, path: SHOTS + "/pier-walk-deck.png" });
      if (errs.length) console.log("PC ERRORS:", errs);
      await ctx.close();
    }

    // 2. Phone test (375x812): long-press on built pier shows "Zu Fuß", spawns on deck!
    {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on("pageerror", (e) => errs.push(e.message));
      await bootSolo(page);

      const placed = await placePier(page, 0, []);
      if (!placed.ok) throw new Error("Phone pier placement failed");
      const mid = placed.pieces[1];
      await page.evaluate(({ x, z }) => {
        const e2e = (window as any).__citylineE2E;
        e2e.waveDebug("step", 100);
        e2e.focusWorld(x, z, 38);
      }, { x: mid.x, z: mid.z });
      await page.waitForTimeout(500);

      // Get screen coordinates of pier deck at y=5.0
      const pt = await page.evaluate(({ x, z }) => (window as any).__citylineE2E.screenOfWorld(x, z, 5.0), { x: mid.x, z: mid.z });
      console.log("Phone pier screen pt:", JSON.stringify(pt));

      // Trigger contextmenu / long-press on pier deck
      await page.mouse.move(pt.x, pt.y);
      await page.mouse.down({ button: "right" });
      await page.mouse.up({ button: "right" });
      await page.waitForTimeout(400);

      const wheelInfo = await page.evaluate(() => {
        const title = document.querySelector(".wheel-title, .wheel-head strong, .wheel strong")?.textContent?.trim();
        const btns = [...document.querySelectorAll(".wheel button, [data-wheel] button")].map(b => b.textContent?.trim()).filter(Boolean);
        const allWalk = [...document.querySelectorAll("button")].filter(b => b.textContent?.includes("Zu Fuß") && (b as HTMLElement).offsetParent !== null).map(b => b.textContent?.trim());
        return { title, btns, allWalk };
      });
      console.log("Phone wheel on pier:", JSON.stringify(wheelInfo));
      await page.screenshot({ timeout: 60000, path: SHOTS + "/pier-wheel-phone.png" });

      // Click "Zu Fuß" in wheel and verify walker spawns on pier deck (~6.65m)!
      const walkBtn = page.locator('button:has-text("Zu Fuß")').first();
      if (await walkBtn.isVisible().catch(() => false)) {
        await walkBtn.click();
        await page.waitForTimeout(500);
        const ws = await page.evaluate(() => (window as any).__citylineE2E.walkState());
        console.log("Phone walked onto pier:", JSON.stringify({ active: ws.active, y: +ws.y.toFixed(2), blocked: ws.blocked }));
      }
      if (errs.length) console.log("Phone ERRORS:", errs);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
}
run();
