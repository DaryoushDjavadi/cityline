import { seasonOf, snowSeasonOf } from "./season.ts";
import { cellsWith } from "./cells.ts";
import { cellIndex, CELL_SIZE, COST, cellCoords, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { climateAt, type WeatherKind } from "./climate.ts";
import { cityBuildingRot, cityRotYaw } from "./city.ts";
import { sampleLiveTerrainHeight, subGridCols, TERRAIN_DELTA_STEP, TERRAIN_SUB_DIV, TERRAIN_WATER_LEVEL } from "./terraforming.ts";
import { pisteNear, pistePoint, runPath, RUN_HALF, RUN_MAX_POINTS, type RunPath, type RunPoints } from "./piste.ts";
import { cellFlattened, snowLineOf } from "./terrain.ts";
import { ServiceKind, type CityState } from "./types.ts";

/** Default snow depth (0–100 cm / %) for fresh or legacy cities. */
export const DEFAULT_SNOW_DEPTH = 68;

/** Snow cannon effective boost radius in world units (~5.2 tiles / 52 m — covers a realistic strip of piste nearby). */
export const SNOW_CANNON_RADIUS_WORLD = 5.2 * CELL_SIZE;

/** Snow cannon mode encoded in city.budget[cell] (50 = off, 100/0 = auto, 150 = on). */
export type SnowCannonMode = "off" | "auto" | "on";

export function isSkiService(kind: number): boolean {
  return (
    kind === ServiceKind.SkiLift ||
    kind === ServiceKind.SkiLodge ||
    kind === ServiceKind.SkiRental ||
    kind === ServiceKind.SnowCannon ||
    kind === ServiceKind.FunparkKicker ||
    kind === ServiceKind.FunparkRail ||
    kind === ServiceKind.FunparkBox ||
    kind === ServiceKind.FunparkPipe
  );
}

export function isFunparkService(kind: number): boolean {
  return (
    kind === ServiceKind.FunparkKicker ||
    kind === ServiceKind.FunparkRail ||
    kind === ServiceKind.FunparkBox ||
    kind === ServiceKind.FunparkPipe
  );
}

export function isSkiSlopeDecor(kind: number): boolean {
  return kind === ServiceKind.SnowCannon || isFunparkService(kind);
}

export function isSkiEntryService(kind: number): boolean {
  return kind === ServiceKind.SkiLift || kind === ServiceKind.SkiLodge || kind === ServiceKind.SkiRental;
}

export function isAboveSnowLine(city: CityState, worldY: number): boolean {
  return worldY >= snowLineOf(city.gen);
}

/** Current city-wide mountain snow depth (0–100). Backwards-compatible with old saves. */
export function citySnowDepth(city: CityState): number {
  const v = city.snowDepth;
  if (typeof v !== "number" || !Number.isFinite(v)) return DEFAULT_SNOW_DEPTH;
  return Math.max(0, Math.min(100, v));
}

export function snowCannonModeFromBudget(rawBudget: number): SnowCannonMode {
  if (rawBudget >= 50 && rawBudget <= 65) return "off";
  if (rawBudget >= 135) return "on";
  return "auto";
}

export function snowCannonBudgetForMode(mode: SnowCannonMode): number {
  if (mode === "off") return 50;
  if (mode === "on") return 150;
  return 100;
}

export function snowCannonMode(city: CityState, cell: number): SnowCannonMode {
  return snowCannonModeFromBudget(city.budget[cell] ?? 0);
}

export function snowCannonModeLabel(mode: SnowCannonMode): string {
  if (mode === "off") return "Aus";
  if (mode === "on") return "Ein";
  return "Auto (bei Schneemangel)";
}

/** Whether a placed SnowCannon is actively blasting snow right now. */
export function isSnowCannonActive(city: CityState, cell: number): boolean {
  if (city.services[cell] !== ServiceKind.SnowCannon) return false;
  const mode = snowCannonMode(city, cell);
  if (mode === "off") return false;
  if (mode === "on") return true;
  // Auto mode activates whenever global snow depth is below 78% OR the cannon sits near/below the snowline (valley snowmaking!)
  if (citySnowDepth(city) < 78) return true;
  const { x, y: cy } = cellCoords(city, cell);
  const spot = cellToWorld(city, x, cy);
  const elev = sampleLiveTerrainHeight(city, spot.x, spot.z);
  return elev < snowLineOf(city.gen) + 3.0;
}

export function countActiveSnowCannons(city: CityState): number {
  let active = 0;
  for (const i of cellsWith(city.services, ServiceKind.SnowCannon)) {
    if (isSnowCannonActive(city, i)) {
      active += 1;
    }
  }
  return active;
}

/** Compact signature of all active snow cannons (positions + orientation) so terrain & poles refresh immediately. */
export function activeSnowCannonSignature(city: CityState): string {
  const parts: string[] = [];
  for (const i of cellsWith(city.services, ServiceKind.SnowCannon)) {
    if (isSnowCannonActive(city, i)) {
      parts.push(i + ":" + (cityBuildingRot(city, i) ?? 0));
    }
  }
  return parts.join(",");
}

export interface SnowCannonSpray {
  aimX: number;
  aimZ: number;
}

/**
 * Spray centres of all running snow cannons. Scans the whole map, so collect it ONCE before sampling many points
 * (a rebuild samples ten thousands of points; scanning 16384 cells for each of them froze the game for seconds).
 */
export function activeSnowCannonSprays(city: CityState): SnowCannonSpray[] {
  const out: SnowCannonSpray[] = [];
  for (const i of cellsWith(city.services, ServiceKind.SnowCannon)) {
    if (!isSnowCannonActive(city, i)) continue;
    const { x, y } = cellCoords(city, i);
    const spot = cellToWorld(city, x, y);
    const rot = cityBuildingRot(city, i);
    const yaw = rot !== null ? cityRotYaw(rot) : 0;
    // Shift spray center ~4.5m forward along the cannon barrel so it blankets the piste ahead of the gun
    out.push({ aimX: spot.x + Math.sin(yaw) * 4.5, aimZ: spot.z + Math.cos(yaw) * 4.5 });
  }
  return out;
}

/**
 * Artificial snow depth in meters (0..1.75 m) contributed by active SnowCannons at a world coordinate.
 * Each active cannon throws a directional snow blanket along its spray cone plus a strong core around the base,
 * allowing ski resorts to maintain a real rideable snow piste even in the green valley below the natural snowline.
 */
export function snowCannonBoostMetersAt(city: CityState, worldX: number, worldZ: number, sprays: readonly SnowCannonSpray[] = activeSnowCannonSprays(city)): number {
  let boost = 0;
  const rMax = SNOW_CANNON_RADIUS_WORLD;
  const r2Max = rMax * rMax;
  for (const spray of sprays) {
    const dx = worldX - spray.aimX;
    const dz = worldZ - spray.aimZ;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r2Max) continue;
    const dist = Math.sqrt(d2);
    const falloff = Math.pow(Math.max(0, 1 - dist / rMax), 1.35);
    boost += falloff * 1.45;
  }
  return Math.min(1.75, boost);
}

/**
 * Unified local snow depth in meters (0..2.5 m) at a world coordinate:
 * 1) Natural snow: 0 m well below snowLineOf, rising smoothly to ~1.8-2.3 m on high alpine peaks.
 * 2) Artificial snow: active SnowCannons add up to +1.45-1.75 m across their spray cone, even in the valley!
 */
/** How much natural snow below the snowline survives this season (summer melts it). */
export function seasonSnowKeep(city: CityState): number {
  const id = snowSeasonOf(city);
  if (id === "summer") return 0;
  if (id === "spring") return 0.45;
  if (id === "autumn") return 0.7;
  return 1;
}

/** Glacier starts this far above the snowline: snow stays there all year. */
export const GLACIER_ABOVE_SNOWLINE = 14;

