/**
 * On the rope of a friend's jetski: with the surfboard and with the wakeboard. Offer, key, pull, the friend sees the rope, letting go.
 * Needs `npm run dev`. CHROMIUM_PATH=… npx tsx scripts/jet-tow-check.mts [hoch|quer|pc] [folder for pictures]
 */
import { chromium, type Page } from "playwright";
const LOOK = { hoch: [390, 844], quer: [844, 390], pc: [1280, 800] } as const;
const view = (process.argv[2] ?? "pc") as keyof typeof LOOK;
const OUT = process.argv[3];
// Without pictures a small window is enough
const [width, height] = OUT ? LOOK[view] : [420, 300];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const faults: string[] = [];
let bad = 0;
const ok = (good: boolean, text: string): void => { console.log(`${good ? "ok    " : "FEHLER"} ${text}`); if (!good) bad += 1; };
const open = async (who: string): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: view !== "pc", isMobile: view !== "pc" })).newPage();
  page.setDefaultTimeout(40_000);
  page.on("pageerror", (e) => faults.push(`${who}: ${e.message}`));
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto("http://localhost:5173/?e2e=1", { waitUntil: "load" });
  await page.locator("#lobby .city-new").waitFor();
  await page.evaluate(() => (document.querySelector("#lobby .city-new") as HTMLElement).click());
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.querySelector("#solo-new") as HTMLElement).click());
  await ready(page);
  return page;
};
const ready = (p: Page, code = ""): Promise<unknown> => p.waitForFunction((c) => { const g = (window as any).__g; return g?.mode === "multi" && g.cityReady && !g.lobbyBusy && g.socket?.connected && (!c || g.room === c); }, code);
const shot = async (p: Page, name: string): Promise<void> => { if (OUT) await p.screenshot({ path: `${OUT}/${view}-${name}.png` }); };
const until = (p: Page, fn: string, ms = 30_000): Promise<boolean> => p.waitForFunction(fn, undefined, { timeout: ms }).then(() => true, () => false);
const click = (p: Page): Promise<boolean> => p.evaluate(() => { const b = document.querySelector<HTMLElement>(".jet-card button"); b?.click(); return Boolean(b); });
/** The jetski next to the friend, driven straight on. */
const beside = (p: Page, x: number, z: number, yaw: number): Promise<void> => p.evaluate(([px, pz, a]) => { const g = (window as any).__g; if (!g.waterRide.active) g.startWaterRide("jetski", { x: px, z: pz }, a); Object.assign(g.waterRide.body, { x: px, z: pz, yaw: a, speed: 0, vx: 0, vz: 0 }); g.waterRide.setScript({ gas: 0 }); }, [x, z, yaw]);
const drive = (p: Page, gas: number): Promise<void> => p.evaluate((v) => (window as any).__g.waterRide.setScript({ gas: v }), gas);

const [host, guest] = await Promise.all([open("Jetski"), open("Brett")]);
const code = await host.evaluate(() => (window as any).__g.room as string);
await guest.evaluate((c) => (window as any).__g.sailTo(c), code);
await ready(guest, code);
const guestId = await guest.evaluate(() => (window as any).__g.playerId as string);
const hostId = await host.evaluate(() => (window as any).__g.playerId as string);

// Surfboard
await guest.evaluate(() => { const g = (window as any).__g; g.waterRide.stop?.(true); g.startSurfing(-1, { x: g.city.width * 5 + 60, z: 0 }); });
const lies = await guest.evaluate(() => { const p = (window as any).__g.surfRide.phys; return { x: p.x, z: p.z, yaw: p.yaw }; });
await beside(host, lies.x + 6, lies.z + 6, 0);
ok(await until(guest, "document.querySelector('.jet-card')?.textContent.startsWith('An die Leine')"), "Surfbrett: Neben dem Jetski kommt das Angebot");
await shot(guest, "1-angebot");
if (view === "pc") await guest.keyboard.press("f"); else await click(guest);
ok(await until(guest, `window.__g.surfRide.towed === "${hostId}"`, 5000), "Surfbrett: Er hängt am Seil");
await drive(host, 1);
ok(await until(host, `window.__g.view.peerFigures.peers.get("${guestId}")?.tow`, 8000), "Der Fahrer sieht das Seil");
// By the way, not by the clock: pictures are slow on a busy computer
await until(guest, `Math.hypot(window.__g.surfRide.phys.x - ${lies.x}, window.__g.surfRide.phys.z - ${lies.z}) > 18`, 50_000);
const pulled = await guest.evaluate(() => { const g = (window as any).__g; const p = g.surfRide.phys; const jet = g.view.peerFigures.jet(g.surfRide.towed); return { x: p.x, z: p.z, mode: p.mode, gap: jet ? Math.hypot(jet.x - p.x, jet.z - p.z) : -1, card: document.querySelector(".jet-card")?.textContent ?? "" }; });
ok(Math.hypot(pulled.x - lies.x, pulled.z - lies.z) > 15, `Der Jetski zieht ihn mit (${Math.round(Math.hypot(pulled.x - lies.x, pulled.z - lies.z))} m)`);
ok(pulled.gap > 4 && pulled.gap < 30, `Das Seil bleibt kurz (${pulled.gap.toFixed(1)} m, ${pulled.mode})`);
ok(pulled.card.startsWith("Leine loslassen"), "Der Knopf heißt jetzt Leine loslassen");
await shot(guest, "2-gezogen");
await shot(host, "2-fahrer");
if (view === "pc") await guest.keyboard.press("x"); else await click(guest);
ok(await until(guest, "window.__g.surfRide.towed === '' && window.__g.surfRide.active", 5000), "Surfbrett: Losgelassen, er surft weiter");
ok(await until(host, `!window.__g.view.peerFigures.peers.get("${guestId}")?.tow`, 8000), "Auch beim Fahrer ist das Seil weg");

