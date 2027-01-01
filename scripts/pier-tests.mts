/** Wave-beach pier tests: planning, drag length, save/load in progress.street, deck walkability, income/tourists, pylon collision & shooting the pier. */
import assert from "node:assert/strict";
import {
  applyCommand,
  cityBlocked,
  cityGroundY,
  cityToSave,
  cleanSkatePieces,
  cleanStreetPieces,
  createCity,
  findSurfSpots,
  incomeBoost,
  parseCommand,
  PIER_DECK_Y,
  PIER_KINDS,
  pierAt,
  pierCount,
  pierDeckY,
  pierPieceDeckY,
  pierWaveCeiling,
  pierIncome,
  pierPieces,
  pierPylons,
  pierSurfPass,
  pierTourists,
  pierWheels,
  planPier,
  saveToCity,
  streetProblem,
  surfLocalToWorld,
  type SkatePiece,
} from "../shared/src/index.ts";
import { makeWaveColumn, SurfWaveSim } from "../client/src/render/surfWaves.ts";
import { SurfCrew } from "../client/src/render/npcSurf.ts";
import { createSurfPhysicsState, stepSurfPhysics } from "../client/src/walk/surfRide.ts";

// Fester Seed: jede neue Stadt bekommt dieselbe Insel, sonst passen die geplanten Pier-Teile mal nicht zur Küste.
const PIER_TEST_MAP = { seed: 20270101 };
const city = createCity(undefined, undefined, PIER_TEST_MAP);
city.funds = 100_000;
const spots = findSurfSpots(city);
assert.ok(spots.length > 0, "default island has at least one wave beach");
const spot = spots[0]!;

// 1. Pier kinds stay in progress.street and never inside a skate park
assert.equal(PIER_KINDS.length, 2);
const samplePieces: SkatePiece[] = [
  { k: "pier_seg", x: spot.originX, z: spot.originZ, r: 0, c: 0 },
  { k: "pier_end", x: spot.originX, z: spot.originZ + 12, r: 0, c: 0 },
];
assert.equal(cleanStreetPieces(samplePieces).length, 2, "kept in cleanStreetPieces");
assert.equal(cleanSkatePieces(samplePieces).length, 0, "excluded from skate park");

// 2. Find shoreline point on the wave beach and drag pier out into the surf zone
let shorePt = surfLocalToWorld(spot, 0, spot.zoneDepth * 1.25);
let seaPt = surfLocalToWorld(spot, 0, spot.zoneDepth * 0.6);
for (let d = spot.zoneDepth * 0.5; d <= spot.zoneDepth * 1.6; d += 4) {
  const pt = surfLocalToWorld(spot, 0, d);
  const shortEnd = surfLocalToWorld(spot, 0, d - 28);
  const longEnd = surfLocalToWorld(spot, 0, d - 84);
  if (planPier(city, pt.x, pt.z, shortEnd.x, shortEnd.z).ok && planPier(city, pt.x, pt.z, longEnd.x, longEnd.z).ok) {
    shorePt = pt;
    seaPt = longEnd;
    break;
  }
}
const shortPlan = planPier(city, shorePt.x, shorePt.z, shorePt.x - spot.shoreDirX * 26, shorePt.z - spot.shoreDirZ * 26);
const longPlan = planPier(city, shorePt.x, shorePt.z, seaPt.x, seaPt.z);
assert.ok(shortPlan.ok, "short pier valid: " + shortPlan.reason);
assert.ok(longPlan.ok, "long pier valid: " + longPlan.reason);
assert.ok(longPlan.lengthMetres > shortPlan.lengthMetres, "dragging further makes a longer pier");
assert.ok(longPlan.cost > shortPlan.cost, "cost scales with dragged length");

// 3. Inland / non-wave-beach placement is rejected
const inland = planPier(city, 0, 0, 0, 40);
assert.equal(inland.ok, false, "inland pier rejected");
assert.ok(streetProblem(city, { k: "pier_seg", x: 0, z: 0, r: 0, c: 0 }) !== null, "streetProblem rejects away from wave beach");

// 4. Build via existing "street" command (zero new save fields / zero server changes), save & reload
const cmd = parseCommand(JSON.parse(JSON.stringify({ type: "street", gone: [], fresh: longPlan.pieces })))!;
assert.ok(cmd, "street command parsed");
const res = applyCommand(city, cmd);
assert.ok(res.ok, "pier built via street command");
assert.equal(pierCount(city), 1);
assert.equal(pierPieces(city).length, longPlan.pieces.length);

const reloaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "PierTest"))))!;
assert.ok(reloaded, "save reloaded cleanly");
assert.equal(pierCount(reloaded), 1, "pier survives save/load");
assert.equal(pierPieces(reloaded).length, longPlan.pieces.length);

