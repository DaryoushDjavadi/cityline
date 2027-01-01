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
  applyCommand,
  parseCommand,
  cleanHunting,
  cleanHuntingCoopMessage,
  ServiceKind,
  cellIndex,
  cellToWorld,
  foodProduction,
  isWater,
  Zone,
  type CityState,
} from "../shared/src/index.ts";
import {
  HUNTING_SPECIES,
  HUNTING_SPECIES_BY_KIND,
  InMemoryHuntingStore,
  HUNTING_WEAPONS,
  HUNTING_SCOPES,
  HUNTING_LURES,
  HUNTING_CAMOS,
  HUNTING_WEAPON_BY_ID,
  HUNTING_SCOPE_BY_ID,
  HUNTING_LURE_BY_ID,
  HUNTING_CAMO_BY_ID,
  dailyForesterJobs,
} from "../client/src/walk/huntingStore.ts";
import {
  HuntingSim,
  STOCK_LOSS_PER_KILL,
  evaluateHuntingShot,
  senseHunter,
  stepWildlifeRegrowth,
  timePeriodOf,
  findNearbyHuntingStand,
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


// 8. Phase 2a: Jagdladen (Taler-only in-memory gear) & weapon/scope/lure/camo physics
{
  assert("4 hunting weapons defined", HUNTING_WEAPONS.length === 4);
  assert("3 hunting scopes (4x/8x/12x) defined", HUNTING_SCOPES.length === 3);
  assert("lures defined", HUNTING_LURES.length >= 3);
  assert("camos defined", HUNTING_CAMOS.length >= 3);
  assert("8x tighter FOV than 4x", HUNTING_SCOPE_BY_ID.scope_4x.fov > HUNTING_SCOPE_BY_ID.scope_8x.fov);
  assert("12x tighter FOV than 8x", HUNTING_SCOPE_BY_ID.scope_8x.fov > HUNTING_SCOPE_BY_ID.scope_12x.fov);

  const store = new InMemoryHuntingStore();
  store.resetForCity("city-shop-1");
  assert("starter gear owned", store.ownsGear("rifle_basic") && store.ownsGear("scope_4x"));
  assert("bow not owned initially", !store.ownsGear("bow"));
  assert("cannot equip unowned bow", !store.setWeaponId("bow"));
  store.unlockGear("bow");
  assert("equip unlocked bow", store.setWeaponId("bow") && store.getWeaponId() === "bow");
  store.resetForCity("city-shop-2");
  assert("gear memory isolated per city", !store.ownsGear("bow") && store.getWeaponId() === "rifle_basic");

  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42 });
  const sim = new HuntingSim(new InMemoryHuntingStore());
  const farDeer = sim.spawnAt(city, "deer", 0, 150, 0);
  const missBasic = evaluateHuntingShot(0, farDeer.y + 1.05, 0, 0, 0, 1, [farDeer], undefined, undefined, HUNTING_WEAPON_BY_ID.rifle_basic);
  assert("basic rifle cannot hit at 150 m", !missBasic.hit);
  const hitLong = evaluateHuntingShot(0, farDeer.y + 1.05, 0, 0, 0, 1, [farDeer], undefined, undefined, HUNTING_WEAPON_BY_ID.rifle_long);
  assert("precision rifle hits at 150 m", hitLong.hit && hitLong.distanceM >= 145);

  const duck = sim.spawnAt(city, "duck", 1.25, 25, 0);
  const missRifleDuck = evaluateHuntingShot(0, duck.y + 0.32, 0, 0, 0, 1, [duck], undefined, undefined, HUNTING_WEAPON_BY_ID.rifle_basic);
  const hitShotgunDuck = evaluateHuntingShot(0, duck.y + 0.32, 0, 0, 0, 1, [duck], undefined, undefined, HUNTING_WEAPON_BY_ID.shotgun);
  assert("basic rifle misses off-center duck", !missRifleDuck.hit);
  assert("shotgun hits off-center duck with bird bonus", hitShotgunDuck.hit && hitShotgunDuck.coins > HUNTING_SPECIES_BY_KIND.duck.coins);

  const bowSim = new HuntingSim(new InMemoryHuntingStore());
  const nearHare = bowSim.spawnAt(city, "hare", 0, 12, 0);
  const bystanderDeer = bowSim.spawnAt(city, "deer", 30, 0, 0);
  const bowShot = bowSim.fireShot(0, nearHare.y + 0.34, 0, 0, 0, 1, HUNTING_WEAPON_BY_ID.bow, true);
  assert("bow hits hare", bowShot.hit);
  assert("bow shot does not spook deer 30 m away", bystanderDeer.state !== "flee");
  bowSim.fireShot(0, 2, 0, 0, 0, -1, HUNTING_WEAPON_BY_ID.rifle_basic, false);
  assert("rifle shot spooks deer 30 m away", bystanderDeer.state === "flee");

  const deerSpec = HUNTING_SPECIES_BY_KIND.deer;
  const senseNormal = senseHunter(0, 18, deerSpec, { active: true, x: 0, y: 0, z: 0, speed: 4, sneaking: false, camoFactor: 1.0 }, 0, 1, 1.0);
  const sensePro = senseHunter(0, 18, deerSpec, { active: true, x: 0, y: 0, z: 0, speed: 4, sneaking: false, camoFactor: HUNTING_CAMO_BY_ID.camo_pro.senseMult }, 0, 1, 1.0);
  assert("deer detects uncamouflaged hunter at 18 m", senseNormal.detected);
  assert("pro camo reduces hearing radius below 18 m", !sensePro.heard);

  const lureSim = new HuntingSim(new InMemoryHuntingStore());
  const d1 = lureSim.spawnAt(city, "deer", 0, 35, 0);
  const lRes = lureSim.activateLure(0, 0, HUNTING_LURE_BY_ID.lure_deer);
  assert("lure attracts deer closer", lRes.ok && lRes.attracted === 1 && d1.state === "walk" && d1.tz < 20);
  const lRes2 = lureSim.activateLure(0, 0, HUNTING_LURE_BY_ID.lure_deer);
  assert("lure enforces cooldown", !lRes2.ok && lRes2.cooldownLeft > 0);
}


