/**
 * Park-Sterne & Meilensteine plus "Hände hoch!" (Playtest + Screenshots): Sternewertung und Ziele im Park-UI
 * (Desktop, Handy hoch/quer), Meilenstein-Meldung, Minispiel nur in der Kamera "Im Sitz" (Zeitfenster, Hände hoch,
 * Gut/Perfekt, Bestenliste), andere Kameras / Esc / Aussteigen ungestört.
 *   CITYLINE_CLIENT=http://127.0.0.1:8812 SHOTS=/workspace/cityline-shots/park-sterne-haende npx tsx scripts/sterne-haende-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8812";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/park-sterne-haende";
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
const count = async (page: Page) => ((await e2e<{ coasters?: unknown[] }>(page, "zoo")).coasters ?? []).length;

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

async function boardRide(page: Page, id: number): Promise<boolean> {
  for (let k = 0; k < 25; k += 1) {
    if (await pk<boolean>(page, "startRide", id)) return true;
    await page.waitForTimeout(500);
  }
  return false;
}

async function build(page: Page, withRides = true): Promise<Coaster[]> {
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await tierpark(page);
  await e2e(page, "setHour", 10);
  await pk(page, "enter");
  await page.waitForTimeout(2000);
  if (!withRides) return [];
  for (const bp of ["looping", "berg"]) {
    const found = await page.evaluate((name) => {
      const ui = (window as any).__citylineE2E.parkUi();
      const used = new Set((window as any).__citylineE2E.zoo().coasters?.map((c: { station: number }) => c.station) ?? []);
      for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
        const fit = ui.blueprintFit(name, y * 40 + x);
        if (!fit.problem && !used.has(y * 40 + x)) return { tile: y * 40 + x, dir: fit.dir };
      }
      return null;
    }, bp);
    if (found) await zooCmd(page, { op: "cblueprint", bp, tile: found.tile, dir: found.dir });
  }
  return (await zooState(page)).coasters ?? [];
}
const openAll = async (page: Page) => {
  for (const c of (await zooState(page)).coasters ?? []) await zooCmd(page, { op: "cstate", coaster: c.id, state: "open" });
  await e2e(page, "advanceZoo", 4);
};
const box = (page: Page, sel: string) => page.evaluate((s) => {
  const el = document.querySelector<HTMLElement>(s);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, shown: cs.display !== "none" && cs.visibility !== "hidden" && !el.hidden && r.width > 0, inside: r.x >= -0.5 && r.y >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
}, sel);
const overlap = (a: { x: number; y: number; r: number; b: number } | null, b: { x: number; y: number; r: number; b: number } | null) => !!a && !!b && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
const hu = (page: Page) => pk<{ running: boolean; on: boolean; score: number; open: boolean; best: number; hits: string[]; laps: { score: number; max: number; rank: number }[]; events: number; card: boolean; armsUp: boolean }>(page, "handsUp");
const shot = async (page: Page, name: string) => { await clean(page); await page.screenshot({ path: path.join(SHOTS, name) }); };

/** Waits for a window; then (optionally) for the Perfekt zone. */
async function waitWindow(page: Page, sweet: boolean, timeout = 90_000): Promise<boolean> {
  return page.waitForFunction((s) => {
    const ui = (window as any).__citylineE2E.parkUi();
    if (!ui.handsUp().open) return false;
    return s ? document.querySelector("#hands-up")?.classList.contains("sweet") === true : true;
  }, sweet, { timeout, polling: 30 }).then(() => true, () => false);
}

// ================================================================ desktop
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
const coasters = await build(page, true);
check(coasters.length >= 2, `Bahnen stehen (${coasters.map((c) => c.name).join(", ")})`);
const looping = coasters.find((c) => c.name === "Looping-Blitz")!;
check(!!looping, "Looping-Blitz vorhanden");
await pk(page, "lookAt", P(20, 14), 70, 0.5);

