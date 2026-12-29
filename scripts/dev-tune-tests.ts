/** Dev menu: what comes over the network stays inside the limits, and the waves really follow the sliders. */
import assert from "node:assert/strict";
import { SurfWaveSim } from "../client/src/render/surfWaves.ts";
import { cleanDevTune, createCity, findSurfSpots, isPlainTune, plainTune, plainWave, WAVE_KINDS } from "../shared/src/index.ts";

assert.ok(isPlainTune(cleanDevTune(null)) && isPlainTune(cleanDevTune({ wave: { height: "9", kind: 99 }, weather: "snow", hour: NaN })), "nonsense changes nothing");
const wild = cleanDevTune({ hour: 25.1, weather: "rain", wave: { height: 1e9, hollow: -4, pace: 0, kind: 2, extra: 1 } });
assert.deepEqual(wild, { hour: 1, weather: "rain", season: null, wave: { ...plainWave(), height: 2, hollow: 0, pace: 0.5, kind: 2 } });
assert.deepEqual(cleanDevTune(wild), wild, "clean twice is the same");
assert.ok(isPlainTune(plainTune()));

const spot = (): SurfWaveSim => new SurfWaveSim(findSurfSpots(createCity(128, 128, { seed: 7 }))[0]!);
const run = (sim: SurfWaveSim, seconds: number): void => { for (let i = 0; i < seconds * 20; i += 1) sim.step(0.05); };
const mean = (sim: SurfWaveSim): number => { const on = sim.waves.filter((w) => w.active); return on.reduce((s, w) => s + w.peakHeight, 0) / on.length; };

const plain = spot();
const big = spot();
big.setTune({ ...plainWave(), height: 1.8 });
assert.ok(Math.abs(mean(big) / mean(plain) - 1.8) < 0.01, "waves on their way grow at once");
run(plain, 90);
run(big, 90);
assert.ok(mean(big) > mean(plain) * 1.6, "later waves are high too");
big.setTune(plainWave());
assert.ok(mean(big) < mean(plain) * 1.3, "and back again");

const giant = spot();
const name = giant.spot.style.name;
giant.setTune({ ...plainWave(), kind: WAVE_KINDS.length - 1 });
giant.setMonster(false);
assert.ok(giant.monster && giant.spot.style.name === "Monsterriff");
giant.setTune(plainWave());
giant.setMonster(false);
assert.ok(!giant.monster && giant.spot.style.name === name, "the reef gets its own character back");

const now = spot();
let sent = false;
for (let i = 0; i < 40 && !sent; i += 1) {
  run(now, 1);
  sent = now.sendWave();
}
assert.ok(sent && !now.sendWave(), "one wave at a time");
run(now, 12);
assert.ok(now.waves.every((w) => !w.active || Number.isFinite(w.progress)));
console.log("dev-tune-tests ok");
