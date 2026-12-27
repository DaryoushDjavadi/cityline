/** Air control of the pitbike and the adjustable ride camera. No browser. npx tsx scripts/ride-tests.ts */
import * as THREE from "three";
import { PitbikeAir, WHEELIE_BALANCE, WHIP_MAX, Wheelie } from "../client/src/walk/pitbikeAir.ts";
import { AdaptiveResolution } from "../client/src/render/adaptiveResolution.ts";
import { RideCam } from "../client/src/walk/rideCam.ts";

let checks = 0;
function ok(label: string, condition: unknown, detail?: unknown): void {
  checks += 1;
  if (!condition) throw new Error(`FAIL ${label}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
const DT = 1 / 60;
function fly(parts: [seconds: number, side: number, lean: number][], start = 0): PitbikeAir {
  const air = new PitbikeAir();
  air.takeOff(start);
  for (const [sec, side, lean] of parts) for (let t = 0; t < sec; t += DT) air.step(DT, side, lean, 0);
  return air;
}
const rad = (deg: number): number => (deg * Math.PI) / 180;

// Whip follows the stick and comes back with it
ok("whip goes out", Math.abs(fly([[0.6, 1, 0]]).whip) > rad(75), fly([[0.6, 1, 0]]).whip);
ok("half stick = smaller whip", Math.abs(fly([[1, 0.5, 0]]).whip) < WHIP_MAX * 0.55);
ok("left and right mirror", Math.abs(fly([[0.5, 1, 0]]).whip + fly([[0.5, -1, 0]]).whip) < 1e-9);
ok("held to the ground = fall", fly([[0.8, 1, 0]]).land(0) === "crash");
ok("brought back = clean", fly([[0.5, 1, 0], [0.45, 0, 0]]).land(0) === "clean", fly([[0.5, 1, 0], [0.45, 0, 0]]).whip);
ok("steering against it is quicker", Math.abs(fly([[0.5, 1, 0], [0.2, -1, 0]]).whip) < Math.abs(fly([[0.5, 1, 0], [0.2, 0, 0]]).whip));

// Flip: only as far as the player turns
const short = fly([[0.35, 0, 1], [1.2, 0, 0]]);
ok("pulling back shortly is no backflip", short.flips === 0 && Math.abs(short.pitch) < Math.PI * 1.4, short.pitch);
ok("upside down = fall", fly([[0.6, 0, 1]]).land(0) === "crash", fly([[0.6, 0, 1]]).pitch);
const full = fly([[1.02, 0, 1], [0.35, 0, 0]]);
ok("turned all the way = one backflip", full.flips === 1, full.pitch);
ok("and lands", full.land(0) !== "crash", full.pitch);
ok("forward = front flip", fly([[1.05, 0, -1], [0.2, 0, 0]]).flips === -1);
ok("no input stays level", Math.abs(fly([[1.5, 0, 0]], -0.4).pitch) < 0.05);

// Wheelie
const pull = (parts: [seconds: number, lean: number, gas: boolean, brake: boolean][], speed = 9): { w: Wheelie; over: boolean; top: number } => {
  const w = new Wheelie();
  let over = false;
  let top = 0;
  for (const [sec, lean, gas, brake] of parts) for (let t = 0; t < sec && !over; t += DT) {
    over = w.step(DT, lean, gas, brake, speed) === "over";
    top = Math.max(top, w.angle);
  }
  return { w, over, top };
};
ok("pulling hard lifts the front wheel", pull([[0.5, 1, true, false]]).w.angle > 0.25, pull([[0.5, 1, true, false]]).w.angle);
ok("a light pull does not", pull([[2, 0.5, true, false]]).top < 0.05);
ok("standing still does not", pull([[2, 1, true, false]], 0).top === 0);
ok("holding on too long tips over", pull([[2.5, 1, true, false]]).over);
ok("letting go in time brings it down", !pull([[0.55, 1, true, false], [2.5, 0, false, false]]).over && pull([[0.55, 1, true, false], [2.5, 0, false, false]]).w.angle === 0);
ok("the rear brake saves it", !pull([[0.85, 1, true, false], [1.2, 0, false, true]]).over);
{
  // A player who feathers the stick around the balance point can keep it up
  const w = new Wheelie();
  let over = false;
  for (let t = 0; t < 6 && !over; t += DT) {
    const want = (WHEELIE_BALANCE - 0.2 - w.angle) * 3 - w.rate * 1.2;
    over = w.step(DT, Math.max(-1, Math.min(1, 0.55 + want)), true, false, 9) === "over";
  }
  ok("balancing works", !over && w.time > 4, [over, w.time, w.angle]);
}

// Camera
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
const cam = new RideCam("t");
const pivot = new THREE.Vector3(5, 1, 5);
const view = (): { pos: THREE.Vector3; look: THREE.Vector3 } => {
  const pos = new THREE.Vector3(5, 4, -5);
  const look = new THREE.Vector3(5, 1, 12);
  cam.apply(pos, look, pivot, 0.5);
  return { pos, look };
};
const base = view().pos.distanceTo(pivot);
ok("default keeps the given view", Math.abs(base - Math.hypot(10, 3)) < 1e-6, base);
cam.zoomBy(1.5);
ok("zoom moves away", Math.abs(view().pos.distanceTo(pivot) - base * 1.5) < 1e-6);
ok("zoom is remembered", Math.abs(new RideCam("t").zoom - 1.5) < 1e-9);
for (let i = 0; i < 40; i += 1) cam.zoomBy(0.5);
ok("zoom has a near limit", view().pos.distanceTo(pivot) > 4);
cam.reset();
cam.yaw = Math.PI;
ok("half a turn looks from the front", view().pos.z > 14.9);
cam.lift = -2;
ok("never below the floor", view().pos.y >= 0.5);

// Resolution follows the graphics chip, not the processor
const run = (res: AdaptiveResolution, n: number, ms: number, cpu: number): void => { for (let i = 0; i < n; i += 1) res.frame(ms, cpu); };
const gpuBound = new AdaptiveResolution();
run(gpuBound, 200, 45, 8);
ok("slow graphics chip: fewer pixels", gpuBound.scale < 0.7, gpuBound.scale);
run(gpuBound, 45 * 40, 16.6, 6);
ok("fast again: full picture", gpuBound.scale === 1, gpuBound.scale);
const cpuBound = new AdaptiveResolution();
run(cpuBound, 400, 45, 40);
ok("slow processor: sharpness stays", cpuBound.scale === 1);
const hitch = new AdaptiveResolution();
for (let i = 0; i < 400; i += 1) hitch.frame(i % 40 === 0 ? 900 : 16.6, 5);
ok("single hitches do not count", hitch.scale === 1);
console.log(`ride-tests: ${checks} checks ok`);
