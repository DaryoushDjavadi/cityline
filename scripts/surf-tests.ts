/**
 * 0.210: Fast unit tests for coastal breaking waves (surfWaves.ts)
 * and surfing state transitions (surfRide.ts: paddle -> catch -> surf -> kick-out -> paddle).
 */
import assert from "node:assert/strict";
import { createCity } from "../shared/src/index.ts";
import {
  SEG_ALONG,
  SEG_CROSS,
  SURF_WATER_Y,
  SurfWaveSim,
  crossBarrelProfile,
  crossOpenProfile,
  findSurfBreakSpot,
  findSurfSpots,
  makeWaveColumn,
  shapeWaveColumn,
} from "../client/src/render/surfWaves.ts";
import {
  createSurfPhysicsState,
  stepSurfPhysics,
} from "../client/src/walk/surfRide.ts";

// 1) Cross-section profiles: barrel lip overhangs/curls forward relative to open face
const openMid = crossOpenProfile(0.56);
const barrelLip = crossBarrelProfile(0.56);
assert.ok(barrelLip.z < openMid.z, "Barrel lip must curl forward (more negative z) over the wave face");
assert.ok(barrelLip.lip > 0.7, "Barrel crest must have strong lip highlight");

// 2) Auto-detect surf break spot on a real island map
const city = createCity(4242);
const spot = findSurfBreakSpot(city);
const shoreLen = Math.hypot(spot.shoreDirX, spot.shoreDirZ);
const alongLen = Math.hypot(spot.alongDirX, spot.alongDirZ);
assert.ok(Math.abs(shoreLen - 1) < 1e-4, "shoreDir must be unit length");
assert.ok(Math.abs(alongLen - 1) < 1e-4, "alongDir must be unit length");
assert.ok(Math.abs(spot.shoreDirX * spot.alongDirX + spot.shoreDirZ * spot.alongDirZ) < 1e-4, "shoreDir and alongDir must be orthogonal");

// 3) Wave sim rolls shoreward and peels laterally along the coast
const sim = new SurfWaveSim(spot);
const active0 = sim.waves.find((w) => w.active);
assert.ok(active0, "Pre-seeded surf break should have an active wave immediately");
const startDepth = active0.depthLocal;
const startPeel = active0.peelAlong;
for (let i = 0; i < 60; i += 1) sim.step(0.05); // 3 seconds
assert.ok(active0.depthLocal > startDepth + 5, "Wave must travel shoreward (+depthLocal)");
assert.ok((active0.peelAlong - startPeel) * spot.peelDir > 3, "Breaking peak must peel laterally in peelDir");

// Sample wave face peak height
const faceWorld = sim.localToWorld(active0.peelAlong + 3 * spot.peelDir, active0.depthLocal + 1.4);
const sample = sim.sampleSurface(faceWorld.x, faceWorld.z);
assert.ok(sample.y > SURF_WATER_Y + 0.9, `Wave face must rise well above sea level, got y=${sample.y.toFixed(2)}`);
assert.ok(sample.ny > 0.2 && sample.ny <= 1.0, "Surface normal must point upward");

// 4) Full surfing state machine: paddling -> catch wave -> surfing -> carve score -> kick-out -> paddling
const st = createSurfPhysicsState(spot);
assert.equal(st.mode, "paddling", "Session must start in paddling mode");

// Place surfer right on the active wave's green shoulder facing with the wave & peel
const catchPos = sim.localToWorld(active0.peelAlong + 4 * spot.peelDir, active0.depthLocal + 2.2);
st.x = catchPos.x;
st.z = catchPos.z;
st.yaw = Math.atan2(
  spot.shoreDirX * 0.7 + spot.alongDirX * spot.peelDir * 0.7,
  spot.shoreDirZ * 0.7 + spot.alongDirZ * spot.peelDir * 0.7,
);

