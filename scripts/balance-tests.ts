import assert from "node:assert/strict";
import {
  ServiceKind,
  applyCommand,
  cellIndex,
  createCity,
  depotStatus,
  logisticsOf,
  stepSimulation,
} from "../shared/src/index.ts";

function findFlatPatch(city: ReturnType<typeof createCity>, w = 14, h = 6): { x: number; y: number } {
  for (let y = 10; y < city.height - 10 - h; y += 1) {
    for (let x = 10; x < city.width - 10 - w; x += 1) {
      let ok = true;
      for (let dy = 0; dy < h && ok; dy += 1) {
        for (let dx = 0; dx < w && ok; dx += 1) {
          if (city.terrain[cellIndex(city, x + dx, y + dy)] !== 0) ok = false;
        }
      }
      if (ok) return { x, y };
    }
  }
  throw new Error("No flat patch found");
}

const city = createCity(64, 64, { seed: 42 });
const { x: sx, y: sy } = findFlatPatch(city, 14, 6);
const roadY = sy + 2;

const roadCells: number[] = [];
for (let dx = 0; dx < 12; dx += 1) roadCells.push(cellIndex(city, sx + dx, roadY));
assert.equal(applyCommand(city, { type: "road", cells: roadCells }).ok, true);

// Build a balanced starter town: power, water, lumber, farm, mine, spedition, factory, shop, 6 homes
const depot = cellIndex(city, sx + 5, roadY - 1);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, sx, roadY - 1), kind: ServiceKind.Power }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, sx + 1, roadY - 1), kind: ServiceKind.Water }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [cellIndex(city, sx + 2, roadY - 1)], kind: "lumber" }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [cellIndex(city, sx + 3, roadY - 1)], kind: "farm" }).ok, true);
const mineCell = cellIndex(city, sx + 4, roadY - 1);
assert.equal(applyCommand(city, { type: "build", cells: [mineCell], kind: "mine" }).ok, true);
assert.equal(applyCommand(city, { type: "mine", index: mineCell, action: "furnace" }).ok, true);
assert.equal(applyCommand(city, { type: "service", index: depot, kind: ServiceKind.Logistics }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [cellIndex(city, sx + 6, roadY - 1)], kind: "factory" }).ok, true);
assert.equal(applyCommand(city, { type: "build", cells: [cellIndex(city, sx + 7, roadY - 1)], kind: "shop" }).ok, true);
// Step 45 ticks so lumber produces enough wood for all 6 starter homes on seed 42
for (let t = 0; t < 45; t += 1) stepSimulation(city);
for (let dx = 0; dx < 6; dx += 1) {
  const res = applyCommand(city, { type: "build", cells: [cellIndex(city, sx + dx, roadY + 1)], kind: "cottage" });
  assert.equal(res.ok, true, `cottage ${dx} failed: ${res.reason} (wood=${city.wood}, funds=${city.funds})`);
}

// Hire 2 drivers at the Spedition
assert.equal(applyCommand(city, { type: "logistics", index: depot, action: "hire" }).ok, true);
assert.equal(applyCommand(city, { type: "logistics", index: depot, action: "hire" }).ok, true);

const fundsAtStart = city.funds;
let minFunds = city.funds;
let sawDeliveryEvent = false;

for (let t = 1; t <= 200; t += 1) {
  stepSimulation(city);
  minFunds = Math.min(minFunds, city.funds);
  const events = logisticsOf(city).recentDeliveries ?? [];
  if (events.length > 0) sawDeliveryEvent = true;
}

const st = depotStatus(city, depot);
assert.ok(city.funds > fundsAtStart, `Expected positive 200-tick cashflow: start=${fundsAtStart}, end=${city.funds}`);
assert.ok(minFunds > 5000, `Expected no bankruptcy dip: minFunds=${minFunds}`);
assert.ok(st.deliveries >= 40, `Expected lively logistics deliveries in 200 ticks, got ${st.deliveries}`);
assert.ok(st.earned >= 6000, `Expected substantial logistics revenue, got ${st.earned}`);
assert.ok((city.wood ?? 0) >= 60, `Expected healthy wood stock, got ${city.wood}`);
assert.ok((city.steel ?? 0) >= 50, `Expected healthy steel stock, got ${city.steel}`);
assert.ok(sawDeliveryEvent, "Expected recentDeliveries popup events to be emitted");
assert.ok((logisticsOf(city).recentDeliveries?.length ?? 0) <= 10, "recentDeliveries ring buffer capped at 10");

console.log(
  `ALL BALANCE TESTS PASSED! (200 ticks: funds ${Math.round(fundsAtStart)} -> ${Math.round(city.funds)}, ${st.deliveries} deliveries, +${Math.round(st.earned)} € logistics, wood=${Math.round(city.wood ?? 0)}, steel=${Math.round(city.steel ?? 0)})`
);
