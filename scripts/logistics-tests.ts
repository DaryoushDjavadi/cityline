import assert from "node:assert/strict";
import {
  DRIVER_HIRE_COST,
  DRIVER_UPKEEP,
  MAX_DRIVERS_PER_DEPOT,
  ServiceKind,
  applyCommand,
  buildMeta,
  cellIndex,
  cityLedger,
  cloneProgress,
  createCity,
  depotStatus,
  isSupplyBoosted,
  logisticsDriverUpkeep,
  logisticsOf,
  packCells,
  parseCommand,
  stepSimulation,
  supplyStatusForBuilding,
  writeCity,
} from "../shared/src/index.ts";

function findFlatStretch(city: ReturnType<typeof createCity>, len = 10): { x: number; y: number } {
  for (let y = 12; y < city.height - 12; y += 1) {
    for (let x = 12; x < city.width - 12 - len; x += 1) {
      let ok = true;
      for (let dx = -1; dx <= len; dx += 1) {
        for (let dy = -2; dy <= 2; dy += 1) {
          const i = cellIndex(city, x + dx, y + dy);
          if (city.terrain[i] !== 0) { ok = false; break; }
        }
        if (!ok) break;
      }
      if (ok) return { x, y };
    }
  }
  throw new Error("No flat land stretch found");
}

// 1. Setup city with road + Spedition + producers + consumers
const city = createCity(64, 64, 42);
city.funds = 200_000;
city.wood = 200;
const { x: sx, y: sy } = findFlatStretch(city, 12);

const roadCells: number[] = [];
for (let dx = 0; dx < 12; dx += 1) roadCells.push(cellIndex(city, sx + dx, sy));
const roadRes = applyCommand(city, { type: "road", cells: roadCells });
assert.equal(roadRes.ok, true, "Road should build cleanly");

const depotCell = cellIndex(city, sx + 1, sy - 1);
const lumberCell = cellIndex(city, sx + 3, sy - 1);
const farmCell = cellIndex(city, sx + 5, sy - 1);
const mineCell = cellIndex(city, sx + 7, sy - 1);
const factoryCell = cellIndex(city, sx + 9, sy - 1);
const shopCell = cellIndex(city, sx + 10, sy + 1);
const homeCell = cellIndex(city, sx + 2, sy + 1);

assert.equal(applyCommand(city, { type: "service", index: depotCell, kind: ServiceKind.Logistics }).ok, true, "Spedition should place");
assert.equal(applyCommand(city, { type: "build", cells: [lumberCell], kind: "lumber" }).ok, true, "Lumber should place");
assert.equal(applyCommand(city, { type: "build", cells: [farmCell], kind: "farm" }).ok, true, "Farm should place");
assert.equal(applyCommand(city, { type: "build", cells: [mineCell], kind: "mine" }).ok, true, "Mine should place");
assert.equal(applyCommand(city, { type: "build", cells: [factoryCell], kind: "factory" }).ok, true, "Factory should place");
assert.equal(applyCommand(city, { type: "build", cells: [shopCell], kind: "shop" }).ok, true, "Shop should place");
assert.equal(applyCommand(city, { type: "build", cells: [homeCell], kind: "cottage" }).ok, true, "Home should place");

// Depot starts with 0 drivers and clear hint
let st = depotStatus(city, depotCell);
assert.equal(st.drivers, 0);
assert.equal(st.activeTrucks, 0);
assert.equal(st.connectedRoad, true);
const producersWithoutFurnace = st.reachableProducers;
assert.ok(producersWithoutFurnace < 4, "Mine without furnace is not a steel producer");
assert.equal(applyCommand(city, { type: "mine", index: mineCell, action: "furnace" }).ok, true, "Mine furnace");
st = depotStatus(city, depotCell);
assert.ok(st.reachableProducers > producersWithoutFurnace, "Furnace turns the mine into a steel producer");
assert.ok(st.reachableProducers >= 4, "Should see all 4 connected producers");
assert.match(st.hint, /Fahrer/i);

// 2. Hire drivers -> trucks spawn immediately
const fundsBeforeHire = city.funds;
const hire1 = applyCommand(city, { type: "logistics", index: depotCell, action: "hire" });
assert.equal(hire1.ok, true);
assert.equal(city.funds, fundsBeforeHire - DRIVER_HIRE_COST);
assert.equal(logisticsDriverUpkeep(city), DRIVER_UPKEEP);

st = depotStatus(city, depotCell);
assert.equal(st.drivers, 1);
assert.equal(st.activeTrucks, 1, "Hiring 1st driver spawns 1st truck immediately");
assert.ok(st.trucks[0].path.length >= 1, "Truck has valid road path");