let caught = false;
for (let i = 0; i < 50; i += 1) {
  sim.step(0.05);
  stepSurfPhysics(st, sim, { steer: 0, throttle: 1, actionHeld: false, actionPressed: i === 6 }, 0.05);
  if (st.mode === "surfing") {
    caught = true;
    break;
  }
}
assert.ok(caught, "Paddling on an incoming wave face must transition into surfing mode");
assert.equal(st.waveCount, 1, "waveCount should increment on wave catch");

// Carve while surfing for 1.5s and accumulate score
for (let i = 0; i < 30; i += 1) {
  sim.step(0.05);
  stepSurfPhysics(st, sim, { steer: i < 15 ? 0.65 : -0.65, throttle: 0.4, actionHeld: false, actionPressed: false }, 0.05);
}
assert.ok(st.score + st.rideScore > 10, "Surfing the wave face must earn ride score");

// Kick-out back to paddling so the player can paddle back out to the lineup
stepSurfPhysics(st, sim, { steer: 0, throttle: 0, actionHeld: true, actionPressed: true }, 0.05);
assert.equal(st.mode, "paddling", "Kick-out must smoothly return surfer to paddling mode");
assert.equal(st.event, "kickout", "Kick-out event should fire");


// 5) Hollow tube geometry and the way one slice changes from shoulder to whitewater
assert.ok(SEG_ALONG >= 70 && SEG_CROSS >= 28, "Wave ribbon must be fine enough for a round lip");
const inner = Array.from({ length: 40 }, (_, k) => crossBarrelProfile(k / 80));
const wall = Math.max(...inner.map((p) => p.z));
const tip = crossBarrelProfile(7 / 12);
assert.ok(wall - tip.z > 2.6, `Hollow tube must overhang by 2.6 m, got ${(wall - tip.z).toFixed(2)}`);
const column = makeWaveColumn();
const slice = (ahead: number, hollow = 1) => {
  shapeWaveColumn(column, ahead, 3, hollow, 90, 0, 0);
  return { ...column };
};
assert.ok(slice(-25).broken > 0.9, "Behind the breaking point there must be whitewater");
assert.ok(slice(-4).thrown > 0.7 && slice(-4).broken < 0.4, "Right behind the breaking point the lip must be thrown and the tube open");
assert.ok(slice(-4, 0.2).broken > slice(-4).broken, "Soft sections must crumble earlier than hollow ones");
assert.ok(slice(45).height < slice(4).height * 0.7 && slice(45).thrown === 0, "Far ahead the wave must flatten into a shoulder");

