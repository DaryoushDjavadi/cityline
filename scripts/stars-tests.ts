/**
 * Park-Sterne & Meilensteine (shared/src/stars.ts): reine Funktionen, Auszahlung im Zoo-Schritt
 * (serverseitig), Speicherstand-Migration (alte Saves ohne Feld), keine Doppelauszahlung.
 *   npx tsx scripts/stars-tests.ts
 */
import {
  GRID_SIZE, ServiceKind, Zone, applyCommand, cellIndex, cloneZoo, createCity, ensureProgress, parkIndex, stepZoo, zooOf, habitatAtTile, PARK_INFO,
  MILESTONES, MILESTONE_MASK, parkRating, parkStars, freshMilestones, starsFromScore, cloneProgress, type CityState, type PieceKind, type StarInput, type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
/** Written for the old 40×40 park: its entrance (20, 39) is at (30, 59) today. */
const P = (x: number, y: number) => parkIndex(x + 10, y + 20);
const zoo = (city: CityState) => zooOf(city)!;
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
const ticks = (city: CityState, n: number) => { for (let k = 0; k < n; k += 1) { city.tick += 1; stepZoo(city); } };
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};

function park(seed = 7): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  ensureProgress(city);
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => cellIndex(city, x + 2, 10)) }).ok, "road");
  for (let x = 2; x < 14; x += 1) { const i = cellIndex(city, x, 12); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 20, 12), kind: ServiceKind.Tierpark }).ok, "Tierpark");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(20, 4, 20, 39) }).ok, "main path");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(8, 8, 32, 8) }).ok, "cross path");
  ok(run(city, { op: "pbuild", kind: "savanne", cells: [P(21, 27)] }).ok, "savanne");
  for (const species of ["zebra", "zebra", "giraffe"]) ok(run(city, { op: "buy", cell: P(21, 27), species, origin: "breeder" }).ok, `buy ${species}`);
  ok(run(city, { op: "pbuild", kind: "food", cells: [P(19, 20)] }).ok, "food stand");
  ok(run(city, { op: "pbuild", kind: "drink", cells: [P(19, 22)] }).ok, "drink stand");
  ticks(city, 6);
  return city;
}
const STATION = P(12, 7);
const TRACK: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down", "loop", "left", "straight", "left"];
function ride(city: CityState): number {
  ok(run(city, { op: "cstation", tile: STATION, dir: 1 }).ok, "station");
  const c = zoo(city).coasters!.at(-1)!;
  for (const piece of TRACK) ok(run(city, { op: "cpiece", coaster: c.id, piece }).ok, `piece ${piece}`);
  ok(run(city, { op: "cclose", coaster: c.id }).ok, "close");
  ok(run(city, { op: "cstate", coaster: c.id, state: "test" }).ok, "test");
  ok(run(city, { op: "cstate", coaster: c.id, state: "open" }).ok, "open");
  return c.id;
}

const input = (over: Partial<StarInput> = {}): StarInput => ({ satisfaction: 0, visitors: 0, animals: [], rides: [], bins: 0, toilets: 0, ...over });
const animal = (species: string, happy = 80, health = 80) => ({ species, happy, health });

// 1. Pure rating: empty park, stars in halves, weights, monotonic.
{
  const empty = parkStars(input());
  ok(empty.stars === 0 || empty.score <= 15, `empty park has almost no stars (${empty.score})`);
  ok(Math.abs(empty.parts.reduce((s, p) => s + p.weight, 0) - 1) < 1e-9, "weights sum to 1");
  ok(starsFromScore(0) === 0 && starsFromScore(100) === 5 && starsFromScore(-5) === 0 && starsFromScore(500) === 5, "score → stars clamps 0..5");
  for (let s = 0; s <= 100; s += 1) ok((starsFromScore(s) * 2) % 1 === 0, `half steps at ${s}`);
  const full = parkStars(input({ satisfaction: 100, visitors: 40, animals: [animal("zebra", 100, 100)], rides: [{ excitement: 10 }, { excitement: 10 }], bins: 5, toilets: 2 }));
  ok(full.stars === 5 && full.score === 100, `perfect park = 5 stars (${full.score})`);
  const noRides = parkStars(input({ satisfaction: 100, visitors: 40, animals: [animal("zebra", 100, 100)], bins: 5, toilets: 2 }));
  ok(noRides.stars < 5 && noRides.stars >= 4, `without rides at most 4.5 stars (${noRides.stars})`);
  const sad = parkStars(input({ satisfaction: 100, visitors: 40, animals: [animal("zebra", 10, 10)], rides: [{ excitement: 8 }, { excitement: 8 }], bins: 5, toilets: 2 }));
  ok(sad.stars < full.stars, "unhappy animals cost stars");
  const dirty = parkStars(input({ satisfaction: 100, visitors: 200, animals: [animal("zebra", 100, 100)], rides: [{ excitement: 10 }, { excitement: 10 }] }));
  ok(dirty.parts.find((p) => p.key === "clean")!.value === 0, "200 visitors without bins/toilets → clean 0");
  ok(parkStars(input({ visitors: 10 })).parts.find((p) => p.key === "clean")!.value === 100, "quiet park needs no bins");
  const parts = parkStars(input({ satisfaction: 55.4, animals: [animal("a", 50, 50)] }));
  ok(parts.parts.every((p) => Number.isInteger(p.value) && p.value >= 0 && p.value <= 100), "part values are 0..100 integers");
  ok(JSON.stringify(parkStars(input({ satisfaction: 60 }))) === JSON.stringify(parkStars(input({ satisfaction: 60 }))), "deterministic");
}

