/**
 * Two players in one city: whatever one of them does, the other sees them exactly once, in normal size and where they really are.
 * Needs `npm run dev`. CHROMIUM_PATH=… npx tsx scripts/coop-figures-check.mts [1|2|3] [folder for pictures]
 * 1-3 = only this third of the list, to run them side by side.
 */
import { chromium, type Page } from "playwright";
// "Erlebnispark" etc.: only the cases with that word
const ONLY = process.env.ONLY;
const PART = Number(process.argv[2]) || 0;
const OUT = process.argv[3];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
const faults: string[] = [];
const open = async (who: string): Promise<Page> => {
  const page = await (await browser.newContext({ viewport: { width: 420, height: 300 } })).newPage();
  page.setDefaultTimeout(60_000);
  page.on("pageerror", (e) => faults.push(`${who}: ${e.message}`));
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto("http://localhost:5173/?e2e=1", { waitUntil: "load" });
  await page.locator("#lobby .city-new").waitFor();
  return page;
};
const ready = (p: Page, code = ""): Promise<unknown> => p.waitForFunction((c) => { const g = (window as any).__g; return g?.mode === "multi" && g.cityReady && !g.lobbyBusy && g.socket?.connected && (!c || g.room === c); }, code);
const [a, b] = await Promise.all([open("A"), open("B")]);
await a.evaluate(() => (document.querySelector("#lobby .city-new") as HTMLElement).click());
await a.waitForTimeout(400);
await a.evaluate(() => (document.querySelector("#solo-new") as HTMLElement).click());
await ready(a);
const code = await a.evaluate(() => (window as any).__g.room as string);
await b.evaluate((c) => void (window as any).__g.openCoopCity(c), code);
await ready(b, code);
// A house next to a short road, and both on foot in front of it
const cell = await a.evaluate(async () => {
  const g = (window as any).__g;
  const m = await import("/@fs/home/user/cityline/shared/src/index.ts" as string);
  const w = g.city.width;
  for (let r = 0; r < 60; r += 1) for (let k = 0; k < 40; k += 1) {
    const at = Math.round(w / 2 + Math.cos(k) * r) + Math.round(w / 2 + Math.sin(k) * r) * w;
    const cells = [-3, -2, -1, 0, 1, 2, 3].map((d) => at + w + d);
    if (!g.applyLocal({ type: "road", cells }, true).ok) continue;
    const home = m.freshHome(g.profileId, g.myName(), at, 0);
    if (g.applyLocal({ type: "home", owner: home.owner, home, place: true }, true).ok) return at;
  }
  return -1;
});
if (cell < 0) throw new Error("no place for the house");
// A lift, a harbour and a research boat, the same for both: a new city could not buy them yet
const spots = await a.evaluate(async () => {
  const g = (window as any).__g;
  const m = await import("/@fs/home/user/cityline/shared/src/index.ts" as string);
  const w = g.city.width;
  const near = Array.from({ length: w * w }, (_, i) => i).sort((p, q) => Math.hypot((p % w) - w / 2, Math.floor(p / w) - w / 2) - Math.hypot((q % w) - w / 2, Math.floor(q / w) - w / 2));
  const trial = structuredClone(g.city);
  trial.funds = 1e9;
  // Trying to build everywhere takes minutes: the harbour only where land meets the sea
  const coast = near.filter((i) => !m.isWater(trial, i) && [1, -1, w, -w].some((d) => trial.terrain[i + d] !== undefined && m.isWater(trial, i + d)));
  const put = (kind: number, cells: number[]): number => cells.slice(0, 400).find((index) => m.applyCommand(trial, { type: "service", index, kind }).ok) ?? -1;
  return { lift: put(m.ServiceKind.SkiLift, near), harbor: put(m.ServiceKind.Harbor, coast) };
});
for (const p of [a, b]) await p.evaluate(async ({ lift, harbor }) => {
  const g = (window as any).__g;
  const m = await import("/@fs/home/user/cityline/shared/src/index.ts" as string);
  const funds = g.city.funds;
  g.city.funds = 1e9;
  if (lift >= 0) m.applyCommand(g.city, { type: "service", index: lift, kind: m.ServiceKind.SkiLift });
  if (harbor >= 0) m.applyCommand(g.city, { type: "service", index: harbor, kind: m.ServiceKind.Harbor });
  g.city.funds = funds;
  const { boatDepth } = await import("/src/ui/seaPanel.ts" as string);
  // Somewhere deep, for the boat of the diver
  const w = g.city.width;
  for (let i = 0; i < w * w && !(window as any).__deep; i += 7) {
    const at = m.cellToWorld(g.city, i % w, Math.floor(i / w));
    if (boatDepth(g.city, at) > 4) (window as any).__deep = { ...at, cell: harbor };
  }
}, spots);
await a.waitForTimeout(1200);
// Everything sent is remembered, so the picture of the other one can be compared with it
await a.evaluate(() => { const g = (window as any).__g; const emit = g.socket.emit.bind(g.socket); g.socket.emit = (type: string, body: unknown) => { if (type === "snowboard") (window as any).__sent = body; return emit(type, body); }; });
const street = (p: Page, side: number): Promise<void> => p.evaluate(([at, d]) => { const g = (window as any).__g; delete g.parkView.isOpen; delete g.parkView.frame; const w = g.city.width; const x = (at! % w) - w / 2 + 0.5; const z = Math.floor(at! / w) - g.city.height / 2 + 1.5; g.exitSpecialModes({ closePark: true }); g.homeView?.exit(); g.commitWalkStart(x * 10 + d!, z * 10, 0); }, [cell, side]);

