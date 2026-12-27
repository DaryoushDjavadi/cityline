/** New islands (generator 2): same island from the same settings, room for a town, sea around, lifts, harbour and surf. npx tsx scripts/relief-tests.ts */
import {
  BIOMES, canPlaceHarbor, cellHeight, cityToSave, createCity, findSurfSpots, hasRelief, isSkiLiftStationFree, isWater, packCells,
  reliefPlan, saveToCity, snowLineOf, suggestSkiLiftPartner, townSpot, type MapGenOptions,
} from "../shared/src/index.ts";

let checks = 0;
const problems: string[] = [];
const ok = (yes: boolean, what: string): void => {
  checks += 1;
  if (!yes) problems.push(what);
};
const heights = (city: ReturnType<typeof createCity>): number[] =>
  Array.from({ length: city.width * city.height }, (_, i) => cellHeight(city, i % city.width, Math.floor(i / city.width)));

for (const biome of BIOMES) {
  for (const seed of [3, 77, 4242, 99999]) {
    const name = `${biome.id} ${seed}`;
    const opts: MapGenOptions = { v: 2, biome: biome.id, seed };
    const city = createCity(undefined, undefined, opts);
    const { width, height } = city;
    ok(hasRelief(city.gen), `${name}: not a new island`);
    const now = heights(city);
    ok(now.every(Number.isFinite), `${name}: broken height`);
    const again = createCity(undefined, undefined, opts);
    ok(Buffer.from(packCells(again)).equals(Buffer.from(packCells(city))), `${name}: second island differs`);

    const back = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))));
    ok(back !== null && heights(back).every((h, i) => h === now[i]), `${name}: other mountains after loading`);

    let flat = 0;
    let land = 0;
    let edge = 0;
    const plan = reliefPlan(city.gen!, width, height);
    for (let i = 0; i < now.length; i += 1) {
      const x = i % width;
      const y = Math.floor(i / width);
      if (isWater(city, i)) continue;
      land += 1;
      if (plan.field[i]! < 5) flat += 1;
      if (x < 3 || y < 3 || x >= width - 3 || y >= height - 3) edge += 1;
    }
    ok(edge === 0, `${name}: land touches the edge of the map (${edge})`);
    ok(land > 2500, `${name}: too little land ${land}`);
    ok(flat > 1000, `${name}: too little flat ground ${flat}`);
    ok(plan.top > 20 && plan.top <= 118, `${name}: summit ${plan.top}`);
    const spot = townSpot(city.gen!, width, height);
    ok(!isWater(city, spot.y * width + spot.x), `${name}: town spot in the water`);
    ok(plan.field[spot.y * width + spot.x]! < 6, `${name}: town spot on a hill`);

    let harbours = 0;
    for (let i = 0; i < now.length && harbours < 5; i += 1) if (canPlaceHarbor(city, i)) harbours += 1;
    ok(harbours >= 5, `${name}: no place for a harbour`);
    ok(findSurfSpots(city).length > 0, `${name}: no surf`);

    if (biome.land.snow > 0) {
      ok(plan.top > snowLineOf(city.gen), `${name}: no snow on the summit`);
      let peak = 0;
      for (let i = 0; i < now.length; i += 1) if (now[i]! > now[peak]!) peak = i;
      ok(isSkiLiftStationFree(city, peak) && suggestSkiLiftPartner(city, peak) !== null, `${name}: no lift to the summit`);
    }
  }
}

// Sliders at both ends
for (const biome of BIOMES) {
  for (const value of [0, 100]) {
    const all = { water: value, lakes: value, rivers: value, forest: value, mountains: value, relief: value, hills: value, snow: value };
    const city = createCity(undefined, undefined, { v: 2, biome: biome.id, seed: 8, ...all });
    const land = city.terrain.reduce((sum, _, i) => sum + (isWater(city, i) ? 0 : 1), 0);
    ok(heights(city).every(Number.isFinite), `${biome.id} all ${value}: broken height`);
    ok(land > 900, `${biome.id} all ${value}: only ${land} land`);
  }
}
// Old saves have no version and must keep the old ground
ok(!hasRelief(createCity(undefined, undefined, { biome: "alpine", seed: 77 }).gen), "old island turned into a new one");

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`relief-tests: ${checks} checks ok`);
