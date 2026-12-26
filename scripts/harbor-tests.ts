import {
  applyCommand,
  BOAT_HULL,
  boatHullOnWater,
  canPlace,
  CELL_SIZE,
  cellIndex,
  createCity,
  harborBerthFor,
  harborLocalToWorld,
  HARBOR_MODEL_LAND_EDGE,
  HARBOR_PIER_TIP_ALONG,
  HARBOR_SEA_PUSH,
  isCoastalLand,
  isWater,
  oceanMask,
  ServiceKind,
  waterDir,
} from "../shared/src/index.ts";

let failures = 0;
function check(ok: boolean, message: string): void {
  if (ok) return;
  failures += 1;
  console.error(`FAIL ${message}`);
}

const SEEDS = [1842, 7, 99, 2024, 555, 31337, 1, 2, 3];

// 1) Roads may be built on every land-side neighbour of a harbor (directly adjacent).
let harbors = 0;
let landNeighbours = 0;
for (const seed of SEEDS) {
  const base = createCity(undefined, undefined, { seed, biome: "temperate", water: 42, lakes: 10, forest: 20, rivers: 10 });
  const ocean = oceanMask(base);
  for (let y = 1; y < base.height - 1; y += 1) {
    for (let x = 1; x < base.width - 1; x += 1) {
      const index = cellIndex(base, x, y);
      if (!isCoastalLand(base, index, ocean) || !canPlace(base, index, "service", { kind: ServiceKind.Harbor })) continue;
      // Clone base arrays instead of regenerating 128x128 terrain thousands of times
      const city = {
        ...base,
        funds: 2_000_000,
        roads: new Uint8Array(base.roads),
        zones: new Uint8Array(base.zones),
        levels: new Uint8Array(base.levels),
        utility: new Uint8Array(base.utility),
        services: new Uint8Array(base.services),
        lines: new Uint8Array(base.lines),
        pipes: new Uint8Array(base.pipes),
        budget: new Uint8Array(base.budget),
        skills: new Uint8Array(base.skills),
        terrain: new Uint8Array(base.terrain),
        sculpt: new Uint8Array(base.sculpt),
        rail: new Uint8Array(base.rail),
        posts: new Uint16Array(base.posts),
      };
      if (!applyCommand(city, { type: "service", index, kind: ServiceKind.Harbor }).ok) continue;
      if (city.services[index] !== ServiceKind.Harbor) continue;
      harbors += 1;
      const dir = waterDir(city, x, y);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        if (dx === dir.dx && dy === dir.dy) continue; // sea side
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        const ni = cellIndex(city, nx, ny);
        if (isWater(city, ni)) continue;
        landNeighbours += 1;
        check(canPlace(city, ni, "road"), `seed ${seed}: road blocked beside harbor (${x},${y}) at (${nx},${ny})`);
        check(applyCommand(city, { type: "road", cells: [ni] }).ok, `seed ${seed}: road command rejected beside harbor (${x},${y})`);
      }
    }
  }
}
check(harbors > 20 && landNeighbours > 20, `expected many harbors, got ${harbors}/${landNeighbours}`);

// 2) Harbor model: quay reaches the inland edge of its land cell, pier still over water.
const landEdge = HARBOR_MODEL_LAND_EDGE + HARBOR_SEA_PUSH;
check(landEdge <= -3 && landEdge >= -CELL_SIZE / 2, `harbor land edge ${landEdge.toFixed(2)} should sit near the inland edge (−5) of its cell`);
check(HARBOR_PIER_TIP_ALONG > CELL_SIZE / 2 + 4, `pier tip ${HARBOR_PIER_TIP_ALONG.toFixed(2)} should reach out over the water`);

// 3) Berths: alongside the pier, hull on water, stern off the shore.
let berths = 0;
for (const seed of SEEDS) {
  const city = createCity(undefined, undefined, { seed, biome: "temperate", water: 42, lakes: 10, forest: 20, rivers: 10 });
  city.funds = 2_000_000;
  let done = 0;
  for (let y = 1; y < city.height - 1 && done < 10; y += 1) {
    for (let x = 1; x < city.width - 1 && done < 10; x += 1) {
      const index = cellIndex(city, x, y);
      if (isWater(city, index) || !canPlace(city, index, "service", { kind: ServiceKind.Harbor })) continue;
      if (!applyCommand(city, { type: "service", index, kind: ServiceKind.Harbor }).ok) continue;
      if (city.services[index] !== ServiceKind.Harbor) continue;
      done += 1;
      for (const [kind, lane] of [["cargo", 0], ["cargo", 1], ["ferry", 0], ["fish", 0], ["fish", 1]] as const) {
        berths += 1;
        const berth = harborBerthFor(city, index, kind, lane);
        const w = harborLocalToWorld(city, index, berth.along, berth.side);
        check(boatHullOnWater(city, w.x, w.z, w.wx, w.wz, kind), `seed ${seed} harbor (${x},${y}) ${kind}${lane}: berth hull not on water`);
        const hull = BOAT_HULL[kind];
        const stern = berth.along - hull.length / 2;
        check(stern >= CELL_SIZE / 2, `seed ${seed} ${kind}: stern ${stern.toFixed(2)} crosses the shoreline`);
        // Beside the pier: not further out than a bit past the tip, and laterally next to the pier edge.
        check(berth.along <= HARBOR_PIER_TIP_ALONG + 6, `seed ${seed} ${kind}: berth ${berth.along.toFixed(2)} too far out (tip ${HARBOR_PIER_TIP_ALONG})`);
        check(Math.abs(berth.side) >= 5.1 + hull.beam / 2, `seed ${seed} ${kind}: berth side ${berth.side.toFixed(2)} clips the pier`);
        check(Math.abs(berth.side) <= 5.1 + hull.beam / 2 + 1.5, `seed ${seed} ${kind}: berth side ${berth.side.toFixed(2)} too far from the pier`);
      }
    }
  }
}

if (failures > 0) {
  console.error(`harbor-tests: ${failures} failures`);
  process.exit(1);
}
console.log(`harbor-tests ok: ${harbors} harbors, ${landNeighbours} land-side road neighbours, ${berths} berths`);
