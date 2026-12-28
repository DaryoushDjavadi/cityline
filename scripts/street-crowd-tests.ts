/** Passers-by around the camera: always on the pavement, never on the lanes, gone when their street is torn down. */
import { greenKind } from "../client/src/render/cityGreens.ts";
import { StreetCrowd } from "../client/src/render/streetCrowd.ts";
import { ServiceKind, Zone, cellToWorld, createCity, isRoad, worldToCell } from "../shared/src/index.ts";

let failed = 0;
const check = (name: string, fine: boolean): void => {
  if (!fine) failed += 1;
  console.log(`${fine ? "ok " : "FEHLER"} ${name}`);
};

const city = createCity(48, 48);
city.terrain.fill(0);
city.sculpt.fill(1);
city.zones.fill(Zone.None);
city.services.fill(ServiceKind.None);
city.levels.fill(0);
city.roads.fill(0);
const at = (x: number, y: number): number => y * city.width + x;
const roads = new Set<number>();
for (let k = 16; k <= 32; k += 1) for (const [x, y] of [[k, 16], [k, 24], [k, 32], [16, k], [24, k], [32, k]] as const) roads.add(at(x, y));
const links = (cell: number): number[] => [cell + 1, cell - 1, cell + city.width, cell - city.width].filter((n) => roads.has(cell) && roads.has(n));
for (const cell of roads) city.roads[cell] = 16 | (links(cell).length & 15);
for (const cell of roads) for (const next of [cell + 1, cell - 1, cell + city.width, cell - city.width]) if (!roads.has(next)) { city.zones[next] = next % 3 ? Zone.Residential : Zone.Commercial; city.levels[next] = 3; }

const crowd = new StreetCrowd();
crowd.plan(city, "1");
const focus = cellToWorld(city, 24, 24);
let onLane = 0;
let offRoad = 0;
let seen = 0;
let farthest = 0;
for (let step = 0; step < 2400; step += 1) {
  crowd.update(1 / 20, focus, 85, 1, 60, false, links);
  for (const one of crowd.people) {
    const cell = worldToCell(city, one.x, one.z);
    if (!cell || !isRoad(city, at(cell.x, cell.y))) {
      // The outer one of a couple may brush the grass, not more
      const close = [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].some(([dx, dz]) => {
        const beside = worldToCell(city, one.x + dx!, one.z + dz!);
        return beside && isRoad(city, at(beside.x, beside.y));
      });
      if (!close) offRoad += 1;
      continue;
    }
    const mid = cellToWorld(city, cell.x, cell.y);
    const next = links(at(cell.x, cell.y));
    seen += 1;
    farthest = Math.max(farthest, one.dist);
    // Straight piece of road: at least 3.2 m from the centre line
    const alongX = next.length === 2 && Math.abs(next[0]! - next[1]!) === 2;
    const alongZ = next.length === 2 && Math.abs(next[0]! - next[1]!) === city.width * 2;
    if ((alongX && Math.abs(one.z - mid.z) < 3.2) || (alongZ && Math.abs(one.x - mid.x) < 3.2)) onLane += 1;
  }
}
check(`Leute unterwegs (${crowd.people.length})`, crowd.people.length >= 20 && crowd.people.length <= 62);
check(`niemand auf der Fahrbahn (${onLane}/${seen})`, onLane === 0);
check(`niemand abseits der Straße (${offRoad})`, offRoad === 0);
check(`sie kommen voran (${farthest.toFixed(0)} m)`, farthest > 60);
check("Cafés vor Läden", crowd.tables.length > 0);
city.roads.fill(0);
crowd.plan(city, "2");
for (let step = 0; step < 60; step += 1) crowd.update(1 / 20, focus, 85, 1, 60, false, () => []);
check("Straße weg, Leute weg", crowd.people.length === 0);

const meadow = at(20, 20);
check("keine Gärten weit weg von Häusern", greenKind(city, at(5, 5)) === -1);
city.zones[meadow] = Zone.Residential;
check("kein Garten auf einem Bauplatz", greenKind(city, meadow) === -1);
if (failed) process.exit(1);
console.log("ALLES BESTANDEN");
