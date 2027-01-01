/** New islands (generators 2 and 3): same island from the same settings, room for a town, sea around, lifts, harbour and surf. npx tsx scripts/relief-tests.ts */
import { createHash } from "node:crypto";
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

for (const v of [2, 3] as const) for (const biome of BIOMES) {
  for (const seed of [3, 77, 4242, 99999]) {
    const name = `v${v} ${biome.id} ${seed}`;
    const opts: MapGenOptions = { v, biome: biome.id, seed };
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

    if ((v === 3 ? biome.isle : biome.land).snow > 0) {
      ok(plan.top > snowLineOf(city.gen), `${name}: no snow on the summit`);
      let peak = 0;
      for (let i = 0; i < now.length; i += 1) if (now[i]! > now[peak]!) peak = i;
      ok(isSkiLiftStationFree(city, peak) && suggestSkiLiftPartner(city, peak) !== null, `${name}: no lift to the summit`);
    }
  }
}

// Sliders at both ends
for (const v of [2, 3] as const) for (const biome of BIOMES) {
  for (const value of [0, 100]) {
    const all = { water: value, lakes: value, rivers: value, forest: value, mountains: value, relief: value, hills: value, snow: value };
    const city = createCity(undefined, undefined, { v, biome: biome.id, seed: 8, ...all });
    const land = city.terrain.reduce((sum, _, i) => sum + (isWater(city, i) ? 0 : 1), 0);
    ok(heights(city).every(Number.isFinite), `v${v} ${biome.id} all ${value}: broken height`);
    ok(land > 900, `v${v} ${biome.id} all ${value}: only ${land} land`);
  }
}

// Existing towns stand on computed ground: generators 1 and 2 must never change by a hair
const FROZEN: Record<string, string> = {
  "1 temperate": "060ca04abd563325",
  "1 arid": "1d3fb11e6a7034ef",
  "1 alpine": "87afd42161fa18be",
  "1 tropical": "1ba3ed66c3ca32a3",
  "1 archipelago": "0391ffc07a3e536c",
  "2 temperate": "3d95d00a25db31d9",
  "2 arid": "4c5c45d66ed32925",
  "2 alpine": "d8a3a30c7be1022b",
  "2 tropical": "a5aa8305b0d68dd7",
  "2 archipelago": "5ef6b59d18d17d3d",
};
for (const v of [1, 2] as const) for (const biome of BIOMES) {
  const hash = createHash("sha256");
  for (const seed of [3, 77]) for (const extra of [{}, { relief: 170, hills: 80, rivers: 100, lakes: 90 }]) {
    const city = createCity(undefined, undefined, { ...(v === 2 ? { v } : {}), biome: biome.id, seed, ...extra });
    hash.update(city.terrain);
    for (const h of heights(city)) hash.update(`${Math.round(h * 1000)},`);
  }
  ok(hash.digest("hex").slice(0, 16) === FROZEN[`${v} ${biome.id}`], `v${v} ${biome.id}: ground of existing towns changed`);
}
// Generator 3: bigger islands, and every slider does something you can see
for (const biome of BIOMES) {
  const look = (slider: string, value: number) => {
    const city = createCity(undefined, undefined, { v: 3, biome: biome.id, seed: 77, [slider]: value });
    const plan = reliefPlan(city.gen!, city.width, city.height);
    let land = 0;
    let fresh = 0;
    for (let i = 0; i < plan.field.length; i += 1) {
      if (!isWater(city, i)) land += 1;
      if (plan.coast[i]! > 0 && plan.wet[i]) fresh += 1;
    }
    return { land: land / plan.field.length, fresh, ground: heights(city), top: plan.top };
  };
  const usual = look("snow", biome.isle.snow);
  ok(usual.land > 0.36, `${biome.id}: island fills only ${Math.round(usual.land * 100)} % of the map`);
  for (const slider of ["lakes", "rivers"]) ok(look(slider, 100).fresh > look(slider, 0).fresh + 120, `${biome.id}: slider ${slider} does nothing`);
  ok(look("water", 0).land > look("water", 100).land + 0.1, `${biome.id}: slider water does nothing`);
  ok(look("relief", 180).top > look("relief", 20).top + 15, `${biome.id}: slider relief does nothing`);
  for (const slider of ["hills", "mountains"]) {
    const low = look(slider, 0).ground;
    const change = look(slider, 100).ground.reduce((sum, h, i) => sum + Math.abs(h - low[i]!), 0) / low.length;
    ok(change > 1.2, `${biome.id}: slider ${slider} moves the ground only ${change.toFixed(2)} m`);
  }
}
// Old saves have no version and must keep the old ground
ok(!hasRelief(createCity(undefined, undefined, { biome: "alpine", seed: 77 }).gen), "old island turned into a new one");

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`relief-tests: ${checks} checks ok`);
