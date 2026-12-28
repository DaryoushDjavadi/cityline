/**
 * 0.176: Unit-, Sim- & Save-Tests für Wilde Tiere in der Stadt-Wildnis & Zoo-Ranger-Safari.
 *   npx tsx scripts/wildlife-tests.ts
 */
import {
  BIOME_WILD_SPECIES,
  GRID_SIZE,
  MAX_WILD_ANIMALS,
  SAFARI_ON_FOOT_TICKS,
  ServiceKind,
  WILD_ROAD_RANGE,
  WILD_SPAWN_MIN_DIST,
  WILD_THREAT_RADIUS,
  WILDLIFE,
  Zone,
  activeWildlife,
  applyCommand,
  cellIndex,
  cityToSave,
  createCity,
  findHabitatForWildSpecies,
  parseCommand,
  saveToCity,
  spawnWildAnimal,
  stepSimulation,
  wildRoadAccess,
  type CityState,
} from "../shared/src/index.ts";

let checks = 0;
function ok(label: string, cond: unknown, detail?: unknown): void {
  checks += 1;
  if (!cond) throw new Error(`FAIL ${label}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}

function flatCity(biome: "temperate" | "arid" | "alpine" | "tropical" | "archipelago" = "temperate"): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { biome, seed: 101, water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  // Ensure progress is initialized
  stepSimulation(city);
  return city;
}

// 0. Switched off: none appear, and old towns lose the ones they have
{
  ok("off by default", !WILDLIFE.on);
  WILDLIFE.on = true;
  const city = flatCity();
  ok("one animal from before", !!spawnWildAnimal(city));
  WILDLIFE.on = false;
  ok("hidden at once", activeWildlife(city) === null);
  for (let i = 0; i < 300; i += 1) stepSimulation(city);
  ok("gone from the town", city.progress!.wildlife === undefined);
  ok("nobody can be spawned", spawnWildAnimal(city) === null);
  WILDLIFE.on = true;
}

// 1. Wilderness spawning respects distance from buildings, water, biome species & max cap
{
  const city = flatCity("arid");
  // Place a small road + house cluster around (10,10)
  applyCommand(city, { type: "road", cells: [cellIndex(city, 10, 10), cellIndex(city, 11, 10), cellIndex(city, 12, 10)] });
  applyCommand(city, { type: "zone", cells: [cellIndex(city, 10, 11)], zone: Zone.Residential });
  city.levels[cellIndex(city, 10, 11)] = 1;

  for (let i = 0; i < 6; i += 1) spawnWildAnimal(city);
  const wl = activeWildlife(city)!;
  ok("spawn capped at MAX_WILD_ANIMALS", wl.animals.length === MAX_WILD_ANIMALS, wl.animals.length);
  for (const a of wl.animals) {
    ok("arid species matches biome", BIOME_WILD_SPECIES.arid.includes(a.species), a.species);
    const distToHouse = Math.hypot(a.x - 10.5, a.y - 11.5);
    ok("spawn keeps min distance from city", distToHouse >= WILD_SPAWN_MIN_DIST - 0.5, { distToHouse, a });
  }
}

// 2. Proximity threat: building within WILD_THREAT_RADIUS triggers attacking mood + alert
{
  const city = flatCity("temperate");
  const wolf = spawnWildAnimal(city, { x: 20.5, y: 20.5, species: "wolf" })!;
  ok("spawned wolf calm initially", wolf.mood === "calm");

  // Build residential house 2 tiles away (inside WILD_THREAT_RADIUS = 4)
  const houseIdx = cellIndex(city, 22, 20);
  city.zones[houseIdx] = Zone.Residential;
  city.levels[houseIdx] = 1;

  stepSimulation(city);
  const wl = activeWildlife(city)!;
  const after = wl.animals.find((a) => a.id === wolf.id)!;
  ok("wolf becomes attacking when house built nearby", after.mood === "attacking", after.mood);
  ok("attack alert emitted", wl.lastAlert?.kind === "attack" && wl.lastAlert.wildId === wolf.id, wl.lastAlert);
  ok("targetCell set to nearby house", after.targetCell === houseIdx, { got: after.targetCell, want: houseIdx });
}

// 3. Road access check & Safari chase mission (drive out -> on foot -> animal flees & despawns)
{
  const city = flatCity("temperate");
  const bear = spawnWildAnimal(city, { x: 30.5, y: 30.5, species: "bear" })!;

  // No road yet -> wildRoadAccess false & command rejected
  const noRoad = wildRoadAccess(city, bear);
  ok("no road access initially", !noRoad.hasRoad);
  const failRes = applyCommand(city, { type: "wildlife", id: bear.id, action: "chase" });
  ok("chase rejected without road", !failRes.ok && failRes.reason === "wildlife_no_road", failRes);

  // Build a road leading within WILD_ROAD_RANGE (e.g. x=20..28, y=30)
  const roadCells: number[] = [];
  for (let x = 20; x <= 28; x += 1) roadCells.push(cellIndex(city, x, 30));
  applyCommand(city, { type: "road", cells: roadCells });

  const withRoad = wildRoadAccess(city, bear);
  ok("road access ready after building road", withRoad.hasRoad && withRoad.dist <= WILD_ROAD_RANGE, withRoad);

  const chaseRes = applyCommand(city, { type: "wildlife", id: bear.id, action: "chase" });
  ok("chase command accepted", chaseRes.ok, chaseRes);
  ok("safari mission created in driving_out", activeWildlife(city)!.missions.length === 1 && activeWildlife(city)!.missions[0]!.phase === "driving_out");

  // Duplicate mission blocked while active
  const dupRes = applyCommand(city, { type: "wildlife", id: bear.id, action: "chase" });
  ok("duplicate mission blocked", !dupRes.ok && dupRes.reason === "wildlife_busy", dupRes);

  // Advance simulation until truck arrives, rangers chase, and bear despawns
  let sawOnFoot = false;
  for (let t = 0; t < SAFARI_ON_FOOT_TICKS + 40; t += 1) {
    stepSimulation(city);
    if (activeWildlife(city)!.missions.some((m) => m.phase === "on_foot")) sawOnFoot = true;
  }
  ok("mission entered on_foot phase", sawOnFoot);
  const wl = activeWildlife(city)!;
  ok("bear despawned after chase", !wl.animals.some((a) => a.id === bear.id), wl.animals);
  ok("chased alert emitted", wl.lastAlert?.kind === "chased", wl.lastAlert);
}

// 4. Safari capture mission: requires matching Zoo habitat, delivers captured animal into Zoo!
{
  const city = flatCity("temperate");
  const wolf = spawnWildAnimal(city, { x: 25.5, y: 25.5, species: "wolf" })!;

  // Build road from (10,25) to (23,25)
  const roadCells: number[] = [];
  for (let x = 10; x <= 23; x += 1) roadCells.push(cellIndex(city, x, 25));
  applyCommand(city, { type: "road", cells: roadCells });

  // Without Tierpark / Waldgehege -> capture check fails & command rejected
  const capFailCheck = findHabitatForWildSpecies(city, "wolf");
  ok("capture check fails without Tierpark", !capFailCheck.ok, capFailCheck);
  const capFailCmd = applyCommand(city, { type: "wildlife", id: wolf.id, action: "capture" });
  ok("capture command rejected without habitat", !capFailCmd.ok && capFailCmd.reason === "wildlife_no_habitat", capFailCmd);

  // Unlock Tierpark rank (TIERPARK_RANK = 2) and place Tierpark at (12, 23) adjacent to road along y=25
  city.progress!.rank = 2;
  const parkRes = applyCommand(city, { type: "service", index: cellIndex(city, 12, 23), kind: ServiceKind.Tierpark });
  ok("Tierpark placed", parkRes.ok, parkRes);

  // Build a Waldgehege inside the Erlebnispark
  const habRes = applyCommand(city, { type: "zoo", zoo: { op: "pbuild", kind: "wald", cells: [3 * 24 + 3] } });
  ok("Waldgehege built inside Erlebnispark", habRes.ok, habRes);

  const capOkCheck = findHabitatForWildSpecies(city, "wolf");
  ok("capture check passes with Waldgehege", capOkCheck.ok && capOkCheck.habitatCell !== undefined, capOkCheck);

  const beforeAnimals = city.progress!.zoo!.animals.length;
  const capCmd = applyCommand(city, { type: "wildlife", id: wolf.id, action: "capture" });
  ok("capture command accepted", capCmd.ok, capCmd);

  let sawReturning = false;
  for (let t = 0; t < SAFARI_ON_FOOT_TICKS + 80; t += 1) {
    stepSimulation(city);
    if (activeWildlife(city)!.missions.some((m) => m.phase === "returning")) sawReturning = true;
  }
  ok("safari truck entered returning phase", sawReturning);
  const wl = activeWildlife(city)!;
  ok("wolf removed from wilderness after capture", !wl.animals.some((a) => a.id === wolf.id));
  ok("mission finished after return", wl.missions.length === 0);
  ok("captured alert emitted", wl.lastAlert?.kind === "captured" && !!wl.lastAlert.animalName, wl.lastAlert);

  const zooAnimals = city.progress!.zoo!.animals;
  ok("captured wolf added to Zoo habitat", zooAnimals.length === beforeAnimals + 1, zooAnimals.length);
  ok("added Zoo animal is a wild-origin wolf", zooAnimals[zooAnimals.length - 1]!.species === "wolf" && zooAnimals[zooAnimals.length - 1]!.origin === "wild", zooAnimals[zooAnimals.length - 1]);
}

// 5. Multiplayer protocol parsing
{
  ok("parseCommand accepts wildlife chase", parseCommand({ type: "wildlife", id: 3, action: "chase" })?.type === "wildlife");
  ok("parseCommand accepts wildlife capture", parseCommand({ type: "wildlife", id: 5, action: "capture" })?.type === "wildlife");
  ok("parseCommand rejects invalid wildlife action", parseCommand({ type: "wildlife", id: 1, action: "pet" }) === null);
  ok("parseCommand rejects invalid wildlife id", parseCommand({ type: "wildlife", id: 0, action: "chase" }) === null);
}

// 6. Save compatibility (old save without wildlife + roundtrip with wildlife)
{
  const city = flatCity("alpine");
  const saveOld = cityToSave(city, "Wildnis-Alt");
  if (saveOld.meta.progress) delete saveOld.meta.progress.wildlife;
  const loadedOld = saveToCity(saveOld);
  ok("old save without wildlife loads cleanly", loadedOld !== null && loadedOld.progress?.wildlife === undefined);
  stepSimulation(loadedOld!);
  ok("loaded old save simulates wildlife without error", activeWildlife(loadedOld!) !== null);

  // Roundtrip with active wild animal
  spawnWildAnimal(loadedOld!, { x: 18.5, y: 18.5, species: "polarbear" });
  const saveNew = cityToSave(loadedOld!, "Wildnis-Neu");
  const loadedNew = saveToCity(saveNew);
  ok("new save preserves wild animal", loadedNew?.progress?.wildlife?.animals.some((a) => a.species === "polarbear"));
}

console.log(`wildlife-tests: ${checks} checks passed`);
