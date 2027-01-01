import {
  GRID_SIZE,
  SAVE_VERSION,
  ServiceKind,
  Zone,
  applyCommand,
  applyTerrainBrush,
  buildMeta,
  cellCoords,
  cellHeight,
  cellIndex,
  cellToWorld,
  cityToSave,
  collectFunparkObstacles,
  computeSkiRunRoute,
  isSnowCannonActive,
  localSnowDepthMeters,
  snowCannonBudgetForMode,
  snowLineOf,
  createCity,
  createMoneytownCity,
  islandMountainMassif,
  rawHill,
  sampleLiveTerrainHeight,
  saveToCity,
  stepSimulation,
  validateSkiLiftSpan,
  type BiomeId,
} from "../shared/src/index.ts";

let checks = 0;
function ok(cond: unknown, msg: string): void {
  checks += 1;
  if (!cond) throw new Error("FAIL: " + msg);
}

// 1. Map size & save version reset
ok(GRID_SIZE === 128, `GRID_SIZE should be 128, got ${GRID_SIZE}`);
ok(SAVE_VERSION === 2, `SAVE_VERSION should be 2, got ${SAVE_VERSION}`);
{
  const city = createCity();
  const save = cityToSave(city, "Test");
  ok(save.version === 2 && save.gridSize === 128, "cityToSave emits v2 + gridSize 128");
  ok(saveToCity(save) !== null, "saveToCity loads v2 save cleanly");
  const legacyV1 = { ...save, version: 1 };
  ok(saveToCity(legacyV1) === null, "saveToCity rejects legacy v1 64x64 save cleanly");
}

// 2. Mountain massif guarantee across ALL biomes & multiple seeds
const biomes: BiomeId[] = ["temperate", "alpine", "arid", "tropical", "archipelago"];
for (const biome of biomes) {
  for (const seed of [101, 2026]) {
    const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome, water: 36, lakes: 18, forest: 45, rivers: 18 });
    const massif = islandMountainMassif(city);
    let maxH = 0;
    let snowCells = 0;
    let flatLand = 0;
    const snowLine = snowLineOf(city.gen);
    for (let y = 0; y < city.height; y += 1) {
      for (let x = 0; x < city.width; x += 1) {
        const idx = cellIndex(city, x, y);
        if (city.terrain[idx] === 1) continue;
        const h = rawHill(city, x, y);
        if (h > maxH) maxH = h;
        if (h >= snowLine) snowCells += 1;
        if (h <= 6.5 && city.terrain[idx] === 0) flatLand += 1;
      }
    }
    ok(maxH >= 32, `${biome} seed ${seed}: mountain peak too low (${maxH.toFixed(1)}m, massif=${massif.peakHeight.toFixed(1)}m)`);
    ok(snowCells >= 40, `${biome} seed ${seed}: too few snow-capped mountain cells (${snowCells})`);
    ok(flatLand >= 300, `${biome} seed ${seed}: too little flat buildable lowland (${flatLand})`);
  }
}

// 3. Moneytown starter sandbox city validity
{
  const mt = createMoneytownCity();
  ok(mt.width === 128 && mt.height === 128, "Moneytown uses 128x128 grid");
  ok(mt.funds === 10_000_000, `Moneytown funds should be 10_000_000, got ${mt.funds}`);
  ok((mt.steel ?? 0) >= 500, `Moneytown steel >= 500, got ${mt.steel}`);
  let pop = 0;
  let harbors = 0;
  let tierparks = 0;
  let powers = 0;
  let waters = 0;
  let maxPeak = 0;
  for (let i = 0; i < mt.levels.length; i += 1) {
    if (mt.zones[i] === Zone.Residential) pop += mt.levels[i] * 12;
    if (mt.services[i] === ServiceKind.Harbor) harbors += 1;
    if (mt.services[i] === ServiceKind.Tierpark) tierparks += 1;
    if (mt.services[i] === ServiceKind.Power) powers += 1;
    if (mt.services[i] === ServiceKind.Water) waters += 1;
    if (mt.terrain[i] !== 1) {
      const { x, y } = cellCoords(mt, i);
      const h = rawHill(mt, x, y);
      if (h > maxPeak) maxPeak = h;
    }
  }
  ok(pop >= 150, `Moneytown population >= 150, got ${pop}`);
  ok(powers >= 1 && waters >= 1, "Moneytown has power & water");
  ok(harbors >= 1, "Moneytown has coastal harbor");
  ok(tierparks >= 1, "Moneytown has Erlebnispark (Tierpark)");
  ok(maxPeak >= 38, `Moneytown has big mountain peak >= 38m, got ${maxPeak.toFixed(1)}m`);
}

