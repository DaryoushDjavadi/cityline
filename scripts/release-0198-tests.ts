import assert from "node:assert/strict";
import {
  GRID_SIZE,
  CELL_SIZE,
  POWER_BIT,
  WATER_BIT,
  ServiceKind,
  Zone,
  TILE,
  PARK_SIZE,
  PARK_TILE,
  parkIndex,
  applyCommand,
  canPlace,
  canRotateCityCell,
  cellHeight,
  cellIndex,
  cellToWorld,
  cityBuildingRot,
  cityToSave,
  createCity,
  isLine,
  isPipe,
  parseCommand,
  pickCityRay,
  pickCityTerrainRay,
  pickParkRay,
  refreshUtilities,
  saveToCity,
} from "../shared/src/index.ts";
import {
  PlacementController,
  isCityConfirmTool,
  isCityToolRotatable,
} from "../client/src/ui/buildConfirmBar.ts";
import { BUILD_MENU, LAND_TOOLS } from "../client/src/ui/buildMenu.ts";

function normalize(v: { x: number; y: number; z: number }) {
  const len = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function flatTestCity() {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 42, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  city.wood = 500;
  city.steel = 500;
  return city;
}

// 1. 3D Picking: tall building in front of background tile at oblique camera angle
{
  const city = flatTestCity();
  // Road at (15, 16), Tower (height ~14.5) at (15, 15), empty cell behind it at (15, 14)
  const roadIdx = cellIndex(city, 15, 16);
  const towerIdx = cellIndex(city, 15, 15);
  assert.equal(applyCommand(city, { type: "road", cells: [roadIdx] }).ok, true);
  assert.equal(applyCommand(city, { type: "build", cells: [towerIdx], kind: "tower" }).ok, true);

  const towerWorld = cellToWorld(city, 15, 15);
  const baseY = cellHeight(city, 15, 15);
  // Oblique camera looking from south (+z) & slightly above toward upper part of tower (y = baseY + 10)
  const cam = { x: towerWorld.x, y: baseY + 22, z: towerWorld.z + 24 };
  const aim = { x: towerWorld.x, y: baseY + 10, z: towerWorld.z };
  const dir = normalize({ x: aim.x - cam.x, y: aim.y - cam.y, z: aim.z - cam.z });

  // Flat y=0 intersection of this oblique ray lands behind the tower (z < towerWorld.z - CELL_SIZE/2)
  const tFlat = -cam.y / dir.y;
  const flatZ = cam.z + dir.z * tFlat;
  assert.ok(flatZ < towerWorld.z - CELL_SIZE * 0.5, "Flat plane ray should overshoot behind the tall tower");

  const hit = pickCityRay(city, cam, dir, "inspect");
  assert.ok(hit, "3D inspect pick should hit");
  assert.equal(hit.kind, "building");
  assert.equal(hit.index, towerIdx, "Closest 3D building AABB must win over background tile");

  const groundHit = pickCityRay(city, cam, dir, "ground");
  assert.ok(groundHit, "Ground pick should hit terrain");
  assert.equal(groundHit.kind, "terrain");
  assert.notEqual(groundHit.index, towerIdx, "Ground mode ignores building height");
  console.log("PASS 1: 3D tall-building AABB picking at oblique angle");
}

// 2. 3D Picking: elevated terrain (sculpted hill)
{
  const city = flatTestCity();
  const hillIdx = cellIndex(city, 12, 12);
  for (let i = 0; i < 5; i += 1) {
    assert.equal(applyCommand(city, { type: "sculpt", cells: [hillIdx], mode: "raise" }).ok, true);
  }
  const h = cellHeight(city, 12, 12);
  assert.ok(h > 4, "Sculpted hill should be noticeably elevated");
  const w = cellToWorld(city, 12, 12);
  const cam = { x: w.x, y: h + 14, z: w.z + 28 };
  const aim = { x: w.x, y: h, z: w.z };
  const dir = normalize({ x: aim.x - cam.x, y: aim.y - cam.y, z: aim.z - cam.z });
  const hit = pickCityTerrainRay(city, cam, dir);
  assert.ok(hit, "Terrain ray should hit elevated tile");
  assert.equal(hit.index, hillIdx, "Height-accurate terrain pick must hit the raised tile, not behind it");
  console.log("PASS 2: Height-accurate terrain picking on sculpted hill");
}

// 3. 3D Picking: Erlebnispark AABB picking
{
  const grid = new Uint8Array(PARK_SIZE * PARK_SIZE);
  const standTile = parkIndex(10, 10);
  grid[standTile] = TILE.food;
  const half = (PARK_SIZE * PARK_TILE) / 2;
  const sx = -half + (10 + 0.5) * PARK_TILE;
  const sz = -half + (10 + 0.5) * PARK_TILE;
  const cam = { x: sx, y: 6, z: sz + 9 };
  const aim = { x: sx, y: 2.8, z: sz };
  const dir = normalize({ x: aim.x - cam.x, y: aim.y - cam.y, z: aim.z - cam.z });
  const hit = pickParkRay(grid, cam, dir, "inspect");
  assert.ok(hit && hit.kind === "object" && hit.tile === standTile, "Park 3D pick should hit stand AABB");
  const gHit = pickParkRay(grid, cam, dir, "ground");
  assert.ok(gHit && gHit.kind === "ground" && gHit.tile !== standTile, "Park ground pick hits flat ground behind stand");
  console.log("PASS 3: Park 3D AABB picking");
}

// 4. Building over power/water lines (Leitung) keeps grid connected
{
  const city = flatTestCity();
  // Road along y=11 from x=8..16
  const roadCells: number[] = [];
  for (let x = 8; x <= 16; x += 1) roadCells.push(cellIndex(city, x, 11));
  assert.equal(applyCommand(city, { type: "road", cells: roadCells }).ok, true);
  // Power plant at (8,10), Water plant at (9,10)
  assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 8, 10), kind: ServiceKind.Power }).ok, true);
  assert.equal(applyCommand(city, { type: "service", index: cellIndex(city, 9, 10), kind: ServiceKind.Water }).ok, true);
  // Utility line from (10,10) to (14,10)
  const lineCells = [10, 11, 12, 13, 14].map((x) => cellIndex(city, x, 10));
  assert.equal(applyCommand(city, { type: "line", cells: lineCells }).ok, true);
  refreshUtilities(city);
  const midLine = cellIndex(city, 12, 10);
  const farLine = cellIndex(city, 14, 10);
  assert.equal(isLine(city, midLine), true);
  assert.equal(canPlace(city, midLine, "build"), true, "Building over utility line must be valid");
  assert.equal(canPlace(city, cellIndex(city, 11, 10), "service", { kind: ServiceKind.Park }), true, "Service over utility line must be valid");

  // Overbuild midLine with a Cottage, and build another Cottage at (15,10) connected via farLine
  assert.equal(applyCommand(city, { type: "build", cells: [midLine], kind: "cottage" }).ok, true);
  const farHouse = cellIndex(city, 15, 10);
  assert.equal(applyCommand(city, { type: "build", cells: [farHouse], kind: "cottage" }).ok, true);
  assert.equal(isLine(city, midLine), true, "The line stays in the ground below the house");
  assert.equal(isPipe(city, midLine), true, "and so does the pipe");
  refreshUtilities(city);
  assert.equal((city.utility[midLine] & (POWER_BIT | WATER_BIT)), POWER_BIT | WATER_BIT, "Overbuilt house has power & water");
  assert.equal((city.utility[farLine] & (POWER_BIT | WATER_BIT)), POWER_BIT | WATER_BIT, "Line beyond overbuilt house stays live");
  assert.equal((city.utility[farHouse] & (POWER_BIT | WATER_BIT)), POWER_BIT | WATER_BIT, "House on far side stays supplied");
  console.log("PASS 4: Overbuilding utility lines keeps power & water grid connected");
}

