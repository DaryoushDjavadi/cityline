/** Checks that far, hidden and tiny nature is not drawn, and that the source instances stay untouched. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { NatureLod, simplifyByClustering } from "../client/src/render/natureLod.ts";

const ball = new THREE.IcosahedronGeometry(2, 3);
const paint = new Float32Array(ball.getAttribute("position").count * 3).fill(0.5);
ball.setAttribute("color", new THREE.BufferAttribute(paint, 3));
const coarse = simplifyByClustering(ball, 4);
const tris = (g: THREE.BufferGeometry): number => g.getAttribute("position").count / 3;
assert.ok(tris(coarse) >= 12 && tris(coarse) < tris(ball) * 0.6, `coarse ${tris(coarse)} of ${tris(ball)}`);
coarse.computeBoundingSphere();
assert.ok(Math.abs(coarse.boundingSphere!.radius - 2) < 0.6, "the silhouette stays");

const scene = new THREE.Scene();
const source = new THREE.InstancedMesh(ball, new THREE.MeshBasicMaterial(), 50);
const place = (i: number, x: number, z: number): void => {
  source.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z));
  source.setColorAt(i, new THREE.Color(1, 0, 0));
};
place(0, 0, -20); // close
place(1, 0, -260); // far
place(2, 0, 40); // behind the camera
place(3, 400, -20); // beside the view
source.count = 4;
source.instanceMatrix.needsUpdate = true;
scene.add(source);
const before = Array.from(source.instanceMatrix.array);
const lod = new NatureLod(scene);
lod.add(source);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
const settings = { fullPx: 30, minPx: 1, cells: 4 };
lod.update(camera, 800, settings, 0);
assert.deepEqual([lod.stats().full, lod.stats().coarse], [1, 1], "one close, one far, two not in view");
lod.update(camera, 800, { fullPx: 30, minPx: 40, cells: 4 }, 0);
assert.deepEqual([lod.stats().full, lod.stats().coarse], [1, 0], "new quality settings apply without moving the camera");
camera.lookAt(0, 0, 40);
lod.update(camera, 800, settings, 0);
assert.equal(lod.stats().full + lod.stats().coarse, 1, "turned around: only the one behind");
place(4, 0, 30);
source.count = 5;
source.instanceMatrix.needsUpdate = true;
lod.update(camera, 800, settings, 0);
assert.equal(lod.stats().full + lod.stats().coarse, 2, "new instances show up");
source.visible = false;
lod.update(camera, 800, settings, 0);
assert.equal(lod.stats().triangles, 0, "a hidden source draws nothing");
assert.deepEqual(Array.from(source.instanceMatrix.array).slice(0, 64), before.slice(0, 64), "the source is only read");
console.log("nature-lod-tests: ALL PASSED");
