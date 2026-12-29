/** Seasons: calendar, effects, saving, finds. */
import { cleanSeason, seasonAt, seasonMix, SEASON_INFO, SEASON_TICKS, SEASONS, snowyBiome } from "../shared/src/season.ts";
import { climateAt } from "../shared/src/climate.ts";
import { cleanDevTune, isPlainTune, plainTune } from "../shared/src/devTune.ts";
import { cloneProgress } from "../shared/src/progressState.ts";
import { createCity, isWater } from "../shared/src/index.ts";
import { findSpots, FINDS } from "../client/src/walk/seasonFinds.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) { passed += 1; return; }
  failed += 1;
  console.error(`FEHLER ${name}`, more);
};

check("20 Minuten je Jahreszeit", SEASON_TICKS * 0.5 === 20 * 60);
check("beginnt mit Frühling", seasonAt(175).id === "spring");
check("Reihenfolge", [0, 1, 2, 3, 4].map((i) => seasonAt(i * SEASON_TICKS + 5).id).join() === "spring,summer,autumn,winter,spring");
check("Start im Winter", seasonAt(175, { start: 3 }).id === "winter" && seasonAt(SEASON_TICKS, { start: 3 }).id === "spring");
check("bleibt immer", [0, 5000, 90000].every((t) => seasonAt(t, { start: 1, hold: true }).id === "summer") && seasonAt(9, { start: 1, hold: true }).left === null);
check("Rest zählt runter", seasonAt(100).left === SEASON_TICKS - 100);
check("Runde ist jedes Mal neu", seasonAt(0).round !== seasonAt(4 * SEASON_TICKS).round);
for (const raw of [null, 3, {}, { start: 4 }, { start: -1 }, { start: 1.5 }, { start: "1" }]) check("Unsinn fliegt raus", cleanSeason(raw) === undefined, raw);
check("sauber", JSON.stringify(cleanSeason({ start: 2, hold: true, x: 1 })) === '{"start":2,"hold":true}');

const winter = seasonMix(seasonAt(3 * SEASON_TICKS + 1200), true);
check("mitten im Winter alles weiß", winter.snow === 1 && winter.autumn === 0);
check("kein Schnee in den Tropen", seasonMix(seasonAt(3 * SEASON_TICKS + 1200), false).snow === 0 && !snowyBiome("tropical") && !snowyBiome("arid") && snowyBiome("alpine"));
const early = seasonMix(seasonAt(3 * SEASON_TICKS + 20), true);
check("Übergang ist weich", early.snow < 0.1 && early.autumn > 0.9);
let last = -1;
let smooth = true;
for (let t = 3 * SEASON_TICKS; t < 3 * SEASON_TICKS + 300; t += 5) { const s = seasonMix(seasonAt(t), true).snow; if (s < last || s - last > 0.05 && last >= 0) smooth = false; last = s; }
check("Schnee wächst ohne Sprung", smooth);
check("neue Stadt sofort in der Jahreszeit", seasonMix(seasonAt(175, { start: 3 }), true).snow === 1);

check("Sommer wärmer, Winter kälter", climateAt(300, "summer").tempC > climateAt(300).tempC && climateAt(300, "winter").tempC < climateAt(300).tempC);
check("Wetter bleibt gleich", climateAt(300, "winter").weather === climateAt(300).weather);
check("Wirkung bleibt mittel", SEASONS.every((id) => SEASON_INFO[id].need <= 1.2 && SEASON_INFO[id].sun >= 0.75 && SEASON_INFO[id].farm >= 0.75 && SEASON_INFO[id].farm <= 1.4));

check("Dev-Menü nimmt Jahreszeit", cleanDevTune({ season: "winter" }).season === "winter" && cleanDevTune({ season: "xx" }).season === null);
check("Jahreszeit im Dev-Menü ist nicht schlicht", !isPlainTune({ ...plainTune(), season: "autumn" }) && isPlainTune(plainTune()));

const city = createCity();
check("Insel ohne Straßen: keine Funde", findSpots(city, 1).length === 0);
for (let x = 20; x < 100; x += 1) for (const y of [40, 64, 90]) { const i = y * city.width + x; if (!isWater(city, i)) city.roads[i] = 1; }
const spots = findSpots(city, 1);
check("zehn Funde", spots.length === FINDS, spots.length);
check("immer dieselben", JSON.stringify(spots) === JSON.stringify(findSpots(city, 1)));
check("jede Jahreszeit andere", JSON.stringify(spots) !== JSON.stringify(findSpots(city, 2)));
const cellOf = (s: { x: number; z: number }): number => Math.floor(s.z / 10 + city.height / 2) * city.width + Math.floor(s.x / 10 + city.width / 2);
check("auf freiem Land", spots.every((s) => !isWater(city, cellOf(s)) && !city.roads[cellOf(s)]));
check("verschiedene Plätze", new Set(spots.map(cellOf)).size === spots.length);
city.progress = { ...(city.progress ?? {}), season: { start: 2 } } as typeof city.progress;
check("wird gespeichert", cloneProgress(city.progress)?.season?.start === 2);

console.log(`${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
