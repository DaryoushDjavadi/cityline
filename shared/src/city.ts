import { REEF_COST, reefKind, withReef } from "./reefs.ts";
import { applyStormDamageChanges } from "./storm.ts";
import { findSurfSpots } from "./surf.ts";
import { applyTerrainBrush, subVertexSnow, TERRAIN_SUB_DIV } from "./terraforming.ts";
import { cleanFunparkTune } from "./funparkTune.ts";
import { cleanSkatePieces, mergeSkate, mergeSkateExt, skateArea, skateChangeCost, skateDiff, STREET_MAX, type SkateExt } from "./skatePieces.ts";
import { streetProblem } from "./streetPieces.ts";
import { hasSeaworld, SEAWORLD_SPECIES, speciesCaught } from "./sea.ts";
import { skateExt, skatePieces, skateparkAnchorOf, skateparkCells } from "./skatepark.ts";
import { applyPower, isPlant, plantProblem } from "./power.ts";
import { liftJoint } from "./liftBranch.ts";
import { LIFT_MODELS, isFunparkService, isLiftSummit, isOnRun, liftEditCost, liftRuns, skiLiftPlacementBlockReason, skiRuns, computeSkiRunRoute, LIFT_LIGHTS, liftLight, liftLightCost, validateSkiLiftRoute, validateSkiLiftSpan } from "./ski.ts";
import { layRuns, runFitsStations, runSignature, setRun } from "./piste.ts";
import { closeFest } from "./fests.ts";
import { applyCall } from "./calls.ts";
import { applyFest, chooseEvent, landmarkBlock, populationOf, RANKS, rankFor } from "./progress.ts";
import { buildingInfo, readBudget, refundForLevel, serviceInfo, woodRefundForLevel, woodRefundForService } from "./catalog.ts";
import {
  ensureBeaches,
  settleShore,
  hasRusticBridgeAt,
  hasShorePierAt,
  isBeach,
  isCoastalLand,
  restoreMissingCoast,
  SCULPT_CLEARED,
  SCULPT_FLAT,
  SCULPT_RECLAIMED,
  SCULPT_RAISE_MAX,
  SCULPT_RAISE_SHIFT,
  sculptIsFlat,
  sculptRaise,
  shorePierOverWater,
} from "./terrain.ts";
import { applyHubTrade } from "./trade.ts";
import { applyOrder } from "./orders.ts";
import { applyZoo, isHabitatKind } from "./zoo.ts";
import { applySea } from "./sea.ts";
import { applyWildlifeCommand } from "./wildlife.ts";
import { applyTrain, isRail } from "./monorail.ts";
import { changePlaces } from "./places.ts";
import type { BuildLook } from "./looks.ts";
import { addTag, type WallTag } from "./tags.ts";
import { changeHomes } from "./home.ts";
import { changeBonds } from "./bonds.ts";
import { fuelCost, giftSpot } from "./fuel.ts";
import { stampPass } from "./passes.ts";
import { changeRoadStyles, roadLamp } from "./roadStyle.ts";
import { applyBarter } from "./barter.ts";
import { applyCraft } from "./craft.ts";
import { applyFishingBuy, applyFishingCatch } from "./fishing.ts";
import { applyHuntingBuy, applyHuntingCatch, applyHuntingEquip } from "./hunting.ts";
import { marry, part } from "./wedding.ts";
import { changeRoutes } from "./boatRoutes.ts";
import { cableCost } from "./cablePark.ts";
import { changeCustomRails } from "./customRails.ts";
import { changeFences } from "./fences.ts";

import { FARM_IRRIGATION, FARM_LIVESTOCK, FARM_SILO, FARM_UPGRADES, farmActionAvailable, isFarmAction } from "./farm.ts";
import { MINE_FOUNDRY, MINE_FURNACE, MINE_SHAFT, MINE_UPGRADES, SMELT_COST, blastMinePassage, clearMineExplore, discoverMinePassage, harvestAtMine, MINE_PASSAGE_COUNT, mineCellExplore, isMineAction, isMineMaterial, mineActionAvailable, mineVeinCount, moveMineExplore, smeltAtMine, toggleMineMaterialBits } from "./mine.ts";
import { LUMBER_NURSERY, LUMBER_SAWMILL, LUMBER_TIMBERYARD, LUMBER_UPGRADES, WOOD_START, WOOD_STOCK_MAX, isLumberAction, lumberActionAvailable, sellTimberAtLumber } from "./lumber.ts";
import { applyLogisticsCommand, moveLogisticsDepot, registerLogisticsDepot, removeLogisticsDepot } from "./logistics.ts";
import { applyConstructionCommand, applyHouseUpgradeCommand, moveConstructionCompany, moveHouseUpgrades, registerConstructionCompany, removeConstructionCompany, removeHouseUpgrades } from "./construction.ts";
import { demandRebate } from "./goals.ts";
import { fillJobs, jobOpenings, listAdults } from "./people.ts";
import { applyTourismCommand, isTourism, onTourismHired } from "./tourism.ts";
import { cleanLiftNodes, ensureProgress } from "./progressState.ts";
import {
  COST,
  DIRS,
  GRID_SIZE,
  AVENUE_FLAG,
  DIRT_FLAG,
  BRIDGE_FLAG,
  ROAD_FLAG,
  cellCoords,
  cellIndex,
  inBounds,
  uniqueCells,
  worldToCell,
} from "./grid.ts";
import { NEW_CITY_TICK } from "./climate.ts";
import { pourTerrain as generateTerrain, type MapGenOptions } from "./terrain.ts";
import {
  ServiceKind,
  POST_SLOTS,
  Zone,
  type ApplyResult,
  type CityState,
  type Command,
  type ServiceId,
  type ZoneId,
  isDeco,
  isOwnHome,
  isSpread,
} from "./types.ts";

/** 0.141: rank index that unlocks the Erlebnispark (2 = Dorf, 48 Einwohner). */
export const TIERPARK_RANK = 2;

/** Tierpark: one per city, not in levels; the old habitat kinds are built inside the park now. */
export function tierparkBlock(city: CityState, kind: number): string | null {
  if (isHabitatKind(kind)) return "Gehege baust du jetzt im Erlebnispark: Erlebnispark bauen, anklicken und „Erlebnispark betreten“.";
  if (kind !== ServiceKind.Tierpark) return null;
  if (city.progress?.off) return "Den Erlebnispark gibt es nur in freien Städten, nicht in Levels.";
  // 0.141: not from the start — opens with rank "Dorf" (48 Einwohner), like the harbour.
  if (Math.max(city.progress?.rank ?? 0, rankFor(populationOf(city))) < TIERPARK_RANK) {
    return `Den Erlebnispark gibt es ab Rang ${RANKS[TIERPARK_RANK].name} (${RANKS[TIERPARK_RANK].at} Einwohner).`;
  }
  for (let index = 0; index < city.services.length; index += 1) {
    if (city.services[index] === kind) return "Es gibt schon einen Erlebnispark. Gehege und Wege baust du darin.";
  }
  return null;
}

/* ---- Erlebnispark lot: 3×3 cells, the Tierpark cell is the centre, the other eight are TierparkPart ---- */

const LOT_RING: readonly [number, number][] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
/** Sides in the order a road is picked: south, north, east, west (dx, dy point away from the lot). */
const LOT_SIDES = [{ dx: 0, dy: 1 }, { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: -1, dy: 0 }] as const;

/** The nine cells of the lot around a centre (null when it would leave the map). */
export function tierparkCells(city: CityState, center: number): number[] | null {
  const { x, y } = cellCoords(city, center);
  if (x < 1 || y < 1 || x > city.width - 2 || y > city.height - 2) return null;
  const out = [center];
  for (const [dx, dy] of LOT_RING) out.push(cellIndex(city, x + dx, y + dy));
  return out;
}

/* ---- Airport lot: 3×2 cells (dx ∈ {-1, 0, +1}, dy ∈ {0, 1}); anchor is north-middle (0, 0) ---- */

