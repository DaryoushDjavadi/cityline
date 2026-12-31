/**
 * Storm & flood simulation tests (pure shared logic):
 * - StormController lifecycle (warning -> active -> aftermath -> idle)
 * - Pre-storm evacuation, wind, hail, flood, and post-storm huge surf waves
 * - Prepared vs unprepared storm intensity & lightning damage
 * - Floodable cell detection + Dike protection & revision caching
 * - Lightning Rod interception
 * - InSessionStormDamageStore serialize/hydrate interface
 *
 * Run: npx tsx scripts/storm-tests.mts
 */
import assert from "node:assert/strict";
import {
  CELL_SIZE,
  DIKE_PROTECT_RADIUS,
  GRID_SIZE,
  InSessionStormDamageStore,
  LIGHTNING_ROD_RADIUS,
  STORM_WAVE_BOOST_MAX,
  ServiceKind,
  StormController,
  Zone,
  cellIndex,
  createCity,
  findProtectingLightningRod,
  floodableCells,
} from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function coastalCity() {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 35, lakes: 10, forest: 20, rivers: 15 });
  // Ensure a deterministic coastal band around row 10..20
  for (let x = 20; x < 34; x += 1) {
    const sea = cellIndex(city, x, 10);
    city.terrain[sea] = 1; // water
    for (let y = 11; y <= 14; y += 1) {
      const land = cellIndex(city, x, y);
      city.terrain[land] = 0; // low flat land
    }
  }
  // Place a few buildings on low land
  for (let x = 22; x < 30; x += 1) {
    const c = cellIndex(city, x, 12);
    city.zones[c] = Zone.Residential;
    city.levels[c] = 2;
  }
  city.revision += 1;
  return city;
}

test("StormController warning -> active -> aftermath -> idle lifecycle", () => {
  const city = coastalCity();
  const storm = new StormController();
  const store = new InSessionStormDamageStore();

  assert.equal(storm.phase, "idle");
  assert.equal(storm.stormWaveBoost, 1);

  storm.beginWarning("storm", 6);
  assert.equal(storm.phase, "warning");
  for (let i = 0; i < 20; i += 1) storm.step(0.25, city, store);
  assert.ok(storm.evacuation > 0.7, `expected high evacuation during warning, got ${storm.evacuation}`);
  assert.ok(storm.wind > 1.2, `expected wind rising during warning, got ${storm.wind}`);

  // Step past warning duration into active
  for (let i = 0; i < 10; i += 1) storm.step(0.25, city, store);
  assert.equal(storm.phase, "active");

  // Step into peak of active storm
  for (let i = 0; i < 100; i += 1) storm.step(0.25, city, store);
  assert.ok(storm.intensity > 0.7, `expected high intensity, got ${storm.intensity}`);
  assert.ok(storm.rain > 0.7, `expected heavy rain, got ${storm.rain}`);
  assert.ok(storm.wind > 2.0, `expected strong wind, got ${storm.wind}`);
  assert.ok(storm.hail > 0.2, `expected hail during peak, got ${storm.hail}`);
  assert.ok(storm.flood > 0.3, `expected flood rising, got ${storm.flood}`);
  assert.ok(storm.stormWaveBoost > 1.5, `expected storm wave boost, got ${storm.stormWaveBoost}`);

  // Step until aftermath
  for (let i = 0; i < 200; i += 1) storm.step(0.25, city, store);
  assert.equal(storm.phase, "aftermath");
  assert.ok(storm.stormWaveBoost >= STORM_WAVE_BOOST_MAX - 0.05, "huge surf waves persist in aftermath");
  assert.ok(storm.aftermathLeft > 150, "aftermath surf window lasts several minutes");

  // Stop resets cleanly
  storm.stop();
  assert.equal(storm.phase, "idle");
  assert.equal(storm.stormWaveBoost, 1);
  assert.equal(storm.evacuation, 0);
});

test("Prepared storm has lower intensity, hail and flood than unprepared storm", () => {
  const city = coastalCity();
  const prep = new StormController();
  const unprep = new StormController();
  prep.startActive("storm", true, 40);
  unprep.startActive("storm", false, 40);

  for (let i = 0; i < 80; i += 1) {
    prep.step(0.25, city);
    unprep.step(0.25, city);
  }
  assert.ok(prep.intensity < unprep.intensity, "prepared storm intensity is lower");
  assert.ok(prep.hail < unprep.hail, "prepared storm hail is lower");
  assert.ok(prep.flood < unprep.flood, "prepared storm flood is lower");
});

test("floodableCells caches by revision and respects Dike protection radius", () => {
  const city = coastalCity();
  const a = floodableCells(city, -1);
  const b = floodableCells(city, -1);
  assert.equal(a, b, "same array reference returned when revision unchanged");
  assert.ok(a.length > 0, "coastal low land produces floodable cells");

  // Place a mock dike (using ServiceKind.Park id just to test radius exclusion logic)
  const testDikeKind = ServiceKind.Park;
  const dikeCell = cellIndex(city, 26, 11);
  city.services[dikeCell] = testDikeKind;
  city.revision += 1;

  const protectedList = floodableCells(city, testDikeKind);
  assert.ok(protectedList.length < a.length, "dike reduces flooded cells");
  const blocked = protectedList.some((f) => f.cell === cellIndex(city, 26, 12));
  assert.equal(blocked, false, `cell within DIKE_PROTECT_RADIUS (${DIKE_PROTECT_RADIUS}) is protected`);
});

test("findProtectingLightningRod intercepts strikes within LIGHTNING_ROD_RADIUS", () => {
  const city = coastalCity();
  const rodKind = ServiceKind.Tower;
  const rodCell = cellIndex(city, 25, 12);
  city.services[rodCell] = rodKind;

  assert.equal(findProtectingLightningRod(city, 27, 12, rodKind), rodCell, "within radius returns rod cell");
  assert.equal(findProtectingLightningRod(city, 25 + LIGHTNING_ROD_RADIUS + 3, 12, rodKind), -1, "outside radius returns -1");
});

test("InSessionStormDamageStore tracks damage, severity upgrades, serialize/hydrate", () => {
  const city = coastalCity();
  const store = new InSessionStormDamageStore();
  const target = cellIndex(city, 24, 12);

  const d1 = store.damage(city, target, "lightning", 1);
  assert.ok(d1);
  assert.equal(d1.severity, 1);
  assert.equal(store.count(), 1);

  const d2 = store.damage(city, target, "tornado", 3);
  assert.ok(d2);
  assert.equal(d2.severity, 3);
  assert.equal(d2.cause, "tornado");

  const snap = store.serialize();
  const store2 = new InSessionStormDamageStore();
  store2.hydrate(snap);
  assert.equal(store2.count(), 1);
  assert.equal(store2.get(target)?.severity, 3);

  store2.clear(target);
  assert.equal(store2.count(), 0);
});

console.log(`\nAll ${passed} storm tests passed! (CELL_SIZE=${CELL_SIZE})`);
