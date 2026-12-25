import assert from "node:assert/strict";
import {
  applyCommand,
  cellIndex,
  cityLedger,
  computeStats,
  constructionCapacity,
  constructionJobPhase,
  constructionVehicles,
  createCity,
  goalMask,
  goalProgress,
  HOUSE_UPGRADES,
  houseHappiness,
  houseJobsAt,
  houseUpgradesAt,
  cityToSave,
  saveToCity,
  ServiceKind,
  stepSimulation,
} from "../shared/src/index.ts";

const city = createCity(undefined, undefined, { seed: 42, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.funds = 250_000;
city.wood = 100;

// Build a clean road & two residential cottages + power/water
city.terrain.fill(0);
const roadCells = [
  cellIndex(city, 14, 16),
  cellIndex(city, 15, 16),
  cellIndex(city, 16, 16),
  cellIndex(city, 17, 16),
  cellIndex(city, 18, 16),
  cellIndex(city, 19, 16),
];
assert.equal(applyCommand(city, { type: "road", cells: roadCells }).ok, true);

const homeA = cellIndex(city, 15, 15);
const homeB = cellIndex(city, 17, 15);
assert.equal(applyCommand(city, { type: "build", cells: [homeA], kind: "cottage" }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [homeB], kind: "cottage" }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 14, 15), kind: ServiceKind.Power }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 16, 15), kind: ServiceKind.Water }).ok, true);
stepSimulation(city);

// 0. Verify realistic multi-minute build durations (240..360 ticks at 2 ticks/s = 2..3 min at 1x)
for (const meta of Object.values(HOUSE_UPGRADES)) {
  assert.ok(meta.buildTicks >= 240 && meta.buildTicks <= 360, `${meta.id} buildTicks should be 2–3 min (240..360), got ${meta.buildTicks}`);
}

// 1. Before Baufirma: capacity is no_company and houseUpgrade fails cleanly
assert.equal(constructionCapacity(city).status, "no_company");
const failNoComp = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" });
assert.equal(failNoComp.ok, false);
assert.equal(failNoComp.reason, "no_company");

// 2. Place Baufirma: capacity is no_workers until a worker is hired
const compCell = cellIndex(city, 18, 15);
assert.equal(applyCommand(city, { type: "service", index: compCell, kind: ServiceKind.Construction }).ok, true);
assert.equal(constructionCapacity(city).status, "no_workers");
const failNoWorkers = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" });
assert.equal(failNoWorkers.ok, false);
assert.equal(failNoWorkers.reason, "no_workers");

// 3. Hire 2 workers -> ready!
assert.equal(applyCommand(city, { type: "construction", index: compCell, action: "hire" }).ok, true);
assert.equal(applyCommand(city, { type: "construction", index: compCell, action: "hire" }).ok, true);
assert.equal(constructionCapacity(city).status, "ready");
assert.equal(constructionCapacity(city).freeWorkers, 2);

// Baseline stats before upgrades
const baseStats = computeStats(city);
const baseLedger = cityLedger(city);
const baseMood = houseHappiness(city, homeA).score;

// 4. Order Pool & Solar on homeA -> starts in driving_to_site with a valid road path!
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pool" }).ok, true);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "solar" }).ok, true);
assert.equal(constructionCapacity(city).status, "all_busy");
const activeJobs = houseJobsAt(city, homeA);
assert.equal(activeJobs.length, 2);
assert.equal(activeJobs[0]!.status, "driving_to_site");
assert.ok(Array.isArray(activeJobs[0]!.path) && activeJobs[0]!.path!.length >= 2, "Van should have a road path from company to house");
const failBusy = applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pavilion" });
assert.equal(failBusy.ok, false);
assert.equal(failBusy.reason, "all_busy");

// Step a few ticks until van arrives -> transitions to building Phase 1
for (let i = 0; i < 6; i += 1) stepSimulation(city);
const poolJob1 = houseJobsAt(city, homeA).find((j) => j.upgrade === "pool")!;
assert.equal(poolJob1.status, "building");
assert.equal(constructionJobPhase(poolJob1), 1, "Early construction should be Phase 1");

// Step into Phase 2 (~40% progress) and verify save/load mid-construction
for (let i = 0; i < 130; i += 1) stepSimulation(city);
const poolJob2 = houseJobsAt(city, homeA).find((j) => j.upgrade === "pool")!;
assert.equal(constructionJobPhase(poolJob2), 2, "Mid construction should be Phase 2");