// 9. Phase 2b: Optional save field (progress.hunting) & Coop animal sync
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 77 });
  assert("new city has no progress.hunting", city.progress?.hunting === undefined);

  const buyCmd = parseCommand({ type: "hunting", op: "buy", gear: "bow" });
  assert("parseCommand accepts valid hunting buy", buyCmd !== null);
  assert("parseCommand rejects unknown gear", parseCommand({ type: "hunting", op: "buy", gear: "laser" }) === null);
  const buyRes = applyCommand(city, buyCmd!);
  assert("applyCommand hunting buy succeeds", buyRes.ok && city.progress?.hunting?.weapon === "bow");

  const catchCmd = parseCommand({ type: "hunting", op: "catch", kind: "deer", kg: 164.2, cm: 146, points: 245, stock: 0.915 });
  assert("parseCommand accepts valid hunting catch", catchCmd !== null);
  const catchRes = applyCommand(city, catchCmd!);
  assert("applyCommand hunting catch persists record", catchRes.ok && city.progress?.hunting?.records.deer?.maxKg === 164.2);

  // Hydrate fresh InMemoryHuntingStore from saved city.progress.hunting
  const restored = new InMemoryHuntingStore();
  restored.resetForCity("reload-check");
  restored.loadFromSave(city.progress?.hunting);
  assert("restored store owns & equips bow", restored.ownsGear("bow") && restored.getWeaponId() === "bow");
  assert("restored store preserves deer record", restored.getRecord("deer")?.maxWeightKg === 164.2);
  assert("restored store preserves stock", Math.abs(restored.getStock() - 0.915) < 0.002);

  // Empty/default hunting state cleans to undefined (no save bloat)
  assert("default hunting state cleans to undefined", cleanHunting({ gear: ["rifle_basic"], total: 0, stock: 1 }) === undefined);

  // Coop sync message validation & remote kill/spook
  const killMsg = cleanHuntingCoopMessage({ op: "kill", kind: "deer", x: 12.34, z: -8.9 });
  assert("valid coop kill message sanitized", killMsg !== null && killMsg.op === "kill" && killMsg.kind === "deer");
  assert("invalid coop species rejected", cleanHuntingCoopMessage({ op: "kill", kind: "unicorn", x: 0, z: 0 }) === null);

  const coopSim = new HuntingSim(new InMemoryHuntingStore());
  const stag = coopSim.spawnAt(city, "deer", 12, -9, 0);
  const buddy = coopSim.spawnAt(city, "fox", 25, -9, 0);
  const killed = coopSim.applyRemoteKill("deer", 12.3, -8.9);
  assert("coop remote kill fells matching stag", killed && stag.state === "fallen");
  assert("coop remote kill spooks nearby fox", buddy.state === "flee");
}


