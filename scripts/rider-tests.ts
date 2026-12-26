/** Riders: free spin + landing rules, procedural body, coop wakeboard seats and boat driving. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { BoardSpin, judgeSpinLanding, spinPoints } from "../client/src/walk/boardSpin.ts";
import { RiderAnimator, type RiderSignals } from "../client/src/render/riderRig.ts";
import { buildAvatarRig } from "../client/src/render/avatarBuilder.ts";
import { makeWinterAvatarConfig } from "../client/src/render/skiResortLayer.ts";
import { AutoLoopBoatController } from "../client/src/walk/wakeboardBoat.ts";
import { RemoteBoatController } from "../client/src/walk/wakeboardDrive.ts";
import { cleanWakePose, emptyWakeSeats, leaveWakeSeat, swapWakeSeats, takeWakeSeat, wakeRoleOf } from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log("ok  " + name);
}
const rad = (deg: number): number => (deg * Math.PI) / 180;
const DT = 1 / 60;

test("landing: straight is clean, 45 degrees is shaky, 90 degrees is a fall", () => {
  assert.equal(judgeSpinLanding(rad(360)).grade, "clean");
  assert.equal(judgeSpinLanding(rad(385)).grade, "clean");
  assert.equal(judgeSpinLanding(rad(405)).grade, "shaky");
  assert.equal(judgeSpinLanding(rad(90)).grade, "crash");
  assert.equal(judgeSpinLanding(rad(-450)).grade, "crash");
  assert.equal(judgeSpinLanding(rad(180)).flipped, true);
  assert.equal(judgeSpinLanding(rad(-540)).halfTurns, 3);
  assert.ok(spinPoints(6) > spinPoints(2) * 3);
});

test("spin: runs as long as it is held, stops soon after letting go", () => {
  const spin = new BoardSpin();
  spin.press(1);
  for (let i = 0; i < 60 * 5; i += 1) spin.step(DT);
  assert.ok(spin.angle > Math.PI * 2 * 6, "five seconds give more than six turns");
  spin.release();
  const at = spin.angle;
  for (let i = 0; i < 60; i += 1) spin.step(DT);
  assert.ok(Math.abs(spin.angle - at) < rad(60), "coasts less than 60 degrees");
});

test("spin: a scripted 360 lets go by itself and lands clean", () => {
  const spin = new BoardSpin();
  spin.press(1, Math.PI * 2);
  for (let i = 0; i < 90; i += 1) spin.step(DT);
  assert.equal(spin.held, false);
  const l = judgeSpinLanding(spin.angle);
  assert.equal(l.grade, "clean");
  assert.equal(l.halfTurns, 2);
});

test("body: feet stay on the bindings and nothing breaks in any situation", () => {
  const rig = buildAvatarRig(makeWinterAvatarConfig(5), { articulated: true });
  const opt = { front: -1 as const, footY: 0.07, stance: 0.31, scale: 1 };
  const animator = new RiderAnimator(rig, opt);
  const base: RiderSignals = { mode: "ride", boardY: 0, lean: 0, roll: 0, speed: 0.6, airborne: false };
  const cases: Partial<RiderSignals>[] = [
    {}, { lean: 1, roll: -0.6 }, { lean: -1, roll: 0.6 }, { aheadRise: 1.5 },
    { airborne: true, spinRate: 9, airTime: 0.5 }, { airborne: true, grab: "indy", airTime: 0.5 }, { airborne: true, flip: 0.5, airTime: 0.4 },
  ];
  const v = new THREE.Vector3();
  for (const c of cases) {
    let y = 0;
    for (let i = 0; i < 90; i += 1) {
      y = Math.sin(i * 0.3) * 0.4;
      animator.update(DT, { ...base, ...c, boardY: y });
    }
    rig.updateMatrixWorld(true);
    for (const [key, side] of [["leftAnkle", -1], ["rightAnkle", 1]] as const) {
      (rig.userData[key] as THREE.Object3D).getWorldPosition(v);
      assert.ok(Number.isFinite(v.x + v.y + v.z), "finite " + JSON.stringify(c));
      assert.ok(Math.abs(v.x - side * opt.stance) < 0.05 && Math.abs(v.z) < 0.06, key + " on the board " + JSON.stringify(c) + " " + v.toArray().map((n) => n.toFixed(3)));
    }
  }
});

test("body: knees bend when a bump comes up", () => {
  const rig = buildAvatarRig(makeWinterAvatarConfig(5), { articulated: true });
  const animator = new RiderAnimator(rig, { front: -1, footY: 0.07, stance: 0.31, scale: 1 });
  const base: RiderSignals = { mode: "ride", boardY: 0, lean: 0, roll: 0, speed: 0.6, airborne: false };
  for (let i = 0; i < 120; i += 1) animator.update(DT, base);
  const relaxed = animator.hipHeight;
  for (let i = 0; i < 12; i += 1) animator.update(DT, { ...base, boardY: (i / 12) * 0.8, aheadRise: 0.6 });
  assert.ok(animator.hipHeight < relaxed - 0.04, `${relaxed} -> ${animator.hipHeight}`);
});

test("coop seats: second player gets the free seat, third gets none", () => {
  const s = emptyWakeSeats();
  assert.equal(takeWakeSeat(s, { id: "a", name: "A" }, "rider"), "rider");
  assert.equal(takeWakeSeat(s, { id: "b", name: "B" }, "rider"), "driver");
  assert.equal(takeWakeSeat(s, { id: "c", name: "C" }, "driver"), null);
  assert.equal(swapWakeSeats(s, "c"), false);
  assert.equal(swapWakeSeats(s, "a"), true);
  assert.equal(wakeRoleOf(s, "a"), "rider", "partner has to agree first");
  swapWakeSeats(s, "b");
  assert.equal(wakeRoleOf(s, "a"), "driver");
  assert.equal(s.swapAsk, null);
  leaveWakeSeat(s, "b");
  assert.equal(s.rider, null);
  swapWakeSeats(s, "a");
  assert.equal(wakeRoleOf(s, "a"), "rider", "alone it switches at once");
});

test("coop poses: only the own part gets through, broken numbers are cleaned", () => {
  const s = emptyWakeSeats();
  takeWakeSeat(s, { id: "a", name: "A" }, "rider");
  const both = { boat: { x: 1, z: 2, yaw: 0, speed: 1e9, turnRate: Number.NaN }, rider: { ropeAngle: 0.2, trick: "x".repeat(99) } };
  const solo = cleanWakePose(both, s, "a")!;
  assert.equal(solo.boat!.speed, 60);
  assert.equal(solo.boat!.turnRate, 0);
  assert.equal(solo.rider!.trick.length, 16);
  takeWakeSeat(s, { id: "b", name: "B" }, "driver");
  assert.equal(cleanWakePose(both, s, "a")!.boat, undefined);
  assert.equal(cleanWakePose(both, s, "b")!.rider, undefined);
  assert.equal(cleanWakePose(both, s, "c"), null);
});

test("boat: the computer takes over without a jump", () => {
  const loop = Array.from({ length: 16 }, (_, i) => ({ x: Math.cos((i / 16) * 6.283) * 40, z: Math.sin((i / 16) * 6.283) * 30 }));
  const auto = new AutoLoopBoatController(loop);
  auto.takeOver({ x: 55, z: 4, yaw: 2, speed: 12 });
  let px = 55;
  let pz = 4;
  for (let i = 0; i < 300; i += 1) {
    const s = auto.step(DT, i * DT);
    assert.ok(Math.hypot(s.x - px, s.z - pz) < 1, "step " + i);
    px = s.x;
    pz = s.z;
  }
});

test("boat: the partner's boat runs smoothly at 20 updates per second", () => {
  const remote = new RemoteBoatController({ x: 0, z: 0, yaw: 0, speed: 16, turnRate: 0 });
  const truth = { x: 0, z: 0, yaw: 0, speed: 16, turnRate: 0.6 };
  let worst = 0;
  for (let i = 0; i < 240; i += 1) {
    truth.yaw += truth.turnRate * DT;
    truth.x += Math.sin(truth.yaw) * truth.speed * DT;
    truth.z += Math.cos(truth.yaw) * truth.speed * DT;
    if (i % 3 === 0) remote.receive({ ...truth });
    const s = remote.step(DT, i * DT);
    if (i > 60) worst = Math.max(worst, Math.hypot(s.x - truth.x, s.z - truth.z));
  }
  assert.ok(worst < 0.6, "distance " + worst.toFixed(2));
});

console.log(`\n${passed} rider tests passed`);
