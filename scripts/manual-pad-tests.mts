import assert from "node:assert/strict";
import { applyCommand, cellToWorld, cityToSave, cleanStreetPieces, createCity, isManualPad, MANUAL_PAD_KINDS, onWater, padDeckY, padEnds, padUnder, parseCommand, saveToCity, snapPad, streetProblem, streetTop, wakeStreetTop, WAKE_STREET_KINDS, type SkatePiece } from "../shared/src/index.ts";
import { manualPadGeometry } from "../client/src/render/manualPadLayer.ts";
import { GrindSpin, grindStick, grindName } from "../client/src/walk/boardStick.ts";

const city = createCity();
city.terrain.fill(0);
city.funds = 50_000;
const mid = cellToWorld(city, 12, 12);
const P = (k: SkatePiece["k"], dx: number, dz: number, r = 0): SkatePiece => ({ k, x: mid.x + dx, z: mid.z + dz, r, c: 0 });

assert.equal(MANUAL_PAD_KINDS.length, 4);
for (const k of MANUAL_PAD_KINDS) assert.ok(WAKE_STREET_KINDS.includes(k), k + " in wake street palette");
assert.equal(cleanStreetPieces(MANUAL_PAD_KINDS.map((k, i) => P(k, i * 8, 0))).length, 4, "pads survive save cleaning");

const land = P("wake_pad_m", 0, 0);
assert.equal(streetProblem(city, land), null, "pad on land");
assert.ok(applyCommand(city, parseCommand({ type: "street", gone: [], fresh: [land] })!).ok);
assert.ok(padUnder(city, land.x, land.z), "pad under its middle");
assert.equal(padUnder(city, land.x + 20, land.z), null);
assert.ok(streetTop(city, land.x, land.z) > 0.2, "land pad is a deck");
assert.ok(wakeStreetTop(city, land.x, land.z) > 0.2, "snowboard rides land pad");

const wet = createCity();
wet.terrain.fill(1);
wet.funds = 50_000;
const w = cellToWorld(wet, 12, 12);
const pads = MANUAL_PAD_KINDS.map((k, i) => ({ k, x: w.x + i * 10, z: w.z, r: 0, c: 0 }) as SkatePiece);
for (const p of pads) assert.equal(streetProblem(wet, p), null, p.k + " on water");
assert.ok(applyCommand(wet, parseCommand({ type: "street", gone: [], fresh: pads })!).ok);
assert.equal(cleanStreetPieces(wet.progress?.street).length, 4);
const saved = saveToCity(cityToSave(wet, "Pads"));
assert.equal((saved.progress?.street ?? []).filter((p) => isManualPad(p.k)).length, 4, "pads survive save roundtrip");
assert.ok(onWater(wet, pads[0]!.x, pads[0]!.z));
assert.ok(padUnder(wet, pads[1]!.x, pads[1]!.z));
const deck = padDeckY(wet, pads[0]!, () => -2);
assert.ok(deck > 0.2, "water pad deck sits above the water, got " + deck);
assert.equal(wakeStreetTop(wet, pads[0]!.x, pads[0]!.z), 0, "snowboard does not ride water pads");

for (const k of MANUAL_PAD_KINDS) {
  const water = manualPadGeometry(k, true, 0xffffff);
  const landGeo = manualPadGeometry(k, false, 0xffffff);
  assert.ok(water.attributes.position!.count > landGeo.attributes.position!.count, k + " floats on water");
  water.computeBoundingBox();
  assert.ok(water.boundingBox!.min.y < -0.1, k + " pontoons below");
}

// Snap: rail end meets pad end
const pad = P("wake_pad_l", 0, 0);
const ends = padEnds(pad);
const rail: SkatePiece = { k: "rail", x: ends[1]!.x, z: ends[1]!.z + 3 + 0.8, r: 0, c: 0 };
const snapped = snapPad(rail, [pad]);
assert.ok(snapped, "rail snaps to pad end");
const railEndZ = snapped!.z - 3;
assert.ok(Math.abs(railEndZ - ends[1]!.z) < 0.05 || Math.abs(snapped!.z + 3 - ends[1]!.z) < 0.05, "rail end aligned");

// Grind spin: left stick turns past 90 and completes 360
const spin = new GrindSpin();
const names = new Set<string>();
let full = 0;
for (let i = 0; i < 60 * 3; i += 1) {
  spin.step(1 / 60, 1);
  names.add(grindName(spin.angle, 0, false, true));
  if (spin.take360()) full += 1;
}
assert.ok(names.has("Boardslide") || names.has("Lipslide"), "turning reaches a slide: " + [...names].join(","));
assert.ok(full >= 1, "held left stick completes a 360 on the rail");
assert.equal(grindStick(1, 0), 1, "left stick wins");
assert.equal(grindStick(0, -1), -1, "right stick still turns if left is centred");
console.log("manual pad tests ok");
