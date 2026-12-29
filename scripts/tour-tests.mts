/** The city tour stays on the streets, goes on for minutes and shows sights; fairy lights hang where the shops are. */
import assert from "node:assert/strict";
import { cellCoords, cellIndex, cellToWorld, createCity, isRoad, POWER_BIT, ServiceKind, Zone } from "../shared/src/index.ts";
import { CityTour } from "../client/src/game/cityTour.ts";
import { garlandSpots } from "../client/src/render/fairyLights.ts";
let ok = 0;
const test = (name: string, run: () => void): void => { run(); ok += 1; console.log("ok", name); };
const town = () => {
  const city = createCity();
  const put = (x: number, y: number, bits: number): void => { city.roads[cellIndex(city, x, y)] = 16 | bits; };
  for (let i = 30; i <= 50; i += 1) { put(i, 30, 10); put(i, 45, 10); }
  for (let j = 31; j < 45; j += 1) { put(30, j, 5); put(50, j, 5); }
  put(30, 30, 6); put(50, 30, 12); put(30, 45, 3); put(50, 45, 9);
  return city;
};
const start = { x: 0, z: 0, azimuth: 0.6, distance: 200, polar: 0.9 };
test("without a street there is no tour", () => { const t = new CityTour(); assert.equal(t.start(createCity(), start), false); assert.equal(t.active, false); });
test("three minutes along the street, close to the ground", () => {
  const city = town();
  const t = new CityTour();
  const { x, z } = cellToWorld(city, 40, 30);
  assert.ok(t.start(city, { ...start, x, z }));
  const cells = new Set<number>();
  let low = 0;
  for (let i = 0; i < 180 * 30; i += 1) {
    t.step(1 / 30, city);
    const v = t.view!;
    assert.ok(Number.isFinite(v.x + v.z + v.azimuth + v.distance + v.polar));
    const at = { x: Math.floor(v.x / 10 + city.width / 2), y: Math.floor(v.z / 10 + city.height / 2) };
    if (i > 600) { assert.ok(v.distance < 50); if (v.distance < 26) low += 1; let near = false; for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) near ||= isRoad(city, cellIndex(city, at.x + dx, at.y + dy)); assert.ok(near, "off the street"); }
    cells.add(cellIndex(city, at.x, at.y));
  }
  assert.ok(cells.size > 55, String(cells.size));
  assert.ok(low > 180 * 30 * 0.4, `only ${low} steps near the ground`);
});
test("a sight gets its round and the tour goes on", () => {
  const city = town();
  city.services[cellIndex(city, 40, 38)] = ServiceKind.CityHall;
  const at = cellToWorld(city, 40, 38);
  const t = new CityTour();
  t.start(city, { ...start, ...cellToWorld(city, 40, 30) });
  let near = 0, away = 0;
  for (let i = 0; i < 80 * 30; i += 1) { t.step(1 / 30, city); const d = Math.hypot(t.view!.x - at.x, t.view!.z - at.z); if (d < 12) near += 1; else if (near) away += 1; }
  assert.ok(near > 60 && away > 300, `${near} ${away}`);
});
test("a street torn away does not stop the game", () => {
  const city = town();
  const t = new CityTour();
  t.start(city, { ...start, ...cellToWorld(city, 40, 30) });
  t.step(1, city);
  city.roads.fill(0);
  for (let i = 0; i < 90; i += 1) t.step(1, city);
});
test("fairy lights: only at lit shops, on straight streets, every other cell", () => {
  const city = town();
  assert.equal(garlandSpots(city).length, 0);
  for (let i = 34; i < 42; i += 1) { const c = cellIndex(city, i, 31); city.zones[c] = Zone.Commercial; city.levels[c] = 2; if (i < 40) city.utility[c] = POWER_BIT; }
  const spots = garlandSpots(city);
  assert.equal(spots.length, 3);
  for (const s of spots) { assert.equal(cellCoords(city, s.cell).y, 30); assert.equal(s.across, false); }
});
console.log(`${ok} Prüfungen bestanden`);