// 5. Deck height & walkability over water + Ferris wheel + income & tourists
const midSeg = longPlan.pieces[Math.floor(longPlan.pieces.length / 2)]!;
assert.equal(pierDeckY(city, midSeg.x, midSeg.z), PIER_DECK_Y, "deck height over water");
assert.equal(cityGroundY(city, midSeg.x, midSeg.z), PIER_DECK_Y, "cityGroundY matches pier deck");
assert.equal(cityBlocked(city, midSeg.x, midSeg.z), false, "pier deck is walkable over water");
assert.ok(pierAt(city, midSeg.x, midSeg.z) !== null, "pierAt finds pier group");
assert.equal(pierWheels(city).length, 1, "one Ferris wheel at pier end");
assert.ok(pierIncome(city) >= 160, "food stands & Ferris wheel generate income");
assert.ok(pierTourists(city) >= 18, "pier attracts tourists");
assert.ok(incomeBoost(city).lines.some((l) => l.label.includes("Pier")), "incomeBoost lists Pier income");

// 6. Pylons exist, surfing into a pylon causes wipeout, surfing between pylons triggers shooting the pier!
const pylons = pierPylons(city);
assert.ok(pylons.length >= 6, "pier has pylons");
const sim = new SurfWaveSim(spot);
const hitState = createSurfPhysicsState(spot);
const py0 = pylons[0]!;
hitState.mode = "surfing";
hitState.x = py0.x - 0.1;
hitState.z = py0.z;
hitState.vx = 6;
hitState.vz = 0;
stepSurfPhysics(hitState, sim, { steer: 0, throttle: 1, actionHeld: false, actionPressed: false, diveHeld: false }, 0.04, () => true, pylons);
assert.equal(hitState.mode, "surfing", "slow pylon contact bounces instead of wiping out");
assert.equal(hitState.event, "pier_bump", "pier_bump event emitted");
assert.ok(hitState.wobble > 0, "bounce starts a short wobble");

const hard = createSurfPhysicsState(spot);
hard.mode = "surfing";
hard.x = py0.x - 0.35;
hard.z = py0.z;
hard.vx = 12;
hard.vz = 0;
stepSurfPhysics(hard, sim, { steer: 0, throttle: 1, actionHeld: false, actionPressed: false, diveHeld: false }, 0.04, () => true, pylons);
assert.equal(hard.mode, "wipeout", "hard fast frontal pylon crash triggers wipeout");
assert.equal(hard.event, "pier_hit", "pier_hit event emitted");

const glance = createSurfPhysicsState(spot);
glance.mode = "surfing";
glance.x = py0.x - 0.7;
glance.z = py0.z + 0.95;
glance.vx = 11;
glance.vz = 0.4;
stepSurfPhysics(glance, sim, { steer: 0, throttle: 1, actionHeld: false, actionPressed: false, diveHeld: false }, 0.04, () => true, pylons);
assert.notEqual(glance.mode, "wipeout", "fast glancing pylon contact does not wipe out");

// Shooting the pier between pylons: cross segment centerline at v = 0
const a = (midSeg.r * Math.PI) / 4;
const cos = Math.cos(a);
const sin = Math.sin(a);
const passed = pierSurfPass(city, midSeg.x - 1.5 * cos, midSeg.z + 1.5 * sin, midSeg.x + 1.5 * cos, midSeg.z - 1.5 * sin);
assert.equal(passed, true, "crossing pier centerline detected as shooting the pier");


// 7. Deck height lives in piece.c and survives save/load without a new field.
const low = planPier(city, longPlan.pieces[0]!.x, longPlan.pieces[0]!.z, longPlan.pieces[0]!.x, longPlan.pieces[0]!.z, undefined, 1);
assert.ok(low.pieces.every((piece) => piece.c === 1), "low deck stored in c");
assert.equal(pierPieceDeckY(low.pieces[0]!), 3.6);
const high = planPier(city, longPlan.pieces[0]!.x, longPlan.pieces[0]!.z, longPlan.pieces[0]!.x, longPlan.pieces[0]!.z, undefined, 2);
assert.equal(pierPieceDeckY(high.pieces[0]!), 7.6);
const cleaned = cleanStreetPieces(high.pieces);
assert.ok(cleaned.every((piece) => piece.c === 2), "height c survives command cleaning");
const midSeg2 = longPlan.pieces[Math.floor(longPlan.pieces.length / 2)]!;
const ceiling = pierWaveCeiling(city, midSeg2.x, midSeg2.z);
assert.ok(ceiling !== null && ceiling < PIER_DECK_Y - 0.5, "wave ceiling stays below the deck");


