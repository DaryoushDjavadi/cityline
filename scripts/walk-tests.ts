/**
 * Zu Fuß (shared/src/walk.ts): what a person can walk through in the city and in the Erlebnispark.
 *   npx tsx scripts/walk-tests.ts
 */
import {
  GRID_SIZE, CELL_SIZE, ServiceKind, Zone, TILE, applyCommand, cellIndex, cellToWorld, worldToCell, cityBlocked, cityGroundY, cityStart, cityTreeAt, createCity, ensureProgress, isWater, occupancy, parkBlocked, parkStart, parkIndex, rideRefs, stepZoo,
  WALK_RADIUS, PARK_HALF_WORLD, boardTile, cityStreetStart, isRoad, zooOf, type CityState, type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}

// ---- city: roads are free, houses, services, water, trees and the map edge are not
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 1842, biome: "temperate", water: 40, lakes: 30, forest: 70, rivers: 20 });
  ensureProgress(city);
  city.funds = 500_000;
  // find a dry 12 × 3 strip of plain land for the street
  let spot: { x: number; y: number } | null = null;
  for (let y = 4; y < GRID_SIZE - 8 && !spot; y += 1) {
    for (let x = 4; x < GRID_SIZE - 16 && !spot; x += 1) {
      let free = true;
      for (let dy = 0; dy < 4 && free; dy += 1) for (let dx = 0; dx < 12 && free; dx += 1) if (city.terrain[cellIndex(city, x + dx, y + dy)] !== 0) free = false;
      if (free) spot = { x, y };
    }
  }
  ok(!!spot, "dry land for the street");
  const { x, y } = spot!;
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 12 }, (_, k) => cellIndex(city, x + k, y + 1)) }).ok, "road");
  for (let k = 0; k < 12; k += 1) { const i = cellIndex(city, x + k, y + 2); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  const road = cellToWorld(city, x + 5, y + 1);
  const house = cellToWorld(city, x + 5, y + 2);
  ok(!cityBlocked(city, road.x, road.z), "the road is free");
  ok(cityBlocked(city, house.x, house.z), "a house blocks");
  ok(cityBlocked(city, -GRID_SIZE * CELL_SIZE / 2 - 1, 0), "off the map is blocked");
  ok(cityBlocked(city, GRID_SIZE * CELL_SIZE / 2 + 5, 5), "off the map (east) is blocked");
  // water
  let water = -1;
  for (let i = 0; i < city.terrain.length && water < 0; i += 1) if (isWater(city, i) && !city.roads[i]) water = i;
  ok(water >= 0, "the map has water");
  const w = cellToWorld(city, water % GRID_SIZE, Math.floor(water / GRID_SIZE));
  ok(cityBlocked(city, w.x, w.z), "water blocks (no walking on the sea)");
  // services
  const clinicCell = cellIndex(city, x + 10, y);
  ok(applyCommand(city, { type: "service", index: clinicCell, kind: ServiceKind.Clinic }).ok, "clinic");
  const c = cellToWorld(city, x + 10, y);
  ok(cityBlocked(city, c.x, c.z), "a service building blocks");
  // trees: a tree on a free land cell blocks at its trunk but not far from it
  let tree: { x: number; z: number } | null = null;
  for (let ty = 0; ty < GRID_SIZE && !tree; ty += 1) for (let tx = 0; tx < GRID_SIZE && !tree; tx += 1) tree = cityTreeAt(city, tx, ty);
  ok(!!tree, "the forest has trees");
  ok(cityBlocked(city, tree!.x, tree!.z), "a tree trunk blocks");
  // ground height
  for (const [gx, gz] of [[0, 0], [30, -40], [road.x, road.z], [-200, 100]] as const) ok(Number.isFinite(cityGroundY(city, gx, gz)), `ground height at ${gx},${gz}`);
  const a = cityGroundY(city, road.x, road.z);
  const b = cityGroundY(city, road.x + 0.5, road.z);
  ok(Math.abs(a - b) < 0.6, "ground height changes smoothly");
  // start spot
  const start = cityStart(city, house.x, house.z);
  ok(!!start && !cityBlocked(city, start.x, start.z, WALK_RADIUS * 1.6), "a start spot beside a building is free");
  const street = cityStreetStart(city, house.x, house.z);
  ok(!!street, "a street start exists beside the houses");
  const sc = worldToCell(city, street!.x, street!.z)!;
  ok(isRoad(city, cellIndex(city, sc.x, sc.y)), "the street start is on a road");
  ok(!cityBlocked(city, street!.x, street!.z, WALK_RADIUS * 1.6), "the street start is free of obstacles (not inside a building)");
  const ahead = worldToCell(city, street!.x - Math.sin(street!.yaw) * CELL_SIZE, street!.z - Math.cos(street!.yaw) * CELL_SIZE);
  ok(!!ahead && isRoad(city, cellIndex(city, ahead.x, ahead.y)), "the start looks along the street (road ahead)");
  const onWater = cityStart(city, w.x, w.z);
  ok(!onWater || !cityBlocked(city, onWater.x, onWater.z), "start spot from the water is on land");
}

