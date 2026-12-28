/** The people in the skate park: nobody gets stuck at a wall or rides with half the body inside a ramp. */
import { strict as assert } from "node:assert";
import * as THREE from "three";
import { SkateCrowd } from "../client/src/render/skateCrowd.ts";
import { applyCommand, cellIndex, createCity, ServiceKind, skateHeight, skateparkProblem, skateSite, type SkateSite } from "../shared/src/index.ts";

let dice = 1;
let why = "";
Math.random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
const sites: SkateSite[] = [];
const city = createCity(undefined, undefined, { v: 2, seed: 5 } as never);
city.funds = 1e9;
for (let y = 4; y < 120 && sites.length < 6; y += 6) for (let x = 4; x < 120 && sites.length < 6; x += 6) {
  const i = cellIndex(city, x, y);
  if (skateparkProblem(city, i)) continue;
  if (applyCommand(city, { type: "service", kind: ServiceKind.Skatepark, index: i }).ok) sites.push(skateSite(city, i));
}
assert.ok(sites.length > 2);
const camera = new THREE.PerspectiveCamera();
for (const site of sites) {
  const crowd = new SkateCrowd();
  camera.position.set(site.x, site.y + 20, site.z);
  const people = (): any[] => (crowd as any).skaters;
  const spot: { x: number; z: number; since: number; }[] = [];
  let stuck = 0, inside = 0, worst = "", crashes = 0, n = 0;
  const was: string[] = [], whys: string[] = [];
  for (let t = 0; t < 180; t += 1 / 30) {
    crowd.update(1 / 30, () => [site], camera, false);
    people().forEach((p, i) => {
      const b = p.body;
      if (!b.watched) { b.watched = true; const old = b.bail.bind(b); b.bail = (w: string) => { why = `${w} (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) ${b.mode}`; old(w); }; }
      n += 1;
      if (b.mode === "crash" && was[i] !== "crash") { crashes += 1; whys.push(why); }
      was[i] = b.mode;
      const s = (spot[i] ??= { x: b.x, z: b.z, since: t });
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2) Object.assign(s, { x: b.x, z: b.z, since: t });
      if (t - s.since > 5) { stuck += 1; worst ||= `t=${t.toFixed(1)} #${i} ${b.mode} (${b.x.toFixed(1)}, ${b.z.toFixed(1)}) v=${b.speed.toFixed(1)}`; }
      if (b.mode === "ground" && [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([dx, dz]) => skateHeight(site.pieces, b.x + dx!, b.z + dz!) - b.y > 1.1)) inside += 1;
    });
  }
  console.log(`${site.cell}: stuck ${stuck}, in wall ${inside} of ${n}, falls ${crashes} ${worst}`);
  if (process.env.LOOK) console.log(whys.join("; "));
  if (!process.env.LOOK) {
    assert.equal(stuck, 0, worst);
    assert.ok(inside < n * 0.002, "body in the wall");
  }
}
console.log("skate-crowd-tests: ok");
