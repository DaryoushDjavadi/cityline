/**
 * A visit by boat: the visitor drives up, jumps ashore, walks, gets in again. The host sees boat and visitor and gives and takes the right to build.
 * Needs `npm run dev`. CHROMIUM_PATH=… npx tsx scripts/boat-visit-check.mts [hoch|quer|pc] [folder for pictures]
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
const press = (p: Page, text: string): Promise<boolean> => p.evaluate((t) => { const b = [...document.querySelectorAll<HTMLElement>(".boat-card button, .mate-card button")].find((x) => x.textContent?.startsWith(t)); b?.click(); return Boolean(b); }, text);
const jump = (p: Page, far: number): Promise<void> => p.evaluate((t) => { const v = (window as any).__g.boatVisit; for (let i = 0; i < 60 && v.hop && v.hop.t < t; i += 1) v.step(0.03); }, far);
const until = (p: Page, fn: string, ms = 30_000): Promise<boolean> => p.waitForFunction(fn, undefined, { timeout: ms }).then(() => true, () => false);

const [host, guest] = await Promise.all([open("Gastgeber"), open("Gast")]);
const code = await host.evaluate(() => (window as any).__g.room as string);
const id = (): Promise<string> => guest.evaluate(() => (window as any).__g.playerId as string);
await guest.evaluate((c) => (window as any).__g.sailTo(c), code);
await ready(guest, code);
ok(await until(guest, "window.__g.waterRide.active && window.__g.waterRide.body.kind === 'boat'"), "Der Gast kommt am Steuer seines Bootes an");
ok(await until(host, `window.__g.view.peerFigures.peers.get("${await id()}")?.gear === "boat"`), "Der Gastgeber sieht ihn im Boot");
await guest.waitForTimeout(2500);
await shot(guest, "1-fahrt");
await host.evaluate((who) => { const g = (window as any).__g; const at = g.view.peerFigures.peers.get(who).pos; g.camera.lookAt(at.x, at.z); g.camera.distance = 60; }, await id());
await host.waitForTimeout(600);
await shot(host, "1-gastgeber");
// Slow pictures must not slow the boat down: the way is driven in one go
const shore = await guest.evaluate(async () => {
  const g = (window as any).__g;
  const ride = g.waterRide;
  const { landingAt } = await import("/src/walk/boatVisit.ts" as string);
  ride.setScript({ gas: 1 });
  let steps = 0;
  for (; steps < 900 && !landingAt(g.city, ride.body, ride.body.y); steps += 1) ride.step(0.05);
  ride.setScript({ gas: -1 });
  for (let i = 0; i < 50; i += 1) ride.step(0.05);
  return steps;
});
ok(shore < 900, "Das Boot fährt ans Ufer");
ok(await until(guest, "document.querySelector('.boat-card')", 15_000), "Am Ufer gibt es Aussteigen");
await shot(guest, "2-ufer");
const before = await guest.evaluate(() => { const b = (window as any).__g.waterRide.body; return { x: b.x, z: b.z }; });
await press(guest, "Aussteigen");
ok(await until(guest, "window.__g.boatVisit.hop"), "Er springt an Land");
await jump(guest, 0.5);
await shot(guest, "3-sprung");
await jump(guest, 9);
ok(await until(guest, "window.__g.walk.active && !window.__g.boatVisit.hopping", 15_000), "Danach ist er zu Fuß");
await guest.waitForTimeout(900);
await shot(guest, "4-land");
const seen = await host.evaluate((who) => { const g = (window as any).__g; const cars = g.callLayer.cars.get(who) ?? []; return { gear: g.view.peerFigures.peers.get(who)?.gear, boats: cars.filter((car: any) => car.kind === 900).map((car: any) => ({ x: car.to.x, z: car.to.z })) }; }, await id());
ok(seen.gear === "walk", "Der Gastgeber sieht ihn an Land");
ok(seen.boats.length === 1 && Math.hypot(seen.boats[0]!.x - before.x, seen.boats[0]!.z - before.z) < 1.5, "Der Gastgeber sieht sein Boot am Ufer warten");
await host.evaluate((who) => { const g = (window as any).__g; const at = g.view.peerFigures.peers.get(who).pos; g.camera.lookAt(at.x, at.z); g.camera.distance = 34; g.mateShown = who; }, await id());
await host.waitForTimeout(600);
await shot(host, "4-gastgeber");
ok(await press(host, "Mitbauen erlauben"), "Antippen zeigt Mitbauen erlauben");
ok(await until(guest, "window.__g.guest === false"), "Der Gast darf bauen");
ok(await until(host, "[...document.querySelectorAll('.mate-card button')].some((b) => b.textContent === 'Mitbauen beenden')"), "Jetzt steht dort Mitbauen beenden");
await press(host, "Mitbauen beenden");
ok(await until(guest, "window.__g.guest === true"), "Der Gast darf nicht mehr bauen");
ok(await until(guest, "document.querySelector('.boat-card')?.textContent.startsWith('Einsteigen')", 20000), "Neben dem Boot gibt es Einsteigen");
await press(guest, "Einsteigen");
await jump(guest, 9);
ok(await until(guest, "window.__g.waterRide.active && !window.__g.boatVisit.spot", 15_000), "Er sitzt wieder im Boot");
const after = await guest.evaluate(() => { const b = (window as any).__g.waterRide.body; return { x: b.x, z: b.z }; });
ok(Math.hypot(after.x - before.x, after.z - before.z) < 4, "Das Boot ist noch am selben Platz");
ok(await until(host, `!(window.__g.callLayer.cars.get("${await id()}") ?? []).length && window.__g.view.peerFigures.peers.get("${await id()}")?.gear === "boat"`), "Der Gastgeber sieht nur noch ein Boot");
await guest.evaluate(() => (window as any).__g.waterRide.stop(true));
ok(await until(guest, "[...document.querySelectorAll('#guest-bar button')].some((b) => b.textContent === 'Ins Boot')", 5000), "Nach dem Beenden geht es wieder ins Boot");
await guest.waitForTimeout(300);
await shot(guest, "5-oben");
ok(faults.length === 0, `Keine Fehlermeldungen ${faults.join(" | ")}`);
await browser.close();
process.exit(bad ? 1 : 0);
