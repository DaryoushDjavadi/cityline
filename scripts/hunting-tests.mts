/**
 * Phase 1 Hunting ("Jagen") tests:
 * - Animal sensing & flee logic (running louder than sneaking, wind carries scent)
 * - Shots ONLY hit active animals (never residents, cars, or fallen animals)
 * - Stylized fall & vanish (state transitions to fallen then despawns)
 * - Predator chase & Taler penalty event (bear / wolf pack)
 * - Time-of-day activity (more game at dusk, boar & wolves at night)
 * - Wildlife stock depletion on overhunting + regrowth over time
 *
 * Run: npx tsx scripts/hunting-tests.mts
 */

import {
  GRID_SIZE,
  createCity,
  type CityState,
} from "../shared/src/index.ts";
import {
  HUNTING_SPECIES,
  HUNTING_SPECIES_BY_KIND,
  InMemoryHuntingStore,
} from "../client/src/walk/huntingStore.ts";
import {
  HuntingSim,
  STOCK_LOSS_PER_KILL,
  evaluateHuntingShot,
  senseHunter,
  stepWildlifeRegrowth,
  timePeriodOf,
} from "../client/src/walk/huntingSim.ts";

let passed = 0;
function assert(label: string, cond: unknown, detail?: unknown): void {
  if (!cond) {
    throw new Error("FAIL: " + label + (detail !== undefined ? " -> " + JSON.stringify(detail) : ""));
  }
  passed += 1;
}

function forestCity(): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, {
    biome: "temperate",
    seed: 4242,
    water: 15,
    lakes: 1,
    forest: 85,
    rivers: 0,
  });
  return city;
}

// 1. Sensing: running is louder than sneaking
{
  const deer = HUNTING_SPECIES_BY_KIND.deer;
  const dist = 16; // within normal walk (22m) and sprint (38.5m), outside sneak (7.48m)
  const sneaking = senseHunter(
    dist, 0, deer,
    { active: true, x: 0, y: 0, z: 0, speed: 2.5, sneaking: true },
    -1, 0, 0.5, // wind blowing away from animal
  );
  const walking = senseHunter(
    dist, 0, deer,
    { active: true, x: 0, y: 0, z: 0, speed: 5.5, sneaking: false },
    -1, 0, 0.5,
  );
  const running = senseHunter(
    30, 0, deer,
    { active: true, x: 0, y: 0, z: 0, speed: 10.5, sneaking: false },
    -1, 0, 0.5,
  );
  assert("sneaking at 16m is NOT heard by deer", !sneaking.heard && !sneaking.detected, sneaking);
  assert("walking at 16m IS heard by deer", walking.heard && walking.detected, walking);
  assert("running at 30m IS heard by deer", running.heard && running.detected, running);
}

// 2. Sensing: wind carries scent downwind, not upwind
{
  const deer = HUNTING_SPECIES_BY_KIND.deer;
  // Animal is at (+25, 0), hunter is at (0, 0) standing still & sneaking
  const downwind = senseHunter(
    25, 0, deer,
    { active: true, x: 0, y: 0, z: 0, speed: 0, sneaking: true },
    1, 0, 0.9, // wind blows +X (hunter -> animal)
  );
  const upwind = senseHunter(
    25, 0, deer,
    { active: true, x: 0, y: 0, z: 0, speed: 0, sneaking: true },
    -1, 0, 0.9, // wind blows -X (animal -> hunter)
  );
  assert("animal downwind smells stationary hunter", downwind.smelled && downwind.detected, downwind);
  assert("animal upwind does NOT smell stationary hunter", !upwind.smelled && !upwind.detected, upwind);
}

// 3. Animal flee behavior in HuntingSim when approached loudly
{
  const city = forestCity();
  const store = new InMemoryHuntingStore();
  const sim = new HuntingSim(store);
  const deer = sim.spawnAt(city, "deer", 12, 0);
  // Hunter sprints nearby
  for (let i = 0; i < 15; i += 1) {
    sim.update(0.1, city, 0, 0, { active: true, x: 0, y: 0, z: 0, speed: 10.5, sneaking: false }, 12);
  }
  assert("deer flees from sprinting hunter", deer.state === "flee", { state: deer.state, x: deer.x });
  assert("deer moves away from hunter", Math.hypot(deer.x, deer.z) > 14, { x: deer.x, z: deer.z });
}

