/** Schiffsverkehr: alle Wege auf Wasser, nie zwei Schiffe ineinander, Platz am Pier wird abgewechselt. */
import { boatHullOnWater, createCity, createMoneytownCity, createShowTown, findSurfSpots, SHOW_TOWNS, ServiceKind, applyCommand, canPlace, type CityState } from "../shared/src/index.ts";
import { boatAt, planHarbor, type BoatPose, type HarborBoat } from "../client/src/render/harborTraffic.ts";

let failures = 0;
const check = (ok: boolean, text: string): void => {
  if (ok) return;
  failures += 1;
  if (failures < 20) console.error("FEHLER", text);
};
const SIZE = { cargo: [10.2, 3.3], ferry: [4.8, 1.8], fish: [2.4, 0.95], sail: [3, 1] } as const;

/** Abstand zweier Schiffe: je drei Kreise entlang des Rumpfs. */
function gap(a: HarborBoat, p: BoatPose, b: HarborBoat, q: BoatPose): number {
  let best = Infinity;
  const [la, wa] = SIZE[a.kind];
  const [lb, wb] = SIZE[b.kind];
  for (const i of [-1, 0, 1]) for (const k of [-1, 0, 1]) {
    const [da, db] = [(i * (la - wa)) / 2, (k * (lb - wb)) / 2];
    best = Math.min(best, Math.hypot(p.x + Math.sin(p.rot) * da - q.x - Math.sin(q.rot) * db, p.z + Math.cos(p.rot) * da - q.z - Math.cos(q.rot) * db) - (wa + wb) / 2);
  }
  return best;
}

const towns: [string, CityState][] = [["moneytown", createMoneytownCity()], ...SHOW_TOWNS.map((t): [string, CityState] => [t.id, createShowTown(t.id)])];
for (const seed of [3, 11, 29]) {
  const city = createCity(undefined, undefined, { seed, biome: "temperate", water: 42, lakes: 10, forest: 20, rivers: 10 });
  city.funds = 9_000_000;
  for (let i = 0, n = 0; i < city.services.length && n < 3; i += 211) if (canPlace(city, i, "service", { kind: ServiceKind.Harbor }) && applyCommand(city, { type: "service", index: i, kind: ServiceKind.Harbor }).ok) n += 1;
  towns.push([`seed ${seed}`, city]);
}
for (const [name, city] of towns) {
  const taken: never[] = [];
  const reefs = findSurfSpots(city).map((spot) => ({ x: spot.originX, z: spot.originZ }));
  const t0 = performance.now();
  const harbors = [...city.services.keys()].filter((i) => city.services[i] === ServiceKind.Harbor);
  const plans = harbors.map((cell) => planHarbor(city, cell, { freighters: 1, ferries: 1, fishers: 4, sailors: 2 }, taken, reefs));
  const ms = performance.now() - t0;
  const all = plans.flat();
  let near = Infinity;
  let jump = 0;
  const pose = all.map((): BoatPose => ({ x: 0, z: 0, rot: 0, speed: 0 }));
  const before = all.map((): BoatPose => ({ x: 0, z: 0, rot: 0, speed: 0 }));
  for (let t = 0; t < 400; t += 0.2) {
    all.forEach((boat, i) => {
      Object.assign(before[i]!, pose[i]);
      boatAt(boat, t, pose[i]!);
      const p = pose[i]!;
      if (t > 0) {
        jump = Math.max(jump, Math.hypot(p.x - before[i]!.x, p.z - before[i]!.z));
        const turn = Math.abs(Math.atan2(Math.sin(p.rot - before[i]!.rot), Math.cos(p.rot - before[i]!.rot)));
        check(turn < 0.25, `${name} ${boat.kind}: dreht ruckartig (${turn.toFixed(2)}) bei ${t.toFixed(1)}`);
      }
      check(boatHullOnWater(city, p.x, p.z, Math.sin(p.rot), Math.cos(p.rot), boat.kind === "sail" ? "fish" : boat.kind), `${name} ${boat.kind}: auf Land bei ${t.toFixed(1)}`);
    });
    for (let i = 0; i < all.length; i += 1) for (let k = i + 1; k < all.length; k += 1) {
      const d = gap(all[i]!, pose[i]!, all[k]!, pose[k]!);
      if (d < near) near = d;
      check(d > 1, `${name}: ${all[i]!.kind} und ${all[k]!.kind} stoßen zusammen (${d.toFixed(1)}) bei ${t.toFixed(1)}`);
    }
  }
  check(jump < 1.6, `${name}: Sprung ${jump.toFixed(1)}`);
  console.log(name, harbors.length, "Häfen", plans.map((p) => p.map((b) => b.kind[0]).join("")).join(" "), "engster Abstand", near.toFixed(1), "Umlauf", plans[0]?.map((b) => b.route.period | 0).join(), `${ms.toFixed(0)} ms`);
}
if (failures > 0) {
  console.error(`harbor-traffic-tests: ${failures} Fehler`);
  process.exit(1);
}
console.log("harbor-traffic-tests ok");