const AIRPORT_RING: readonly [number, number][] = [[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

/** The six cells of the 3×2 Airport airfield lot around its anchor cell (null if out of bounds). */
export function airportCells(city: CityState, anchor: number): number[] | null {
  const { x, y } = cellCoords(city, anchor);
  if (x < 1 || x > city.width - 2 || y < 0 || y > city.height - 2) return null;
  const out = [anchor];
  for (const [dx, dy] of AIRPORT_RING) out.push(cellIndex(city, x + dx, y + dy));
  return out;
}

/** True for the full 3×2 Airport lot; legacy saves have a 1×1 Airport cell. */
export function isBigAirport(city: CityState, anchor: number): boolean {
  if (city.services[anchor] !== ServiceKind.Airport) return false;
  const cells = airportCells(city, anchor);
  return cells !== null && cells.every((cell, k) => k === 0 || city.services[cell] === ServiceKind.AirportPart);
}

/** The Airport anchor cell an Airport or AirportPart cell belongs to, or -1. */
export function airportAnchorOf(city: CityState, index: number): number {
  const kind = city.services[index];
  if (kind === ServiceKind.Airport) return index;
  if (kind !== ServiceKind.AirportPart) return -1;
  const { x, y } = cellCoords(city, index);
  for (const [dx, dy] of AIRPORT_RING) {
    const ax = x - dx;
    const ay = y - dy;
    if (!inBounds(city, ax, ay)) continue;
    const other = cellIndex(city, ax, ay);
    if (city.services[other] === ServiceKind.Airport) return other;
  }
  return -1;
}

/** True if at least one road cell touches the outer perimeter of the 3×2 Airport lot. */
export function airportHasRoad(city: CityState, anchor: number): boolean {
  const { x, y } = cellCoords(city, anchor);
  for (let dx = -1; dx <= 1; dx += 1) {
    if (inBounds(city, x + dx, y - 1) && isRoad(city, cellIndex(city, x + dx, y - 1))) return true;
    if (inBounds(city, x + dx, y + 2) && isRoad(city, cellIndex(city, x + dx, y + 2))) return true;
  }
  for (let dy = 0; dy <= 1; dy += 1) {
    if (inBounds(city, x - 2, y + dy) && isRoad(city, cellIndex(city, x - 2, y + dy))) return true;
    if (inBounds(city, x + 2, y + dy) && isRoad(city, cellIndex(city, x + 2, y + dy))) return true;
  }
  return false;
}

/** All six cells of the 3×2 Airport lot are free and bordered by a road on at least one side. */
export function airportLotFree(city: CityState, anchor: number, self = -1): boolean {
  const cells = airportCells(city, anchor);
  if (!cells) return false;
  return cells.every((cell) => lotCellFree(city, cell, self)) && airportHasRoad(city, anchor);
}

function stampAirport(city: CityState, anchor: number): number[] {
  const cells = airportCells(city, anchor)!;
  cells.forEach((cell, k) => {
    city.services[cell] = k === 0 ? ServiceKind.Airport : ServiceKind.AirportPart;
    city.zones[cell] = Zone.None;
    city.levels[cell] = 0;
    city.roads[cell] = 0;
    city.lines[cell] = 0;
    city.pipes[cell] = 0;
    city.budget[cell] = 100;
    city.skills[cell] = 0;
    clearBuildingRot(city, cell);
  });
  recomputeAround(city, city.lines, cells);
  recomputeAround(city, city.pipes, cells);
  return cells;
}

/** Sixteen free cells. Slopes are fine: the plot is levelled (see skateLevel). */
export function skateparkProblem(city: CityState, anchor: number): string | null {
  const cells = skateparkCells(city, anchor);
  if (!cells) return "Der Skatepark braucht 4×4 Felder und darf nicht am Kartenrand stehen.";
  if (!cells.every((cell) => lotCellFree(city, cell, -1) && !isLiftSummit(city, cell))) return "Der Skatepark braucht 4×4 freie Felder (ohne Straße, Gebäude, Wasser, Strand).";
  return null;
}

/** Why the park cannot take on this shape, or null. Its own cells are always fine. */
export function skateExtProblem(city: CityState, anchor: number, ext: SkateExt): string | null {
  const cells = skateparkCells(city, anchor, ext);
  if (!cells) return "Hier ist die Karte zu Ende.";
  const taken = cells.some((cell) => skateparkAnchorOf(city, cell) !== anchor && (!lotCellFree(city, cell, -1) || isLiftSummit(city, cell)));
  return taken ? "Hier steht etwas im Weg (Straße, Gebäude, Wasser oder Strand)." : null;
}

function stampSkatepark(city: CityState, anchor: number): number[] {
  const cells = skateparkCells(city, anchor)!;
  cells.forEach((cell, k) => {
    city.services[cell] = k === 0 ? ServiceKind.Skatepark : ServiceKind.SkateparkPart;
    city.lines[cell] = 0;
    city.pipes[cell] = 0;
    city.budget[cell] = 100;
    city.skills[cell] = 0;
    clearBuildingRot(city, cell);
  });
  recomputeAround(city, city.lines, cells);
  recomputeAround(city, city.pipes, cells);
  return cells;
}

/* ---- Meereswelt: 3×3 cells like the Erlebnispark, the ground is levelled (see seaworldLevel) ---- */

/** Why there can be no Meereswelt yet, or null. */
export function seaworldBlock(city: CityState): string | null {
  if (city.progress?.off) return "Die Meereswelt gibt es nur in freien Städten, nicht in Levels.";
  if (hasSeaworld(city)) return "Die Meereswelt steht schon, es gibt sie nur einmal.";
  const known = speciesCaught(city);
  if (known < SEAWORLD_SPECIES) return `Erst ${SEAWORLD_SPECIES} verschiedene Fischarten beim Tauchen fangen (bisher ${known}).`;
  return null;
}

export function seaworldProblem(city: CityState, centre: number): string | null {
  const block = seaworldBlock(city);
  if (block) return block;
  const cells = tierparkCells(city, centre);
  if (!cells) return "Die Meereswelt braucht 3×3 Felder und darf nicht am Kartenrand stehen.";
  if (!cells.every((cell) => lotCellFree(city, cell, -1) && !isLiftSummit(city, cell))) return "Die Meereswelt braucht 3×3 freie Felder (ohne Straße, Gebäude, Wasser, Strand).";
  if (tierparkRoadSide(city, centre) === null) return "Eine Straße muss an eine Seite der 3×3 Fläche grenzen. Mitte der Fläche anklicken.";
  return null;
}

/** Centre of the Meereswelt this cell belongs to, or -1. */
export function seaworldAnchorOf(city: CityState, index: number): number {
  const kind = city.services[index];
  if (kind === ServiceKind.Seaworld) return index;
  if (kind !== ServiceKind.SeaworldPart) return -1;
  const { x, y } = cellCoords(city, index);
  for (const [dx, dy] of LOT_RING) {
    if (inBounds(city, x + dx, y + dy) && city.services[cellIndex(city, x + dx, y + dy)] === ServiceKind.Seaworld) return cellIndex(city, x + dx, y + dy);
  }
  return -1;
}

function stampSeaworld(city: CityState, centre: number): number[] {
  const cells = tierparkCells(city, centre)!;
  cells.forEach((cell, k) => {
    city.services[cell] = k === 0 ? ServiceKind.Seaworld : ServiceKind.SeaworldPart;
    city.lines[cell] = 0;
    city.pipes[cell] = 0;
    city.budget[cell] = 100;
    city.skills[cell] = 0;
    clearBuildingRot(city, cell);
  });
  recomputeAround(city, city.lines, cells);
  recomputeAround(city, city.pipes, cells);
  return cells;
}

/** True for the large (3×3) lot; old saves have a bare one-cell Tierpark. */
export function isBigTierpark(city: CityState, center: number): boolean {
  if (city.services[center] !== ServiceKind.Tierpark) return false;
  const cells = tierparkCells(city, center);
  return cells !== null && cells.every((cell, k) => k === 0 || city.services[cell] === ServiceKind.TierparkPart);
}

/** The Tierpark (centre) cell a Tierpark or lot cell belongs to, or -1. */
export function tierparkAnchorOf(city: CityState, index: number): number {
  const kind = city.services[index];
  if (kind === ServiceKind.Tierpark) return index;
  if (kind !== ServiceKind.TierparkPart) return -1;
  const { x, y } = cellCoords(city, index);
  for (const [dx, dy] of LOT_RING) {
    if (!inBounds(city, x + dx, y + dy)) continue;
    const other = cellIndex(city, x + dx, y + dy);
    if (city.services[other] === ServiceKind.Tierpark) return other;
  }
  return -1;
}

/**
 * Side of the lot that faces a road (dx, dy point from the lot toward the road), or null. For the large
 * lot the road must touch one of the three edge cells of a side; a one-cell park checks its four neighbours.
 */
export function tierparkRoadSide(city: CityState, center: number, big = true): { dx: number; dy: number } | null {
  const { x, y } = cellCoords(city, center);
  const reach = big ? 2 : 1;
  for (const side of LOT_SIDES) {
    for (let lateral = big ? -1 : 0; lateral <= (big ? 1 : 0); lateral += 1) {
      const nx = x + side.dx * reach + (side.dx === 0 ? lateral : 0);
      const ny = y + side.dy * reach + (side.dy === 0 ? lateral : 0);
      if (inBounds(city, nx, ny) && isRoad(city, cellIndex(city, nx, ny))) return side;
    }
  }
  return null;
}

function lotCellFree(city: CityState, cell: number, self: number): boolean {
  if (cell !== self && city.services[cell] !== ServiceKind.None) return false;
  // 0.198: Lines/pipes can be overbuilt cleanly (buildings conduct power & water seamlessly).
  if (isRoad(city, cell) || isRail(city, cell)) return false;
  if (city.zones[cell] !== Zone.None || city.levels[cell] > 0) return false;
  return !isWater(city, cell) && !isBeach(city, cell);
}

/** All nine cells free (ignoring `self`, the old one-cell park) and a road along one side. */
export function tierparkLotFree(city: CityState, center: number, self = -1): boolean {
  const cells = tierparkCells(city, center);
  if (!cells) return false;
  return cells.every((cell) => lotCellFree(city, cell, self)) && tierparkRoadSide(city, center) !== null;
}

function stampTierpark(city: CityState, center: number): number[] {
  const cells = tierparkCells(city, center)!;
  cells.forEach((cell, k) => {
    city.services[cell] = k === 0 ? ServiceKind.Tierpark : ServiceKind.TierparkPart;
    city.zones[cell] = Zone.None;
    city.levels[cell] = 0;
    city.roads[cell] = 0;
    city.lines[cell] = 0;
    city.pipes[cell] = 0;
    city.budget[cell] = 100;
    city.skills[cell] = 0;
    clearBuildingRot(city, cell);
  });
  recomputeAround(city, city.lines, cells);
  recomputeAround(city, city.pipes, cells);
  return cells;
}

/**
 * Old saves have a one-cell Erlebnispark. When a 3×3 lot containing it is free (nothing else is touched or
 * removed) the gate grows into the large park; otherwise it stays small. Returns true when it was upgraded.
 */
export function upgradeLegacyTierpark(city: CityState): boolean {
  let legacy = -1;
  for (let index = 0; index < city.services.length; index += 1) {
    if (city.services[index] === ServiceKind.Tierpark) {
      legacy = index;
      break;
    }
  }
  if (legacy < 0 || isBigTierpark(city, legacy)) return false;
  const { x, y } = cellCoords(city, legacy);
  const offsets: [number, number][] = [[0, 0], ...LOT_RING];
  for (const [dx, dy] of offsets) {
    const cx = x + dx;
    const cy = y + dy;
    if (!inBounds(city, cx, cy)) continue;
    const center = cellIndex(city, cx, cy);
    if (!tierparkLotFree(city, center, legacy)) continue;
    const budget = city.budget[legacy];
    if (center !== legacy) {
      city.services[legacy] = ServiceKind.None;
      city.budget[legacy] = 100;
    }
    stampTierpark(city, center);
    city.budget[center] = budget;
    city.revision += 1;
    return true;
  }
  return false;
}

const STARTING_FUNDS = 40_000;
/** Buildings must sit on a cell next to a road (Chebyshev distance 1). */
const ZONE_REACH = 1;

export function createCity(width = GRID_SIZE, height = GRID_SIZE, opts: MapGenOptions = {}): CityState {
  const count = width * height;
  const city: CityState = {
    width,
    height,
    tick: NEW_CITY_TICK,
    revision: 0,
    rng: 1,
    funds: STARTING_FUNDS,
    roads: new Uint8Array(count),
    zones: new Uint8Array(count),
    levels: new Uint8Array(count),
    utility: new Uint8Array(count),
    services: new Uint8Array(count),
    lines: new Uint8Array(count),
    pipes: new Uint8Array(count),
    rail: new Uint8Array(count),
    budget: new Uint8Array(count).fill(100),
    skills: new Uint8Array(count),
    terrain: new Uint8Array(count),
    sculpt: new Uint8Array(count),
    posts: new Uint16Array(count * POST_SLOTS),
    demand: { residential: 70, commercial: 62, industrial: 58 },
    goals: 0,
    food: 0,
    ore: 0,
    // Small starter stock so a first station is possible before the mine is online.
    steel: 40,
    // Starter wood so early houses/shops can be built right away (lumber hut itself costs 0 wood).
    wood: WOOD_START,
    tradeHeat: 0,
    shipments: [],
  };
  generateTerrain(city, opts);
  return city;
}

export function isWater(city: CityState, index: number): boolean {
  return index >= 0 && index < city.terrain.length && city.terrain[index] === 1;
}

/** Water here and `room` metres around. */
export function waterAround(city: CityState, x: number, z: number, room: number): boolean {
  for (const [dx, dz] of [[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]] as const) {
    const cell = worldToCell(city, x + dx, z + dz);
    if (!cell || !isWater(city, cellIndex(city, cell.x, cell.y))) return false;
  }
  return true;
}

export { isBeach, isCoastalLand };

export { generateTerrain as pourTerrain };

/** Re-paint missing sea and beaches after loading packed cells. */
export function afterLoadCity(city: CityState): void {
  restoreMissingCoast(city);
  upgradeLegacyTierpark(city);
  // Track of the monorail before 0.196
  city.rail.fill(0);
}

/**
 * Harbor sits on land/sand. A click on the sea snaps to the neighboring
 * shore so the pier can hang over water without occupying the water cell.
 */
export function resolveHarborCell(city: CityState, index: number): number {
  if (index < 0 || index >= city.terrain.length) return index;
  if (!isWater(city, index)) return index;
  const { x, y } = cellCoords(city, index);
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!inBounds(city, nx, ny)) continue;
    const land = cellIndex(city, nx, ny);
    if (isWater(city, land)) continue;
    if (harborPadFree(city, land) && isCoastalLand(city, land)) return land;
  }
  return index;
}

function harborPadFree(city: CityState, index: number): boolean {
  if (isRoad(city, index) || isLine(city, index) || isPipe(city, index)) return false;
  if (city.services[index] !== ServiceKind.None) return false;
  if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return false;
  return true;
}

export function canPlaceHarbor(city: CityState, index: number): boolean {
  const cell = resolveHarborCell(city, index);
  if (isWater(city, cell)) return false;
  if (!harborPadFree(city, cell)) return false;
  return isCoastalLand(city, cell);
}

/** Guaranteed bank-to-bank river for levels that need a real crossing. */
export function carveCrossingRiver(city: CityState, horizontal = true): void {
  if (horizontal) {
    const y = Math.floor(city.height * 0.48);
    for (let x = 0; x < city.width; x += 1) {
      stampLevelWater(city, x, y, x % 5 === 0 ? 1 : 0);
      stampLevelWater(city, x, y + 1, 0);
    }
    return;
  }
  const x = Math.floor(city.width * 0.52);
  for (let y = 0; y < city.height; y += 1) {
    stampLevelWater(city, x, y, y % 5 === 0 ? 1 : 0);
    stampLevelWater(city, x + 1, y, 0);
  }
}

function stampLevelWater(city: CityState, x: number, y: number, extra: number): void {
  for (let dy = -extra; dy <= extra; dy += 1) {
    for (let dx = -extra; dx <= extra; dx += 1) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      city.terrain[cellIndex(city, x + dx, y + dy)] = 1;
    }
  }
}

export function isLink(layer: Uint8Array, index: number): boolean {
  return index >= 0 && index < layer.length && (layer[index] & ROAD_FLAG) !== 0;
}

export function isRoad(city: CityState, index: number): boolean {
  return isLink(city.roads, index);
}

export function isBridge(city: CityState, index: number): boolean {
  return index >= 0 && index < city.roads.length && (city.roads[index] & BRIDGE_FLAG) !== 0;
}

/** The nicer street with trees; its lines run below it. */
export function isAvenue(city: CityState, index: number): boolean {
  return index >= 0 && index < city.roads.length && (city.roads[index]! & AVENUE_FLAG) !== 0;
}

/** Packed-earth path: still a road for walking and “near a street”, not for cars. */
export function isDirt(city: CityState, index: number): boolean {
  return index >= 0 && index < city.roads.length && (city.roads[index]! & DIRT_FLAG) !== 0;
}

/** A lantern that came with the street: on an avenue every third piece, or as chosen (roadStyle.ts). */
export function avenueLantern(city: CityState, index: number): boolean {
  return roadLamp(city, index) > 0;
}

export function isLine(city: CityState, index: number): boolean {
  return isLink(city.lines, index);
}

export function isPipe(city: CityState, index: number): boolean {
  return isLink(city.pipes, index);
}

export function cellBudget(city: CityState, index: number): number {
  return readBudget(city.budget[index] ?? 0);
}

export function nearRoad(city: CityState, index: number): boolean {
  const { x, y } = cellCoords(city, index);
  for (let dy = -ZONE_REACH; dy <= ZONE_REACH; dy += 1) {
    for (let dx = -ZONE_REACH; dx <= ZONE_REACH; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > ZONE_REACH) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(city, nx, ny)) continue;
      if (isRoad(city, cellIndex(city, nx, ny))) return true;
    }
  }
  return false;
}

