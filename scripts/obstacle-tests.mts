/** Free wakeboard obstacles in progress.street: saving, water and land, riding on land. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, cellToWorld, cityToSave, cleanSkatePieces, cleanStreetPieces, createCity, parseCommand, saveToCity, streetPieces, streetProblem, streetTop, wakeStreetGrinds, wakeStreetTop, WAKE_STREET_KINDS, type SkatePiece } from "../shared/src/index.ts";

const city = createCity();
city.terrain.fill(0);
city.funds = 50_000;
const mid = cellToWorld(city, 12, 12);
const P = (k: SkatePiece["k"], x: number, z: number, r = 0): SkatePiece => ({ k, x: mid.x + x, z: mid.z + z, r, c: 0 });
const put = (fresh: SkatePiece[], gone: SkatePiece[] = []) => {
  const command = parseCommand(JSON.parse(JSON.stringify({ type: "street", gone, fresh })))!;
  assert.ok(command, "command accepted");
  return applyCommand(city, command);
};

assert.equal(WAKE_STREET_KINDS.length, 6);
assert.equal(cleanStreetPieces(WAKE_STREET_KINDS.map((k, i) => P(k, i * 8, 0))).length, 6, "kept in street pieces");
assert.equal(cleanSkatePieces(WAKE_STREET_KINDS.map((k, i) => P(k, i * 3, 0))).length, 0, "not inside a skate park");

// Land: placed, saved and loaded again
const slider = P("wake_slider", 0, 0);
assert.equal(streetProblem(city, slider), null);
assert.ok(put([slider, P("wake_kicker", 12, 0), P("wake_table", -14, 0)]).ok);
assert.equal(streetPieces(city).length, 3);
const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))));
if (!loaded) console.log("load failed", JSON.stringify(cityToSave(city, "Test")).slice(0, 300));
assert.ok(loaded);
assert.equal(streetPieces(loaded).filter((p) => p.k.startsWith("wake_")).length, 3, "survive saving");
assert.ok(streetTop(city, slider.x, slider.z) > 0.9, "slider lifts skateboards and BMX");
assert.ok(wakeStreetTop(city, slider.x, slider.z) > 0.9, "slider lifts snowboard and ski");
assert.equal(wakeStreetTop(city, slider.x + 6, slider.z), 0);
const grinds = wakeStreetGrinds(city);
assert.equal(grinds.length, 2, "slider and table are grind lines, the kicker is not");

// Water: only wakeboard obstacles may stand there
const wet = createCity();
wet.terrain.fill(1);
wet.funds = 50_000;
const w = cellToWorld(wet, 12, 12);
const rail: SkatePiece = { k: "wake_rail", x: w.x, z: w.z, r: 2, c: 0 };
assert.equal(streetProblem(wet, rail), null, "wake rail on water");
assert.ok(streetProblem(wet, { ...rail, k: "rail" }), "skate rail not on water");
const cmd = parseCommand({ type: "street", gone: [], fresh: [rail, { ...rail, k: "wake_rainbow", x: w.x + 10 }] })!;
assert.ok(applyCommand(wet, cmd).ok);
assert.equal(streetPieces(wet).length, 2, "stay on the water");
assert.equal(wakeStreetGrinds(wet).length, 0, "water pieces are not land grinds");
assert.equal(cellIndex(wet, 0, 0) >= 0, true);
console.log("obstacle-tests ok");
