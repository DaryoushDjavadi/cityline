/** What runs with every step of the city must stay quick and exact. npx tsx scripts/step-speed-tests.ts */
import assert from "node:assert/strict";
import { ROAD_FLAG, cellsWith, climateAt, computeTraffic, createCity, filledCells, layerHash, packCells, sameBytes, streetActivityAt, unpackCells } from "../shared/src/index.ts";

// Every single changed cell is noticed, also in the odd rest and in layers that start anywhere in memory
for (const [length, from] of [[16, 0], [19, 0], [19, 1], [3, 0], [0, 0]] as const) {
  const a = new Uint8Array(new ArrayBuffer(32), from, length).map((_, i) => i * 7);
  const b = new Uint8Array(new ArrayBuffer(32), from, length);
  b.set(a);
  assert.ok(sameBytes(a, b));
  for (let i = 0; i < length; i += 1) {
    const hash = layerHash(b);
    b[i]! ^= 1;
    assert.ok(!sameBytes(a, b), `cell ${i} of ${length} from ${from}`);
    assert.notEqual(layerHash(b), hash);
    b[i]! ^= 1;
    assert.equal(layerHash(b), hash);
  }
}
assert.ok(!sameBytes(new Uint8Array(4), new Uint8Array(5)));
const posts = new Uint16Array(7);
const empty = layerHash(posts);
posts[6] = 300;
assert.notEqual(layerHash(posts), empty);
assert.deepEqual(filledCells(Uint8Array.of(0, 3, 0, 1)), [1, 3]);

// Traffic: the quick sums equal a plain count of everything within six cells
const city = createCity(64, 64, 7);
for (let i = 0; i < city.levels.length; i += 1) {
  if (i % 64 % 9 === 0 || i % 7 === 0) city.roads[i] = ROAD_FLAG;
  else if (i % 5 < 2) city.levels[i] = 1 + (i % 4);
}
city.tick = 300;
const { load } = computeTraffic(city);
const busy = 0.28 + streetActivityAt(climateAt(city.tick).hour) * 1.05;
for (const road of cellsWith(city.roads, ROAD_FLAG)) {
  const x = road % 64;
  const y = Math.floor(road / 64);
  let weight = 0;
  for (let ny = Math.max(0, y - 6); ny < Math.min(64, y + 6); ny += 1) for (let nx = Math.max(0, x - 6); nx < Math.min(64, x + 6); nx += 1) weight += city.levels[ny * 64 + nx]!;
  assert.equal(load[road], Math.min(255, Math.round(weight * busy)));
}

// The map arrives unharmed, and an unchanged monorail keeps its array (its network is remembered by it)
const other = createCity(64, 64, 9);
unpackCells(other, packCells(city));
for (const layer of ["roads", "zones", "levels", "utility", "services", "budget", "skills", "terrain", "sculpt", "rail", "posts"] as const) assert.deepEqual(other[layer], city[layer], layer);
const rail = other.rail;
unpackCells(other, packCells(city));
assert.equal(other.rail, rail);

console.log("step-speed-tests: ok");