const SKI_KINDS: ReadonlySet<number> = new Set([
  ServiceKind.SkiLift, ServiceKind.SkiLodge, ServiceKind.SkiRental, ServiceKind.SnowCannon,
  ServiceKind.FunparkKicker, ServiceKind.FunparkRail, ServiceKind.FunparkBox, ServiceKind.FunparkPipe,
]);
const skiKind = (kind: number | undefined): boolean => kind !== undefined && SKI_KINDS.has(kind);

/** Human-readable reason why a placement is illegal, or null if it is allowed. */
export function placeBlockReason(
  city: CityState,
  index: number,
  action: PlaceAction,
  extra?: { zone?: ZoneId; kind?: ServiceId; mode?: "flat" | "raise"; summitCell?: number },
): string | null {
  if (canPlace(city, index, action, extra)) return null;
  if (index < 0 || index >= city.roads.length) return "Außerhalb der Karte.";
  if (action === "bridge") {
    if (!isWater(city, index)) return "Brücken nur über Wasser.";
    if (isRoad(city, index)) return "Hier liegt schon eine Straße oder Brücke.";
    if (city.services[index] !== ServiceKind.None) return "Hier steht schon ein Gebäude.";
    return "Hier geht die Brücke nicht.";
  }
  if (action === "fill") {
    if (!isWater(city, index)) return "Aufschütten nur auf Wasserfeldern.";
    if (isRoad(city, index)) return "Unter einer Brücke geht Aufschütten nicht.";
    return "Dieses Wasserfeld ist belegt.";
  }
  if (action === "sculpt") {
    if (isWater(city, index)) return "Im Wasser geht das nicht — erst aufschütten.";
    if (isBeach(city, index)) return "Am Strand bleibt die natürliche Höhe.";
    if (extra?.mode === "flat") {
      if (sculptIsFlat(city.sculpt[index] ?? 0)) return "Schon eingeebnet.";
      if (structureFlattens(city, index)) return "Gebäude und Straßen sind schon eben.";
      return "Hier geht Einebenen nicht.";
    }
    if (sculptRaise(city.sculpt[index] ?? 0) >= SCULPT_RAISE_MAX) return "Maximale Höhe erreicht.";
    return "Hier geht Anheben nicht.";
  }
  if (action === "avenue" && isAvenue(city, index)) return "Hier ist schon eine Allee.";
  if (action === "dirt") {
    if (isWater(city, index)) return "Trampelpfade nur auf Land.";
    if (isRoad(city, index)) return "Hier liegt schon ein Weg oder eine Straße.";
    if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return "Hier steht schon ein Gebäude.";
    if (city.services[index] !== ServiceKind.None && city.services[index] !== ServiceKind.Lamp) {
      return "Hier steht schon ein Gebäude.";
    }
    return "Hier geht der Weg nicht.";
  }
  if (action === "road" || action === "avenue") {
    if (isWater(city, index)) {
      if (isRoad(city, index)) return "Hier liegt schon eine Straße oder Brücke.";
      if (city.services[index] !== ServiceKind.None) return "Hier steht schon ein Gebäude.";
      return "Hier geht die Brücke nicht.";
    }
    if (isRoad(city, index)) return "Hier liegt schon eine Straße.";
    if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return "Hier steht schon ein Gebäude.";
    if (city.services[index] !== ServiceKind.None && city.services[index] !== ServiceKind.Lamp) {
      return "Hier steht schon ein Gebäude.";
    }
    return "Hier geht die Straße nicht.";
  }
  if (action === "build" || action === "zone") {
    if (isWater(city, index)) return "Auf Wasser kann man nicht bauen.";
    if (isRoad(city, index)) return "Auf Straßen kann man nicht bauen.";
    if (isLine(city, index) || isPipe(city, index)) return "Leitungen blockieren den Bau.";
    if (city.services[index] !== ServiceKind.None) return "Feld ist belegt.";
    if (action === "zone" && city.levels[index] > 0) return "Gebäude zuerst abreißen.";
    if (action === "build" && (city.zones[index] !== Zone.None || city.levels[index] > 0)) return "Feld ist belegt.";
    if (!nearRoad(city, index)) return "Braucht ein Feld direkt an einer Straße.";
    return "Hier geht das Gebäude nicht.";
  }
  if (action === "line" || action === "pipe") {
    const lampOnly = city.services[index] === ServiceKind.Lamp;
    if ((!lampOnly && city.services[index] !== ServiceKind.None) || city.levels[index] > 0 || city.zones[index] !== Zone.None) {
      return "Feld ist belegt.";
    }
    if ((action === "line" || action === "pipe") && (isLine(city, index) || isPipe(city, index))) return "Hier liegt schon eine Leitung.";
    return "Leitung geht hier nicht.";
  }
  if (action === "bulldoze") return isOwnHome(city.services[index]) ? "Hier wohnt jemand. Tippe das Haus an, um es abzubauen." : "Hier gibt es nichts abzureißen.";
  if (extra?.kind === ServiceKind.Lamp) {
    if (city.services[index] !== ServiceKind.None) return "Feld ist belegt.";
    if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return "Auf Gebäuden keine Laterne.";
    if (isPipe(city, index) && !isRoad(city, index) && !isLine(city, index)) return "Nicht auf reine Wasserrohre.";
    return "Laterne braucht Straße, Stromleitung oder ein Feld direkt an der Straße.";
  }
  if (extra?.kind === ServiceKind.Harbor) {
    const cell = resolveHarborCell(city, index);
    if (isWater(city, cell)) return "Hafen muss direkt am Wasser stehen — aufs Ufer klicken, der Steg ragt ins Meer.";
    if (!isCoastalLand(city, cell)) return "Hafen muss direkt am Wasser stehen.";
    if (!harborPadFree(city, cell)) return "Feld ist belegt.";
    return "Hier geht der Hafen nicht.";
  }
  if (action === "service" && extra?.kind === ServiceKind.Tierpark) {
    const block = tierparkBlock(city, extra.kind);
    if (block) return block;
    const cells = tierparkCells(city, index);
    if (!cells) return "Der Erlebnispark braucht 3×3 Felder und darf nicht am Kartenrand stehen.";
    if (!cells.every((cell) => lotCellFree(city, cell, -1))) return "Der Erlebnispark braucht 3×3 freie Felder (ohne Straße, Gebäude, Wasser, Strand).";
    return "Eine Straße muss an eine Seite der 3×3 Fläche grenzen. Mitte der Fläche anklicken.";
  }
  if (action === "service" && extra?.kind === ServiceKind.Airport) {
    const cells = airportCells(city, index);
    if (!cells) return "Der Flughafen braucht 3×2 Felder (Breite × Tiefe) und darf nicht am Kartenrand stehen.";
    if (!cells.every((cell) => lotCellFree(city, cell, -1))) return "Der Flughafen braucht 3×2 freie Felder (ohne Straße, Gebäude, Wasser, Strand).";
    return "Eine Straße muss an eine Seite der 3×2 Flughafen-Fläche grenzen.";
  }
  if (action === "service" && extra?.kind === ServiceKind.Skatepark) return skateparkProblem(city, index) ?? "Hier geht der Skatepark nicht.";
  if (action === "service" && extra?.kind === ServiceKind.Seaworld) return seaworldProblem(city, index) ?? "Hier geht die Meereswelt nicht.";
  if (isLiftSummit(city, index)) return "Hier steht die Gipfelstation eines Lifts.";
  if (isRail(city, index)) return "Hier steht eine Haltestelle der Bahn.";
  if (action === "service" && (isPlant(extra?.kind) || extra?.kind === ServiceKind.Battery)) {
    const problem = plantProblem(city, index, extra!.kind!);
    if (problem) return problem;
  }
  if (isWater(city, index) && action === "service") return "Auf Wasser kann man nicht bauen.";
  if (isBeach(city, index) && skiKind(extra?.kind)) return "Skigebiet und Funpark gehören auf den Berg, nicht an den Strand.";
  if (isRoad(city, index)) return "Feld ist belegt.";
  if (city.services[index] !== ServiceKind.None) return "Feld ist belegt.";
  if (isDeco(extra?.kind) || isOwnHome(extra?.kind) || extra?.kind === ServiceKind.TackleShop || extra?.kind === ServiceKind.Dike || extra?.kind === ServiceKind.LightningRod || extra?.kind === ServiceKind.HuntingStand) return city.levels[index] > 0 || city.zones[index] !== Zone.None ? "Feld ist belegt." : "Hier geht das nicht.";
  const landmark = extra?.kind !== undefined ? landmarkBlock(city, extra.kind) : null;
  if (landmark) return landmark;
  const park = extra?.kind !== undefined ? tierparkBlock(city, extra.kind) : null;
  if (park) return park;
  if (
    extra?.kind === ServiceKind.SkiLift ||
    extra?.kind === ServiceKind.SkiLodge ||
    extra?.kind === ServiceKind.SkiRental ||
    extra?.kind === ServiceKind.SnowCannon ||
    extra?.kind === ServiceKind.FunparkKicker ||
    extra?.kind === ServiceKind.FunparkRail ||
    extra?.kind === ServiceKind.FunparkBox ||
    extra?.kind === ServiceKind.FunparkPipe
  ) {
    if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return "Feld ist belegt.";
    if (extra.kind === ServiceKind.SkiLift) {
      if (typeof extra.summitCell === "number") {
        const check = validateSkiLiftSpan(city, index, extra.summitCell);
        if (!check.ok && check.reason) return check.reason;
      } else {
        const liftErr = skiLiftPlacementBlockReason(city, index);
        if (liftErr) return liftErr;
      }
    }
    if (extra.kind === ServiceKind.SnowCannon && isOnRun(city, skiRuns(city), index)) return "Schneekanonen stehen neben der Piste, nicht darauf.";
    return "Hier geht das Gebäude nicht.";
  }
  if (city.levels[index]! > 0) return "Hier steht schon ein Gebäude. Tippe auf ein freies Feld.";
  if (!orthogonalRoad(city, index)) return "Braucht ein Feld direkt an einer Straße.";
  return "Hier geht das Gebäude nicht.";
}

function orthogonalRoad(city: CityState, index: number): boolean {
  const { x, y } = cellCoords(city, index);
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(city, nx, ny) && isRoad(city, cellIndex(city, nx, ny))) return true;
  }
  return false;
}

export type PlaceAction = "road" | "avenue" | "dirt" | "bridge" | "fill" | "sculpt" | "zone" | "bulldoze" | "service" | "line" | "pipe" | "build";

/** Roads / buildings already force a flat pad (without counting manual sculpt). */
function structureFlattens(city: CityState, index: number): boolean {
  if ((city.roads[index] & ROAD_FLAG) !== 0) return true;
  if (city.levels[index] > 0) return true;
  const service = city.services[index];
  return (
    service !== ServiceKind.None &&
    service !== ServiceKind.Lamp &&
    service !== ServiceKind.SnowCannon &&
    service !== ServiceKind.FunparkKicker &&
    service !== ServiceKind.FunparkRail &&
    service !== ServiceKind.FunparkBox &&
    service !== ServiceKind.FunparkPipe
  );
}