// ---- Feature 1: Sterne und Ziele
await page.waitForTimeout(800);
await shot(page, "00-park-kopfleiste.png");
const starBtn = await box(page, ".pk-starbtn");
check(!!starBtn && starBtn.shown && starBtn.inside, "Sterne-Knopf in der Kopfleiste sichtbar");
const topBox = await box(page, ".pk-top");
check(!!starBtn && !!topBox && starBtn.r <= topBox.r + 1, "Sterne-Knopf liegt in der Leiste");
await page.evaluate(() => (document.querySelector(".pk-starbtn") as HTMLElement).click());
await page.waitForTimeout(500);
check(await pk<boolean>(page, "goalsOpen"), "Klick auf die Sterne öffnet das Ziele-Fenster");
const panelText = await page.locator("#pk-goals").innerText();
check(/Parkwertung/.test(panelText) && /Zufriedenheit/.test(panelText) && /Tierwohl/.test(panelText) && /Bahnen/.test(panelText) && /Sauberkeit/.test(panelText), "Fenster zeigt alle vier Teilwertungen");
check(/Erster Stern/.test(panelText) && /Volles Haus/.test(panelText) && /Nervenkitzel/.test(panelText), "Fenster zeigt die Ziele mit Titel");
check(!/[\u{1F300}-\u{1FAFF}]/u.test(panelText), "kein Emoji im Fenster");
await shot(page, "01-sterne-panel-ohne-bahn.png");
const before = await e2e<{ milestones?: number }>(page, "zoo");
const fundsBefore = (await e2e<{ funds: number }>(page, "snapshot")).funds;
// Open the coasters: the park gets a ride and a thrill goal may fire while the panel is open.
const toasts: string[] = [];
await page.exposeFunction("__toast", (t: string) => toasts.push(t));
await page.evaluate(() => { const el = document.querySelector("#pk-toast")!; new MutationObserver(() => { if (!(el as HTMLElement).hidden && el.textContent) (window as any).__toast(el.textContent); }).observe(el, { attributes: true, childList: true, characterData: true, subtree: true }); });
await openAll(page);
for (let k = 0; k < 20; k += 1) {
  await e2e(page, "advanceZoo", 4);
  const shown = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("#pk-toast");
    return !!el && !el.hidden && /Ziel erreicht/.test(el.textContent ?? "");
  });
  if (shown) break;
  await page.waitForTimeout(80);
}
const after = await e2e<{ milestones?: number }>(page, "zoo");
console.log("Bahnen:", JSON.stringify((await zooState(page)).coasters?.map((c) => [c.name, c.state, c.stats?.excitement])), "Wertung:", await page.locator("#pk-stars-top").innerText());
console.log(`Meilensteine vorher ${before.milestones ?? 0}, nachher ${after.milestones ?? 0}; Meldungen: ${JSON.stringify(toasts)}`);
check(((after.milestones ?? 0) & (before.milestones ?? 0)) === (before.milestones ?? 0), "Meilensteine gehen nie verloren");
check((after.milestones ?? 0) !== 0, `mindestens ein Ziel erreicht (Maske ${after.milestones ?? 0})`);
check(toasts.some((t) => /Ziel erreicht/.test(t) && /Prämie/.test(t)), "klare Meldung „Ziel erreicht … Prämie“ erschien");
// The toast must stay visible: `clean()` / `shot()` would hide `#pk-toast`.
await page.waitForFunction(() => {
  const el = document.querySelector<HTMLElement>("#pk-toast");
  return !!el && !el.hidden && /Ziel erreicht/.test(el.textContent ?? "") && /Prämie/.test(el.textContent ?? "");
}, undefined, { timeout: 5_000 });
const toastBox = await box(page, "#pk-toast");
const panelBox = await box(page, "#pk-goals");
check(!!toastBox && toastBox.shown && toastBox.inside, "Meldung „Ziel erreicht“ ist sichtbar");
check(!!panelBox && panelBox.shown, "Tafel bleibt offen neben der Meldung");
await page.screenshot({ path: path.join(SHOTS, "02-meilenstein-erreicht-tafel.png") });
const done = await page.locator("#pk-goals .gl-goal.done").count();
check(done >= 1, `Tafel markiert erledigte Ziele (${done})`);
const fundsAfter = (await e2e<{ funds: number }>(page, "snapshot")).funds;
console.log(`Kasse ${fundsBefore} → ${fundsAfter}`);
// Panel closes with Esc, one step.
await page.keyboard.press("Escape");
await page.waitForTimeout(250);
check(!(await pk<boolean>(page, "goalsOpen")), "Esc schließt das Ziele-Fenster");
check(!!(await pk(page, "isOpen").catch(() => true)), "Park bleibt nach dem ersten Esc offen");

