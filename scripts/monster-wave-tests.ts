/** Bigger waves everywhere and one beach with giants: heights, room between waves, catching and riding them. */
import assert from "node:assert/strict";
import { createCity, islandPlace, seaState } from "../shared/src/index.ts";
import { SURF_WATER_Y, SurfWaveSim, giantOf, findSurfSpots } from "../client/src/render/surfWaves.ts";
import { createSurfPhysicsState, stepSurfPhysics } from "../client/src/walk/surfRide.ts";
import { makeSurfGuide, readSurfGuide } from "../client/src/walk/surfGuide.ts";

const dt = 1 / 30;
const say = process.argv.includes("-v");
const fails: string[] = [];
const soft = (ok: boolean, text: string): void => { if (!ok) fails.push(text); };

{
  const sims = findSurfSpots(createCity(128, 128, { seed: 7 })).map((spot) => new SurfWaveSim(spot));
  assert.equal(giantOf(sims), sims.at(-1), "one beach has the giants");
  sims.at(-1)!.calm = true;
  assert.equal(giantOf(sims), sims.at(-2), "a harbour there moves them to another beach");
  for (const sim of sims.slice(1)) sim.calm = true;
  assert.equal(giantOf(sims), null, "the only open beach keeps its normal waves");
}

for (const seed of [4242, 7]) {
  const spots = findSurfSpots(createCity(128, 128, { seed }));
  for (const [k, spot] of spots.entries()) {
    for (const hours of [5, 60]) {
      const monster = k === spots.length - 1;
      const name = `${seed} ${monster ? "monster" : spot.style.name} ${hours}`;
      const sim = new SurfWaveSim(spot);
      sim.setMonster(monster);
      sim.setSea(seaState(islandPlace(seed), hours));
      // Highest water and the distance between breaking waves over two minutes
      let high = 0;
      let gap = Infinity;
      for (let i = 0; i < 3600; i += 1) {
        sim.step(dt);
        if (i < 1500 || i % 15) continue;
        const live = sim.waves.filter((w) => w.active && w.envelope > 0.5);
        for (const w of live) {
          const at = w.peelAlong + 4 * spot.peelDir;
          const p = sim.localToWorld(at, sim.crestDepth(w, at));
          high = Math.max(high, sim.heightAt(p.x, p.z) - SURF_WATER_Y);
          for (const o of live) if (o !== w) gap = Math.min(gap, Math.abs(o.depthLocal - w.depthLocal));
        }
      }
      const st = createSurfPhysicsState(spot);
      st.x = spot.lineupX;
      st.z = spot.lineupZ;
      const g = makeSurfGuide();
      let caught = -1;
      let seconds = 0;
      let on = 0;
      let end = "";
      let speed = 0;
      for (let i = 0; i < 140 / dt; i += 1) {
        sim.step(dt);
        const s = sim.sampleSurface(st.x, st.z);
        if (st.mode === "paddling") {
          readSurfGuide(g, sim, st.x, st.z, s.onFace && s.relDepth > -4.3);
          const off = Math.atan2(Math.sin(Math.atan2(g.goX, g.goZ) - st.yaw), Math.cos(Math.atan2(g.goX, g.goZ) - st.yaw));
          stepSurfPhysics(st, sim, { steer: Math.max(-1, Math.min(1, -off * 2.4)), throttle: g.phase === "wait" ? 0 : 1, actionHeld: false, actionPressed: false, diveHeld: g.phase === "dive" && g.eta < 0.3, takeoff: st.takeoffOpen && s.relDepth > -2.6 }, dt);
          if (st.mode === "surfing") caught = i * dt;
        } else {
          stepSurfPhysics(st, sim, { steer: 0, aim: { along: 0, up: 0 }, throttle: 0, actionHeld: false, actionPressed: false, takeoff: false }, dt);
          seconds += dt;
          if (s.onFace) on += dt;
          speed = Math.max(speed, st.trim);
          if (st.event === "wave_end" || st.event === "wipeout") { end = st.event; break; }
        }
      }
      if (say) console.log(name, `ø ${sim.metres.toFixed(1)} m, höchstens ${high.toFixed(1)} m, Abstand ${gap.toFixed(0)} m, erwischt nach ${caught.toFixed(0)} s, Ritt ${seconds.toFixed(0)} s, ${end}, Tempo ${speed.toFixed(1)}`);
      soft(high > (monster ? 9 : 3), `${name}: too small, ${high.toFixed(1)} m`);
      soft(gap > (monster ? 24 : 14), `${name}: waves too close, ${gap.toFixed(0)} m`);
      soft(caught >= 0, `${name}: the guide must lead onto a wave`);
      soft(seconds > 10 && end === "wave_end" && on / seconds > 0.85, `${name}: hands off the ride must last, ${seconds.toFixed(1)} s, ${end}, on the wall ${(on / seconds * 100).toFixed(0)} %`);
    }
  }
}
assert.deepEqual(fails, []);
console.log("monster-wave-tests ok");
