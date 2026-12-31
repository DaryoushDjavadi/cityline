/**
 * Unit tests for smoothed wave lifecycle, large-wave breaking stability,
 * zero tube flutter, and toggleable WaveDebugOverlay.
 */
import assert from "node:assert/strict";
import { createCity } from "../shared/src/index.ts";
import {
  CP,
  LEAD,
  RUN_OUT,
  SurfWaveSim,
  findSurfBreakSpot,
  makeWaveColumn,
  shapeWaveColumn,
  wavePhaseOf,
} from "../client/src/render/surfWaves.ts";
import { WaveDebugOverlay } from "../client/src/render/waveDebug.ts";

// 1) Large wave with hollow > 1 never extrapolates lip tip below water and keeps thrown <= 1
const col = makeWaveColumn();
for (const hollow of [0.8, 1.0, 1.25, 1.5]) {
  for (let ahead = 20; ahead >= -60; ahead -= 1) {
    shapeWaveColumn(col, ahead, 14, hollow, 110, 12.3, 18.5, 1);
    assert.ok(col.thrown >= 0 && col.thrown <= 1.0001, `thrown must stay in 0..1 (hollow=${hollow}, ahead=${ahead}, got ${col.thrown})`);
    assert.ok(col.y[9]! >= col.y[2]! - 0.35, `lip tip y[9] must not plunge below trough (hollow=${hollow}, ahead=${ahead}, y9=${col.y[9]}, trough=${col.y[2]})`);
    for (let k = 0; k < CP; k += 1) {
      assert.ok(Number.isFinite(col.y[k]) && Number.isFinite(col.z[k]), "control points must be finite");
    }
  }
}

// 2) Tube stability: zero frame-to-frame lip flutter in an open barrel on a giant 12m wave
shapeWaveColumn(col, -4, 12, 1.15, 110, 0, 20, 1);
const refY9 = col.y[9]!;
const refZ9 = col.z[9]!;
for (let i = 1; i <= 30; i += 1) {
  shapeWaveColumn(col, -4, 12, 1.15, 110, i * 0.05, 20, 1);
  assert.ok(Math.abs(col.y[9]! - refY9) < 1e-6, `open barrel lip y[9] must not flutter (delta=${Math.abs(col.y[9]! - refY9)})`);
  assert.ok(Math.abs(col.z[9]! - refZ9) < 1e-6, `open barrel lip z[9] must not flutter (delta=${Math.abs(col.z[9]! - refZ9)})`);
}

// 3) Monotonic progressive breaking along ahead (no out-of-order section collapse)
let prevBroken = 0;
for (let ahead = 10; ahead >= -55; ahead -= 1) {
  shapeWaveColumn(col, ahead, 12, 1.0, 110, 5, 10, 1);
  assert.ok(col.broken >= prevBroken - 1e-6, `broken must increase monotonically behind peel (ahead=${ahead})`);
  prevBroken = col.broken;
}

// 4) Smooth 5-stage lifecycle & pop-free fade-in / fade-out
const city = createCity(128, 128, { seed: 4242 });
const spot = findSurfBreakSpot(city);
const sim = new SurfWaveSim(spot);
sim.setMonster(true);
// Wait for a fresh wave to spawn offshore and track its full lifecycle
let tracked = -1;
const seenPhases = new Set<string>();
let maxFadeJump = 0;
let prevFade = 0;
let finished = false;
for (let i = 0; i < 4000; i += 1) {
  sim.step(0.05);
  if (tracked < 0) {
    tracked = sim.waves.findIndex((w) => w.active && w.progress < -LEAD + 0.05);
    if (tracked >= 0) {
      const w = sim.waves[tracked]!;
      assert.ok(w.fade < 0.05, `fresh offshore wave must fade in from ~0, got ${w.fade}`);
      assert.equal(w.breakGate, 0, "fresh offshore swell must not break yet");
      prevFade = w.fade;
    }
    continue;
  }
  const w = sim.waves[tracked]!;
  if (!w.active) {
    assert.ok(prevFade < 0.06, `wave must fade out smoothly near 0 before despawn, last fade=${prevFade}`);
    finished = true;
    break;
  }
  seenPhases.add(wavePhaseOf(w));
  maxFadeJump = Math.max(maxFadeJump, Math.abs(w.fade - prevFade));
  prevFade = w.fade;
}
assert.ok(finished, "Tracked wave must complete its full lifecycle");
assert.ok(maxFadeJump < 0.08, `fade must be smooth without pops, max jump=${maxFadeJump.toFixed(4)}`);
for (const phase of ["swell", "steepen", "breaking", "whitewater", "decay"]) {
  assert.ok(seenPhases.has(phase), `lifecycle must pass through phase "${phase}"`);
}

// 5) WaveDebugOverlay: off by default, zero cost when off, custom buoys & readout work cleanly
const dbg = new WaveDebugOverlay();
assert.equal(dbg.anyActive, false, "debug overlays must be hidden by default");
assert.equal(dbg.group.visible, false);
dbg.update(sim);
assert.equal(dbg.group.visible, false, "update when off keeps group hidden");

dbg.toggleAll(true);
assert.equal(dbg.anyActive, true);
const n1 = dbg.addCustomBuoy(spot.originX, spot.originZ);
assert.equal(n1, 1);
dbg.update(sim);
assert.equal(dbg.group.visible, true);
const ro = dbg.readout(sim);
assert.ok(ro && ro.reef.length > 0 && Number.isFinite(ro.height) && ro.customBuoys === 1, "readout must return valid live data");
dbg.clearCustomBuoys();
assert.equal(dbg.customBuoyCount, 0);
dbg.toggleAll(false);
dbg.update(sim);
assert.equal(dbg.group.visible, false);

// 6) Lip lands on the flat water/trough for hollow breaking waves (including 77% tube on 12.5 m Monsterriff & 3 m waves)
for (const h of [3, 12.5]) {
  for (const hol of [0.77, 1.0]) {
    shapeWaveColumn(col, -8, h, hol, 110, 4, 0, 1);
    const gap = col.y[9]! - col.y[2]!;
    assert.ok(gap >= -0.35 && gap <= 0.45, `lip tip must touch down near trough (h=${h}, hol=${hol}, y9=${col.y[9]!.toFixed(2)}, y2=${col.y[2]!.toFixed(2)})`);
  }
}

// 7) No second tube behind whitewater (even at reef edge inside < 1 or across non-monotonic Monsterriff sections)
const mSim = new SurfWaveSim(findSurfBreakSpot(city));
mSim.setMonster(true);
for (let step = 0; step < 900; step += 1) {
  mSim.step(0.05);
  for (const w of mSim.waves) {
    if (!w.active || w.progress < 0.3 || w.progress > 0.95) continue;
    let seenBroken = false;
    for (let d = 0; d <= 90; d += 3) {
      const along = w.peelAlong - d * mSim.spot.peelDir;
      if (!mSim.shapeColumn(w, along, col)) continue;
      if (col.broken > 0.85) seenBroken = true;
      if (seenBroken) {
        assert.ok(col.thrown < 0.2, `no second tube behind whitewater (prog=${w.progress.toFixed(2)}, d=-${d}, thrown=${col.thrown.toFixed(2)}, broken=${col.broken.toFixed(2)})`);
      }
    }
  }
}

console.log("wave-lifecycle-tests: ALL PASSED (giant wave stability, zero tube flutter, 5-stage fade lifecycle, debug overlays)");