// 8. Pier waves keep a real breaking lip/face along the full pier and NPC surfers ride right past & under the deck.
{
  const pierSim = new SurfWaveSim(spot);
  const locs = longPlan.pieces.map((p) => pierSim.worldToLocal(p.x, p.z));
  const avgAlong = locs.reduce((s, l) => s + l.along, 0) / locs.length;
  const minDepth = Math.min(...locs.map((l) => l.depth));
  const maxDepth = Math.max(...locs.map((l) => l.depth));
  const halfD = spot.zoneDepth * 0.5;
  pierSim.pierSpan = { along: avgAlong, minDepth, maxDepth };
  pierSim.runOut = Math.max(1.32, Math.min(2.35, (maxDepth / halfD + 1.05) / 2.0 + 0.14));
  pierSim.ceilingAt = (x, z) => pierWaveCeiling(city, x, z);

  const crew = new SurfCrew(pierSim, 4, false);
  const col = makeWaveColumn();
  let breakingMidPier = 0;
  let breakingInnerPier = 0;
  let surferNearPier = 0;
  let surferUnderPier = 0;
  let maxOverCeiling = 0;
  const midD = (minDepth + maxDepth) * 0.5;

  for (let i = 0; i < 1400; i += 1) {
    pierSim.step(0.05);
    crew.step(0.05, null);
    for (const w of pierSim.waves) {
      if (!w.active || w.envelope < 0.4) continue;
      if (w.depthLocal > minDepth && w.depthLocal < maxDepth) {
        if (pierSim.shapeColumn(w, avgAlong, col) && col.height > 1.2 && (col.lip > 0.25 || col.thrown > 0.25 || col.broken < 0.6)) {
          if (w.depthLocal >= midD - 25 && w.depthLocal <= midD + 25) breakingMidPier += 1;
          if (w.depthLocal >= maxDepth - 45) breakingInnerPier += 1;
        }
        // Check ceiling under mid-pier
        const pt = pierSim.localToWorld(avgAlong, w.depthLocal);
        const ceil = pierWaveCeiling(city, pt.x, pt.z);
        if (ceil !== null) {
          const y = pierSim.heightAt(pt.x, pt.z);
          if (y - ceil > maxOverCeiling) maxOverCeiling = y - ceil;
        }
      }
    }
    for (const s of crew.surfers) {
      if (s.state !== "ride") continue;
      if (s.depth >= minDepth - 5 && s.depth <= maxDepth + 5) {
        const dist = Math.abs(s.along - avgAlong);
        if (dist < 14) surferNearPier += 1;
        if (dist < 4.5) surferUnderPier += 1;
      }
    }
  }
  assert.ok(breakingMidPier > 20, "real breaking wave face/lip must reach mid-pier, got " + breakingMidPier);
  assert.ok(breakingInnerPier > 10, "real breaking wave face/lip must reach inner pier, got " + breakingInnerPier);
  assert.ok(surferNearPier > 20, "NPC surfers must ride right beside the pier, got " + surferNearPier);
  assert.ok(surferUnderPier > 5, "NPC surfers must shoot right under the pier between pylons, got " + surferUnderPier);
  assert.ok(maxOverCeiling <= 0.02, "pier wave ceiling must prevent clipping through deck, got over=" + maxOverCeiling);
  console.log("pier-waves ok", { breakingMidPier, breakingInnerPier, surferNearPier, surferUnderPier, maxOverCeiling: +maxOverCeiling.toFixed(3) });
}


// 9. Smooth pierWaveCeiling feathering beside the pier (no hard vertical chop)
{
  const midP = longPlan.pieces[Math.floor(longPlan.pieces.length / 2)]!;
  const ang = (midP.r * Math.PI) / 4;
  const cUnder = pierWaveCeiling(city, midP.x, midP.z);
  const cBeside = pierWaveCeiling(city, midP.x + Math.cos(ang) * 7.2, midP.z - Math.sin(ang) * 7.2);
  assert.ok(cUnder !== null && cUnder < PIER_DECK_Y - 0.5, "strict ceiling directly under pier");
  assert.ok(cBeside !== null && cBeside > cUnder + 1.0, "ceiling feathers smoothly beside pier instead of razor cliff");
}

