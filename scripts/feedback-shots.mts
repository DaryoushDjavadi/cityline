/**
 * Feedback-Tafel (Playtest + Screenshots): Kommentare aus dem Parkzustand, Filter, Top-Themen,
 * „Zeigen“ (Fahrt, Stand, Gehege, Ort), Reaktion auf Änderungen, Desktop und Mobile ohne Abschneiden.
 *   SHOTS=/workspace/cityline-shots/feedback npx tsx scripts/feedback-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8787";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/feedback";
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


const errors: string[] = [];
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });

type Layout = { ok: boolean; problems: string[]; comments: number; topics: number };
/** Board layout: panel and everything in it inside the screen, no clipped labels, tap targets big enough, list scrollable. */
async function boardLayout(page: Page, label: string): Promise<void> {
  const r = await page.evaluate((): Layout => {
    const problems: string[] = [];
    const panel = document.querySelector<HTMLElement>("#pk-fb")!;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const box = panel.getBoundingClientRect();
    if (panel.hidden || box.width === 0) problems.push("Tafel nicht sichtbar");
    if (box.left < -0.5 || box.right > vw + 0.5 || box.top < -0.5 || box.bottom > vh + 0.5) problems.push(`Tafel ragt aus dem Bildschirm (${[box.left, box.top, box.right, box.bottom].map(Math.round)})`);
    const inside = (el: Element, name: string) => {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) return;
      if (b.left < box.left - 0.5 || b.right > box.right + 0.5) problems.push(`${name} seitlich abgeschnitten`);
    };
    const body = panel.querySelector<HTMLElement>(".fb-body")!;
    const bodyBox = body.getBoundingClientRect();
    for (const el of panel.querySelectorAll(".fb-head, .fb-tabs, .fb-tab, .fb-x")) inside(el, el.className.toString());
    for (const tab of panel.querySelectorAll<HTMLElement>(".fb-tab")) {
      const text = tab.querySelector<HTMLElement>("b")!;
      const range = document.createRange();
      range.selectNodeContents(text);
      if (range.getBoundingClientRect().width > text.clientWidth + 0.5 || text.scrollWidth > text.clientWidth + 1) problems.push(`Tab "${text.textContent}" abgeschnitten`);
      const b = tab.getBoundingClientRect();
      if (b.height < 34 || b.width < 40) problems.push(`Tab "${text.textContent}" zu klein (${Math.round(b.width)}×${Math.round(b.height)})`);
    }
    const close = panel.querySelector<HTMLElement>(".fb-x")!.getBoundingClientRect();
    if (close.width < 32 || close.height < 32) problems.push("Schließen-Knopf zu klein");
    // Everything in the scroll area: not wider than the area; sentences fully wrapped (no horizontal overflow).
    if (body.scrollWidth > body.clientWidth + 1) problems.push(`Liste horizontal überlaufend (${body.scrollWidth} > ${body.clientWidth})`);
    for (const el of panel.querySelectorAll<HTMLElement>(".fb-c p, .fb-c header b")) {
      if (el.scrollWidth > el.clientWidth + 1) problems.push(`Text überläuft: ${el.textContent?.slice(0, 30)}`);
      if (parseFloat(getComputedStyle(el).fontSize) < 11.5) problems.push("Schrift unter 11,5 px");
    }
    for (const el of panel.querySelectorAll<HTMLElement>(".fb-top .fb-t")) {
      const r = document.createRange();
      r.selectNodeContents(el);
      if (r.getBoundingClientRect().width > el.clientWidth + 0.5) problems.push(`Thema abgeschnitten: ${el.textContent}`);
    }
    for (const el of panel.querySelectorAll<HTMLElement>(".fb-top button, .fb-go, .fb-open, .fb-detail button")) {
      const b = el.getBoundingClientRect();
      if (b.height < 30) problems.push(`Knopf zu niedrig (${Math.round(b.height)} px)`);
      if (b.right > box.right + 0.5 || b.left < box.left - 0.5) problems.push("Knopf seitlich abgeschnitten");
    }
    // The scroll area itself must be visible and reach the bottom of the panel (nothing cut off underneath).
    if (bodyBox.height < 120) problems.push(`Listenbereich zu niedrig (${Math.round(bodyBox.height)} px)`);
    if (bodyBox.bottom > box.bottom + 0.5) problems.push("Liste ragt unten aus der Tafel");
    // The first comment and the first top topic are really on screen (not under the header).
    const first = panel.querySelector<HTMLElement>(".fb-c");
    if (first) { const b = first.getBoundingClientRect(); if (b.right > vw || b.left < 0) problems.push("Kommentar außerhalb"); }
    // Icons are drawn (svg), no emoji characters in the board.
    if (/\p{Extended_Pictographic}/u.test(panel.textContent ?? "")) problems.push("Emoji in der Tafel");
    if (panel.querySelectorAll(".fb-av svg").length < panel.querySelectorAll(".fb-c").length) problems.push("Kommentar ohne gezeichnetes Icon");
    return { ok: problems.length === 0, problems, comments: panel.querySelectorAll(".fb-c").length, topics: panel.querySelectorAll(".fb-top li button").length };
  });
  check(r.ok, `${label}: Layout ohne Abschneiden (${r.comments} Kommentare, ${r.topics} Themen)${r.problems.length ? " – " + r.problems.slice(0, 4).join("; ") : ""}`);
}

