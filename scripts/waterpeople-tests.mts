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
    let jumps = 0;
    let far = 0;
    let fastest = 0;
    for (let t = 0; t < 240; t += DT) {
      sim.step(DT);
      const was = crew.surfers.map((s) => ({ x: s.x, z: s.z, air: s.air }));
      crew.step(DT, null);
      crew.surfers.forEach((s, i) => {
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
    ok(far < 130, `${name}: alle bleiben am Riff (${far.toFixed(0)} m)`);
    // Whoever plays right at the take-off has the wave alone
    const shy = new SurfCrew(new SurfWaveSim(spot), 3, false);
    let taken = 0;
    for (let t = 0; t < 40; t += DT) {
      shy.sim.step(DT);
      shy.step(DT, shy.surfers[1]!);
      if (shy.surfers.some((s) => s.state === "ride")) taken += 1;
    }
    ok(taken === 0, `${name}: Vorfahrt für den Spieler`);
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
