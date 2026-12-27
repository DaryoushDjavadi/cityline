/** Remembered corner heights must equal a fresh calculation after any change. npx tsx scripts/height-tests.ts */
import { createMoneytownCity } from "../shared/src/moneytown.ts";
import { vertexHeight, withStillTerrain } from "../shared/src/terrain.ts";

const city = createMoneytownCity();
let seed = 3;
const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
let checks = 0;
for (let round = 0; round < 24; round += 1) {
  for (let k = 0; k < 30; k += 1) {
    const at = rnd(city.roads.length);
    const layer = [city.roads, city.levels, city.services, city.sculpt][rnd(4)]!;
    layer[at] = layer === city.roads ? rnd(2) * 16 : layer === city.sculpt ? rnd(40) : rnd(5);
  }
  if (round % 8 === 7) city.terrain[rnd(city.terrain.length)] = 1;
  if (round === 12) city.gen = { ...city.gen!, seed: 99 };
  const known = withStillTerrain(city, () => Array.from({ length: 129 * 129 }, (_, i) => vertexHeight(city, i % 129, Math.floor(i / 129))));
  for (let i = 0; i < known.length; i += 1) {
    checks += 1;
    if (known[i] !== vertexHeight(city, i % 129, Math.floor(i / 129))) throw new Error(`FAIL round ${round} corner ${i}`);
  }
}
console.log(`height-tests: ${checks} corners ok`);
