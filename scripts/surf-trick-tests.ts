/** Two-stick surfing: crouched turns are tighter, ollies from anywhere, flips and grabs, grinding on the lip, standing up without a wave. */
import assert from "node:assert/strict";
import { createCity } from "../shared/src/index.ts";
import { SURF_WATER_Y, SurfWaveSim, faceWidth, findSurfSpots } from "../client/src/render/surfWaves.ts";
import { createSurfPhysicsState, stepSurfPhysics, type SurfPhysicsInput, type SurfPhysicsState } from "../client/src/walk/surfRide.ts";

const dt = 1 / 30;
const fails: string[] = [];
const soft = (ok: boolean, text: string): void => { if (!ok) fails.push(text); };
type Pad = Partial<SurfPhysicsInput>;

/** Surfer on a wave that just begins to break. */
function onWave(at: ReturnType<typeof findSurfSpots>[number]): { sim: SurfWaveSim; s: SurfPhysicsState; go: (pad: Pad) => ReturnType<typeof stepSurfPhysics> } {
  const sim = new SurfWaveSim(at);
  const pick = () => sim.waves.find((w) => w.active && w.ride > 0.08 && w.ride < 0.3);
  for (let i = 0; i < 2000 && !pick(); i += 1) sim.step(0.05);
  const w = pick()!;
  const s = createSurfPhysicsState(at);
  const along = w.peelAlong + 9 * at.peelDir;
  const p = sim.localToWorld(along, sim.crestDepth(w, along) + 1.9 * Math.max(1, faceWidth(w.peakHeight) / 1.6));
  s.x = p.x;
  s.z = p.z;
  s.yaw = Math.atan2(at.shoreDirX * 0.5 + at.alongDirX * at.peelDir * 0.8, at.shoreDirZ * 0.5 + at.alongDirZ * at.peelDir * 0.8);
  const go = (pad: Pad) => {
    sim.step(dt);
    return stepSurfPhysics(s, sim, { steer: 0, throttle: 0, actionHeld: false, actionPressed: false, ...pad }, dt);
  };
  for (let i = 0; i < 60 && s.mode !== "surfing"; i += 1) go({ throttle: 1 });
  for (let i = 0; i < 30; i += 1) go({});
  return { sim, s, go };
}

for (const seed of [4242, 7]) {
  for (const at of findSurfSpots(createCity(128, 128, { seed }))) {
    const name = `${seed} ${at.style.name}`;
    // Tighter with bent knees
    const turn = (crouch: number): number => {
      const { s, go } = onWave(at);
      let most = 0;
      for (let i = 0; i < 12; i += 1) {
        go({ steer: at.peelDir, crouch });
        most = Math.max(most, Math.abs(s.yawRate));
      }
      return most;
    };
    soft(turn(1) > turn(0) * 1.2, `${name}: crouching must turn faster, ${turn(1).toFixed(1)} vs ${turn(0).toFixed(1)}`);

    // Ollie out of the wall, a stronger one flies higher; landing by itself
    const jump = (pop: number, pad: (t: number) => Pad): { end: string; high: number; s: SurfPhysicsState } => {
      const { s, go } = onWave(at);
      const y = s.y;
      go({ pop });
      let high = 0;
      let end = "";
      for (let i = 0; i < 90; i += 1) {
        const was = s.air;
        go(pad(i * dt));
        high = Math.max(high, s.y - y);
        if (was && !s.air) { end = s.event || s.mode; break; }
      }
      return { end, high, s };
    };
    const low = jump(0.35, () => ({}));
    const high = jump(1, () => ({}));
    soft(low.end === "air_land" && high.end === "air_land", `${name}: an ollie must land, ${low.end} / ${high.end}`);
    const roll = jump(1, (t) => (t < 0.55 ? { roll: 1 } : {}));
    soft(roll.end === "wipeout" || roll.s.airFlips === 1, `${name}: a roll counts or falls, ${roll.end} ${roll.s.airFlips}`);
    const grab = jump(1, () => ({ grab: "indy" }));
    soft(grab.end === "air_land" && grab.s.grabTime > 0.3 && grab.s.airPoints > high.s.airPoints, `${name}: a grab brings points`);

    // Grind: up to the lip with bent knees, then along it
    const g = onWave(at);
    let start = -1;
    for (let i = 0; i < 260 && start < 0; i += 1) {
      const q = g.go({ aim: q0(g.s), crouch: 1 });
      if (g.s.grind) start = i;
      if (g.s.mode !== "surfing") break;
      void q;
    }
    soft(start >= 0, `${name}: the lip must take a board`);
    if (start >= 0) {
      let time = 0;
      let off = 0;
      while (g.s.grind && time < 8) {
        const q = g.go({ crouch: 1 });
        time = g.s.grind ? g.s.grindTime : time;
        if (g.s.grind && g.s.grindTime > 0.4) off = Math.max(off, Math.abs(q.relDepth), q.y - 0.8 - g.s.y);
        if (time > 1.5) break;
      }
      soft(time > 0.6, `${name}: the grind must last, ${time.toFixed(1)} s`);
      soft(off < 1.4 && g.s.y > SURF_WATER_Y + 1, `${name}: the board must stay on the edge, ${off.toFixed(1)} m beside it`);
      if (g.s.grind) {
        g.go({ pop: 1 });
        soft(g.s.air && g.s.event === "grind_end" && g.s.trick === "grind", `${name}: an ollie leaves the grind`);
        let end = "";
        for (let i = 0; i < 90 && g.s.air; i += 1) { g.go({}); end = g.s.event; }
        soft(end === "air_land", `${name}: and lands on the wall, ${end}`);
      }
    }
  }
}

/** Straight along the wave, a little up. */
function q0(s: SurfPhysicsState): { along: number; up: number } {
  return s.rideTime % 3 < 1 ? { along: 0.8, up: -0.6 } : { along: 0.9, up: 0.3 };
}

// Take-off on calm water: stands up at once and lies down again soon
{
  const at = findSurfSpots(createCity(128, 128, { seed: 7 }))[0]!;
  const sim = new SurfWaveSim(at);
  const s = createSurfPhysicsState(at);
  const p = sim.localToWorld(at.zoneLength * 1.4, 0);
  s.x = p.x;
  s.z = p.z;
  const pad = { steer: 0, throttle: 1, actionHeld: false, actionPressed: false };
  stepSurfPhysics(s, sim, { ...pad, takeoff: true }, dt);
  assert.equal(s.mode, "surfing", "Take-off must work everywhere");
  let t = 0;
  while (s.mode === "surfing" && t < 5) { sim.step(dt); stepSurfPhysics(s, sim, { ...pad, takeoff: false }, dt); t += dt; }
  assert.equal(s.event, "lie_down");
  assert.ok(t > 0.7 && t < 2.5, `Without a wave the surfer lies down again soon, ${t.toFixed(1)} s`);
  assert.equal(s.waveCount, 0, "That was no wave");
}

assert.deepEqual(fails, []);
console.log("surf-trick-tests ok");
