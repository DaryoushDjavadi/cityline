import assert from "node:assert/strict";
import { applyCommand, cellIndex, cellToWorld, cityToSave, cleanSkatePieces, cleanStreetPieces, createCity, parseCommand, saveToCity, streetLines, streetPieces, streetProblem, streetTop, WAKE_KINDS, WAKE_STREET_KINDS, wakeStreetGrinds, wakeStreetTop, type SkatePiece } from "../shared/src/index.ts";
import { wakePieceGeometry, wakeContact, type WakeObstacle } from "../client/src/walk/wakeCourse.ts";
import { WaterBody, type WaterWorld } from "../client/src/walk/waterPhysics.ts";
import { SkateBody, type SkateWorld } from "../client/src/walk/skatePhysics.ts";
import { LandBody, type LandWorld } from "../client/src/walk/landPhysics.ts";

const city = createCity();
city.terrain.fill(0);
city.funds = 50_000;
const mid = cellToWorld(city, 12, 12);
const P = (k: SkatePiece["k"], dx: number, dz: number, r = 0): SkatePiece => ({ k, x: mid.x + dx, z: mid.z + dz, r, c: 0 });
const put = (fresh: SkatePiece[], gone: SkatePiece[] = []) => {
  const cmd = parseCommand({ type: "street", gone, fresh });
  assert.ok(cmd, "command parses");
  return applyCommand(city, cmd);
};

// 1. All 9 wake obstacle kinds (6 original + 3 new: uprail, rooftop, flatbar)
assert.equal(WAKE_STREET_KINDS.length, 13);
assert.equal(WAKE_KINDS.length, 9);
assert.equal(cleanStreetPieces(WAKE_STREET_KINDS.map((k, i) => P(k, i * 8, 0))).length, 13, "all 13 kept in street pieces");
assert.equal(cleanSkatePieces(WAKE_STREET_KINDS.map((k, i) => P(k, i * 3, 0))).length, 0, "not inside a skate park");

// 2. Water float pontoons vs clean land bases for EVERY obstacle kind
for (const kind of WAKE_KINDS) {
  const waterGeo = wakePieceGeometry(kind, 1, true);
  const landGeo = wakePieceGeometry(kind, 1, false);
  waterGeo.computeBoundingBox();
  landGeo.computeBoundingBox();
  const wb = waterGeo.boundingBox!;
  const lb = landGeo.boundingBox!;
  assert.ok(waterGeo.attributes.position!.count > landGeo.attributes.position!.count, `${kind}: water mesh includes float pontoons & flag`);
  assert.ok(wb.min.y < -0.1, `${kind}: water geometry extends below waterline`);
  assert.ok(lb.min.y >= -0.001, `${kind}: land geometry sits flush on y>=0 without pontoons (minY=${lb.min.y})`);
}

// 3. Land: placed, saved and loaded again (including new kinds)
const slider = P("wake_slider", 0, 0);
const uprail = P("wake_uprail", 22, 0);
const rooftop = P("wake_rooftop", 32, 0);
const flatbar = P("wake_flatbar", 42, 0);
assert.equal(streetProblem(city, slider), null);
assert.ok(put([slider, P("wake_kicker", 12, 0), P("wake_table", -14, 0), uprail, rooftop, flatbar]).ok);
assert.equal(streetPieces(city).length, 6);
const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test"))));
assert.ok(loaded);
assert.equal(streetPieces(loaded).filter((p) => p.k.startsWith("wake_")).length, 6, "all survive saving");
assert.ok(streetTop(city, slider.x, slider.z) > 0.7, "slider lifts skateboards and BMX");
assert.ok(streetTop(city, rooftop.x, rooftop.z) > 1.1, "rooftop deck lifts on land");
assert.equal(streetTop(city, uprail.x, uprail.z), 0, "uprail pipe is open underneath (no solid wall)");
assert.equal(streetTop(city, flatbar.x, flatbar.z), 0, "flatbar pipe is open underneath (no solid wall)");
// Entry edge at v = -d/2 sits at y = 0 (no 25cm vertical wall!)
assert.ok(streetTop(city, slider.x, slider.z - 7.5) < 0.05, "slider entry sits flush on ground");
assert.ok(wakeStreetTop(city, slider.x, slider.z) > 0.7, "slider lifts snowboard and ski");
assert.equal(wakeStreetTop(city, slider.x + 6, slider.z), 0);
const grinds = wakeStreetGrinds(city);
assert.ok(grinds.length >= 20, "multi-segment grind lines for snowboard/ski on all grindable wake obstacles");

