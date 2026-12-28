/** Every fully staffed workplace earns its price back in reasonable time, and every vein found makes a mine better. */
import {
  BUILDINGS, GRID_SIZE, ServiceKind, applyCommand, cellIndex, cityLedger, createCity, minePassages, refreshUtilities, staffCounts, stepSimulation,
  type BuildingId, type CityState, type Command,
} from "../shared/src/index.ts";

let failed = 0;
const check = (name: string, fine: boolean): void => {
  if (!fine) failed += 1;
  console.log(`${fine ? "ok " : "FEHLER"} ${name}`);
};
const at = (city: CityState, x: number, y: number): number => cellIndex(city, x, y);
const must = (city: CityState, command: Command): void => {
  const result = applyCommand(city, command);
  if (!result.ok) check(`${JSON.stringify(command).slice(0, 60)}: ${result.reason}`, false);
};
const net = (city: CityState): number => {
  const books = cityLedger(city);
  return books.income - books.upkeep;
};

/** A town with plenty of people looking for work, then one workplace; `veins` passages of a mine opened. */
function gain(kind: BuildingId, veins = 0): number {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 5, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 1e7;
  city.wood = 5000;
  must(city, { type: "road", cells: Array.from({ length: 30 }, (_, i) => at(city, 40 + i, 50)) });
  must(city, { type: "service", index: at(city, 40, 49), kind: ServiceKind.Power });
  must(city, { type: "service", index: at(city, 40, 51), kind: ServiceKind.Water });
  for (let i = 1; i < 14; i += 1) must(city, { type: "build", cells: [at(city, 40 + i, 51)], kind: i < 8 ? "apartments" : "cottage" });
  must(city, { type: "line", cells: [at(city, 40, 50), ...Array.from({ length: 19 }, (_, i) => at(city, 41 + i, 49))] });
  for (let t = 0; t < 12; t += 1) stepSimulation(city);
  const before = net(city);
  const cell = at(city, 60, 49);
  must(city, { type: "build", cells: [cell], kind });
  for (let t = 0; t < 8; t += 1) stepSimulation(city);
  must(city, { type: "staff", workplace: cell });
  for (const passage of minePassages(city, cell).slice(0, veins)) for (const action of ["blast", "discover"] as const) must(city, { type: "mine", index: cell, action, passage: passage.id });
  refreshUtilities(city);
  if (staffCounts(city)[cell]! < 2) check(`${kind}: Leute eingestellt`, false);
  return net(city) - before;
}

// The books are settled every 2 seconds
for (const kind of ["shop", "office", "mall", "workshop", "factory", "plant", "farm", "mine", "lumber"] as const) {
  const minutes = ((BUILDINGS[kind].cost / Math.max(0.001, gain(kind))) * 2) / 60;
  check(`${BUILDINGS[kind].name}: nach ${minutes.toFixed(1)} min bezahlt`, minutes < 15);
}
const mine = [0, 1, 3, 8].map((veins) => gain("mine", veins));
check(`Bergwerk wird mit jeder Ader besser: ${mine.join(", ")} €`, mine.every((value, i) => i === 0 || value > mine[i - 1]!));
console.log(failed === 0 ? "ALLES BESTANDEN" : `${failed} FEHLER`);
if (failed > 0) process.exit(1);