export function localSnowDepthMeters(city: CityState, worldX: number, worldZ: number, worldY?: number, sprays?: readonly SnowCannonSpray[]): number {
  const y = worldY ?? sampleLiveTerrainHeight(city, worldX, worldZ);
  const baseFactor = citySnowDepth(city) / 100;
  const line = snowLineOf(city.gen);
  const keep = seasonSnowKeep(city);
  const glacier = line + GLACIER_ABOVE_SNOWLINE;

  let naturalMeters = 0;
  if (y > line - 0.5 && baseFactor > 0.04) {
    const above = Math.max(0, y - (line - 0.5));
    const elevT = Math.min(1, above / 24);
    const curved = Math.pow(elevT, 0.82);
    naturalMeters = curved * (0.65 + 1.65 * baseFactor);
  }
  // Below the snowline the season decides how much natural snow is left.
  if (y < line) naturalMeters *= keep;
  else if (keep === 0 && y < glacier) naturalMeters *= 0.45;
  if (y >= glacier) {
    const high = Math.min(1.6, 0.32 + ((y - glacier) / 18) * 1.25);
    naturalMeters = Math.max(naturalMeters, high);
  }

  let piled = piledSnowAt(city, worldX, worldZ);
  if (y < line) piled *= keep;
  else if (keep === 0 && y < glacier) piled *= 0.55;

  let cannonMeters = snowCannonBoostMetersAt(city, worldX, worldZ, sprays);
  // In summer, below the snowline, even running cannons keep only a little.
  if (keep === 0 && y < line) cannonMeters = Math.min(0.16, cannonMeters * 0.18);
  if (cannonMeters > 0.02 && y < line && keep === 0) piled = Math.max(piled, Math.min(0.12, cannonMeters));

  return Math.max(0, Math.min(2.5, naturalMeters + cannonMeters + piled));
}

/** Snow piled up for a run at this place, in metres. */
export function piledSnowAt(city: CityState, worldX: number, worldZ: number): number {
  const snow = city.terrainDeltas?.s;
  if (!snow) return 0;
  const sub = CELL_SIZE / TERRAIN_SUB_DIV;
  const fx = worldX / sub + (city.width * TERRAIN_SUB_DIV) / 2;
  const fz = worldZ / sub + (city.height * TERRAIN_SUB_DIV) / 2;
  const sx = Math.floor(fx);
  const sz = Math.floor(fz);
  const cols = subGridCols(city);
  const at = (x: number, z: number): number => {
    const q = snow[z * cols + x] ?? 0;
    // Dug in on purpose: the bottom is groomed as well
    return q < 0 ? 9 : q;
  };
  const tx = fx - sx;
  const tz = fz - sz;
  return ((at(sx, sz) * (1 - tx) + at(sx + 1, sz) * tx) * (1 - tz) + (at(sx, sz + 1) * (1 - tx) + at(sx + 1, sz + 1) * tx) * tz) * TERRAIN_DELTA_STEP;
}

/**
 * Local snow depth in cm (0..250) at a world coordinate, accounting for elevation above the snow line
 * and nearby active snow cannons boosting piste coverage.
 */
export function localSnowDepthAt(city: CityState, worldX: number, worldZ: number, worldY?: number, sprays?: readonly SnowCannonSpray[]): number {
  return localSnowDepthMeters(city, worldX, worldZ, worldY, sprays) * 100;
}

/** Gentle visual snow mound thickening (0..0.34 m) where snow cannons visibly raise the snow blanket. */
export function snowVisualLiftAt(city: CityState, worldX: number, worldZ: number, sprays?: readonly SnowCannonSpray[]): number {
  const cannonM = snowCannonBoostMetersAt(city, worldX, worldZ, sprays);
  if (cannonM <= 0.02) return 0;
  // Roads and building plots are cleared: snow piled up there would swallow the asphalt
  const cx = worldX / CELL_SIZE + city.width / 2;
  const cy = worldZ / CELL_SIZE + city.height / 2;
  for (let y = Math.ceil(cy - 1.01); y <= cy + 0.01; y += 1)
    for (let x = Math.ceil(cx - 1.01); x <= cx + 0.01; x += 1)
      if (inBounds(city, x, y) && cellFlattened(city, y * city.width + x)) return 0;
  return Math.min(0.34, cannonM * 0.24);
}

/** Format snow depth cleanly in German ("0 cm", "45 cm", "1,35 m"). */
export function formatSnowDepth(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0.025) return "0 cm";
  if (meters < 1.0) return String(Math.round(meters * 100)) + " cm";
  return meters.toFixed(2).replace(".", ",") + " m";
}

/**
 * Advance dynamic snow depth once per simulation tick:
 * - Precipitation ("rain" in valley = snow above snow line) accumulates snow.
 * - Sunny/warm weather slowly melts snow.
 * - Active snow cannons boost snow depth so pistes stay skiable during dry spells.
 */
export function stepSnowDepth(city: CityState, weatherOverride?: WeatherKind): number {
  const climate = climateAt(city.tick, seasonOf(city).id);
  const weather = weatherOverride ?? climate.weather;
  let depth = citySnowDepth(city);

  if (weather === "rain") {
    depth += 0.55;
  } else if (weather === "cloud") {
    depth += climate.tempC <= 14 ? 0.08 : -0.04;
  } else {
    // Clear sky: melts slowly when warm
    const melt = climate.tempC >= 24 ? 0.24 : climate.tempC >= 16 ? 0.14 : climate.tempC >= 8 ? 0.06 : 0;
    depth -= melt;
  }

  const activeCannons = countActiveSnowCannons(city);
  if (activeCannons > 0) {
    depth += Math.min(1.6, activeCannons * 0.42);
  }

  const clamped = Math.max(0, Math.min(100, Math.round(depth * 10) / 10));
  city.snowDepth = clamped;
  return clamped;
}

/** Less snow than this and skis scrape over grass. */
const TRACK_SNOW = 0.05;

/** Can guests be pulled up here? A Schlepplift drags them over the ground, so its whole track needs snow. Other lifts always run. */
export function liftTrackOpen(city: CityState, cell: number, route: Pick<SkiRunRoute, "valley" | "summit" | "nodes"> = computeSkiRunRoute(city, cell)): boolean {
  if (liftModelOf(city, cell).id !== LIFT_DRAG) return true;
  const sprays = activeSnowCannonSprays(city);
  const ends = [route.valley, route.summit];
  let bare = 0;
  for (const seg of liftLineSegments(route)) {
    const length = Math.hypot(seg.x1 - seg.x0, seg.z1 - seg.z0);
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i < steps; i += 1) {
      const x = seg.x0 + ((seg.x1 - seg.x0) * i) / steps;
      const z = seg.z0 + ((seg.z1 - seg.z0) * i) / steps;
      // The stations themselves are swept clean
      if (ends.some((end) => Math.hypot(end.x - x, end.z - z) < 7)) continue;
      bare = localSnowDepthMeters(city, x, z, undefined, sprays) < TRACK_SNOW ? bare + 1 : 0;
      // One thin spot is skied over, a stretch of grass is not
      if (bare >= 2) return false;
    }
  }
  return true;
}

/** Raw (pre-snow/synergy) income contribution of one ski lift, derived from model, pistes (up to 4), span, gain, mid stations & night lights. */
function skiLiftBaseIncome(city: CityState, cell: number, night: boolean): number {
  const model = liftModelOf(city, cell);
  const span = city.progress?.skiLifts?.[cell];
  const extraRuns = Math.min(3, span?.more?.length ?? 0);
  const pisteMul = 1 + extraRuns * 0.28;
  const route = computeSkiRunRoute(city, cell);
  if (!liftTrackOpen(city, cell, route)) return 0;
  const gain = Math.max(0, route.summit.y - route.valley.y);
  const sizeMul = 1 + Math.min(0.45, (route.length / 600) * 0.25 + (gain / 120) * 0.2);
  const midCount = liftMidStationCells(city, cell).length;
  const midMul = 1 + Math.min(0.24, midCount * 0.12);
  const light = night ? LIFT_LIGHTS[liftLight(city, cell) - 1] : undefined;
  const lightMul = 1 + (light?.night ?? 0);
  return model.income * pisteMul * sizeMul * midMul * lightMul;
}

/** Monthly winter tourism income of one individual ski lift (matches city budget breakdown). */
export function skiLiftIncome(city: CityState, cell: number): number {
  if (city.services[cell] !== ServiceKind.SkiLift) return 0;
  const night = climateAt(city.tick).isNight;
  const snowFactor = 0.35 + 0.65 * (citySnowDepth(city) / 100);
  let hasResort = false;
  for (let i = 0; i < city.services.length; i += 1) {
    const s = city.services[i];
    if (s === ServiceKind.SkiLodge || s === ServiceKind.SkiRental) { hasResort = true; break; }
  }
  const synergy = hasResort ? 1.2 : 1;
  return Math.round(skiLiftBaseIncome(city, cell, night) * snowFactor * synergy);
}

