/**
 * Walls on foot come from the drawn models (client/src/walk/citySolids.ts).
 *   npx tsx scripts/walls-tests.ts
 */
import * as THREE from "three";
import { CitySolids, HEAD, modelEdges, modelOutline, STEP_OVER } from "../client/src/walk/citySolids.ts";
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
  return o.top.filter((up) => up > STEP_OVER).length / o.top.length;
};
ok(share("airport") < 0.2, "the airfield is open");
ok(share("airport") > 0.03, "terminal and hangar stand");
ok(share("deco2") < 0.3, "the playground is open");
ok(share("cottage") > 0.4 && share("cottage") < 0.8, "a house fills its walls, not the whole lot");

// A hollow room counts as solid, a flat slab and a high roof do not
const box = (w: number, h: number, d: number, y: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(0, y, 0);
const middle = (g: THREE.BufferGeometry): number => {
  const o = modelOutline(g);
  return o.top[Math.floor(-o.z0 / o.size) * o.cols + Math.floor(-o.x0 / o.size)]! > STEP_OVER ? 1 : 0;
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

// A low wall: a skateboard finds its top and its edges, a walker still goes round it
const bench = new THREE.InstancedMesh(box(4, 0.7, 0.5, 0.35), new THREE.MeshBasicMaterial(), 1);
bench.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(15, 2, 15));
const street = new CitySolids(() => [{ mesh: bench }]);
ok(street.at(15, 15) === true, "nobody walks through the wall");
ok(Math.abs(street.topAt(15, 15) - 2.7) < 0.01 && street.topAt(18, 15) === -Infinity, "its top is where it is drawn");
const edges = street.linesNear(15, 15);
ok(edges.length === 2 && edges.every((l) => Math.abs(l.ay - 2.7) < 0.01 && Math.abs(Math.abs(l.az - l.bz) - 4) < 0.01), "both long edges can be grinded");
street.step = HEAD - 0.01;
ok(street.at(15, 15) !== true, "a board may jump onto it");
const house = new THREE.InstancedMesh(box(6, 5, 6, 2.5), new THREE.MeshBasicMaterial(), 1);
house.setMatrixAt(0, new THREE.Matrix4().setPosition(15, 0, 15));
const block = new CitySolids(() => [{ mesh: house, building: true }]);
block.step = HEAD - 0.01;
ok(block.at(12, 15) === true && block.at(15, 15) === true && block.topAt(12, 15) === -Infinity && block.topAt(15, 15) === -Infinity, "a house stays a wall for boards");
let grindable = 0;
for (const [, geometry] of models) if (modelEdges(geometry, modelOutline(geometry)).length > 0) grindable += 1;
ok(grindable > 8, `many buildings have something to grind (${grindable})`);

// Sliding along a slanted wall instead of sticking to it
const wall = (x: number, z: number): boolean => x + z > 0;
let at = { x: -1, z: 0 };
for (let i = 0; i < 40; i += 1) at = glide(wall, at, at.x + 0.1, at.z);
ok(at.z < -1 && !wall(at.x, at.z), "slides along a slanted wall");
at = { x: 0, z: 0 };
for (let i = 0; i < 40; i += 1) at = glide((_x, z) => z > 0.05, at, at.x, at.z + 0.1);
ok(Math.abs(at.x) < 0.2, "head-on comes to rest");
console.log(`walls-tests ok (${checks})`);