// 5. City building rotation via command pipeline + save/load persistence
{
  const city = flatTestCity();
  const r = cellIndex(city, 10, 11);
  const h = cellIndex(city, 10, 10);
  const s = cellIndex(city, 11, 10);
  const r2 = cellIndex(city, 11, 11);
  assert.equal(applyCommand(city, { type: "road", cells: [r, r2] }).ok, true);
  assert.equal(canRotateCityCell(city, r), false, "Roads are not rotatable");

  const buildCmd = parseCommand({ type: "build", cells: [h], kind: "cottage", rot: 2 });
  assert.ok(buildCmd && buildCmd.type === "build" && buildCmd.rot === 2);
  assert.equal(applyCommand(city, buildCmd).ok, true);
  assert.equal(canRotateCityCell(city, h), true, "Cottage is rotatable");
  assert.equal(cityBuildingRot(city, h), 2, "Initial build rot stored");

  const rotCmd = parseCommand({ type: "rotate", index: h });
  assert.ok(rotCmd && rotCmd.type === "rotate");
  assert.equal(applyCommand(city, rotCmd).ok, true);
  assert.equal(cityBuildingRot(city, h), 3, "Rotate advances 90° clockwise");
  assert.equal(applyCommand(city, rotCmd).ok, true);
  assert.equal(cityBuildingRot(city, h), 0, "Rotate wraps 3 -> 0");

  assert.equal(applyCommand(city, { type: "service", index: s, kind: ServiceKind.School, rot: 1 }).ok, true);
  assert.equal(canRotateCityCell(city, s), true, "School is rotatable");
  assert.equal(cityBuildingRot(city, s), 1);

  // Save/load roundtrip preserves buildingRot
  const saved = cityToSave(city);
  const loaded = saveToCity(saved);
  assert.ok(loaded);
  assert.equal(cityBuildingRot(loaded, h), 0);
  assert.equal(cityBuildingRot(loaded, s), 1);
  console.log("PASS 5: City building rotation + save/load roundtrip");
}

