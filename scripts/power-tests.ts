/** Electricity: old towns stay lit, evenings cost more, batteries bridge, outages are harmless, sales pay. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, createShowTown, powerBook, powerNet, peakLoad, POWER_BIT, ServiceKind, stepSimulation, SHOW_TOWNS, shedCells, loadAt, parseCommand, cloneProgress, FLICKER_STEPS, DAY_TICKS, plantProblem, windAt, sunAt, windShare, canPlace, type CityState } from "../shared/src/index.ts";

const lit = (city: CityState) => { let n = 0; for (let i = 0; i < city.levels.length; i += 1) if (city.levels[i]! > 0 && city.utility[i]! & POWER_BIT) n += 1; return n; };
const day = (city: CityState, steps = DAY_TICKS): Set<string> => { const moods = new Set<string>(); for (let k = 0; k < steps; k += 1) { stepSimulation(city); moods.add(powerBook(city).mood); } return moods; };

// 1. Ready-made towns stand on their old plants and never go dark
for (const town of SHOW_TOWNS.slice(0, 2)) {
  const city = createShowTown(town.id);
  stepSimulation(city);
  const before = lit(city);
  const t = performance.now();
  const moods = day(city, 300);
  console.log(town.id, before, "Häuser hell", [...moods].join(" "), powerBook(city).gift, "geschenkt", ((performance.now() - t) / 300).toFixed(2), "ms je Schritt");
  assert.ok(!moods.has("dark") && !moods.has("flicker"), town.id);
  assert.ok(lit(city) >= before * 0.98);
}

const city = createShowTown(SHOW_TOWNS[0]!.id);
stepSimulation(city);
const state = city.progress!.power!;
assert.ok(loadAt(powerNet(city).loads, 19) > loadAt(powerNet(city).loads, 3) * 1.4, "evening peak");

// 2. Too little: first flickering, then quarters, clinics never
state.gift = 0;
for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === ServiceKind.Power) city.budget[i] = 50;
const all = lit(city);
let first = -1;
let dark = -1;
for (let k = 0; k < DAY_TICKS && dark < 0; k += 1) { stepSimulation(city); const { mood } = powerBook(city); if (mood === "flicker" && first < 0) first = k; if (mood === "dark") dark = k; }
assert.ok(first >= 0 && dark - first >= FLICKER_STEPS - 2, `Flackern ${first}, dunkel ${dark}`);
assert.ok(lit(city) < all && lit(city) > all * 0.2);
for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === ServiceKind.Clinic) assert.ok(city.utility[i]! & POWER_BIT);
// Not another house every step
let flips = 0; let last = lit(city);
for (let k = 0; k < 60; k += 1) { stepSimulation(city); const now = lit(city); if (now !== last) flips += 1; last = now; }
assert.ok(flips < 12, `${flips} Wechsel`);
// Orders differ
assert.notDeepEqual(shedCells(city, 200, 0), shedCells(city, 200, 2));

// 3. Emergency generators help at once, also twice, and end by themselves
const need = powerBook(city);
assert.ok(applyCommand(city, { type: "power", action: "boost", stars: 3 }).ok);
assert.ok(powerBook(city).supply > need.supply && applyCommand(city, { type: "power", action: "boost", stars: 1 }).ok);
for (let k = 0; k < 130; k += 1) stepSimulation(city);
assert.equal(city.progress!.power!.boost, null);

// 4. Enough again: lights on, surplus is sold and can be switched off
city.progress!.power!.gift = peakLoad(powerNet(city).loads);
day(city, 60);
assert.equal(city.progress!.power!.shed, 0);
assert.ok(lit(city) >= all * 0.98);
for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === ServiceKind.Power) city.budget[i] = 150;
city.revision += 1; stepSimulation(city);
const rich = powerBook(city);
if (rich.surplus > 0) { assert.ok(rich.sale > 0); applyCommand(city, { type: "power", action: "sell", on: false }); assert.equal(powerBook(city).sale, 0); }

// 5. Placement and weather
let wave = -1; let hill = -1;
for (let i = 0; i < city.services.length; i += 1) { if (wave < 0 && canPlace(city, i, "service", { kind: ServiceKind.WavePlant })) wave = i; if (hill < 0 && canPlace(city, i, "service", { kind: ServiceKind.WindTurbine })) hill = i; }
assert.ok(wave >= 0 && hill >= 0);
assert.equal(plantProblem(city, hill, ServiceKind.WavePlant) !== null, true);
const roomy = city.funds = 1e6;
assert.ok(applyCommand(city, { type: "service", index: wave, kind: ServiceKind.WavePlant }).ok && applyCommand(city, { type: "service", index: hill, kind: ServiceKind.WindTurbine }).ok);
assert.equal(city.funds, roomy - 10000);
stepSimulation(city);
assert.ok(powerBook(city).plants.some((p) => p.kind === ServiceKind.WavePlant && p.out > 60) && powerBook(city).plants.some((p) => p.kind === ServiceKind.WindTurbine && p.out > 10));
assert.ok(applyCommand(city, { type: "bulldoze", cells: [wave] }).ok && city.services[wave] === 0);
assert.ok(sunAt(300) > 0.3 && sunAt(0) === 0);
let lo = 9; let hi = 0; for (let t = 0; t < 6000; t += 50) { lo = Math.min(lo, windAt(t)); hi = Math.max(hi, windAt(t)); }
assert.ok(hi - lo > 0.4);
assert.ok(windShare(city, hill) >= 0.4);

// 6. Foreign data
assert.equal(parseCommand({ type: "power", action: "boost", stars: 9 }), null);
assert.deepEqual(parseCommand({ type: "power", action: "sell", on: true }), { type: "power", action: "sell", on: true });
assert.equal(cloneProgress(JSON.parse(JSON.stringify(city.progress)))!.power!.v, 1);
console.log("power-tests ok");
