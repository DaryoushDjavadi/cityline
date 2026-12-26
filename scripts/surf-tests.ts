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
  waveSectionWeights,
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


// 5) 0.212.0 High-Res WaveSystem hollow Tube geometry & 4-section verification
assert.ok(SEG_ALONG >= 140 && SEG_CROSS >= 50, "Wave ribbon must be high-res (>= 140x50)");
const innerWall = crossBarrelProfile(0.36);
const ceiling = crossBarrelProfile(0.49);
const outerCrown = crossBarrelProfile(0.69);
const lipTip = crossBarrelProfile(0.58);
assert.ok(innerWall.z > 0.5 && lipTip.z < -3.5, "Hollow Tube must have >= 4m overhang from inner wall to lip tip");
assert.ok(outerCrown.y > ceiling.y + 0.1, "Outer lip crown must arch cleanly above inner ceiling without self-intersection");
const wBroken = waveSectionWeights(-8, 1, 60);
const wBarrel = waveSectionWeights(1.5, 1, 60);
const wShoulder = waveSectionWeights(32, 1, 60);
assert.ok(wBroken.broken > 0.7, "Behind peel point must be broken whitewater section");
assert.ok(wBarrel.barrel > 0.7, "At pocket/peel point must be deep hollow barrel section");
assert.ok(wShoulder.shoulder > 0.5, "Far ahead of pocket must flatten into rolling shoulder");

// Sample directly inside the hollow Tube on the active wave
const tubePos = sim.localToWorld(active0.peelAlong + 1.5 * spot.peelDir, active0.depthLocal + 1.8);
const tubeSample = sim.sampleSurface(tubePos.x, tubePos.z);
assert.ok(tubeSample.inTube, "Sampling under the curling lip in the barrel section must detect inTube=true");
assert.ok(tubeSample.tubeCeilingY > tubeSample.y + 1.35, "Hollow Tube must have >= 1.35m vertical clearance above ride surface");
console.log("surf-tests: ALL PASSED (spot, barrel curl, peeling wave, paddle -> catch -> carve -> kick-out)");