export function canPlace(
  city: CityState,
  index: number,
  action: PlaceAction,
  extra?: { zone?: ZoneId; kind?: ServiceId; mode?: "flat" | "raise"; summitCell?: number },
): boolean {
  if (index < 0 || index >= city.roads.length) return false;
  // The top station of a chairlift occupies its cell
  if (action !== "bulldoze" && action !== "sculpt" && (isLiftSummit(city, index) || isRail(city, index))) return false;
  // Also makes a plain street or bridge nicer, or puts back a line that was taken out
  if (action === "avenue" && isRoad(city, index)) return !isAvenue(city, index) || !isLine(city, index);
  if (action === "bridge" || ((action === "road" || action === "avenue") && isWater(city, index))) {
    return isWater(city, index) && !isRoad(city, index) && city.services[index] === ServiceKind.None;
  }
  if (action === "fill") {
    return isWater(city, index) && !isRoad(city, index) && city.services[index] === ServiceKind.None && city.levels[index] === 0 && city.zones[index] === Zone.None;
  }
  if (action === "sculpt") {
    if (isWater(city, index) || isBeach(city, index)) return false;
    const mode = extra?.mode ?? "flat";
    const sculpt = city.sculpt[index] ?? 0;
    if (mode === "flat") return !sculptIsFlat(sculpt) && !structureFlattens(city, index);
    return sculptRaise(sculpt) < SCULPT_RAISE_MAX;
  }
  if ((action === "line" || action === "pipe") && isWater(city, index)) {
    if (city.services[index] !== ServiceKind.None || city.levels[index] > 0 || city.zones[index] !== Zone.None) return false;
    return action === "line" ? !isLine(city, index) : !isPipe(city, index);
  }
  if (action === "service" && extra?.kind === ServiceKind.Harbor) return canPlaceHarbor(city, index);
  if (action === "service" && extra?.kind === ServiceKind.TierparkPart) return false;
  if (action === "service" && extra?.kind === ServiceKind.AirportPart) return false;
  if (action === "service" && extra?.kind === ServiceKind.SkateparkPart) return false;
  if (action === "service" && extra?.kind === ServiceKind.Skatepark) return skateparkProblem(city, index) === null;
  if (action === "service" && extra?.kind === ServiceKind.SeaworldPart) return false;
  if (action === "service" && extra?.kind === ServiceKind.Seaworld) return seaworldProblem(city, index) === null;
  if (action === "service" && extra?.kind === ServiceKind.Tierpark) return tierparkBlock(city, extra.kind) === null && tierparkLotFree(city, index);
  if (action === "service" && extra?.kind === ServiceKind.Airport) return airportLotFree(city, index);
  if (action === "service" && (extra?.kind === ServiceKind.WavePlant || extra?.kind === ServiceKind.HydroPlant)) {
    return !isRoad(city, index) && city.services[index] === ServiceKind.None && plantProblem(city, index, extra.kind) === null;
  }
  if (action !== "bulldoze" && isWater(city, index)) return false;
  if (action === "dirt") {
    const free = city.services[index] === ServiceKind.None || city.services[index] === ServiceKind.Lamp;
    return free && !isRoad(city, index) && city.levels[index] === 0 && city.zones[index] === Zone.None;
  }
  if (action === "road" || action === "avenue") {
    const free = city.services[index] === ServiceKind.None || city.services[index] === ServiceKind.Lamp;
    if (action === "road" && isDirt(city, index)) return true;
    return free && !isRoad(city, index) && city.levels[index] === 0 && city.zones[index] === Zone.None;
  }
  if (action === "build") {
    // 0.198: Allow building directly over utility lines/pipes (buildings conduct power & water).
    if (isRoad(city, index) || city.services[index] !== ServiceKind.None) return false;
    if (city.zones[index] !== Zone.None || city.levels[index] > 0) return false;
    return nearRoad(city, index);
  }
  if (action === "line") {
    const free = city.services[index] === ServiceKind.None || city.services[index] === ServiceKind.Lamp;
    return free && city.levels[index] === 0 && city.zones[index] === Zone.None && !isLine(city, index) && !isPipe(city, index);
  }
  if (action === "pipe") {
    const free = city.services[index] === ServiceKind.None || city.services[index] === ServiceKind.Lamp;
    return free && city.levels[index] === 0 && city.zones[index] === Zone.None && !isLine(city, index) && !isPipe(city, index);
  }
  if (action === "zone") {
    const zone = extra?.zone ?? Zone.None;
    if (zone !== Zone.Residential && zone !== Zone.Commercial && zone !== Zone.Industrial) return false;
    // 0.198: Allow zoning directly over utility lines/pipes.
    if (isRoad(city, index) || city.services[index] !== ServiceKind.None) return false;
    if (city.levels[index] > 0) return false;
    if (city.zones[index] === zone) return false;
    return nearRoad(city, index);
  }
  if (action === "bulldoze") {
    // Somebody lives there: only they and their friends take it down
    if (isOwnHome(city.services[index])) return false;
    return (
      isRoad(city, index) ||
      isLine(city, index) ||
      isPipe(city, index) ||
      city.zones[index] !== 0 ||
      city.levels[index] !== 0 ||
      city.services[index] !== 0 ||
      hasRusticBridgeAt(city, index) !== null ||
      hasShorePierAt(city, index) !== null ||
      shorePierOverWater(city, index) !== null
    );
  }
  const info = serviceInfo(extra?.kind ?? ServiceKind.None);
  if (!info) return false;
  if (extra?.kind === ServiceKind.Lamp) {
    if (city.services[index] !== ServiceKind.None) return false;
    if (city.levels[index] > 0 || city.zones[index] !== Zone.None) return false;
    if (isWater(city, index) && !isRoad(city, index)) return false;
    if (isPipe(city, index) && !isRoad(city, index) && !isLine(city, index)) return false;
    return isRoad(city, index) || isLine(city, index) || orthogonalRoad(city, index);
  }
  if (isBeach(city, index) && skiKind(extra?.kind)) return false;
  // 0.198: Normal 1x1 land services can overbuild utility lines/pipes cleanly.
  if (isRoad(city, index) || city.services[index] !== ServiceKind.None) return false;
  // Nobody loses a house because a school was put on top of it
  if (city.levels[index]! > 0) return false;
  if (extra?.kind !== undefined && landmarkBlock(city, extra.kind)) return false;
  if (extra?.kind !== undefined && tierparkBlock(city, extra.kind)) return false;
  if (isDeco(extra?.kind) || isOwnHome(extra?.kind) || extra?.kind === ServiceKind.TackleShop || extra?.kind === ServiceKind.Dike || extra?.kind === ServiceKind.LightningRod || extra?.kind === ServiceKind.HuntingStand) return city.levels[index] === 0 && city.zones[index] === Zone.None;
  // Clean power needs no street
  if (extra?.kind === ServiceKind.WindTurbine || extra?.kind === ServiceKind.SolarPark || extra?.kind === ServiceKind.Battery) {
    return city.levels[index] === 0 && city.zones[index] === Zone.None && plantProblem(city, index, extra.kind) === null;
  }
  // 0.207 / 0.209: Ski resort buildings, snow cannons and Funpark obstacles need no road; Sessellift requires a real mountain.
  if (
    extra?.kind === ServiceKind.SkiLift ||
    extra?.kind === ServiceKind.SkiLodge ||
    extra?.kind === ServiceKind.SkiRental ||
    extra?.kind === ServiceKind.SnowCannon ||
    extra?.kind === ServiceKind.FunparkKicker ||
    extra?.kind === ServiceKind.FunparkRail ||
    extra?.kind === ServiceKind.FunparkBox ||
    extra?.kind === ServiceKind.FunparkPipe
  ) {
    if (city.levels[index] !== 0 || city.zones[index] !== Zone.None) return false;
    if (extra.kind === ServiceKind.SkiLift) {
      if (typeof extra.summitCell === "number") {
        return validateSkiLiftSpan(city, index, extra.summitCell).ok;
      }
      return skiLiftPlacementBlockReason(city, index) === null;
    }
    if (extra.kind === ServiceKind.SnowCannon && isOnRun(city, skiRuns(city), index)) return false;
    return true;
  }
  return orthogonalRoad(city, index);
}

function recomputeLayer(city: CityState, layer: Uint8Array, index: number): void {
  if (!isLink(layer, index)) {
    layer[index] = 0;
    return;
  }
  const { x, y } = cellCoords(city, index);
  const bridge = (layer[index] & BRIDGE_FLAG) !== 0;
  let mask = ROAD_FLAG;
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inBounds(city, nx, ny) && isLink(layer, cellIndex(city, nx, ny))) mask |= dir.bit;
  }
  layer[index] = (bridge ? mask | BRIDGE_FLAG : mask) | (layer[index]! & AVENUE_FLAG) | (layer[index]! & DIRT_FLAG);
}

function recomputeAround(city: CityState, layer: Uint8Array, indices: readonly number[]): void {
  const seen = new Set<number>();
  for (const index of indices) {
    seen.add(index);
    const { x, y } = cellCoords(city, index);
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inBounds(city, nx, ny)) seen.add(cellIndex(city, nx, ny));
    }
  }
  for (const index of seen) recomputeLayer(city, layer, index);
}

function releaseWork(city: CityState, index: number): void {
  for (let slot = 0; slot < POST_SLOTS; slot += 1) city.posts[index * POST_SLOTS + slot] = 0;
  const mark = index + 1;
  // Native search: this runs for every bulldozed or painted cell and looks through all homes.
  for (let entry = city.posts.indexOf(mark); entry >= 0; entry = city.posts.indexOf(mark, entry + 1)) city.posts[entry] = 0;
}

/** Land road cost, or bridge cost when the cell is water. */
export function roadCellCost(city: CityState, index: number): number {
  if (isDirt(city, index)) return Math.max(0, COST.road - COST.dirt);
  return isWater(city, index) ? COST.bridge : COST.road;
}

/** What the avenue costs here; a street that is already there counts. */
export function avenueCellCost(city: CityState, index: number): number {
  if (isAvenue(city, index)) return COST.line;
  const full = COST.avenue + (isWater(city, index) ? COST.bridge - COST.road : 0);
  return full - (isRoad(city, index) ? roadCellCost(city, index) : 0) - (isLine(city, index) ? COST.line : 0);
}

function costOf(action: PlaceAction, kind?: ServiceId, mode?: "flat" | "raise"): number {
  if (action === "road") return COST.road;
  if (action === "dirt") return COST.dirt;
  if (action === "avenue") return COST.avenue;
  if (action === "bridge") return COST.bridge;
  if (action === "fill") return COST.fill;
  if (action === "sculpt") return mode === "raise" ? COST.raise : COST.flatten;
  if (action === "zone") return COST.zone;
  if (action === "line" || action === "pipe") return COST.line;
  if (action === "service") return serviceInfo(kind ?? 0)?.cost ?? 0;
  return 0;
}

// ------------------------------------------------------------------ 0.140 Verschieben

/** Services that span several cells or anchor ships/planes/parks stay where they are. */
const FIXED_SERVICES: readonly number[] = [
  ServiceKind.WavePlant, ServiceKind.HydroPlant,
  ServiceKind.Harbor, ServiceKind.Airport, ServiceKind.AirportPart, ServiceKind.Skatepark, ServiceKind.SkateparkPart, ServiceKind.Seaworld, ServiceKind.SeaworldPart, ServiceKind.Tierpark, ServiceKind.TierparkPart,
  ServiceKind.ZooSavanna, ServiceKind.ZooForest, ServiceKind.ZooWater, ServiceKind.ZooPolar, ServiceKind.ZooMeadow,
];

/** A single-cell city building that can be picked up and moved (houses, shops, factories, farms, services, lamps). */
export function movableCell(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.services.length) return false;
  const kind = city.services[index];
  if (kind !== ServiceKind.None) return !FIXED_SERVICES.includes(kind) && !isOwnHome(kind);
  return city.levels[index] > 0 && city.zones[index] !== Zone.None;
}

/** Why a building can't move from → to (null = it can). Reasons are REASONS keys. */
export function moveProblem(city: CityState, from: number, to: number): string | null {
  if (!movableCell(city, from)) return "move_none";
  if (to === from) return "move_same";
  if (to < 0 || to >= city.services.length) return "move_edge";
  if (isWater(city, to)) return "move_water";
  const kind = city.services[from];
  // Judge the target with the building lifted off its old cell.
  const saved = { zone: city.zones[from], level: city.levels[from], service: kind };
  city.zones[from] = Zone.None;
  city.levels[from] = 0;
  city.services[from] = ServiceKind.None;
  let ok: boolean;
  try {
    if (kind !== ServiceKind.None) ok = canPlace(city, to, "service", { kind: kind as ServiceId });
    else ok = canPlace(city, to, "build");
  } finally {
    city.zones[from] = saved.zone;
    city.levels[from] = saved.level;
    city.services[from] = saved.service;
  }
  if (ok) return null;
  if (isRoad(city, to) || city.services[to] !== ServiceKind.None || city.levels[to] > 0 || city.zones[to] !== Zone.None) return "move_busy";
  return kind === ServiceKind.None ? "move_road" : "move_spot";
}

/** Cannons standing on a run move to the nearest free cell beside it. */
export function clearRuns(city: CityState): void {
  const cannons: number[] = [];
  const lifts: number[] = [];
  city.services.forEach((kind, i) => {
    if (kind === ServiceKind.SnowCannon) cannons.push(i);
    else if (kind === ServiceKind.SkiLift) lifts.push(i);
  });
  if (!cannons.length || !lifts.length) return;
  const routes = lifts.flatMap((cell) => liftRuns(city, cell));
  for (const from of cannons) {
    if (!isOnRun(city, routes, from)) continue;
    const { x, y } = cellCoords(city, from);
    let best = -1;
    let bestD = Infinity;
    for (let dy = -5; dy <= 5; dy += 1) {
      for (let dx = -5; dx <= 5; dx += 1) {
        const d = dx * dx + dy * dy;
        if (d >= bestD || !inBounds(city, x + dx, y + dy)) continue;
        const to = cellIndex(city, x + dx, y + dy);
        if (isOnRun(city, routes, to) || !canPlace(city, to, "service", { kind: ServiceKind.SnowCannon })) continue;
        best = to;
        bestD = d;
      }
    }
    if (best >= 0) applyMove(city, from, best);
  }
}

/** Older saves lost the piece of line below a building. Two ends pointing at each other are joined when it moves away. */
function closeLineGap(city: CityState, index: number): void {
  if (isLine(city, index) || isRoad(city, index)) return;
  const { x, y } = cellCoords(city, index);
  const end = (dx: number, dy: number, away: number): boolean => {
    if (!inBounds(city, x + dx, y + dy)) return false;
    const cell = cellIndex(city, x + dx, y + dy);
    return isLine(city, cell) && !isWater(city, cell) && (city.lines[cell]! & away) !== 0;
  };
  if (!(end(0, -1, 1) && end(0, 1, 4)) && !(end(-1, 0, 8) && end(1, 0, 2))) return;
  city.lines[index] = ROAD_FLAG;
  city.pipes[index] = ROAD_FLAG;
  recomputeAround(city, city.lines, [index]);
  recomputeAround(city, city.pipes, [index]);
}

