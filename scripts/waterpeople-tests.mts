/** Surfers, their tow team and the wakeboard boat: they catch waves, jump, fall, come back, and keep off the reef. */
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) };
import { createCity, findSurfSpots, isWater, cellIndex, worldToCell } from "../shared/src/index.ts";
const { SurfWaveSim } = await import("../client/src/render/surfWaves.ts");
const { SurfCrew } = await import("../client/src/render/npcSurf.ts");
const { WakeCrew } = await import("../client/src/render/npcWake.ts");
const { clearOfSurf, findOpenWaterLoop } = await import("../client/src/walk/wakeboardBoat.ts");

let n = 0;
const fails: string[] = [];
const ok = (yes: boolean, what: string): void => { n += 1; if (!yes) fails.push(what); };
const DT = 1 / 30;

for (const seed of [3, 11]) {
  const city = createCity(undefined, undefined, { seed } as never);
  const spots = findSurfSpots(city);
  for (const spot of spots.slice(0, 2)) {
    const sim = new SurfWaveSim(spot);
    const crew = new SurfCrew(sim, 3, true);
    const seen = crew.surfers.map(() => new Set<string>());
    const rides = crew.surfers.map(() => 0);
    const secs = crew.surfers.map(() => 0);
    const wait = crew.surfers.map(() => 0);
    let longest = 0;
    const mode: string[] = [];
    let jumps = 0;
    let far = 0;
    let fastest = 0;
    for (let t = 0; t < 420; t += DT) {
      sim.step(DT);
      const was = crew.surfers.map((s) => ({ x: s.x, z: s.z, air: s.air }));
      crew.step(DT, null);
      crew.surfers.forEach((s, i) => {
        if (s.state === "ride" && mode[i] !== "ride") rides[i]! += 1;
        if (s.state === "ride") secs[i]! += DT;
        mode[i] = s.state;
        wait[i] = s.state === "wait" ? wait[i]! + DT : 0;
        longest = Math.max(longest, wait[i]!);
        seen[i]!.add(s.state);
        if (s.air && !was[i]!.air) jumps += 1;
        fastest = Math.max(fastest, Math.hypot(s.x - was[i]!.x, s.z - was[i]!.z) / DT);
        far = Math.max(far, Math.hypot(s.x - spot.originX, s.z - spot.originZ));
        if (!Number.isFinite(s.y + s.yaw + s.pitch)) fails.push("keine Zahl");
      });
    }
    const name = `${seed} ${spot.style.name}`;
    ok(seen.slice(0, 3).every((s) => s.has("ride") && s.has("paddle") && s.has("back")), `${name}: alle reiten und paddeln zurück`);
    ok(seen[3]!.has("towIn") && seen[3]!.has("ride") && seen[3]!.has("towOut"), `${name}: der Jetski zieht in die Welle`);
    ok(seen.some((s) => s.has("crash")) && jumps > 0, `${name}: Stürze und Sprünge (${jumps})`);
    ok(fastest < 32, `${name}: niemand springt über das Wasser (${fastest.toFixed(0)} m/s)`);
    ok(far < spot.zoneLength * 0.5 + spot.zoneDepth + 30, `${name}: alle bleiben am Riff (${far.toFixed(0)} m)`);
    console.log(`${name}: Ritte ${rides} (${secs.map((v) => v.toFixed(0))} s), längstes Warten ${longest.toFixed(0)} s`);
    ok(secs.slice(0, 3).every((r) => r >= 40) && longest < 45, `${name}: alle surfen oft (${rides}, ${longest.toFixed(0)} s)`);
    // With the player at the take-off they take turns: some waves are free, on others somebody rides
    const shy = new SurfCrew(new SurfWaveSim(spot), 3, false);
    let taken = 0;
    let alone = 0;
    for (let t = 0; t < 150; t += DT) {
      shy.sim.step(DT);
      shy.step(DT, shy.surfers[1]!);
      if (shy.surfers.some((s) => s.state === "ride")) taken += DT;
      else alone += DT;
    }
    ok(taken > 10 && alone > 25, `${name}: abwechselnd mit dem Spieler (${taken.toFixed(0)} s besetzt, ${alone.toFixed(0)} s frei)`);
  }
  const loop = findOpenWaterLoop(city, -1);
  ok(loop.every((p) => clearOfSurf(spots, p.x, p.z)), `${seed}: Boot bleibt weg vom Riff`);
  ok(loop.every((p) => { const c = worldToCell(city, p.x, p.z); return c !== null && isWater(city, cellIndex(city, c.x, c.y)); }), `${seed}: Boot bleibt im Wasser`);
  const wake = new WakeCrew(loop);
  let air = false;
  let jumps = 0;
  let falls = 0;
  let back = 0;
  let down = false;
  for (let t = 0; t < 200; t += DT) {
    wake.step(DT);
    const r = wake.rider;
    if (r.air && !air) jumps += 1;
    if (r.down && !down) falls += 1;
    if (!r.down && down) back += 1;
    air = r.air;
    down = r.down;
  }
  ok(jumps > 8 && falls > 0 && back >= falls - 1, `${seed}: Wakeboard ${jumps} Sprünge, ${falls} Stürze, ${back} mal wieder aufgelesen`);
}
for (const f of fails) console.log("FEHLER", f);
console.log(`waterpeople-tests: ${n - fails.length} von ${n} ok`);
process.exit(fails.length ? 1 : 0);
