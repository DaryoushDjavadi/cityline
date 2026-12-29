/** A surfer who only follows the surf guide must catch waves at every break, from everywhere. */
import assert from "node:assert/strict";
import { createCity, seaState, spotSurf, islandPlace } from "../shared/src/index.ts";
import { SurfWaveSim, faceWidth, findSurfSpots } from "../client/src/render/surfWaves.ts";
import { createSurfPhysicsState, stepSurfPhysics } from "../client/src/walk/surfRide.ts";
import { LIFT, makeSurfGuide, readSurfGuide } from "../client/src/walk/surfGuide.ts";

const dt = 1 / 30;
let runs = 0;
let missed = 0;
const times: number[] = [];
const etaErr: number[] = [];
for (const seed of [4242, 7]) {
  const city = createCity(128, 128, { seed });
  for (const spot of findSurfSpots(city)) {
    for (const start of ["launch", "lineup", "far", "outside"] as const) {
      const sim = new SurfWaveSim(spot);
      sim.surf = spotSurf(seaState(islandPlace(seed), 5), spot.shoreDirX, spot.shoreDirZ);
      for (let i = 0; i < 300; i += 1) sim.step(dt);
      const st = createSurfPhysicsState(spot);
      if (start === "lineup") { st.x = spot.lineupX; st.z = spot.lineupZ; }
      if (start === "far") { const w = sim.localToWorld(spot.zoneLength * 1.1, -10); st.x = w.x; st.z = w.z; }
      if (start === "outside") { const w = sim.localToWorld(0, -spot.zoneDepth * 0.7); st.x = w.x; st.z = w.z; }
      const g = makeSurfGuide();
      let caught = -1;
      let calls: { t: number; eta: number; wave: number } | null = null;
      const seen: string[] = [];
      for (let i = 0; i < 90 / dt; i += 1) {
        sim.step(dt);
        const s0 = sim.sampleSurface(st.x, st.z);
        readSurfGuide(g, sim, st.x, st.z, s0.onFace && s0.relDepth > -4.3);
        if (seen[seen.length - 1] !== g.phase) seen.push(g.phase);
        if ((g.phase === "wait" || g.phase === "paddle") && !calls && !s0.onFace) calls = { t: i * dt, eta: g.eta, wave: g.wave };
        // The countdown means the moment the water lifts the board, 4.3 m in front of the crest of a usual wave
        if (calls && s0.waveIndex === calls.wave && s0.relDepth > -LIFT * Math.max(1, faceWidth(sim.waves[calls.wave]!.peakHeight) / 1.4)) { etaErr.push(i * dt - calls.t - calls.eta); calls = null; }
        else if (calls && g.phase !== "wait" && g.phase !== "paddle") calls = null;
        const off = Math.atan2(Math.sin(Math.atan2(g.goX, g.goZ) - st.yaw), Math.cos(Math.atan2(g.goX, g.goZ) - st.yaw));
        stepSurfPhysics(st, sim, {
          steer: Math.max(-1, Math.min(1, -off * 2.4)),
          throttle: g.phase === "wait" ? 0 : 1,
          actionHeld: false, actionPressed: g.phase === "up", diveHeld: g.phase === "dive" && g.eta < 0.3,
        }, dt);
        if (st.mode === "surfing") { caught = i * dt; break; }
      }
      runs += 1;
      if (caught < 0) missed += 1; else times.push(caught);
      if (process.argv.includes("-v")) console.log(seed, spot.style.name, start, caught.toFixed(1), seen.slice(0, 14).join(">"));
    }
  }
}
times.sort((a, b) => a - b);
if (process.argv.includes("-v")) console.log("eta", etaErr.map((e) => e.toFixed(1)).join(" "));
for (let i = 0; i < etaErr.length; i += 1) etaErr[i] = Math.abs(etaErr[i]!);
etaErr.sort((a, b) => a - b);
console.log(`${runs} runs, ${missed} without a wave, first wave after ${times[Math.floor(times.length / 2)]!.toFixed(0)} s (latest ${times.at(-1)!.toFixed(0)} s), countdown off by ${etaErr[Math.floor(etaErr.length / 2)]?.toFixed(1)} s (${etaErr.length}x)`);
assert.equal(missed, 0, "following the guide always ends on a wave");
assert.ok(etaErr[Math.floor(etaErr.length / 2)]! < 1.2, "the countdown is right");
console.log("surf-guide-tests: ok");

// Take-off by hand: the wave carries the lying surfer long enough to choose the moment, and nobody stands up without the button
{
  const city = createCity(128, 128, { seed: 7 });
  let open = 0;
  let tries = 0;
  for (const spot of findSurfSpots(city)) {
    for (const press of [false, true]) {
      const sim = new SurfWaveSim(spot);
      sim.surf = spotSurf(seaState(islandPlace(7), 5), spot.shoreDirX, spot.shoreDirZ);
      for (let i = 0; i < 300; i += 1) sim.step(dt);
      const st = createSurfPhysicsState(spot);
      st.x = spot.lineupX;
      st.z = spot.lineupZ;
      const g = makeSurfGuide();
      let was = false;
      let stood = false;
      for (let i = 0; i < 90 / dt; i += 1) {
        sim.step(dt);
        const s0 = sim.sampleSurface(st.x, st.z);
        readSurfGuide(g, sim, st.x, st.z, s0.onFace && s0.relDepth > -4.3);
        const to = Math.atan2(g.goX, g.goZ) - st.yaw;
        const off = Math.atan2(Math.sin(to), Math.cos(to));
        stepSurfPhysics(st, sim, {
          steer: Math.max(-1, Math.min(1, -off * 2.4)),
          throttle: g.phase === "wait" ? 0 : 1,
          actionHeld: false, actionPressed: false, diveHeld: false,
          takeoff: press && st.takeoffOpen && s0.relDepth > -2.6,
        }, dt);
        if (st.takeoffOpen) { was = true; if (!press) open += dt; }
        if (st.mode === "surfing") { stood = true; break; }
        if (!press && was && !st.takeoffOpen) break;
      }
      assert.equal(stood, press, press ? "Take-off must work while the wave carries the board" : "Nobody stands up without pressing take-off");
    }
    tries += 1;
  }
  assert.ok(open / tries > 2, `Time to press take-off is too short: ${(open / tries).toFixed(1)} s`);
  console.log(`surf-guide-tests: take-off window ${(open / tries).toFixed(1)} s on average`);
}
