/**
 * Tourismuszentrum, Reserve und Stellenausschreibung.
 * Desktop 1280×800, Handy hoch 390×844, quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8830 SHOTS=/workspace/cityline-shots/tourismuszentrum npx tsx scripts/tourismuszentrum-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8830";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/tourismuszentrum";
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
const TRAIN = 3 * 600 + 4;
const POST = 3 * 600 + 4;
const P = (x: number, y: number) => y * 40 + x;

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
    for (const id of ["#life-toast", "#toast", "#status"]) {
      const el = document.querySelector<HTMLElement>(id);
      if (el) el.hidden = true;
    }
  });
}

const shot = async (page: Page, name: string) => {
  await clean(page);
  await page.screenshot({ path: path.join(SHOTS, name) });
};

async function clickCell(page: Page, x: number, y: number): Promise<boolean> {
  const pos = await e2e<{ x: number; y: number } | null>(page, "cellScreen", x, y);
  if (!pos) return false;
  await page.mouse.click(pos.x, pos.y);
  await page.waitForTimeout(250);
  return true;
}


async function clickNow(page: Page, sel: string, options?: { hasText?: string }): Promise<boolean> {
  const loc = options?.hasText ? page.locator(sel, { hasText: options.hasText }).first() : page.locator(sel).first();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const n = await loc.count();
    if (n > 0) {
      const ok = await loc.evaluate((el) => { (el as HTMLElement).click(); return true; }).catch(() => false);
      if (ok) {
        await page.waitForTimeout(200);
        return true;
      }
    }
    await page.waitForTimeout(80);
  }
  return false;
}

async function waitPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await e2e(page, "advanceZoo", 1);
    const ready = await page.evaluate(() => Boolean((window as unknown as { __citylineE2E: { zoo(): { park?: unknown } | null } }).__citylineE2E.zoo()?.park));
    if (ready) return;
    await page.waitForTimeout(200);
  }
  const dump = await e2e(page, "zoo");
  throw new Error("Tierpark nicht bereit: " + JSON.stringify({ gate: dump?.gate, hasPark: Boolean(dump?.park), habitats: dump?.habitats?.length }));
}

type Spots = { houseX: number; houseY: number; tourX: number; tourY: number; tourIndex: number; parkX: number; parkY: number };

async function setup(page: Page): Promise<Spots> {
  const area = await e2e<{ x: number; y: number }>(page, "findArea", 8, 5);
  if (!area) throw new Error("Kein freies Feld");
  const idx = (x: number, y: number) => e2e<number>(page, "cellIndex", x, y);
  const road = [];
  for (let x = area.x; x < area.x + 7; x += 1) road.push(await idx(x, area.y + 3));
  await e2e(page, "apply", { type: "road", cells: road });
  // Straße unten, Park oben (Freifläche dazwischen), Häuser und Tourismuszentrum
  // auf der anderen Straßenseite, damit der Park Straßenanschluss behält.
  const parkX = area.x + 1;
  const parkY = area.y + 1;
  const houseX = area.x + 1;
  const houseY = area.y + 4;
  const tourX = area.x + 4;
  const tourY = area.y + 4;
  const parkRes = await e2e<{ funds?: number; reason?: string }>(page, "apply", { type: "service", index: await idx(parkX, parkY), kind: 20 });
  check(!parkRes?.reason, `Erlebnispark gesetzt (${JSON.stringify(parkRes)})`);
  await e2e(page, "apply", { type: "build", kind: "cottage", cells: [await idx(houseX, houseY)] });
  await e2e(page, "apply", { type: "build", kind: "cottage", cells: [await idx(area.x + 2, houseY)] });
  await e2e(page, "apply", { type: "build", kind: "cottage", cells: [await idx(area.x + 3, houseY)] });
  const tourIndex = await idx(tourX, tourY);
  const built = await e2e<{ funds?: number; reason?: string }>(page, "apply", { type: "service", index: tourIndex, kind: 22 });
  check(!built?.reason && typeof built?.funds === "number", `Tourismuszentrum gesetzt (${JSON.stringify(built)})`);
  const tourInfo = await e2e<{ centers: number[] }>(page, "tourism");
  check((tourInfo.centers ?? []).includes(tourIndex), `Tourismuszentrum steht (Zellen ${(tourInfo.centers ?? []).join(",") || "keine"})`);
  await waitPark(page);

  for (const cells of [
    Array.from({ length: 17 }, (_, i) => P(20, 8 + i)),
    Array.from({ length: 9 }, (_, i) => P(16 + i, 36)),
  ]) {
    await e2e(page, "apply", { type: "zoo", zoo: { op: "pbuild", kind: "path", cells } });
  }
  const info = await e2e<{ centers: number[]; reserve: Record<string, number> }>(page, "tourism");
  check((info.centers ?? []).length >= 1, `Tourismuszentrum in der Stadt (${(info.centers ?? []).length})`);
  return { houseX, houseY, tourX, tourY, tourIndex, parkX, parkY };
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await pk(page, "lookAt", P(20, 36), 22, 0.7);
  await page.waitForTimeout(400);
}


async function rangerDisabled(page: Page, viewport: string, when: string): Promise<void> {
  const info = await page.evaluate(() => {
    const btn = document.querySelector("#pk-staff [data-act='stf-hire-ranger']") as HTMLButtonElement | null;
    if (!btn) return null;
    return { disabled: btn.disabled, label: (btn.textContent ?? "").replace(/\s+/g, " ").trim(), poor: btn.classList.contains("poor") };
  });
  check(info, `${viewport}: Ranger-Knopf vorhanden (${when})`);
  if (!info) return;
  check(info.disabled && info.poor, `${viewport}: Ranger-Knopf deaktiviert und als inaktiv markiert (${when})`);
  check(/Einsatz folgt/i.test(info.label) && !/ausschreiben/i.test(info.label), `${viewport}: Ranger-Text nicht ausschreiben („${info.label}“) (${when})`);
}

async function thoughtClearOfHire(page: Page, viewport: string, when: string): Promise<void> {
  await page.evaluate(() => {
    const thoughts = document.querySelector("#pk-staff .stf-thoughts") as HTMLElement | null;
    thoughts?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  await page.waitForTimeout(150);
  const info = await page.evaluate(() => {
    const panel = document.querySelector("#pk-staff") as HTMLElement | null;
    const thoughts = document.querySelector("#pk-staff .stf-thoughts") as HTMLElement | null;
    const span = thoughts?.querySelector("span") as HTMLElement | null;
    const hire = document.querySelector("#pk-staff .stf-hire") as HTMLElement | null;
    const heading = Array.from(panel?.querySelectorAll("h4") ?? []).find((el) => /Wünsche/i.test(el.textContent ?? ""));
    if (!panel || !thoughts || !span || !hire) return { ok: false, text: "", visible: false, overlap: false, hireVisible: false, heading: false };
    const pr = panel.getBoundingClientRect();
    const r = span.getBoundingClientRect();
    const h = hire.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const inPanel = (box: DOMRect) => box.top >= pr.top - 1 && box.bottom <= pr.bottom + 1 && box.left >= pr.left - 1 && box.right <= pr.right + 1;
    const onScreen = (box: DOMRect) => box.left >= -1 && box.right <= vw + 1 && box.top >= -1 && box.bottom <= vh + 1 && box.width > 4 && box.height > 4;
    const visible = inPanel(r) && onScreen(r);
    const overlap = r.bottom > h.top + 1 && r.top < h.bottom - 1 && r.right > h.left + 1 && r.left < h.right - 1;
    const hireVisible = inPanel(h) && onScreen(h);
    return { ok: visible && !overlap && hireVisible, text: (span.textContent ?? "").trim(), visible, overlap, hireVisible, heading: Boolean(heading) };
  });
  check(info.heading, `${viewport}: Überschrift Wünsche und Lob sichtbar (${when})`);
  check(info.ok, `${viewport}: Wunsch/Lob vollständig sichtbar, nicht unter Einstellen (visible=${info.visible}, overlap=${info.overlap}, hire=${info.hireVisible}) (${when})`);
  check(info.text.length > 8, `${viewport}: Wunsch/Lob-Text lesbar („${info.text}“) (${when})`);
}

async function openStaff(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const sel of ["#event-card", "#event", "#life-toast", "#toast", "#quest", "#status"]) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) el.hidden = true;
    }
  });
  const staff = page.locator("#pk-staff");
  if (await staff.isVisible().catch(() => false)) {
    await page.waitForTimeout(200);
    return;
  }
  if (!await page.locator(".pk-walkbtn").isVisible().catch(() => false)) await openPark(page);
  const tab = page.locator('#pk-build .pk-tab[data-tab="staff"]');
  if (!await tab.isVisible().catch(() => false)) {
    await page.locator("#pk-staff button[aria-label='Schließen'], .pk-fb-close").first().click({ force: true }).catch(() => undefined);
    await openPark(page);
  }
  if (await tab.isVisible().catch(() => false)) await clickNow(page, '#pk-build .pk-tab[data-tab="staff"]');
  else await pk(page, "toggleStaff").catch(() => undefined);
  await staff.waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(250);
}

function fullyVisible(page: Page, sel: string): Promise<boolean> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null;
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return r.width > 8 && r.height > 8 && r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
  }, sel);
}

async function story(page: Page, prefix: string, spots: Spots, viewport: string): Promise<void> {
  await e2e(page, "lookAt", spots.tourX, spots.tourY, viewport === "desktop" ? 36 : 28, 0.85, 0.35);
  await page.waitForTimeout(500);
  // Building in the city
  await shot(page, `${prefix}01-gebaeude.png`);
  const clicked = await clickCell(page, spots.tourX, spots.tourY);
  if (!clicked) {
    await e2e(page, "openHabitat", spots.tourIndex);
    await page.waitForTimeout(300);
  }
  const inspectOpen = await page.locator("#inspector:not([hidden])").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
  check(inspectOpen, `${viewport}: Inspektor am Tourismuszentrum`);
  const title = inspectOpen ? (await page.locator("#insp-title").textContent()) ?? "" : "";
  check(/Tourismuszentrum/i.test(title), `${viewport}: Titel Tourismuszentrum („${title.trim()}“)`);
  await shot(page, `${prefix}01b-gebaeude-inspektion.png`);

  const hireBtn = page.locator("#insp-hires button").first();
  const hasHire = await hireBtn.count().then((n) => n > 0);
  check(hasHire, `${viewport}: Anstellen-Knopf für einen Bewohner`);
  if (hasHire) {
    const clickedHire = await clickNow(page, "#insp-hires button");
    check(clickedHire, `${viewport}: Anstellen angeklickt`);
  }
  const track = page.locator("#insp-tracks");
  const tracksOpen = await track.isVisible().catch(() => false);
  check(tracksOpen, `${viewport}: Zugewiesene Person im Inspektor`);
  await page.locator("#insp-tracks").evaluate((el) => el.scrollIntoView({ block: "nearest" })).catch(() => undefined);
  await page.waitForTimeout(150);
  await shot(page, `${prefix}02-zugewiesen.png`);
  const hausmeister = page.locator("#insp-tracks button", { hasText: "Hausmeister" }).first();
  if (await hausmeister.count()) {
    const chose = await clickNow(page, "#insp-tracks button", { hasText: "Hausmeister" });
    check(chose, `${viewport}: Ausbildung Hausmeister angeklickt`);
  }
  const trackText = tracksOpen ? ((await track.textContent()) ?? "") : "";
  check(/Ausbildung|Hausmeister|noch/i.test(trackText), `${viewport}: Ausbildung gewählt („${trackText.replace(/\s+/g, " ").trim().slice(0, 80)}“)`);
  await page.locator("#insp-tracks").evaluate((el) => el.scrollIntoView({ block: "nearest" })).catch(() => undefined);
  await page.waitForTimeout(150);
  const tracksInView = await page.evaluate(() => {
    const panel = document.querySelector("#inspector") as HTMLElement | null;
    const el = document.querySelector("#insp-tracks") as HTMLElement | null;
    if (!panel || !el || el.hidden) return false;
    const pr = panel.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    return r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1 && r.left >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1 && r.top >= -1;
  });
  check(tracksInView, `${viewport}: Ausbildung im Inspektor sichtbar, nicht abgeschnitten`);
  check(await fullyVisible(page, "#inspector") || inspectOpen, `${viewport}: Inspektor sichtbar`);
  await shot(page, `${prefix}03-ausbildung.png`);

  // Training is not instant: reserve still 0
  const mid = await e2e<{ reserve: Record<string, number> }>(page, "tourism");
  check((mid.reserve?.janitor ?? 0) === 0, `${viewport}: direkt nach der Wahl noch keine Reserve (janitor ${mid.reserve?.janitor ?? "—"})`);

  // Enter park, wait three days, staff window
  if (inspectOpen) await page.locator("#insp-close").click().catch(() => undefined);
  await openPark(page);
  await e2e(page, "advanceZoo", TRAIN);
  await page.waitForTimeout(200);
  const after = await e2e<{ reserve: Record<string, number> }>(page, "tourism");
  check((after.reserve?.janitor ?? 0) >= 1, `${viewport}: nach drei Tagen Reserve Hausmeister ${after.reserve?.janitor ?? 0}`);
  await openStaff(page);
  const list = await pk<{ open: boolean; crew: { name: string }[]; reserve: Record<string, number> | null }>(page, "staffList");
  check(list.open, `${viewport}: Personal-Fenster offen (echter Klick auf Reiter)`);
  const body = ((await page.locator("#pk-staff").textContent()) ?? "");
  check(/Reserve/i.test(body) && /Hausmeister/.test(body), `${viewport}: Reserve im Personal-Fenster erwähnt`);
  check(await fullyVisible(page, "#pk-staff"), `${viewport}: Personal-Fenster vollständig sichtbar`);
  await rangerDisabled(page, viewport, "Reserve");
  await shot(page, `${prefix}04-reserve.png`);

  const hireStaff = page.locator('#pk-staff [data-act="stf-hire-janitor"]');
  check(await hireStaff.count().then((n) => n > 0), `${viewport}: Einstellen-Knopf Hausmeister`);
  if (await hireStaff.count()) {
    const enabled = await hireStaff.isEnabled();
    check(enabled, `${viewport}: Einstellen mit Reserve ist möglich`);
    if (enabled) {
      await clickNow(page, '#pk-staff [data-act="stf-hire-janitor"]');
    }
  }
  const hired = await pk<{ crew: { role: string; name: string; label: string }[]; reserve: Record<string, number> | null }>(page, "staffList");
  check(hired.crew.some((row) => row.role === "janitor"), `${viewport}: nach Einstellen steht ein Hausmeister in der Liste (${hired.crew.map((r) => r.label).join(", ") || "leer"})`);
  check((hired.reserve?.janitor ?? 1) === 0, `${viewport}: Reserve nach dem Einstellen verbraucht (${hired.reserve?.janitor})`);
  await rangerDisabled(page, viewport, "nach Einstellen");
  await thoughtClearOfHire(page, viewport, "nach Einstellen");
  await shot(page, `${prefix}05-einstellen.png`);

  // Posting without reserve (artist)
  const postBtn = page.locator('#pk-staff [data-act="stf-hire-act"][data-kind="artist"]');
  check(await postBtn.count().then((n) => n > 0), `${viewport}: Knopf für Künstler/Ausschreibung`);
  if (await postBtn.count()) {
    await clickNow(page, '#pk-staff [data-act="stf-hire-act"][data-kind="artist"]');
  }
  const posted = await e2e<{ state: { postings?: { role: string; status: string }[] }; reserve: Record<string, number> }>(page, "tourism");
  const artistPost = posted.state?.postings?.find((row) => row.role === "artist");
  check(artistPost?.status === "waiting", `${viewport}: Ausschreibung Künstler läuft (Status ${artistPost?.status ?? "keine"})`);
  check((posted.reserve?.artist ?? 0) === 0, `${viewport}: Ausschreibung liefert nicht sofort jemanden (Reserve Künstler ${posted.reserve?.artist})`);
  const postText = ((await page.locator("#pk-staff").textContent()) ?? "");
  check(/Ausschreibung|Tage|Künstler/i.test(postText), `${viewport}: Ausschreibung im Fenster sichtbar`);
  await rangerDisabled(page, viewport, "Ausschreibung");
  await thoughtClearOfHire(page, viewport, "Ausschreibung");
  await shot(page, `${prefix}06-ausschreibung.png`);

  await e2e(page, "advanceZoo", POST);
  await page.waitForTimeout(200);
  // Re-open / redraw staff
  await openStaff(page);
  const later = await e2e<{ state: { postings?: { role: string; status: string; applicant?: { name: string } }[] }; reserve: Record<string, number> }>(page, "tourism");
  const applied = later.state?.postings?.find((row) => row.role === "artist");
  check(applied?.status === "applied" || (later.reserve?.artist ?? 0) >= 1, `${viewport}: später Bewerbung oder Reserve Künstler (status ${applied?.status ?? "—"}, reserve ${later.reserve?.artist})`);
  const laterText = ((await page.locator("#pk-staff").textContent()) ?? "");
  check(/Bewerbung|Reserve|einstellen/i.test(laterText), `${viewport}: Bewerbung/Reserve nach den drei Tagen im Fenster`);
  await rangerDisabled(page, viewport, "Bewerbung");
  await thoughtClearOfHire(page, viewport, "Bewerbung");
  await shot(page, `${prefix}07-bewerbung.png`);
}

async function runViewport(prefix: string, width: number, height: number, label: string): Promise<Spots> {
  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: label === "desktop" ? 1 : 2 });
  const logs: string[] = [];
  page.on("pageerror", (err) => logs.push(String(err)));
  await boot(page);
  const used = await setup(page);
  await story(page, prefix, used, label);
  check(logs.length === 0, `${label}: keine Seitenfehler (${logs.join(" | ")})`);
  await browser.close();
  return used;
}

async function main(): Promise<void> {
  await runViewport("", 1280, 800, "desktop");
  await runViewport("hoch-", 390, 844, "hoch");
  await runViewport("quer-", 844, 390, "quer");
  if (failures.length) {
    console.log(`\n${failures.length} Prüfungen fehlgeschlagen:`);
    for (const row of failures) console.log(`  ✗ ${row}`);
    process.exit(1);
  }
  console.log("alle Prüfungen ok");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
