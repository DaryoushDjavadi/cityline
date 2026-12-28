/** The button in the contract card always leads somewhere: a tool with a card, or a building of the town. */
import { existsSync } from "node:fs";
import {
  GOALS, GRID_SIZE, ServiceKind, Zone, applyCommand, cellIndex, createCity, goalMask, goalStep, refreshUtilities, type CityState, type Command,
} from "../shared/src/index.ts";

let failed = 0;
const check = (name: string, fine: boolean): void => {
  if (!fine) failed += 1;
  console.log(`${fine ? "ok " : "FEHLER"} ${name}`);
};
const city: CityState = createCity(GRID_SIZE, GRID_SIZE, { seed: 5, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.terrain.fill(0);
city.funds = 1e6;
const at = (x: number, y: number): number => cellIndex(city, x, y);
const run = (command: Command): void => {
  check(JSON.stringify(command).slice(0, 60), applyCommand(city, command).ok);
  city.revision += 1;
};
const step = (bit: number): string => goalStep(city, bit)?.tool ?? (goalStep(city, bit)?.staff ? "staff" : `cell ${goalStep(city, bit)?.cell}`);

for (const goal of GOALS) {
  const now = goalStep(city, goal.bit);
  check(`${goal.title}: Knopf führt zum Werkzeug`, !!now?.label && !!now.tool && existsSync(new URL(`../client/public/karten/${now.tool}.webp`, import.meta.url)));
}
run({ type: "road", cells: Array.from({ length: 8 }, (_, i) => at(50 + i, 50)) });
check("ohne Haus: Haus", step(4) === "cottage");
city.zones[at(50, 49)] = Zone.Residential;
city.levels[at(50, 49)] = 1;
city.revision += 1;
check("dann Kraftwerk", step(4) === "power");
run({ type: "service", index: at(56, 49), kind: ServiceKind.Power });
check("dann Wasserwerk", step(4) === "water");
run({ type: "service", index: at(57, 49), kind: ServiceKind.Water });
check("dann eine Leitung", step(4) === "line");
run({ type: "line", cells: Array.from({ length: 5 }, (_, i) => at(51 + i, 49)) });
refreshUtilities(city);
city.revision += 1;
check("Leitung erfüllt den Auftrag", (goalMask(city) & 4) !== 0);
check("ohne Betrieb: Laden", step(8) === "shop");
city.zones[at(50, 51)] = Zone.Commercial;
city.levels[at(50, 51)] = 1;
city.revision += 1;
check("mit Betrieb: einstellen", step(8) === "staff");
check("Haus-Ausbau führt zum Haus", step(32768) === `cell ${at(50, 49)}`);
console.log(failed === 0 ? "ALLES BESTANDEN" : `${failed} FEHLER`);
if (failed > 0) process.exit(1);