// 10. Caveman jump physics regression across all 3 deck heights (Niedrig 3.6, Mittel 5.0, Hoch 7.6)
{
  const cSim = new SurfWaveSim(spot);
  for (let i = 0; i < 200; i += 1) cSim.step(0.05);
  for (const h of [3.6, 5.0, 7.6]) {
    const st = createSurfPhysicsState(spot);
    const launch = surfLocalToWorld(spot, 6, (spot.zoneDepth * 0.2));
    st.x = launch.x;
    st.y = h + 1.1;
    st.z = launch.z;
    st.mode = "surfing";
    st.air = true;
    st.standBlend = 1;
    st.vy = 2.8;
    st.vx = spot.alongDirX * spot.peelDir * 6 + spot.shoreDirX * 4;
    st.vz = spot.alongDirZ * spot.peelDir * 6 + spot.shoreDirZ * 4;
    st.speed = Math.hypot(st.vx, st.vz);
    st.trim = st.speed;
    st.yaw = Math.atan2(st.vx, st.vz);
    for (let step = 0; step < 180; step += 1) {
      stepSurfPhysics(st, cSim, { steer: 0, throttle: 0.4, actionHeld: false, actionPressed: false, diveHeld: false }, 0.016, () => true, pylons);
      assert.ok(Number.isFinite(st.x) && Number.isFinite(st.y) && Number.isFinite(st.z) && Number.isFinite(st.yaw), "caveman finite at deckY=" + h);
    }
    assert.equal(st.air, false, "caveman landed in water from deckY=" + h);
  }
}

// 11. Regression guard: Game.frame() must never execute a bare return without scheduling requestAnimationFrame
{
  const { readFileSync } = await import("node:fs");
  const gameSrc = readFileSync(new URL("../client/src/game/Game.ts", import.meta.url), "utf8");
  const start = gameSrc.indexOf("private frame(time: number): void {");
  assert.ok(start > 0, "Game.frame found");
  const end = gameSrc.indexOf("requestAnimationFrame((next) => this.frame(next));\n  }", start);
  assert.ok(end > start, "Game.frame end found");
  const body = gameSrc.slice(start, end);
  const lines = body.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*return;\s*$/.test(lines[i]!)) {
      const prev = lines.slice(Math.max(0, i - 3), i).join("\n");
      assert.ok(prev.includes("requestAnimationFrame"), "bare return in Game.frame without rAF near line offset " + i);
    }
  }
}


// 0.303.43: Pier kostet Geld, Abriss gibt die Hälfte zurück, verworfene Teile bleiben erkennbar.
{
  const c = createCity(undefined, undefined, PIER_TEST_MAP);
  c.funds = 100_000;
  const before = c.funds;
  const built = applyCommand(c, { type: "street", gone: [], fresh: longPlan.pieces });
  assert.ok(built.ok, "pier build ok");
  assert.equal(before - c.funds, longPlan.cost, "pier costs its planned price");
  assert.equal(built.spent, longPlan.cost, "spent equals pier price");
  const stored = c.progress?.street?.length ?? 0;
  assert.equal(stored, longPlan.pieces.length, "all pier pieces stored");
  const paid = c.funds;
  applyCommand(c, { type: "street", gone: longPlan.pieces, fresh: [] });
  assert.equal(c.funds - paid, Math.round(longPlan.cost / 2), "bulldozing a pier refunds half");
  assert.equal(c.progress?.street?.length ?? 0, 0, "pier removed");

  // Zu wenig Geld: nichts wird gebaut.
  const poor = createCity(undefined, undefined, PIER_TEST_MAP);
  poor.funds = 10;
  const denied = applyCommand(poor, { type: "street", gone: [], fresh: longPlan.pieces });
  assert.equal(denied.ok, false, "pier rejected without funds");
  assert.equal(poor.progress?.street?.length ?? 0, 0, "no pier without funds");

  // Teile abseits des Wellenstrands werden verworfen, der Befehl meldet trotzdem ok:
  // der Client muss das an den fehlenden Teilen erkennen und einen Fehler zeigen.
  const far = createCity(undefined, undefined, PIER_TEST_MAP);
  far.funds = 100_000;
  const inlandPieces: SkatePiece[] = longPlan.pieces.map((p) => ({ ...p, x: 0, z: 0 }));
  const dropped = applyCommand(far, { type: "street", gone: [], fresh: inlandPieces });
  const keptKeys = new Set((far.progress?.street ?? []).map((p) => `${p.k},${p.x},${p.z}`));
  const placed = inlandPieces.filter((p) => keptKeys.has(`${p.k},${p.x},${p.z}`)).length;
  assert.ok(placed < inlandPieces.length, "rejected pier pieces are detectable: " + dropped.ok);
  assert.equal(far.funds, 100_000, "rejected pier pieces cost nothing");
}

console.log("pier-tests ok", { lengthMetres: longPlan.lengthMetres, cost: longPlan.cost, pylons: pylons.length, income: pierIncome(city), tourists: pierTourists(city) });
