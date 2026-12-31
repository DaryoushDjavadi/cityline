/** Saved storm damage: round trip, resumed repairs, old saves, sanitizing and coop changes.
 * Run: npx tsx scripts/storm-save-tests.mts
 */
import assert from "node:assert/strict";
import {
  GRID_SIZE, InSessionStormDamageStore, MAX_STORM_DAMAGE, StormController, Zone,
  applyCommand, cellIndex, cloneProgress, createCity, diffStormDamage, ensureProgress,
  mergeStormDamage, parseCommand, stepStormRepairs, storeStormDamage, stormDamageMap,
  type StormRepairWorker,
} from "../shared/src/index.ts";
import { cityToSave, saveToCity } from "../shared/src/save.ts";

function makeCity() {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 35, lakes: 10, forest: 20, rivers: 15 });
  city.funds = 50_000;
  for (let x = 22; x < 30; x += 1) {
    const c = cellIndex(city, x, 12);
    city.terrain[c] = 0;
    city.zones[c] = Zone.Residential;
    city.levels[c] = 2;
  }
  ensureProgress(city);
  return city;
}

const roundTrip = (city: ReturnType<typeof makeCity>) => {
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Sturmspeicher-Test", "STURMTEST"))));
  assert.ok(loaded, "save loads");
  return loaded;
};

const city = makeCity();
const cells = [22, 23, 24, 25].map((x) => cellIndex(city, x, 12));
const store = new InSessionStormDamageStore();
const first = store.damage(city, cells[0]!, "tornado", 3, 1000)!;
const second = store.damage(city, cells[1]!, "lightning", 1, 1001)!;
const third = store.damage(city, cells[2]!, "flood", 2, 1002)!;
first.paid = true;
first.progress = 0.6;
first.repairCost = 1234; // keep the saved cost rather than recomputing it
city.funds -= first.repairCost;
third.progress = 0.2;
store.clear(cells[2]!);
store.damage(city, cells[2]!, "wind", 2, 1003);
storeStormDamage(city, store);

const loaded = roundTrip(city);
assert.deepEqual(loaded.progress?.stormDamage, store.serialize());
const restored = new InSessionStormDamageStore();
restored.restore(loaded);
assert.deepEqual(restored.serialize(), store.serialize());
console.log("✓ storm damage survives a save round trip");

// Unpaid repair waits for money, also after loading; paid repair continues without paying again.
const free = restored.get(first.cell)!;
const money = loaded.funds;
loaded.funds = 0;
const workers: StormRepairWorker[] = [];
let spent = 0;
const step = (dt: number) => {
  const r = stepStormRepairs(dt, loaded, restored, workers, (cost) => {
    if (loaded.funds < cost) return false;
    loaded.funds -= cost;
    spent += cost;
    return true;
  });
  return r;
};
for (let i = 0; i < 5; i += 1) step(0.2);
assert.ok(workers.length > 0, "workers return after loading");
assert.ok(restored.get(first.cell) === undefined || restored.get(first.cell)!.progress > 0.6, "paid repair continues without money");
for (let i = 0; i < 40; i += 1) step(0.2);
assert.equal(restored.get(first.cell), undefined, "previously paid building is repaired");
assert.equal(spent, 0);
assert.equal(restored.get(second.cell)?.paid, false);
assert.equal(restored.get(second.cell)?.repairCost, second.repairCost);
void free;

storeStormDamage(loaded, restored);
const again = roundTrip(loaded);
restored.restore(again);
assert.deepEqual([...restored.list()].map((d) => d.cell), [second.cell, cells[2]!]);
again.funds = money;
let unpaidSpent = 0;
const unpaidWorkers: StormRepairWorker[] = [];
for (let i = 0; i < 300 && restored.count() > 0; i += 1) {
  unpaidSpent += stepStormRepairs(0.2, again, restored, unpaidWorkers, (cost) => {
    again.funds -= cost;
    return true;
  }).spent;
}
assert.equal(restored.count(), 0);
assert.equal(unpaidSpent, second.repairCost + restoredCost(2));
assert.equal(again.funds, money - unpaidSpent);
storeStormDamage(again, restored);
assert.equal(again.progress?.stormDamage, undefined);
assert.equal(roundTrip(again).progress?.stormDamage, undefined);
console.log("✓ repairs resume with saved progress and charge each building only once");

function restoredCost(_severity: number): number {
  return 750;
}

