/** Backward-compatibility load tests for existing cities across save eras.
 * Uses only synthetic fixtures — never touches real player cities.
 * Run: npx tsx scripts/save-compat-tests.mts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GRID_SIZE,
  InSessionStormDamageStore,
  TALK_ROUNDS,
  Zone,
  buildMeta,
  cellIndex,
  cellToWorld,
  createCity,
  ensureProgress,
  manualPads,
  pierDeckY,
  findSurfSpots,
  pierGroups,
  planPier,
  storeStormDamage,
  streetPieces,
  talkedRounds,
  stepSimulation,
  type CityState,
  type CustomRail,
  type SkatePiece,
} from "../shared/src/index.ts";
import { cityToSave, saveToCity, type CitySave } from "../shared/src/save.ts";

function makeBaseCity(seed = 101): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 35, lakes: 10, forest: 20, rivers: 15 });
  city.funds = 45_000;
  for (let x = 20; x < 28; x += 1) {
    const c = cellIndex(city, x, 20);
    city.terrain[c] = 0;
    city.zones[c] = Zone.Residential;
    city.levels[c] = 1;
  }
  return city;
}

function roundTripRaw(save: CitySave): CityState {
  const loaded = saveToCity(JSON.parse(JSON.stringify(save)));
  assert.ok(loaded, "saveToCity must load valid fixture");
  return loaded;
}

function assertSimHealthy(city: CityState, label: string): void {
  for (let i = 0; i < 15; i += 1) stepSimulation(city);
  const meta = buildMeta(city);
  assert.ok(Number.isFinite(city.funds), label + ": funds finite");
  assert.ok(Number.isFinite(meta.stats.population), label + ": population finite");
  assert.ok(Number.isFinite(city.tick), label + ": tick finite");
}

// 1. Era 1: Minimal v2 save (no progress, no goals, no gridSize, no thumb, no gen)
{
  const base = makeBaseCity(101);
  const raw = cityToSave(base, "Altstadt-Minimal");
  delete (raw as Partial<CitySave>).gridSize;
  delete (raw as Partial<CitySave>).gen;
  delete (raw as Partial<CitySave>).thumb;
  delete (raw.meta as { progress?: unknown }).progress;
  delete (raw.meta as { goals?: unknown }).goals;
  const loaded = roundTripRaw(raw);
  assert.equal(streetPieces(loaded).length, 0);
  assert.equal(pierGroups(loaded).length, 0);
  assert.equal(manualPads(loaded).length, 0);
  assert.equal(loaded.progress?.customRails, undefined);
  assert.equal(loaded.progress?.fishing, undefined);
  assert.equal(loaded.progress?.stormDamage, undefined);
  assertSimHealthy(loaded, "era1-minimal");
  console.log("✓ Era 1: minimal v2 save (no progress/goals/gridSize)");
}

// 2. Era 2: Bond.rounds (omitted on old bonds vs explicit on newer bonds) + skiLifts (without vs with runNames)
{
  const base = makeBaseCity(102);
  const p = ensureProgress(base);
  const today = 12;
  p.bonds = [
    { owner: "p1", by: "Alex", id: "ped-100-1-1", name: "Mia", hearts: 35, lives: -1, talked: today, gave: -1, ate: -1 },
    { owner: "p1", by: "Alex", id: "ped-101-1-1", name: "Ben", hearts: 40, lives: -1, talked: today, rounds: 1, gave: -1, ate: -1 },
  ];
  const liftA = cellIndex(base, 40, 40);
  const liftB = cellIndex(base, 45, 45);
  p.skiLifts = {
    [liftA]: { summitCell: cellIndex(base, 40, 52) },
    [liftB]: { summitCell: cellIndex(base, 45, 58), runNames: ["Nordhang", null, "Pulverpiste"], name: "Gipfelbahn" },
  };
  const loaded = roundTripRaw(cityToSave(base, "Bonds-Und-Lifte"));
  const bonds = loaded.progress?.bonds ?? [];
  assert.equal(bonds.length, 2);
  const oldBond = bonds.find((b) => b.id === "ped-100-1-1")!;
  const newBond = bonds.find((b) => b.id === "ped-101-1-1")!;
  assert.equal(oldBond.rounds, undefined, "old bond keeps omitted rounds");
  assert.equal(talkedRounds(oldBond, today), TALK_ROUNDS, "omitted rounds counts as full TALK_ROUNDS");
  assert.equal(newBond.rounds, 1, "explicit Bond.rounds preserved");
  assert.equal(talkedRounds(newBond, today), 1, "explicit Bond.rounds respected");
  assert.equal(loaded.progress?.skiLifts?.[liftA]?.runNames, undefined, "old lift without runNames loads cleanly");
  assert.deepEqual(loaded.progress?.skiLifts?.[liftB]?.runNames, ["Nordhang", null, "Pulverpiste"], "lift runNames preserved");
  assertSimHealthy(loaded, "era2-bonds-lifts");
  console.log("✓ Era 2: Bond.rounds (omitted & explicit) + skiLifts runNames");
}

// 3. Era 3: progress.street with classic skate, wake_* obstacles, Manual Pads S/M/L/XL, and pier_seg/pier_end (with & without height c)
{
  const base = makeBaseCity(103);
  const p = ensureProgress(base);
  const w0 = cellToWorld(base, 24, 24);
  // Find a valid pier at the wave beach
  const spot = findSurfSpots(base)[0]!;
  let pierPlan: ReturnType<typeof planPier> | null = null;
  for (let d = 80; d <= 180; d += 5) {
    const sx = spot.originX + spot.shoreDirX * d;
    const sz = spot.originZ + spot.shoreDirZ * d;
    const ex = sx - spot.shoreDirX * 50;
    const ez = sz - spot.shoreDirZ * 50;
    const cand = planPier(base, sx, sz, ex, ez, undefined, 2);
    if (cand.ok && cand.pieces.length >= 3) { pierPlan = cand; break; }
  }
  assert.ok(pierPlan && pierPlan.pieces.length >= 3, "valid pier plan on wave beach");
  const pieces: SkatePiece[] = [
    { k: "rail", x: w0.x, z: w0.z, r: 0, c: 0 },
    { k: "wake_kicker", x: w0.x + 10, z: w0.z, r: 2, c: 1 },
    { k: "wake_pad_s", x: w0.x + 20, z: w0.z, r: 0, c: 0 },
    { k: "wake_pad_m", x: w0.x + 26, z: w0.z, r: 0, c: 1 },
    { k: "wake_pad_l", x: w0.x + 34, z: w0.z, r: 0, c: 2 },
    { k: "wake_pad_xl", x: w0.x + 44, z: w0.z, r: 0, c: 3 },
    ...pierPlan.pieces,
  ];
  p.street = pieces;
  const raw = cityToSave(base, "Street-Wake-Pier");
  // Simulate legacy pier piece missing 'c' field in saved JSON
  const rawStreet = (raw.meta.progress as { street?: Array<Record<string, unknown>> }).street!;
  delete rawStreet[6]!.c;
  const loaded = roundTripRaw(raw);
  assert.equal(streetPieces(loaded).length, pieces.length);
  assert.equal(manualPads(loaded).length, 4, "all 4 Manual Pad sizes preserved");
  assert.ok(pierGroups(loaded).length >= 1, "pier groups reconstructed");
  assert.ok(pierDeckY(loaded, pierPlan.pieces[0]!.x, pierPlan.pieces[0]!.z) !== null, "legacy pier without c gets valid deck height");
  assert.ok(pierDeckY(loaded, pierPlan.pieces[1]!.x, pierPlan.pieces[1]!.z) !== null, "high pier c=2 gets valid deck height");
  assertSimHealthy(loaded, "era3-street-wake-pier");
  console.log("✓ Era 3: progress.street (skate, wake_*, Manual Pads S-XL, pier legacy & heights)");
}

// 4. Era 4: progress.customRails (valid 7 profiles + corrupt entry pruned cleanly)
{
  const base = makeBaseCity(104);
  const p = ensureProgress(base);
  const validRail: CustomRail = {
    id: 1,
    profile: "box",
    color: 2,
    smooth: true,
    points: [
      { x: 10, z: 10, h: 0.8 },
      { x: 22, z: 10, h: 1.4 },
      { x: 34, z: 14, h: 0.7 },
    ],
  };
  p.customRails = [validRail];
  const raw = cityToSave(base, "CustomRails-Test");
  // Inject a malformed custom rail entry as if from a corrupted/older draft
  (raw.meta.progress as { customRails?: unknown[] }).customRails!.push({ id: 99, profile: "invalid", points: [{ x: 0, z: 0, h: 1 }] });
  const loaded = roundTripRaw(raw);
  assert.equal(loaded.progress?.customRails?.length, 1, "valid rail kept, malformed rail pruned");
  assert.equal(loaded.progress?.customRails?.[0]?.profile, "box");
  assert.equal(loaded.progress?.customRails?.[0]?.points.length, 3);
  assertSimHealthy(loaded, "era4-custom-rails");
  console.log("✓ Era 4: progress.customRails round-trip & sanitization");
}

// 5. Era 5: progress.fishing (baits + catch records)
{
  const base = makeBaseCity(105);
  const p = ensureProgress(base);
  p.fishing = {
    baits: ["bait_wurm", "bait_mais"],
    records: {
      rotauge: { count: 4, maxCm: 18, maxKg: 0.12 },
      flussbarsch: { count: 1, maxCm: 42, maxKg: 1.5 },
    },
    recent: [{ species: "flussbarsch", cm: 42, kg: 1.5, bait: "bait_mais", tick: 120 }],
    total: 5,
  };
  const loaded = roundTripRaw(cityToSave(base, "Fishing-Test"));
  assert.deepEqual(loaded.progress?.fishing?.baits, ["bait_wurm", "bait_mais"]);
  assert.equal(loaded.progress?.fishing?.records["flussbarsch"]?.maxCm, 42);
  assert.equal(loaded.progress?.fishing?.recent.length, 1);
  assert.equal(loaded.progress?.fishing?.total, 5);
  assertSimHealthy(loaded, "era5-fishing");
  console.log("✓ Era 5: progress.fishing baits & catch records");
}

// 6. Era 6: progress.stormDamage (active damage + paid repair progress + invalid cells pruned)
{
  const base = makeBaseCity(106);
  const store = new InSessionStormDamageStore();
  const c1 = cellIndex(base, 21, 20);
  const c2 = cellIndex(base, 22, 20);
  const d1 = store.damage(base, c1, "tornado", 3, 500)!;
  d1.paid = true;
  d1.progress = 0.45;
  d1.repairCost = 900;
  store.damage(base, c2, "flood", 2, 501);
  storeStormDamage(base, store);
  const raw = cityToSave(base, "StormDamage-Test");
  // Inject invalid cell index
  (raw.meta.progress as { stormDamage?: unknown[] }).stormDamage!.push({ cell: -5, cause: "wind", severity: 99, repairCost: -10, progress: 5, paid: false, at: 0 });
  const loaded = roundTripRaw(raw);
  assert.equal(loaded.progress?.stormDamage?.length, 2, "invalid stormDamage pruned, valid kept");
  const restored = new InSessionStormDamageStore();
  restored.restore(loaded);
  assert.equal(restored.get(c1)?.paid, true);
  assert.equal(restored.get(c1)?.repairCost, 900);
  assertSimHealthy(loaded, "era6-storm-damage");
  console.log("✓ Era 6: progress.stormDamage round-trip & sanitization");
}

// 6b. Era 7: progress.hunting (owned gear, equipped items, records/trophies, stock + invalid entries pruned)
{
  const base = makeBaseCity(108);
  const p = ensureProgress(base);
  p.hunting = {
    gear: ["rifle_basic", "bow", "scope_4x", "scope_8x", "lure_none", "lure_deer", "camo_none", "camo_forest"],
    weapon: "bow",
    scope: "scope_8x",
    lure: "lure_deer",
    camo: "camo_forest",
    records: {
      deer: { count: 3, maxKg: 172.5, maxCm: 148, lastTick: 240 },
      duck: { count: 2, maxKg: 1.7, maxCm: 52 },
    },
    total: 5,
    points: 1120,
    stock: 0.745,
  };
  const raw = cityToSave(base, "Hunting-Test");
  // Inject invalid gear & species to verify strict sanitization
  const rawHunt = (raw.meta.progress as { hunting?: Record<string, unknown> }).hunting!;
  (rawHunt.gear as string[]).push("railgun_9000");
  (rawHunt.records as Record<string, unknown>)["dragon"] = { count: 9, maxKg: 999, maxCm: 500 };
  const loaded = roundTripRaw(raw);
  assert.ok(loaded.progress?.hunting, "progress.hunting preserved");
  assert.equal(loaded.progress?.hunting?.weapon, "bow");
  assert.equal(loaded.progress?.hunting?.scope, "scope_8x");
  assert.equal(loaded.progress?.hunting?.records.deer?.maxKg, 172.5);
  assert.equal((loaded.progress?.hunting?.records as Record<string, unknown>)["dragon"], undefined, "unknown species pruned");
  assert.ok(!loaded.progress?.hunting?.gear.includes("railgun_9000" as never), "unknown gear pruned");
  assert.equal(loaded.progress?.hunting?.stock, 0.745);
  assertSimHealthy(loaded, "era7-hunting");
  console.log("✓ Era 7: progress.hunting round-trip & sanitization");
}

// 7. Legacy v1 save (64x64) cleanly returns null without throwing
{
  const base = makeBaseCity(107);
  const v1 = { ...cityToSave(base, "Legacy-v1"), version: 1 };
  assert.equal(saveToCity(v1), null, "v1 save cleanly rejected");
  assert.equal(saveToCity(null), null);
  assert.equal(saveToCity({}), null);
  console.log("✓ Legacy v1 & malformed payloads cleanly rejected");
}

// 8. Server filterLocked coverage check (read-only verification, never edits server/)
{
  const roomsSrc = readFileSync(new URL("../server/src/rooms.ts", import.meta.url), "utf8");
  const flStart = roomsSrc.indexOf("function filterLocked(");
  assert.ok(flStart > 0, "filterLocked exists in server/src/rooms.ts");
  const flBody = roomsSrc.slice(flStart, flStart + 2500);
  for (const cmdType of ['"street"', '"customRail"', '"fishing"', '"stormDamage"', '"hunting"', '"liftEdit"', '"bond"']) {
    assert.ok(flBody.includes(cmdType), "filterLocked handles " + cmdType);
  }
  console.log("✓ server/src/rooms.ts filterLocked covers street, customRail, fishing, stormDamage, liftEdit, bond");
}

console.log("save-compat-tests: ALL 9 ERAS PASSED");
