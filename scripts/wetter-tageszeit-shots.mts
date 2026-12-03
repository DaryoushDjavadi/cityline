/**
 * Wetter und Tageszeit im Park: Sonne, Abendlicht, Nacht (nur leicht dunkler), Regen,
 * Uhr/Wetter/Temperatur oben, bei Regen weniger Besucher, bei Hitze mehr Getränke.
 * Desktop 1280×800, Handy hoch 390×844, quer 844×390.
 *   CITYLINE_CLIENT=http://127.0.0.1:8841 SHOTS=/workspace/cityline-shots/wetter-tageszeit npx tsx scripts/wetter-tageszeit-shots.mts
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const BASE = process.env.CITYLINE_CLIENT ?? "http://127.0.0.1:8841";
const SHOTS = process.env.SHOTS ?? "/workspace/cityline-shots/wetter-tageszeit";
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
const TICK = {
  day: 900,      // 12:00, klar, 26 °C
  evening: 452,  // 18:04, klar, warmes Abendlicht
  night: 552,    // 22:04, klar, nur leicht dunkler
  rain: 876,     // 11:02, Regen
  heat: 924,     // 12:57, klar, 27 °C
};
const okZoo = (res: { ok?: boolean; reason?: string } | null | undefined) => Boolean(res) && res?.ok !== false && !res?.reason;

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
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, name) });
};

const zooCmd = (page: Page, zoo: Record<string, unknown>) => e2e<{ ok: boolean; reason?: string }>(page, "apply", { type: "zoo", zoo });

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
  const park = await e2e<{ funds?: number; reason?: string }>(page, "apply", { type: "service", index: await idx(area.x + 1, area.y + 1), kind: 20 });
  check(!park?.reason, `Erlebnispark gesetzt (${JSON.stringify(park)})`);
  await waitPark(page);
  for (const cells of [line(20, 8, 20, 38), line(16, 20, 24, 20)]) {
    await zooCmd(page, { op: "pbuild", kind: "path", cells });
  }
  const savanne = await zooCmd(page, { op: "pbuild", kind: "savanne", cells: [HABITAT] });
  check(okZoo(savanne), `Savanne gesetzt (${savanne?.reason ?? "ok"})`);
  for (const species of ["giraffe", "zebra", "zebra"]) {
    const buy = await zooCmd(page, { op: "buy", cell: HABITAT, species, origin: "breeder" });
    check(okZoo(buy), `Tier ${species} (${buy?.reason ?? "ok"})`);
  }
  const drink = await zooCmd(page, { op: "pbuild", kind: "drink", cells: [P(19, 21)] });
  check(okZoo(drink), `Getränkestand gesetzt (${drink?.reason ?? "ok"})`);
  const food = await zooCmd(page, { op: "pbuild", kind: "food", cells: [P(21, 22)] });
  check(okZoo(food), `Essensstand gesetzt (${food?.reason ?? "ok"})`);
  await e2e(page, "advanceZoo", 8);
}

async function openPark(page: Page): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await pk(page, "enter");
    if (await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) break;
  }
  await page.locator(".pk-walkbtn").waitFor({ state: "visible", timeout: 8000 });
  await page.waitForTimeout(400);
}

async function setClimate(page: Page, tick: number): Promise<{ clock: string; weather: string; weatherLabel: string; tempC: number; hot: boolean }> {
  await e2e(page, "setTick", tick);
  await page.waitForTimeout(400);
  const climate = await pk<{ clock: string; weather: string; weatherLabel: string; tempC: number; hot: boolean } | null>(page, "climate");
  if (!climate) throw new Error(`kein Klima nach setTick(${tick})`);
  return climate;
}

function readout(page: Page) {
  return page.locator(".pk-climate").first();
}

async function story(page: Page, prefix: string, viewport: string): Promise<void> {
  await openPark(page);
  const zoom = viewport === "desktop" ? 38 : viewport === "quer" ? 32 : 28;
  await pk(page, "lookAt", P(20, 16), zoom, 0.48);
  await page.waitForTimeout(400);

  // Day sun
  const day = await setClimate(page, TICK.day);
  check(day.weather === "clear" && day.clock.startsWith("12:"), `${viewport}: Mittag ist klar (${day.clock}, ${day.weatherLabel}, ${day.tempC} °C)`);
  await page.waitForTimeout(1800);
  const dayChip = readout(page);
  check(await dayChip.isVisible(), `${viewport}: Uhr/Wetter-Leiste am Tag sichtbar`);
  check(await dayChip.getAttribute("data-weather") === "clear", `${viewport}: Sonnen-Symbol am Tag`);
  const dayText = ((await dayChip.textContent()) ?? "").replace(/\s+/g, " ");
  check(/12:/.test(dayText) && /Klar/.test(dayText) && /°C/.test(dayText), `${viewport}: Tages-Leiste zeigt Uhr, Wetter und Temperatur („${dayText.trim()}“)`);
  const dayVisitors = (await e2e<{ visitors?: number }>(page, "zoo"))?.visitors ?? 0;
  check(dayVisitors > 0, `${viewport}: am sonnigen Mittag sind Besucher da (${dayVisitors})`);
  await shot(page, `${prefix}01-tag-sonne.png`);

  // Evening light
  const eve = await setClimate(page, TICK.evening);
  check(eve.clock.startsWith("18:"), `${viewport}: Abendzeit (${eve.clock}, ${eve.weatherLabel})`);
  await page.waitForTimeout(1200);
  const eveText = ((await readout(page).textContent()) ?? "").replace(/\s+/g, " ");
  check(/18:/.test(eveText), `${viewport}: Leiste zeigt Abendzeit („${eveText.trim()}“)`);
  await shot(page, `${prefix}02-abendlicht.png`);

  // Night, only slightly darker
  const night = await setClimate(page, TICK.night);
  check(night.clock.startsWith("22:") && night.weather === "clear", `${viewport}: Nacht (${night.clock})`);
  await page.waitForTimeout(1200);
  const nightText = ((await readout(page).textContent()) ?? "").replace(/\s+/g, " ");
  check(/22:/.test(nightText), `${viewport}: Leiste zeigt Nachtzeit („${nightText.trim()}“)`);
  await shot(page, `${prefix}03-nacht.png`);

  // Rain
  const rain = await setClimate(page, TICK.rain);
  check(rain.weather === "rain", `${viewport}: Regenwetter (${rain.clock}, ${rain.weatherLabel})`);
  await page.waitForTimeout(2200);
  const rainChip = readout(page);
  check(await rainChip.getAttribute("data-weather") === "rain", `${viewport}: Regen-Symbol in der Leiste`);
  const rainText = ((await rainChip.textContent()) ?? "").replace(/\s+/g, " ");
  check(/Regen/.test(rainText), `${viewport}: Leiste sagt Regen („${rainText.trim()}“)`);
  const rainVisitors = (await e2e<{ visitors?: number }>(page, "zoo"))?.visitors ?? 0;
  check(rainVisitors < dayVisitors, `${viewport}: bei Regen weniger Besucher (${rainVisitors} < ${dayVisitors})`);
  await shot(page, `${prefix}04-regen.png`);

  // Heat: drinks in the stats panel (real sim numbers)
  const heat = await setClimate(page, TICK.heat);
  check(heat.hot && heat.tempC >= 26, `${viewport}: Hitze (${heat.tempC} °C)`);
  await page.waitForTimeout(800);
  await page.locator('[data-act="stats"]').first().click();
  await page.locator("#pk-stats").waitFor({ state: "visible", timeout: 4000 });
  await page.waitForTimeout(300);
  const statsText = ((await page.locator("#pk-stats").textContent()) ?? "").replace(/\s+/g, " ");
  check(/Wetter/.test(statsText) && /°C/.test(statsText), `${viewport}: Statistik zeigt Wetter („${statsText.slice(0, 220)}“)`);
  check(/Getränke/.test(statsText) && /warm, mehr Durst/.test(statsText), `${viewport}: Getränke-Zeile unter Hitze sichtbar („${(statsText.match(/Getränke[^]*?(?=Besucher|Eintritt|$)/) ?? [statsText.slice(0, 80)])[0]}“)`);
  await shot(page, `${prefix}05-hitze-getraenke.png`);
  await page.locator('[data-act="stats"]').first().click().catch(() => undefined);
  await page.locator("#pk-stats").waitFor({ state: "hidden", timeout: 3000 }).catch(() => undefined);
}

async function runViewport(prefix: string, width: number, height: number, label: string): Promise<void> {
  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: label === "desktop" ? 1 : 2 });
  const logs: string[] = [];
  page.on("pageerror", (err) => logs.push(String(err)));
  await boot(page);
  await setup(page);
  await story(page, prefix, label);
  check(logs.length === 0, `${label}: keine Seitenfehler (${logs.join(" | ")})`);
  await browser.close();
}

async function main(): Promise<void> {
  const only = (process.env.CITYLINE_VIEWPORTS ?? "desktop,hoch,quer").split(",").map((s) => s.trim());
  if (only.includes("desktop")) await runViewport("", 1280, 800, "desktop");
  if (only.includes("hoch")) await runViewport("hoch-", 390, 844, "hoch");
  if (only.includes("quer")) await runViewport("quer-", 844, 390, "quer");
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
