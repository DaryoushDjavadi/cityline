/**
 * 0.210: Fast unit tests for coastal breaking waves (surfWaves.ts)
 * and surfing state transitions (surfRide.ts: paddle -> catch -> surf -> kick-out -> paddle).
 */
import assert from "node:assert/strict";
import { createCity, seaState, spotSurf } from "../shared/src/index.ts";
import {
  SEG_ALONG,
  SEG_CROSS,
  SURF_WATER_Y,
  SurfWaveSim,
  crossBarrelProfile,
  crossOpenProfile,
  faceWidth,
  findSurfBreakSpot,
  findSurfSpots,
  makeWaveColumn,
  shapeWaveColumn,
} from "../client/src/render/surfWaves.ts";
import {
  createSurfPhysicsState,
  stepSurfPhysics,
} from "../client/src/walk/surfRide.ts";
const fails: string[] = [];
const soft = (ok: boolean, text: string): void => { if (!ok) fails.push(text); };

// 1) Cross-section profiles: barrel lip overhangs/curls forward relative to open face
const openMid = crossOpenProfile(0.62);
const barrelLip = crossBarrelProfile(0.62);
assert.ok(barrelLip.z < openMid.z, "Barrel lip must curl forward (more negative z) over the wave face");
assert.ok(barrelLip.lip > 0.7, "Barrel crest must have strong lip highlight");

// 2) Auto-detect surf break spot on a real island map
const city = createCity(128, 128, { seed: 4242 });
const spot = findSurfBreakSpot(city);
const shoreLen = Math.hypot(spot.shoreDirX, spot.shoreDirZ);
const alongLen = Math.hypot(spot.alongDirX, spot.alongDirZ);
assert.ok(Math.abs(shoreLen - 1) < 1e-4, "shoreDir must be unit length");
assert.ok(Math.abs(alongLen - 1) < 1e-4, "alongDir must be unit length");
assert.ok(Math.abs(spot.shoreDirX * spot.alongDirX + spot.shoreDirZ * spot.alongDirZ) < 1e-4, "shoreDir and alongDir must be orthogonal");

// 3) Wave sim rolls shoreward and peels laterally along the coast
const sim = new SurfWaveSim(spot);
const active0 = sim.waves.find((w) => w.active && w.progress > 0.1 && w.progress < 0.3);
assert.ok(active0, "Pre-seeded surf break should have an active wave immediately");
const startDepth = active0.depthLocal;
const startPeel = active0.peelAlong;
for (let i = 0; i < 60; i += 1) sim.step(0.05); // 3 seconds
assert.ok(active0.depthLocal > startDepth + 5, "Wave must travel shoreward (+depthLocal)");
assert.ok((active0.peelAlong - startPeel) * spot.peelDir > 3, "Breaking peak must peel laterally in peelDir");

// Sample wave face peak height
const faceAlong = active0.peelAlong + 3 * spot.peelDir;
const faceWorld = sim.localToWorld(faceAlong, sim.crestDepth(active0, faceAlong) + 1.2);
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
const tip = crossBarrelProfile(9 / 14);
assert.ok(wall - tip.z > 2.6, `Hollow tube must overhang by 2.6 m, got ${(wall - tip.z).toFixed(2)}`);
const column = makeWaveColumn();
const slice = (ahead: number, hollow = 1) => {
  shapeWaveColumn(column, ahead, 3, hollow, 90, 0, 0);
  return { ...column };
};
assert.ok(slice(-46).broken > 0.9 && slice(-34).broken < 0.05 && slice(-34).thrown > 0.95, "A long open tube, whitewater behind it");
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
  for (let i = 0; i < 2200; i += 1) {
    wave.step(1 / 30);
    const here = wave.worldToLocal(s.x, s.z);
    const ahead = (here.along - w.peelAlong) * at.peelDir;
    const up = Math.max(-0.7, Math.min(0.9, (1.6 - (here.depth - wave.crestDepth(w, here.along)) / Math.max(1, faceWidth(w.peakHeight) / 1.2)) * 0.3));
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
for (const seed of [4242, 7, 99, 1234]) {
  for (const at of findSurfSpots(createCity(128, 128, { seed }))) {
    const name = `${seed} ${at.style.name}`;
    const idle = ride(at, () => 0);
    soft(idle.seconds > 7 && idle.ahead > 0 && idle.ahead < 17, `${name}: hands off must drift gently without flying away, got ${idle.ahead.toFixed(1)} m after 6 s, ${idle.seconds.toFixed(1)} s`);
    const away = ride(at, () => 1);
    soft(away.ahead > idle.ahead + 1.2, `${name}: pumping must get away from the lip, ${away.ahead.toFixed(1)} vs ${idle.ahead.toFixed(1)}`);
    if (at.style.name !== "Tube-Riff") continue;
    const stall = ride(at, () => -1);
    soft(stall.end === "wipeout" || stall.seconds < 8, `${name}: stalling all the time must end in the whitewater, ${stall.end} after ${stall.seconds.toFixed(1)} s`);
    const tubed = ride(at, (ahead) => (ahead > -1.6 ? -1 : ahead < -2.6 ? 1 : 0));
    soft(tubed.tube > 1.5 && tubed.end === "wave_end", `${name}: short stalls must give a real tube ride, got ${tubed.tube.toFixed(1)} s, ${tubed.end}`);
  }
}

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
  soft(found.length >= 2, "An island needs several breaks");
  soft(nearest >= 90, `Breaks must stay 100 m offshore, got ${nearest.toFixed(0)}`);
}

