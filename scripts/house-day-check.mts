/**
 * A heart for somebody's home, the house of the day on the card and the way straight into it from another island.
 * Needs `npm run dev`. CHROMIUM_PATH=… npx tsx scripts/house-day-check.mts [hoch|quer|pc] [folder for pictures]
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
const open = async (size: readonly [number, number]): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: view !== "pc", isMobile: view !== "pc" })).newPage();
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
const until = (p: Page, fn: string, ms = 30_000): Promise<boolean> => p.waitForFunction(fn, undefined, { timeout: ms }).then(() => true, () => false);
const shot = async (p: Page, name: string): Promise<void> => { if (OUT) { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/${view}-${name}.png` }); } };

const [host, guest] = await Promise.all([open([420, 300]), open([width, height])]);
const cell = await host.evaluate(async (root) => {
  const g = (window as any).__g;
  const { freshHome, canPlace } = await import(`/@fs${root}/shared/src/index.ts` as string);
  for (let i = 0; i < g.city.terrain.length; i += 1) {
    if (canPlace(g.city, i, "service", { kind: 53 }) && g.applyLocal({ type: "home", owner: g.profileId, home: { ...freshHome(g.profileId, g.myName(), i, 0), paper: 2, wall: 3 }, place: true }).ok) return i;
  }
  return -1;
}, process.cwd());
const code = await host.evaluate(() => (window as any).__g.room as string);
ok(cell >= 0, "Der Gastgeber hat ein Haus mit Blumentapete");
await guest.evaluate((c) => (window as any).__g.sailTo(c), code);
ok(await until(guest, `window.__g.room === ${JSON.stringify(code)} && window.__g.cityReady && window.__g.homeAt(${cell}) && !window.__g.lobbyBusy`), "Der Gast ist auf der Insel");
await guest.evaluate((i) => { const g = (window as any).__g; g.enterHome(g.homeAt(i), true); }, cell);
ok(await until(guest, "document.querySelector('.hm-heart')?.textContent === '♡ Herz geben'"), "Im Haus gibt es „Herz geben“");
ok(await guest.evaluate(() => (window as any).__g.homeView.home.paper === 2), "Die Tapete ist auch beim Gast da");
await guest.evaluate(() => (document.querySelector(".hm-heart") as HTMLElement).click());
ok(await until(guest, "document.querySelector('.hm-heart')?.textContent === '♥ 1 Herz'"), "Das Herz zählt");
// The card of the crossing fades away first
await guest.waitForTimeout(3500);
await shot(guest, "1-herz");
ok(await guest.evaluate(() => {
  const box = (el: Element): DOMRect => el.getBoundingClientRect();
  const heart = box(document.querySelector(".hm-heart")!);
  return heart.height >= 44 && [...document.querySelectorAll("button")].filter((el) => !el.classList.contains("hm-heart") && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && box(el).width > 0).every((el) => {
    const b = box(el);
    return b.right <= heart.left || b.left >= heart.right || b.bottom <= heart.top || b.top >= heart.bottom;
  });
}), "Der Knopf liegt frei");
ok(await until(host, "window.__g.bell.notes.some((one) => one.title.endsWith('gibt deinem Zuhause ein Herz'))", 6000), "Der Gastgeber erfährt es an der Glocke");
await guest.evaluate(() => { const g = (window as any).__g; g.homeView.exit(); g.sailHome(); });
ok(await until(guest, `window.__g.room && window.__g.room !== ${JSON.stringify(code)} && window.__g.cityReady && !window.__g.lobbyBusy`), "Der Gast ist wieder zu Hause");
await guest.evaluate(() => (window as any).__g.searchActions().find((one: any) => one.title === "Haus des Tages").run());
ok(await until(guest, "document.querySelector('#house-board .hb-top')"), "Die Karte zeigt das Haus des Tages");
await shot(guest, "2-karte");
await host.close();
await guest.evaluate((c) => { (window as any).__g.houseBoard.host.visit({ code: c.code, cell: c.cell }); (window as any).__g.houseBoard.close(); }, { code, cell });
ok(await until(guest, `window.__g.homeView?.active && window.__g.homeView.home.cell === ${cell}`), "„Besuchen“ führt direkt ins Haus");
for (const fault of faults) ok(false, fault);
await browser.close();
process.exit(bad ? 1 : 0);