async function setup(page: Page): Promise<void> {
  await boot(page);
  await e2e(page, "showcase", 10);
  await e2e(page, "setOverlay", { zones: false });
  await tierpark(page);
  await e2e(page, "setHour", 10);
  // A looping coaster, open, and a few prices that annoy (food stand, entrance) or please (drink stand).
  const found = await page.evaluate(() => {
    const ui = (window as any).__citylineE2E.parkUi();
    for (let y = 2; y < 38; y += 1) for (let x = 2; x < 38; x += 1) {
      const fit = ui.blueprintFit("looping", y * 40 + x);
      if (!fit.problem) return { tile: y * 40 + x, dir: fit.dir };
    }
    return null;
  });
  check(!!found, `Platz für die Bahn (${found?.tile})`);
  if (found) await zooCmd(page, { op: "cblueprint", bp: "looping", tile: found.tile, dir: found.dir });
  const zoo = await zooState(page);
  const ride = zoo.coasters?.[0];
  check(!!ride, "Bahn gebaut");
  if (ride) {
    await zooCmd(page, { op: "cstate", coaster: ride.id, state: "open" });
    await zooCmd(page, { op: "cprice", coaster: ride.id, price: 18 });
  }
  await zooCmd(page, { op: "sprice", tile: P(19, 31), price: 13 });
  await zooCmd(page, { op: "sprice", tile: P(31, 19), price: 1 });
  await e2e(page, "advanceZoo", 12);
  await pk(page, "enter");
  await page.waitForTimeout(1500);
}

type Coaster = { id: number; name: string; station: number; state: string };
type Zoo = { coasters?: Coaster[]; visitors: number };
const zooState = (page: Page) => e2e<Zoo>(page, "zoo");

// ---------------------------------------------------------------- desktop
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
await setup(page);
const shot = async (p: Page, name: string) => {
  await clean(p);
  await p.screenshot({ path: path.join(SHOTS, name) });
};
const visitors = (await zooState(page)).visitors;
check(visitors > 10, `Besucher im Park (${visitors})`);
await pk(page, "lookAt", P(20, 20), 70, 0.6);
await page.waitForTimeout(600);
check(await page.locator(".pk-fbbtn").isVisible(), "Knopf „Feedback“ in der Leiste");
await page.locator(".pk-fbbtn").click();
await page.waitForTimeout(400);
check(await page.locator("#pk-fb").isVisible(), "Tafel öffnet");
const names = await page.locator("#pk-fb .fb-c header b").allInnerTexts();
check(names.length >= 6 && new Set(names).size === names.length, `Kommentare mit eindeutigen Besuchernamen (${names.length}): ${names.slice(0, 3).join(", ")}`);
const all = await page.locator("#pk-fb .fb-c").count();
for (const cat of ["lob", "beschwerde", "wunsch"]) check((await page.locator(`#pk-fb .fb-c.${cat}`).count()) > 0, `Kategorie ${cat} hat Kommentare`);
check((await page.locator("#pk-fb .fb-top li button").count()) >= 3, "Top-Themen mit Zählern");
check((await page.locator("#pk-fb .fb-top .fb-n").first().innerText()).match(/^\d+$/) !== null, "Top-Thema zeigt die Zahl der Besucher");
await boardLayout(page, "Desktop");
await shot(page, "01-tafel-alle.png");
const text = await page.locator("#pk-fb").innerText();
check(/zu teuer|Wucher/.test(text), "Preisbeschwerde aus dem Stand-/Bahnpreis steht auf der Tafel");
check(/Toilette/.test(text), "Toiletten werden erwähnt (es gibt keine)");