// ---- Feature 2: Hände hoch!
await openAll(page);
await page.waitForTimeout(500);
check(await boardRide(page, looping.id), "Looping-Blitz: Mitfahren startet");
await page.waitForTimeout(800);
let state = await hu(page);
check(state.running && state.on && state.events >= 2, `Minispiel läuft im Sitz (Fenster pro Runde: ${state.events})`);
check((await box(page, "#hands-up"))?.shown === true && (await box(page, "#hands-btn"))?.shown === true, "Hände-hoch-Anzeige und Knopf sichtbar");
// Idle HUD shot
await shot(page, "03-haende-hoch-leiste.png");
// First window: shot while it lights up, early press = Gut? We take the shot, then the Perfekt press.
check(await waitWindow(page, false), "Zeitfenster leuchtet an Abfahrt/Looping auf");
await page.waitForTimeout(150);
check(await page.locator("#hands-up.lit").count() === 1 && await page.locator("#hu-bar").isVisible(), "Fenster ist im HUD klar zu sehen (Leiste, Rahmen leuchtet)");
await shot(page, "04-minispiel-zeitfenster.png");
check(await waitWindow(page, true, 5000), "Perfekt-Zone erreichbar");
await page.keyboard.press("Space");
await page.waitForTimeout(250);
state = await hu(page);
check(state.hits.at(-1) === "perfect" && state.score >= 100, `Leertaste im Perfekt-Bereich: Perfekt (+100, Punkte ${state.score})`);
check(state.armsUp, "Arme gehen hoch");
await shot(page, "05-haende-hoch-perfekt.png");
// Other cameras: no mini-game, Space does nothing, C works, Esc exits.
const scoreBefore = state.score;
await page.keyboard.press("KeyC");
await page.waitForTimeout(500);
check((await pk<{ preset: number }>(page, "rideCam")).preset === 1, "C wechselt wie vorher zur Verfolgung");
check((await box(page, "#hands-up"))?.shown !== true && (await box(page, "#hands-btn"))?.shown !== true, "in der Verfolgung ist das Minispiel weg");
await page.keyboard.press("Space");
await page.waitForTimeout(200);
check((await hu(page)).score === scoreBefore && (await hu(page)).hits.length === state.hits.length, "Leertaste in der Verfolgung zählt nichts");
await shot(page, "06-andere-kamera-ohne-minispiel.png");
for (let k = 0; k < 4; k += 1) await page.keyboard.press("KeyC");
await page.waitForTimeout(600);
check((await pk<{ preset: number }>(page, "rideCam")).preset === 0 && (await hu(page)).on, "nach fünf Wechseln wieder im Sitz, Minispiel wieder da");
// Full lap with a bot: hit the Perfekt zone at every window, then check card + board.
const lapStart = Date.now();
let guard = 0;
while ((await hu(page)).laps.length < 1 && guard < 14) {
  guard += 1;
  await page.waitForFunction(() => {
    const ui = (window as any).__citylineE2E.parkUi();
    return ui.handsUp().laps.length >= 1 || (ui.handsUp().open && document.querySelector("#hands-up")?.classList.contains("sweet") === true);
  }, undefined, { timeout: 60_000, polling: 25 }).catch(() => undefined);
  if ((await hu(page)).laps.length >= 1) break;
  await page.keyboard.press("Space");
  await page.waitForTimeout(120);
  if (guard === 2) await shot(page, "07-gut-oder-perfekt-zweites-fenster.png");
}
await page.waitForFunction(() => (window as any).__citylineE2E.parkUi().handsUp().laps.length >= 1, undefined, { timeout: 120_000, polling: 25 }).catch(() => undefined);
state = await hu(page);
console.log(`Runde nach ${Math.round((Date.now() - lapStart) / 1000)} s: ${JSON.stringify(state.laps)} Treffer ${JSON.stringify(state.hits)}`);
check(state.laps.length >= 1 && state.laps[0].score > 0, `Runde gewertet (${state.laps[0]?.score ?? 0} von ${state.laps[0]?.max ?? 0})`);
check(state.laps[0]?.rank === 1, "erste Runde steht auf Platz 1 der Bestenliste");
await page.waitForTimeout(300);
check(state.card || (await box(page, ".hu-card"))?.shown === true, "Ergebnis mit Bestenliste erscheint");
await shot(page, "08-bestenliste-rundenende.png");
await page.waitForTimeout(7500);
check(!(await hu(page)).card, "Ergebnis schließt sich von selbst");
await page.evaluate(() => (document.querySelector("#hu-bestbtn") as HTMLElement).click());
await page.waitForTimeout(300);
check((await hu(page)).card, "Tippen auf „Rekord“ zeigt die Bestenliste");
await shot(page, "09-bestenliste-auf-abruf.png");
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("cityline.handsup.v1") ?? "{}"));
check(Object.values(stored as Record<string, { score: number }[]>).some((list) => list.length >= 1 && list[0].score > 0), "Bestenliste liegt in localStorage");
// Esc leaves the ride and hides the mini-game.
await page.keyboard.press("Escape");
await page.waitForTimeout(500);
state = await hu(page);
check(!state.running && (await pk<number>(page, "riding")) === -1, "Esc steigt aus, Minispiel ist beendet");
check((await box(page, "#hands-up"))?.shown !== true, "nach dem Aussteigen keine Hände-hoch-Anzeige");
// Space outside the ride does nothing special.
await page.keyboard.press("Space");
check((await hu(page)).hits.length === state.hits.length, "Leertaste außerhalb der Fahrt tut nichts");
// Aussteigen-Knopf: re-board, leave via button.
check(await boardRide(page, looping.id), "zweite Fahrt startet");
await page.waitForTimeout(600);
check((await hu(page)).running, "zweite Fahrt: Minispiel startet neu");
await page.locator('#ride-hud [data-act="ride-exit"]').click();
await page.waitForTimeout(400);
check(!(await hu(page)).running, "Aussteigen-Knopf beendet das Minispiel");
// Coaster without windows (Bergbahn?) still works.
const berg = coasters.find((c) => c.id !== looping.id);
if (berg) {
  check(await boardRide(page, berg.id), `${berg.name}: Mitfahren startet`);
  await page.waitForTimeout(500);
  const s2 = await hu(page);
  console.log(`${berg.name}: ${s2.events} Fenster pro Runde`);
  check(s2.running, `${berg.name}: Minispiel läuft (${s2.events} Fenster)`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
}
await page.close();

// ================================================================ mobile
for (const [w, h, tag] of (process.env.DESKTOP_ONLY ? [] : [[390, 844, "hoch"], [844, 390, "quer"]]) as readonly [number, number, string][]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await ctx.newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  const list = await build(m, true);
  await openAll(m);
  await pk(m, "lookAt", P(20, 14), 70, 0.5);
  await m.waitForTimeout(600);
  // Header + goals panel on the phone.
  const sb = await box(m, ".pk-starbtn");
  check(!!sb && sb.shown && sb.inside, `Mobil ${w}×${h}: Sterne-Knopf im Bild (${sb?.w.toFixed(0)}×${sb?.h.toFixed(0)})`);
  const others = [await box(m, '[data-act="stats"]'), await box(m, ".pk-walkbtn"), await box(m, ".pk-fbbtn")];
  check(others.every((o) => !overlap(sb, o)), `Mobil ${w}×${h}: Kopfleiste ohne Überlappung`);
  await m.evaluate(() => (document.querySelector(".pk-starbtn") as HTMLElement).click());
  await m.waitForTimeout(500);
  const gp = await box(m, "#pk-goals");
  check(!!gp && gp.shown && gp.inside, `Mobil ${w}×${h}: Ziele-Fenster passt in den Bildschirm`);
  const buildVis = await m.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".pk-build");
    if (!el) return { hidden: true };
    const cs = getComputedStyle(el);
    return { hidden: el.hidden || cs.visibility === "hidden" || cs.display === "none" };
  });
  check(buildVis.hidden, `Mobil ${w}×${h}: Build-Leiste verdeckt das Panel nicht`);
  const closeBox = await box(m, "#pk-goals .fb-x");
  check(!!closeBox && closeBox.shown && closeBox.inside, `Mobil ${w}×${h}: Schließen-Knopf im Bild`);
  check(!overlap(closeBox, await box(m, ".pk-build")), `Mobil ${w}×${h}: Schließen-Knopf nicht von der Build-Leiste verdeckt`);
  await shot(m, `10-mobil-${tag}-sterne.png`);
  const scrolled = await m.evaluate(() => {
    const body = document.querySelector<HTMLElement>("#pk-goals .fb-body");
    const last = [...document.querySelectorAll<HTMLElement>("#pk-goals .gl-goal")].at(-1);
    const panel = document.querySelector<HTMLElement>("#pk-goals");
    if (!body || !last || !panel) return { ok: false, text: "", canScroll: false };
    last.scrollIntoView({ block: "nearest", inline: "nearest" });
    const r = last.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    const visible = r.top >= Math.max(b.top, p.top) - 1 && r.bottom <= Math.min(b.bottom, p.bottom, innerHeight) + 1 && r.left >= -0.5 && r.right <= innerWidth + 0.5;
    return { ok: visible, text: last.innerText.replace(/\s+/g, " ").trim(), canScroll: body.scrollHeight > body.clientHeight + 2, scrollTop: body.scrollTop };
  });
  console.log(`Mobil ${w}×${h}: letztes Ziel`, scrolled);
  check(/Vier Sterne/.test(scrolled.text), `Mobil ${w}×${h}: letztes Ziel ist „Vier Sterne“`);
  check(scrolled.ok, `Mobil ${w}×${h}: nach Scrollen ist „Vier Sterne“ vollständig sichtbar`);
  await shot(m, `10-mobil-${tag}-sterne-unten.png`);
  await m.evaluate(() => (document.querySelector("#pk-goals .fb-x") as HTMLElement).click());
  await m.waitForTimeout(300);
  const bahn = list.find((c) => c.name === "Looping-Blitz") ?? list[0];
  check(await boardRide(m, bahn.id), `Mobil ${w}×${h}: Mitfahren startet`);
  await m.waitForTimeout(900);
  const hb = await box(m, "#hands-btn");
  const cam = await box(m, "#ride-cam");
  const hud = await box(m, "#ride-hud");
  const pan = await box(m, "#hands-up .hu-panel");
  check(!!hb && hb.shown && hb.inside && hb.w >= 88 && hb.h >= 88, `Mobil ${w}×${h}: Hände-Knopf groß und im Bild (${hb?.w.toFixed(0)}×${hb?.h.toFixed(0)})`);
  check(!overlap(hb, cam), `Mobil ${w}×${h}: Hände-Knopf nicht vom Kamera-Knopf verdeckt`);
  check(!overlap(hb, hud) && !overlap(pan, hud) && !overlap(pan, cam), `Mobil ${w}×${h}: Anzeige überlappt weder Leiste noch Kamera-Knopf`);
  check(!!pan && pan.inside, `Mobil ${w}×${h}: Minispiel-Anzeige im Bild`);
  check(await waitWindow(m, false), `Mobil ${w}×${h}: Zeitfenster leuchtet`);
  await m.waitForTimeout(100);
  await shot(m, `11-mobil-${tag}-zeitfenster.png`);
  check(await waitWindow(m, true, 5000), `Mobil ${w}×${h}: Perfekt-Zone`);
  const c = { x: hb!.x + hb!.w / 2, y: hb!.y + hb!.h / 2 };
  await m.touchscreen.tap(c.x, c.y);
  await m.waitForTimeout(250);
  const ms = await hu(m);
  check(ms.hits.length >= 1 && ms.score >= 50, `Mobil ${w}×${h}: Tippen zählt (${ms.hits.join(",")}, Punkte ${ms.score})`);
  await shot(m, `12-mobil-${tag}-haende-hoch.png`);
  // Camera button still tappable and switches; mini-game goes away.
  await m.locator("#ride-cam").tap();
  await m.waitForTimeout(1200);
  check((await pk<{ preset: number }>(m, "rideCam")).preset === 1, `Mobil ${w}×${h}: Kamera-Knopf funktioniert weiter`);
  check((await box(m, "#hands-btn"))?.shown !== true, `Mobil ${w}×${h}: andere Kamera ohne Minispiel`);
  await m.locator('#ride-hud [data-act="ride-exit"]').tap();
  await m.waitForTimeout(400);
  check(!(await hu(m)).running, `Mobil ${w}×${h}: Aussteigen beendet das Minispiel`);
  await ctx.close();
}

check(errors.length === 0, `Keine Konsolenfehler (${errors.slice(0, 3).join(" | ")})`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} Fehler:\n- ${failures.join("\n- ")}`); process.exit(1); }
console.log("\nSterne-und-Hände-hoch-Playtest ok");
