/**
 * RCT-Streckeneditor (Playtest + Screenshots): 3D-Geist am Streckenende, Neigung/Schräglage/Höhe,
 * Schwung (Hügel ohne Kette), rot mit deutschem Grund, Setzen per Knopf, Enter und Klick auf den
 * Geist, Automatisch schließen, Mobile.
 *   SHOTS=/workspace/cityline-shots/rct-strecke npx tsx scripts/rct-strecke-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/rct-strecke";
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
const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ funds: number; revision: number }>(page, "apply", { type: "zoo", zoo });

async function tierpark(page: Page): Promise<void> {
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
}

type Coaster = { id: number; name: string; station: number; dir: number; pieces: string[]; state: string; queue?: number[]; stats?: Record<string, number> };
type Zoo = { coasters?: Coaster[] };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");

const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await boot(page);
await e2e(page, "showcase", 10);
await e2e(page, "setOverlay", { zones: false });
await tierpark(page);
await e2e(page, "setHour", 10);
await pk(page, "enter");
await page.waitForTimeout(2000);

const STATION = P(12, 7);
await zooCmd(page, { op: "cstation", tile: STATION, dir: 1 });
let zoo = await zooState(page);
const id = zoo.coasters![0].id;
await pk(page, "showCoaster", id, true);
await page.waitForTimeout(400);
const hint = () => page.locator("#pk-hint").innerText();
const choose = async (piece: string) => {
  await page.locator(`#ride-panel [data-piece="${piece}"]`).click();
  await page.waitForTimeout(350);
};
const place = async () => {
  await page.locator('#ride-panel [data-act="place"]').click();
  await page.waitForTimeout(150);
};
const count = async () => ((await zooState(page)).coasters![0].pieces.length);
const view = async (tile: number, d = 26, polar = 0.7) => {
  await pk(page, "lookAt", tile, d, polar);
  await page.waitForTimeout(700);
};
const shot = async (name: string) => {
  await clean(page);
  await page.screenshot({ path: path.join(SHOTS, name) });
};

// 1) Empty track: ghost of a straight piece (green, 3D), the unpowered hill is red (no speed yet).
await view(P(16, 7));
await choose("straight");
check(!(await page.locator('#pk-hint').evaluate((el) => el.classList.contains("bad"))), `Gerade: grün (${await hint()})`);
await shot("01-geist-gerade.png");
await choose("rise");
let text = await hint();
check(/Schwung/.test(text) && (await page.locator("#pk-hint").evaluate((el) => el.classList.contains("bad"))), `Hügel ohne Schwung: rot mit Grund (${text})`);
check((await page.locator('#ride-panel [data-act="place"]').isDisabled()), "Bauen-Knopf gesperrt bei rotem Geist");
await shot("02-rot-zu-wenig-schwung.png");
const before0 = await count();
await page.keyboard.press("Enter");
await page.waitForTimeout(200);
check((await count()) === before0, "Enter baut ein rotes Teil nicht");

// 2) Chain lift at the start, slope variants: green. Built by button, by Enter and by clicking the ghost.
await choose("up");
check(!(await page.locator("#pk-hint").evaluate((el) => el.classList.contains("bad"))), "Kettenlift am Anfang: grün");
await place();
check((await count()) === 1, "Bauen-Knopf setzt das Teil");
await page.keyboard.press("Enter");
await page.waitForTimeout(250);
check((await count()) === 2, "Enter setzt das Teil");
await view(P(17, 7), 22, 0.6);
const endTile = P(17, 7);
const at = await pk<{ x: number; y: number }>(page, "tileScreen", endTile);
await page.mouse.click(at.x, at.y);
await page.waitForTimeout(250);
check((await count()) === 3, `Klick auf den Geist setzt das Teil (${await count()})`);
await place();
await choose("up");
await place();
check((await count()) === 5, "Höhe 5 erreicht");
check(/Stufe 5 von 8/.test(await page.locator("#ride-panel").innerText()), "Höhenanzeige: Stufe 5 von 8");
await view(P(18, 7), 20, 0.5);
await choose("plunge");
await shot("03-geist-sturzflug.png");
await choose("straight");
await place();
await place();
await view(P(21, 7), 20, 0.5);
await choose("down");
await shot("04-geist-abfahrt.png");
await place();
await choose("down");
await place();
check((await count()) === 9, "zwei Abfahrten gebaut");

// 3) Steep valley and chain after a drop are refused with a reason.
await choose("rise");
text = await hint();
check(/steil/i.test(text), `Tal direkt nach steiler Abfahrt: rot (${text})`);
await shot("05-rot-zu-steil.png");
await choose("straight");
await place();
await choose("up");
text = await hint();
check(/Kettenlift/.test(text) && /Schwung/.test(text), `Kettenlift mit Schwung: rot (${text})`);
await shot("06-rot-kette-unnoetig.png");
await choose("rise2");
check(!(await page.locator("#pk-hint").evaluate((el) => el.classList.contains("bad"))), "steiler Hügel mit Schwung: grün");
await view(P(24, 7), 20, 0.5);
await shot("07-geist-huegel-mit-schwung.png");
await choose("rise");
await place();
await choose("fall");
await place();

// 4) Banking: toggle, curve ghost leans into the turn.
await page.locator('#ride-panel [data-act="bank"]').click();
await page.waitForTimeout(200);
await choose("bleft");
check(/Schräglage links/.test(await page.locator("#ride-panel .rp-chosen").innerText()), "Schräglage wählt die geneigte Kurve");
await view(P(26, 6), 18, 0.55);
await shot("08-geist-schraeglage.png");
await place();
check((await zooState(page)).coasters![0].pieces.includes("bleft"), "geneigte Kurve gebaut");

// 4b) Not enough clearance: a second station beside the west path, the first piece runs onto it at ground level.
await zooCmd(page, { op: "cstation", tile: P(11, 11), dir: 3 });
zoo = await zooState(page);
if (zoo.coasters!.length === 2) {
  await pk(page, "showCoaster", zoo.coasters![1].id, true);
  await page.waitForTimeout(300);
  await choose("straight");
  await view(P(9, 11), 18, 0.7);
  text = await hint();
  check(/Zu niedrig/.test(text), `über dem Weg zu niedrig: rot (${text})`);
  await shot("09-rot-zu-niedrig.png");
  await pk(page, "showCoaster", id, true);
  await page.waitForTimeout(300);
} else check(false, "zweite Station gesetzt");

// 5) Red at the ground: a straight piece back over a path is too low.
await choose("straight");
text = await hint();
console.log("hint after the curve:", text);
const buildAny = async (candidates: string[]) => {
  for (const piece of candidates) {
    await choose(piece);
    if (!(await page.locator('#ride-panel [data-act="place"]').isDisabled())) {
      await place();
      return piece;
    }
  }
  return null;
};
console.log("weiter mit", await buildAny(["bleft"]));

// 6) Auto-complete.
await view(P(20, 10), 90, 0.5);
await choose("straight");
await shot("10-vor-schliessen.png");
const nBefore = await count();
await pk(page, "hidePanel").catch(() => undefined);
await pk(page, "showCoaster", id, true);
await page.waitForTimeout(300);
const closeBtn = page.locator('#ride-panel [data-act="close-track"]');
if (!(await closeBtn.isDisabled())) {
  await closeBtn.click();
  await page.waitForTimeout(400);
  const n = await count();
  zoo = await zooState(page);
  check(n > nBefore, `Schließen ergänzt ${n - nBefore} Teile`);
  check(/geschlossen/.test(await page.locator("#ride-panel .rp-status").innerText()), "Rundkurs geschlossen");
  const climbs = zoo.coasters![0].pieces.slice(nBefore).filter((p) => ["up", "rise", "rise2"].includes(p));
  console.log("auto-complete climbs:", climbs.join(","));
  await view(P(20, 14), 110, 0.5);
  await shot("11-nach-schliessen.png");
  await page.locator('#ride-panel [data-act="edit-done"]').click();
  await page.locator('#ride-panel [data-state="test"]').click();
  await page.waitForTimeout(300);
  zoo = await zooState(page);
  check(zoo.coasters![0].state === "test" && zoo.coasters![0].stats, `Testfahrt besteht (${JSON.stringify(zoo.coasters![0].stats && { e: zoo.coasters![0].stats.excitement, i: zoo.coasters![0].stats.intensity, n: zoo.coasters![0].stats.nausea })})`);
} else check(false, "Schließen war nicht möglich");

// 7) Mobile: pieces by touch buttons, short hint, nothing overlapping.
const mobile = await (await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
mobile.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
await boot(mobile);
await e2e(mobile, "showcase", 10);
await e2e(mobile, "setOverlay", { zones: false });
await tierpark(mobile);
await e2e(mobile, "setHour", 10);
await pk(mobile, "enter");
await mobile.waitForTimeout(1500);
await zooCmd(mobile, { op: "cstation", tile: STATION, dir: 1 });
const mid = (await zooState(mobile)).coasters![0].id;
await pk(mobile, "showCoaster", mid, true);
await mobile.waitForTimeout(400);
for (const piece of ["up", "up", "up"]) {
  await mobile.locator(`#ride-panel [data-piece="${piece}"]`).tap();
  await mobile.locator('#ride-panel [data-act="place"]').tap();
  await mobile.waitForTimeout(100);
}
check(((await zooState(mobile)).coasters![0].pieces.length) === 3, "Mobil: Teile per Antippen gebaut");
await mobile.locator('#ride-panel [data-piece="rise2"]').tap();
await pk(mobile, "lookAt", P(17, 7), 24, 0.6);
await mobile.waitForTimeout(700);
const hintBox = await mobile.locator("#pk-hint").boundingBox();
const panelBox = await mobile.locator("#ride-panel").boundingBox();
console.log("mobile hint", JSON.stringify(hintBox), "panel", JSON.stringify(panelBox));
const hintHidden = await mobile.locator("#pk-hint").evaluate((el) => getComputedStyle(el).visibility === "hidden");
check(hintHidden || !hintBox || !panelBox || hintBox.y + hintBox.height <= panelBox.y + 2 || hintBox.y >= panelBox.y + panelBox.height, "Mobil: Hinweis liegt nicht über dem Panel");
check(/Steil hoch/.test(await mobile.locator("#ride-panel .rp-chosen").innerText()) && (await mobile.locator("#ride-panel .rp-chosen").innerText()).length > 20, "Mobil: Grund steht im Panel");
// Layout must work without scrolling: every piece button and every action button fully visible, labels not clipped.
const layoutCheck = async (label: string) => {
  const r = await mobile.evaluate(() => {
    const panel = document.querySelector("#ride-panel") as HTMLElement;
    const body = document.querySelector("#rp-body") as HTMLElement;
    const pr = panel.getBoundingClientRect();
    const vis = body.getBoundingClientRect();
    const problems: string[] = [];
    const inside = (el: Element, name: string) => {
      const b = el.getBoundingClientRect();
      if (b.width === 0) return;
      if (b.left < pr.left - 0.5 || b.right > pr.right + 0.5) problems.push(`${name} seitlich abgeschnitten`);
      if (b.top < vis.top - 0.5 || b.bottom > vis.bottom + 0.5) problems.push(`${name} nicht sichtbar (${Math.round(b.top)}–${Math.round(b.bottom)} von ${Math.round(vis.top)}–${Math.round(vis.bottom)})`);
      if (b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5) problems.push(`${name} außerhalb des Bildschirms`);
      for (const t of el.querySelectorAll("b, small, span")) if ((t as HTMLElement).scrollWidth > (t as HTMLElement).clientWidth + 1) problems.push(`${name}: Text „${t.textContent}“ abgeschnitten`);
    };
    for (const el of document.querySelectorAll("#ride-panel .rp-piece")) inside(el, `Teil ${(el as HTMLElement).dataset.piece}`);
    for (const act of ["place", "undo", "close-track", "edit-done", "bank"]) {
      const el = document.querySelector(`#ride-panel [data-act="${act}"]`);
      if (!el) problems.push(`Knopf ${act} fehlt`);
      else inside(el, `Knopf ${act}`);
    }
    const why = document.querySelector("#ride-panel .rp-chosen") as HTMLElement | null;
    if (!why) problems.push("Grundtext fehlt");
    else {
      inside(why, "Grundtext");
      if (parseFloat(getComputedStyle(why).fontSize) < 11) problems.push("Grundtext zu klein");
      if (why.scrollHeight > why.clientHeight + 1) problems.push("Grundtext abgeschnitten");
    }
    return problems;
  });
  check(r.length === 0, `Mobil (${label}): Editor vollständig sichtbar ${r.join("; ")}`);
};
await layoutCheck("Steil hoch rot");
await mobile.locator('#ride-panel [data-piece="up"]').tap();
await layoutCheck("Kettenlift grün");
await mobile.locator('#ride-panel [data-act="bank"]').tap();
await layoutCheck("Schräglage an");
await mobile.locator('#ride-panel [data-piece="up"]').tap();
await mobile.locator('#ride-panel [data-piece="rise2"]').tap();
await clean(mobile);
await mobile.screenshot({ path: path.join(SHOTS, "12-mobil-editor.png") });

// A short phone (iPhone SE size) as well.
await mobile.setViewportSize({ width: 360, height: 640 });
await mobile.waitForTimeout(500);
await layoutCheck("kleines Telefon 360×640");
await clean(mobile);
await mobile.screenshot({ path: path.join(SHOTS, "13-mobil-klein.png") });

const real = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(real.length === 0, `keine Konsolenfehler ${real.slice(0, 3).join(" | ")}`);
await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nrct-strecke: alles ok");