// Hire up to max (4), 5th rejected
for (let i = 0; i < MAX_DRIVERS_PER_DEPOT - 1; i += 1) {
  assert.equal(applyCommand(city, { type: "logistics", index: depotCell, action: "hire" }).ok, true);
}
const hire5 = applyCommand(city, { type: "logistics", index: depotCell, action: "hire" });
assert.equal(hire5.ok, false);
assert.equal(hire5.reason, "max_drivers");
assert.equal(depotStatus(city, depotCell).activeTrucks, 4);

// Fire 1 driver -> trims to 3 trucks
const fireRes = applyCommand(city, { type: "logistics", index: depotCell, action: "fire" });
assert.equal(fireRes.ok, true);
assert.equal(depotStatus(city, depotCell).drivers, 3);
assert.equal(depotStatus(city, depotCell).activeTrucks, 3);

// 3. Run simulation ticks -> trucks load cargo, deliver, earn €, boost buildings
let sawLoaded = false;
for (let t = 0; t < 45; t += 1) {
  stepSimulation(city);
  const trucks = logisticsOf(city).trucks;
  if (trucks.some((tr) => tr.phase === "to_dropoff" && tr.amount > 0)) sawLoaded = true;
}
assert.equal(sawLoaded, true, "Trucks must transition to to_dropoff with loaded cargo");

const stateAfter = logisticsOf(city);
assert.ok(stateAfter.totalDeliveries >= 2, `Expected >=2 deliveries, got ${stateAfter.totalDeliveries}`);
assert.ok(stateAfter.totalEarned >= 250, `Expected >=250 € earned, got ${stateAfter.totalEarned}`);

const anyBoosted = [factoryCell, shopCell, lumberCell, farmCell, mineCell].some((c) => isSupplyBoosted(city, c));
assert.equal(anyBoosted, true, "At least one serviced building should have active supply boost");

const supLine = supplyStatusForBuilding(city, factoryCell);
assert.ok(supLine && supLine.line.includes("Waren"), "Factory should show clear supply-chain summary");

// Ledger reflects driver upkeep
const ledger = cityLedger(city);
assert.ok(ledger.upkeep >= 3 * DRIVER_UPKEEP, "Ledger upkeep includes driver salaries");

// 4. Move Spedition -> keeps drivers & deliveries
const newDepotCell = cellIndex(city, sx + 4, sy + 1);
const moveRes = applyCommand(city, { type: "move", from: depotCell, to: newDepotCell });
assert.equal(moveRes.ok, true, "Moving Spedition should succeed");
assert.equal(depotStatus(city, newDepotCell).drivers, 3, "Drivers preserved after move");
assert.ok(depotStatus(city, newDepotCell).deliveries >= 2, "Deliveries preserved after move");

// 5. Save/Load & cloneProgress round-trip
const meta = buildMeta(city);
const packed = packCells(city);
const restored = createCity(64, 64, 1);
writeCity(restored, packed, meta);
assert.equal(depotStatus(restored, newDepotCell).drivers, 3, "Restored city preserves drivers");
assert.equal(logisticsOf(restored).totalDeliveries, stateAfter.totalDeliveries, "Restored city preserves deliveries");

// Backward-compatible old save without logistics field
const legacyProg = cloneProgress({ v: 1, seeded: true, rank: 2, ach: 0, event: null, nextEvent: 500, effects: [], last: null, stats: { trade: 0, festivals: 0, storms: 0, events: 0, challenges: 0, mood: 0, happy: 0 }, challenge: null });
assert.equal(legacyProg?.logistics, undefined, "Old saves stay clean without logistics");

// 6. Protocol command parsing
assert.deepEqual(parseCommand({ type: "logistics", index: 123, action: "hire" }), { type: "logistics", index: 123, action: "hire" });
assert.deepEqual(parseCommand({ type: "logistics", index: 123, action: "fire" }), { type: "logistics", index: 123, action: "fire" });
assert.equal(parseCommand({ type: "logistics", index: 123, action: "invalid" }), null);

// 7. Bulldoze Spedition -> removes depot & trucks
const bullRes = applyCommand(city, { type: "bulldoze", cells: [newDepotCell] });
assert.equal(bullRes.ok, true);
assert.equal(logisticsOf(city).depots.length, 0);
assert.equal(logisticsOf(city).trucks.length, 0);

console.log(`ALL LOGISTICS TESTS PASSED! (${stateAfter.totalDeliveries} deliveries, +${stateAfter.totalEarned} € in 45 ticks)`);