// 8) 0.217: swell. The north gets the bigger days, the coast that faces the swell the better waves, and it changes
{
  const place = (north: number, east: number) => ({ north, east, label: "" });
  const mean = (p: ReturnType<typeof place>) => {
    let sum = 0;
    for (let h = 0; h < 2000; h += 1) sum += seaState(p, h * 0.5).size;
    return sum / 2000;
  };
  const north = mean(place(0.9, -0.2));
  const southEast = mean(place(-0.7, 0.7));
  soft(north > southEast * 1.25, `Northern islands need the better swell, ${north.toFixed(2)} vs ${southEast.toFixed(2)}`);
  let southEastWins = 0;
  const seen = new Set<number>();
  for (let h = 0; h < 2000; h += 1) {
    if (seaState(place(-0.7, 0.7), h * 0.5).size > seaState(place(0.9, -0.2), h * 0.5).size) southEastWins += 1;
    seen.add(spotSurf(seaState(place(0.9, -0.2), h * 0.5), 0, 1).stars);
  }
  soft(southEastWins > 40 && southEastWins < 800, `Sometimes the south-east must be better, got ${southEastWins} of 2000`);
  soft(seen.size >= 4, "The same coast must have weak and strong days");
  const day = seaState(place(0.9, -0.2), 5);
  soft(spotSurf(day, day.toX, day.toZ).height > spotSurf(day, -day.toX, -day.toZ).height + 0.1, "The coast facing the swell gets the bigger waves");
}

// 9) 0.217: waves come irregularly, never run into each other and never lie exactly parallel
{
  const wave = new SurfWaveSim(spot);
  const starts: number[] = [];
  const skews = new Set<string>();
  const known = new Set<object>();
  let t = 0;
  let closest = Infinity;
  for (let i = 0; i < 8000; i += 1) {
    wave.step(0.05);
    t += 0.05;
    const live = wave.waves.filter((w) => w.active);
    for (const w of wave.waves) {
      if (!w.active) known.delete(w);
      else if (!known.has(w)) {
        known.add(w);
        starts.push(t);
        skews.add(w.skew.toFixed(3));
      }
    }
    for (const a of live) for (const b of live) if (a !== b && a.envelope > 0.4 && b.envelope > 0.4) closest = Math.min(closest, Math.abs(a.depthLocal - b.depthLocal));
  }
  const gaps = starts.slice(4).map((s, i) => s - starts[i + 3]!);
  soft(Math.max(...gaps) - Math.min(...gaps) > 2, "Gaps between waves must vary");
  soft(closest > 12, `Waves must keep their distance, got ${closest.toFixed(1)} m`);
  soft(skews.size > starts.length * 0.8, "Every wave lies a bit differently");
}

