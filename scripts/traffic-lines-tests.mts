/** View "Verkehr": which lanes there are, what counts as a jam. */
import * as assert from "node:assert/strict";
import * as THREE from "three";
import { easeJam, laneJam, TrafficLines, type LineCar } from "../client/src/render/trafficLines.ts";
let ok = 0;
const check = (name: string, run: () => void): void => { run(); ok += 1; void name; };
check("empty road is free", () => assert.equal(laneJam([]), 0));
check("rolling car is free", () => assert.equal(laneJam([{ going: 5, wish: 5 }]), 0));
check("one waiting car is only slow", () => assert.equal(laneJam([{ going: 0, wish: 5 }]), 0.5));
check("two standing cars are a jam", () => assert.equal(laneJam([{ going: 0, wish: 5 }, { going: 0.2, wish: 5 }]), 1));
check("creeps up faster than it clears", () => assert.ok(easeJam(0, 1, 1) > 1 - easeJam(1, 0, 1)));
// A road of five cells with one side street
const graph = new Map<number, number[]>([[10, [11]], [11, [10, 12]], [12, [11, 13, 140]], [13, [12, 14]], [14, [13]], [140, [12]]]);
const point = (cell: number) => ({ x: (cell % 128) * 10, z: Math.floor(cell / 128) * 10 });
let builds = 0;
const roads = { graph: () => { builds += 1; return graph; }, point, height: () => 1 };
const lines = new TrafficLines();
const run = (cars: LineCar[], secs: number, stamp = "a"): void => { for (let t = 0; t < secs; t += 0.25) lines.update(0.25, true, stamp, roads, cars, 200); };
const colour = (nth: number): THREE.Color => {
  const c = (lines.group.children[0] as THREE.Mesh).geometry.getAttribute("color");
  return new THREE.Color(c.getX(nth * 18), c.getY(nth * 18), c.getZ(nth * 18));
};
check("hidden costs nothing", () => { lines.update(1, false, "a", roads, [], 100); assert.equal(builds, 0); });
check("every direction has a line", () => { run([], 1); assert.equal((lines.group.children[0] as THREE.Mesh).geometry.getAttribute("position").count, 10 * 18); });
check("built once", () => { run([], 5); assert.equal(builds, 1); });
check("free is green", () => { const c = colour(0); assert.ok(c.g > c.r * 2); });
check("a queue over two pieces of road is red", () => {
  run([{ from: 10, to: 11, going: 0, wish: 5 }, { from: 11, to: 12, going: 0, wish: 5 }], 12);
  const c = colour(0); assert.ok(c.r > c.g * 3);
});
check("the other direction stays green", () => { const c = colour(1); assert.ok(c.g > c.r * 2); });
check("clears again", () => { run([], 25); const c = colour(0); assert.ok(c.g > c.r * 2); });
check("new roads, new lines", () => { graph.delete(14); graph.set(13, [12]); run([], 1, "b"); assert.equal(builds, 2); assert.equal(lines.group.children.length, 1); });
console.log(`traffic-lines-tests: ${ok} ok`);