interface Seen { figures: number; pins: number; near: number; off: number; scale: number; gear: string }
const look = (): Promise<Seen> => a.evaluate(() => (window as any).__sent ?? null).then((sent) => b.evaluate((s) => {
  const g = (window as any).__g;
  const id = g.netPeers.find((p: any) => !g.isSelfPlayer(p.id))?.id;
  const indoors = g.homeView?.active;
  const lists = [g.view.peerFigures, ...(indoors ? [g.homeView.peers] : [])];
  const shown = lists.map((l: any) => l?.peers.get(id)).filter((p: any) => p?.root.visible);
  // Behind the boat the wakeboard draws the friend itself
  if (g.wakeWatch.active && shown.length === 0) return { figures: 1, pins: g.view.peerMarks.filter((m: any) => m.visible).length, near: 1, scale: 1, off: 0, gear: "wake" };
  const first = shown[0];
  let [near, scale] = [0, 0];
  // Every figure drawn at that place, whoever drew it
  if (first) {
    const V = first.root.position.constructor;
    for (const scene of [g.view.scene, ...(indoors ? [g.homeView.scene.scene] : [])]) scene.traverseVisible((node: any) => {
      if (!node.userData?.leftArm || !node.userData?.rightKnee) return;
      const at = node.getWorldPosition(new V());
      if (at.distanceTo(first.root.getWorldPosition(new V())) > 2.5) return;
      near += 1;
      scale = Math.max(scale, node.getWorldScale(new V()).y);
    });
  }
  const pos = first?.root.position;
  return { figures: shown.length, pins: g.view.peerMarks.filter((m: any) => m.visible).length, near, scale: +scale.toFixed(2), off: first && s ? +Math.hypot(pos.x - s.x, pos.z - s.z).toFixed(1) : -1, gear: first?.gear ?? "" };
}, sent));

/** Figures at the lit windows of the house, seen from the street. */
const atWindow = (): Promise<number> => b.evaluate((c) => (window as any).__g.view.gardens.seen(c).length, cell);

