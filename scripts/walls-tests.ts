/**
 * Walls on foot come from the drawn models (client/src/walk/citySolids.ts).
 *   npx tsx scripts/walls-tests.ts
 */
import * as THREE from "three";
import { CitySolids, modelOutline } from "../client/src/walk/citySolids.ts";
import { glide } from "../client/src/walk/glide.ts";
import { buildGreenModels } from "../client/src/render/cityGreens.ts";
import { buildModels } from "../client/src/render/models.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
const models = new Map([...buildModels(), ...buildGreenModels()].map((m) => [m.key, m.geometry]));
const share = (key: string): number => {
  const o = modelOutline(models.get(key)!);
  return o.solid.reduce((a, b) => a + b, 0) / o.solid.length;
};
ok(share("airport") < 0.2, "the airfield is open");
ok(share("airport") > 0.03, "terminal and hangar stand");
ok(share("deco2") < 0.3, "the playground is open");
ok(share("cottage") > 0.4 && share("cottage") < 0.8, "a house fills its walls, not the whole lot");

// A hollow room counts as solid, a flat slab and a high roof do not
const box = (w: number, h: number, d: number, y: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
const middle = (g: THREE.BufferGeometry): number => {
  const o = modelOutline(g);
  return o.solid[Math.floor(-o.z0 / o.size) * o.cols + Math.floor(-o.x0 / o.size)]!;
};
ok(middle(box(4, 3, 4, 1.5)) === 1, "inside of a house is solid");
ok(middle(box(4, 0.2, 4, 0.1)) === 0, "a lawn is free");
ok(middle(box(4, 0.2, 4, 3)) === 0, "a roof overhead is free");

// Turned house: the wall is where it is drawn
const mesh = new THREE.InstancedMesh(box(6, 3, 2, 1.5), new THREE.MeshBasicMaterial(), 2);
mesh.count = 1;
mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(25, 0, 25));
const solids = new CitySolids(() => [{ mesh, building: true }]);
const d = Math.SQRT1_2 * 2.5;
ok(solids.at(25 + d, 25 - d) === true, "along the turned house");
ok(solids.at(25 + d, 25 + d) === false, "beside it the lot is free");
ok(solids.at(200, 200) === null, "nothing known far away");

// Sliding along a slanted wall instead of sticking to it
const wall = (x: number, z: number): boolean => x + z > 0;
let at = { x: -1, z: 0 };
for (let i = 0; i < 40; i += 1) at = glide(wall, at, at.x + 0.1, at.z);
ok(at.z < -1 && !wall(at.x, at.z), "slides along a slanted wall");
at = { x: 0, z: 0 };
for (let i = 0; i < 40; i += 1) at = glide((_x, z) => z > 0.05, at, at.x, at.z + 0.1);
ok(Math.abs(at.x) < 0.2, "head-on comes to rest");
console.log(`walls-tests ok (${checks})`);