// Wakeboard
await guest.evaluate(() => (window as any).__g.surfRide.stop(true));
await guest.evaluate(() => { const g = (window as any).__g; g.startWakeboarding(-1, "rider", { x: g.city.width * 5 + 60, z: 0 }); });
await guest.waitForTimeout(1500);
const wake = await guest.evaluate(() => { const s = (window as any).__g.wakeboardRide; const b = s.boatController.state; return { x: s.riderX, z: s.riderZ, yaw: b.yaw }; });
await beside(host, wake.x, wake.z, wake.yaw);
await drive(host, 1);
// The boat circles on: the jetski goes next to it until the offer shows
const offered = await guest.waitForFunction(() => document.querySelector(".jet-card"), undefined, { timeout: 4000 }).then(() => true, async () => {
  for (let i = 0; i < 12; i += 1) {
    const at = await guest.evaluate(() => { const s = (window as any).__g.wakeboardRide; return { x: s.riderX, z: s.riderZ, yaw: s.boatController.state.yaw }; });
    await beside(host, at.x + Math.sin(at.yaw) * 14, at.z + Math.cos(at.yaw) * 14, at.yaw);
    if (await until(guest, "document.querySelector('.jet-card')", 1200)) return true;
  }
  return false;
});
ok(offered, "Wakeboard: Neben dem Jetski kommt das Angebot");
await shot(guest, "3-angebot");
await click(guest);
ok(await until(guest, `window.__g.wakeboardRide.jet?.id === "${hostId}"`, 5000), "Wakeboard: Er hängt am Jetski");
await drive(host, 1);
ok(await until(host, `window.__g.wakeWatch.jet?.id === "${hostId}" && window.__g.wakeWatch.boatRig.root.visible === false`, 8000), "Der Fahrer sieht ihn an seinem Jetski, ohne Boot");
await until(guest, "(() => { const g = window.__g, w = g.wakeboardRide, j = g.view.peerFigures.jet(w.jet?.id); return j && Math.hypot(w.glide.x, w.glide.z) < 0.5; })()", 40_000);
const back = await guest.evaluate(() => { const g = (window as any).__g; const w = g.wakeboardRide; const jet = g.view.peerFigures.jet(w.jet.id); return Math.hypot(jet.x - w.riderX, jet.z - w.riderZ); });
ok(back > 10 && back < 22, `Das Seil ist straff (${back.toFixed(1)} m)`);
await shot(guest, "4-gezogen");
await shot(host, "4-fahrer");
const from = await guest.evaluate(() => { const w = (window as any).__g.wakeboardRide; const a = { x: w.riderX, z: w.riderZ }; document.querySelector<HTMLElement>(".jet-card button")!.click(); return { a, b: { x: w.riderX, z: w.riderZ }, boat: w.boatRig.root.visible, jet: w.jet === null }; });
ok(from.jet && from.boat && Math.hypot(from.a.x - from.b.x, from.a.z - from.b.z) < 0.5, "Losgelassen: Das Boot übernimmt ohne Sprung");
ok(await until(host, "window.__g.wakeWatch.boatRig.root.visible", 8000), "Auch der Fahrer sieht wieder das Boot");
ok(faults.length === 0, `Keine Fehlermeldungen ${faults.join(" | ")}`);
await browser.close();
process.exit(bad ? 1 : 0);