interface Case { name: string; run(): Promise<unknown>; /** -1: nobody to be seen. */ seen?: number; /** The place is another one on purpose. */ away?: boolean; wait?: number }
const act = (body: string): (() => Promise<unknown>) => async () => { await street(a, 3); await a.evaluate(`(() => { const g = window.__g; const home = g.homeAt(${cell}); ${body} })()`); };
const inHome = async (p: Page, x: number, z: number): Promise<void> => { await p.evaluate(([c, x, z]) => { const g = (window as any).__g; if (!g.homeView?.active) g.enterHome(g.homeAt(c), true); g.homeView.toWalk(x, z, 0); }, [cell, x, z]); };
const cases: Case[] = [
  { name: "Zu Fuß", run: act("") },
  { name: "Skateboard", run: act("g.startSkating(g.walk.x, g.walk.z, 0)") },
  { name: "BMX", run: act("g.startLandRide('bmx')") },
  { name: "Auto", run: act("g.startLandRide('car')") },
  { name: "Pitbike", run: act("g.startCityPitbike()") },
  { name: "Im Haus", run: () => inHome(a, 0.5, 2), seen: 0 },
  { name: "Im Garten", run: () => inHome(a, 7, -12), away: true },
  { name: "Wieder draußen", run: act("") },
  { name: "Jetski", run: act("g.startWaterRide('jetski')") },
  { name: "Kite", run: act("g.startWaterRide('kite')") },
  { name: "Segeln", run: act("g.startWaterRide('sail')") },
  { name: "Delfin", run: act("g.startWaterRide('dolphin')") },
  { name: "Surfen", run: act("g.startSurfing(-1)") },
  { name: "Snowboard", run: act("g.startSnowboarding(0, false, { x: g.walk.x, z: g.walk.z })") },
  { name: "Jagd", run: act("g.walk.huntMode?.(true)") },
  { name: "Erlebnispark", run: async () => {
    await act("g.walk.exit();")();
    // A fresh city has no park yet: the game believes it is open
    await a.evaluate(() => { const park = (window as any).__g.parkView; Object.defineProperty(park, "isOpen", { get: () => true, configurable: true }); park.frame = () => undefined; });
    await a.waitForTimeout(1100);
  }, seen: 0 },
  { name: "Sessellift", run: act(`g.startSnowboarding(${spots.lift}, true)`), away: true },
  { name: "Wakeboard", run: act(`g.startWakeboarding(${spots.harbor})`), away: true, wait: 2500 },
  { name: "Angeln", run: act("const { x, z } = g.walk; g.pendingFishSpot = { origin: { ok: true, x, y: g.walk.y ?? 0, z, yaw: 0, dist: 8, fromLabel: '' }, targetX: x, targetZ: z + 8, depth: 3 }; g.startFishingCast('bait_wurm')") },
  { name: "Tauchen", run: act("const at = g.city.progress.sea ??= { seq: 2, boats: [] }; const deep = window.__deep; if (!at.boats.length) at.boats.push({ id: 1, owner: 'Crew', home: deep.cell, x: deep.x, z: deep.z, heading: 0, path: [], readyAt: 0, hold: [], divers: [], lastCatch: 0, lastBounty: 0 }); g.seaOp = () => ({ ok: true }); g.startDive(1); if (!g.dive?.active) throw new Error('nicht getaucht')"), seen: 0 },
  { name: "Ballon", run: act("const { x, z } = g.walk; g.walk.exit(); g.balloon.enter({ index: 0, x, y: 30, z, color: 0xd9482c, scale: 1 }, g.city, 0)"), away: true },
  { name: "Neu verbunden", run: async () => { await street(a, 3); await a.evaluate(() => { const g = (window as any).__g; g.socket.disconnect(); g.socket.connect(); }); await a.waitForTimeout(2500); } },
  { name: "Von oben", run: act("g.walk.exit()"), away: true },
  { name: "Wieder zu Fuß", run: act("") },
];
await street(b, -6);
let bad = 0;
const check = async (view: string, one: Case): Promise<void> => {
  await one.run();
  await a.waitForTimeout(one.wait ?? 1100);
  const want = one.seen ?? 1;
  const faultsOf = (s: Seen): unknown[] => [s.figures !== want && `${s.figures} Figuren`, s.pins > 0 && "Kartenmarkierung daneben", want && s.near > 1 && `${s.near} Körper`, want && !one.away && s.scale > 1.4 && `Größe ${s.scale}`, want && !one.away && s.off > 12 && `${s.off} m daneben`].filter(Boolean);
  if (view === "Strasse" && !b.isClosed()) {
    const wanted = one.name === "Im Haus" ? 1 : 0;
    let there = await atWindow();
    for (let k = 0; k < 15 && there !== wanted; k += 1) { await a.waitForTimeout(400); there = await atWindow(); }
    if (there !== wanted) { bad += 1; console.log(`FALSCH ${one.name}: ${there} am Fenster statt ${wanted}`); }
  }
  // Without a graphics card a picture can take a second: what is on its way may still arrive
  let s = await look();
  let wrong = faultsOf(s);
  for (let k = 0; k < 12 && wrong.length; k += 1) { await a.waitForTimeout(400); s = await look(); wrong = faultsOf(s); }
  if (wrong.length) { bad += 1; console.log(await a.evaluate(() => { const g = (window as any).__g; return JSON.stringify({ park: g.parkView.isOpen, doing: g.presenceActivity().doing, out: g.figureOut, sent: (window as any).__sent }); })); }
  console.log(`${wrong.length ? "FALSCH" : "ok    "} ${view} · ${one.name}: ${wrong.join(", ")} ${JSON.stringify(s)}`);
  if (OUT) await b.screenshot({ path: `${OUT}/k-${view}-${one.name.replace(/\W/g, "")}.png` });
};
if (ONLY) cases.splice(0, cases.length, ...cases.filter((c) => c.name === "Zu Fuß" || ONLY.includes(c.name)));
const half = Math.ceil(cases.length / 2);
if (PART !== 3) for (const one of PART === 1 ? cases.slice(0, half) : PART === 2 ? cases.slice(half) : cases) await check("Strasse", one);
if (!ONLY && (PART === 0 || PART === 3)) {
await inHome(b, 2, -12);
for (const name of ["Zu Fuß", "Im Haus", "Im Garten", "Auto", "Von oben"]) await check("Garten", { ...cases.find((c) => c.name === name)!, ...(name === "Im Haus" ? { seen: 1, away: true } : {}) });
}
for (const fault of faults) console.log("FEHLER", fault);
await browser.close();
console.log(bad || faults.length ? `${bad} falsch` : "coop-figures-check: ok");
process.exit(bad || faults.length ? 1 : 0);
