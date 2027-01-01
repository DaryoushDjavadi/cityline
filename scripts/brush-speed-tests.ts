/** Big terrain brushes: asking for a height must not walk through the list of all edits. */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { terrainHeightAt } from "../shared/src/picking.ts";
import { hasTerrainEdits, sampleLiveTerrainHeight } from "../shared/src/terraforming.ts";
import { cityGroundY } from "../shared/src/walk.ts";

let checks = 0;
function ok(cond: boolean, label: string): void {
  if (!cond) throw new Error(`✗ ${label}`);
  checks += 1;
}

const city = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
ok(!hasTerrainEdits(city), "a fresh island has no edits");
const mid = city.width / 2;
for (let i = 0; i < 6; i += 1) applyCommand(city, { type: "terraform", tx: mid + i, tz: mid, radius: 17, mode: "peak", strength: 1 });
ok(Object.keys(city.terrainDeltas!.h).length > 1000, "the giant brush reshapes more than a thousand points");

let walks = 0;
city.terrainDeltas!.h = new Proxy(city.terrainDeltas!.h, {
  ownKeys(target) {
    walks += 1;
    return Reflect.ownKeys(target);
  },
});
for (let i = 0; i < 2000; i += 1) {
  const x = (i % 50) * 3 - 75;
  const z = Math.floor(i / 50) * 3 - 60;
  const want = sampleLiveTerrainHeight(city, x, z);
  ok(terrainHeightAt(city, x, z) === want, "picking sees the reshaped ground");
  cityGroundY(city, x, z);
}
ok(walks <= 1, `4000 heights look through the edits at most once (${walks})`);

city.terrainDeltas!.h = {};
ok(!hasTerrainEdits(city), "no edits left: the answer follows");
city.terrainDeltas!.h["5000"] = 3;
ok(hasTerrainEdits(city), "the first edit is seen at once");
city.terrainDeltas = undefined;
ok(!hasTerrainEdits(city), "no list at all");

console.log(`✓ ${checks} Pinsel-Tempo-Prüfungen bestanden`);
