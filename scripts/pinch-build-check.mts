/**
 * Phone: two fingers zoom while something is being laid out, and never place anything. Needs `npm run dev`.
 *   npx tsx scripts/pinch-build-check.mts
 */
import { chromium } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:5173";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
let failed = 0;
const check = (ok: boolean, label: string): void => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
};

async function phone(width: number, height: number): Promise<void> {
  const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true })).newPage();
  page.on("pageerror", (error) => check(false, `Fehler: ${error.message}`));
  await page.addInitScript({ content: "window.__name = (fn) => fn; localStorage.setItem('cityline-name', 'Test-Zoom');" });
  await page.goto(`${BASE}/?e2e=1&preview=look&gfx=low&hour=9`);
  await page.waitForFunction(() => (window as any).__cityline?.ready, undefined, { timeout: 60_000 });
  await page.waitForTimeout(3000);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, ...at: number[][]) => cdp.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: at.map(([x, y], id) => ({ x: x!, y: y!, id })) });
  const state = () => page.evaluate(() => {
    const g = (window as any).__g;
    const of = (one: any) => (one.active ? [...one.points] : null);
    return { far: g.camera.distance as number, points: JSON.stringify([of(g.wakeBuilder), g.pierDraft && [g.pierDraft.startX, g.pierDraft.startZ, g.pierDraft.endX, g.pierDraft.endZ]]), open: g.pointers.size as number };
  });
  /** Until everything that was touched has arrived: without a graphics card a picture takes long. */
  const settle = () => page.evaluate(() => new Promise<void>((done) => { let n = 4; const next = (): void => { if (n-- > 0) requestAnimationFrame(next); else setTimeout(done, 60); }; next(); }));
  const wide = width > height;
  /** First finger lands on `a`, the second beside it, then they spread or close. */
  const pinch = async (label: string, a: number[], to: number): Promise<void> => {
    const b = (d: number) => (wide ? [a[0]! + d, a[1]!] : [a[0]!, a[1]! + d]);
    await settle();
    const before = await state();
    await touch("touchStart", a);
    await touch("touchStart", a, b(to > 1 ? 50 : 130));
    for (let i = 1; i <= 8; i += 1) {
      const d = to > 1 ? 50 + i * 10 : 130 - i * 10;
      await touch("touchMove", [a[0]!, a[1]! - i], b(d));
      await page.waitForTimeout(20);
    }
    await touch("touchEnd");
    await settle();
    const after = await state();
    const ratio = after.far / before.far;
    check(to > 1 ? ratio < 0.75 : ratio > 1.3, `${width}×${height} ${label}: Zoom ×${ratio.toFixed(2)}`);
    check(after.points === before.points, `${width}×${height} ${label}: nichts gesetzt oder verschoben`);
    check(after.open === 0, `${width}×${height} ${label}: kein Finger bleibt hängen`);
  };
  await page.evaluate(() => {
    const g = (window as any).__g;
    g.editRoute(null, null, { speed: 1, price: 20 });
    g.wakeBuilder.act("suggest");
  });
  await page.waitForTimeout(1500);
  /** Both fingers on the map, not on a button. */
  const free = () => page.evaluate((wide) => {
    const { canvas } = (window as any).__g;
    for (let y = 60; y < innerHeight - 20; y += 12) for (let x = 40; x < innerWidth - 20; x += 12)
      if ([0, 65, 130].every((d) => document.elementFromPoint(x + (wide ? d : 0), y + (wide ? 0 : d)) === canvas)) return [x, y];
    return null;
  }, wide);
  let spot = await free();
  for (let i = 0; !spot && i < 20; i += 1) {
    // Pages that are still fading out lie on top at first
    if (i === 0) console.log("     oben liegt noch:", await page.evaluate(() => { const el = document.elementFromPoint(100, 200); return `${el?.tagName}#${el?.id}.${el?.className}`; }));
    await page.waitForTimeout(500);
    spot = await free();
  }
  check(!!spot, `${width}×${height} Platz für zwei Finger`);
  if (!spot) {
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    return;
  }
  const [cx, cy] = spot as [number, number];
  await pinch("Anlage, freie Stelle", [cx, cy], 0.5);
  const knob = () => page.evaluate(() => {
    const b = (window as any).__g.wakeBuilder;
    return b.host.screen(b.points).filter(Boolean).map((k: any) => [k.x, k.y]).filter(([x, y]: number[]) => document.elementFromPoint(x!, y!) === b.host.canvas && document.elementFromPoint(x! + (innerWidth > innerHeight ? 130 : 0), y! + (innerWidth > innerHeight ? 0 : 130)) === b.host.canvas)[0] as number[] | undefined;
  });
  const mast = await knob();
  check(!!mast, `${width}×${height} ein Mast ist zu sehen`);
  if (mast) {
    await pinch("Finger auf einem Mast", mast, 2);
    await touch("touchStart", [cx, cy]);
    await touch("touchEnd");
    await settle();
    check((await state()).open === 0, `${width}×${height} Tippen lässt keinen Finger zurück`);
    await pinch("nach dem Tippen", ((await free()) ?? [cx, cy]) as number[], 0.5);
  }
  const far = (await state()).far;
  await page.evaluate(([x, y]) => (window as any).__g.canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -400, clientX: x, clientY: y, bubbles: true, cancelable: true })), [cx, cy]);
  await page.waitForTimeout(900);
  check((await state()).far < far * 0.9, `${width}×${height} Mausrad zoomt beim Bauen`);
  await page.evaluate(() => {
    const g = (window as any).__g;
    g.wakeBuilder.close();
    g.setTool("pier");
  });
  await page.waitForTimeout(600);
  await pinch("Pier", ((await free()) ?? [cx, cy]) as number[], 0.5);
  await page.context().close();
}
const only = process.argv[2];
if (only !== "quer") await phone(390, 844);
if (only !== "hoch") await phone(844, 390);
await browser.close();
if (failed) process.exit(1);
console.log("pinch-build-check: ok");