export interface SkiLiftRankEntry {
  cell: number;
  income: number;
  runs: number;
  rank: number;
  total: number;
  isMostPopular: boolean;
}

/** Rank all ski lifts by derived monthly income (popularity). */
export function skiLiftRanking(city: CityState): SkiLiftRankEntry[] {
  const list: Array<{ cell: number; income: number; runs: number }> = [];
  for (const cell of cellsWith(city.services, ServiceKind.SkiLift)) {
    const extra = city.progress?.skiLifts?.[cell]?.more?.length ?? 0;
    list.push({ cell, income: skiLiftIncome(city, cell), runs: 1 + extra });
  }
  list.sort((a, b) => b.income - a.income || a.cell - b.cell);
  const total = list.length;
  return list.map((item, idx) => ({
    ...item,
    rank: idx + 1,
    total,
    isMostPopular: idx === 0 && total > 0,
  }));
}

const DEFAULT_PISTE_NAMES = ["Sonnenabfahrt", "Gipfelhang", "Pulverrinne", "Talabfahrt"] as const;

/** Custom or auto-generated German name for a lift's piste. */
export function pisteName(city: CityState, liftCell: number, runIndex: number): string {
  const saved = city.progress?.skiLifts?.[liftCell]?.runNames?.[runIndex];
  if (typeof saved === "string" && saved.trim()) return saved.trim();
  return DEFAULT_PISTE_NAMES[runIndex % DEFAULT_PISTE_NAMES.length] ?? "Piste " + (runIndex + 1);
}

/** Ski piste difficulty badge derived from slope steepness. */
export function pisteDifficulty(meanSlope: number, steepest: number): { label: string; color: string; short: string } {
  if (meanSlope >= 0.34 || steepest >= 0.56) return { label: "Schwarz (Schwer)", color: "#2d323b", short: "Schwarze Abfahrt" };
  if (meanSlope >= 0.21 || steepest >= 0.38) return { label: "Rot (Mittel)", color: "#c94a3b", short: "Rote Abfahrt" };
  return { label: "Blau (Leicht)", color: "#2f78b8", short: "Blaue Abfahrt" };
}

/** Winter tourism income generated by the ski resort & Funpark, scaled by snow depth. */
export function skiResortIncome(city: CityState): number {
  let lifts = 0;
  let liftBase = 0;
  let lodges = 0;
  let rentals = 0;
  let funpark = 0;
  const night = climateAt(city.tick).isNight;
  for (let i = 0; i < city.services.length; i += 1) {
    const s = city.services[i];
    if (s === ServiceKind.SkiLift) {
      lifts += 1;
      liftBase += skiLiftBaseIncome(city, i, night);
    }
    else if (s === ServiceKind.SkiLodge) lodges += 1;
    else if (s === ServiceKind.SkiRental) rentals += 1;
    else if (isFunparkService(s)) funpark += 1;
  }
  if (lifts === 0 && lodges === 0 && rentals === 0 && funpark === 0) return 0;
  const snowFactor = 0.35 + 0.65 * (citySnowDepth(city) / 100);
  const base = liftBase + lodges * 85 + rentals * 65 + Math.min(6, funpark) * 28;
  const synergy = lifts > 0 && (lodges > 0 || rentals > 0) ? 1.2 : 1;
  return Math.round(base * snowFactor * synergy);
}

export interface LiftModel {
  id: number;
  name: string;
  note: string;
  cost: number;
  /** Speed of the rope in metres per second: how fast the ride up is. */
  speed: number;
  /** Extra winter income per lift. */
  income: number;
}

/** Lifts to choose from when building. The index is stored with the lift; lifts from older saves are 0. */
export const LIFT_MODELS: readonly LiftModel[] = [
  { id: 0, name: "Holz-Zweier", note: "gemütlich", cost: COST.skiLift, speed: 3, income: 110 },
  { id: 1, name: "Vierersessel", note: "schnell, mit Haube", cost: 9800, speed: 4, income: 150 },
  { id: 2, name: "Gondel", note: "am schnellsten", cost: 14500, speed: 5, income: 200 },
  { id: 3, name: "Schlepplift", note: "für Anfänger, selbst fahren", cost: 4200, speed: 2.6, income: 70 },
  { id: 4, name: "Pendelbahn", note: "Großkabinen, Gipfelrestaurant", cost: 24000, speed: 7, income: 320 },
];

/** Schlepplift: riders stand on the snow and are pulled up. */
export const LIFT_DRAG = 3;
/** Pendelbahn: two big cabins shuttle back and forth, the summit station has a restaurant. */
export const LIFT_TRAM = 4;

export function liftModelOf(city: CityState, cell: number): LiftModel {
  return LIFT_MODELS[city.progress?.skiLifts?.[cell]?.model ?? 0] ?? LIFT_MODELS[0]!;
}

export interface LiftLight {
  level: number;
  name: string;
  note: string;
  /** Price per 100 metres of run. */
  rate: number;
  /** Extra share of the lift's income while it is dark. */
  night: number;
}

/** Floodlight for the run beside a lift, bought stage by stage. */
export const LIFT_LIGHTS: readonly LiftLight[] = [
  { level: 1, name: "Flutlicht", note: "Masten an der ganzen Abfahrt", rate: 1600, night: 0.5 },
  { level: 2, name: "Taghell", note: "mehr Masten, helleres Licht", rate: 2400, night: 0.9 },
  { level: 3, name: "Lichtshow", note: "bunte Strahler zwischen den hellen Masten", rate: 3600, night: 1.4 },
];

export function liftLight(city: CityState, cell: number): number {
  return city.progress?.skiLifts?.[cell]?.light ?? 0;
}

/** What the lift is called: its own name, or its place in the order they stand. */
export function liftLabel(city: CityState, cell: number, own = true): string {
  const name = own ? city.progress?.skiLifts?.[cell]?.name : undefined;
  return name ?? `Lift ${Math.max(0, cellsWith(city.services, ServiceKind.SkiLift).indexOf(cell)) + 1}`;
}

/** Longer runs need more masts and cost more. */
export function liftLightCost(city: CityState, cell: number, level: number): number {
  const light = LIFT_LIGHTS[level - 1];
  if (!light) return 0;
  return Math.round((light.rate * computeSkiRunRoute(city, cell).length) / 10_000) * 100;
}

/** Valley station of the lift whose summit station stands on this cell, or -1. */
export function liftOfSummit(city: CityState, cell: number): number {
  const lifts = city.progress?.skiLifts;
  for (const key in lifts) if (lifts[Number(key)]!.summitCell === cell) return Number(key);
  return -1;
}

/** Cell index of each intermediate station (type === 1) stored on a lift's nodes. */
export function liftMidStationCells(city: CityState, liftCell: number): number[] {
  const nodes = city.progress?.skiLifts?.[liftCell]?.nodes;
  if (!nodes || nodes.length < 3) return [];
  const out: number[] = [];
  for (let i = 0; i < nodes.length; i += 3) {
    if (nodes[i + 2] !== 1) continue;
    const c = worldToCell(city, nodes[i]!, nodes[i + 1]!);
    if (c) out.push(cellIndex(city, c.x, c.y));
  }
  return out;
}

/** Valley station of the lift that has an intermediate station on `cell`, or -1. */
export function liftOfMidStation(city: CityState, cell: number, ignoreLiftCell = -1): number {
  const lifts = city.progress?.skiLifts;
  if (!lifts) return -1;
  for (const key in lifts) {
    const valley = Number(key);
    if (valley === ignoreLiftCell || city.services[valley] !== ServiceKind.SkiLift) continue;
    const nodes = lifts[valley]!.nodes;
    if (!nodes) continue;
    for (let i = 0; i < nodes.length; i += 3) {
      if (nodes[i + 2] !== 1) continue;
      const c = worldToCell(city, nodes[i]!, nodes[i + 1]!);
      if (c && cellIndex(city, c.x, c.y) === cell) return valley;
    }
  }
  return -1;
}

/** Right beside an intermediate station: a new lift from here would look like a second rope out of that station. */
export function besideMidStation(city: CityState, cell: number): boolean {
  const at = cellCoords(city, cell);
  for (const key in city.progress?.skiLifts) {
    if (city.services[Number(key)] !== ServiceKind.SkiLift) continue;
    for (const mid of liftMidStationCells(city, Number(key))) {
      const { x, y } = cellCoords(city, mid);
      if (Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) <= 1) return true;
    }
  }
  return false;
}

