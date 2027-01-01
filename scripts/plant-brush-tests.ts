/** Clearing brush (trees, rocks, shrubs), and streets on reshaped or snowed-in ground. */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { CELL_SIZE, isRoad, ServiceKind } from "../shared/src/index.ts";
import { parseCommand } from "../shared/src/protocol.ts";
import { cityToSave, saveToCity } from "../shared/src/save.ts";
import { isSkiLiftStationFree, orderSkiLiftStations, suggestSkiLiftPartner } from "../shared/src/ski.ts";
import { clearedCells, isCellCleared, sampleLiveTerrainHeight, subVertexSnow } from "../shared/src/terraforming.ts";
import { cityTreeAt } from "../shared/src/walk.ts";
import { roadCellCorners, roadSurfaceAt } from "../client/src/render/roadTiles.ts";

let checks = 0;
function ok(cond: boolean, label: string): void {
  if (!cond) throw new Error(`✗ ${label}`);
  checks += 1;
}

const city = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
const spots: { x: number; y: number }[] = [];
for (let y = 20; y < city.height - 20; y += 1) for (let x = 20; x < city.width - 20; x += 1) if (cityTreeAt(city, x, y)) spots.push({ x, y });
const { x: tx, y: ty } = spots[Math.floor(spots.length / 2)]!;
const tree = ty * city.width + tx;

// 1) Over the wire, as everybody in the room gets it
const brush = (mode: string) => parseCommand({ type: "terraform", tx: tx + 0.5, tz: ty + 0.5, radius: 2.2, mode, strength: 1 });
const clear = brush("clear");
const grow = brush("grow");
ok(clear !== null && grow !== null, "both plant brushes are allowed commands");
ok(brush("burn") === null, "unknown brushes are not");

// 2) Clearing takes the plants and leaves the ground alone
const at = { x: (tx + 0.5 - city.width / 2) * CELL_SIZE, z: (ty + 0.5 - city.height / 2) * CELL_SIZE };
const ground = sampleLiveTerrainHeight(city, at.x, at.z);
ok(!isCellCleared(city, tree), "nothing is cleared on a fresh island");
ok(applyCommand(city, clear!).ok, "clearing works");
ok(isCellCleared(city, tree) && cityTreeAt(city, tx, ty) === null, "the tree is gone, also for walking");
ok(Math.abs(sampleLiveTerrainHeight(city, at.x, at.z) - ground) < 1e-9, "the ground keeps its height");

// 3) It is saved, and older saves without the list still load
const kept = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))))!;
ok(JSON.stringify(clearedCells(kept)) === JSON.stringify(clearedCells(city)), "the cleared places survive saving and loading");
const old = JSON.parse(JSON.stringify(cityToSave(city, "Alt")));
delete old.meta.terrainDeltas?.c;
const loaded = saveToCity(old);
ok(loaded !== null && clearedCells(loaded).length === 0 && cityTreeAt(loaded, tx, ty) !== null, "an older save loads with all its trees");
for (const bad of [5, "%%%", "AAAA", {}]) {
  const odd = JSON.parse(JSON.stringify(cityToSave(city, "Kaputt")));
  odd.meta.terrainDeltas = { ...odd.meta.terrainDeltas, c: bad };
  ok(saveToCity(odd) !== null, "a broken list does not stop a city from loading");
}

// 4) And back
ok(applyCommand(city, grow!).ok && !isCellCleared(city, tree) && cityTreeAt(city, tx, ty) !== null, "the tree grows back");

// 5) A street on reshaped ground lies on top of it
const free = (x: number, y: number): boolean => applyCommand(structuredClone(city), { type: "road", cells: [y * city.width + x] }).ok;
const hill = spots.find(({ x, y }) => free(x, y))!;
const before = roadCellCorners(city, hill.x, hill.y)[0];
for (let i = 0; i < 4; i += 1) applyCommand(city, { type: "terraform", tx: hill.x + 0.5, tz: hill.y + 0.5, radius: 6, mode: "raise", strength: 1 });
const cell = hill.y * city.width + hill.x;
applyCommand(city, { type: "road", cells: [cell] });
ok(isRoad(city, cell), "the street stands");
const corners = roadCellCorners(city, hill.x, hill.y);
ok(corners[0] > before + 0.5, `the street rises with the ground (${(corners[0] - before).toFixed(2)} m)`);
const half = CELL_SIZE / 2 - 0.01;
for (const [dx, dz] of [[-half, -half], [half, -half], [half, half], [-half, half]] as const) {
  const wx = (hill.x + 0.5 - city.width / 2) * CELL_SIZE + dx;
  const wz = (hill.y + 0.5 - city.height / 2) * CELL_SIZE + dz;
  ok(roadSurfaceAt(corners, dx, dz) > sampleLiveTerrainHeight(city, wx, wz), "asphalt above the ground at every corner");
}

// 6) A street across a run is cleared of its snow, and gets it back when it is torn down
const town = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
const heightOf = (i: number): number => sampleLiveTerrainHeight(town, ((i % town.width) + 0.5 - town.width / 2) * CELL_SIZE, (Math.floor(i / town.width) + 0.5 - town.height / 2) * CELL_SIZE);
let top = -1;
for (let i = 0; i < town.terrain.length; i += 1) if (isSkiLiftStationFree(town, i) && (top < 0 || heightOf(i) > heightOf(top))) top = i;
const { valley, summit } = orderSkiLiftStations(town, top, suggestSkiLiftPartner(town, top)!);
ok(applyCommand(town, { type: "service", index: valley, kind: ServiceKind.SkiLift, summitCell: summit }).ok, "a lift with its run");
const snowOn = (i: number): number => {
  let sum = 0;
  for (let sy = 0; sy <= 2; sy += 1) for (let sx = 0; sx <= 2; sx += 1) sum += Math.abs(subVertexSnow(town, (i % town.width) * 2 + sx, Math.floor(i / town.width) * 2 + sy));
  return sum;
};
let crossed = -1;
for (let i = 0; i < town.terrain.length && crossed < 0; i += 1) {
  if (snowOn(i) < 2 || !applyCommand(structuredClone(town), { type: "road", cells: [i] }).ok) continue;
  crossed = i;
}
ok(crossed >= 0, "a place on the run where a street may stand");
const deep = snowOn(crossed);
applyCommand(town, { type: "road", cells: [crossed] });
ok(isRoad(town, crossed) && snowOn(crossed) === 0, `no snow on the street (${deep.toFixed(1)} before)`);
applyCommand(town, { type: "bulldoze", cells: [crossed] });
ok(snowOn(crossed) === deep, "without the street the run is whole again");

console.log(`✓ ${checks} Prüfungen für Roden und Straßen im Schnee bestanden`);