// 10) 0.217: duck dive. Paddling straight out, going under gets further than taking the whitewater on the head
function paddleOut(at: typeof spot, duck: boolean): { depth: number; washed: number; through: number } {
  const wave = new SurfWaveSim(at);
  for (let i = 0; i < 60; i += 1) wave.step(0.05);
  const s = createSurfPhysicsState(at);
  const start = wave.localToWorld(-at.zoneLength * 0.22 * at.peelDir, at.zoneDepth * 0.42);
  s.x = start.x;
  s.z = start.z;
  s.yaw = Math.atan2(-at.shoreDirX, -at.shoreDirZ);
  const out = { depth: 0, washed: 0, through: 0 };
  for (let i = 0; i < 900; i += 1) {
    wave.step(1 / 30);
    const here = wave.sampleSurface(s.x, s.z);
    const coming = here.waveIndex >= 0 && here.relDepth < 0.5 && (here.y > SURF_WATER_Y + 0.5 || here.foam > 0.2);
    stepSurfPhysics(s, wave, { steer: 0, throttle: 1, actionHeld: false, actionPressed: false, diveHeld: duck && coming }, 1 / 30);
    if (s.event === "washed") out.washed += 1;
    if (s.event === "dive_ok") out.through += 1;
  }
  out.depth = wave.worldToLocal(s.x, s.z).depth;
  return out;
}
for (const at of findSurfSpots(city)) {
  const under = paddleOut(at, true);
  const over = paddleOut(at, false);
  soft(under.through >= 1, `${at.style.name}: a duck dive must get through a wave`);
  soft(over.washed >= 1 && under.washed < over.washed, `${at.style.name}: only without a duck dive the whitewater takes the surfer (${under.washed} / ${over.washed})`);
  soft(under.depth < over.depth - 5, `${at.style.name}: duck diving must get further out (${under.depth.toFixed(0)} / ${over.depth.toFixed(0)})`);
}

// 11) 0.217: airs. Fast up the face lifts off; turned forward it lands, sideways it does not, a full turn counts
function launch(at: typeof spot, steer: (s: ReturnType<typeof createSurfPhysicsState>) => number): { end: string; turn: number; high: number } {
  const wave = new SurfWaveSim(at);
  const pick = () => wave.waves.find((w) => w.active && w.ride > 0.08 && w.ride < 0.3);
  for (let i = 0; i < 2000 && !pick(); i += 1) wave.step(0.05);
  const w = pick()!;
  const s = createSurfPhysicsState(at);
  const along = w.peelAlong + 6 * at.peelDir;
  const start = wave.localToWorld(along, wave.crestDepth(w, along) + 1.9);
  s.x = start.x;
  s.z = start.z;
  s.yaw = Math.atan2(at.shoreDirX * 0.5 + at.alongDirX * at.peelDir * 0.8, at.shoreDirZ * 0.5 + at.alongDirZ * at.peelDir * 0.8);
  let high = 0;
  let flew = false;
  for (let i = 0; i < 400; i += 1) {
    wave.step(1 / 30);
    // Drop in first, then straight up the wall
    const aim = s.air ? undefined : s.rideTime % 2.4 < 1.2 ? { along: 0.6, up: -0.8 } : { along: 0.5, up: 0.85 };
    const water = stepSurfPhysics(s, wave, { steer: s.air ? steer(s) : 0, aim, throttle: s.mode === "surfing" ? 0 : 1, actionHeld: false, actionPressed: false }, 1 / 30);
    if (s.air) {
      flew = true;
      high = Math.max(high, s.y - water.y);
    }
    if (s.event === "air_land" || (flew && s.event === "wipeout")) return { end: s.event, turn: s.airTurn, high };
    if (s.event === "wave_end") break;
  }
  return { end: flew ? "off" : "none", turn: 0, high };
}
for (const at of findSurfSpots(city)) {
  const plain = launch(at, () => 0);
  soft(plain.end === "air_land", `${at.style.name}: letting go must land the air`);
  soft(plain.high > 0.6 && plain.turn === 0, `${at.style.name}: an air must really leave the water, got ${plain.high.toFixed(1)} m`);
  soft(launch(at, (s) => {
    const line = Math.atan2(at.alongDirX * at.peelDir * 0.85 + at.shoreDirX * 0.53, at.alongDirZ * at.peelDir * 0.85 + at.shoreDirZ * 0.53);
    const err = Math.atan2(Math.sin(s.yaw - line), Math.cos(s.yaw - line));
    return Math.abs(err) > 2 ? 0.16 : -Math.sign(err);
  }).end === "wipeout", `${at.style.name}: landing backwards is a fall`);
}