// ---- park: habitat fences, stands, objects, coaster posts, the edge
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 7, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  ensureProgress(city);
  const run = (op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, k) => cellIndex(city, k + 2, 10)) }).ok, "road");
  for (let k = 2; k < 14; k += 1) { const i = cellIndex(city, k, 12); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 20, 12), kind: ServiceKind.Tierpark }).ok, "Tierpark");
  const line = (x0: number, y0: number, x1: number, y1: number) => { const o: number[] = []; for (let yy = y0; yy <= y1; yy += 1) for (let xx = x0; xx <= x1; xx += 1) o.push(parkIndex(xx, yy)); return o; };
  ok(run({ op: "pbuild", kind: "path", cells: line(20, 4, 20, 39) }).ok, "path");
  ok(run({ op: "pbuild", kind: "path", cells: line(8, 8, 32, 8) }).ok, "cross path");
  ok(run({ op: "pbuild", kind: "savanne", cells: [parkIndex(21, 27)] }).ok, "habitat");
  ok(run({ op: "pbuild", kind: "food", cells: [parkIndex(19, 20)] }).ok, "stand");
  ok(run({ op: "pbuild", kind: "bench", cells: [parkIndex(19, 24)] }).ok, "bench");
  ok(run({ op: "pbuild", kind: "tree", cells: [parkIndex(19, 30)] }).ok, "tree");
  ok(run({ op: "pbuild", kind: "flowers", cells: [parkIndex(19, 33)] }).ok, "flowers");
  for (let k = 0; k < 6; k += 1) { city.tick += 1; stepZoo(city); }
  const z = zooOf(city)!;
  const grid = occupancy(z.park!, z.habitats, rideRefs(z.coasters));
  const at = (tx: number, ty: number) => ({ x: (tx + 0.5) * 2 - PARK_HALF_WORLD, z: (ty + 0.5) * 2 - PARK_HALF_WORLD });
  const blocked = (tx: number, ty: number, posts: { x: number; z: number }[] = []) => parkBlocked(grid, posts, at(tx, ty).x, at(tx, ty).z);
  ok(!blocked(20, 15), "the path is free");
  ok(blocked(23, 29), "inside a habitat is blocked (fence)");
  ok(blocked(19, 33), "flower beds are not walkable");
  ok(blocked(19, 20), "a stand blocks");
  ok(blocked(19, 24), "a bench blocks");
  ok(blocked(19, 30), "a tree blocks");
  ok(blocked(15, 15), "open grass is blocked");
  // the habitat edge: a person at a path next to the habitat stands at least their radius away from its tiles
  const habEdge = at(21, 27);
  ok(parkBlocked(grid, [], habEdge.x - WALK_RADIUS * 0.5, habEdge.z), "close to the habitat edge is blocked (radius counts)");
  ok(parkBlocked(grid, [], -PARK_HALF_WORLD + 0.1, 0) && parkBlocked(grid, [], 0, PARK_HALF_WORLD - 0.1), "the park edge blocks");
  ok(parkBlocked(grid, [], PARK_HALF_WORLD + 4, 0), "outside the park blocks");
  const p = at(20, 15);
  ok(parkBlocked(grid, [{ x: p.x + 0.1, z: p.z }], p.x, p.z), "a coaster support post blocks");
  ok(!parkBlocked(grid, [{ x: p.x + 5, z: p.z }], p.x, p.z), "a far post does not");
  // Start from grass or flowers lands on a path, never on the meadow.
  const fromGrass = parkStart(grid, [], at(15, 15).x, at(15, 15).z);
  ok(!!fromGrass, "parkStart finds a path from the grass");
  const startTile = (wx: number, wz: number) => {
    const tx = Math.floor((wx + PARK_HALF_WORLD) / 2);
    const ty = Math.floor((wz + PARK_HALF_WORLD) / 2);
    return ty * 40 + tx;
  };
  ok(!parkBlocked(grid, [], fromGrass!.x, fromGrass!.z, WALK_RADIUS * 1.2), "the start is standable");
  ok(grid[startTile(fromGrass!.x, fromGrass!.z)] === TILE.path || grid[startTile(fromGrass!.x, fromGrass!.z)] === TILE.entrance, "the start is on a path or the gate");
  const fromFlowers = parkStart(grid, [], at(19, 33).x, at(19, 33).z);
  ok(!!fromFlowers && grid[startTile(fromFlowers.x, fromFlowers.z)] === TILE.path, "from a flower bed the start is a path");
  // Edge of the path: the centre is free, a step onto the grass is not; sliding along the edge stays on the path.
  ok(!blocked(20, 15), "path centre is free");
  ok(parkBlocked(grid, [], p.x - 1.3, p.z), "a step onto the grass beside the path is blocked");
  ok(!parkBlocked(grid, [], p.x, p.z - 0.4), "staying along the path (slide) is free");
  // A queue line that occupancy marks as path is walkable.
  const q = parkIndex(21, 15);
  ok(grid[q] === TILE.grass, "a neighbouring tile starts as grass");
  const queued = grid.slice();
  queued[q] = TILE.path;
  ok(!parkBlocked(queued, [], at(21, 15).x, at(21, 15).z), "a queue line that counts as path is walkable");
  // The notice board: its tile is reserved (nothing can be built there, clearing leaves it alone).
  const board = boardTile(z.park!);
  ok(board >= 0, "the board has a tile");
  ok(grid[board] === TILE.board, "the board tile is reserved in the occupancy grid");
  ok(parkBlocked(grid, [], at(board % 40, Math.floor(board / 40)).x, at(board % 40, Math.floor(board / 40)).z), "the board blocks walking");
  const before = city.funds;
  for (const kind of ["path", "toilet", "tree", "flowers", "bench"] as const) {
    const r = run({ op: "pbuild", kind, cells: [board] });
    ok(!r.ok, `building ${kind} on the board tile is refused`);
  }
  ok(city.funds === before, "refused builds cost nothing");
  const cleared = run({ op: "pclear", cells: [board] });
  ok(!cleared.ok, "clearing the board tile does nothing");
  ok(occupancy(zooOf(city)!.park!, zooOf(city)!.habitats, [])[board] === TILE.board, "the board survives clearing");
  void TILE;
}

console.log(`walk-tests: ${checks} checks ok`);
