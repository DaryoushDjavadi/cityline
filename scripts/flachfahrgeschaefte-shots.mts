/**
 * Flachfahrgeschäfte: Karussell, Riesenrad, Autoscooter — Platzierung, Fenster,
 * Preis, Schlange, Animation, Bewertung, Handy/Quer ohne Abschneiden.
 *   CITYLINE_CLIENT=http://127.0.0.1:8841 SHOTS=/workspace/cityline-shots/flachfahrgeschaefte npx tsx scripts/flachfahrgeschaefte-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8841";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/flachfahrgeschaefte";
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
const HABITAT = P(15, 9);
const CAROUSEL = P(18, 18);
const WHEEL = P(21, 18);
const BUMPER = P(17, 21);
const okZoo = (res: { ok?: boolean; reason?: string } | null | undefined) => Boolean(res) && res?.ok !== false && !res?.reason;
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });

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
  await e2e(page, "dismissUi").catch(() => undefined);
  await page.evaluate(() => {
    for (const id of ["#life-toast", "#toast", "#pk-toast", "#status", "#quest"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}

const shot = async (page: Page, name: string) => {
  await clean(page);
  const vp = page.viewportSize();
  if (vp) await page.mouse.move(vp.width / 2, 24);
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, name) });
};
const shotTop = async (page: Page, name: string) => {
  await clean(page);
  const vp = page.viewportSize();
  if (vp) await page.mouse.move(vp.width / 2, 24);
  await page.waitForTimeout(150);
  await page.locator(".pk-top").first().screenshot({ path: path.join(SHOTS, name) });
};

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
  if (!area) throw new Error("Kein freies Feld");
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  await e2e(page, "apply", { type: "road", cells: [await idx(area.x, area.y + 3), await idx(area.x + 1, area.y + 3), await idx(area.x + 2, area.y + 3)] });
  const park = await e2e<{ reason?: string }>(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  check(!park?.reason, `Erlebnispark gesetzt (${JSON.stringify(park)})`);
  await waitPark(page);
  for (const cells of [line(20, 8, 20, 38), line(16, 20, 24, 20)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT] })), "Savanne gesetzt");
  for (const species of ["giraffe", "zebra", "zebra"]) {
    check(okZoo(await zooCmd(page, { op: "buy", cell: HABITAT, species, origin: "breeder" })), `Tier ${species}`);
  }
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "drink", cells: [P(19, 21)] })), "Getränkestand");
  check(okZoo(await zooCmd(page, { op: "pbuild", kind: "food", cells: [P(21, 22)] })), "Essensstand");
  await e2e(page, "advanceZoo", 12);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
    await page.waitForTimeout(400);
  }
  check(await page.locator(".pk-walkbtn").isVisible(), "Park offen");
}

async function clickTile(page: Page, tile: number): Promise<void> {
  const at = await pk<{ x: number; y: number } | null>(page, "tileScreen", tile);
  if (!at || at.x < 8 || at.y < 8) throw new Error(`tile ${tile} not on screen (${JSON.stringify(at)})`);
  await page.mouse.move(at.x, at.y);
  await page.waitForTimeout(250);
  await page.mouse.click(at.x, at.y);
}

type Flat = { id: number; kind: string; name: string; tile: number; state: string; price: number; queue?: number[]; excitement: number };
type Zoo = { flats?: Flat[]; visitors: number };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");

const topRowLayout = (page: Page) =>
  page.evaluate(() => {
    const top = document.querySelector(".pk-top") as HTMLElement | null;
    if (!top) return { ok: false, title: "", sameRow: false, chipsBelow: false, acts: [] as string[], detail: "no top" };
    const y = (el: Element) => Math.round(el.getBoundingClientRect().top);
    const back = top.querySelector(".zi-back");
    const chips = top.querySelector(".pk-chips");
    const btns = [...top.querySelectorAll(".pk-statbtn")];
    const acts = btns.map((b) => (b as HTMLElement).dataset.act ?? "");
    const ys = btns.map((b) => y(b));
    const backY = back ? y(back) : -1;
    const sameRow = btns.length === 4 && ys.every((v) => Math.abs(v - backY) <= 8);
    const chipsBelow = Boolean(chips && back && y(chips) > backY + 16);
    const title = (top.querySelector("#pk-name")?.textContent ?? "").replace(/\s+/g, " ").trim();
    return { ok: true, title, sameRow, chipsBelow, acts, backY, btnYs: ys, chipsY: chips ? y(chips) : -1 };
  });

const panelLayout = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector("#ride-panel") as HTMLElement | null;
    const bar = document.querySelector(".pk-build") as HTMLElement | null;
    const close = document.querySelector('#ride-panel [data-act="rp-close"]') as HTMLElement | null;
    const actions = [...document.querySelectorAll("#ride-panel [data-act=\"rp-close\"], #ride-panel .rp-states button, #ride-panel .rp-price button")];
    if (!panel || panel.hidden) return { visible: false, overlap: false, clipped: false, closeVisible: false, actionClipped: false, panelBottom: 0, barTop: 0 };
    const a = panel.getBoundingClientRect();
    const b = bar?.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const barStyle = bar ? getComputedStyle(bar) : null;
    const barVisible = Boolean(bar && barStyle && barStyle.visibility !== "hidden" && barStyle.display !== "none" && (barStyle.opacity === "" || Number(barStyle.opacity) > 0.05));
    const clipped = a.left < -1 || a.right > vw + 1 || a.top < -1 || a.bottom > vh + 1;
    const overlap = Boolean(barVisible && b && a.right > b.left + 2 && a.left < b.right - 2 && a.bottom > b.top + 2 && a.top < b.bottom - 2);
    const closeBox = close?.getBoundingClientRect();
    const closeVisible = Boolean(closeBox && closeBox.width > 8 && closeBox.height > 8 && closeBox.top >= 0 && closeBox.bottom <= vh && closeBox.left >= 0 && closeBox.right <= vw);
    const actionClipped = actions.some((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      if (r.bottom > a.bottom + 1 || r.top < a.top - 1) return true;
      if (barVisible && b && r.right > b.left + 2 && r.left < b.right - 2 && r.bottom > b.top + 2 && r.top < b.bottom - 2) return true;
      return false;
    });
    return { visible: true, overlap, clipped, closeVisible, actionClipped, panelBottom: Math.round(a.bottom), barTop: b ? Math.round(b.top) : 0, barRight: b ? Math.round(b.right) : 0, panelLeft: Math.round(a.left), height: Math.round(a.height), barVisible };
  });

async function placeByClick(page: Page, tool: string, tile: number, label: string): Promise<Flat | undefined> {
  await page.locator('#pk-build [data-act="tab"][data-tab="rides"]').click();
  await page.waitForTimeout(200);
  const item = page.locator(`#pk-build [data-tool="${tool}"]`);
  check(await item.isVisible(), `${label} in der Bauleiste sichtbar`);
  await item.click();
  await page.waitForTimeout(200);
  await pk(page, "lookAt", tile, 36, 0.45);
  await pk(page, "setPolar", 0.85);
  await page.waitForTimeout(500);
  await clickTile(page, tile);
  await pk(page, "setPolar", null);
  await page.waitForTimeout(600);
  const zoo = await zooState(page);
  const made = zoo.flats?.find((f) => f.tile === tile);
  check(!!made, `${label} gebaut (tile ${tile}, flats=${zoo.flats?.length ?? 0})`);
  const ride = await pk<{ open: boolean; coaster: number }>(page, "ride");
  check(ride.open && made && ride.coaster === made.id, `${label}: Fenster öffnet nach dem Setzen`);
  const toolNow = await page.evaluate(() => (document.querySelector("#park-view") as HTMLElement | null)?.dataset.tool ?? "");
  check(toolNow === "select" || toolNow === "", `${label}: Werkzeug ist aus (kein Restgeist), tool=${toolNow}`);
  return made;
}

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });

await boot(page);
await e2e(page, "showcase", 10);
await e2e(page, "setOverlay", { zones: false });
await setup(page);
await e2e(page, "setHour", 11);
await openPark(page);
await page.waitForTimeout(800);

// Header: title fully readable on one row at 1280.
const deskTop = await topRowLayout(page);
const titleInfo = await page.locator("#pk-name").evaluate((el) => {
  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  return { text, clipped: el.scrollWidth > el.clientWidth + 1 || /…|\.\.\./.test(text) };
});
check(!titleInfo.clipped && titleInfo.text.length > 0, `Desktop-Titel lesbar in einer Zeile („${titleInfo.text}“)`);
await shotTop(page, "desktop-01-header.png");
await pk(page, "lookAt", P(20, 19), 36, 0.5);
await shot(page, "desktop-02-park.png");

// Place all three with real clicks.
const carousel = await placeByClick(page, "flat:carousel", CAROUSEL, "Karussell");
await pk(page, "lookAt", CAROUSEL, 22, 0.6);
await page.waitForTimeout(400);
await shot(page, "desktop-03-karussell-gebaut.png");

if (carousel) {
  const plus = page.locator('#ride-panel [data-act="price"][data-d="1"]');
  for (let i = 0; i < 3; i += 1) await plus.click();
  await page.waitForTimeout(200);
  const priceText = await page.locator("#ride-panel .rp-price b").innerText();
  check(/7\s*€/.test(priceText) || /[5-9]\s*€/.test(priceText), `Karussell-Preis vom Spieler gesetzt (${priceText})`);
  const body = await page.locator("#ride-panel").innerText();
  check(/Aufregung|Intensität|Übelkeit/.test(body), "Bewertung im Fenster");
  await shot(page, "desktop-04-karussell-fenster-preis.png");
  await page.locator('#ride-panel [data-act="state"][data-state="open"]').click();
  await page.waitForTimeout(300);
  check((await zooState(page)).flats?.find((f) => f.id === carousel.id)?.state === "open", "Karussell geöffnet");
  await e2e(page, "advanceZoo", 40);
  await page.waitForTimeout(2500);
  const after = (await zooState(page)).flats?.find((f) => f.id === carousel.id);
  check((after?.queue?.length ?? 0) > 0, `Schlange am Karussell (${after?.queue?.length ?? 0} Felder)`);
  await pk(page, "lookAt", CAROUSEL, 18, 0.7);
  await page.waitForTimeout(800);
  await shot(page, "desktop-05-karussell-offen-schlange.png");
}

const wheel = await placeByClick(page, "flat:wheel", WHEEL, "Riesenrad");
if (wheel) await page.locator('#ride-panel [data-act="state"][data-state="open"]').click();
await page.waitForTimeout(200);
await pk(page, "lookAt", WHEEL, 20, 0.75);
await page.waitForTimeout(1800);
await shot(page, "desktop-06-riesenrad-dreht.png");
const wheelBody = await page.locator("#ride-panel").innerText();
check(/Riesenrad|Aufregung/.test(wheelBody), "Riesenrad-Fenster mit Bewertung");

const bumper = await placeByClick(page, "flat:bumper", BUMPER, "Autoscooter");
if (bumper) await page.locator('#ride-panel [data-act="state"][data-state="open"]').click();
await page.waitForTimeout(200);
await pk(page, "lookAt", BUMPER, 18, 0.7);
await page.waitForTimeout(1200);
await shot(page, "desktop-07-autoscooter-offen.png");
check(((await zooState(page)).flats?.length ?? 0) === 3, "alle drei Geschäfte stehen");

await pk(page, "lookAt", P(19, 19), 28, 0.55);
await page.waitForTimeout(600);
await shot(page, "desktop-08-drei-ohne-geist.png");

const deskPanel = await panelLayout(page);
check(deskPanel.visible && !deskPanel.overlap && !deskPanel.clipped, `Desktop-Fenster über der Bauleiste (panel ${deskPanel.panelBottom}, bar ${deskPanel.barTop})`);
check(deskPanel.closeVisible, "Desktop × sichtbar");
await page.locator('#ride-panel [data-act="rp-close"]').click();
await page.waitForTimeout(200);
check(!(await page.locator("#ride-panel").isVisible()), "Desktop: Fenster schließt mit ×");
await shot(page, "desktop-09-zu.png");

// ---- Phone portrait 390×844
const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
phone.on("pageerror", (err) => { errors.push(String(err)); console.log("phone error:", String(err)); });
await boot(phone);
await e2e(phone, "showcase", 10);
await e2e(phone, "setOverlay", { zones: false });
await setup(phone);
await e2e(phone, "setHour", 11);
await openPark(phone);
for (const [kind, tile] of [["carousel", CAROUSEL], ["wheel", WHEEL], ["bumper", BUMPER]] as const) {
  check(okZoo(await zooCmd(phone, { op: "fplace", kind, tile })), `Handy: ${kind} gesetzt`);
  const id = (await zooState(phone)).flats?.find((f) => f.tile === tile)?.id;
  if (id !== undefined) await zooCmd(phone, { op: "cstate", coaster: id, state: "open" });
}
await e2e(phone, "advanceZoo", 20);
const hochTop = await topRowLayout(phone);
check(hochTop.sameRow && hochTop.acts.includes("stats") && hochTop.acts.includes("goals") && hochTop.acts.includes("walk") && hochTop.acts.includes("board"),
  `Hochkant erste Zeile: Zur Stadt + Titel + Statistik + Stern + Zu Fuß + Feedback (acts=${hochTop.acts.join(",")})`);
check(hochTop.chipsBelow, `Hochkant Chips in der zweiten Zeile (chipsY=${hochTop.chipsY}, backY=${hochTop.backY})`);
await shotTop(phone, "hoch-01-header.png");
await pk(phone, "lookAt", CAROUSEL, 22, 0.7);
const hid = (await zooState(phone)).flats?.find((f) => f.kind === "carousel")?.id;
if (hid !== undefined) await pk(phone, "showFlat", hid);
await phone.waitForTimeout(400);
await shot(phone, "hoch-02-karussell-fenster.png");
const hochPanel = await panelLayout(phone);
check(hochPanel.visible && !hochPanel.overlap && !hochPanel.clipped, `Hochkant Fenster nicht unter der Bauleiste (${hochPanel.panelBottom} / ${hochPanel.barTop})`);
check(!hochPanel.actionClipped && hochPanel.closeVisible, "Hochkant Aktionen und × nicht abgeschnitten");
await phone.locator('#ride-panel [data-act="rp-close"]').click();
await phone.waitForTimeout(200);
check(!(await phone.locator("#ride-panel").isVisible()), "Hochkant: schließen mit ×");
await shot(phone, "hoch-03-zu.png");

// ---- Landscape 844×390
const land = await browser.newPage({ viewport: { width: 844, height: 390 } });
land.on("pageerror", (err) => { errors.push(String(err)); console.log("quer error:", String(err)); });
await boot(land);
await e2e(land, "showcase", 10);
await e2e(land, "setOverlay", { zones: false });
await setup(land);
await e2e(land, "setHour", 11);
await openPark(land);
for (const [kind, tile] of [["carousel", CAROUSEL], ["wheel", WHEEL], ["bumper", BUMPER]] as const) {
  check(okZoo(await zooCmd(land, { op: "fplace", kind, tile })), `Quer: ${kind} gesetzt`);
  const id = (await zooState(land)).flats?.find((f) => f.tile === tile)?.id;
  if (id !== undefined) await zooCmd(land, { op: "cstate", coaster: id, state: "open" });
}
const querTop = await topRowLayout(land);
check(querTop.sameRow && querTop.acts.includes("walk") && querTop.acts.includes("board"),
  `Quer erste Zeile hat alle vier Knöpfe (acts=${querTop.acts.join(",")})`);
await shotTop(land, "quer-01-header.png");
await pk(land, "lookAt", WHEEL, 20, 0.75);
const wid = (await zooState(land)).flats?.find((f) => f.kind === "wheel")?.id;
if (wid !== undefined) await pk(land, "showFlat", wid);
await land.waitForTimeout(400);
await shot(land, "quer-02-riesenrad-fenster.png");
const querPanel = await panelLayout(land);
check(querPanel.visible && !querPanel.overlap && !querPanel.clipped, `Quer Fenster nicht unter der Bauleiste (${querPanel.panelBottom} / ${querPanel.barTop})`);
check(!querPanel.actionClipped && querPanel.closeVisible, "Quer Aktionen und × nicht abgeschnitten");
await land.locator('#ride-panel [data-act="rp-close"]').click();
await land.waitForTimeout(200);
check(!(await land.locator("#ride-panel").isVisible()), "Quer: schließen mit ×");
await shot(land, "quer-03-zu.png");

await phone.close();
await land.close();
await browser.close();

const uniqueErrors = [...new Set(errors.filter((e) => !/favicon|Failed to load resource/i.test(e)))];
if (uniqueErrors.length) {
  console.log("page errors:", uniqueErrors.slice(0, 8).join(" | "));
}
if (failures.length) {
  console.log(`\n${failures.length} checks failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nflachfahrgeschaefte-shots: all checks ok");