// 4. Shots ONLY hit active animals (never residents/cars or missed rays or fallen animals)
{
  const city = forestCity();
  const store = new InMemoryHuntingStore();
  const sim = new HuntingSim(store);
  const stag = sim.spawnAt(city, "deer", 0, -25);
  const spec = HUNTING_SPECIES_BY_KIND.deer;

  // Miss ray pointing opposite direction (e.g. toward city residents/cars)
  const miss = sim.fireShot(0, stag.y + spec.hitHeight, 0, 0, 0, 1);
  assert("ray away from animals never hits anything", !miss.hit);
  assert("stock unchanged on miss", store.getStock() === 1);

  // Direct hit ray at stag
  const hit = sim.fireShot(0, stag.y + spec.hitHeight, 0, 0, 0, -1);
  assert("direct ray hits stag", hit.hit && hit.animal.id === stag.id, hit);
  assert("hit animal enters fallen state", stag.state === "fallen");
  assert("stock decreases after kill", store.getStock() < 1 && Math.abs(store.getStock() - (1 - STOCK_LOSS_PER_KILL)) < 1e-6);

  // Second shot at already fallen animal does not hit again
  const second = evaluateHuntingShot(0, stag.y + spec.hitHeight, 0, 0, 0, -1, sim.animals);
  assert("fallen animal cannot be hit again", !second.hit);

  // Advance simulation so fallen animal tips over and disappears cleanly
  for (let i = 0; i < 20; i += 1) {
    sim.update(0.1, city, 0, 0, { active: false, x: 0, y: 0, z: 0, speed: 0, sneaking: false }, 12);
  }
  assert("fallen animal disappears after tip-over", !sim.animals.some((a) => a.id === stag.id));
}

// 5. Predator (bear/wolf) chase & attack penalty
{
  const city = forestCity();
  const store = new InMemoryHuntingStore();
  const sim = new HuntingSim(store);
  sim.spawnAt(city, "bear", 3, 0);
  let attacked = null;
  for (let i = 0; i < 30 && !attacked; i += 1) {
    attacked = sim.update(0.1, city, 0, 0, { active: true, x: 0, y: 0, z: 0, speed: 6, sneaking: false }, 12);
  }
  assert("bear chases and catches hunter with Taler penalty", attacked !== null && attacked.kind === "bear" && attacked.penaltyCoins > 0, attacked);
}

// 6. Time-of-day periods & more game at dusk
{
  assert("19:00 is dusk", timePeriodOf(19) === "dusk");
  assert("23:00 is night", timePeriodOf(23) === "night");
  assert("13:00 is day", timePeriodOf(13) === "day");

  const city = forestCity();
  const store = new InMemoryHuntingStore();
  const sim = new HuntingSim(store);
  sim.update(0.1, city, 0, 0, { active: false, x: 0, y: 0, z: 0, speed: 0, sneaking: false }, 12);
  assert("forest anchors discovered", sim.forestAnchorCount > 0, sim.forestAnchorCount);
  assert("more game target at dusk than day", sim.targetCount("dusk") > sim.targetCount("day"));
}

// 7. Overhunting empties forest & wildlife stock regrows
{
  const city = forestCity();
  const store = new InMemoryHuntingStore();
  const sim = new HuntingSim(store);
  sim.update(0.1, city, 0, 0, { active: false, x: 0, y: 0, z: 0, speed: 0, sneaking: false }, 18);

  // Overhunt down to 0
  store.setStock(0);
  assert("empty stock yields 0 target spawns", sim.targetCount("dusk") === 0);

  // Regrowth over time restores stock
  let s = 0;
  for (let i = 0; i < 120; i += 1) s = stepWildlifeRegrowth(s, 1);
  assert("wildlife stock regrows over time", s > 0.3 && s <= 1, s);

  const full = stepWildlifeRegrowth(0.99, 100);
  assert("wildlife stock caps at 1.0", full === 1);
}

// 8. All 8 required species exist & store records work
{
  const kinds = new Set(HUNTING_SPECIES.map((s) => s.kind));
  for (const k of ["deer", "boar", "fox", "hare", "duck", "pheasant", "bear", "wolf"] as const) {
    assert("species present: " + k, kinds.has(k));
  }
  const store = new InMemoryHuntingStore();
  const r1 = store.recordCatch("deer", 120.5, 135, 220);
  assert("first catch is new species & new record", r1.isNewSpecies && r1.isNewRecord);
  const r2 = store.recordCatch("deer", 95.0, 120, 190);
  assert("smaller second catch is not new species or record", !r2.isNewSpecies && !r2.isNewRecord);
  const r3 = store.recordCatch("deer", 180.2, 150, 290);
  assert("larger catch sets new record", !r3.isNewSpecies && r3.isNewRecord);
  assert("record count is 3", store.getRecord("deer")?.count === 3);
}

console.log("hunting-tests passed (" + passed + " checks)");
