/** The halfpipe of the snow park is solid: up the wall, over the coping, back in; and no way through from outside. */
import assert from "node:assert/strict";
import { ServiceKind, type FunparkObstacle } from "../shared/src/index.ts";
import { dropIn, enterPipe, pipeAt, pipeHeight, pipePose, PIPE_LIP, stepPipe } from "../client/src/walk/snowPipe.ts";

for (const yaw of [0, 0.7, 2.4, -1.9]) {
  const pipe: FunparkObstacle = { cell: 1, kind: ServiceKind.FunparkPipe, x: 30, y: 12, z: -40, yaw, rise: 0, across: 0, len: 9, scale: 1 };
  const at = (along: number, across: number): [number, number] => [30 + Math.sin(yaw) * along + Math.cos(yaw) * across, -40 + Math.cos(yaw) * along - Math.sin(yaw) * across];
  const floor = pipeHeight([pipe], ...at(0, 0));
  assert.ok(pipeHeight([pipe], ...at(0, PIPE_LIP)) - floor > 2, "walls are two metres high");
  assert.equal(pipeHeight([pipe], ...at(5, 0)), -Infinity);
  assert.equal(pipeAt([pipe], ...at(0, 4.3)), null, "the deck is not the wall");
  // Straight at the wall with 9 m/s
  const [x, z] = at(0, 0);
  const ride = enterPipe(pipe, x, z, Math.cos(yaw) * 9, -Math.sin(yaw) * 9, null);
  let state = "in";
  let last = pipePose(ride).y;
  for (let k = 0; k < 200 && state === "in"; k += 1) {
    state = stepPipe(ride, 1 / 60, 0, 0);
    const pose = pipePose(ride);
    assert.ok(Math.abs(pose.y - pipeHeight([pipe], pose.x, pose.z)) < 0.02 || state !== "in", "always on the snow");
    assert.ok(pose.y - last < 0.35, "no jumps in height");
    last = pose.y;
  }
  assert.equal(state, "lip");
  // Flight and back onto the same wall
  const lip = pipePose(ride);
  const air = { x: lip.x, y: lip.y, z: lip.z, vy: lip.vy * 1.15 + 1.5, ...dropIn(ride) };
  let high = 0;
  let steps = 0;
  do {
    air.vy -= 21.5 / 60;
    air.x += air.vx / 60;
    air.z += air.vz / 60;
    air.y += air.vy / 60;
    high = Math.max(high, air.y - lip.y);
    steps += 1;
  } while (air.y > pipeHeight([pipe], air.x, air.z) && steps < 300);
  assert.ok(high > 0.7, `air above the coping: ${high.toFixed(2)}`);
  assert.equal(pipeAt([pipe], air.x, air.z), pipe, "lands on the wall, not on the deck");
  const back = enterPipe(pipe, air.x, air.z, air.vx, air.vz, air.vy);
  assert.ok(back.vs * back.arc < 0 && Math.abs(back.vs) > 5, "falling turns into speed towards the middle");
  // Too slow: rolls back without leaving
  const slow = enterPipe(pipe, x, z, Math.cos(yaw) * 4, -Math.sin(yaw) * 4, null);
  for (let k = 0; k < 90; k += 1) assert.notEqual(stepPipe(slow, 1 / 60, 0, 0), "lip");
}
console.log("snow-pipe-tests ok");
