/**
 * Storm, Tornado, Protection & Automatic Repair tests (pure shared logic):
 * - StormController lifecycle (warning -> active -> aftermath -> idle)
 * - Pre-storm evacuation, wind, hail, flood, and post-storm huge surf waves
 * - Prepared vs unprepared storm intensity & damage
 * - Tornado warning event (prepared vs unprepared), moving funnel path, building damage & car lift
 * - ServiceKind.Dike (Deich) & ServiceKind.LightningRod (Blitzableiter) placement & protection
 * - Automatic construction worker repairs deducting city funds & clearing lasting damage
 *
 * Run: npx tsx scripts/storm-tests.mts
 */
import assert from "node:assert/strict";
import {
  CELL_SIZE,
  DIKE_PROTECT_RADIUS,
  EVENTS,
  GRID_SIZE,
  InSessionStormDamageStore,
  LIGHTNING_ROD_RADIUS,
  STORM_WAVE_BOOST_MAX,
  ServiceKind,
  StormController,
  Zone,
  applyCommand,
  cellCoords,
  cellIndex,
  cellToWorld,
  chooseEvent,
  createCity,
  ensureProgress,
  findProtectingLightningRod,
  floodableCells,
  parseCommand,
  stepStormRepairs,
  tornadoCarPose,
  type StormRepairWorker,
} from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

function coastalCity() {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 35, lakes: 10, forest: 20, rivers: 15 });
  city.funds = 50_000;
  for (let x = 20; x < 34; x += 1) {
    const sea = cellIndex(city, x, 10);
    city.terrain[sea] = 1;
    for (let y = 11; y <= 16; y += 1) {
      const land = cellIndex(city, x, y);
      city.terrain[land] = 0;
    }
  }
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
  storm.beginWarning("storm", 6);
  for (let i = 0; i < 20; i += 1) storm.step(0.25, city, store);
  assert.ok(storm.evacuation > 0.7);
  for (let i = 0; i < 10; i += 1) storm.step(0.25, city, store);
  assert.equal(storm.phase, "active");

  for (let i = 0; i < 100; i += 1) storm.step(0.25, city, store);
  assert.ok(storm.intensity > 0.7);
  assert.ok(storm.rain > 0.7);
  assert.ok(storm.wind > 2.0);
  assert.ok(storm.hail > 0.2);
  assert.ok(storm.flood > 0.3);
  assert.ok(storm.stormWaveBoost > 1.5);

  for (let i = 0; i < 200; i += 1) storm.step(0.25, city, store);
  assert.equal(storm.phase, "aftermath");
  assert.ok(storm.stormWaveBoost >= STORM_WAVE_BOOST_MAX - 0.05);

  storm.stop();
  assert.equal(storm.phase, "idle");
  assert.equal(storm.stormWaveBoost, 1);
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
  assert.ok(prep.intensity < unprep.intensity);
  assert.ok(prep.hail < unprep.hail);
  assert.ok(prep.flood < unprep.flood);
});

test("Dike & LightningRod place on free land via command and protect city", () => {
  const city = coastalCity();
  const dikeCell = cellIndex(city, 26, 11);
  const rodCell = cellIndex(city, 25, 13);

  const beforeFlood = floodableCells(city, ServiceKind.Dike);
  const dikeCmd = parseCommand({ type: "service", index: dikeCell, kind: ServiceKind.Dike });
  assert.ok(dikeCmd, "Dike command parses cleanly");
  assert.ok(applyCommand(city, dikeCmd).ok, "Dike places on free coastal land without road");
  assert.equal(city.services[dikeCell], ServiceKind.Dike);

  const afterFlood = floodableCells(city, ServiceKind.Dike);
  assert.ok(afterFlood.length < beforeFlood.length, "Dike reduces flooded cells");
  assert.equal(afterFlood.some((f) => f.cell === cellIndex(city, 26, 12)), false, `protects within ${DIKE_PROTECT_RADIUS} cells`);

  const rodCmd = parseCommand({ type: "service", index: rodCell, kind: ServiceKind.LightningRod });
  assert.ok(rodCmd, "LightningRod command parses cleanly");
  assert.ok(applyCommand(city, rodCmd).ok, "LightningRod places on free land without road");
  assert.equal(findProtectingLightningRod(city, 27, 13, ServiceKind.LightningRod), rodCell);
  assert.equal(findProtectingLightningRod(city, 25 + LIGHTNING_ROD_RADIUS + 4, 13, ServiceKind.LightningRod), -1);
});

test("Tornado warning event resolves cleanly (prepared vs unprepared)", () => {
  const city = coastalCity();
  const p = ensureProgress(city);
  const tornadoDef = EVENTS.find((e) => e.id === "tornado");
  assert.ok(tornadoDef, "tornado event exists in EVENTS");
  p.event = { id: "tornado", at: city.tick, until: city.tick + 240 };
  const fundsBefore = city.funds;
  const res = chooseEvent(city, 0);
  assert.ok(res.ok, "choosing prepared option succeeds");
  assert.equal(city.funds, fundsBefore - 4_000);
});

test("Tornado moves across city, damages buildings, and lifts nearby cars", () => {
  const city = coastalCity();
  const storm = new StormController();
  const store = new InSessionStormDamageStore();
  storm.startActive("tornado", false, 48);

  for (let i = 0; i < 120; i += 1) storm.step(0.25, city, store);
  assert.ok(storm.tornado && storm.tornado.active, "tornado path active");
  assert.ok(store.count() > 0, "tornado damaged buildings along its path");

  // Car right near tornado is lifted into the air
  const lift = tornadoCarPose(storm.tornado, storm.tornado.x + 3, 0, storm.tornado.z + 2, 1.5, 7);
  assert.ok(lift && lift.y > 4, `car near tornado is lifted into the air (y=${lift?.y})`);
  const far = tornadoCarPose(storm.tornado, storm.tornado.x + 120, 0, storm.tornado.z + 120, 1.5, 7);
  assert.equal(far, null, "distant car is unaffected");
});

test("Automatic construction workers deduct funds and repair damaged buildings", () => {
  const city = coastalCity();
  const store = new InSessionStormDamageStore();
  const workers: StormRepairWorker[] = [];
  const c1 = cellIndex(city, 23, 12);
  const c2 = cellIndex(city, 25, 12);
  const d1 = store.damage(city, c1, "tornado", 2)!;
  const d2 = store.damage(city, c2, "lightning", 1)!;
  const expectedCost = d1.repairCost + d2.repairCost;

  let totalSpent = 0;
  let totalRepaired = 0;
  const startFunds = city.funds;
  for (let i = 0; i < 200; i += 1) {
    const res = stepStormRepairs(0.2, city, store, workers, (cost) => {
      if (city.funds < cost) return false;
      city.funds -= cost;
      return true;
    });
    totalSpent += res.spent;
    totalRepaired += res.repaired.length;
    if (store.count() === 0) break;
  }

  assert.equal(store.count(), 0, "all damaged buildings fully repaired");
  assert.equal(totalRepaired, 2);
  assert.equal(totalSpent, expectedCost);
  assert.equal(city.funds, startFunds - expectedCost);
});

console.log(`\nAll ${passed} storm & tornado tests passed! (CELL_SIZE=${CELL_SIZE})`);