// 4. 2-Point Chairlift validation, persistence & exact route
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 21107, biome: "alpine", water: 28, lakes: 10, forest: 40, rivers: 10 });
  city.funds = 500_000;
  const massif = islandMountainMassif(city);
  const sx = Math.round(massif.cx);
  const sy = Math.round(massif.cy);
  const summitCell = cellIndex(city, sx, sy);

  // Pick a valley cell ~22 cells away from the peak (on dry land, much lower)
  let valleyCell = -1;
  for (let dist = 16; dist <= 48 && valleyCell < 0; dist += 2) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const vx = sx + dx * dist;
      const vy = sy + dy * dist;
      if (vx < 4 || vy < 4 || vx >= city.width - 4 || vy >= city.height - 4) continue;
      const cand = cellIndex(city, vx, vy);
      if (city.terrain[cand] !== 0) continue;
      const check = validateSkiLiftSpan(city, cand, summitCell);
      if (check.ok && check.gain >= 18) {
        valleyCell = cand;
        break;
      }
    }
  }
  ok(valleyCell >= 0, "found valid 2-point chairlift valley -> summit span on alpine massif");

  // Either end may be the higher one (wish of the owner), only the same field twice is no lift
  const downhill = validateSkiLiftSpan(city, summitCell, valleyCell);
  ok(downhill.ok && downhill.gain < 0, "a lift may also lead downhill");
  const same = validateSkiLiftSpan(city, valleyCell, valleyCell);
  ok(!same.ok, "rejects zero-length chairlift span");

  // Place 2-point chairlift via applyCommand
  const res = applyCommand(city, { type: "service", index: valleyCell, kind: ServiceKind.SkiLift, summitCell });
  ok(res.ok, `2-point chairlift applyCommand succeeded (${res.reason ?? "ok"})`);
  ok(city.progress?.skiLifts?.[valleyCell]?.summitCell === summitCell, "summitCell stored in city.progress.skiLifts");

  // Route matches exact chosen valley & summit coordinates
  const route = computeSkiRunRoute(city, valleyCell);
  const vc = cellCoords(city, valleyCell);
  const sc = cellCoords(city, summitCell);
  const vw = cellToWorld(city, vc.x, vc.y);
  const sw = cellToWorld(city, sc.x, sc.y);
  ok(Math.abs(route.valley.x - vw.x) < 0.01 && Math.abs(route.valley.z - vw.z) < 0.01, "route valley matches chosen Talstation");
  ok(Math.abs(route.summit.x - sw.x) < 0.01 && Math.abs(route.summit.z - sw.z) < 0.01, "route summit matches chosen Gipfelstation");
  ok(route.length >= 150, `long mountain ski run length >= 150m, got ${route.length.toFixed(1)}m`);
}

// 5. Terraformed SnowCannon / Ski-object live height fix
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.funds = 200_000;
  const tx = 64;
  const ty = 64;
  const idx = cellIndex(city, tx, ty);
  const w = cellToWorld(city, tx, ty);
  const baseH = cellHeight(city, tx, ty);

  // Raise terrain significantly via terraforming brush
  for (let i = 0; i < 6; i += 1) {
    applyTerrainBrush(city, { tx: tx + 0.5, tz: ty + 0.5, radius: 3.5, mode: "raise", strength: 2.5 });
  }
  const liveH = sampleLiveTerrainHeight(city, w.x, w.z);
  ok(liveH > baseH + 4.0, `terraformed live height (${liveH.toFixed(2)}) > base height (${baseH.toFixed(2)}) + 4m`);

  // Place Funpark Kicker & SnowCannon on the raised mountain and verify live height is used!
  ok(applyCommand(city, { type: "service", index: idx, kind: ServiceKind.FunparkKicker }).ok, "placed FunparkKicker on terraformed hill");
  const obs = collectFunparkObstacles(city);
  ok(obs.length === 1 && Math.abs(obs[0]!.y - liveH) < 0.1, "Funpark obstacle uses live terraformed terrain height");
}

