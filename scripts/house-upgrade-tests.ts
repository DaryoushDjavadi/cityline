import assert from "node:assert/strict";
import * as THREE from "three";
import * as models from "../client/src/render/models.ts";
import { smokeOutlets } from "../client/src/render/ambient.ts";
import { UPGRADE_SPOTS, gardenPlan, homeShift } from "../client/src/render/constructionLayout.ts";
import { HOUSE_UPGRADE_IDS, type HouseUpgradeId } from "../shared/src/index.ts";
import { baseKey, solarMount } from "../client/src/render/buildingVariants.ts";

// Every house that can get solar panels: they lie on the roof, not inside it and not above it
const { buildModels, buildUpgradeSolarGeometry } = models;
const solar = buildUpgradeSolarGeometry();
solar.computeBoundingBox();
const { min, max } = solar.boundingBox!;
const homes = buildModels().filter((m) => ["cottage", "apartments", "tower"].includes(baseKey(m.key)));
assert.equal(homes.length, 14);
const bad: string[] = [];
const down = new THREE.Vector3(0, -1, 0);
for (const { key, geometry } of homes) {
  const m = solarMount(key);
  const place = new THREE.Matrix4().compose(new THREE.Vector3(m.x, m.y, m.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(m.tilt, 0, 0)), new THREE.Vector3(m.scale, m.scale, m.scale));
  // From just above the panels: an eave higher up (tower) is fine
  const roof = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  let deepest = 9;
  let nearest = 9;
  let onRoof = 0;
  let all = 0;
  for (let i = 0; i <= 18; i += 1) for (let k = 0; k <= 8; k += 1) {
    const under = new THREE.Vector3(min.x + ((max.x - min.x) * i) / 18, 0, min.z + ((max.z - min.z) * k) / 8).applyMatrix4(place);
    const hit = new THREE.Raycaster(new THREE.Vector3(under.x, under.y + 0.8, under.z), down).intersectObject(roof)[0];
    all += 1;
    if (!hit) continue;
    const gap = under.y - hit.point.y;
    if (hit.point.y > 3) onRoof += 1;
    deepest = Math.min(deepest, gap);
    nearest = Math.min(nearest, Math.abs(gap));
  }
  console.log(`${key.padEnd(13)} tiefste Stelle ${deepest.toFixed(2)} m, Auflage ${nearest.toFixed(2)} m, über dem Dach ${onRoof}/${all}`);
  if (!(deepest > -0.1 && nearest < 0.12 && onRoof === all)) bad.push(key);
}
assert.deepEqual(bad, [], "panels neither stick in the roof nor float nor hang over the edge");
// Smoke starts right on top of a chimney of that very design; homes without one do not smoke
const smoking = buildModels().filter((m) => ["cottage", "workshop", "factory", "plant"].includes(baseKey(m.key)));
for (const { key, geometry } of smoking) {
  const model = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  for (const o of smokeOutlets(key)) {
    const hit = new THREE.Raycaster(new THREE.Vector3(o.x, 60, o.z), down).intersectObject(model)[0];
    console.log(`${key.padEnd(13)} Rauch ${hit ? (o.y - hit.point.y).toFixed(2) : "daneben"} m über dem Schornstein`);
    if (!hit || Math.abs(o.y - hit.point.y) > 0.15) bad.push(`${key} smoke`);
  }
}
assert.equal(smokeOutlets("cottage~3").length, 0);
assert.deepEqual(bad, [], "smoke leaves a chimney");
// The whole lot is planned ahead: every mix of upgrades and garden fits beside every home, inside the lot
type Box = [number, number, number, number];
const footprint = (geometry: THREE.BufferGeometry, x: number, z: number, yaw = 0, sx = 1, sz = sx): Box => {
  const box = new THREE.Box3().setFromObject(new THREE.Mesh(geometry.clone().scale(sx, 1, sz).rotateY(yaw)));
  return [box.min.x + x, box.max.x + x, box.min.z + z, box.max.z + z];
};
const overlap = (a: Box, b: Box): number => Math.min(a[1] - b[0], b[1] - a[0], a[3] - b[2], b[3] - a[2]);
const inLot = (b: Box): boolean => b[0] >= -5.06 && b[1] <= 5.06 && b[2] >= -5.06 && b[3] <= 5.06;
const garden = {
  fence: models.buildYardFenceGeometry(), hedge: models.buildYardHedgeGeometry(), flowers: models.buildYardFlowerbedGeometry(), patio: models.buildBackyardPatioGeometry(),
  table: models.buildBackyardUmbrellaTableGeometry(), bed: models.buildBackyardRaisedBedGeometry(), tree: models.buildBackyardTreeGeometry(), shed: models.buildBackyardShedGeometry(), grill: models.buildBackyardGrillBenchGeometry(),
};
const upgradeModel = { pool: models.buildUpgradePoolGeometry(), pavilion: models.buildUpgradePavilionGeometry(), greenhouse: models.buildUpgradeGreenhouseGeometry() };
const rear = Object.keys(upgradeModel) as (keyof typeof upgradeModel)[];
const placed = rear.map((id) => footprint(upgradeModel[id], UPGRADE_SPOTS[id].x, UPGRADE_SPOTS[id].z));
rear.forEach((id, i) => {
  assert.ok(inLot(placed[i]!), `${id} leaves the lot: ${placed[i]!.map((v) => v.toFixed(2))}`);
  for (let k = i + 1; k < rear.length; k += 1) assert.ok(overlap(placed[i]!, placed[k]!) < 0.12, `${id} runs into ${rear[k]}`);
});
for (const { key, geometry } of homes) {
  // Ground floor only: eaves and balconies may reach over
  const at = homeShift(baseKey(key));
  const pos = geometry.getAttribute("position");
  const low = new THREE.Box3();
  for (let i = 0; i < pos.count; i += 1) if (pos.getY(i) < 2.2) low.expandByPoint(new THREE.Vector3(pos.getX(i), 0, pos.getZ(i)));
  const house: Box = [low.min.x + at.x, low.max.x + at.x, low.min.z + at.z, low.max.z + at.z];
  assert.ok(inLot(house), `${key} leaves its lot: ${house.map((v) => v.toFixed(2))}`);
  rear.forEach((id, i) => assert.ok(overlap(house, placed[i]!) < 0.12, `${id} stands in ${key} (${overlap(house, placed[i]!).toFixed(2)} m)`));
  for (let mask = 0; mask < 1 << HOUSE_UPGRADE_IDS.length; mask += 1) {
    const taken = HOUSE_UPGRADE_IDS.filter((_, i) => mask & (1 << i)) as HouseUpgradeId[];
    for (const seed of [0, 9, 82, 155, 228, 301]) for (const piece of gardenPlan(seed, taken)) {
      const spot = footprint(garden[piece.kind], piece.x, piece.z, piece.yaw, piece.scale);
      assert.ok(inLot(spot), `${piece.kind} leaves the lot: ${spot.map((v) => v.toFixed(2))}`);
      assert.ok(overlap(house, spot) < 0.15, `${piece.kind} stands in ${key} (${overlap(house, spot).toFixed(2)} m)`);
      if (piece.kind === "fence") continue;
      rear.forEach((id, i) => { if (taken.includes(id)) assert.ok(overlap(spot, placed[i]!) < 0.1, `${piece.kind} stands in ${id}`); });
    }
  }
}
console.log("house-upgrade-tests ok");