function applyMove(city: CityState, from: number, to: number): ApplyResult {
  const problem = moveProblem(city, from, to);
  if (problem) return { ok: false, reason: problem, spent: 0, applied: [], rejected: [to] };
  if (city.zones[from] === Zone.Mine) moveMineExplore(city, from, to);
  // The line in the ground belongs to its cell: the new place keeps it, and the old one does not take it along
  closeLineGap(city, from);
  city.zones[to] = city.zones[from];
  city.levels[to] = city.levels[from];
  city.services[to] = city.services[from];
  moveBuildingRot(city, from, to);
  city.budget[to] = city.budget[from];
  city.skills[to] = city.skills[from];
  city.utility[to] = 0;
  // Residents and their jobs travel with the house; workers follow their workplace.
  for (let slot = 0; slot < POST_SLOTS; slot += 1) {
    city.posts[to * POST_SLOTS + slot] = city.posts[from * POST_SLOTS + slot];
    city.posts[from * POST_SLOTS + slot] = 0;
  }
  for (let entry = 0; entry < city.posts.length; entry += 1) if (city.posts[entry] === from + 1) city.posts[entry] = to + 1;
  const tour = city.progress?.tourism;
  if (tour) {
    const fix = (ref: { home?: number } | undefined) => { if (ref && ref.home === from) ref.home = to; };
    for (const t of tour.trainees) fix(t);
    for (const p of tour.pool) fix(p);
    for (const h of tour.hired) fix(h);
    for (const p of tour.postings) fix(p.applicant);
  }
  for (const s of city.shipments ?? []) if (s.cell === from) s.cell = to;
  moveLogisticsDepot(city, from, to);
  moveConstructionCompany(city, from, to);
  moveHouseUpgrades(city, from, to);
  city.zones[from] = Zone.None;
  city.levels[from] = 0;
  city.services[from] = ServiceKind.None;
  city.budget[from] = 100;
  city.skills[from] = 0;
  city.utility[from] = 0;
  city.revision += 1;
  return { ok: true, spent: 0, applied: [from, to], rejected: [] };
}


/** 0.198: Yaw (radians around +Y) for a city building facing 0=+z/south, 1=+x/east, 2=-z/north, 3=-x/west. */
export const cityRotYaw = (rot: number): number => (((rot % 4) + 4) % 4) * (Math.PI / 2);

/** 0.198: Stored explicit facing (0–3) for a city cell, or null when auto-facing applies. */
export function cityBuildingRot(city: CityState, index: number): number | null {
  const value = city.progress?.buildingRot?.[index];
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3 ? value : null;
}

/** Turn of a car park so that its entrance (east side of the model) opens onto a street. The turn the player chose counts while it leads to one. */
export function parkingRot(city: CityState, index: number, wish = cityBuildingRot(city, index)): number {
  const { x, y } = cellCoords(city, index);
  const sides = [[1, 0], [0, -1], [-1, 0], [0, 1]] as const;
  const open = sides.map(([dx, dy]) => inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy)) && !isDirt(city, cellIndex(city, x + dx, y + dy)));
  if (wish !== null && open[wish]) return wish;
  return open.includes(true) ? open.indexOf(true) : wish ?? 0;
}

/** 0.198: Default auto-facing (0–3) for a city building before explicit rotation. */
export function defaultCityBuildingRot(city: CityState, index: number): number {
  const service = city.services[index];
  if (service !== ServiceKind.None) {
    if (service === ServiceKind.Parking) return parkingRot(city, index, null);
    if (service === ServiceKind.Tierpark && !isBigTierpark(city, index)) {
      const { x, y } = cellCoords(city, index);
      for (const [dx, dy, rot] of [[0, 1, 0], [0, -1, 2], [1, 0, 1], [-1, 0, 3]] as const) {
        if (inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy))) return rot;
      }
    }
    return 0;
  }
  const zone = city.zones[index];
  if (zone === Zone.Farm || zone === Zone.Mine || zone === Zone.Lumber) return 0;
  const { x, y } = cellCoords(city, index);
  for (const [dx, dy, rot] of [[0, 1, 0], [0, -1, 2], [1, 0, 1], [-1, 0, 3]] as const) {
    if (inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy))) return rot;
  }
  return 0;
}

/** 0.198: Whether the placed structure on this city cell can be rotated in-place by 90°. */
export function canRotateCityCell(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.roads.length) return false;
  const service = city.services[index];
  if (service !== ServiceKind.None) {
    if (
      service === ServiceKind.Lamp ||
      service === ServiceKind.Harbor ||
      service === ServiceKind.TierparkPart ||
      service === ServiceKind.AirportPart ||
      service === ServiceKind.Skatepark ||
      service === ServiceKind.SkateparkPart ||
      service === ServiceKind.Seaworld ||
      service === ServiceKind.SeaworldPart
    ) return false;
    if (service === ServiceKind.Tierpark && isBigTierpark(city, index)) return false;
    if (service === ServiceKind.Airport && isBigAirport(city, index)) return false;
    return true;
  }
  return city.zones[index] !== Zone.None && city.levels[index] > 0;
}

function setBuildingRot(city: CityState, index: number, rot: number): void {
  const prog = ensureProgress(city);
  (prog.buildingRot ??= {})[index] = ((rot % 4) + 4) % 4;
}

function clearBuildingRot(city: CityState, index: number): void {
  const map = city.progress?.buildingRot;
  if (map && index in map) {
    delete map[index];
    if (Object.keys(map).length === 0) delete city.progress!.buildingRot;
  }
  setLook(city, index, null);
  if (city.progress?.tags) setTags(city, city.progress.tags.filter((tag) => tag.cell !== index));
  const tuned = city.progress?.funpark;
  if (tuned && index in tuned) {
    delete tuned[index];
    if (Object.keys(tuned).length === 0) delete city.progress!.funpark;
  }
  const lifts = city.progress?.skiLifts;
  if (lifts && index in lifts) {
    delete lifts[index];
    if (Object.keys(lifts).length === 0) delete city.progress!.skiLifts;
  }
}

/** Homes, shops, workshops and the players' own homes can be given another look. */
export function canLook(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.roads.length) return false;
  if (isOwnHome(city.services[index])) return true;
  const zone = city.zones[index];
  return city.levels[index] > 0 && (zone === Zone.Residential || zone === Zone.Commercial || zone === Zone.Industrial);
}

function setTags(city: CityState, tags: WallTag[]): void {
  if (tags.length > 0) ensureProgress(city).tags = tags;
  else if (city.progress) delete city.progress.tags;
}

function setLook(city: CityState, index: number, look: BuildLook | null): void {
  if (look) (ensureProgress(city).looks ??= {})[index] = look;
  else if (city.progress?.looks && index in city.progress.looks) {
    delete city.progress.looks[index];
    if (Object.keys(city.progress.looks).length === 0) delete city.progress.looks;
  }
}

function moveBuildingRot(city: CityState, from: number, to: number): void {
  const old = cityBuildingRot(city, from);
  const tuned = city.progress?.funpark?.[from];
  const span = city.progress?.skiLifts?.[from];
  const look = city.progress?.looks?.[from] ?? null;
  clearBuildingRot(city, from);
  clearBuildingRot(city, to);
  if (old !== null) setBuildingRot(city, to, old);
  if (look) setLook(city, to, look);
  // A lift keeps its summit, nodes, model and light; the way down is a new one
  if (span) {
    const { run: _, more: __, ...rest } = span;
    if (validateSkiLiftRoute(city, to, span.summitCell, span.nodes, from).ok) (ensureProgress(city).skiLifts ??= {})[to] = rest;
  }
  // Paint, length and direction come along, the exact spot and the join to a neighbour do not
  if (tuned) setFunparkTune(city, to, { yaw: tuned.yaw, len: tuned.len, color: tuned.color });
}

function setFunparkTune(city: CityState, index: number, raw: unknown): void {
  const tune = cleanFunparkTune(raw);
  const map = city.progress?.funpark;
  if (tune) (ensureProgress(city).funpark ??= {})[index] = tune;
  else if (map && index in map) {
    delete map[index];
    if (Object.keys(map).length === 0) delete city.progress!.funpark;
  }
}

const PLOT_COMMANDS: ReadonlySet<Command["type"]> = new Set(["road", "dirt", "avenue", "build", "zone", "service", "home", "bulldoze", "move"]);

/** Does piled up snow of a run lie on or beside one of these cells? */
function nearRunSnow(city: CityState, cells: readonly number[]): boolean {
  if (!city.terrainDeltas?.s) return false;
  return cells.some((cell) => {
    const x = (cell % city.width) * TERRAIN_SUB_DIV;
    const y = Math.floor(cell / city.width) * TERRAIN_SUB_DIV;
    for (let sy = Math.max(0, y - 1); sy <= y + TERRAIN_SUB_DIV + 1; sy += 1)
      for (let sx = Math.max(0, x - 1); sx <= x + TERRAIN_SUB_DIV + 1; sx += 1) if (subVertexSnow(city, sx, sy) !== 0) return true;
    return false;
  });
}

export function applyCommand(city: CityState, command: Command): ApplyResult {
  const runs = runSignature(city);
  const result = carryOut(city, command);
  if (result.ok && (command.type === "build" || command.type === "zone" || command.type === "service" || command.type === "home" || command.type === "bulldoze" || command.type === "move")) settleShore(city, result.applied);
  // A lift came, went or moved, or somebody drew its run anew: the snow follows
  if (result.ok && runSignature(city) !== runs) {
    layRuns(city);
    clearRuns(city);
  } else if (result.ok && PLOT_COMMANDS.has(command.type) && nearRunSnow(city, result.applied)) layRuns(city); // Streets and houses are cleared
  return result;
}

