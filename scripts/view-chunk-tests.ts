/** 16×16 view chunks: a single build dirties a halo, not 16 384 cells. npx tsx scripts/view-chunk-tests.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VIEW_CHUNK_TILES,
  applyCommand,
  cellIndex,
  changedEntries,
  chunkGridSize,
  copyStaticLayers,
  createCity,
  dirtyViewChunks,
  reshapedCells,
  viewChunkCells,
  viewChunkId,
} from "../shared/src/index.ts";

assert.equal(VIEW_CHUNK_TILES, 16);

const city = createCity(64, 64, 7);
const { chunksX, chunksY } = chunkGridSize(city);
assert.equal(chunksX, 4);
assert.equal(chunksY, 4);
assert.equal(viewChunkId(0, 0, chunksX), 0);
assert.equal(viewChunkId(16, 0, chunksX), 1);
assert.equal(viewChunkId(0, 16, chunksX), 4);

assert.equal(dirtyViewChunks(city, null), "all");
const snap0 = copyStaticLayers(city);
assert.deepEqual(dirtyViewChunks(city, snap0), []);

const t0 = performance.now();
for (let n = 0; n < 40; n += 1) dirtyViewChunks(city, snap0);
const idleMs = (performance.now() - t0) / 40;

city.funds = 200_000;
const x = 20;
const y = 20;
const road = [cellIndex(city, x, y)];
assert.equal(applyCommand(city, { type: "road", cells: road }).ok, true);
const afterRoad = dirtyViewChunks(city, snap0);
assert.notEqual(afterRoad, "all");
const ids = afterRoad as number[];
assert.ok(ids.length >= 1 && ids.length <= 9, `road dirties a few halo chunks, got ${ids.length}`);
assert.ok(ids.includes(viewChunkId(x, y, chunksX)));

const t1 = performance.now();
for (let n = 0; n < 40; n += 1) dirtyViewChunks(city, snap0);
const buildMs = (performance.now() - t1) / 40;

const snap1 = copyStaticLayers(city);
assert.deepEqual(dirtyViewChunks(city, snap1), []);

// A ramp, a turned house or reshaped ground is no map layer, but still only touches its own surroundings
const ramp = changedEntries(new Map([[5, "c"], [40, "r1"]]), new Map([[5, "c"], [40, "r2"], [cellIndex(city, 40, 40), "c"]]));
assert.deepEqual(ramp.sort((a, b) => a - b), [40, cellIndex(city, 40, 40)]);
assert.deepEqual(changedEntries(new Map([[7, "c"]]), new Map()), [7]);
assert.deepEqual(dirtyViewChunks(city, snap1, 2, [cellIndex(city, 40, 40)]), [viewChunkId(40, 40, chunksX)]);
assert.deepEqual([...reshapedCells(city, [{}], [{ [String(2 * 20 * (64 * 2 + 1) + 2 * 10)]: 1.5 }])], [cellIndex(city, 10, 20)]);
// Power arriving at empty ground or a road shows nowhere
const bare = city.zones.findIndex((zone, i) => zone === 0 && city.levels[i] === 0 && city.services[i] === 0);
city.utility[bare] ^= 1;
assert.deepEqual(dirtyViewChunks(city, snap1), []);
city.utility[bare] ^= 1;

const cells = viewChunkCells(city.width, city.height, [1], chunksX);
assert.equal(cells.length, VIEW_CHUNK_TILES * VIEW_CHUNK_TILES);
assert.ok(cells.includes(cellIndex(city, 16, 0)));
assert.ok(!cells.includes(cellIndex(city, 15, 0)));

const renderer = readFileSync("client/src/render/CityRenderer.ts", "utf8");
assert.match(renderer, /replayStaticCell/);
assert.match(renderer, /dirtyViewChunks\(city, this\.staticLayers, 2, alsoChanged\)/);
assert.match(renderer, /city\.revision/);
assert.match(renderer, /staticPartial/);
assert.match(renderer, /remapStaticSlot/);
assert.match(renderer, /viewChunkCells/);
assert.doesNotMatch(renderer, /city\.roads, city\.zones, city\.levels, city\.utility/);

console.log(
  `view-chunk-tests: ok (idle ${idleMs.toFixed(2)} ms, one road ${buildMs.toFixed(2)} ms, chunks ${ids.join(",")})`,
);