// 2. Milestones: unique bits, mask, fresh only once.
{
  ok(new Set(MILESTONES.map((m) => m.bit)).size === MILESTONES.length, "unique bits");
  ok(MILESTONES.length >= 3 && MILESTONES.length <= 5, "3-5 goals");
  ok(MILESTONES.every((m) => m.reward > 0 && m.title && m.text), "every goal has reward and text");
  ok(MILESTONES.every((m) => !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(m.title + m.text)), "no emoji");
  const i = input({ satisfaction: 80, visitors: 60, animals: [animal("a"), animal("b"), animal("c"), animal("d")], rides: [{ excitement: 7 }], bins: 3, toilets: 1 });
  const r = parkStars(i);
  const first = freshMilestones(0, i, r);
  ok((first.bits & 1) && (first.bits & 2) && (first.bits & 4) && (first.bits & 8), "four goals reached");
  const again = freshMilestones(first.bits, i, r);
  ok(again.bits === 0 && again.pay === 0, "claimed goals are not paid again");
  ok(freshMilestones(0, input(), parkStars(input())).pay === 0, "nothing reached in an empty park");
}

// 3. In the sim: the zoo step pays once, funds grow, save round-trip, old saves load.
{
  const city = park();
  const z = zoo(city);
  const rating = parkRating(z)!;
  ok(rating && rating.stars.stars >= 0, "rating exists");
  ok(rating.input.animals.length === 3, `rating sees the 3 visible animals (${rating.input.animals.length})`);
  const bitsClaimed = z.milestones ?? 0;
  ok(bitsClaimed !== 0, `a running park already earned a milestone (${bitsClaimed})`);
  ok((bitsClaimed & MILESTONE_MASK) === bitsClaimed, "mask respected");
  // Same state, once unclaimed and once fully claimed: the funds differ by exactly the rewards of the new bits.
  const a = park();
  const b = park();
  zoo(a).milestones = 0;
  zoo(b).milestones = bitsClaimed;
  const align = (c: CityState) => { c.tick += 4 - (c.tick % 4); stepZoo(c); };
  align(a); align(b);
  const expected = MILESTONES.filter((m) => (bitsClaimed & m.bit) !== 0).reduce((sum, m) => sum + m.reward, 0);
  ok(a.funds - b.funds === expected, `funds differ by the rewards (${a.funds - b.funds} vs ${expected})`);
  ok(zoo(a).milestones === bitsClaimed, "the same bits are claimed again from scratch");
  ok(zoo(b).milestones === bitsClaimed, "claimed bits stay");
  const funds = city.funds;
  const snapshot = z.milestones!;
  ticks(city, 12);
  ok(((z.milestones ?? 0) & snapshot) === snapshot, "claimed bits never disappear");
  ok(city.funds > funds - 5_000, "no double payout / no jump");
  // save round trip
  const json = JSON.parse(JSON.stringify(city.progress));
  const loaded = cloneProgress(json)!;
  ok(loaded.zoo?.milestones === z.milestones, "milestones survive a save/load");
  // old save: field missing
  const old = JSON.parse(JSON.stringify(city.progress));
  delete old.zoo.milestones;
  const oldLoaded = cloneProgress(old)!;
  ok(oldLoaded.zoo && oldLoaded.zoo.milestones === undefined, "old save without the field loads (none claimed)");
  // hostile values
  for (const bad of ["x", -1, 9999, 1.5, null, Number.NaN, {}, [1]]) {
    const hostile = JSON.parse(JSON.stringify(city.progress));
    hostile.zoo.milestones = bad;
    const c = cloneProgress(hostile)!;
    const m = c.zoo?.milestones;
    ok(m === undefined || (Number.isInteger(m) && m >= 0 && (m & ~MILESTONE_MASK) === 0), `hostile milestones ${JSON.stringify(bad)} sanitized`);
  }
  // a second, identical sim gets the same result (deterministic for coop)
  const twin = park();
  ok(zoo(twin).milestones === bitsClaimed, "deterministic bits (twin)");
}

// 4. Funds are capped like the city goals.
{
  const city = park();
  city.funds = 4_999_999;
  ticks(city, 8);
  ok(city.funds <= 5_000_000, "funds stay under the cap");
}

console.log(`stars-tests: alles ok (${checks} Prüfungen)`);
