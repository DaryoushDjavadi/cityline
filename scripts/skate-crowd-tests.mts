/** The people in the skate park: nobody gets stuck at a wall or rides with half the body inside a ramp. */
import { strict as assert } from "node:assert";
import * as THREE from "three";
import { SkateCrowd } from "../client/src/render/skateCrowd.ts";
import { CitySkateWorld } from "../client/src/walk/skateRide.ts";
import { applyCommand, cellIndex, cellToWorld, createCity, streetPieces, streetProblem, ServiceKind, skateHeight, skateparkProblem, skateSite, type SkateSite } from "../shared/src/index.ts";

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
let insideAll = 0, frames = 0;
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
    // One long moment at a lip can happen; how often depends on the dice, so the parks count together
    assert.ok(inside < n * 0.01, "body in the wall");
  }
  insideAll += inside;
  frames += n;
}
if (!process.env.LOOK) assert.ok(insideAll < frames * 0.002, `body in the wall: ${insideAll} of ${frames}`);
// Free ramps in the street: riders keep moving there as well, and somebody watches from solid ground
{
  let set: { k: "kicker" | "rail" | "funbox" | "pyramid"; x: number; z: number; r: number; c: number }[] | null = null;
  for (let y = 10; y < 118 && !set; y += 3) for (let x = 10; x < 118 && !set; x += 3) {
    const at = cellToWorld(city, x, y);
    const world = new CitySkateWorld(city);
    const flat = [-18, -9, 0, 9, 18].every((u) => [-18, -9, 0, 9, 18].every((v) => !world.blocked(at.x + u, at.z + v) && Math.abs(world.height(at.x + u, at.z + v) - world.height(at.x, at.z)) < 0.4));
    const want = [{ k: "kicker" as const, x: at.x - 6, z: at.z, r: 0, c: 0 }, { k: "rail" as const, x: at.x + 6, z: at.z, r: 0, c: 0 }, { k: "funbox" as const, x: at.x, z: at.z + 9, r: 2, c: 0 }, { k: "pyramid" as const, x: at.x, z: at.z - 9, r: 0, c: 0 }];
    if (flat && want.every((piece) => streetProblem(city, piece) === null)) set = want;
  }
  assert.ok(set, "no flat place");
  const done = applyCommand(city, { type: "street", gone: [], fresh: set });
  assert.ok(done.ok, JSON.stringify(done));
  const crowd = new SkateCrowd();
  camera.position.set(set[0]!.x, 30, set[0]!.z);
  const spot: { x: number; z: number; since: number }[] = [];
  let stuck = 0, far = 0, claps = 0;
  for (let t = 0; t < 180; t += 1 / 30) {
    crowd.update(1 / 30, () => [], camera, false, { pieces: streetPieces(city), world: () => new CitySkateWorld(city) });
    (crowd as any).skaters.forEach((p: any, i: number) => {
      const b = p.body;
      const s = (spot[i] ??= { x: b.x, z: b.z, since: t });
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2) Object.assign(s, { x: b.x, z: b.z, since: t });
      if (t - s.since > 6) stuck += 1;
      far = Math.max(far, Math.hypot(b.x - set![0]!.x, b.z - set![0]!.z));
    });
    if ((crowd as any).watchers.some((w: any) => w.clap > 0)) claps += 1;
  }
  console.log(`street: ${(crowd as any).skaters.length} riders, ${(crowd as any).watchers.length} watching, stuck ${stuck}, farthest ${far.toFixed(0)} m, claps ${claps}`);
  assert.equal(stuck, 0);
  assert.ok(far < 45 && (crowd as any).skaters.length === 3 && (crowd as any).watchers.length > 0 && claps > 0);
}
console.log("skate-crowd-tests: ok");
