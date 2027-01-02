/**
 * Nothing on the screen lies on top of something else: goes through every way to play and reports buttons, sticks and texts that overlap or stick out.
 * Needs `npm run dev`. CHROMIUM_PATH=… npx tsx scripts/overlap-check.mts hoch|quer|pc [folder for pictures] (ONLY=word,word)
 */
import { chromium } from "playwright";
const LOOK = { hoch: [390, 844], quer: [844, 390], pc: [1280, 800] } as const;
const view = (process.argv[2] ?? "hoch") as keyof typeof LOOK;
const OUT = process.argv[3];
const ONLY = process.env.ONLY?.split(",");
// Parts that can run side by side: PART=1/3
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number) as [number, number];
const [width, height] = LOOK[view];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width, height }, hasTouch: view !== "pc", isMobile: view !== "pc" });
page.setDefaultTimeout(50_000);
page.on("pageerror", (e) => { console.log(`FEHLER ${e.message}`); bad += 1; });
await page.addInitScript({ content: "window.__name = (fn) => fn;" });
let bad = 0;
await page.goto("http://localhost:5173/?e2e=1", { waitUntil: "load" });
await page.locator("#lobby .city-new").waitFor();

const look = async (name: string): Promise<void> => {
  const found = await page.evaluate(() => {
    const [W, H] = [innerWidth, innerHeight];
    interface One { el: Element; x0: number; y0: number; x1: number; y1: number; name: string; act: boolean }
    const list: One[] = [];
    const seen = (el: Element): boolean => {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.15) return false;
      }
      return true;
    };
    /** What of it shows inside boxes that scroll or cut. */
    const box = (el: Element, r: DOMRect): [number, number, number, number] => {
      let [x0, y0, x1, y1] = [r.left, r.top, r.right, r.bottom];
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.overflowX === "visible" && s.overflowY === "visible") continue;
        const p = e.getBoundingClientRect();
        [x0, y0, x1, y1] = [Math.max(x0, p.left), Math.max(y0, p.top), Math.min(x1, p.right), Math.min(y1, p.bottom)];
      }
      return [x0, y0, x1, y1];
    };
    const label = (el: Element): string => {
      const text = (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 26) || el.getAttribute("aria-label") || "";
      const near = el.closest("[id]");
      return `${near ? `#${near.id}` : el.parentElement?.className ?? ""} ${el.className && typeof el.className === "string" ? `.${el.className.split(" ")[0]}` : el.tagName.toLowerCase()} „${text}“`;
    };
    for (const el of document.body.querySelectorAll("*")) {
      if (el.closest("svg") && el.tagName !== "svg" || el.tagName === "svg" || el.tagName === "OPTION" || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue;
      const act = el.matches("button, input, select, a[href], .sk-stick, .walk-stick, [role=button]");
      if (!act && (el.closest("button, a, select") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))) continue;
      const raw = el.getBoundingClientRect();
      if (raw.width < 3 || raw.height < 3 || !seen(el)) continue;
      const [x0, y0, x1, y1] = box(el, raw);
      if (x1 - x0 < 4 || y1 - y0 < 4 || x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) continue;
      // Behind a window that covers it on purpose, it does not count: nobody sees it
      list.push({ el, x0, y0, x1, y1, name: label(el), act });
    }
    const out: string[] = [];
    const top = (o: One): Element | null => {
      // Panels without pointer events count too
      const at = document.elementsFromPoint((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2);
      return at[0] ?? null;
    };
    /** Opaque panel of another group over the middle of it. */
    const hidden = (o: One): boolean => {
      const t = top(o);
      if (!t || o.el.contains(t) || t.contains(o.el)) return false;
      for (let e: Element | null = t; e && e !== document.body && !e.contains(o.el); e = e.parentElement) {
        const r = e.getBoundingClientRect();
        const s = getComputedStyle(e);
        const solid = /rgb\(/.test(s.backgroundColor) || s.backgroundImage !== "none" || /rgba\(.*, (0\.[4-9]|1)/.test(s.backgroundColor);
        if (solid && r.left <= o.x0 + 2 && r.right >= o.x1 - 2 && r.top <= o.y0 + 2 && r.bottom >= o.y1 - 2 && r.width * r.height > 6 * (o.x1 - o.x0) * (o.y1 - o.y0)) return true;
      }
      return false;
    };
    const shown = list.filter((o) => !hidden(o));
    for (const o of shown) {
      if (o.act && (o.x0 < -1 || o.x1 > W + 1 || o.y0 < -1 || o.y1 > H + 1)) out.push(`ragt hinaus: ${o.name}`);
    }
    for (let i = 0; i < shown.length; i += 1) for (let j = i + 1; j < shown.length; j += 1) {
      const [a, b] = [shown[i]!, shown[j]!];
      if (!a.act && !b.act || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      // The fold button sits on the rim of the round map on purpose, and the list of players lies on top of the town
      const pair = [a, b].map((o) => o.el.closest("[id]")?.id ?? "");
      if (pair.includes("mini-map") && pair.includes("map-fold") || !!a.el.closest("#roster") !== !!b.el.closest("#roster")) continue;
      const [w, h] = [Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)];
      if (w < 5 || h < 5) continue;
      out.push(`überlappt ${Math.round(w)}×${Math.round(h)}: ${a.name}  |  ${b.name}`);
    }
    if (document.documentElement.scrollWidth > W + 1) out.push(`seitlich zu breit: ${document.documentElement.scrollWidth}`);
    return out.slice(0, 14);
  });
  console.log(`${found.length ? "FEHLER" : "ok    "} ${view} ${name}`);
  for (const line of found) console.log(`         ${line}`);
  bad += found.length ? 1 : 0;
  if (OUT) await page.screenshot({ path: `${OUT}/${view}-${name.replace(/\W+/g, "_")}.png` });
};
if (!ONLY && part === 1) await look("Hauptmenü");
await page.evaluate(() => (document.querySelector("#lobby .city-new") as HTMLElement).click());
await page.waitForTimeout(500);
if (!ONLY && part === 1) await look("Neue Stadt");
await page.evaluate(() => (document.querySelector("#solo-new") as HTMLElement).click());
await page.waitForFunction(() => { const g = (window as any).__g; return g?.cityReady && !g.lobbyBusy; });
await page.waitForTimeout(1500);
// A small town with what the ways to play need
await page.evaluate(async () => {
  const g = (window as any).__g;
  const m = await import("/@fs/home/user/cityline/shared/src/index.ts" as string);
  (window as any).__m = m;
  g.socket?.disconnect();
  g.mode = "single";
});
const states: [string, string][] = ([
  ["Stadt", ""],
  ["Bauen", "g.hud.setMenuOpen(true)"],
  ["Spieler", "g.setRosterOpen(true)"],
  ["Suche", "g.searchBox.show()"],
  ["Jetski", "g.startWaterRide('jetski')"],
  ["Kite", "g.startWaterRide('kite')"],
  ["Segelboot", "g.startWaterRide('sail')"],
  ["Delfin", "g.startWaterRide('dolphin')"],
  ["Boot", "g.startWaterRide('boat')"],
  ["Surfen", "g.startSurfing(-1)"],
  ["Wakeboard", "g.startWakeboarding(-1)"],
  ["Auto", "g.startLandRide('car')"],
  ["BMX", "g.startLandRide('bmx')"],
  ["Schneemobil", "g.startLandRide('sled')"],
  ["Pitbike", "g.startCityPitbike()"],
  ["Skateboard", "g.startSkating(0, 0, 0)"],
  ["Zu Fuß", "g.commitWalkStart(0, 0, 0)"],
  ["Jagd", "g.commitWalkStart(0, 0, 0); g.toggleHunting?.()"],
  ["Bagger", "g.startCityExcavator()"],
  ["Seekarte", "g.ensureVoyage(); g.openSeaMap()"],
  ["Zuhause", "HOME"],
  ["Einrichten", "HOME; g.homeView.setEditing(true); g.homeView.paint()"],
  ["Uferboot", "const b = g.boatVisit; g.startWaterRide('boat'); g.mode = 'multi'; g.homePort = 'x'; g.guest = true; g.netPeers = [{ id: 'h', name: 'Kim', guest: false }]; g.paintGuestBar(); g.mode = 'single'; b.offer('Aussteigen'); b.wait = 1e9"],
] as [string, string][]).filter((_, i) => i % parts === part - 1);
for (const [name, act] of states) {
  if (ONLY && !ONLY.some((word) => name.includes(word))) continue;
  await page.evaluate(async (code) => {
    const g = (window as any).__g;
    const m = (window as any).__m;
    g.exitSpecialModes({ closePark: true });
    g.homeView?.exit();
    g.voyage?.exit?.();
    document.querySelectorAll<HTMLElement>("#sea-map:not([hidden]) [data-act=close], #sea-map:not([hidden]) .close").forEach((b) => b.click());
    g.searchBox.hide();
    g.closeAllPanels();
    g.hud.setMenuOpen(false);
    g.setRosterOpen(false);
    const home = (): void => { const v = g.ensureHome(); document.body.dataset.mine = "on"; document.body.dataset.home = "on"; v.enter(m.freshHome("ich", "Ich", 5, 4), true, true, { cups: [], fish: {}, game: {} }); };
    new Function("g", "home", code.replaceAll("HOME", "home()"))(g, home);
  }, act).catch((e: Error) => { console.log(`FEHLER ${name}: ${e.message.split("\n")[0]}`); bad += 1; });
  await page.waitForTimeout(name === "Suche" ? 700 : 1100);
  await look(name);
}
await browser.close();
process.exit(bad ? 1 : 0);