const midSave = cityToSave(city, "MidBuild");
const midRestored = saveToCity(JSON.parse(JSON.stringify(midSave)));
assert.ok(midRestored, "Mid-construction save should parse cleanly");
const restoredPoolJob = houseJobsAt(midRestored!, homeA).find((j) => j.upgrade === "pool");
assert.ok(restoredPoolJob, "Active job should survive save/load");
assert.equal(restoredPoolJob!.status, "building");
assert.equal(constructionJobPhase(restoredPoolJob!), 2);

// Step into Phase 3 (~75% progress)
for (let i = 0; i < 110; i += 1) stepSimulation(city);
const poolJob3 = houseJobsAt(city, homeA).find((j) => j.upgrade === "pool")!;
assert.equal(constructionJobPhase(poolJob3), 3, "Late construction should be Phase 3");

// Complete Pool & Solar -> returning van appears briefly then finishes return
for (let i = 0; i < 120; i += 1) stepSimulation(city);
assert.equal(houseJobsAt(city, homeA).length, 0);
assert.deepEqual([...houseUpgradesAt(city, homeA)].sort(), ["pool", "solar"]);
// Step a few ticks so any returning vans reach the depot
for (let i = 0; i < 10; i += 1) stepSimulation(city);
assert.equal(constructionVehicles(city).length, 0, "Returning vans should clear upon reaching depot");

// Order Greenhouse, Pavilion, Garage as well
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "greenhouse" }).ok, true);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "pavilion" }).ok, true);
for (let i = 0; i < 320; i += 1) stepSimulation(city);
assert.equal(applyCommand(city, { type: "houseUpgrade", index: homeA, upgrade: "garage" }).ok, true);
for (let i = 0; i < 260; i += 1) stepSimulation(city);
assert.equal(houseUpgradesAt(city, homeA).length, 5);

// 5. Verify real bonuses
const afterStats = computeStats(city);
const afterLedger = cityLedger(city);
const afterMood = houseHappiness(city, homeA).score;
assert.ok(afterStats.powerCapacity >= baseStats.powerCapacity + 4, "Solar should add +4 power capacity");
assert.ok(afterStats.foodCapacity >= baseStats.foodCapacity + 2, "Greenhouse should add +2 food capacity");
assert.ok(afterLedger.income > baseLedger.income, "House upgrades should increase city tax/rent income");
assert.ok(afterMood > baseMood, "House upgrades should increase house happiness");

// 6. Verify quests
assert.notEqual(goalMask(city) & 16384, 0, "Baufirma quest bit 16384 should be satisfied");
assert.notEqual(goalMask(city) & 32768, 0, "House upgrade quest bit 32768 should be satisfied");
assert.equal(goalMask(city) & 4096, 0, "Police quest bit 4096 not yet done");
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 19, 15), kind: ServiceKind.Police }).ok, true);
assert.notEqual(goalMask(city) & 4096, 0, "Police quest bit 4096 should be satisfied");

const depotCell = cellIndex(city, 16, 17);
assert.equal(applyCommand(city, { type: "service", index: depotCell, kind: ServiceKind.Logistics }).ok, true);
assert.equal(applyCommand(city, { type: "logistics", index: depotCell, action: "hire" }).ok, true);
assert.notEqual(goalMask(city) & 8192, 0, "Logistics quest bit 8192 should be satisfied");
assert.equal(goalProgress(city, 32768).ratio, 1);

// 7. Save & Reload round-trip + legacy save migration (job without status/path/pathStep)
const raw = cityToSave(city, "Teststadt");
const legacyJson = JSON.parse(JSON.stringify(raw));
legacyJson.meta.progress.construction.jobs = [
  {
    id: 99,
    companyCell: compCell,
    houseCell: homeB,
    upgrade: "pool",
    workerName: "Legacy Builder",
    startedTick: 10,
    totalTicks: 18,
    progress: 16,
  },
];
const restored = saveToCity(legacyJson);
assert.ok(restored, "Legacy save should parse cleanly");
assert.equal(houseUpgradesAt(restored!, homeA).length, 5, "Upgrades should survive save/load");
assert.equal(constructionCapacity(restored!).totalWorkers, 2, "Workers should survive save/load");
const legacyJob = houseJobsAt(restored!, homeB)[0];
assert.ok(legacyJob, "Legacy job should load");
assert.equal(legacyJob!.status, "building", "Legacy job without status should default to building");
for (let i = 0; i < 4; i += 1) stepSimulation(restored!);
assert.ok(houseUpgradesAt(restored!, homeB).includes("pool"), "Legacy job should finish cleanly");

console.log("ALL CONSTRUCTION, VAN, PHASE, SAVE-MIGRATION & QUEST TESTS PASSED!");
