/** Packed-earth paths: cheap, walkable, no cars, upgrade to street. npx tsx scripts/dirt-tests.ts */
import {
  COST,
  applyCommand,
  canPlace,
  createCity,
  isDirt,
  isRoad,
  isWater,
  parseCommand,
  roadCellCost,
} from "../shared/src/index.ts";
import { isCityConfirmTool } from "../client/src/ui/buildConfirmBar.ts";
import { PATH_HALF, pathDistance, pathLines } from "../client/src/render/dirtPathLayer.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) {
    passed += 1;
    return;
  }
  failed += 1;
  console.error(`FEHLER ${name}`, more);
};

const city = createCity(64, 64, { seed: 42 });
city.funds = 100_000;
let row: number[] = [];
for (let y = 20; y < 44 && row.length < 6; y += 1) {
  for (let x = 20; x < 40; x += 1) {
    const cells = [0, 1, 2, 3, 4, 5].map((n) => y * 64 + x + n);
    if (cells.every((i) => canPlace(city, i, "dirt") && !isWater(city, i))) {
      row = cells;
      break;
    }
  }
}
check("Platz gefunden", row.length === 6);
const [a, b, c, d, e, f] = row as [number, number, number, number, number, number];

check("Befehl wird gelesen", JSON.stringify(parseCommand({ type: "dirt", cells: [a, b] }, city)) === JSON.stringify({ type: "dirt", cells: [a, b] }));
const before = city.funds;
const result = applyCommand(city, { type: "dirt", cells: [a, b, c] });
check("gebaut", result.ok && result.applied.length === 3, result);
check("Preis", before - city.funds === 3 * COST.dirt, before - city.funds);
check("Flag", [a, b, c].every((i) => isDirt(city, i) && isRoad(city, i)));
check("hängt zusammen", (city.roads[b]! & 15) === 10, city.roads[b]);
check("zweimal geht nicht", !applyCommand(city, { type: "dirt", cells: [a] }).ok);
check("kein Wasser", !city.terrain.some((_, i) => isWater(city, i) && canPlace(city, i, "dirt")));

check("lässt sich als Linie ziehen", !isCityConfirmTool("dirt") && !isCityConfirmTool("road"));
// Neighbours meet at the same spot of the shared edge
const [west, east] = [pathLines(7, 9, 10), pathLines(8, 9, 10)];
check("Pfad ohne Versatz", Math.abs(west[0]!.find((p) => p[0] > 4.99)![1] - east[0]!.find((p) => p[0] < -4.99)![1]) < 1e-6);
check("Pfad läuft durch", pathDistance(west, 0, 0) < PATH_HALF);

const packed = city.roads[a]!;
const loaded = createCity(64, 64, { seed: 1 });
loaded.roads[a] = packed;
check("altes Speicherformat", isDirt(loaded, a) && isRoad(loaded, a));

check("Ausbau zählt den Pfad", roadCellCost(city, a) === COST.road - COST.dirt);
const funds = city.funds;
const up = applyCommand(city, { type: "road", cells: [a] });
check("wird Straße", up.ok && isRoad(city, a) && !isDirt(city, a), up);
check("Aufpreis", funds - city.funds === COST.road - COST.dirt, funds - city.funds);

city.funds = 100_000;
applyCommand(city, { type: "dirt", cells: [d, e] });
const refundAt = city.funds;
applyCommand(city, { type: "bulldoze", cells: [d] });
check("Abriss ein Drittel", !isRoad(city, d) && city.funds - refundAt === Math.floor(COST.dirt / 3));

city.funds = 5;
check("ohne Geld kein Weg", !applyCommand(city, { type: "dirt", cells: [f] }).ok && !isRoad(city, f));

console.log(`dirt-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
