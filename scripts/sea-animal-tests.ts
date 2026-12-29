/** npx tsx scripts/sea-animal-tests.ts : dolphins, whales, manatees and their photos */
import { applyCommand, createCity, createShowTown, manateeSpots, oceanMask, parseCommand, photoValue, PHOTO_EVERY, PHOTO_PRICE, type CityState } from "../shared/src/index.ts";
import { cloneSea } from "../shared/src/sea.ts";
import { openSea } from "../client/src/render/currents.ts";
import { SeaAnimals } from "../client/src/render/seaAnimals.ts";
import { dolphinModel, manateeModel, whaleModel } from "../client/src/render/seaAnimalModels.ts";
import * as THREE from "three";

let count = 0;
const ok = (name: string, value: boolean): void => {
  count += 1;
  if (value) return;
  console.error(`FEHLER ${name}`);
  process.exit(1);
};

for (const [name, geo, length] of [["dolphin", dolphinModel(), 3.2], ["whale", whaleModel(), 15], ["manatee", manateeModel(), 3.6]] as const) {
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new THREE.Vector3());
  ok(`${name} length`, Math.abs(size.z - length) < length * 0.2);
  ok(`${name} symmetric`, Math.abs(geo.boundingBox!.min.x + geo.boundingBox!.max.x) < 0.05);
  ok(`${name} light`, geo.getIndex()!.count / 3 < 2600);
}

(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
const flat = { swellAt: () => 0 } as never;
const at = (city: CityState, x: number, z: number): number => {
  const cx = Math.floor(x / 10 + city.width / 2);
  const cy = Math.floor(z / 10 + city.height / 2);
  return cx < 0 || cy < 0 || cx >= city.width || cy >= city.height ? 1 : oceanMask(city)[cy * city.width + cx]!;
};
for (const id of ["lindenau", "kokosbucht", "siebeninseln"]) {
  const city = createShowTown(id as never);
  const open = openSea(city);
  const calm = manateeSpots(city, open);
  for (const spot of calm) ok(`${id} manatees in the water`, at(city, spot.x, spot.z) === 1);
  const one = new SeaAnimals(flat);
  const two = new SeaAnimals(flat);
  one.sync(city);
  two.sync(city);
  const eye = new THREE.Vector3(0, 60, 0);
  let air = 0;
  let whales = 0;
  for (let t = 0; t < 200; t += 0.5) {
    const now = 1_798_000_000 + t;
    one.update(0.5, eye, [], 0, true, now);
    if (t % 10 === 0) {
      two.update(0.016, eye, [], 0, true, now);
      ok(`${id} everybody sees the same`, one.places.length === two.places.length && one.places.every((p, i) => Math.hypot(p.x - two.places[i]!.x, p.z - two.places[i]!.z) < 0.01));
    }
    for (const p of one.places) {
      ok(`${id} ${p.kind} not on land`, at(city, p.x, p.z) === 1);
      if (p.kind === "dolphin" && p.up > 0.6) air += 1;
      if (p.kind === "whale") whales += 1;
      ok(`${id} height`, p.up < 5 && Number.isFinite(p.y));
    }
  }
  ok(`${id} dolphins jump`, air > 20);
  ok(`${id} whales come up`, whales > 20);
}

// Company: a pod near a surfer comes over and goes back later
const city = createShowTown("kokosbucht" as never);
const pack = new SeaAnimals(flat);
pack.sync(city);
const eye = new THREE.Vector3(0, 60, 0);
pack.update(0.05, eye, [], 0, true, 1000);
const first = pack.places.find((p) => p.kind === "dolphin")!;
const r = Math.hypot(first.x, first.z);
const rider = { x: first.x * (1 + 45 / r), z: first.z * (1 + 45 / r) };
let close = 1e9;
for (let t = 0; t < 18; t += 0.05) {
  pack.update(0.05, eye, [rider], 0, true, 1000 + t);
  for (const p of pack.places) if (p.kind === "dolphin") close = Math.min(close, Math.hypot(p.x - rider.x, p.z - rider.z));
}
ok("dolphins join a rider", close < 14);

// Photos
const town = createShowTown("kokosbucht" as never);
const funds = town.funds;
const shoot = parseCommand({ type: "sea", sea: { op: "photo", kind: "dolphin" } })!;
ok("parsed", shoot !== null && parseCommand({ type: "sea", sea: { op: "photo", kind: "cat" } }) === null);
ok("first photo pays", applyCommand(town, shoot).ok && town.funds === funds + PHOTO_PRICE.dolphin[0]);
ok("second one the same day does not", applyCommand(town, shoot).ok && town.funds === funds + PHOTO_PRICE.dolphin[0]);
town.tick += PHOTO_EVERY;
ok("next day pays a little", photoValue(town.progress!.sea!.photos, "dolphin", town.tick) === PHOTO_PRICE.dolphin[1]);
ok("kept in the save", cloneSea(JSON.parse(JSON.stringify(town.progress!.sea)))!.photos!.dolphin!.n === 2);
ok("empty island works", (() => { const empty = createCity(); const pack2 = new SeaAnimals(flat); pack2.sync(empty); pack2.update(0.1, eye, [], 0, true, 5); return true; })());
console.log(`sea-animal-tests: ${count} ok`);