// Filters
for (const [cat, file] of [["lob", "02-filter-lob.png"], ["beschwerde", "03-filter-beschwerde.png"], ["wunsch", "04-filter-wunsch.png"]] as const) {
  await page.locator(`#pk-fb [data-act="fb-filter"][data-cat="${cat}"]`).click();
  await page.waitForTimeout(200);
  const total = await page.locator("#pk-fb .fb-c").count();
  const mine = await page.locator(`#pk-fb .fb-c.${cat}`).count();
  check(total > 0 && total === mine, `Filter ${cat}: nur diese Kategorie (${mine} von ${total})`);
  check((await page.locator("#pk-fb .fb-top li:not(.fb-none)").count()) === 0 || (await page.locator(`#pk-fb .fb-top li.${cat}`).count()) === (await page.locator("#pk-fb .fb-top li:not(.fb-none)").count()), `Filter ${cat}: Top-Themen passend`);
  await shot(page, file);
}
await page.locator('#pk-fb [data-act="fb-filter"][data-cat="all"]').click();
check((await page.locator("#pk-fb .fb-c").count()) === all, "Filter „Alle“ zeigt wieder alles");

// Locate: click opens the detail first (no jump yet); only the detail button flies there.
async function openThenGo(page: Page, loc: ReturnType<Page["locator"]>, label: string): Promise<void> {
  const pings = await page.locator(".pk-ping").count();
  await loc.click();
  await page.waitForTimeout(300);
  check(await page.locator("#pk-fb .fb-detail").isVisible(), `${label}: Detail öffnet`);
  check(await page.locator("#pk-fb").isVisible(), `${label}: Tafel bleibt offen, kein Sofort-Sprung`);
  check((await page.locator(".pk-ping").count()) === pings, `${label}: noch kein Ort-Ring`);
  const go = page.locator("#pk-fb .fb-detail [data-act='fb-go']");
  check((await go.count()) === 1, `${label}: Sprung-Knopf im Detail`);
  await go.click();
  await page.waitForTimeout(1200);
}
const topicBtn = (kind: string) => page.locator(`#pk-fb .fb-top button[data-kind="${kind}"]`).first();
const goStand = topicBtn("stand");
check((await goStand.count()) > 0, "Top-Thema mit Stand-Ziel");
await openThenGo(page, goStand, "Stand");
check(await page.locator("#ride-panel").isVisible(), "Zeigen → Stand-Panel öffnet");
check(await page.locator(".pk-ping").count() === 1, "Zeigen → Ring am Ziel");
check(!(await page.locator("#pk-fb").isVisible()), "Tafel geht zu, wenn ein Panel öffnet");
await shot(page, "05-zeigen-stand.png");
await page.locator(".pk-fbbtn").click();
await page.waitForTimeout(300);
const ride = page.locator('#pk-fb .fb-top button[data-kind="ride"]').first();
check((await ride.count()) > 0, "Top-Thema mit Bahn-Ziel");
await openThenGo(page, ride, "Bahn");
check(/Looping|Achterbahn|Bahn/i.test(await page.locator("#ride-panel").innerText()), "Zeigen → Bahn-Panel öffnet");
await shot(page, "06-zeigen-bahn.png");
await page.locator(".pk-fbbtn").click();
await page.waitForTimeout(300);
const hab = page.locator('#pk-fb .fb-c button[data-kind="habitat"]').first();
if ((await hab.count()) > 0) {
  await openThenGo(page, hab, "Gehege");
  check(await page.locator("#zoo-panel").isVisible(), "Zeigen → Gehege-Panel öffnet");
  await shot(page, "07-zeigen-gehege.png");
} else console.log("(kein Gehege-Kommentar im Szenario)");
await pk(page, "hidePanel");
await page.locator(".pk-fbbtn").click();
await page.waitForTimeout(300);
const spot = page.locator('#pk-fb .fb-c button[data-kind="spot"]').first();
check((await spot.count()) > 0, "Kommentar mit Ort-Ziel (Toiletten/Eingang)");
await openThenGo(page, spot, "Ort");
check(await page.locator(".pk-ping").count() === 1, "Zeigen → Ring am Ort");
check(await page.locator("#pk-fb").isVisible(), "Desktop: Tafel bleibt bei Ort-Ziel offen");