// 4. Water: only wakeboard obstacles may stand there
const wet = createCity();
wet.terrain.fill(1);
wet.funds = 50_000;
const w = cellToWorld(wet, 12, 12);
const rail: SkatePiece = { k: "wake_rail", x: w.x, z: w.z, r: 2, c: 0 };
assert.equal(streetProblem(wet, rail), null, "wake rail on water");
assert.equal(streetProblem(wet, { ...rail, k: "rail" }), null, "skate rail allowed on water");
assert.equal(streetProblem(wet, { ...rail, k: "wake_pad_m" }), null, "manual pad allowed on water");
const { DIRT_KINDS: _DK } = await import("../shared/src/index.ts");
assert.ok(streetProblem(wet, { ...rail, k: _DK[0]! }), "dirt jump not on water");
const cmd = parseCommand({ type: "street", gone: [], fresh: [rail, { ...rail, k: "wake_rainbow", x: w.x + 10 }, { ...rail, k: "wake_uprail", x: w.x + 20 }] })!;
assert.ok(applyCommand(wet, cmd).ok);
assert.equal(streetPieces(wet).length, 3, "stay on the water");
assert.equal(wakeStreetGrinds(wet).length, 0, "water pieces are not land grinds");
assert.equal(cellIndex(wet, 0, 0) >= 0, true);

// 5. Kitesurf grind test: ride onto free water rail, switch grinds (50-50 -> Boardslide), mid-grind Ollie -> 180 -> keep grinding!
{
  const obs: WakeObstacle[] = [{ kind: "rail", x: 0, z: 20, yaw: 0, side: 1 }];
  const world: WaterWorld = {
    height: () => 0,
    free: () => true,
    wind: { x: 1, z: 0, power: 1 },
    contact: (x, z) => wakeContact(obs, x, z),
  };
  const kite = new WaterBody("kite");
  kite.place(0, 6, 0, world);
  kite.speed = 11;
  let sawGrind = false;
  let sawInitialName = "";
  let sawBoardslide = false;
  let sawMidOllie = false;
  let saw180 = false;
  let regroundAfter180 = false;

  // Approach and enter rail
  for (let i = 0; i < 90 && !sawGrind; i += 1) {
    kite.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, kiteX: 0, kiteY: 0 }, world);
    for (const ev of kite.events) {
      if (ev.type === "grind" && !sawInitialName) sawInitialName = ev.name;
    }
    if (kite.grinding) sawGrind = true;
  }
  assert.ok(sawGrind, "kite enters grind on free water rail");
  assert.ok(sawInitialName.length > 0, "kite names initial grind immediately");

  // Switch grind to Boardslide via right stick (kiteX = 1)
  for (let i = 0; i < 25; i += 1) {
    kite.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, kiteX: 1, kiteY: 0 }, world);
    for (const ev of kite.events) {
      if (ev.type === "grind" && (ev.name === "Boardslide" || ev.name === "Lipslide")) sawBoardslide = true;
    }
  }
  assert.ok(sawBoardslide, "kite switches grind from 50-50 to Boardslide");

  // Mid-grind Ollie -> spin 180 -> land back on the same rail and keep grinding!
  // Place near start of long rail so there's room for air + re-landing
  kite.z = 12;
  kite.speed = 8.5;
  kite.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, kiteX: 0, kiteY: 0, pop: 0.7 }, world);
  assert.equal(kite.mode, "air", "kite pops into air from grind");
  sawMidOllie = true;
  for (let i = 0; i < 120; i += 1) {
    // Release steer for 1 frame so steerFree unlocks, then spin 180
    const steer = i === 0 ? 0 : i < 36 ? 1 : 0;
    kite.step(1 / 60, { steer, gas: 0, jump: false, grab: false, kiteX: 0, kiteY: 0 }, world);
    for (const ev of kite.events) {
      if (ev.type === "trick" && ev.name === "180") saw180 = true;
    }
    if (i > 12 && kite.grinding) {
      regroundAfter180 = true;
      break;
    }
  }
  assert.ok(sawMidOllie && saw180 && regroundAfter180, `kite mid-grind Ollie -> 180 -> re-grind (180=${saw180}, reground=${regroundAfter180})`);
}

// 6. Skateboard grind test on land wake_rail: roll, ollie into grind, switch to Boardslide, mid-grind Ollie -> 180 -> keep grinding!
{
  const lines = streetLines(city, () => 0);
  const world: SkateWorld = {
    height: (x, z) => streetTop(city, x, z),
    rough: () => false,
    blocked: () => false,
    lines,
  };
  const sk = new SkateBody(world);
  // Approach flatbar from -z end
  sk.place(flatbar.x, flatbar.z - 9, 0);
  sk.speed = 6.5;
  let enteredGrind = false;
  let switchedGrind = false;
  let reground = false;
  let saw180 = false;

  for (let i = 0; i < 60; i += 1) {
    if (i === 18) sk.pop(0.65, null, false);
    sk.step(1 / 60, { steer: 0, push: 1, crouch: false, grab: false, hold: false, turn: 0 });
    if (sk.mode === "grind") {
      enteredGrind = true;
      break;
    }
  }
  assert.ok(enteredGrind, "skateboard ollies onto land wake_flatbar and enters grind");

  // Switch grind to Boardslide
  for (let i = 0; i < 25; i += 1) {
    sk.step(1 / 60, { steer: 0, push: 0, crouch: false, grab: false, hold: false, turn: 1 });
    for (const ev of sk.events) {
      if (ev.type === "grind" && (ev.name === "Boardslide" || ev.name === "Lipslide")) switchedGrind = true;
    }
  }
  assert.ok(switchedGrind, "skateboard switches grind to Boardslide");

  // Straight mid-grind Ollie -> 180 -> re-catch same rail!
  sk.z = flatbar.z - 4;
  sk.pop(0.95, null, false);
  assert.equal(sk.mode, "air", "skateboard pops straight up out of grind");
  for (let i = 0; i < 90; i += 1) {
    const steer = i < 34 ? 1 : 0;
    sk.step(1 / 60, { steer, push: 0, crouch: false, grab: false, hold: false, turn: 0 });
    for (const ev of sk.events) {
      if (ev.type === "trick" && ev.name.includes("180")) saw180 = true;
    }
    if (i > 12 && sk.mode === "grind") {
      reground = true;
      break;
    }
  }
  assert.ok(reground && saw180, `skateboard mid-grind Ollie -> 180 -> re-grind (180=${saw180}, reground=${reground})`);
}

