/**
 * Feedback-Detail: Eintrag anklicken zeigt Infos, Sprung erst nach bewusstem Klick.
 * Desktop 1280×800, Handy hoch 390×844 und quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/feedback-detail npx tsx scripts/feedback-detail-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/feedback-detail";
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
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}
const shot = async (page: Page, name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e(page, "apply", { type: "zoo", zoo });

async function setup(page: Page): Promise<void> {
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 3, 4);
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  await e2e(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  await e2e(page, "advanceZoo", 2);
  for (const cells of [line(20, 8, 20, 33), line(5, 20, 35, 20), line(8, 8, 32, 8), line(8, 9, 8, 19), line(32, 9, 32, 19)]) await zooCmd(page, { op: "pbuild", kind: "path", cells });
  const habitats: [string, number][] = [["savanne", P(15, 33)], ["wald", P(21, 33)], ["wasser", P(15, 26)], ["polar", P(21, 26)], ["wiese", P(9, 21)], ["savanne", P(26, 21)], ["wald", P(21, 12)], ["wiese", P(14, 13)]];
  for (const [kind, cell] of habitats) await zooCmd(page, { op: "pbuild", kind, cells: [cell] });
  for (const [kind, cells] of [["food", [P(19, 31), P(9, 19)]], ["drink", [P(21, 31), P(31, 19)]], ["souvenir", [P(19, 21)]], ["bench", [P(19, 19), P(14, 19), P(26, 19)]], ["tree", [P(7, 23), P(28, 16), P(35, 26), P(4, 31), P(34, 35), P(6, 3), P(9, 2), P(29, 2), P(33, 5), P(35, 2)]], ["flowers", [P(18, 38), P(22, 38), P(10, 4), P(31, 4)]]] as const) await zooCmd(page, { op: "pbuild", kind, cells });
  const buy = (cell: number, species: string) => zooCmd(page, { op: "buy", cell, species, origin: "breeder" });
  for (const s of ["giraffe", "zebra"]) await buy(P(15, 33), s);
  for (const s of ["monkey", "redpanda"]) await buy(P(21, 33), s);
  for (const s of ["elephant", "kangaroo"]) await buy(P(26, 21), s);
  for (const s of ["bear", "wolf"]) await buy(P(21, 12), s);
  await e2e(page, "advanceZoo", 30);
  await e2e(page, "setHour", 10);
  const found = await page.evaluate(() => {
    const ui = (window as unknown as { __citylineE2E: { parkUi: () => { blueprintFit: (bp: string, tile: number) => { problem?: string; dir: number } } } }).__citylineE2E.parkUi();
    for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
      const fit = ui.blueprintFit("looping", y * 40 + x);
      if (!fit.problem) return { tile: y * 40 + x, dir: fit.dir };
    }
    return null;
  });
  if (found) await zooCmd(page, { op: "cblueprint", bp: "looping", tile: found.tile, dir: found.dir });
  const zoo = await e2e<{ coasters?: { id: number }[]; visitors: number }>(page, "zoo");
  if (zoo.coasters?.[0]) {
    await zooCmd(page, { op: "cstate", coaster: zoo.coasters[0].id, state: "open" });
    await zooCmd(page, { op: "cprice", coaster: zoo.coasters[0].id, price: 18 });
  }
  await zooCmd(page, { op: "sprice", tile: P(19, 31), price: 13 });
  await zooCmd(page, { op: "sprice", tile: P(31, 19), price: 1 });
  await e2e(page, "advanceZoo", 12);
  await pk(page, "enter");
  await page.waitForTimeout(1200);
}

function clearance(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector("#pk-fb") as HTMLElement | null;
    const hint = document.querySelector("#pk-hint") as HTMLElement | null;
    const bar = document.querySelector("#pk-build") as HTMLElement | null;
    const compact = window.innerWidth <= 1100 || window.innerHeight <= 520;
    const box = panel?.getBoundingClientRect();
    const hintBox = hint?.getBoundingClientRect();
    const barBox = bar?.getBoundingClientRect();
    const barHidden = !bar || getComputedStyle(bar).visibility === "hidden" || getComputedStyle(bar).display === "none";
    const hintHidden = !hint || getComputedStyle(hint).visibility === "hidden" || (hintBox?.height ?? 0) < 4;
    const panelBottom = box?.bottom ?? 0;
    const hintTop = hintHidden ? Infinity : (hintBox?.top ?? Infinity);
    const barTop = barHidden ? Infinity : (barBox?.top ?? Infinity);
    return { ok: compact || panelBottom <= Math.min(hintTop, barTop) + 1, panelBottom, hintTop: Number.isFinite(hintTop) ? hintTop : -1, barTop: Number.isFinite(barTop) ? barTop : -1, compact };
  });
}

function detailFit(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector("#pk-fb") as HTMLElement | null;
    const detail = panel?.querySelector(".fb-detail") as HTMLElement | null;
    const go = panel?.querySelector(".fb-detail [data-act='fb-go'], .fb-detail [data-act='fb-back']") as HTMLElement | null;
    if (!panel || !detail) return { ok: false, reason: "kein Detail" };
    const box = panel.getBoundingClientRect();
    const d = detail.getBoundingClientRect();
    const g = go?.getBoundingClientRect();
    const inside = (r: DOMRect, name: string) => {
      if (r.top < box.top - 1) return `${name} oben abgeschnitten`;
      if (r.bottom > Math.min(box.bottom, window.innerHeight) + 1) return `${name} unten abgeschnitten`;
      if (r.left < box.left - 2 || r.right > box.right + 2) return `${name} seitlich abgeschnitten`;
      return "";
    };
    const reason = inside(d, "Detail") || (g ? inside(g, "Knopf") : "kein Knopf");
    return { ok: !reason, reason };
  });
}

async function openBoard(page: Page): Promise<void> {
  const btn = page.locator(".pk-fbbtn");
  await btn.waitFor({ state: "visible", timeout: 8000 });
  await btn.click();
  await page.locator("#pk-fb").waitFor({ state: "visible", timeout: 5000 });
  await page.waitForTimeout(250);
}

async function runView(page: Page, tag: string): Promise<void> {
  const prefix = tag ? `${tag}-` : "";
  const label = tag || "Desktop";
  await pk(page, "lookAt", P(20, 20), tag === "quer" ? 48 : 70, 0.6);
  await page.waitForTimeout(400);
  await openBoard(page);
  const comments = await page.locator("#pk-fb .fb-c").count();
  check(comments >= 4, `${label}: Liste mit Einträgen (${comments})`);
  check(await page.locator('#pk-fb [data-act="fb-filter"]').count() >= 4, `${label}: Kategorien sichtbar`);
  const clear = await clearance(page);
  check(clear.ok, `${label}: Tafel oberhalb von Hinweis und Bauleiste (unten ${clear.panelBottom.toFixed(0)}, Hinweis ${clear.hintTop}, Leiste ${clear.barTop})`);
  await shot(page, `${prefix}01-liste.png`);

  await page.locator('#pk-fb [data-act="fb-filter"][data-cat="lob"]').click();
  await page.waitForTimeout(200);
  const lobHab = page.locator('#pk-fb .fb-c.lob button[data-kind="habitat"]').first();
  const lobAny = page.locator("#pk-fb .fb-c.lob .fb-open").first();
  const pick = (await lobHab.count()) > 0 ? lobHab : lobAny;
  check((await pick.count()) > 0, `${label}: Lob-Eintrag zum Anklicken`);
  const pingsBefore = await page.locator(".pk-ping").count();
  const camBefore = await pk<number[] | null>(page, "cameraPose");
  await pick.click();
  await page.waitForTimeout(350);
  check(await page.locator("#pk-fb .fb-detail").isVisible(), `${label}: Detail eines Lobs öffnet`);
  check(await page.locator("#pk-fb").isVisible(), `${label}: Tafel bleibt offen (kein Sofort-Sprung)`);
  check(await page.locator('#pk-fb [data-act="fb-filter"]').count() >= 4, `${label}: Kategorien bleiben im Detail`);
  check((await page.locator(".pk-ping").count()) === pingsBefore, `${label}: noch kein Ort-Ring`);
  const detailText = await page.locator("#pk-fb .fb-detail").innerText();
  check(/Lob/i.test(detailText), `${label}: Kategorie Lob im Detail`);
  check(/Ort/i.test(detailText), `${label}: Ort als Text im Detail`);
  const go = page.locator("#pk-fb .fb-detail [data-act='fb-go']");
  const back = page.locator("#pk-fb .fb-detail [data-act='fb-back']");
  check((await go.count()) === 1, `${label}: Sprung-Knopf im Detail`);
  check((await back.count()) === 1, `${label}: Zurück zur Liste`);
  check(/zeigen|Zum Ort/i.test(await go.innerText()), `${label}: Sprung-Knopf beschriftet (${(await go.innerText()).trim()})`);
  const fit = await detailFit(page);
  check(fit.ok, `${label}: Detail vollständig, nichts abgeschnitten${fit.reason ? " – " + fit.reason : ""}`);
  check((await clearance(page)).ok, `${label}: Detail-Tafel oberhalb der Leiste`);
  const camMid = await pk<number[] | null>(page, "cameraPose");
  check(!!camBefore && !!camMid && camBefore.every((v, i) => Math.abs(v - camMid[i]) < 0.25), `${label}: Kamera unverändert vor dem Sprung`);
  await shot(page, `${prefix}02-detail-lob.png`);

  await go.click();
  await page.waitForTimeout(1200);
  const ping = await page.locator(".pk-ping").count();
  const habitat = await page.locator("#zoo-panel").isVisible().catch(() => false);
  const ride = await page.locator("#ride-panel").isVisible().catch(() => false);
  const camAfter = await pk<number[] | null>(page, "cameraPose");
  const moved = !!camBefore && !!camAfter && camBefore.some((v, i) => Math.abs(v - camAfter[i]) > 0.4);
  check(ping >= 1 || habitat || ride || moved, `${label}: nach Zeigen ist der Ort da (Ring ${ping}, Gehege ${habitat}, Panel ${ride}, Kamera bewegt ${moved})`);
  await shot(page, `${prefix}03-zeigen.png`);
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await setup(page);
  await runView(page, "");
  await page.close();
}
for (const [w, h, tag] of (process.env.DESKTOP_ONLY ? [] : [[390, 844, "hoch"], [844, 390, "quer"]]) as readonly [number, number, string][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await setup(m);
  await runView(m, tag);
  await ctx.close();
}
await browser.close();
const real = errors.filter((e) => !/favicon|WebGL|GPU stall|ReadPixels|Failed to load resource/i.test(e));
check(real.length === 0, `keine Konsolenfehler (${real.slice(0, 2).join(" | ")})`);
if (failures.length) {
  console.log(`\n${failures.length} Prüfungen fehlgeschlagen:`);
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log("\nalle Prüfungen ok");