// A surfer can ride inside the tube: search one full wave for such a spot
const tubeSim = new SurfWaveSim(spot);
let tube = false;
for (let i = 0; i < 1600 && !tube; i += 1) {
  tubeSim.step(0.05);
  for (const wave of tubeSim.waves) {
    if (!wave.active) continue;
    for (let back = 1; back <= 6 && !tube; back += 1) {
      for (let depth = 0; depth <= 4 && !tube; depth += 0.5) {
        const at = tubeSim.localToWorld(wave.peelAlong - back * spot.peelDir, wave.depthLocal + depth);
        tube = tubeSim.sampleSurface(at.x, at.z).inBarrel;
      }
    }
  }
}
assert.ok(tube, "Every spot must offer a rideable tube within 80 s");
// 6) 0.214: the wave sets the pace. Hands off stays in the pocket, a short stall brings the tube, a long one the fall, pumping gets away
function ride(at: typeof spot, throttle: (ahead: number) => number): { seconds: number; tube: number; end: string; ahead: number } {
  const wave = new SurfWaveSim(at);
  const pick = () => wave.waves.find((w) => w.active && w.ride > 0.05 && w.ride < 0.35);
  for (let i = 0; i < 2000 && !pick(); i += 1) wave.step(0.05);
  const w = pick()!;
  const s = createSurfPhysicsState(at);
  const along = w.peelAlong + 5 * at.peelDir;
  const start = wave.localToWorld(along, wave.crestDepth(w, along) + 1.6);
  s.x = start.x;
  s.z = start.z;
  s.yaw = Math.atan2(at.shoreDirX * 0.5 + at.alongDirX * at.peelDir * 0.8, at.shoreDirZ * 0.5 + at.alongDirZ * at.peelDir * 0.8);
  const out = { seconds: 0, tube: 0, end: "", ahead: 0 };
  for (let i = 0; i < 700; i += 1) {
    wave.step(1 / 30);
    const here = wave.worldToLocal(s.x, s.z);
    const ahead = (here.along - w.peelAlong) * at.peelDir;
    const up = Math.max(-0.7, Math.min(0.9, (1.6 - (here.depth - wave.crestDepth(w, here.along))) * 0.3));
    const want = Math.atan2(at.shoreDirX * up + at.alongDirX * at.peelDir, at.shoreDirZ * up + at.alongDirZ * at.peelDir);
    const off = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
    const paddling = s.mode === "paddling";
    stepSurfPhysics(s, wave, { steer: Math.max(-1, Math.min(1, -off * 3)), throttle: paddling ? 1 : throttle(ahead), actionHeld: false, actionPressed: paddling && i % 10 === 0 }, 1 / 30);
    if (s.mode === "surfing") {
      out.seconds += 1 / 30;
      if (s.inBarrel) out.tube += 1 / 30;
      if (Math.abs(out.seconds - 6) < 0.02) out.ahead = ahead;
    }
    if (s.event === "wipeout" || s.event === "wave_end") {
      out.end = s.event;
      break;
    }
  }
  return out;
}
const spots = findSurfSpots(city);
const reef = spots.find((s) => s.style.name === "Röhrenriff") ?? spots[0]!;
const idle = ride(reef, () => 0);
assert.ok(idle.seconds > 8 && idle.ahead > 1 && idle.ahead < 9, `Hands off must stay close to the pocket, got ${idle.ahead.toFixed(1)} m after 6 s, ${idle.seconds.toFixed(1)} s`);
const tubed = ride(reef, (ahead) => (ahead > -1.6 ? -1 : ahead < -2.6 ? 1 : 0));
assert.ok(tubed.tube > 1.5 && tubed.end === "wave_end", `Short stalls must give a real tube ride, got ${tubed.tube.toFixed(1)} s, ${tubed.end}`);
assert.equal(ride(reef, () => -1).end, "wipeout", "Stalling all the time must end in the whitewater");
assert.ok(ride(reef, () => 1).ahead > idle.ahead + 1.5, "Pumping must get away from the lip");

// 7) 0.214: every break stays at least 100 m away from land, on different islands
for (const seed of [4242, 7, 99]) {
  const island = createCity(128, 128, { seed });
  const found = findSurfSpots(island);
  let nearest = Infinity;
  for (const s of found) {
    for (let i = 0; i < island.terrain.length; i += 1) {
      if (island.terrain[i] === 1) continue;
      const lx = (i % island.width - island.width / 2 + 0.5) * 10 - s.originX;
      const lz = (Math.floor(i / island.width) - island.height / 2 + 0.5) * 10 - s.originZ;
      const along = Math.max(0, Math.abs(lx * s.alongDirX + lz * s.alongDirZ) - s.zoneLength * 0.4);
      const depth = Math.max(0, Math.abs(lx * s.shoreDirX + lz * s.shoreDirZ) - s.zoneDepth * 0.5);
      nearest = Math.min(nearest, Math.hypot(along, depth));
    }
  }
  console.log(`seed ${seed}: ${found.length} spots, nearest land ${nearest.toFixed(0)} m, ${found.map((s) => `${s.style.name} (${s.originX.toFixed(0)}, ${s.originZ.toFixed(0)})`).join(" · ")}`);
  assert.ok(found.length >= 2, "An island needs several breaks");
  assert.ok(nearest >= 90, `Breaks must stay 100 m offshore, got ${nearest.toFixed(0)}`);
}

console.log("surf-tests: ALL PASSED (spot, barrel curl, peeling wave, paddle -> catch -> carve -> kick-out)");
