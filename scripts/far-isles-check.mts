/**
 * The islands of other players on the horizon, from the real room list. Needs `npm run dev`.
 * CHROMIUM_PATH=… npx tsx scripts/far-isles-check.mts [hoch|quer|pc] [folder for pictures]
 */
import { chromium, type Page } from "playwright";
const LOOK = { hoch: [390, 844], quer: [844, 390], pc: [1280, 800] } as const;
const view = (process.argv[2] ?? "pc") as keyof typeof LOOK;
const OUT = process.argv[3];
const [width, height] = OUT ? LOOK[view] : [420, 300];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const faults: string[] = [];
let bad = 0;
const ok = (good: boolean, text: string): void => { console.log(`${good ? "ok    " : "FEHLER"} ${text}`); if (!good) bad += 1; };
const open = async (): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: view !== "pc", isMobile: view !== "pc" })).newPage();
  page.setDefaultTimeout(40_000);
  page.on("pageerror", (e) => faults.push(e.message));
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto("http://localhost:5173/?e2e=1", { waitUntil: "load" });
  await page.locator("#lobby .city-new").waitFor();
  await page.evaluate(() => (document.querySelector("#lobby .city-new") as HTMLElement).click());
  await page.waitForTimeout(400);
  await page.evaluate(() => (document.querySelector("#solo-new") as HTMLElement).click());
  await page.waitForFunction(() => { const g = (window as any).__g; return g?.mode === "multi" && g.cityReady && !g.lobbyBusy && g.socket?.connected; });
  return page;
};
const shot = async (p: Page, name: string): Promise<void> => { if (OUT) { await p.waitForTimeout(2500); await p.screenshot({ path: `${OUT}/${view}-${name}.png` }); } };

const neighbour = await open();
const page = await open();
ok(await page.waitForFunction(() => (window as any).__g.view.farIsles.group.children.length > 0, undefined, { timeout: 40_000 }).then(() => true, () => false), "Die Insel des anderen erscheint am Horizont");
const seen = await page.evaluate(() => {
  const g = (window as any).__g;
  const kids = g.view.farIsles.group.children;
  const edge = Math.max(g.city.width, g.city.height) * 5;
  return { near: Math.min(...kids.map((k: any) => Math.hypot(k.position.x, k.position.z) - edge)), far: Math.max(...kids.map((k: any) => Math.hypot(k.position.x, k.position.z))), meshes: kids.reduce((n: number, k: any) => n + k.children.length, 0) };
});
ok(seen.near > 900 && seen.far < 4000, `Sie liegt weit draußen (${Math.round(seen.near)} bis ${Math.round(seen.far)} m)`);
ok(seen.meshes <= 6, `Höchstens sechs Zeichenbefehle (${seen.meshes})`);
await page.evaluate(() => {
  const g = (window as any).__g;
  const at = g.view.farIsles.group.children[0].position;
  const d = Math.hypot(at.x, at.z);
  g.startWaterRide("boat", { x: (at.x / d) * 860, z: (at.z / d) * 860 }, Math.atan2(at.x, at.z));
});
await page.waitForTimeout(800);
ok(await page.evaluate(() => { const g = (window as any).__g.view.farIsles; return g.group.visible && g.signs.every((s: any) => s.visible); }), "Vom Boot aus steht der Name darüber");
await shot(page, "1-tag");
ok(await page.evaluate(() => { const v = (window as any).__g.view; const was = v.skyExtra; v.skyExtra = "fog"; v.farIsles.update(true, v.scene.background ?? { r: 0, g: 0, b: 0 }, 0, 10, false); const hidden = !v.farIsles.group.visible; v.skyExtra = was; return hidden; }), "Im Nebel ist sie nicht zu sehen");
await page.evaluate(() => (window as any).__g.leaveSocket());
ok(await page.evaluate(() => (window as any).__g.view.farIsles.group.children.length === 0), "Beim Verlassen der Stadt verschwindet sie");
await neighbour.close();
for (const fault of faults) ok(false, fault);
await browser.close();
process.exit(bad ? 1 : 0);
