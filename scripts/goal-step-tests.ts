/** The button in the contract card always leads somewhere: a tool with a card, or a building of the town. */
import { existsSync } from "node:fs";
import { COACHED, coachButton, coachLine } from "../client/src/ui/coachText.ts";
import {
  GOALS, GRID_SIZE, ServiceKind, Zone, applyCommand, cellIndex, createCity, goalMask, goalStep, refreshUtilities, supplyPath, darkBuilding, type CityState, type Command,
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

// The help under the first contracts
for (const goal of GOALS.filter((one) => (one.bit & COACHED) !== 0)) {
  const now = goalStep(city, goal.bit)!;
  const say = (tool: string, placing: boolean): [string, string | null] => {
    const all = { bit: goal.bit, text: goal.text, step: now, tool, placing };
    return [coachLine(all, true), coachButton(all)];
  };
  check(`${goal.title}: Satz und Knopf`, say("inspect", false)[0].length > 10 && say("inspect", false)[1] === now.label);
  if (!now.tool) continue;
  check(`${goal.title}: beim Setzen ohne Knopf`, say(now.tool, true)[1] === null && say(now.tool, true)[0].length > 10);
  check(`${goal.title}: Werkzeug in der Hand`, (say(now.tool, false)[1] === null) === (now.tool === "road" || now.tool === "line"));
}
const taken = applyCommand(city, { type: "service", index: at(50, 49), kind: ServiceKind.School });
check("Kein Haus verschwindet unter einer Schule", !taken.ok && city.levels[at(50, 49)] === 1);

// One tap brings a dark building power and water, wherever it stands
let laid = 0;
let dark = 0;
for (let seed = 1; seed <= 24; seed += 1) {
  const town = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate" });
  town.funds = 1e6;
  const cell = (x: number, y: number): number => cellIndex(town, x, y);
  for (let y = 50; y < 80; y += 1) for (let x = 50; x < 80; x += 1) if (seed % 3 !== 0) town.terrain[cell(x, y)] = 0;
  applyCommand(town, { type: "road", cells: Array.from({ length: 24 }, (_, i) => cell(52 + i, 60)) });
  const put = (x: number, y: number, kind: number): boolean => applyCommand(town, { type: "service", index: cell(x, y), kind } as Command).ok;
  if (!put(53, 59, ServiceKind.Power) || !put(54, 59, ServiceKind.Water)) continue;
  for (const [x, y] of [[53 + (seed % 7) * 3, 61], [73, 59], [56 + seed % 5, 59]] as const) {
    const index = cell(x, y);
    if (town.services[index] !== 0 || town.zones[index] !== 0 || town.terrain[index] !== 0) continue;
    town.zones[index] = Zone.Residential;
    town.levels[index] = 1;
  }
  town.revision += 1;
  refreshUtilities(town);
  for (let turn = 0; turn < 6; turn += 1) {
    const next = darkBuilding(town);
    if (!next) break;
    dark += 1;
    applyCommand(town, { type: "line", cells: next.path });
    refreshUtilities(town);
    if (town.utility[next.cell] === 3) laid += 1;
    else if (supplyPath(town, next.cell)) break;
  }
}
check(`Anschließen hilft: ${laid} von ${dark}`, dark > 20 && laid === dark);
console.log(failed === 0 ? "ALLES BESTANDEN" : `${failed} FEHLER`);
if (failed > 0) process.exit(1);
