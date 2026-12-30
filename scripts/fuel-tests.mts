/** Petrol: the present, what it costs, and the way to the next station. */
import * as assert from "node:assert/strict";
import { applyCommand, cityToSave, createCity, fuelCost, gasStations, giftSpot, nextStation, parseCommand, saveToCity, ServiceKind, budgetForPriceTier, isRoad, cellCoords, cellIndex, canPlace, isBeach, isWater, TOW_COST } from "../shared/src/index.ts";
let ok = 0;
const check = (_: string, run: () => void): void => { run(); ok += 1; };
const city = createCity();
city.funds = 100_000;
const gift = { type: "fuel", act: "gift", cell: 0, litres: 0 } as const;
check("no streets, no station yet", () => { assert.equal(giftSpot(city), -1); assert.equal(applyCommand(city, gift).ok, false); assert.ok(!city.progress?.gasGift); });
let row: number[] = [];
for (let y = 10; y < 118 && row.length < 16; y += 1) {
  row = [];
  for (let x = 10; x < 118 && row.length < 16; x += 1) row = canPlace(city, cellIndex(city, x, y), "road") && [y, y + 1].every((at) => !isWater(city, cellIndex(city, x, at)) && !isBeach(city, cellIndex(city, x, at))) ? [...row, cellIndex(city, x, y)] : [];
}
check("streets", () => { assert.equal(row.length, 16); assert.ok(applyCommand(city, { type: "road", cells: row }).ok); });
check("comes once, free, beside a road", () => {
  const funds = city.funds;
  const got = applyCommand(city, gift);
  assert.ok(got.ok);
  assert.equal(city.funds, funds);
  const cell = got.applied[0]!;
  assert.equal(city.services[cell], ServiceKind.GasStation);
  const { x, y } = cellCoords(city, cell);
  assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isRoad(city, cellIndex(city, x + dx!, y + dy!))));
  assert.equal(applyCommand(city, gift).ok, false);
  assert.deepEqual(gasStations(city), [cell]);
});
const [cell] = gasStations(city);
check("saved with the city", () => { const back = saveToCity(cityToSave(city)); assert.equal(back.progress?.gasGift, 1); assert.equal(applyCommand(back, gift).ok, false); });
check("price of the station counts", () => {
  city.budget[cell!] = budgetForPriceTier("cheap");
  const cheap = fuelCost(city, "pump", cell!, 60);
  city.budget[cell!] = budgetForPriceTier("expensive");
  assert.ok(cheap === 89 && fuelCost(city, "pump", cell!, 60) === 143);
});
check("the till pays, but never into debt", () => {
  const funds = city.funds;
  assert.equal(applyCommand(city, { type: "fuel", act: "tow", cell: cell!, litres: 60 }).spent, 143 + TOW_COST);
  assert.equal(city.funds, funds - 143 - TOW_COST);
  city.funds = 20;
  assert.ok(applyCommand(city, { type: "fuel", act: "pump", cell: cell!, litres: 60 }).ok);
  assert.equal(city.funds, 0);
  city.funds = -50;
  assert.ok(applyCommand(city, { type: "fuel", act: "pump", cell: -1, litres: 10 }).ok);
  assert.equal(city.funds, -50);
});
check("next station", () => assert.equal(nextStation(city, 0, 0)?.cell, cell));
check("no nonsense over the wire", () => {
  assert.equal(parseCommand({ type: "fuel", act: "pump", cell: 5, litres: 500 }), null);
  assert.equal(parseCommand({ type: "fuel", act: "x", cell: 5, litres: 5 }), null);
  assert.equal(parseCommand({ type: "fuel", act: "pump", cell: 5, litres: NaN }), null);
  assert.ok(parseCommand({ type: "fuel", act: "pump", cell: 5, litres: 12.5 }));
});
check("a town with one gets none", () => { const other = saveToCity(cityToSave(city)); delete other.progress!.gasGift; const got = applyCommand(other, gift); assert.ok(got.ok && got.applied.length === 0); });
console.log(`fuel-tests: ${ok} ok`);
