/** Fertige Städte: vollständig, spielbar, speicherbar und schnell genug. npx tsx scripts/schau-tests.ts */
import {
  BUILDINGS, ServiceKind, SHOW_TOWNS, Zone, cityToSave, createShowTown, isRoad, populationOf, saveToCity, stepSimulation, unemployedAdults, zooOf,
  type ShowTownReport,
} from "../shared/src/index.ts";

let checks = 0;
const bad: string[] = [];
const check = (ok: boolean, text: string): void => {
  checks += 1;
  if (!ok) bad.push(text);
};
const old = new Set<number>([ServiceKind.None, ServiceKind.ZooSavanna, ServiceKind.ZooForest, ServiceKind.ZooWater, ServiceKind.ZooPolar, ServiceKind.ZooMeadow,
  // Homes belong to a player, a finished town has none
  ServiceKind.OwnBungalow, ServiceKind.OwnBeach, ServiceKind.OwnChalet, ServiceKind.OwnTown, ServiceKind.OwnVilla]);

for (const town of SHOW_TOWNS) {
  const report: ShowTownReport = { missing: [] };
  const t0 = performance.now();
  const city = createShowTown(town.id, report);
  const built = performance.now() - t0;
  const say = (text: string) => `${town.name}: ${text}`;
  check(report.missing.length === 0, say(`fehlt ${report.missing.join(", ")}`));
  for (const [name, kind] of Object.entries(ServiceKind)) if (!old.has(kind)) check(city.services.includes(kind), say(`kein ${name}`));
  for (const info of Object.values(BUILDINGS)) {
    let found = false;
    for (let i = 0; i < city.zones.length && !found; i += 1) found = city.zones[i] === info.zone && city.levels[i] === info.level;
    check(found, say(`kein ${info.name}`));
  }
  check(city.services.filter((kind) => kind === ServiceKind.SkiLift).length === 3, say("nicht drei Lifte"));
  check(new Set(Object.values(city.progress?.skiLifts ?? {}).map((lift) => lift.model ?? 0)).size === 3, say("nicht drei Lift-Modelle"));
  check((city.progress?.sea?.boats.length ?? 0) === 2, say("keine zwei Boote"));
  check((city.progress?.trains?.length ?? 0) === 1, say("keine Bahn"));
  const upgrades = new Set(Object.values(city.progress?.construction?.upgrades ?? {}).flat());
  check(upgrades.size === 6, say(`nur ${upgrades.size} Haus-Extras`));
  // Ein Straßennetz, keine Inseln ohne Anschluss
  const start = city.roads.findIndex((_, i) => isRoad(city, i));
  const seen = new Set([start]);
  const queue = [start];
  for (const i of queue) for (const d of [1, -1, city.width, -city.width]) if (isRoad(city, i + d) && !seen.has(i + d)) { seen.add(i + d); queue.push(i + d); }
  check(seen.size === city.roads.filter((_, i) => isRoad(city, i)).length, say("Straßennetz zerfällt"));
  let dark = 0;
  for (let i = 0; i < city.zones.length; i += 1) if (city.zones[i] !== Zone.None && city.levels[i]! > 0 && (city.utility[i]! & 3) !== 3) dark += 1;
  check(dark === 0, say(`${dark} Gebäude ohne Strom oder Wasser`));
  const pop = populationOf(city);
  check(pop >= 1500 && pop <= 6000, say(`${pop} Einwohner`));
  // Speichern und laden
  const back = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, town.name, "probe"))));
  check(!!back && populationOf(back) === pop && zooOf(back)?.animals.length === zooOf(city)?.animals.length, say("geht beim Speichern kaputt"));
  // Zwei Spielminuten laufen lassen: bleibt gesund und schnell
  const funds = city.funds;
  const t1 = performance.now();
  let worst = 0;
  for (let k = 0; k < 240; k += 1) {
    const t = performance.now();
    stepSimulation(city);
    worst = Math.max(worst, performance.now() - t);
  }
  const step = (performance.now() - t1) / 240;
  check(populationOf(city) === pop, say("Einwohner verschwinden"));
  check(city.funds > funds * 0.97, say(`Geld läuft davon: ${Math.round(city.funds - funds)}`));
  check(step < 25, say(`ein Schritt dauert ${step.toFixed(1)} ms`));
  console.log(`${town.name}: ${pop} Einwohner, ${unemployedAdults(city).length} ohne Arbeit, Bau ${built.toFixed(0)} ms, Schritt ${step.toFixed(1)} ms (höchstens ${worst.toFixed(0)}), Geld ${Math.round(city.funds - funds)}, ${zooOf(city)?.visitors} Besucher im Park`);
}
if (bad.length) {
  console.log("FEHLER", bad.length);
  for (const text of bad) console.log(" ", text);
  process.exit(1);
}
console.log(`schau-tests: ${checks} Prüfungen ok`);
