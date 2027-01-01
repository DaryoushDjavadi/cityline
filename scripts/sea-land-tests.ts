/** Filling up the open sea with terrain brushes: real land, no limit but the map, nothing beside it moves. npx tsx scripts/sea-land-tests.ts */
import {
  applyCommand, canPlace, cellIndex, cityToSave, createCity, isWater, liveSubVertexHeight, oceanMask, parseCommand, saveToCity, type CityState, type Command,
} from "../shared/src/index.ts";

let checks = 0;
const ok = (yes: unknown, what: string): void => {
  checks += 1;
  if (!yes) throw new Error(what);
};
const heights = (city: CityState): Float64Array => {
  const cols = city.width * 2 + 1;
  return Float64Array.from({ length: cols * (city.height * 2 + 1) }, (_, i) => liveSubVertexHeight(city, i % cols, Math.floor(i / cols)));
};
/** With a road on the next field a house fits on it. */
const buildable = (city: CityState, spot: number): boolean => {
  const copy = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Probe"))))!;
  copy.funds = 1e6;
  return applyCommand(copy, { type: "road", cells: [spot + 1] }).ok && canPlace(copy, spot, "build") && canPlace(copy, spot, "road");
};
let slowest = 0;
for (const gen of [{ biome: "temperate", seed: 5 }, { v: 2, biome: "tropical", seed: 9 }, { v: 3, biome: "alpine", seed: 77 }] as const) {
  const city = createCity(undefined, undefined, gen);
  const cols = city.width * 2 + 1;
  const name = `${gen.biome} ${"v" in gen ? gen.v : 1}`;
  const stroke = (tx: number, tz: number, mode: string, radius: number): boolean => {
    const from = performance.now();
    const res = applyCommand(city, parseCommand({ type: "terraform", tx, tz, radius, mode, strength: 1, ...(mode === "flatten" ? { targetY: 2 } : {}) } as Command)!);
    slowest = Math.max(slowest, performance.now() - from);
    return res.ok;
  };
  const sea = oceanMask(city).slice();
  // Open sea far from land, water right at the shore, and the last rows of the map
  const far: number[] = [];
  const near: number[] = [];
  for (let y = 4; y < city.height - 4; y += 1) {
    for (let x = 4; x < city.width - 4; x += 1) {
      const i = cellIndex(city, x, y);
      if (!sea[i]) continue;
      let land = false;
      for (let dy = -4; dy <= 4 && !land; dy += 1) for (let dx = -4; dx <= 4; dx += 1) if (!isWater(city, i + dy * city.width + dx)) { land = true; break; }
      if (!land) far.push(i);
      else if (!isWater(city, i + 1) || !isWater(city, i - 1)) near.push(i);
    }
  }
  const before = heights(city);
  for (const [spot, mode, radius] of [[far[5]!, "raise", 2.2], [far[far.length >> 1]!, "peak", 11], [far.at(-7)!, "flatten", 3.5], [near[3]!, "raise", 3.5], [near[near.length >> 1]!, "ridge", 2.2]] as const) {
    const x = spot % city.width;
    const y = Math.floor(spot / city.width);
    for (let k = 0; k < 6; k += 1) stroke(x + 0.5, y + 0.5, mode, radius);
    ok(!isWater(city, spot), `${name}: ${mode} makes land at ${x},${y}`);
    ok(buildable(city, spot), `${name}: the new land can be built on`);
    const after = heights(city);
    for (let i = 0; i < after.length; i += 1) {
      const d = Math.hypot((i % cols) / 2 - x - 0.5, Math.floor(i / cols) / 2 - y - 0.5);
      if (d > radius + 3 && Math.abs(after[i]! - before[i]!) > 0.16 ) throw new Error(`${name}: ${mode} moved ground ${d.toFixed(1)} fields away from ${before[i]} to ${after[i]}`);
      before[i] = after[i]!;
    }
    checks += 1;
  }
  const edge = cellIndex(city, 2, 2);
  for (let k = 0; k < 4; k += 1) stroke(2.5, 2.5, "raise", 2.2);
  ok(!isWater(city, edge), `${name}: land right up to the edge of the map`);
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))))!;
  ok(!isWater(loaded, edge) && heights(loaded).every((h, i) => Math.abs(h - heightsNow(i)) < 0.06), `${name}: survives saving`);
  function heightsNow(i: number): number { return liveSubVertexHeight(city, i % cols, Math.floor(i / cols)); }
  // Dug away it is sea again
  const spot = far[5]!;
  for (let k = 0; k < 40 && !isWater(city, spot); k += 1) stroke((spot % city.width) + 0.5, Math.floor(spot / city.width) + 0.5, "lower", 3.5);
  ok(isWater(city, spot) && city.sculpt[spot] === 0, `${name}: dug away it becomes water again`);
}
ok(slowest < 250, `a stroke stays quick (${Math.round(slowest)} ms)`);
console.log(`sea-land-tests: ${checks} checks ok, slowest stroke ${Math.round(slowest)} ms`);
