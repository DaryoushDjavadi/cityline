/**
 * Erlebnispark lot (3×3 cells): placement validation, one per city, removal as one piece, parts cannot be
 * placed on their own, save round trip and old one-cell saves (upgrade when free, untouched when blocked).
 *   npx tsx scripts/tierpark-lot-tests.ts
 */
import { applyCommand, createCity, isBigTierpark, tierparkAnchorOf, tierparkCells, tierparkRoadSide } from "../shared/src/city.ts";
import { GRID_SIZE, cellIndex } from "../shared/src/grid.ts";
import { parseCommand } from "../shared/src/protocol.ts";
import { cityToSave, saveToCity } from "../shared/src/save.ts";
import { stepSimulation } from "../shared/src/sim.ts";
import { ServiceKind, Zone, type CityState } from "../shared/src/types.ts";
import { ensureProgress } from "../shared/src/progress.ts";
import { COST } from "../shared/src/grid.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
const at = (city: CityState, x: number, y: number) => cellIndex(city, x, y);

function town(seed = 11): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 200_000;
  ensureProgress(city);
  city.progress!.rank = 2;
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => at(city, x + 2, 10)) }).ok, "road built");
  return city;
}
const place = (city: CityState, x: number, y: number) => applyCommand(city, { type: "service", index: at(city, x, y), kind: ServiceKind.Tierpark });

// 1. Placement: 3×3 free cells, road on one side, centre click, map edge, occupied cells.
{
  const city = town();
  ok(!place(city, 20, 11).ok, "centre next to the road is rejected: the road would be inside the lot");
  ok(!place(city, 20, 30).ok, "no road along the lot");
  const before = city.funds;
  const result = place(city, 20, 12);
  ok(result.ok && result.applied.length === 9, "placed with the centre on row 12 (road along row 10)");
  ok(before - city.funds === COST.tierpark, `cost ${COST.tierpark}`);
  ok(city.services[at(city, 20, 12)] === ServiceKind.Tierpark, "centre is the Tierpark cell");
  let parts = 0;
  for (let y = 11; y <= 13; y += 1) for (let x = 19; x <= 21; x += 1) if (city.services[at(city, x, y)] === ServiceKind.TierparkPart) parts += 1;
  ok(parts === 8, "eight part cells");
  ok(isBigTierpark(city, at(city, 20, 12)), "recognised as the large lot");
  ok(tierparkAnchorOf(city, at(city, 19, 11)) === at(city, 20, 12), "a corner cell finds its Tierpark");
  const side = tierparkRoadSide(city, at(city, 20, 12));
  ok(side && side.dy === -1 && side.dx === 0, "the road is on the north side");
  ok(!place(city, 8, 12).ok, "only one Erlebnispark per city");
}
{
  const city = town();
  ok(!place(city, 0, 12).ok && !place(city, 31, 0).ok, "not at the map edge");
  city.zones[at(city, 21, 13)] = Zone.Residential;
  ok(!place(city, 20, 12).ok, "a zone cell inside the lot blocks it");
  city.zones[at(city, 21, 13)] = Zone.None;
  city.services[at(city, 19, 11)] = ServiceKind.Lamp;
  ok(!place(city, 20, 12).ok, "a lamp inside the lot blocks it");
  city.services[at(city, 19, 11)] = ServiceKind.None;
  const poor = town();
  poor.funds = 100;
  ok(!place(poor, 20, 12).ok && poor.services[at(poor, 20, 12)] === ServiceKind.None, "not enough money places nothing");
  ok(!applyCommand(city, { type: "service", index: at(city, 20, 12), kind: ServiceKind.TierparkPart }).ok, "a lot cell cannot be built on its own");
  ok(parseCommand({ type: "service", index: at(city, 20, 12), kind: ServiceKind.TierparkPart }) !== null, "parse accepts the shape (validation is in canPlace)");
}

// 2. Roads, buildings and lines cannot cover the lot; removal takes the whole lot, refund once.
{
  const city = town();
  ok(place(city, 20, 12).ok, "placed");
  ok(!applyCommand(city, { type: "road", cells: [at(city, 21, 13)] }).ok, "no road over a lot cell");
  ok(!applyCommand(city, { type: "zone", zone: Zone.Residential, cells: [at(city, 19, 13)] }).ok, "no zone over a lot cell");
  ok(!applyCommand(city, { type: "line", cells: [at(city, 19, 12)] }).ok, "no power line over a lot cell");
  const before = city.funds;
  const result = applyCommand(city, { type: "bulldoze", cells: [at(city, 21, 13)] });
  ok(result.ok && result.applied.length === 9, "removing a corner removes the whole lot");
  ok(city.funds - before === Math.floor(COST.tierpark / 5), "refund once, not nine times");
  let left = 0;
  for (let y = 11; y <= 13; y += 1) for (let x = 19; x <= 21; x += 1) if (city.services[at(city, x, y)] !== ServiceKind.None) left += 1;
  ok(left === 0, "nothing of the lot remains");
  ok(city.roads[at(city, 20, 10)] !== 0, "the road next to it stays");
  ok(place(city, 14, 12).ok, "a new one can be built elsewhere");
  const again = applyCommand(city, { type: "bulldoze", cells: [at(city, 14, 12), at(city, 13, 11), at(city, 15, 13)] });
  ok(again.ok && city.services[at(city, 13, 11)] === ServiceKind.None, "dragging over several lot cells works");
}