// 12) 0.217: controls. No input keeps the board on the wall, drop and climb in turns is faster than going straight
function free(at: typeof spot, steer: (t: number) => number): { onFace: number; seconds: number; speed: number } {
  const wave = new SurfWaveSim(at);
  const pick = () => wave.waves.find((w) => w.active && w.ride > 0.08 && w.ride < 0.3);
  for (let i = 0; i < 2000 && !pick(); i += 1) wave.step(0.05);
  const w = pick()!;
  const s = createSurfPhysicsState(at);
  const along = w.peelAlong + 6 * at.peelDir;
  const start = wave.localToWorld(along, wave.crestDepth(w, along) + 2);
  s.x = start.x;
  s.z = start.z;
  s.yaw = Math.atan2(at.shoreDirX * 0.5 + at.alongDirX * at.peelDir * 0.8, at.shoreDirZ * 0.5 + at.alongDirZ * at.peelDir * 0.8);
  let on = 0;
  let speed = 0;
  let n = 0;
  for (let i = 0; i < 240; i += 1) {
    wave.step(1 / 30);
    const surfing = s.mode === "surfing";
    let aim = { along: 0, up: 0 };
    if (surfing && s.rideTime > 0.6) {
      // Aim up or down the wall like a player with the stick
      const up = steer(s.rideTime);
      if (up !== 0) aim = { along: Math.cos(up), up: Math.sin(up) };
    }
    const water = stepSurfPhysics(s, wave, { steer: 0, aim, throttle: surfing ? 0 : 1, actionHeld: false, actionPressed: !surfing && i % 10 === 0 }, 1 / 30);
    if (surfing) {
      n += 1;
      if (water.onFace) on += 1;
      speed += s.trim;
    }
    if (s.event === "wave_end" || s.event === "wipeout") break;
  }
  return { onFace: on / Math.max(1, n), seconds: n / 30, speed: speed / Math.max(1, n) };
}
for (const at of findSurfSpots(city)) {
  const still = free(at, () => 0);
  soft(still.onFace > 0.95 && still.seconds > 6, `${at.style.name}: without any input the board must stay on the wall, got ${(still.onFace * 100).toFixed(0)} % in ${still.seconds.toFixed(1)} s`);
  const pump = free(at, (t) => (t % 2 < 1 ? -0.7 : 0.6));
  soft(pump.speed > still.speed * 1.08, `${at.style.name}: pumping up and down must be faster, ${pump.speed.toFixed(1)} vs ${still.speed.toFixed(1)}`);
}

// Standing grace period: slowing down stays standing for ~1.0+ s and drops to paddling after ~1.35 s
{
  const gSpot = findSurfSpots(city)[0]!;
  const gSim = new SurfWaveSim(gSpot);
  for (const w of gSim.waves) w.active = false;
  const gSt = createSurfPhysicsState(gSpot);
  gSt.mode = "surfing";
  gSt.rideTime = 1.0;
  gSt.trim = 1.8;
  gSt.speed = 1.8;
  gSt.x = gSpot.launchX;
  gSt.z = gSpot.launchZ;
  for (let i = 0; i < 30; i += 1) {
    stepSurfPhysics(gSt, gSim, { steer: 0, throttle: -1, actionHeld: false, actionPressed: false }, 1 / 30);
  }
  soft(gSt.mode === "surfing", `grace period: must stay standing after 1.0 s slow, got ${gSt.mode}`);
  for (let i = 0; i < 20; i += 1) {
    stepSurfPhysics(gSt, gSim, { steer: 0, throttle: -1, actionHeld: false, actionPressed: false }, 1 / 30);
  }
  soft(gSt.mode === "paddling", `grace period: must drop to paddling after >1.35 s slow, got ${gSt.mode}`);
}

assert.deepEqual(fails, []);
console.log("surf-tests: ALL PASSED (spot, barrel curl, peeling wave, paddle -> catch -> carve -> kick-out)");