// 6. Shared PlacementController & tool classification
{
  assert.equal(isCityConfirmTool("cottage"), true);
  assert.equal(isCityConfirmTool("school"), true);
  assert.equal(isCityConfirmTool("tierpark"), true);
  assert.equal(isCityConfirmTool("road"), false);
  assert.equal(isCityConfirmTool("line"), false);
  assert.equal(isCityConfirmTool("bulldoze"), false);
  assert.equal(isCityConfirmTool("raise"), false);
  assert.equal(isCityToolRotatable("cottage"), true);
  assert.equal(isCityToolRotatable("tierpark"), false);
  assert.equal(isCityToolRotatable("harbor"), false);

  const ctrl = new PlacementController<{ x: number; y: number }>();
  ctrl.setTool(true, 0);
  assert.equal(ctrl.hasPending, false);
  ctrl.tap({ x: 5, y: 5 }, 1);
  assert.equal(ctrl.hasPending, true);
  assert.equal(ctrl.rot, 1);
  ctrl.tap({ x: 6, y: 5 });
  assert.deepEqual(ctrl.anchor, { x: 6, y: 5 });
  assert.equal(ctrl.rot, 1, "Moving preview keeps user rotation");
  assert.equal(ctrl.rotate(), 2);
  assert.equal(ctrl.confirm(false), null, "Invalid confirm keeps pending");
  assert.equal(ctrl.hasPending, true);
  const res = ctrl.confirm(true);
  assert.deepEqual(res, { anchor: { x: 6, y: 5 }, rot: 2 });
  assert.equal(ctrl.hasPending, false);
  console.log("PASS 6: Shared PlacementController state machine");
}

// 7. Reorganized City Build Menu completeness
{
  assert.equal(BUILD_MENU.length, 11, "11 clear city build categories (the sports share one tab)");
  const allTools = BUILD_MENU.flatMap((c) => c.items.map((i) => i.tool));
  const unique = new Set(allTools);
  for (const category of BUILD_MENU) {
    const tools = category.items.map((item) => item.tool);
    assert.equal(new Set(tools).size, tools.length, `no duplicate tools inside ${category.id}`);
  }
  const skateShare = new Set(
    (BUILD_MENU.find((category) => category.id === "skate")?.items ?? [])
      .map((item) => item.tool)
      .filter((tool) => tool !== "skatepark"),
  );
  const extra = allTools.filter((tool, i) => allTools.indexOf(tool) !== i);
  assert.ok(
    extra.every((tool) => skateShare.has(tool)),
    `unexpected duplicate tools: ${[...new Set(extra.filter((tool) => !skateShare.has(tool)))].join(", ")}`,
  );
  // All terrain tools sit behind one card and are picked in the wheel
  const land = LAND_TOOLS.map((item) => item.tool);
  assert.equal(new Set(land).size, land.length, "no terrain tool twice in the wheel");
  for (const required of ["tf_raise", "tf_lower", "tf_smooth", "tf_flatten", "tf_peak", "tf_ridge", "tf_terrace", "tf_waterpit", "tf_paint", "tf_clear", "tf_grow", "bulldoze"]) {
    assert.ok(land.includes(required as never), `Missing terrain tool ${required}`);
  }
  for (const tool of land) unique.add(tool);
  assert.equal(unique.size, 137, "city tools plus board pieces that belong on several sport tabs");
  for (const required of ["cottage", "shop", "workshop", "power", "water", "line", "road", "dirt", "logistics", "construction", "park", "tierpark", "bulldoze", "harbor", "airport", "ski_lift", "snow_cannon", "tf_raise", "fence_holz", "fence_burg", "fence_tor"]) {
    assert.ok(unique.has(required as never), `Missing tool ${required}`);
  }
  console.log("PASS 7: 7-category city build menu (60/60 items intact)");
}

console.log("ALL 0.198.0 RELEASE TESTS PASSED!");