// Old saves without the field.
const old = makeCity();
const oldLoaded = roundTrip(old);
assert.equal(oldLoaded.progress?.stormDamage, undefined);
restored.restore(city);
restored.restore(oldLoaded);
assert.equal(restored.count(), 0);
console.log("✓ old saves without stormDamage load and clear previous damage");

// Sanitize untrusted data.
const valid = { cell: cells[0]!, severity: 2, cause: "tornado", repairCost: 750, progress: 0.3, paid: true, createdAt: 5 };
const dirty = cityToSave(old, "Sturmspeicher-Test", "STURMTEST");
(dirty.meta.progress as unknown as Record<string, unknown>).stormDamage = [
  null, 4, "x",
  { ...valid, extra: "drop me", progress: -2 },
  { ...valid, severity: 3 },
  { ...valid, cell: -1 },
  { ...valid, cell: 1.5 },
  { ...valid, cell: 128 * 128 },
  { ...valid, cell: cells[1], severity: 9 },
  { ...valid, cell: cells[1], cause: "meteor" },
  { ...valid, cell: cells[1], progress: 1 },
  { ...valid, cell: cells[1], repairCost: 999999, progress: "bad", paid: "yes", createdAt: -5 },
];
const clean = saveToCity(JSON.parse(JSON.stringify(dirty)));
assert.deepEqual(clean?.progress?.stormDamage, [
  { ...valid, progress: 0 },
  { ...valid, cell: cells[1], repairCost: 10000, progress: 0, paid: false, createdAt: 0 },
]);
assert.equal(cloneProgress({ ...old.progress, stormDamage: "broken" })?.stormDamage, undefined);
const many = Array.from({ length: MAX_STORM_DAMAGE + 50 }, (_, i) => ({ ...valid, cell: i }));
assert.equal(cloneProgress({ ...old.progress, stormDamage: many })?.stormDamage?.length, MAX_STORM_DAMAGE);

const demolished = makeCity();
ensureProgress(demolished).stormDamage = [{ ...valid, severity: 2, cause: "tornado" }];
demolished.levels[cells[0]!] = 0;
restored.restore(demolished);
assert.equal(restored.count(), 0, "damage on a demolished building is dropped");
console.log("✓ invalid saved damage is sanitized and capped");

// Coop: changes travel through the normal command channel.
const shared = makeCity();
const start = shared.funds;
const send = (changes: unknown) => {
  const cmd = parseCommand({ type: "stormDamage", changes });
  assert.ok(cmd, "storm damage command parses");
  return applyCommand(shared, cmd);
};
const local = new InSessionStormDamageStore();
local.damage(shared, cells[0]!, "tornado", 2, 10);
assert.ok(send(diffStormDamage(new Map(), local.list())).ok);
assert.equal(shared.funds, start);
let base = stormDamageMap(shared.progress?.stormDamage);
local.hydrate([...base.values()]);
local.get(cells[0]!)!.paid = true;
local.get(cells[0]!)!.progress = 0.4;
const payChanges = diffStormDamage(base, local.list());
send(payChanges);
send(payChanges);
assert.equal(shared.funds, start - 750, "server charges the repair once");

// A second player repairs another building meanwhile.
const other = new InSessionStormDamageStore();
other.damage(shared, cells[1]!, "wind", 1, 11);
send(diffStormDamage(new Map(), other.list()));
base = stormDamageMap(shared.progress?.stormDamage);
const localNow = base.get(cells[0]!)!;
const merged = mergeStormDamage(base, [{ ...localNow, progress: 0.5 }, base.get(cells[1]!)!], [base.get(cells[0]!)!]);
assert.deepEqual(merged.map((d) => [d.cell, d.progress]), [[cells[0]!, 0.5]], "remote repair completion is kept");

send([{ op: "remove", cell: cells[0]!, createdAt: 10 }]);
send(payChanges);
assert.equal(shared.progress?.stormDamage?.some((d) => d.cell === cells[0]!), false, "late update does not revive repaired damage");
assert.equal(shared.funds, start - 750);
assert.equal(parseCommand({ type: "stormDamage", changes: [{ op: "add", cell: -4, createdAt: 1 }] }), null);
const coopLoaded = roundTrip(shared);
assert.deepEqual(coopLoaded.progress?.stormDamage, shared.progress?.stormDamage);
console.log("✓ coop changes are validated, merged and saved");

// Restored damage coexists with a fresh storm controller.
assert.equal(new StormController().phase, "idle");
console.log("All storm save tests passed!");