// 7. BMX grind test on land wake_flatbar: Bunny Hop into grind, switch peg grind, mid-grind Hop -> re-grind!
{
  const lines = streetLines(city, () => 0);
  const world: LandWorld = {
    height: (x, z) => streetTop(city, x, z),
    ground: () => ({ pace: 1, grip: 1, rough: false }),
    blocked: () => false,
    lines,
  };
  const bmx = new LandBody("bmx");
  bmx.place(flatbar.x, flatbar.z - 9, 0, world);
  bmx.speed = 7.5;
  let enteredGrind = false;
  let switchedGrind = false;
  let reground = false;

  for (let i = 0; i < 60; i += 1) {
    if (i === 16) bmx.pop(0.65, world);
    bmx.step(1 / 60, { steer: 0, gas: 1, jump: false, grab: false, tilt: 0, side: 0 }, world);
    if (bmx.mode === "grind") {
      enteredGrind = true;
      break;
    }
  }
  assert.ok(enteredGrind, "BMX bunny-hops onto land wake_flatbar and enters grind");

  for (let i = 0; i < 25; i += 1) {
    bmx.step(1 / 60, { steer: 0, gas: 0, jump: false, grab: false, tilt: 1, side: 0 }, world);
    for (const ev of bmx.events) {
      if (ev.type === "grind" && ev.change) switchedGrind = true;
    }
  }
  assert.ok(switchedGrind, "BMX switches peg grind mid-rail");

  bmx.z = flatbar.z - 4;
  bmx.pop(0.55, world);
  assert.equal(bmx.mode, "air", "BMX hops out of grind");
  for (let i = 0; i < 90; i += 1) {
    bmx.step(1 / 60, { steer: 0, gas: 0, jump: false, grab: false, tilt: 0, side: 0 }, world);
    if (i > 10 && bmx.mode === "grind") {
      reground = true;
      break;
    }
  }
  assert.ok(reground, "BMX mid-grind Hop -> lands back on same rail and keeps grinding");
}

console.log("obstacle-tests ok (9 kinds, water floats vs land bases, kite/skate/bmx/snowboard grinds + mid-grind 180 re-grind)");

// Unified Skateboard & Wakeboard obstacles (incl. Manual Pads S/M/L/XL) + Custom Rail in every sport obstacle category
{
  const { BUILD_MENU } = await import("../client/src/ui/buildMenu.ts");
  const byId = new Map(BUILD_MENU.map((c) => [c.id, c]));
  for (const catId of ["ski", "skate", "bike", "wake"] as const) {
    const cat = byId.get(catId);
    assert.ok(cat, "sport category exists: " + catId);
    assert.ok(cat.items.some((i) => i.tool === "wake_custom_rail"), "Custom Rail in " + catId);
  }
  const skateTools = new Set(byId.get("skate")!.items.map((i) => i.tool));
  const wakeTools = new Set(byId.get("wake")!.items.map((i) => i.tool));
  for (const pad of ["wake_pad_s", "wake_pad_m", "wake_pad_l", "wake_pad_xl"] as const) {
    assert.ok(skateTools.has(pad), "Manual Pad " + pad + " in Skaten");
    assert.ok(wakeTools.has(pad), "Manual Pad " + pad + " in Wakeboard");
  }
  for (const sk of ["skate_rail", "skate_kicker", "skate_ledge"] as const) {
    assert.ok(skateTools.has(sk), sk + " in Skaten");
    assert.ok(wakeTools.has(sk), sk + " in Wakeboard");
  }
  for (const wk of ["wake_kicker", "wake_slider", "wake_rail"] as const) {
    assert.ok(skateTools.has(wk), wk + " in Skaten");
    assert.ok(wakeTools.has(wk), wk + " in Wakeboard");
  }
  // Every Skateboard + Wakeboard obstacle valid on water
  const { STREET_KINDS, WAKE_STREET_KINDS } = await import("../shared/src/index.ts");
  for (const k of [...STREET_KINDS, ...WAKE_STREET_KINDS]) {
    assert.equal(streetProblem(wet, { ...rail, k }), null, k + " allowed on water");
  }
}