/** A summit (or mid) station stands on this cell although no building is stored there. */
export function isLiftSummit(city: CityState, cell: number, ignoreLiftCell = -1): boolean {
  const lifts = city.progress?.skiLifts;
  if (!lifts) return false;
  for (const key in lifts) {
    const valley = Number(key);
    if (valley === ignoreLiftCell) continue;
    if (lifts[valley]!.summitCell === cell) return true;
  }
  return liftOfMidStation(city, cell, ignoreLiftCell) >= 0;
}

export interface SkiPistePole {
  x: number;
  y: number;
  z: number;
  side: -1 | 1;
  color: "red" | "blue";
}

export interface LiftNode {
  x: number;
  y: number;
  z: number;
  /** 0 = pylon (Pfosten), 1 = intermediate station (Zwischenstation). */
  type: 0 | 1;
}

export interface SkiRunRoute {
  liftCell: number;
  /** Which run of this lift: missing = the first, 1 and up = the ones the players added. */
  run?: number;
  valley: { x: number; y: number; z: number };
  summit: { x: number; y: number; z: number };
  /** Optional intermediate anchor nodes (valley -> summit). Omitted for classic straight lifts. */
  nodes?: LiftNode[];
  /** Yaw facing from valley UP to summit (lift direction). */
  upYaw: number;
  /** Yaw facing from summit DOWN to valley (snowboard drop-in direction). */
  downYaw: number;
  length: number;
  poles: SkiPistePole[];
  /** The run as a curve, 0 = valley (piste.ts). */
  path: RunPath;
}

/** Polyline segments of a lift line in world XZ coordinates. */
export function liftLineSegments(route: Pick<SkiRunRoute, "valley" | "summit" | "nodes">): Array<{ x0: number; z0: number; x1: number; z1: number }> {
  const pts: Array<{ x: number; z: number }> = [route.valley, ...(route.nodes ?? []), route.summit];
  const segs: Array<{ x0: number; z0: number; x1: number; z1: number }> = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    segs.push({ x0: pts[i]!.x, z0: pts[i]!.z, x1: pts[i + 1]!.x, z1: pts[i + 1]!.z });
  }
  return segs;
}

/** Shortest horizontal distance from (x, z) to any segment of the lift line. */
export function distanceToLiftLine(route: Pick<SkiRunRoute, "valley" | "summit" | "nodes">, x: number, z: number): number {
  let best = Infinity;
  for (const seg of liftLineSegments(route)) {
    const dx = seg.x1 - seg.x0;
    const dz = seg.z1 - seg.z0;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - seg.x0) * dx + (z - seg.z0) * dz) / lenSq)) : 0;
    const d = Math.hypot(x - (seg.x0 + dx * t), z - (seg.z0 + dz * t));
    if (d < best) best = d;
  }
  return best;
}

/** Middle of the run beside the lift line, in world units. */
export const PISTE_OFFSET = 15;

/** Points of the simple run beside the lift: wide bows where nothing is in the way, otherwise straight. */
export function legacyRunPoints(city: CityState, route: Omit<SkiRunRoute, "path">, throughCannons = true): RunPoints {
  const { length, valley } = route;
  const sin = Math.sin(route.upYaw);
  const cos = Math.cos(route.upYaw);
  const count = Math.max(1, Math.round(length / 125));
  const across = (wide: number, along: number): number => PISTE_OFFSET + wide * 0.5 * (1 - Math.cos((along / length) * count * Math.PI * 2));
  const at = (wide: number, along: number, side = 0): [number, number] => {
    const off = across(wide, along) + side;
    return [valley.x + sin * along + cos * off, valley.z + cos * along - sin * off];
  };
  const blocked = (x: number, z: number): boolean => {
    const cx = Math.floor(x / CELL_SIZE + city.width / 2);
    const cy = Math.floor(z / CELL_SIZE + city.height / 2);
    if (!inBounds(city, cx, cy)) return true;
    const i = cellIndex(city, cx, cy);
    const service = city.services[i]!;
    return city.terrain[i] === 1 || city.roads[i]! !== 0 || city.zones[i]! !== 0 || city.levels[i]! > 0
      || (service !== ServiceKind.None && !(throughCannons && service === ServiceKind.SnowCannon) && !isFunparkService(service));
  };
  let bow = 0;
  for (const wide of length < 90 ? [] : [46, 34, 24, 14]) {
    let free = true;
    for (let along = 15; free && along < length - 15; along += 7) {
      // Where the straight run would stand in the way as well, the bow is no worse
      if (across(wide, along) < PISTE_OFFSET + 5) continue;
      if ([-6, 0, 9].some((side) => blocked(...at(wide, along, side)))) free = false;
    }
    if (!free) continue;
    bow = wide;
    break;
  }
  const steps = Math.min(RUN_MAX_POINTS - 1, Math.max(1, bow ? count * 4 : Math.round(length / 60)));
  const out: RunPoints = [];
  for (let k = steps; k >= 0; k -= 1) out.push(...at(bow, (length * k) / steps), 0);
  return out;
}

/**
 * Compute the chairlift line (valley station -> summit station) and marked piste corridor
 * for a placed SkiLift (or any ski building by finding the nearest SkiLift / uphill ridge).
 */
/** Minimum vertical elevation gain (world units) between valley and summit for a valid chairlift. */
export const SKI_LIFT_MIN_ELEVATION_GAIN = 5.0;
export const SKI_LIFT_MIN_SPAN_WORLD = 35;
/** Pylons may stand on land or shallow shore, never in deep water. */
export const SKI_LIFT_SHALLOW_WATER_MIN_Y = TERRAIN_WATER_LEVEL - 0.9;

/** Minimum summit elevation (world Y) required to build a chairlift on a real mountain. */
export function skiLiftMinSummitY(city: CityState): number {
  // Islands without snow can still have lifts, for the view (and snow cannons)
  return Math.max(12.0, Math.min(26, snowLineOf(city.gen) - 2.0));
}

export interface SkiLiftSpanValidation {
  ok: boolean;
  reason: string | null;
  gain: number;
  span: number;
  valleyY: number;
  summitY: number;
}

/** True when the straight line between both stations touches a water cell. */
function skiLiftCrossesWater(city: CityState, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL_SIZE * 0.5)));
  for (let i = 0; i <= steps; i += 1) {
    const x = Math.floor((a.x + ((b.x - a.x) * i) / steps) / CELL_SIZE + city.width / 2);
    const y = Math.floor((a.z + ((b.z - a.z) * i) / steps) / CELL_SIZE + city.height / 2);
    if (x < 0 || y < 0 || x >= city.width || y >= city.height || city.terrain[y * city.width + x] === 1) return true;
  }
  return false;
}

function cellGroundY(city: CityState, cell: number): number {
  const { x, y } = cellCoords(city, cell);
  const spot = cellToWorld(city, x, y);
  return sampleLiveTerrainHeight(city, spot.x, spot.z);
}

/** The two stations in either order: the higher one is always the summit. */
export function orderSkiLiftStations(city: CityState, a: number, b: number): { valley: number; summit: number } {
  return cellGroundY(city, b) >= cellGroundY(city, a) ? { valley: a, summit: b } : { valley: b, summit: a };
}

/** A field a chairlift station may stand on. */
export function isSkiLiftStationFree(city: CityState, cell: number): boolean {
  if (!Number.isInteger(cell) || cell < 0 || cell >= city.width * city.height) return false;
  if (city.terrain[cell] === 1 || city.terrain[cell] === 2) return false;
  if (isLiftSummit(city, cell)) return false;
  return city.services[cell] === ServiceKind.None && city.levels[cell] === 0 && city.zones[cell] === 0 && (city.roads[cell] & 0b10000) === 0;
}

/** Highest free cell uphill of `cell`, a few steps at most: summit stations always go to the very top. */
export function skiLiftPeak(city: CityState, cell: number, allowed: (cell: number) => boolean = () => true): number {
  let best = cell;
  let bestY = cellGroundY(city, cell);
  for (let step = 0; step < 6; step += 1) {
    const { x, y } = cellCoords(city, best);
    const from = best;
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (!inBounds(city, x + dx, y + dy)) continue;
        const next = (y + dy) * city.width + x + dx;
        const height = cellGroundY(city, next);
        if (height > bestY + 0.05 && isSkiLiftStationFree(city, next) && allowed(next)) {
          best = next;
          bestY = height;
        }
      }
    }
    if (best === from) break;
  }
  return best;
}