// 10. Phase 2c: Hochsitz (placeable, climbable, -55% scent), Metzgerei (game meat -> food), Hunting Dog
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 91 });
  // Find a free land cell
  let landCell = -1;
  let landX = 0;
  let landY = 0;
  for (let y = 10; y < city.height - 10 && landCell < 0; y += 1) {
    for (let x = 10; x < city.width - 10 && landCell < 0; x += 1) {
      const idx = cellIndex(city, x, y);
      if (!isWater(city, idx) && city.levels[idx] === 0 && city.services[idx] === 0) {
        landCell = idx;
        landX = x;
        landY = y;
      }
    }
  }
  assert("found free land cell for Hochsitz", landCell >= 0);

  // Place Hochsitz without road
  const standCmd = parseCommand({ type: "service", index: landCell, kind: ServiceKind.HuntingStand });
  assert("parseCommand accepts HuntingStand", standCmd !== null);
  const standRes = applyCommand(city, standCmd!);
  assert("HuntingStand places on free land without road", standRes.ok && city.services[landCell] === ServiceKind.HuntingStand);
  const sw = cellToWorld(city, landX, landY);
  const near = findNearbyHuntingStand(city, sw.x + 1.5, sw.z + 1.5);
  assert("findNearbyHuntingStand detects stand & elevated deckY", near !== null && near.cell === landCell && near.deckY > 3);

  // Hochsitz reduces animal sensing radius by 55%
  const deerSpec = HUNTING_SPECIES_BY_KIND.deer;
  const sGround = senseHunter(0, 16, deerSpec, { active: true, x: 0, y: 0, z: 0, speed: 3, sneaking: false, onStand: false }, 0, 1, 1.0);
  const sStand = senseHunter(0, 16, deerSpec, { active: true, x: 0, y: 0, z: 0, speed: 3, sneaking: false, onStand: true }, 0, 1, 1.0);
  assert("ground hunter detected at 16 m", sGround.detected);
  assert("hunter on Hochsitz not heard at 16 m", !sStand.heard);

  // Metzgerei boosts steady foodProduction and turns game meat into city.food
  const baseFoodProd = foodProduction(city);
  const butcherCell = cellIndex(city, landX + 2, landY);
  city.services[butcherCell] = ServiceKind.Butcher;
  assert("Metzgerei adds +3 steady foodProduction", foodProduction(city) === baseFoodProd + 3);
  const foodBefore = city.food;
  const meatCatch = applyCommand(city, { type: "hunting", op: "catch", kind: "deer", kg: 132, cm: 140, points: 220, stock: 0.9 });
  assert("Metzgerei converts deer meat into city.food", meatCatch.ok && city.food > foodBefore);

  // Hunting dog tracks & points toward nearest active animal
  const dogSim = new HuntingSim(new InMemoryHuntingStore());
  const stag = dogSim.spawnAt(city, "deer", sw.x, sw.z - 22, 0);
  dogSim.setDogActive(true, sw.x, sw.z, city);
  for (let i = 0; i < 30; i += 1) dogSim.updateDog(0.1, city, sw.x, sw.z, 0);
  assert("dog tracks nearest deer", dogSim.dog.targetKind === "deer" && dogSim.dog.targetDistM <= 25);
  assert("dog moved closer to deer", Math.hypot(dogSim.dog.x - stag.x, dogSim.dog.z - stag.z) < 18);
}


// 11. Phase 2d: Daily Forester Jobs, Legendary White Stag, Crop-Damage Boar Raid
{
  // Legendary White Stag in species catalog with high reward
  const ws = HUNTING_SPECIES_BY_KIND.white_stag;
  assert("white_stag species defined with high Taler reward", ws && ws.coins >= 150 && ws.points >= 800);

  // Daily Forester Jobs deterministic & advance/complete cleanly
  const jobsA = dailyForesterJobs("2027-01-01");
  const jobsB = dailyForesterJobs("2027-01-01");
  assert("3 deterministic daily forester jobs", jobsA.length === 3 && jobsA[0]!.id === jobsB[0]!.id);
  const jStore = new InMemoryHuntingStore();
  jStore.resetForCity("forester-test");
  const initialJobs = jStore.getForesterJobs("2027-01-01");
  assert("store returns 3 forester jobs", initialJobs.length === 3);
  // Complete all jobs by simulating matching catches
  let doneCount = 0;
  for (let i = 0; i < 4; i += 1) {
    doneCount += jStore.advanceForesterJobs({ kind: "deer", sneaking: true, distanceM: 60, period: "night" }, "2027-01-01").length;
    doneCount += jStore.advanceForesterJobs({ kind: "duck", sneaking: true, distanceM: 30, period: "day" }, "2027-01-01").length;
    doneCount += jStore.advanceForesterJobs({ kind: "boar", sneaking: false, distanceM: 30, period: "night" }, "2027-01-01").length;
    doneCount += jStore.advanceForesterJobs({ kind: "fox", sneaking: false, distanceM: 30, period: "day" }, "2027-01-01").length;
  }
  assert("all 3 daily forester jobs complete once", doneCount === 3);

  // Crop-damage wild boar raid on Farm cell + clearing by driving off / shooting
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 109 });
  let farmIdx = -1;
  for (let i = 0; i < city.zones.length; i += 1) {
    if (!isWater(city, i)) {
      city.zones[i] = Zone.Farm;
      city.levels[i] = 1;
      farmIdx = i;
      break;
    }
  }
  assert("placed test Farm cell", farmIdx >= 0);
  const raidSim = new HuntingSim(new InMemoryHuntingStore());
  assert("triggerBoarRaid spawns 3 raiding boars", raidSim.triggerBoarRaid(city) && raidSim.boarRaid.active && raidSim.boarRaid.boarIds.length === 3);
  // Drive all raiding boars away (> 26 m from farm) -> event clears!
  for (const id of raidSim.boarRaid.boarIds) {
    const a = raidSim.animals.find((x) => x.id === id)!;
    a.x = raidSim.boarRaid.farmX + 40;
  }
  const ev = raidSim.stepBoarRaid(0.1, city, false);
  assert("driving off all raiding boars clears crop-damage event", ev === "cleared" && !raidSim.boarRaid.active);
}

console.log("hunting-tests passed (" + passed + " checks)");
