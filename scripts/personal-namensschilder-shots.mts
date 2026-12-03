/**
 * Namensschilder über Hausmeister, Straßenkünstler und Maskottchen in der normalen Parkansicht.
 * Desktop nah und normale Iso-Zoomstufe, Handy hoch (390×844) und quer (844×390), optional Zu Fuß.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/personal-namensschilder npx tsx scripts/personal-namensschilder-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/personal-namensschilder";
mkdirSync(SHOTS, { recursive: true });
const failures: string[] = [];
const check = (ok: unknown, label: string) => {
  if (!ok) failures.push(label);
  console.log(`${ok ? "✓" : "✗"} ${label}`);
};
type E2E = Record<string, (...args: any[]) => any>;
const e2e = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E[name] as (...a: unknown[]) => unknown)(...args), { name, args }) as Promise<T>;
const pk = <T = any>(page: Page, name: string, ...args: unknown[]) =>
  page.evaluate(({ name, args }) => ((window as unknown as { __citylineE2E: E2E }).__citylineE2E.parkUi() as Record<string, (...a: unknown[]) => unknown>)[name](...args), { name, args }) as Promise<T>;
const P = (x: number, y: number) => y * 40 + x;
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};
type Zoo = { janitors?: number; janitorNames?: string[]; acts?: { tile: number; kind: string; name: string }[]; visitors: number };
type Staff = { janitors: { x: number; z: number; name: string }[]; acts: { x: number; z: number; name: string; kind: string }[]; labels: { x: number; y: number; z: number; text: string; left: number; top: number; right: number; bottom: number }[] };
type Chrome = { top: number; bottom: number; width: number; height: number };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ funds: number; revision: number }>(page, "apply", { type: "zoo", zoo });
const staffOf = (page: Page) => pk<Staff>(page, "staff");

async function boot(page: Page): Promise<void> {
  await page.addInitScript({ content: "window.__name = (fn) => fn;" });
  await page.goto(`${BASE}/?e2e=1&gfx=high`, { waitUntil: "networkidle" });
  const gate = page.locator("#name-gate");
  if (await gate.isVisible().catch(() => false)) {
    await page.locator("#gate-name").fill("Daryoush");
    await page.locator("#gate-enter").click();
    await gate.waitFor({ state: "hidden", timeout: 15_000 });
  }
  await page.locator("#lobby-create > summary").click().catch(() => undefined);
  await page.locator("#map-seed").fill("1842");
  await page.locator("#solo-new").click();
  await page.locator("#lobby").waitFor({ state: "hidden", timeout: 20_000 });
  await page.waitForFunction(() => Boolean((window as Window & { __cityline?: { ready?: boolean } }).__cityline?.ready), undefined, { timeout: 40_000 });
}
async function clean(page: Page): Promise<void> {
  await e2e(page, "dismissUi");
  await page.evaluate(() => {
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}
const shot = async (page: Page, name: string) => { await pk(page, "hidePanel").catch(() => null); await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };

async function waitPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await e2e(page, "advanceZoo", 1);
    const ready = await page.evaluate(() => Boolean((window as unknown as { __citylineE2E: { zoo(): { park?: unknown } | null } }).__citylineE2E.zoo()?.park));
    if (ready) return;
    await page.waitForTimeout(200);
  }
  throw new Error("Tierpark nicht bereit");
}

async function setup(page: Page): Promise<void> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await waitPark(page);
  for (const cells of [line(20, 8, 20, 36), line(16, 34, 24, 36), line(5, 20, 35, 20), line(8, 8, 32, 8)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  for (const [kind, cell] of [["savanne", P(15, 26)], ["wald", P(21, 12)]] as [string, number][]) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31)]], ["bench", [P(19, 24)]], ["bin", [P(21, 24)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  for (const s of ["giraffe", "zebra"]) await zooCmd(page, { op: "buy", cell: P(15, 26), species: s, origin: "breeder" });
  await zooCmd(page, { op: "janitor", hire: true });
  await zooCmd(page, { op: "janitor", hire: true });
  await zooCmd(page, { op: "act", tile: P(18, 36), kind: "artist" });
  await zooCmd(page, { op: "act", tile: P(22, 36), kind: "mascot" });
  await e2e(page, "advanceZoo", 24);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(800);
}

function assertNames(z: Zoo, label: string): void {
  const janitors = z.janitorNames ?? [];
  check(z.janitors === 2 && janitors.length === 2 && janitors[0] !== janitors[1], `${label}: zwei Hausmeister mit verschiedenen Namen (${janitors.join(", ")})`);
  const artist = z.acts?.find((a) => a.kind === "artist");
  const mascot = z.acts?.find((a) => a.kind === "mascot");
  check(!!artist?.name, `${label}: Straßenkünstler hat einen Namen (${artist?.name ?? "—"})`);
  check(!!mascot?.name, `${label}: Maskottchen hat einen Namen (${mascot?.name ?? "—"})`);
  const all = [...janitors, artist?.name ?? "", mascot?.name ?? ""].filter(Boolean);
  check(new Set(all).size === all.length, `${label}: alle Vornamen eindeutig`);
}

const chromeOf = (page: Page) => page.evaluate((): Chrome => {
  const top = document.querySelector<HTMLElement>(".pk-top")?.getBoundingClientRect();
  const bar = document.querySelector<HTMLElement>("#pk-build")?.getBoundingClientRect();
  return { top: top?.bottom ?? 0, bottom: bar?.top ?? window.innerHeight, width: window.innerWidth, height: window.innerHeight };
});

async function checkLabels(page: Page, label: string, expect: number, clipUi = true): Promise<Staff> {
  const staff = await staffOf(page);
  const texts = staff.labels.map((entry) => entry.text);
  check(texts.length >= expect, `${label}: ${texts.length} Schilder sichtbar (erwartet ≥ ${expect})`);
  check(texts.every((t) => /^(Hausmeister|Straßenkünstler|Maskottchen) /.test(t)), `${label}: Schilder im Format „Rolle Vorname“ (${texts.join(" · ")})`);
  check(new Set(texts).size === texts.length, `${label}: Schildtexte eindeutig`);
  check(!texts.some((t) => /Besucher|Gast/i.test(t)), `${label}: keine Besucherschilder`);
  if (clipUi) {
    const chrome = await chromeOf(page);
    for (const entry of staff.labels) {
      check(entry.top >= chrome.top - 1, `${label}: „${entry.text}“ vollständig unter der Kopfliste (oben ${entry.top.toFixed(1)}, Leiste ${chrome.top.toFixed(1)})`);
      check(entry.bottom <= chrome.bottom + 1, `${label}: „${entry.text}“ vollständig über der Bauleiste (unten ${entry.bottom.toFixed(1)}, Leiste ${chrome.bottom.toFixed(1)})`);
      check(entry.left >= -1 && entry.right <= chrome.width + 1, `${label}: „${entry.text}“ im Bild (${entry.left.toFixed(0)}–${entry.right.toFixed(0)} bei Breite ${chrome.width})`);
    }
  }
  return staff;
}

async function cropLabel(page: Page, text: string, file: string): Promise<void> {
  const box = await page.evaluate((want) => {
    const staff = (window as unknown as { __citylineE2E: { parkUi(): { staff(): { labels: { text: string; left: number; top: number; right: number; bottom: number }[] } } } }).__citylineE2E.parkUi().staff();
    const entry = staff.labels.find((row) => row.text === want) ?? staff.labels.slice().sort((a, b) => a.top - b.top)[0];
    if (!entry) return null;
    const pad = 40;
    const x = Math.max(0, Math.floor(entry.left - pad));
    const y = Math.max(0, Math.floor(entry.top - pad));
    const right = Math.min(window.innerWidth, Math.ceil(entry.right + pad));
    const bottom = Math.min(window.innerHeight, Math.ceil(entry.bottom + pad));
    return { x, y, width: Math.max(8, right - x), height: Math.max(8, bottom - y), text: entry.text };
  }, text);
  check(!!box, `${file}: Close-crop für „${text}“`);
  if (box) await page.screenshot({ path: path.join(SHOTS, file), clip: box });
}

async function runView(page: Page, tag: string, withWalk: boolean): Promise<void> {
  const prefix = tag ? `${tag}-` : "";
  const label = tag || "Desktop";
  const z = await zooState(page);
  assertNames(z, label);
  await e2e(page, "advanceZoo", 8);
  await page.waitForTimeout(1200);
  const cam = tag === "hoch"
    ? { nah: [P(20, 36), 18, 0.85] as const, iso: [P(21, 36), 34, 0.95] as const }
    : tag === "quer"
      ? { nah: [P(20, 37), 20, 0.85] as const, iso: [P(20, 36), 32, 0.7] as const }
      : { nah: [P(20, 36), 13, 0.55] as const, iso: [P(20, 36), 32, 0.7] as const };
  await pk(page, "lookAt", ...cam.nah);
  await page.waitForTimeout(600);
  const nah = await checkLabels(page, `${label} nah`, 4);
  await shot(page, `${prefix}01-nah.png`);
  const topSign = nah.labels.slice().sort((a, b) => a.top - b.top)[0]?.text ?? "Straßenkünstler Klaus";
  await cropLabel(page, topSign, `${prefix}01-nah-oben.png`);
  await pk(page, "lookAt", ...cam.iso);
  await page.waitForTimeout(500);
  await checkLabels(page, `${label} Iso`, 4);
  await shot(page, `${prefix}02-iso.png`);
  await cropLabel(page, "Hausmeister Bernd", `${prefix}02-iso-bernd.png`);
  if (withWalk) {
    check(await pk<boolean>(page, "walkEnter"), `${label}: Zu Fuß startet`);
    const staff = await staffOf(page);
    // Stand on the path in front of the gate, look toward the crew, slightly down.
    await pk(page, "walkAt", 20, 33, Math.PI, -0.55);
    await page.waitForTimeout(400);
    await checkLabels(page, `${label} Zu Fuß`, 1, false);
    await shot(page, `${prefix}03-zu-fuss.png`);
    await pk(page, "walkExit");
    await page.waitForTimeout(300);
  }
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await setup(page);
  await openPark(page);
  await runView(page, "", true);
  await page.close();
}

for (const [w, h, tag] of (process.env.DESKTOP_ONLY ? [] : [[390, 844, "hoch"], [844, 390, "quer"]]) as readonly [number, number, string][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await boot(m);
  await e2e(m, "showcase", 10);
  await e2e(m, "setOverlay", { zones: false });
  await setup(m);
  await openPark(m);
  await runView(m, tag, false);
  await ctx.close();
}

await browser.close();
const real = errors.filter((e) => !/favicon|WebGL|GPU stall|ReadPixels/i.test(e));
check(real.length === 0, `keine Konsolenfehler (${real.slice(0, 2).join(" | ")})`);
if (failures.length) {
  console.log(`\n${failures.length} Prüfungen fehlgeschlagen:`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log("\nalle Prüfungen ok");