// The board follows the park: build toilets + benches → the toilet complaint is gone, praise arrives.
const before = await page.locator("#pk-fb").innerText();
check(/Toilette/i.test(before) && (await page.locator("#pk-fb .fb-c.beschwerde .fb-av").count()) > 0, "vorher: Beschwerde über fehlende Toiletten");
await zooCmd(page, { op: "pbuild", kind: "toilet", cells: [P(19, 25)] });
await zooCmd(page, { op: "pbuild", kind: "toilet", cells: [P(21, 25)] });
await zooCmd(page, { op: "sprice", tile: P(19, 31), price: 4 });
await e2e(page, "advanceZoo", 4);
await page.waitForTimeout(800);
const afterText = await page.locator("#pk-fb").innerText();
check(!/Keine Toilette|Wo sind hier die Toiletten|Mit Kindern ohne Toilette/.test(afterText), "nachher: Toiletten-Beschwerde weg (live aus dem Zustand)");
check(afterText !== before, "Tafel hat sich mit dem Park verändert");
await shot(page, "08-nach-umbau.png");

// Esc closes the board first; reopening keeps working.
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
check(!(await page.locator("#pk-fb").isVisible()), "Esc schließt die Tafel");
check((await page.locator("#pk-view, #park-view").count()) > 0 && (await pk(page, "isOpen")), "Park bleibt nach Esc offen");
await page.close();

// ---------------------------------------------------------------- mobile
for (const [w, h, tag] of [[390, 780, "mobil"], [360, 640, "mobil-klein"]] as const) {
  const m = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
  m.on("pageerror", (err) => { errors.push(String(err)); console.log("pageerror:", String(err)); });
  await setup(m);
  await pk(m, "lookAt", P(20, 20), 60, 0.6);
  await m.waitForTimeout(500);
  await m.locator(".pk-fbbtn").tap();
  await m.waitForTimeout(500);
  check(await m.locator("#pk-fb").isVisible(), `${tag}: Tafel öffnet per Antippen`);
  await boardLayout(m, `${tag} ${w}×${h}`);
  await shot(m, `${tag === "mobil" ? "09" : "12"}-${tag}-tafel.png`);
  await m.locator('#pk-fb [data-act="fb-filter"][data-cat="beschwerde"]').tap();
  await m.waitForTimeout(250);
  check((await m.locator("#pk-fb .fb-c.lob, #pk-fb .fb-c.wunsch").count()) === 0 && (await m.locator("#pk-fb .fb-c.beschwerde").count()) > 0, `${tag}: Filter Beschwerde`);
  await boardLayout(m, `${tag} Filter Beschwerde`);
  // The list scrolls inside the sheet and the last comment can be reached.
  const reach = await m.evaluate(() => {
    const body = document.querySelector<HTMLElement>("#pk-fb .fb-body")!;
    body.scrollTop = body.scrollHeight;
    const last = [...document.querySelectorAll<HTMLElement>("#pk-fb .fb-c")].at(-1)!.getBoundingClientRect();
    const box = body.getBoundingClientRect();
    return { canScroll: body.scrollHeight > body.clientHeight, lastIn: last.bottom <= box.bottom + 1 && last.top >= box.top - 1 };
  });
  check(reach.lastIn, `${tag}: letzter Kommentar erreichbar (scrollbar: ${reach.canScroll})`);
  await shot(m, `${tag === "mobil" ? "10" : "13"}-${tag}-filter.png`);
  await m.locator('#pk-fb [data-act="fb-filter"][data-cat="all"]').tap();
  await m.evaluate(() => { document.querySelector<HTMLElement>("#pk-fb .fb-body")!.scrollTop = 0; });
  const go = m.locator('#pk-fb .fb-top button[data-kind="stand"], #pk-fb .fb-top button[data-kind="ride"]').first();
  await go.tap();
  await m.waitForTimeout(300);
  check(await m.locator("#pk-fb .fb-detail").isVisible(), `${tag}: Detail öffnet, Tafel bleibt`);
  await m.locator("#pk-fb .fb-detail [data-act='fb-go']").tap();
  await m.waitForTimeout(1200);
  check(!(await m.locator("#pk-fb").isVisible()) && (await m.locator("#ride-panel").isVisible()), `${tag}: Zeigen schließt die Tafel und öffnet das Panel`);
  await shot(m, `${tag === "mobil" ? "11" : "14"}-${tag}-zeigen.png`);
  await m.close();
}

const real = errors.filter((e) => !/favicon|WebGL|GPU stall|Failed to load resource/i.test(e));
check(real.length === 0, `keine Konsolenfehler ${real.slice(0, 3).join(" | ")}`);
await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nfeedback: alles ok");