// 3. Save round trip keeps the lot; upkeep counts once; simulation runs.
{
  const city = town();
  ok(place(city, 20, 12).ok, "placed");
  const save = cityToSave(city, "lot");
  const loaded = saveToCity(JSON.parse(JSON.stringify(save)));
  ok(loaded !== null, "save loads");
  ok(isBigTierpark(loaded!, at(loaded!, 20, 12)), "lot survives the round trip");
  ok(loaded!.services.every((kind, index) => kind === city.services[index]), "service layer identical");
  for (let k = 0; k < 5; k += 1) stepSimulation(loaded!);
  ok(isBigTierpark(loaded!, at(loaded!, 20, 12)), "lot survives simulation steps");
}

// 4. Old saves: a one-cell park grows when the 3×3 area is free, never touching other buildings.
{
  const old = town();
  old.services[at(old, 20, 11)] = ServiceKind.Tierpark;
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(old, "old"))))!;
  const centers: number[] = [];
  loaded.services.forEach((kind, index) => { if (kind === ServiceKind.Tierpark) centers.push(index); });
  ok(centers.length === 1 && isBigTierpark(loaded, centers[0]), "old one-cell park upgraded to the large lot");
  const cells = tierparkCells(loaded, centers[0])!;
  ok(cells.includes(at(loaded, 20, 11)), "the new lot still covers the old gate cell");
  ok(cells.every((cell) => loaded.roads[cell] === 0), "no road was covered");
  ok(loaded.roads[at(loaded, 20, 10)] !== 0 && loaded.roads[at(loaded, 19, 10)] !== 0, "roads untouched");
}
{
  // Boxed in by houses and the road: stays a one-cell park, every building stays.
  const old = town();
  old.services[at(old, 20, 11)] = ServiceKind.Tierpark;
  let houses = 0;
  for (let y = 11; y <= 13; y += 1) {
    for (let x = 18; x <= 22; x += 1) {
      if (x === 20 && y === 11) continue;
      const i = at(old, x, y);
      if (old.roads[i] !== 0) continue;
      old.zones[i] = Zone.Residential;
      old.levels[i] = 2;
      houses += 1;
    }
  }
  for (let y = 9; y <= 13; y += 1) for (const x of [17, 23]) { old.zones[at(old, x, y)] = Zone.Residential; old.levels[at(old, x, y)] = 1; houses += 1; }
  for (let x = 17; x <= 23; x += 1) { old.zones[at(old, x, 14)] = Zone.Commercial; old.levels[at(old, x, 14)] = 1; houses += 1; }
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(old, "old-blocked"))))!;
  ok(loaded.services[at(loaded, 20, 11)] === ServiceKind.Tierpark, "blocked park keeps its cell");
  ok(!isBigTierpark(loaded, at(loaded, 20, 11)), "blocked park stays one cell");
  let kept = 0;
  loaded.levels.forEach((level, index) => { if (level > 0) kept += 1; });
  ok(kept === houses, `all ${houses} buildings are kept (${kept})`);
  ok(loaded.services.filter((kind) => kind === ServiceKind.TierparkPart).length === 0, "no part cells were invented");
  // Bulldozing a one-cell park still works.
  ok(applyCommand(loaded, { type: "bulldoze", cells: [at(loaded, 20, 11)] }).ok && loaded.services[at(loaded, 20, 11)] === ServiceKind.None, "one-cell park can be removed");
}
{
  // Upgrade picks a lot that does not cover a house even when the centred lot would.
  const old = town();
  old.services[at(old, 20, 11)] = ServiceKind.Tierpark;
  old.zones[at(old, 19, 12)] = Zone.Residential;
  old.levels[at(old, 19, 12)] = 3;
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(old, "old-shifted"))))!;
  ok(loaded.levels[at(loaded, 19, 12)] === 3 && loaded.zones[at(loaded, 19, 12)] === Zone.Residential, "the house next to the old gate is kept");
  const center = loaded.services.findIndex((kind) => kind === ServiceKind.Tierpark);
  ok(isBigTierpark(loaded, center) && !tierparkCells(loaded, center)!.includes(at(loaded, 19, 12)), "the lot shifted to avoid the house");
}

console.log(`tierpark-lot-tests: ${checks} checks ok`);
