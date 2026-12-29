/** The coast plan: same for everybody, rocks only at sea and off the surf, arches open for boats, rivers run to the sea. */
import { cellIndex, createCity, findSurfSpots, isBeach, isWater, oceanMask, worldToCell, type CityState } from "../shared/src/index.ts";
import { ARCH_LEG, coastPlan, northness, rockAt } from "../client/src/render/coastPlan.ts";
import { openSea, paintCurrents } from "../client/src/render/currents.ts";

let n = 0;
const fails: string[] = [];
const ok = (yes: boolean, what: string): void => { n += 1; if (!yes) fails.push(what); };
const make = (seed: number, biome: string): CityState => createCity(undefined, undefined, { seed, biome } as never);

for (const [seed, biome] of [[3, "temperate"], [11, "tropical"], [77, "archipelago"], [5, "alpine"]] as const) {
  const city = make(seed, biome);
  const plan = coastPlan(city);
  const name = `${biome} ${seed}`;
  ok(JSON.stringify(plan.spots) === JSON.stringify(coastPlan(make(seed, biome)).spots), `${name}: two players see different rocks`);
  ok(coastPlan(city) === plan, `${name}: worked out twice for the same coast`);
  const sea = oceanMask(city);
  const breaks = findSurfSpots(city);
  for (const spot of plan.spots) {
    const wet = ["needle", "stack", "arch", "grotto", "boulders"].includes(spot.kind);
    ok(wet ? sea[spot.cell] === 1 : isBeach(city, spot.cell), `${name}: ${spot.kind} on the wrong ground`);
    if (wet || spot.kind === "cliff") ok(breaks.every((b) => Math.hypot(b.originX - spot.x, b.originZ - spot.z) > b.zoneLength * 0.5), `${name}: ${spot.kind} in the surf`);
    if (spot.kind === "needle" || spot.kind === "stack") ok(rockAt(city, spot.x, spot.z, 0), `${name}: a boat drives through a ${spot.kind}`);
    if (spot.kind === "arch" || spot.kind === "grotto") {
      for (let d = -14; d <= 14; d += 1) ok(!rockAt(city, spot.x + Math.sin(spot.yaw) * d, spot.z + Math.cos(spot.yaw) * d, 3.2), `${name}: gate of the ${spot.kind} shut at ${d}`);
      ok(rockAt(city, spot.x + Math.cos(spot.yaw) * ARCH_LEG * spot.size, spot.z - Math.sin(spot.yaw) * ARCH_LEG * spot.size, 0), `${name}: foot of the ${spot.kind} is air`);
    }
  }
  const mean = (kind: string): number => { const list = plan.spots.filter((s) => s.kind === kind); return list.reduce((sum, s) => sum + s.north, 0) / Math.max(1, list.length); };
  if (plan.spots.filter((s) => s.kind === "towels").length > 5) ok(mean("cliff") > mean("towels"), `${name}: cliffs in the south, towels in the north`);
  // Building on the beach frees nothing else
  const taken = plan.spots.find((s) => s.kind === "finds")!;
  city.terrain[taken.cell] = 0;
  const after = coastPlan(city);
  ok(after !== plan && Math.abs(after.spots.length - plan.spots.length) < 12, `${name}: one house changes the whole coast (${plan.spots.length} → ${after.spots.length})`);
  // Current
  const size = city.width;
  const data = new Uint8Array(size * size * 4);
  paintCurrents(city, data, size);
  const open = openSea(city);
  let runs = 0;
  let right = 0;
  for (let i = 0; i < size * size; i += 1) {
    if (!isWater(city, i) || !sea[i] || open[i]! > 0.05) continue;
    const vx = (data[i * 4 + 2]! - 127.5) / 127;
    const vy = (data[i * 4 + 3]! - 127.5) / 127;
    if (Math.hypot(vx, vy) < 0.5) continue;
    runs += 1;
    let [x, y] = [(i % size) + 0.5, Math.floor(i / size) + 0.5];
    for (let k = 0; k < 400; k += 1) {
      const c = cellIndex(city, Math.floor(x), Math.floor(y));
      if (open[c]! > 0.4) { right += 1; break; }
      x += ((data[c * 4 + 2]! - 127.5) / 127) * 0.5;
      y += ((data[c * 4 + 3]! - 127.5) / 127) * 0.5;
    }
  }
  if (runs > 20) ok(right / runs > 0.75, `${name}: only ${right} of ${runs} river cells reach the sea`);
}
ok(northness(-600, 640) > 0.95 && northness(600, 640) < 0.05, "north and south mixed up");
ok(worldToCell(make(3, "temperate"), 0, 0) !== null, "map");
if (fails.length > 0) { console.error([...new Set(fails)].slice(0, 20).join("\n")); process.exit(1); }
console.log(`coast-tests: ${n} ok`);
