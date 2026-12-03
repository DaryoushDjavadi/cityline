/**
 * Personal-Liste: Fenster mit allen Mitarbeitern, Lohn, Schulen, Feuern, Wünsche/Lob.
 * Desktop, Handy hoch 390×844 und quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/personal-liste npx tsx scripts/personal-liste-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/personal-liste";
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
    for (const id of ["#life-toast", "#toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}
const shot = async (page: Page, name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };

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
  for (const cells of [line(20, 8, 20, 36), line(16, 34, 24, 36), line(5, 20, 35, 20)]) await e2e(page, "apply", { type: "zoo", zoo: { op: "pbuild", kind: "path", cells } });
  for (const [kind, cell] of [["savanne", P(15, 26)], ["wald", P(21, 12)]] as [string, number][]) await e2e(page, "apply", { type: "zoo", zoo: { op: "pbuild", kind, cells: [cell] } });
  await e2e(page, "apply", { type: "zoo", zoo: { op: "buy", cell: P(15, 26), species: "giraffe", origin: "breeder" } });
  await e2e(page, "apply", { type: "zoo", zoo: { op: "janitor", hire: true } });
  await e2e(page, "apply", { type: "zoo", zoo: { op: "janitor", hire: true } });
  await e2e(page, "apply", { type: "zoo", zoo: { op: "act", tile: P(18, 36), kind: "artist" } });
  await e2e(page, "apply", { type: "zoo", zoo: { op: "act", tile: P(22, 36), kind: "mascot" } });
  await e2e(page, "advanceZoo", 16);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await pk(page, "lookAt", P(20, 36), 22, 0.7);
  await page.waitForTimeout(500);
}

type List = { open: boolean; selected: { role: string; name: string } | null; crew: { role: string; name: string; label: string; wageDay: number; skill: number; training: boolean }[] };
const staffList = (page: Page) => pk<List>(page, "staffList");

async function openList(page: Page): Promise<List> {
  await pk(page, "toggleStaff", true);
  await page.locator("#pk-staff").waitFor({ state: "visible", timeout: 5000 });
  await page.waitForTimeout(200);
  return staffList(page);
}

function assertCrew(list: List, label: string): void {
  const names = list.crew.map((e) => e.label);
  check(list.open, `${label}: Fenster offen`);
  check(list.crew.length >= 4, `${label}: ${list.crew.length} Leute in der Liste (erwartet ≥ 4)`);
  check(new Set(list.crew.map((e) => e.name)).size === list.crew.length, `${label}: Namen eindeutig (${names.join(" · ")})`);
  check(list.crew.some((e) => e.role === "janitor") && list.crew.some((e) => e.role === "artist") && list.crew.some((e) => e.role === "mascot"), `${label}: Hausmeister, Künstler und Maskottchen`);
}

function inView(page: Page, sel: string, fully = false): Promise<boolean> {
  return page.evaluate(({ sel, fully }) => {
    const panel = document.querySelector("#pk-staff") as HTMLElement | null;
    const el = panel?.querySelector(sel) as HTMLElement | null;
    if (!panel || !el) return false;
    const box = panel.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.height <= 6) return false;
    if (fully) return r.top >= box.top - 1 && r.bottom <= Math.min(box.bottom, window.innerHeight) + 1 && r.left >= box.left - 2 && r.right <= box.right + 2;
    return r.bottom > box.top + 4 && r.top < box.bottom - 4 && r.bottom > 0 && r.top < window.innerHeight;
  }, { sel, fully });
}
async function actionsVisible(page: Page) {
  const wage = await inView(page, ".stf-wage");
  const train = await inView(page, "[data-act='stf-train']");
  const fire = await inView(page, "[data-act='stf-fire-ask'], [data-act='stf-fire']");
  const thoughts = await inView(page, ".stf-thoughts span", true) || await inView(page, ".stf-thoughts li", true);
  const list = await inView(page, ".stf-list .stf-row");
  return { wage, train, fire, thoughts, list, cut: false };
}
async function resetStaffScroll(page: Page): Promise<void> {
  await page.evaluate(() => {
    const root = document.querySelector("#pk-staff");
    if (!root) return;
    for (const el of root.querySelectorAll<HTMLElement>(".stf-body, .stf-list, .stf-detail")) el.scrollTop = 0;
  });
  await page.waitForTimeout(80);
}

async function runView(page: Page, tag: string): Promise<void> {
  const prefix = tag ? `${tag}-` : "";
  const label = tag || "Desktop";
  await pk(page, "lookAt", P(20, 36), tag === "quer" ? 28 : 22, 0.7);
  const list = await openList(page);
  assertCrew(list, `${label} Liste`);
  const rudi = list.crew.find((e) => e.name === "Rudi") ?? list.crew[0];
  await pk(page, "staffPick", rudi.role, rudi.name);
  await page.waitForTimeout(200);
  await resetStaffScroll(page);
  const after = await staffList(page);
  check(after.selected?.name === rudi.name, `${label}: ${rudi.label} ausgewählt`);
  let vis = await actionsVisible(page);
  if (!vis.thoughts || !vis.train || !vis.fire) {
    await page.evaluate(() => {
      const detail = document.querySelector("#pk-staff .stf-detail") as HTMLElement | null;
      const body = document.querySelector("#pk-staff .stf-body") as HTMLElement | null;
      const thoughts = document.querySelector("#pk-staff .stf-thoughts") as HTMLElement | null;
      thoughts?.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (detail && thoughts) detail.scrollTop = Math.max(0, thoughts.offsetTop - 8);
      else if (body && thoughts) body.scrollTop = Math.min(body.scrollHeight, thoughts.offsetTop - 40);
    });
    await page.waitForTimeout(120);
    vis = await actionsVisible(page);
  }
  check(vis.list, `${label}: Liste sichtbar`);
  check(vis.wage && vis.train && vis.fire && vis.thoughts, `${label}: Lohn, Schulen, Feuern und Gedanken sichtbar, nicht abgeschnitten (Liste ${vis.list}, Lohn ${vis.wage}, Schulen ${vis.train}, Feuern ${vis.fire}, Gedanken ${vis.thoughts})`);
  const text = await page.locator("#pk-staff").innerText();
  check(/Lohn/.test(text) && /Schulen/.test(text) && /Entlassen/.test(text), `${label}: Texte Lohn, Schulen, Entlassen`);
  check(/wünsche und lob/i.test(text) && /wege|ordentlich|fegen|gäste|schulung|lohn|fair|stehen|park/i.test(text), `${label}: Gedanken sichtbar`);
  await resetStaffScroll(page);
  vis = await actionsVisible(page);
  if (!vis.list) await resetStaffScroll(page);
  await shot(page, `${prefix}01-liste.png`);
  await shot(page, `${prefix}02-detail.png`);
  await e2e(page, "apply", { type: "zoo", zoo: { op: "strain", role: rudi.role, name: rudi.name } });
  await page.waitForTimeout(400);
  await pk(page, "staffPick", rudi.role, rudi.name);
  await page.waitForTimeout(200);
  await resetStaffScroll(page);
  const trained = await staffList(page);
  const row = trained.crew.find((e) => e.name === rudi.name);
  check(!!row?.training, `${label}: ${rudi.label} ist in Schulung (nicht einsetzbar)`);
  const trainedText = await page.locator("#pk-staff").innerText();
  check(/In Schulung/.test(trainedText), `${label}: Status „In Schulung“ im Fenster`);
  const vis3 = await actionsVisible(page);
  check(vis3.list, `${label}: Liste bei Schulung sichtbar`);
  check(/In Schulung/.test(trainedText) && vis3.list, `${label}: Schulungsstatus und Liste zugleich sichtbar`);
  await shot(page, `${prefix}03-schulung.png`);
  await pk(page, "toggleStaff", false);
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
  await runView(page, "");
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
  await runView(m, tag);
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