function carryOut(city: CityState, command: Command): ApplyResult {
  const applied: number[] = [];
  const rejected: number[] = [];
  let spent = 0;
  let bonus = 0;
  let reason: string | undefined;

  const pay = (cost: number): boolean => {
    if (city.funds < spent + cost) {
      reason = "funds";
      return false;
    }
    spent += cost;
    return true;
  };

  if (command.type === "rotate") {
    const index = command.index;
    if (!canRotateCityCell(city, index)) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const current = cityBuildingRot(city, index) ?? defaultCityBuildingRot(city, index);
    const tuned = city.progress?.funpark?.[index];
    if (tuned?.yaw !== undefined && typeof command.rot !== "number") {
      setFunparkTune(city, index, { ...tuned, yaw: tuned.yaw + 90 });
      city.revision += 1;
      return { ok: true, spent: 0, applied: [index], rejected };
    }
    const nextRot = typeof command.rot === "number" ? (((command.rot % 4) + 4) % 4) : ((current + 1) & 3);
    setBuildingRot(city, index, nextRot);
    city.revision += 1;
    return { ok: true, spent: 0, applied: [index], rejected };
  }

  if (command.type === "liftLight") {
    const index = command.index;
    const level = liftLight(city, index) + 1;
    if (city.services[index] !== ServiceKind.SkiLift || level > LIFT_LIGHTS.length) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    const cost = liftLightCost(city, index, level);
    if (!pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    // Lifts from old saves know no summit station yet
    const { summit } = computeSkiRunRoute(city, index);
    const spot = worldToCell(city, summit.x, summit.z);
    const top = spot ? cellIndex(city, spot.x, spot.y) : index;
    const lifts = (ensureProgress(city).skiLifts ??= {});
    const span = lifts[index] ?? { summitCell: top };
    lifts[index] = { ...span, light: level };
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent: cost, applied: [index], rejected };
  }

  if (command.type === "liftStyle") {
    const span = city.progress?.skiLifts?.[command.index];
    if (!span || city.services[command.index] !== ServiceKind.SkiLift) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [command.index] };
    if (command.name !== undefined) {
      if (command.name) span.name = command.name;
      else delete span.name;
    }
    if (command.runIndex !== undefined && command.runName !== undefined) {
      const names = Array.isArray(span.runNames) ? [...span.runNames] : [];
      while (names.length <= command.runIndex) names.push(null);
      names[command.runIndex] = command.runName || null;
      if (names.some((n) => n)) span.runNames = names;
      else delete span.runNames;
    }
    if (command.color !== undefined) {
      if (command.color > 0) span.color = command.color;
      else delete span.color;
    }
    city.revision += 1;
    return { ok: true, spent: 0, applied: [command.index], rejected };
  }

  if (command.type === "liftEdit") {
    const index = command.index;
    if (city.services[index] !== ServiceKind.SkiLift) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    const nextNodes = command.nodes === undefined || command.nodes === null ? null : cleanLiftNodes(command.nodes);
    if (command.nodes !== undefined && command.nodes !== null && nextNodes === null) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const valley = command.valleyCell ?? index;
    const valleyMoved = valley !== index;
    if (valleyMoved) {
      const free = valley >= 0 && valley < city.width * city.height
        && city.terrain[valley] !== 1 && city.terrain[valley] !== 2
        && city.services[valley] === ServiceKind.None && city.levels[valley] === 0 && city.zones[valley] === 0
        && (city.roads[valley] & 0b10000) === 0
        && !isLiftSummit(city, valley, index);
      if (!free) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [valley] };
    }
    const check = validateSkiLiftRoute(city, valley, command.summitCell, nextNodes, index);
    if (!check.ok) return { ok: false, reason: "not_mountain", spent: 0, applied, rejected: [index] };
    const cost = liftEditCost(city, index, command.summitCell, nextNodes, valley);
    if (cost > 0 && !pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    const lifts = (ensureProgress(city).skiLifts ??= {});
    const old = lifts[index];
    const summitChanged = !old || old.summitCell !== command.summitCell;
    const updated = {
      ...(old ?? { summitCell: command.summitCell }),
      summitCell: command.summitCell,
    };
    if (nextNodes && nextNodes.length > 0) updated.nodes = nextNodes;
    else delete updated.nodes;
    if (summitChanged || valleyMoved) {
      // Keep a piste only while it still starts near the summit and ends near the valley; otherwise layRuns draws the default again.
      if (updated.run && !runFitsStations(city, valley, command.summitCell, updated.run)) delete updated.run;
      if (updated.more) {
        const keptMore = updated.more.filter((r) => runFitsStations(city, valley, command.summitCell, r));
        if (keptMore.length > 0) updated.more = keptMore;
        else delete updated.more;
      }
    }
    if (valleyMoved) {
      city.services[valley] = city.services[index]!;
      city.budget[valley] = city.budget[index]!;
      city.skills[valley] = city.skills[index]!;
      const rot = cityBuildingRot(city, index);
      city.services[index] = ServiceKind.None;
      city.budget[index] = 100;
      city.skills[index] = 0;
      delete lifts[index];
      lifts[valley] = updated;
      if (rot !== null) {
        clearBuildingRot(city, index);
        setBuildingRot(city, valley, rot);
      }
    } else {
      lifts[index] = updated;
    }
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent, applied: valleyMoved ? [index, valley] : [index], rejected };
  }

  if (command.type === "piste") {
    const index = command.index;
    if (!setRun(city, index, command.points, command.run)) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    city.revision += 1;
    return { ok: true, spent: 0, applied: [index], rejected };
  }

  if (command.type === "funpark") {
    const index = command.index;
    if (!isFunparkService(city.services[index] ?? 0)) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    setFunparkTune(city, index, command.tune);
    city.revision += 1;
    return { ok: true, spent: 0, applied: [index], rejected };
  }

  if (command.type === "reef") {
    const spot = findSurfSpots(city).find((s) => Math.hypot(s.originX - command.x, s.originZ - command.z) < 60);
    const reefs = city.progress?.reefs ?? [];
    if (!spot || reefKind(reefs, spot.originX, spot.originZ) === command.kind) return { ok: false, reason: "rejected", spent: 0, applied, rejected };
    const cost = command.kind < 0 ? 0 : REEF_COST;
    if (cost > 0 && !pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected };
    city.funds -= cost;
    ensureProgress(city).reefs = withReef(reefs, spot.originX, spot.originZ, command.kind);
    city.revision += 1;
    return { ok: true, spent: cost, applied, rejected };
  }

  if (command.type === "street") {
    const before = city.progress?.street ?? [];
    const merged = mergeSkate(before, command);
    const kept = new Set(before);
    const pieces = merged.filter((p) => kept.has(p) || streetProblem(city, p) === null);
    if (pieces.length > STREET_MAX) return { ok: false, reason: "rejected", spent: 0, applied, rejected };
    const cost = skateChangeCost(before, pieces);
    if (cost > 0 && !pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected };
    city.funds -= cost;
    const progress = ensureProgress(city);
    if (pieces.length > 0) progress.street = pieces;
    else delete progress.street;
    city.revision += 1;
    const touched = new Set<number>();
    for (const p of [...command.gone, ...command.fresh]) {
      const c = worldToCell(city, p.x, p.z);
      if (c && inBounds(city, c.x, c.y)) touched.add(cellIndex(city, c.x, c.y));
    }
    return { ok: true, spent: Math.max(0, cost), applied: [...touched], rejected };
  }

  if (command.type === "skatepark") {
    const index = command.index;
    if (city.services[index] !== ServiceKind.Skatepark) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    // Two players building at once: both changes count
    const before = skatePieces(city, index);
    const from = skateExt(city, index);
    const base = command.base ?? { pieces: before, ext: from };
    const ext = mergeSkateExt(from, base.ext, command.ext ?? from);
    if (skateExtProblem(city, index, ext)) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    const pieces = cleanSkatePieces(mergeSkate(before, skateDiff(base.pieces, command.pieces)), ext);
    const cost = skateChangeCost(before, pieces, from, ext);
    if (cost > 0 && !pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    const old = skateparkCells(city, index) ?? [];
    (ensureProgress(city).skateparks ??= {})[index] = { pieces, ...(skateArea(ext) > 16 ? { ext } : {}) };
    if (ext.some((side, k) => side !== from[k])) {
      const now = new Set(stampSkatepark(city, index));
      for (const cell of old) if (!now.has(cell)) {
        city.services[cell] = ServiceKind.None;
        city.budget[cell] = 100;
      }
    }
    city.funds -= cost;
    city.revision += 1;
    return { ok: true, spent: cost, applied: [index], rejected };
  }

  if (command.type === "budget") {
    const occupied = city.services[command.index] !== ServiceKind.None || city.levels[command.index] > 0;
    if (!occupied || command.value < 50 || command.value > 150) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [command.index] };
    }
    city.budget[command.index] = command.value;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [command.index], rejected };
  }

  if (command.type === "farm") {
    const index = command.index;
    if (city.zones[index] !== Zone.Farm || city.levels[index] <= 0 || !isFarmAction(command.action)) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const check = farmActionAvailable(city, index, command.action);
    if (!check.ok) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    const upgrade = FARM_UPGRADES[command.action];
    if (!pay(upgrade.cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    if (command.action === "livestock") city.skills[index] |= FARM_LIVESTOCK;
    else if (command.action === "wheat") city.skills[index] &= ~FARM_LIVESTOCK;
    else if (command.action === "irrigation") city.skills[index] |= FARM_IRRIGATION;
    else if (command.action === "silo") city.skills[index] |= FARM_SILO;
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent, applied: [index], rejected };
  }

  if (command.type === "mine") {
    const index = command.index;
    if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    if (command.action === "blast") {
      const passage = command.passage ?? -1;
      // Two friends light the same wall: the second one pays nothing and nobody hears a no
      if (passage >= 0 && passage < MINE_PASSAGE_COUNT && (mineCellExplore(city, index).blasted & (1 << passage)) !== 0) return { ok: true, spent: 0, applied, rejected };
      const res = blastMinePassage(city, index, passage);
      if (!res.ok) {
        return { ok: false, reason: res.reason ?? "rejected", spent: 0, applied, rejected: [index] };
      }
      city.revision += 1;
      return { ok: true, spent: res.cost, applied: [index], rejected };
    }
    if (command.action === "discover") {
      const passage = command.passage ?? -1;
      if (passage >= 0 && passage < MINE_PASSAGE_COUNT && (mineCellExplore(city, index).discovered & (1 << passage)) !== 0) return { ok: true, spent: 0, applied, rejected };
      const res = discoverMinePassage(city, index, passage);
      if (!res.ok) {
        return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
      }
      city.revision += 1;
      return { ok: true, spent: 0, applied: [index], rejected, bonus: res.bonus };
    }
    if (command.action === "toggleMat") {
      if (!isMineMaterial(command.material) || mineVeinCount(city, index, command.material) <= 0) {
        return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
      }
      city.skills[index] = toggleMineMaterialBits(city.skills[index], command.material);
      city.revision += 1;
      return { ok: true, spent: 0, applied: [index], rejected };
    }
    if (command.action === "harvest") {
      if (!isMineMaterial(command.material) || mineVeinCount(city, index, command.material) <= 0) {
        return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
      }
      const res = harvestAtMine(city, index, command.material, command.full === true);
      city.revision += 1;
      return { ok: true, spent: 0, applied: [index], rejected, bonus: res.funds > 0 ? res.funds : res.steel };
    }
    if (!isMineAction(command.action)) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const check = mineActionAvailable(city, index, command.action);
    if (!check.ok) return { ok: false, reason: check.hint === "Zu wenig Erz im Lager." ? "ore" : "rejected", spent: 0, applied, rejected: [index] };
    if (command.action === "smelt") {
      if (!pay(SMELT_COST)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
      const gained = smeltAtMine(city, index);
      if (gained <= 0) return { ok: false, reason: "ore", spent: 0, applied, rejected: [index] };
      city.funds -= spent;
      city.revision += 1;
      return { ok: true, spent, applied: [index], rejected, bonus: gained };
    }
    const upgrade = MINE_UPGRADES[command.action];
    if (!pay(upgrade.cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    if (command.action === "shaft") city.skills[index] |= MINE_SHAFT;
    else if (command.action === "furnace") city.skills[index] |= MINE_FURNACE;
    else if (command.action === "foundry") city.skills[index] |= MINE_FOUNDRY;
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent, applied: [index], rejected };
  }

  if (command.type === "lumber") {
    const index = command.index;
    if (city.zones[index] !== Zone.Lumber || city.levels[index] <= 0 || !isLumberAction(command.action)) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const check = lumberActionAvailable(city, index, command.action);
    if (!check.ok) return { ok: false, reason: command.action === "sell" ? "wood" : "rejected", spent: 0, applied, rejected: [index] };
    if (command.action === "sell") {
      const earned = sellTimberAtLumber(city, index);
      if (earned <= 0) return { ok: false, reason: "wood", spent: 0, applied, rejected: [index] };
      city.revision += 1;
      return { ok: true, spent: 0, applied: [index], rejected, bonus: earned };
    }
    const upgrade = LUMBER_UPGRADES[command.action];
    if (!pay(upgrade.cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    if (command.action === "sawmill") city.skills[index] |= LUMBER_SAWMILL;
    else if (command.action === "nursery") city.skills[index] |= LUMBER_NURSERY;
    else if (command.action === "timberyard") city.skills[index] |= LUMBER_TIMBERYARD;
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent, applied: [index], rejected };
  }

  if (command.type === "gift") {
    const index = command.index;
    const level = city.levels[index];
    if (city.zones[index] !== Zone.Residential || level <= 0) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    if ((city.skills[index] & 4) !== 0) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    }
    const hasSchool = city.services.some((kind) => kind === ServiceKind.School);
    const hasUniversity = city.services.some((kind) => kind === ServiceKind.University);
    if (!hasSchool || !hasUniversity) {
      return { ok: false, reason: "no_university", spent: 0, applied, rejected: [index] };
    }
    const cost = 1800 + level * 500;
    if (!pay(cost)) return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    city.skills[index] = 2 | 4;
    city.funds -= spent;
    city.revision += 1;
    return { ok: true, spent, applied: [index], rejected };
  }

  if (command.type === "trade") {
    return applyHubTrade(city, command.index, command.deal);
  }

  if (command.type === "zoo") return applyZoo(city, command.zoo);
  if (command.type === "move") return applyMove(city, command.from, command.to);
  if (command.type === "wildlife") {
    return applyWildlifeCommand(city, command);
  }

  if (command.type === "sea") {
    ensureProgress(city);
    return applySea(city, command.sea);
  }
  if (command.type === "power") {
    const reason = applyPower(city, command);
    if (reason) return { ok: false, reason, spent: 0, applied, rejected };
    city.revision += 1;
    return { ok: true, spent: 0, applied, rejected };
  }
  if (command.type === "tourism") {
    ensureProgress(city);
    return applyTourismCommand(city, command);
  }
  if (command.type === "logistics") {
    ensureProgress(city);
    return applyLogisticsCommand(city, command.index, command.action);
  }
  if (command.type === "construction") {
    ensureProgress(city);
    return applyConstructionCommand(city, command.index, command.action);
  }
  if (command.type === "houseUpgrade") {
    ensureProgress(city);
    return applyHouseUpgradeCommand(city, command.index, command.upgrade);
  }
  if (command.type === "order") {
    return applyOrder(city, command.slot, command.id, command.action);
  }

  if (command.type === "choose") {
    const open = city.progress?.event;
    if (!open || open.id !== command.event) return { ok: false, reason: "no_event", spent: 0, applied, rejected };
    return chooseEvent(city, command.option);
  }

  if (command.type === "fest") return applyFest(city, command.kind, command.x, command.z);
  if (command.type === "festEnd") return closeFest(city, command.id);
  if (command.type === "call") return applyCall(city, command.call);

  if (command.type === "relaxed") {
    if (command.on) city.relaxed = true;
    else delete city.relaxed;
    city.revision += 1;
    return { ok: true, spent: 0, applied, rejected };
  }

  if (command.type === "hire") {
    const { workplace, home, slot } = command;
    const openings = jobOpenings(city, workplace);
    const worker = listAdults(city, home).find((adult) => adult.slot === slot);
    if (!worker || worker.workplace !== null || openings <= 0) {
      return { ok: false, reason: "rejected", spent: 0, applied, rejected: [workplace] };
    }
    city.posts[home * POST_SLOTS + slot] = workplace + 1;
    city.revision += 1;
    if (isTourism(city, workplace)) {
      ensureProgress(city);
      onTourismHired(city, home, slot);
    }
    return { ok: true, spent: 0, applied: [workplace, home], rejected };
  }

  if (command.type === "staff") {
    const hired = fillJobs(city, command.workplace);
    if (hired.length === 0) return { ok: false, reason: "no_staff", spent: 0, applied, rejected };
    if (command.workplace >= 0 && isTourism(city, command.workplace)) {
      ensureProgress(city);
      for (const person of hired) onTourismHired(city, person.home, person.slot);
    }
    city.revision += 1;
    // One entry per hired person (their workplace), so views can say how many started.
    return { ok: true, spent: 0, applied: hired.map((person) => person.workplace), rejected };
  }

  if (command.type === "train") {
    const { lines, ...result } = applyTrain(city, command.id, command.line, city.progress?.trains ?? []);
    if (!lines) return result;
    const progress = ensureProgress(city);
    if (lines.length > 0) progress.trains = lines;
    else delete progress.trains;
    return result;
  }

  if (command.type === "place") {
    const list = changePlaces(city.progress?.places ?? [], command.id, command.place);
    if (!list) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    const progress = ensureProgress(city);
    if (list.length > 0) progress.places = list;
    else delete progress.places;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "home") {
    const { home, place } = command;
    const before = city.progress?.homes?.find((entry) => entry.owner === home.owner && entry.kind === home.kind)?.cell ?? -1;
    const look = city.progress?.looks?.[before] ?? null;
    const homes = city.progress?.homes ?? [];
    const old = homes.find((entry) => entry.owner === command.owner && entry.kind === home.kind);
    const no: ApplyResult = { ok: false, reason: "rejected", spent: 0, applied: [], rejected: home.cell >= 0 ? [home.cell] : [] };
    if (home.owner !== command.owner || (!place && !old)) return no;
    const stood = old && homeStands(city, old) ? old.cell : -1;
    const cell = place ? home.cell : old!.cell;
    if (place && cell >= 0 && cell !== stood && !canPlace(city, cell, "service", { kind: ownService(home.kind) })) return no;
    const list = changeHomes(homes, { ...home, cell });
    if (!list) return no;
    if (place && cell !== stood) {
      if (stood >= 0) {
        city.services[stood] = ServiceKind.None;
        city.budget[stood] = 100;
        clearBuildingRot(city, stood);
        applied.push(stood);
      }
      if (cell >= 0 && look) setLook(city, cell, look);
      if (cell >= 0) {
        city.services[cell] = ownService(home.kind);
        city.budget[cell] = 100;
        city.skills[cell] = 0;
        applied.push(cell);
      }
    }
    if (place && cell >= 0 && command.rot !== undefined) setBuildingRot(city, cell, command.rot);
    ensureProgress(city).homes = list;
    city.revision += 1;
    return { ok: true, spent: 0, applied, rejected: [] };
  }

  if (command.type === "wed") return marry(city, command.pair, command.x, command.z);
  if (command.type === "part") return part(city, command.who);
  if (command.type === "bond") {
    const { bond } = command;
    const roomy = bond.lives < 0 || (city.progress?.homes ?? []).some((home) => home.owner === bond.owner && home.kind === bond.lives);
    const list = roomy ? changeBonds(city.progress?.bonds ?? [], bond) : null;
    if (!list) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    ensureProgress(city).bonds = list;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "stormDamage") return applyStormDamageChanges(city, command.changes);

  if (command.type === "hunting") {
    if (command.op === "buy") {
      const next = applyHuntingBuy(city.progress?.hunting, command.gear);
      if (!next) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
      ensureProgress(city).hunting = next;
      return { ok: true, spent: 0, applied: [], rejected: [] };
    }
    if (command.op === "equip") {
      const next = applyHuntingEquip(city.progress?.hunting, command.gear);
      if (!next) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
      ensureProgress(city).hunting = next;
      return { ok: true, spent: 0, applied: [], rejected: [] };
    }
    if (command.op === "catch") {
      const next = applyHuntingCatch(city.progress?.hunting, command.kind, command.kg, command.cm, command.points, command.stock, city.tick);
      if (!next) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
      ensureProgress(city).hunting = next;
      if (city.services.includes(ServiceKind.Butcher)) {
        const meatFood = Math.max(1, Math.min(8, Math.round(command.kg / 22)));
        city.food = Math.min(120, city.food + meatFood);
      }
      return { ok: true, spent: 0, applied: [], rejected: [] };
    }
    return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "roadStyle") {
    const { next, changed } = changeRoadStyles(city, command.cells, command.style);
    if (changed.length === 0) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    const progress = ensureProgress(city);
    if (next) progress.roads = next;
    else delete progress.roads;
    city.revision += 1;
    return { ok: true, spent: 0, applied: changed, rejected: [] };
  }
  if (command.type === "craft") {
    if (!applyCraft(ensureProgress(city), command.id)) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }
  if (command.type === "barter") {
    ensureProgress(city);
    if (!applyBarter(city, command.day, command.deal)) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }
  if (command.type === "fishing") {
    if (command.op === "buy") {
      const next = applyFishingBuy(city.progress?.fishing, command.bait);
      if (!next) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
      ensureProgress(city).fishing = next;
      city.revision += 1;
      return { ok: true, spent: 0, applied: [], rejected: [] };
    }
    const res = applyFishingCatch(city.progress?.fishing, command.species, command.cm, command.kg, command.bait, city.tick);
    if (!res) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    ensureProgress(city).fishing = res.state;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "stamp") {
    const passes = stampPass(city.progress?.passes ?? [], command.who, command.id);
    if (!passes) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    ensureProgress(city).passes = passes;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "fuel") {
    if (command.act !== "gift") {
      const cost = fuelCost(city, command.act, command.cell, command.litres);
      city.funds -= cost;
      if (cost > 0) city.revision += 1;
      return { ok: true, spent: cost, applied: [], rejected: [] };
    }
    if (city.progress?.gasGift) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    const cell = city.services.includes(ServiceKind.GasStation) ? -2 : giftSpot(city);
    if (cell === -1) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    ensureProgress(city).gasGift = 1;
    city.revision += 1;
    if (cell < 0) return { ok: true, spent: 0, applied: [], rejected: [] };
    city.services[cell] = ServiceKind.GasStation;
    releaseWork(city, cell);
    city.budget[cell] = 100;
    city.skills[cell] = 0;
    clearBuildingRot(city, cell);
    return { ok: true, spent: 0, applied: [cell], rejected: [] };
  }

  if (command.type === "flag") {
    const progress = ensureProgress(city);
    if (command.art) progress.flag = command.art;
    else delete progress.flag;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "tag") {
    const tags = city.progress?.tags ?? [];
    if ("drop" in command) {
      if (!tags.some((tag) => tag.id === command.drop)) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
      setTags(city, tags.filter((tag) => tag.id !== command.drop));
    } else {
      const { cell } = command.tag;
      if (cell >= city.roads.length || (city.services[cell] === ServiceKind.None && city.levels[cell] === 0)) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [cell] };
      setTags(city, addTag(tags, command.tag));
    }
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "look") {
    const cells = uniqueCells(command.cells).filter((cell) => canLook(city, cell));
    if (cells.length === 0) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: command.cells };
    for (const cell of cells) setLook(city, cell, command.look);
    city.revision += 1;
    return { ok: true, spent: 0, applied: cells, rejected: [] };
  }

  if (command.type === "route") {
    const list = changeRoutes(city.progress?.routes ?? [], command.id, command.route, (x, z, room) => waterAround(city, x, z, room));
    if (!list) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    // A cable park costs like a ski lift, later only what is added; a boat route is free
    const before = city.progress?.routes?.find((entry) => entry.id === command.id);
    const cost = command.route?.cable ? Math.max(0, cableCost(command.route.points) - (before?.cable ? cableCost(before.points) : 0)) : 0;
    if (city.funds < cost) return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [] };
    city.funds -= cost;
    const progress = ensureProgress(city);
    if (list.length > 0) progress.routes = list;
    else delete progress.routes;
    city.revision += 1;
    return { ok: true, spent: cost, applied: [], rejected: [] };
  }

  if (command.type === "customRail") {
    const list = changeCustomRails(city.progress?.customRails ?? [], command.id, command.rail);
    if (!list) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    const progress = ensureProgress(city);
    if (list.length > 0) progress.customRails = list;
    else delete progress.customRails;
    city.revision += 1;
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }

  if (command.type === "fence") {
    const { next, spent: price, changed } = changeFences(city, command.set);
    if (changed === 0) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
    if (price > 0 && !pay(price)) return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [] };
    if (price < 0) city.funds -= price;
    city.funds -= spent;
    const progress = ensureProgress(city);
    if (next) progress.fences = next;
    else delete progress.fences;
    city.revision += 1;
    return { ok: true, spent, applied: [], rejected: [] };
  }

  if (command.type === "strip") {
    // 0.135: one combined utility line; stripping either old layer removes it for both.
    for (const index of uniqueCells(command.cells)) {
      if (!isLine(city, index) && !isPipe(city, index)) {
        rejected.push(index);
        reason ??= "rejected";
        continue;
      }
      city.funds += 5;
      city.lines[index] = 0;
      city.pipes[index] = 0;
      applied.push(index);
    }
    if (applied.length === 0) return { ok: false, reason: reason ?? "rejected", spent: 0, applied, rejected };
    recomputeAround(city, city.lines, applied);
    recomputeAround(city, city.pipes, applied);
    city.revision += 1;
    return { ok: true, spent: 0, applied, rejected };
  }

  if (command.type === "service" && command.cells && command.cells.length > 0) {
    // Lamps, parks and small green things, many at once: every square on its own
    const { cells, ...one } = command;
    for (const index of isSpread(command.kind) ? uniqueCells(cells) : []) {
      const each = carryOut(city, { ...one, index });
      spent += each.spent;
      applied.push(...each.applied);
      rejected.push(...each.rejected);
      if (!each.ok) reason = each.reason;
    }
    return { ok: applied.length > 0, ...(applied.length > 0 ? {} : { reason }), spent, applied, rejected };
  }

  if (command.type === "service") {
    const index = command.kind === ServiceKind.Harbor ? resolveHarborCell(city, command.index) : command.index;
    if (isOwnHome(command.kind)) return { ok: false, reason: "rejected", spent: 0, applied, rejected: [index] };
    if (!canPlace(city, index, "service", { kind: command.kind, summitCell: command.summitCell })) {
      const liftBlocked =
        command.kind === ServiceKind.SkiLift &&
        !isWater(city, index) &&
        !isBeach(city, index) &&
        !isRoad(city, index) &&
        city.services[index] === ServiceKind.None &&
        city.levels[index] === 0 &&
        city.zones[index] === Zone.None
          ? (typeof command.summitCell === "number"
              ? validateSkiLiftSpan(city, index, command.summitCell).reason
              : skiLiftPlacementBlockReason(city, index))
          : null;
      return { ok: false, reason: liftBlocked ? "not_mountain" : "rejected", spent: 0, applied, rejected: [command.index] };
    }
    const woodNeed = serviceInfo(command.kind)?.woodCost ?? 0;
    if (woodNeed > 0 && (city.wood ?? 0) < woodNeed) {
      return { ok: false, reason: "wood", spent: 0, applied, rejected: [index] };
    }
    if (!pay(command.kind === ServiceKind.SkiLift ? (LIFT_MODELS[command.liftModel ?? 0] ?? LIFT_MODELS[0]!).cost : costOf("service", command.kind))) {
      return { ok: false, reason: "funds", spent: 0, applied, rejected: [index] };
    }
    if (woodNeed > 0) city.wood = Math.max(0, (city.wood ?? 0) - woodNeed);
    if (command.kind === ServiceKind.Tierpark) {
      const lot = stampTierpark(city, index);
      city.funds -= spent;
      city.revision += 1;
      return { ok: true, spent, applied: lot, rejected };
    }
    if (command.kind === ServiceKind.Airport) {
      const lot = stampAirport(city, index);
      city.funds -= spent;
      city.revision += 1;
      return { ok: true, spent, applied: lot, rejected };
    }
    if (command.kind === ServiceKind.Seaworld) {
      const lot = stampSeaworld(city, index);
      city.funds -= spent;
      city.revision += 1;
      return { ok: true, spent, applied: lot, rejected };
    }
    if (command.kind === ServiceKind.Skatepark) {
      const lot = stampSkatepark(city, index);
      city.funds -= spent;
      city.revision += 1;
      return { ok: true, spent, applied: lot, rejected };
    }
    const keepLinks = command.kind === ServiceKind.Lamp;
    city.services[index] = command.kind;
    if (!keepLinks) {
      if (city.zones[index] === Zone.Mine) clearMineExplore(city, index);
      city.zones[index] = Zone.None;
      city.levels[index] = 0;
      city.roads[index] = 0;
      if (command.kind === ServiceKind.Harbor) {
        city.lines[index] = 0;
        city.pipes[index] = 0;
      }
      releaseWork(city, index);
      recomputeAround(city, city.roads, [index]);
      recomputeAround(city, city.lines, [index]);
      recomputeAround(city, city.pipes, [index]);
    } else {
      city.zones[index] = Zone.None;
      city.levels[index] = 0;
    }
    city.budget[index] = 100;
    city.skills[index] = 0;
    if (typeof command.rot === "number" && canRotateCityCell(city, index)) setBuildingRot(city, index, command.rot);
    else clearBuildingRot(city, index);
    if (isFunparkService(command.kind)) setFunparkTune(city, index, command.tune ?? null);
    city.funds -= spent;
    city.revision += 1;
    if (command.kind === ServiceKind.Tourism) ensureProgress(city);
    if (command.kind === ServiceKind.Logistics) {
      ensureProgress(city);
      registerLogisticsDepot(city, index);
    }
    if (command.kind === ServiceKind.Construction) {
      ensureProgress(city);
      registerConstructionCompany(city, index);
    }
    if (command.kind === ServiceKind.SkiLift && typeof command.summitCell === "number") {
      const prog = ensureProgress(city);
      (prog.skiLifts ??= {})[index] = { summitCell: command.summitCell, ...(command.liftModel ? { model: command.liftModel } : {}), ...(command.branch ? { branch: true } : {}) };
      // The mark only stays when there really is an intermediate station beside it
      if (command.branch && !liftJoint(city, index)) delete prog.skiLifts[index]!.branch;
    }
    return { ok: true, spent, applied: [index], rejected };
  }

  if (command.type === "terraform") {
    const res = applyTerrainBrush(city, {
      tx: command.tx,
      tz: command.tz,
      radius: command.radius,
      mode: command.mode,
      strength: command.strength,
      targetY: command.targetY,
      material: command.material,
    });
    if (res.changed) city.revision += 1;
    return { ok: res.changed, spent: 0, applied: res.changedChunks, rejected: [] };
  }

  const cells = uniqueCells(command.cells);
  if (cells.length === 0) return { ok: false, reason: "empty", spent: 0, applied, rejected };

  for (const index of cells) {
    if (command.type === "bulldoze") {
      // The large Erlebnispark goes as one piece: any of its nine cells removes the whole lot.
      const anchor = tierparkAnchorOf(city, index);
      if (anchor >= 0 && isBigTierpark(city, anchor)) {
        city.funds += Math.floor((serviceInfo(ServiceKind.Tierpark)?.cost ?? 0) / 5);
        const woodBack = woodRefundForService(ServiceKind.Tierpark);
        if (woodBack > 0) city.wood = Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + woodBack);
        for (const cell of tierparkCells(city, anchor)!) {
          city.services[cell] = ServiceKind.None;
          city.budget[cell] = 100;
          city.skills[cell] = 0;
          applied.push(cell);
        }
        continue;
      }
      const skate = skateparkAnchorOf(city, index);
      if (skate >= 0) {
        city.funds += Math.floor((serviceInfo(ServiceKind.Skatepark)?.cost ?? 0) / 5);
        for (const cell of skateparkCells(city, skate) ?? [skate]) {
          if (city.services[cell] !== ServiceKind.Skatepark && city.services[cell] !== ServiceKind.SkateparkPart) continue;
          city.services[cell] = ServiceKind.None;
          city.budget[cell] = 100;
          city.skills[cell] = 0;
          applied.push(cell);
        }
        const parks = city.progress?.skateparks;
        if (parks) {
          delete parks[skate];
          if (Object.keys(parks).length === 0) delete city.progress!.skateparks;
        }
        continue;
      }
      const world = seaworldAnchorOf(city, index);
      if (world >= 0) {
        // The fish wait for the next one
        city.funds += Math.floor((serviceInfo(ServiceKind.Seaworld)?.cost ?? 0) / 5);
        for (const cell of tierparkCells(city, world) ?? [world]) {
          if (city.services[cell] !== ServiceKind.Seaworld && city.services[cell] !== ServiceKind.SeaworldPart) continue;
          city.services[cell] = ServiceKind.None;
          city.budget[cell] = 100;
          city.skills[cell] = 0;
          applied.push(cell);
        }
        continue;
      }
      const airAnchor = airportAnchorOf(city, index);
      if (airAnchor >= 0 && isBigAirport(city, airAnchor)) {
        releaseWork(city, airAnchor);
        city.funds += Math.floor((serviceInfo(ServiceKind.Airport)?.cost ?? 0) / 5);
        const woodBack = woodRefundForService(ServiceKind.Airport);
        if (woodBack > 0) city.wood = Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + woodBack);
        for (const cell of airportCells(city, airAnchor)!) {
          city.services[cell] = ServiceKind.None;
          city.budget[cell] = 100;
          city.skills[cell] = 0;
          applied.push(cell);
        }
        continue;
      }
    }
    const extra =
      command.type === "zone" ? { zone: command.zone }
      : command.type === "sculpt" ? { mode: command.mode }
      : undefined;
    if (!canPlace(city, index, command.type, extra)) {
      rejected.push(index);
      reason ??= "rejected";
      continue;
    }
    const cost =
      command.type === "build" ? (buildingInfo(command.kind)?.cost ?? 0)
      : command.type === "road" ? roadCellCost(city, index)
      : command.type === "dirt" ? COST.dirt
      : command.type === "avenue" ? avenueCellCost(city, index)
      : command.type === "sculpt" ? costOf("sculpt", undefined, command.mode)
      : costOf(command.type);
    const buildWood = command.type === "build" ? (buildingInfo(command.kind)?.woodCost ?? 0) : 0;
    if (buildWood > 0 && (city.wood ?? 0) < buildWood) {
      rejected.push(index);
      reason ??= "wood";
      continue;
    }
    if (cost > 0 && !pay(cost)) {
      rejected.push(index);
      continue;
    }
    if (buildWood > 0) city.wood = Math.max(0, (city.wood ?? 0) - buildWood);
    if (command.type === "avenue") {
      city.roads[index] = ROAD_FLAG | AVENUE_FLAG | (isWater(city, index) ? BRIDGE_FLAG : 0);
      city.lines[index] = ROAD_FLAG;
      city.pipes[index] = ROAD_FLAG;
      city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
    } else if (command.type === "dirt") {
      releaseWork(city, index);
      city.roads[index] = ROAD_FLAG | DIRT_FLAG;
      city.zones[index] = Zone.None;
      city.levels[index] = 0;
      city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
    } else if (command.type === "road" || command.type === "bridge") {
      releaseWork(city, index);
      const bridge = command.type === "bridge" || isWater(city, index);
      city.roads[index] = bridge ? ROAD_FLAG | BRIDGE_FLAG : ROAD_FLAG;
      city.zones[index] = Zone.None;
      city.levels[index] = 0;
      city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
    } else if (command.type === "build") {
      const info = buildingInfo(command.kind);
      if (!info) {
        rejected.push(index);
        reason ??= "rejected";
        continue;
      }
      releaseWork(city, index);
      city.zones[index] = info.zone;
      city.levels[index] = info.level;
      city.budget[index] = 100;
      city.skills[index] = 0;
      if (typeof command.rot === "number") setBuildingRot(city, index, command.rot);
      else clearBuildingRot(city, index);
      const demand =
        info.zone === Zone.Residential ? city.demand.residential
        : info.zone === Zone.Commercial ? city.demand.commercial
        : info.zone === Zone.Industrial ? city.demand.industrial
        : 0;
      bonus += demandRebate(demand, info.cost);
    } else if (command.type === "fill") {
      city.terrain[index] = 0;
      city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED | SCULPT_RECLAIMED;
    } else if (command.type === "sculpt") {
      const current = city.sculpt[index] ?? 0;
      if (command.mode === "flat") {
        city.sculpt[index] = current | SCULPT_FLAT;
      } else {
        const next = Math.min(SCULPT_RAISE_MAX, sculptRaise(current) + 1);
        city.sculpt[index] = (current & ~0b1110) | (next << SCULPT_RAISE_SHIFT) | SCULPT_FLAT;
      }
    } else if (command.type === "line" || command.type === "pipe") {
      // Combined "Versorgungsleitung" (old "pipe" commands from older clients build the same line).
      city.lines[index] = ROAD_FLAG;
      city.pipes[index] = ROAD_FLAG;
    } else if (command.type === "zone") {
      releaseWork(city, index);
      city.zones[index] = command.zone;
      city.levels[index] = 0;
      city.budget[index] = 100;
      city.skills[index] = 0;
      clearBuildingRot(city, index);
    } else {
      if (city.services[index] === ServiceKind.Logistics) removeLogisticsDepot(city, index);
      if (city.services[index] === ServiceKind.Construction) removeConstructionCompany(city, index);
      if (city.zones[index] === Zone.Residential) removeHouseUpgrades(city, index);
      releaseWork(city, index);
      const lampOnly =
        city.services[index] === ServiceKind.Lamp &&
        city.levels[index] === 0 &&
        city.zones[index] === Zone.None;
      const onLine =
        !isRoad(city, index) &&
        (isLine(city, index) || isPipe(city, index)) &&
        (city.zones[index] !== Zone.None || city.levels[index] > 0 || city.services[index] !== ServiceKind.None);
      const hasPlayerStructure =
        isRoad(city, index) ||
        isLine(city, index) ||
        isPipe(city, index) ||
        city.zones[index] !== Zone.None ||
        city.levels[index] > 0 ||
        city.services[index] !== ServiceKind.None;
      if (!hasPlayerStructure) {
        // 0.175: Bulldoze natural wooden shoreline piers and rustic wooden footbridges cleanly.
        const rustic = hasRusticBridgeAt(city, index);
        if (rustic) {
          city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
          if (rustic.otherIndex !== undefined) {
            city.sculpt[rustic.otherIndex] = (city.sculpt[rustic.otherIndex] ?? 0) | SCULPT_CLEARED;
          }
        }
        const pier = hasShorePierAt(city, index);
        if (pier) {
          city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
          city.sculpt[pier.waterIndex] = (city.sculpt[pier.waterIndex] ?? 0) | SCULPT_CLEARED;
        }
        const anchor = shorePierOverWater(city, index);
        if (anchor !== null) {
          city.sculpt[anchor] = (city.sculpt[anchor] ?? 0) | SCULPT_CLEARED;
          city.sculpt[index] = (city.sculpt[index] ?? 0) | SCULPT_CLEARED;
        }
      } else if (lampOnly) {
        // Peel the lamp first; keep the road/line/pipe under it for a second click.
        city.funds += Math.floor((serviceInfo(ServiceKind.Lamp)?.cost ?? 0) / 5);
        city.services[index] = ServiceKind.None;
        city.budget[index] = 100;
        city.skills[index] = 0;
      } else {
        if (isAvenue(city, index)) city.funds += Math.floor((COST.avenue + (isBridge(city, index) ? COST.bridge - COST.road : 0)) / 3);
        else if (isDirt(city, index)) city.funds += Math.floor(COST.dirt / 3);
        else if (isBridge(city, index)) city.funds += Math.floor(COST.bridge / 3);
        else if (isRoad(city, index)) city.funds += Math.floor(COST.road / 3);
        else if (!onLine && (isLine(city, index) || isPipe(city, index))) city.funds += 5;
        else if (city.services[index] !== ServiceKind.None) {
          city.funds += Math.floor((serviceInfo(city.services[index])?.cost ?? 0) / 5);
          const woodBack = woodRefundForService(city.services[index]);
          if (woodBack > 0) city.wood = Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + woodBack);
        } else if (city.levels[index] > 0) {
          city.funds += refundForLevel(city.zones[index], city.levels[index]);
          const woodBack = woodRefundForLevel(city.zones[index], city.levels[index]);
          if (woodBack > 0) city.wood = Math.min(WOOD_STOCK_MAX, (city.wood ?? 0) + woodBack);
        }
        city.roads[index] = 0;
        // Peel the building first; the line below it stays for a second click
        if (!onLine) {
          city.lines[index] = 0;
          city.pipes[index] = 0;
        }
        city.zones[index] = Zone.None;
        city.levels[index] = 0;
        city.services[index] = ServiceKind.None;
        city.budget[index] = 100;
        city.skills[index] = 0;
        clearBuildingRot(city, index);
      }
    }
    applied.push(index);
  }

  if (applied.length === 0) return { ok: false, reason: reason ?? "rejected", spent: 0, applied, rejected };
  if (command.type === "fill") ensureBeaches(city);
  if (command.type === "road" || command.type === "dirt" || command.type === "avenue" || command.type === "bridge" || command.type === "bulldoze") recomputeAround(city, city.roads, cells);
  if (command.type === "line" || command.type === "avenue" || command.type === "pipe" || command.type === "bulldoze" || command.type === "build" || command.type === "zone") {
    recomputeAround(city, city.lines, cells);
    recomputeAround(city, city.pipes, cells);
  }
  city.funds -= spent;
  if (bonus > 0) city.funds = Math.min(50_000_000, city.funds + bonus);
  city.revision += 1;
  return { ok: true, reason: rejected.length > 0 ? reason : undefined, spent, applied, rejected, bonus };
}

/** The building of a player's home, and whether it is there. */
export const ownService = (kind: number): ServiceId => (ServiceKind.OwnBungalow + kind) as ServiceId;
export const homeStands = (city: CityState, home: { cell: number; kind: number }): boolean => home.cell >= 0 && city.services[home.cell] === ownService(home.kind);