/** Highest ground between two stations. */
function highestBetween(city: CityState, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / CELL_SIZE);
  let top = -Infinity;
  for (let i = 1; i < steps; i += 1) top = Math.max(top, sampleLiveTerrainHeight(city, a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps));
  return top;
}

/** Best second station for a first one (summit above it or valley below it), or null if no mountain is in reach. */
export function suggestSkiLiftPartner(city: CityState, first: number, allowed: (cell: number) => boolean = () => true): number | null {
  if (!isSkiLiftStationFree(city, first)) return null;
  const from = cellCoords(city, first);
  const firstY = cellGroundY(city, first);
  const suggestMaxSpan = 540;
  const reach = Math.floor(suggestMaxSpan / CELL_SIZE);
  const ranked: Array<{ cell: number; score: number }> = [];
  for (let y = Math.max(0, from.y - reach); y <= Math.min(city.height - 1, from.y + reach); y += 2) {
    for (let x = Math.max(0, from.x - reach); x <= Math.min(city.width - 1, from.x + reach); x += 2) {
      const cell = y * city.width + x;
      const span = Math.hypot(x - from.x, y - from.y) * CELL_SIZE;
      if (span < SKI_LIFT_MIN_SPAN_WORLD || span > suggestMaxSpan) continue;
      if (!isSkiLiftStationFree(city, cell) || !allowed(cell)) continue;
      // A long, high run is the most fun; beyond ~260 m the ride up only takes longer
      const gain = Math.abs(cellGroundY(city, cell) - firstY);
      ranked.push({ cell, score: gain - Math.abs(span - 260) * 0.05 });
    }
  }
  ranked.sort((a, b) => b.score - a.score);
  for (const { cell } of ranked) {
    // Going up: end on the very top, not somewhere on the slope below it
    const end = cellGroundY(city, cell) > firstY ? skiLiftPeak(city, cell, allowed) : cell;
    const pair = orderSkiLiftStations(city, first, end);
    const vc = cellCoords(city, pair.valley), sc = cellCoords(city, pair.summit);
    if (!skiLiftCrossesWater(city, cellToWorld(city, vc.x, vc.y), cellToWorld(city, sc.x, sc.y)) && validateSkiLiftSpan(city, pair.valley, pair.summit).ok) return end;
  }
  return null;
}

/** Minimum horizontal distance between two consecutive lift anchor points (pylons / stations). */
export const SKI_LIFT_MIN_NODE_GAP = 12;

/**
 * Validate a chairlift route with optional intermediate nodes (pylons + mid stations).
 * All span rules (at least 35 m, no water, no higher ridge between; no upper limit) apply PER SEGMENT between stations.
 * `ignoreLiftCell` lets an existing lift keep its own current summit/mid-station cells during editing.
 */