// 6. 0.211.2: Multi-peak alpine massif (zero 24m plateau clamp) & Moneytown 10 Mio € persistence
{
  const mt = createMoneytownCity();
  const m = islandMountainMassif(mt);
  ok(m.peaks.length >= 4, `alpine massif has >= 4 peaks, got ${m.peaks.length}`);
  const heights = m.peaks.map((p) => cellHeight(mt, Math.round(p.x), Math.round(p.y)));
  ok(heights[0]! > 36, `main summit rises well above old 24m clamp: ${heights[0]!.toFixed(1)}m`);
  const spread = Math.max(...heights) - Math.min(...heights);
  ok(spread >= 12, `peaks have genuinely varied heights (spread=${spread.toFixed(1)}m)`);

  // Ensure Moneytown keeps 10 Mio € even after simulation ticks (no 5M clamp)
  stepSimulation(mt);
  stepSimulation(mt);
  ok(mt.funds >= 9_500_000, `Moneytown keeps ~10 Mio € after sim ticks, got ${mt.funds}`);

  // Fast buildMeta on 128x128 (PR #199)
  // Best of three: other programs on the machine must not decide this
  const dt = Math.min(...[0, 1, 2].map(() => {
    const t0 = performance.now();
    buildMeta(mt);
    return performance.now() - t0;
  }));
  ok(dt < 60, `buildMeta on 128x128 runs fast (<60ms), got ${dt.toFixed(2)}ms`);
}

console.log(`release-0211-tests: ${checks} checks ok`);

// 0.212.0: Unified localSnowDepthMeters & valley snow-cannon physics
{
  const city = createCity(4242);
  const line = snowLineOf(city.gen);
  // Find a low bare valley cell well below snowline
  let valleyIdx = -1;
  for (let i = 0; i < city.terrain.length; i += 1) {
    if (city.terrain[i] !== 0) continue;
    const c = cellCoords(city, i);
    const w = cellToWorld(city, c.x, c.y);
    const h = sampleLiveTerrainHeight(city, w.x, w.z);
    if (h > 1.5 && h < line - 6) {
      valleyIdx = i;
      break;
    }
  }
  ok(valleyIdx >= 0, "found bare green valley cell below snowline");
  const vc = cellCoords(city, valleyIdx);
  const vw = cellToWorld(city, vc.x, vc.y);
  const bareDepth = localSnowDepthMeters(city, vw.x, vw.z);
  ok(bareDepth < 0.03, `bare valley without snow cannons must have ~0m snow, got ${bareDepth.toFixed(2)}m`);

  // Place active SnowCannon in the valley -> must create real rideable snow blanket!
  city.services[valleyIdx] = ServiceKind.SnowCannon;
  city.budget[valleyIdx] = snowCannonBudgetForMode("auto");
  ok(isSnowCannonActive(city, valleyIdx), "valley snow cannon in auto mode must activate below snowline");
  const cannonDepth = localSnowDepthMeters(city, vw.x, vw.z);
  ok(cannonDepth >= 0.85, `active valley snow cannon must build >= 0.85m snow, got ${cannonDepth.toFixed(2)}m`);

  // Turning cannon off drops valley snow back to 0m
  city.budget[valleyIdx] = snowCannonBudgetForMode("off");
  ok(!isSnowCannonActive(city, valleyIdx), "snow cannon set to off must deactivate");
  const offDepth = localSnowDepthMeters(city, vw.x, vw.z);
  ok(offDepth < 0.03, `valley snow must return to 0m when cannon is off, got ${offDepth.toFixed(2)}m`);
}