export function validateSkiLiftRoute(
  city: CityState,
  valleyCell: number,
  summitCell: number,
  nodes?: readonly number[] | null,
  ignoreLiftCell = -1,
): SkiLiftSpanValidation {
  const total = city.width * city.height;
  if (!Number.isInteger(valleyCell) || valleyCell < 0 || valleyCell >= total) {
    return { ok: false, reason: "Ungültige Talstation.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  if (!Number.isInteger(summitCell) || summitCell < 0 || summitCell >= total) {
    return { ok: false, reason: "Ungültige Gipfelstation.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  if (valleyCell === summitCell) {
    return { ok: false, reason: "Talstation und Gipfelstation dürfen nicht auf demselben Feld liegen.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  if (city.terrain[valleyCell] === 1 || city.terrain[valleyCell] === 2) {
    return { ok: false, reason: "Talstation muss auf festem Land stehen.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  if (city.terrain[summitCell] === 1 || city.terrain[summitCell] === 2) {
    return { ok: false, reason: "Gipfelstation muss auf festem Land stehen.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  if (city.services[summitCell] !== ServiceKind.None || city.levels[summitCell] > 0 || (city.roads[summitCell] & 0b10000) !== 0 || isLiftSummit(city, summitCell, ignoreLiftCell)) {
    return { ok: false, reason: "Gipfelstation-Feld ist bereits belegt.", gain: 0, span: 0, valleyY: 0, summitY: 0 };
  }
  const vc = cellCoords(city, valleyCell);
  const sc = cellCoords(city, summitCell);
  const vw = cellToWorld(city, vc.x, vc.y);
  const sw = cellToWorld(city, sc.x, sc.y);
  const valleyY = sampleLiveTerrainHeight(city, vw.x, vw.z);
  const summitY = sampleLiveTerrainHeight(city, sw.x, sw.z);
  const gain = summitY - valleyY;

  const verts: Array<{ x: number; z: number; y: number; type: 0 | 1 | 2; cell: number }> = [
    { x: vw.x, z: vw.z, y: valleyY, type: 2, cell: valleyCell },
  ];
  const usedStationCells = new Set<number>([valleyCell, summitCell]);

  if (nodes && nodes.length > 0) {
    if (nodes.length % 3 !== 0) {
      return { ok: false, reason: "Ungültige Liftpunkte.", gain, span: 0, valleyY, summitY };
    }
    for (let i = 0; i < nodes.length; i += 3) {
      const nx = nodes[i]!;
      const nz = nodes[i + 1]!;
      const kind = nodes[i + 2] === 1 ? 1 : 0;
      const nc = worldToCell(city, nx, nz);
      if (!nc) {
        return { ok: false, reason: "Liftpunkt liegt außerhalb der Insel.", gain, span: 0, valleyY, summitY };
      }
      const cell = cellIndex(city, nc.x, nc.y);
      const ny = sampleLiveTerrainHeight(city, nx, nz);
      if (kind === 1) {
        if (city.terrain[cell] === 1 || city.terrain[cell] === 2) {
          return { ok: false, reason: "Zwischenstation muss auf festem Land stehen.", gain, span: 0, valleyY, summitY };
        }
      } else if (city.terrain[cell] === 2 || (city.terrain[cell] === 1 && ny < SKI_LIFT_SHALLOW_WATER_MIN_Y)) {
        return { ok: false, reason: "Pfosten darf nicht im tiefen Wasser stehen.", gain, span: 0, valleyY, summitY };
      }
      if (kind === 1) {
        if (usedStationCells.has(cell)) {
          return { ok: false, reason: "Zwischenstation liegt auf derselben Zelle wie eine andere Station.", gain, span: 0, valleyY, summitY };
        }
        if (city.services[cell] !== ServiceKind.None || city.levels[cell] > 0 || city.zones[cell] !== 0 || (city.roads[cell] & 0b10000) !== 0 || isLiftSummit(city, cell, ignoreLiftCell)) {
          return { ok: false, reason: "Feld für Zwischenstation ist bereits belegt.", gain, span: 0, valleyY, summitY };
        }
        usedStationCells.add(cell);
      } else {
        if (city.services[cell] !== ServiceKind.None || city.levels[cell] > 0 || city.zones[cell] !== 0 || (city.roads[cell] & 0b10000) !== 0 || isLiftSummit(city, cell, ignoreLiftCell)) {
          return { ok: false, reason: "Pfosten-Feld ist bereits belegt.", gain, span: 0, valleyY, summitY };
        }
      }
      verts.push({ x: nx, z: nz, y: ny, type: kind, cell });
    }
  }
  verts.push({ x: sw.x, z: sw.z, y: summitY, type: 2, cell: summitCell });

  let totalSpan = 0;
  for (let i = 0; i < verts.length - 1; i += 1) {
    const a = verts[i]!;
    const b = verts[i + 1]!;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < SKI_LIFT_MIN_NODE_GAP) {
      return { ok: false, reason: `Pfosten/Stationen liegen zu nah beieinander (min. ${SKI_LIFT_MIN_NODE_GAP} m).`, gain, span: totalSpan, valleyY, summitY };
    }
    totalSpan += d;
  }

  // Check bend angles at interior nodes so the cable never kinks onto itself
  for (let i = 1; i < verts.length - 1; i += 1) {
    const prev = verts[i - 1]!;
    const cur = verts[i]!;
    const next = verts[i + 1]!;
    const ax = cur.x - prev.x;
    const az = cur.z - prev.z;
    const bx = next.x - cur.x;
    const bz = next.z - cur.z;
    const al = Math.hypot(ax, az) || 1;
    const bl = Math.hypot(bx, bz) || 1;
    const dot = (ax * bx + az * bz) / (al * bl);
    if (cur.type === 0 && dot < 0.5) {
      return { ok: false, reason: "Knick am Pfosten zu scharf (über 60°) — setze dort eine Zwischenstation oder biege weicher.", gain, span: totalSpan, valleyY, summitY };
    }
    if (cur.type === 1 && dot < -0.45) {
      return { ok: false, reason: "Knick an der Zwischenstation zu scharf.", gain, span: totalSpan, valleyY, summitY };
    }
  }

  // Validate each station-to-station segment (Valley -> Mid1 -> ... -> Summit)
  const stationIdx: number[] = [];
  for (let i = 0; i < verts.length; i += 1) if (verts[i]!.type !== 0) stationIdx.push(i);
  for (let s = 0; s < stationIdx.length - 1; s += 1) {
    const i0 = stationIdx[s]!;
    const i1 = stationIdx[s + 1]!;
    const from = verts[i0]!;
    const to = verts[i1]!;
    let segSpan = 0;
    let peak = -Infinity;
    for (let k = i0; k < i1; k += 1) {
      const a = verts[k]!;
      const b = verts[k + 1]!;
      segSpan += Math.hypot(b.x - a.x, b.z - a.z);
      peak = Math.max(peak, highestBetween(city, a, b));
      if (k > i0) peak = Math.max(peak, a.y);
    }
    if (segSpan < SKI_LIFT_MIN_SPAN_WORLD) {
      return { ok: false, reason: `Strecke zu kurz (${Math.round(segSpan)} m · min. ${SKI_LIFT_MIN_SPAN_WORLD} m).`, gain, span: totalSpan, valleyY, summitY };
    }
    // Which end lies higher does not matter, but the rope may not cut through a hill
    if (peak > Math.max(from.y, to.y) + 0.6) {
      return { ok: false, reason: "Dazwischen liegt ein Hügel. Setz eine Station höher oder fahr außen herum.", gain, span: totalSpan, valleyY, summitY };
    }
    if (skiLiftCrossesWater(city, from, to)) {
      return { ok: false, reason: "Die Seilbahn darf nicht über Wasser führen.", gain, span: totalSpan, valleyY, summitY };
    }
  }

  const minSummit = skiLiftMinSummitY(city);
  const top = Math.max(summitY, valleyY);
  if (top < minSummit) {
    return { ok: false, reason: `Zu niedrig: Eine Station muss im Schnee stehen. Es fehlen noch ${(minSummit - top).toFixed(1).replace(".", ",")} m.`, gain, span: totalSpan, valleyY, summitY };
  }
  return { ok: true, reason: null, gain, span: totalSpan, valleyY, summitY };
}

/**
 * 0.211: Validate an explicit 2-point chairlift span (Talstation -> Gipfelstation).
 * Returns clear German reason if invalid, plus live terraformed heights, gain & span.
 */
export function validateSkiLiftSpan(city: CityState, valleyCell: number, summitCell: number): SkiLiftSpanValidation {
  return validateSkiLiftRoute(city, valleyCell, summitCell);
}

/** Polyline length and mid-station count of a lift configuration. */
function liftMetrics(city: CityState, valleyCell: number, summitCell: number, nodes?: readonly number[] | null): { length: number; mids: number } {
  const vc = cellCoords(city, valleyCell);
  const sc = cellCoords(city, summitCell);
  const vw = cellToWorld(city, vc.x, vc.y);
  const sw = cellToWorld(city, sc.x, sc.y);
  let px = vw.x;
  let pz = vw.z;
  let length = 0;
  let mids = 0;
  if (nodes && nodes.length >= 3) {
    for (let i = 0; i < nodes.length; i += 3) {
      const nx = nodes[i]!;
      const nz = nodes[i + 1]!;
      length += Math.hypot(nx - px, nz - pz);
      px = nx;
      pz = nz;
      if (nodes[i + 2] === 1) mids += 1;
    }
  }
  length += Math.hypot(sw.x - px, sw.z - pz);
  return { length, mids };
}

/**
 * Prorated cost for editing an existing lift (extending to summit / adding mid stations).
 * Moving existing pylons without lengthening or adding mid stations is free (0 €).
 */
export function liftEditCost(city: CityState, liftCell: number, summitCell: number, nodes?: readonly number[] | null, valleyCell?: number): number {
  const oldSpan = city.progress?.skiLifts?.[liftCell];
  const oldSummit = oldSpan?.summitCell ?? liftCell;
  const before = oldSpan ? liftMetrics(city, liftCell, oldSummit, oldSpan.nodes) : { length: computeSkiRunRoute(city, liftCell, true).length, mids: 0 };
  const after = liftMetrics(city, valleyCell ?? liftCell, summitCell, nodes);
  const addedLen = Math.max(0, after.length - before.length);
  const addedMids = Math.max(0, after.mids - before.mids);
  if (addedLen < 1 && addedMids === 0) return 0;
  const base = liftModelOf(city, liftCell).cost;
  const raw = (addedLen / 220) * base * 0.55 + addedMids * base * 0.3;
  return Math.max(50, Math.round(raw / 50) * 50);
}

/**
 * Validate whether a Sessellift can be placed at `cell`.
 * Requires a real mountain: sufficient summit height (near/above snowline) AND sufficient vertical slope/gain.
 * Returns a concise German explanation if invalid, or null if allowed.
 */
export function skiLiftPlacementBlockReason(city: CityState, cell: number): string | null {
  const route = computeSkiRunRoute(city, cell, true);
  const summitY = route.summit.y;
  const gain = route.summit.y - route.valley.y;
  const minSummit = skiLiftMinSummitY(city);
  const lowSummit = summitY < minSummit;
  const flatSlope = gain < SKI_LIFT_MIN_ELEVATION_GAIN;
  if (lowSummit && flatSlope) {
    return "Liftanlage nur an einem echten Berg — Gelände ist zu flach und zu niedrig (erst Berg aufschütten).";
  }
  if (lowSummit) {
    return "Gipfel zu niedrig für eine Liftanlage — erst einen höheren Berg formen.";
  }
  if (flatSlope) {
    return "Zu wenig Höhenunterschied am Hang — die Liftanlage braucht Tal und Berggipfel.";
  }
  return null;
}

/** Route between two fixed stations (with optional intermediate nodes); also used for previews. */
export function skiSpanRoute(
  city: CityState,
  liftCell: number,
  summitCell: number,
  throughCannons = false,
  nodesOverride?: readonly number[] | null,
): SkiRunRoute {
  const at = cellCoords(city, liftCell);
  const startSpot = cellToWorld(city, at.x, at.y);
  const startY = sampleLiveTerrainHeight(city, startSpot.x, startSpot.z);
  const sc = cellCoords(city, summitCell);
  const summitSpot = cellToWorld(city, sc.x, sc.y);
  const summitY = sampleLiveTerrainHeight(city, summitSpot.x, summitSpot.z);
  const valley = { x: startSpot.x, y: startY, z: startSpot.z };
  const summit = { x: summitSpot.x, y: summitY, z: summitSpot.z };
  const rawNodes = nodesOverride !== undefined ? nodesOverride : (city.services[liftCell] === ServiceKind.SkiLift ? city.progress?.skiLifts?.[liftCell]?.nodes : undefined);
  let nodes: LiftNode[] | undefined;
  let length = Math.max(24, Math.hypot(summit.x - valley.x, summit.z - valley.z));
  if (rawNodes && rawNodes.length >= 3 && rawNodes.length % 3 === 0) {
    nodes = [];
    let px = valley.x;
    let pz = valley.z;
    let sum = 0;
    for (let i = 0; i < rawNodes.length; i += 3) {
      const nx = rawNodes[i]!;
      const nz = rawNodes[i + 1]!;
      const type: 0 | 1 = rawNodes[i + 2] === 1 ? 1 : 0;
      nodes.push({ x: nx, y: sampleLiveTerrainHeight(city, nx, nz), z: nz, type });
      sum += Math.hypot(nx - px, nz - pz);
      px = nx;
      pz = nz;
    }
    sum += Math.hypot(summit.x - px, summit.z - pz);
    length = Math.max(24, sum);
  }
  const dx = summit.x - valley.x;
  const dz = summit.z - valley.z;
  const upYaw = Math.atan2(dx, dz);
  const downYaw = Math.atan2(-dx, -dz);
  return withPoles(city, { liftCell, valley, summit, ...(nodes ? { nodes } : {}), upYaw, downYaw, length, poles: [] }, throughCannons);
}

/** Adds the curve of the run and the marker poles beside it. */
function withPoles(city: CityState, lift: Omit<SkiRunRoute, "path">, throughCannons: boolean): SkiRunRoute {
  const span = city.progress?.skiLifts?.[lift.liftCell];
  const own = city.services[lift.liftCell] === ServiceKind.SkiLift ? span?.run : undefined;
  return polesFor(city, { ...lift, path: runPath(own ?? legacyRunPoints(city, lift, throughCannons)) });
}

function polesFor(city: CityState, route: SkiRunRoute): SkiRunRoute {
  const steps = Math.max(4, Math.min(34, Math.floor(route.path.length / 18)));
  for (let i = 1; i < steps; i += 1) {
    for (const side of [-1, 1] as const) {
      const { x, z } = pistePoint(route, (route.path.length * i) / steps, side * 11.5);
      route.poles.push({ x, y: sampleLiveTerrainHeight(city, x, z), z, side, color: side < 0 ? "red" : "blue" });
    }
  }
  return route;
}

/** All runs of one lift, the first one in front. */
export function liftRuns(city: CityState, cell: number): SkiRunRoute[] {
  const first = computeSkiRunRoute(city, cell, true);
  const more = city.progress?.skiLifts?.[cell]?.more ?? [];
  return [first, ...more.map((points, k) => polesFor(city, { ...first, run: k + 1, poles: [], path: runPath(points) }))];
}

/** Boards along a run: distance from its middle, length of one board, and how high they stand over the snow. */
export const RUN_BOARDS = { side: RUN_HALF + 1, step: 4, height: 1.05 } as const;

/**
 * Where the boards beside a run stand: one entry per board and side ([left, right] per step from the valley), 1 = there.
 * They leave out both ends, other runs that join or cross, tight inner bends and everything that is built.
 */
export function runBoards(city: CityState, route: SkiRunRoute, others: readonly SkiRunRoute[]): Uint8Array {
  const { side, step } = RUN_BOARDS;
  const count = Math.max(0, Math.floor(route.path.length / step));
  const boards = new Uint8Array(count * 2);
  const near = others.filter((other) => other.liftCell !== route.liftCell || (other.run ?? 0) !== (route.run ?? 0));
  for (let i = 0; i < count; i += 1) {
    if (i * step < 8 || (i + 1) * step > route.path.length - 1) continue;
    for (const k of [0, 1]) {
      let free = true;
      for (const t of [0, 0.5, 1]) {
        const { x, z } = pistePoint(route, (i + t) * step, (k ? 1 : -1) * side);
        const cx = Math.floor(x / CELL_SIZE + city.width / 2);
        const cy = Math.floor(z / CELL_SIZE + city.height / 2);
        if (!inBounds(city, cx, cy)) free = false;
        else {
          const cell = cellIndex(city, cx, cy);
          if (city.terrain[cell] === 1 || city.services[cell] !== 0 || city.levels[cell]! > 0 || city.roads[cell] !== 0 || city.zones[cell] !== 0) free = false;
        }
        if (free && pisteNear(route, x, z).dist < side - 0.8) free = false;
        if (free && near.some((other) => pisteNear(other, x, z).dist < side + 1)) free = false;
        if (!free) break;
      }
      if (free) boards[i * 2 + k] = 1;
    }
  }
  // A single board on its own looks lost
  for (let i = 0; i < count; i += 1) for (const k of [0, 1]) if (boards[i * 2 + k] && !boards[(i - 1) * 2 + k] && !boards[(i + 1) * 2 + k]) boards[i * 2 + k] = 0;
  return boards;
}

export function computeSkiRunRoute(city: CityState, anchorCell: number, directAnchor = false): SkiRunRoute {
  // If anchor isn't a SkiLift, prefer the nearest SkiLift if one exists (unless probing directly for placement)
  let liftCell = anchorCell;
  if (!directAnchor && city.services[anchorCell] !== ServiceKind.SkiLift) {
    const { x: ax, y: ay } = cellCoords(city, anchorCell);
    let bestD2 = Infinity;
    for (const i of cellsWith(city.services, ServiceKind.SkiLift)) {
      const c = cellCoords(city, i);
      const d2 = (c.x - ax) ** 2 + (c.y - ay) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        liftCell = i;
      }
    }
  }

  const { x: lx, y: ly } = cellCoords(city, liftCell);
  const startSpot = cellToWorld(city, lx, ly);
  const startY = sampleLiveTerrainHeight(city, startSpot.x, startSpot.z);
  const halfWorld = (city.width * CELL_SIZE) / 2 - CELL_SIZE * 2.5;
  const clampW = (v: number) => Math.max(-halfWorld, Math.min(halfWorld, v));

  // 0.211: Use exact 2-point Talstation -> Gipfelstation coordinates when stored on the lift!
  const storedSpan = city.progress?.skiLifts?.[liftCell];
  if (storedSpan && Number.isInteger(storedSpan.summitCell) && storedSpan.summitCell >= 0 && storedSpan.summitCell < city.width * city.height) {
    return skiSpanRoute(city, liftCell, storedSpan.summitCell);
  }

  // Fallback for legacy single-point lifts: probe directions for the highest uphill summit!
  const storedRot = cityBuildingRot(city, liftCell);

  let bestSummitX = startSpot.x;
  let bestSummitZ = startSpot.z;
  let bestSummitY = startY;
  let bestScore = -Infinity;

  const candidateAngles: number[] = [];
  if (storedRot !== null) {
    const baseYaw = cityRotYaw(storedRot);
    candidateAngles.push(baseYaw, baseYaw + Math.PI);
  } else {
    for (let k = 0; k < 12; k += 1) candidateAngles.push((k / 12) * Math.PI * 2);
  }

  const distances = [60, 100, 150, 210, 270];
  for (const angle of candidateAngles) {
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    for (const dist of distances) {
      const tx = clampW(startSpot.x + dx * dist);
      const tz = clampW(startSpot.z + dz * dist);
      const gx = Math.floor(tx / CELL_SIZE + city.width / 2);
      const gy = Math.floor(tz / CELL_SIZE + city.height / 2);
      if (!inBounds(city, gx, gy)) continue;
      if (city.terrain[gy * city.width + gx] === 1) continue; // skip water
      const ty = sampleLiveTerrainHeight(city, tx, tz);
      const gain = ty - startY;
      const score = gain * 18 + (dist >= 65 && dist <= 105 ? 3 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestSummitX = tx;
        bestSummitZ = tz;
        bestSummitY = ty;
      }
    }
  }

  // Fallback if terrain is flat: extend 75 world units along lift facing
  const distFound = Math.hypot(bestSummitX - startSpot.x, bestSummitZ - startSpot.z);
  if (distFound < 25) {
    const yaw = storedRot !== null ? cityRotYaw(storedRot) : 0;
    bestSummitX = clampW(startSpot.x + Math.sin(yaw) * 75);
    bestSummitZ = clampW(startSpot.z + Math.cos(yaw) * 75);
    bestSummitY = sampleLiveTerrainHeight(city, bestSummitX, bestSummitZ);
  }

  // If the anchor itself is higher than the probed endpoint, flip so summit is ALWAYS the higher end!
  let valley = { x: startSpot.x, y: startY, z: startSpot.z };
  let summit = { x: bestSummitX, y: bestSummitY, z: bestSummitZ };
  if (valley.y > summit.y + 0.4) {
    const tmp = valley;
    valley = summit;
    summit = tmp;
  }

  const dx = summit.x - valley.x;
  const dz = summit.z - valley.z;
  const length = Math.max(24, Math.hypot(dx, dz));
  const upYaw = Math.atan2(dx, dz);
  const downYaw = Math.atan2(-dx, -dz);

  return withPoles(city, { liftCell, valley, summit, upYaw, downYaw, length, poles: [] }, true);
}

/** Half the groomed width plus room for a cannon beside it. */
const CANNON_CLEAR = 13;

/** Does this cell lie on one of these runs? */
export function isOnRun(city: CityState, routes: readonly SkiRunRoute[], cell: number): boolean {
  const at = cellCoords(city, cell);
  const { x, z } = cellToWorld(city, at.x, at.y);
  return routes.some((route) => pisteNear(route, x, z).dist < CANNON_CLEAR);
}

let runsOf: { city: CityState; revision: number; routes: SkiRunRoute[] } | null = null;

/** Runs of all lifts, worked out once per change of the city. */
export function skiRuns(city: CityState): readonly SkiRunRoute[] {
  if (runsOf?.city !== city || runsOf.revision !== city.revision) {
    runsOf = { city, revision: city.revision, routes: cellsWith(city.services, ServiceKind.SkiLift).flatMap((cell) => liftRuns(city, cell)) };
  }
  return runsOf.routes;
}

/** Slope of a cell as a plane: height at its middle and rise per world unit towards +x and +z. */
export function cellSlope(city: CityState, cell: number): { y: number; gx: number; gz: number } {
  const at = cellCoords(city, cell);
  const { x, z } = cellToWorld(city, at.x, at.y);
  const half = CELL_SIZE / 2;
  const nw = sampleLiveTerrainHeight(city, x - half, z - half);
  const ne = sampleLiveTerrainHeight(city, x + half, z - half);
  const sw = sampleLiveTerrainHeight(city, x - half, z + half);
  const se = sampleLiveTerrainHeight(city, x + half, z + half);
  // On a knoll the middle is higher than the corners: nothing may sink into the hill
  return { y: Math.max((nw + ne + sw + se) / 4, sampleLiveTerrainHeight(city, x, z)), gx: (ne + se - nw - sw) / (2 * CELL_SIZE), gz: (sw + se - nw - ne) / (2 * CELL_SIZE) };
}

/** Rotation (0–3) that faces down the slope, so jumps and rails lie in the direction people ride. */
export function downhillRot(city: CityState, cell: number): number {
  const { gx, gz } = cellSlope(city, cell);
  if (Math.abs(gx) < 0.02 && Math.abs(gz) < 0.02) return 0;
  return Math.abs(gx) > Math.abs(gz) ? (gx < 0 ? 1 : 3) : gz < 0 ? 0 : 2;
}

/** Places for players on one carrier per LIFT_MODELS, sideways from its middle (metres at player size). */
export const LIFT_PLAYER_SEATS: readonly (readonly number[])[] = [[-0.56, 0.56], [-0.47, 0.47, -1.42, 1.42], [-0.62, 0.62], [0], [0]];
/** Players this close on the rope share a chair. */
const SAME_CHAIR = 3.5;
/** Nobody hops on just before the summit. */
const LAST_BOARDING = 12;

export interface LiftSeat {
  id: string;
  name: string;
  cell: number;
  along: number;
  seat: number;
}

/** Everyone on the chair at this point of the rope. */
export function onSameChair(all: readonly LiftSeat[], cell: number, along: number): LiftSeat[] {
  return all.filter((other) => other.cell === cell && Math.abs(other.along - along) < SAME_CHAIR);
}

export function freeLiftSeat(model: number, taken: readonly LiftSeat[]): number {
  return (LIFT_PLAYER_SEATS[model] ?? LIFT_PLAYER_SEATS[0]!).findIndex((_, seat) => !taken.some((other) => other.seat === seat));
}

/** Friends need not start together: the chair with a free place that has the longest way to go, at any time of the ride. */
export function liftChairToJoin(model: number, length: number, cell: number, others: readonly LiftSeat[]): { along: number; seat: number; mates: LiftSeat[] } | null {
  const open = others.filter((other) => other.cell === cell && other.along < length - LAST_BOARDING).sort((a, b) => a.along - b.along);
  for (const other of open) {
    const mates = onSameChair(others, cell, other.along);
    const seat = freeLiftSeat(model, mates);
    if (seat >= 0) return { along: other.along, seat, mates };
  }
  return null;
}

/** The snowmobile somebody hangs on, as it goes to the friends. */
export function cleanTow(value: unknown): { x: number; z: number; yaw: number; host?: string } | null {
  if (!value || typeof value !== "object") return null;
  const { x, z, yaw, host } = value as Record<string, unknown>;
  if (![x, z, yaw].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const spot = (n: unknown): number => Math.max(-800, Math.min(800, n as number));
  return { x: spot(x), z: spot(z), yaw: Math.atan2(Math.sin(yaw as number), Math.cos(yaw as number)), ...(typeof host === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(host) ? { host } : {}) };
}

export function cleanLiftSeat(value: unknown): { cell: number; along: number; seat: number } | null {
  if (!value || typeof value !== "object") return null;
  const { cell, along, seat } = value as Record<string, unknown>;
  if (!Number.isInteger(cell) || (cell as number) < 0 || typeof along !== "number" || !Number.isFinite(along) || Math.abs(along) > 4000) return null;
  return Number.isInteger(seat) && (seat as number) >= 0 && (seat as number) < 4 ? { cell: cell as number, along, seat: seat as number } : null;
}

/** Seats that board together at the valley station, per lift model. */
const LIFT_BOARD_SEATS = [2, 4, 6, 2, 40] as const;
/** Seconds between two carriers (or two cabin departures) at the valley station, per lift model. */
const LIFT_BOARD_GAP = [20, 24, 32, 14, 0] as const;

export interface LiftQueueInfo {
  /** People waiting at the valley station. */
  waiting: number;
  /** Minutes until the last one in line boards. */
  minutes: number;
  /** Exact seconds until the last one in line boards. */
  seconds?: number;
  /** Share of the lift that is used, 0..1. */
  load: number;
  /** A Schlepplift without snow on its track takes nobody. */
  closed?: boolean;
}

/**
 * Queue at the valley station of a lift. Derived from the lift itself (model, length, pistes, snow, time of day),
 * nothing is stored: the same lift shows the same queue until the city or the hour changes.
 */
export function liftQueueInfo(city: CityState, cell: number): LiftQueueInfo {
  const model = liftModelOf(city, cell);
  const route = computeSkiRunRoute(city, cell);
  if (!liftTrackOpen(city, cell, route)) return { waiting: 0, minutes: 0, seconds: 0, load: 0, closed: true };
  const length = Math.max(1, route.length);
  const extraRuns = Math.min(3, city.progress?.skiLifts?.[cell]?.more?.length ?? 0);
  const snow = citySnowDepth(city);
  const hour = climateAt(city.tick).hour;
  // Busy late morning and early afternoon, quiet at the edges of the day
  const day = hour < 8 || hour > 17 ? 0.35 : 1 - Math.abs(hour - 12) / 10;
  const demand = (0.35 + 0.65 * Math.min(1, snow / 60)) * day * (1 + extraRuns * 0.3) * (0.8 + Math.min(0.6, length / 900));
  const seats = LIFT_BOARD_SEATS[model.id] ?? 2;
  const gap = model.id === LIFT_TRAM ? (2 * length) / model.speed + 40 : (LIFT_BOARD_GAP[model.id] ?? 20) / model.speed;
  const perMinute = (seats * 60) / Math.max(1, gap);
  // Arrivals per minute: a busy resort brings a few dozen skiers an hour to each lift
  const arrivals = 1.1 * demand * (model.id === LIFT_TRAM ? 6 : model.id === LIFT_DRAG ? 0.9 : 1.6);
  const load = Math.min(1.6, arrivals / Math.max(0.01, perMinute));
  // Slow lifts with few seats fill their line sooner; a line of up to about a dozen is shown
  const slow = model.id === LIFT_TRAM ? 1.3 : Math.min(1.6, 9 / Math.max(1, perMinute) + 0.55);
  const waiting = Math.max(2, Math.min(12, Math.round(3 + demand * 5.5 * slow)));
  const seconds = liftWaitSeconds(waiting, seats, gap);
  return { waiting, minutes: Math.max(1, Math.round(seconds / 60)), seconds, load: Math.min(1, load) };
}

/** Time to carry the waiting line away: every carrier takes that many people, one carrier per departure interval. */
export function liftWaitSeconds(waiting: number, seats: number, gap: number): number {
  if (waiting <= 0) return 0;
  return (waiting * Math.max(1, gap)) / Math.max(1, seats);
}

export function liftWaitText(info: LiftQueueInfo): string {
  if (info.waiting === 0) return "keine Wartezeit";
  const raw = info.seconds ?? info.minutes * 60;
  const total = Math.max(5, Math.round(raw / 5) * 5);
  if (total < 60) return `ca. ${total} s`;
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `ca. ${minutes}:${String(seconds).padStart(2, "0")} min`;
}
