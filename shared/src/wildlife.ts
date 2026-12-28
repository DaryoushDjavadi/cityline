/**
 * 0.176: Wilde Tiere in der unbebauten Stadt-Wildnis & Zoo-Ranger-Safari.
 * Deterministic simulation stored under city.progress.wildlife so solo worker,
 * multiplayer server, and saves stay 100 % in sync.
 */
import type { ApplyResult, BiomeId, CityState } from "./types.ts";
import {
  captureWildAnimalIntoZoo,
  findHabitatForWildSpecies,
  speciesInfo,
} from "./zoo.ts";

// Plain numeric constants matching types.ts (avoids runtime import cycle types -> progressState -> wildlife).
const ROAD_BIT = 16;
const SERVICE_TIERPARK = 20;
const ZONE_RESIDENTIAL = 1;

/** Wild animals around the town are switched off for now. `on: true` brings all of it back. */
export const WILDLIFE = { on: false };
export const MAX_WILD_ANIMALS = 3;
export const WILD_SPAWN_MIN_DIST = 6;
export const WILD_ANIMAL_MIN_SEP = 10;
export const WILD_THREAT_RADIUS = 4;
export const WILD_ROAD_RANGE = 5.5;
export const SAFARI_TRUCK_CELLS_PER_TICK = 1.6;
export const SAFARI_ON_FOOT_TICKS = 34;

export type WildAnimalMood = "calm" | "agitated" | "attacking" | "fleeing" | "captured";
export type SafariAction = "chase" | "capture";
export type SafariPhase = "driving_out" | "on_foot" | "returning";

export interface WildAnimalState {
  id: number;
  species: string;
  /** Floating-point grid coordinates (0..width, 0..height). */
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetX: number;
  targetY: number;
  heading: number;
  mood: WildAnimalMood;
  aggressive: boolean;
  spawnTick: number;
  attackTick?: number;
  targetCell?: number;
}

export interface SafariMission {
  id: number;
  wildId: number;
  action: SafariAction;
  phase: SafariPhase;
  startCell: number;
  roadCell: number;
  route: number[];
  /** Float index along route (0..route.length-1). */
  progress: number;
  phaseTicks: number;
  species: string;
  habitatCell?: number;
}

export interface WildlifeAlert {
  tick: number;
  wildId: number;
  kind: "attack" | "chased" | "captured";
  species: string;
  cell: number;
  animalName?: string;
  habitatName?: string;
}

export interface WildlifeState {
  seq: number;
  animals: WildAnimalState[];
  missions: SafariMission[];
  lastAlert?: WildlifeAlert;
}

export const BIOME_WILD_SPECIES: Record<BiomeId, readonly string[]> = {
  temperate: ["wolf", "bear", "rabbit", "goat", "otter"],
  arid: ["lion", "zebra", "elephant", "giraffe", "kangaroo"],
  alpine: ["wolf", "bear", "polarbear", "goat", "alpaca"],
  tropical: ["lion", "monkey", "redpanda", "elephant", "flamingo"],
  archipelago: ["flamingo", "otter", "seal", "monkey", "kangaroo"],
};

const TERRITORIAL_SPECIES = new Set(["lion", "bear", "wolf", "polarbear", "elephant"]);

function hash01(seed: number, a: number, b: number): number {
  let h = (seed ^ Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function isRoadCell(city: CityState, idx: number): boolean {
  return idx >= 0 && idx < city.roads.length && (city.roads[idx] & ROAD_BIT) !== 0;
}

function isOccupiedByCity(city: CityState, idx: number): boolean {
  return (
    (city.roads[idx] & ROAD_BIT) !== 0 ||
    city.zones[idx] !== 0 ||
    city.levels[idx] > 0 ||
    city.services[idx] !== 0 ||
    (city.rail[idx] ?? 0) !== 0
  );
}

function isWildLandCell(city: CityState, x: number, y: number): boolean {
  if (x < 2 || y < 2 || x >= city.width - 2 || y >= city.height - 2) return false;
  const idx = y * city.width + x;
  if (city.terrain[idx] !== 0) return false;
  return !isOccupiedByCity(city, idx);
}

function distToNearestCityStructure(city: CityState, cx: number, cy: number, maxR: number): number {
  let bestSq = (maxR + 1) * (maxR + 1);
  const x0 = Math.max(0, Math.floor(cx - maxR));
  const x1 = Math.min(city.width - 1, Math.ceil(cx + maxR));
  const y0 = Math.max(0, Math.floor(cy - maxR));
  const y1 = Math.min(city.height - 1, Math.ceil(cy + maxR));
  for (let y = y0; y <= y1; y += 1) {
    const row = y * city.width;
    for (let x = x0; x <= x1; x += 1) {
      if (!isOccupiedByCity(city, row + x)) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestSq) bestSq = d2;
    }
  }
  return Math.sqrt(bestSq);
}

function nearestThreatenedBuilding(city: CityState, cx: number, cy: number, radius: number): { cell: number; dist: number; residential: boolean } | null {
  let best: { cell: number; dist: number; residential: boolean } | null = null;
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(city.width - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(city.height - 1, Math.ceil(cy + radius));
  for (let y = y0; y <= y1; y += 1) {
    const row = y * city.width;
    for (let x = x0; x <= x1; x += 1) {
      const idx = row + x;
      const hasBldg = city.levels[idx] > 0 || city.services[idx] !== 0;
      if (!hasBldg) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const residential = city.zones[idx] === ZONE_RESIDENTIAL && city.levels[idx] > 0;
      if (!best || (residential && !best.residential && dist <= best.dist + 1.2) || (residential === best.residential && dist < best.dist)) {
        best = { cell: idx, dist, residential };
      }
    }
  }
  return best;
}

const CARDINAL = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

function bfsRoadCells(city: CityState, starts: number[], goal: number, maxNodes = 600): number[] | null {
  if (starts.length === 0 || !isRoadCell(city, goal)) return null;
  for (const s of starts) if (s === goal) return [goal];
  const total = city.width * city.height;
  const prev = new Int32Array(total);
  prev.fill(-1);
  const visited = new Uint8Array(total);
  const queue: number[] = [];
  for (const s of starts) {
    if (!isRoadCell(city, s) || visited[s]) continue;
    visited[s] = 1;
    queue.push(s);
  }
  let head = 0;
  while (head < queue.length && head < maxNodes) {
    const cur = queue[head++]!;
    const cx = cur % city.width;
    const cy = Math.floor(cur / city.width);
    for (const d of CARDINAL) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const next = ny * city.width + nx;
      if (visited[next] || !isRoadCell(city, next)) continue;
      visited[next] = 1;
      prev[next] = cur;
      if (next === goal) {
        const path: number[] = [goal];
        let step = cur;
        while (step !== -1) {
          path.push(step);
          step = prev[step]!;
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/** Walk outward along connected roads from goalCell to find a scenic main-road origin ~12-26 tiles away. */
function findFallbackRoadRoute(city: CityState, goalCell: number): number[] {
  const total = city.width * city.height;
  const prev = new Int32Array(total);
  prev.fill(-1);
  const dist = new Int16Array(total);
  dist.fill(-1);
  const queue: number[] = [goalCell];
  dist[goalCell] = 0;
  let head = 0;
  let bestCell = goalCell;
  let bestScore = -1;
  while (head < queue.length && head < 320) {
    const cur = queue[head++]!;
    const d = dist[cur]!;
    // Prefer a road cell ~14..26 steps away so the Safari Truck has a clean visible drive.
    const score = d <= 26 ? d : 52 - d;
    if (score > bestScore) {
      bestScore = score;
      bestCell = cur;
    }
    if (d >= 28) continue;
    const cx = cur % city.width;
    const cy = Math.floor(cur / city.width);
    for (const dir of CARDINAL) {
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const next = ny * city.width + nx;
      if (dist[next] !== -1 || !isRoadCell(city, next)) continue;
      dist[next] = d + 1;
      prev[next] = cur;
      queue.push(next);
    }
  }
  // Reconstruct from bestCell -> goalCell
  const route: number[] = [];
  let cur = bestCell;
  while (cur !== -1) {
    route.push(cur);
    cur = prev[cur]!;
  }
  return route.length > 0 ? route : [goalCell];
}

export interface WildRoadAccess {
  hasRoad: boolean;
  roadCell: number;
  startCell: number;
  route: number[];
  dist: number;
}

/** Check if a road reaches near the wild animal (within WILD_ROAD_RANGE tiles) and compute Safari Truck route. */
export function wildRoadAccess(city: CityState, wild: Pick<WildAnimalState, "x" | "y">): WildRoadAccess {
  const r = Math.ceil(WILD_ROAD_RANGE);
  const x0 = Math.max(0, Math.floor(wild.x - r));
  const x1 = Math.min(city.width - 1, Math.ceil(wild.x + r));
  const y0 = Math.max(0, Math.floor(wild.y - r));
  const y1 = Math.min(city.height - 1, Math.ceil(wild.y + r));

  let bestRoad = -1;
  let bestDist = Infinity;
  for (let y = y0; y <= y1; y += 1) {
    const row = y * city.width;
    for (let x = x0; x <= x1; x += 1) {
      const idx = row + x;
      if (!isRoadCell(city, idx)) continue;
      const d = Math.hypot(x + 0.5 - wild.x, y + 0.5 - wild.y);
      if (d <= WILD_ROAD_RANGE && d < bestDist) {
        bestDist = d;
        bestRoad = idx;
      }
    }
  }

  if (bestRoad < 0) {
    return { hasRoad: false, roadCell: -1, startCell: -1, route: [], dist: Infinity };
  }

  // Prefer dispatching from the Tierpark (Erlebnispark) if built and road-connected!
  let tierparkCell = -1;
  for (let i = 0; i < city.services.length; i += 1) {
    if (city.services[i] === SERVICE_TIERPARK) {
      tierparkCell = i;
      break;
    }
  }
  if (tierparkCell >= 0) {
    const tx = tierparkCell % city.width;
    const ty = Math.floor(tierparkCell / city.width);
    const parkRoads: number[] = [];
    // Check perimeter of 3x3 Tierpark (or 1x1 legacy)
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
        const idx = ny * city.width + nx;
        if (isRoadCell(city, idx)) parkRoads.push(idx);
      }
    }
    const parkRoute = bfsRoadCells(city, parkRoads, bestRoad, 1400);
    if (parkRoute && parkRoute.length > 0) {
      return { hasRoad: true, roadCell: bestRoad, startCell: parkRoute[0]!, route: parkRoute, dist: bestDist };
    }
  }

  const fallback = findFallbackRoadRoute(city, bestRoad);
  return { hasRoad: true, roadCell: bestRoad, startCell: fallback[0]!, route: fallback, dist: bestDist };
}

export function cloneWildlife(raw: unknown): WildlifeState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<WildlifeState>;
  const num = (v: unknown, fb = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fb);
  const animals: WildAnimalState[] = Array.isArray(r.animals)
    ? r.animals
        .filter((a): a is WildAnimalState => !!a && typeof a === "object" && typeof a.species === "string" && !!speciesInfo(a.species))
        .slice(0, 8)
        .map((a) => ({
          id: Math.max(1, num(a.id, 1) | 0),
          species: a.species,
          x: round2(num(a.x, 8)),
          y: round2(num(a.y, 8)),
          homeX: round2(num(a.homeX, num(a.x, 8))),
          homeY: round2(num(a.homeY, num(a.y, 8))),
          targetX: round2(num(a.targetX, num(a.x, 8))),
          targetY: round2(num(a.targetY, num(a.y, 8))),
          heading: round2(num(a.heading, 0)),
          mood: (["calm", "agitated", "attacking", "fleeing", "captured"] as const).includes(a.mood) ? a.mood : "calm",
          aggressive: !!a.aggressive,
          spawnTick: Math.max(0, num(a.spawnTick, 0) | 0),
          ...(typeof a.attackTick === "number" && Number.isFinite(a.attackTick) ? { attackTick: a.attackTick | 0 } : {}),
          ...(typeof a.targetCell === "number" && Number.isInteger(a.targetCell) && a.targetCell >= 0 ? { targetCell: a.targetCell } : {}),
        }))
    : [];
  const missions: SafariMission[] = Array.isArray(r.missions)
    ? r.missions
        .filter((m): m is SafariMission => !!m && typeof m === "object" && Array.isArray(m.route) && m.route.length > 0)
        .slice(0, 6)
        .map((m) => ({
          id: Math.max(1, num(m.id, 1) | 0),
          wildId: Math.max(1, num(m.wildId, 1) | 0),
          action: (m.action === "capture" ? "capture" : "chase") as SafariAction,
          phase: (["driving_out", "on_foot", "returning"] as const).includes(m.phase) ? m.phase : "driving_out",
          startCell: Math.max(0, num(m.startCell, 0) | 0),
          roadCell: Math.max(0, num(m.roadCell, 0) | 0),
          route: m.route.filter((c) => typeof c === "number" && Number.isInteger(c) && c >= 0).slice(0, 600),
          progress: Math.max(0, num(m.progress, 0)),
          phaseTicks: Math.max(0, num(m.phaseTicks, 0) | 0),
          species: typeof m.species === "string" && speciesInfo(m.species) ? m.species : "wolf",
          ...(typeof m.habitatCell === "number" && Number.isInteger(m.habitatCell) && m.habitatCell >= 0 ? { habitatCell: m.habitatCell } : {}),
        }))
        .filter((m) => m.route.length > 0)
    : [];
  const la = r.lastAlert;
  const lastAlert: WildlifeAlert | undefined =
    la && typeof la === "object" && (la.kind === "attack" || la.kind === "chased" || la.kind === "captured") && typeof la.species === "string"
      ? {
          tick: Math.max(0, num(la.tick, 0) | 0),
          wildId: Math.max(0, num(la.wildId, 0) | 0),
          kind: la.kind,
          species: la.species,
          cell: Math.max(0, num(la.cell, 0) | 0),
          ...(typeof la.animalName === "string" ? { animalName: la.animalName.slice(0, 32) } : {}),
          ...(typeof la.habitatName === "string" ? { habitatName: la.habitatName.slice(0, 48) } : {}),
        }
      : undefined;
  return {
    seq: Math.max(1, num(r.seq, 1) | 0),
    animals,
    missions,
    ...(lastAlert ? { lastAlert } : {}),
  };
}

export function ensureWildlife(city: CityState): WildlifeState | null {
  if (!WILDLIFE.on || !city.progress || city.progress.off) return null;
  if (!city.progress.wildlife) {
    city.progress.wildlife = { seq: 1, animals: [], missions: [] };
  }
  return city.progress.wildlife;
}

export function activeWildlife(city: CityState): WildlifeState | null {
  if (!WILDLIFE.on || !city.progress || city.progress.off) return null;
  return city.progress.wildlife ?? null;
}

/** Deterministic wilderness spawn (also accepts explicit coordinates/species for tests). */
export function spawnWildAnimal(
  city: CityState,
  opts?: { x?: number; y?: number; species?: string },
): WildAnimalState | null {
  const wl = ensureWildlife(city);
  if (!wl) return null;
  if (wl.animals.length >= MAX_WILD_ANIMALS && !opts) return null;

  const biome: BiomeId = city.gen?.biome ?? "temperate";
  const pool = BIOME_WILD_SPECIES[biome] ?? BIOME_WILD_SPECIES.temperate;
  const seed = (city.gen?.seed ?? 1337) ^ Math.imul(city.tick + 17, 2654435761) ^ Math.imul(wl.seq, 97);

  let sx = opts?.x;
  let sy = opts?.y;
  if (sx === undefined || sy === undefined) {
    // Sample candidate wilderness cells far enough from buildings, roads, water, and other wild animals.
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const rx = 3 + Math.floor(hash01(seed, attempt, 1) * (city.width - 6));
      const ry = 3 + Math.floor(hash01(seed, attempt, 2) * (city.height - 6));
      if (!isWildLandCell(city, rx, ry)) continue;
      const cx = rx + 0.5;
      const cy = ry + 0.5;
      if (distToNearestCityStructure(city, cx, cy, WILD_SPAWN_MIN_DIST) < WILD_SPAWN_MIN_DIST) continue;
      let tooClose = false;
      for (const other of wl.animals) {
        if (Math.hypot(other.x - cx, other.y - cy) < WILD_ANIMAL_MIN_SEP) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      sx = cx;
      sy = cy;
      break;
    }
  }
  if (sx === undefined || sy === undefined) return null;

  const chosen = opts?.species && speciesInfo(opts.species)
    ? opts.species
    : pool[Math.floor(hash01(seed, wl.seq, 7) * pool.length) % pool.length]!;
  const info = speciesInfo(chosen);
  if (!info) return null;

  const id = wl.seq++;
  const animal: WildAnimalState = {
    id,
    species: chosen,
    x: round2(sx),
    y: round2(sy),
    homeX: round2(sx),
    homeY: round2(sy),
    targetX: round2(sx),
    targetY: round2(sy),
    heading: round2(hash01(seed, id, 11) * Math.PI * 2),
    mood: "calm",
    aggressive: !!(info.predator || TERRITORIAL_SPECIES.has(info.id)),
    spawnTick: city.tick,
  };
  wl.animals.push(animal);
  return animal;
}

export interface WildAnimalStatus {
  animal: WildAnimalState;
  speciesName: string;
  habitatLabel: string;
  road: WildRoadAccess;
  mission: SafariMission | null;
  capture: ReturnType<typeof findHabitatForWildSpecies>;
}

export function wildAnimalStatus(city: CityState, wild: WildAnimalState): WildAnimalStatus {
  const info = speciesInfo(wild.species);
  const road = wildRoadAccess(city, wild);
  const wl = activeWildlife(city);
  const mission = wl?.missions.find((m) => m.wildId === wild.id) ?? null;
  const capture = findHabitatForWildSpecies(city, wild.species);
  return {
    animal: wild,
    speciesName: info?.name ?? wild.species,
    habitatLabel: info?.habitat ?? "wald",
    road,
    mission,
    capture,
  };
}

export function applyWildlifeCommand(
  city: CityState,
  command: { type: "wildlife"; id: number; action: SafariAction },
): ApplyResult {
  const fail = (reason: string): ApplyResult => ({ ok: false, reason, spent: 0, applied: [], rejected: [] });
  const wl = ensureWildlife(city);
  if (!wl) return fail("wildlife_off");

  const wild = wl.animals.find((a) => a.id === command.id);
  if (!wild || wild.mood === "fleeing" || wild.mood === "captured") return fail("wildlife_gone");
  if (wl.missions.some((m) => m.wildId === wild.id)) return fail("wildlife_busy");

  const road = wildRoadAccess(city, wild);
  if (!road.hasRoad || road.route.length === 0) return fail("wildlife_no_road");

  let habitatCell: number | undefined;
  if (command.action === "capture") {
    const cap = findHabitatForWildSpecies(city, wild.species);
    if (!cap.ok) return fail("wildlife_no_habitat");
    habitatCell = cap.habitatCell;
  }

  const mission: SafariMission = {
    id: wl.seq++,
    wildId: wild.id,
    action: command.action,
    phase: "driving_out",
    startCell: road.startCell,
    roadCell: road.roadCell,
    route: road.route,
    progress: 0,
    phaseTicks: 0,
    species: wild.species,
    ...(habitatCell !== undefined ? { habitatCell } : {}),
  };
  wl.missions.push(mission);
  city.revision += 1;
  return { ok: true, spent: 0, applied: [road.roadCell], rejected: [] };
}

function pickRoamTarget(city: CityState, animal: WildAnimalState): { x: number; y: number } {
  const seed = (city.gen?.seed ?? 42) ^ Math.imul(animal.id, 7919) ^ Math.imul(city.tick, 104729);
  for (let i = 0; i < 12; i += 1) {
    const angle = hash01(seed, i, 3) * Math.PI * 2;
    const radius = 1.5 + hash01(seed, i, 5) * 3.8;
    const tx = clamp(animal.homeX + Math.cos(angle) * radius, 2.5, city.width - 2.5);
    const ty = clamp(animal.homeY + Math.sin(angle) * radius, 2.5, city.height - 2.5);
    const gx = Math.floor(tx);
    const gy = Math.floor(ty);
    if (isWildLandCell(city, gx, gy)) return { x: round2(tx), y: round2(ty) };
  }
  return { x: animal.homeX, y: animal.homeY };
}

function moveAnimalToward(animal: WildAnimalState, tx: number, ty: number, speed: number): number {
  const dx = tx - animal.x;
  const dy = ty - animal.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.05) return dist;
  const step = Math.min(speed, dist);
  animal.x = round2(animal.x + (dx / dist) * step);
  animal.y = round2(animal.y + (dy / dist) * step);
  animal.heading = round2(Math.atan2(dx, dy));
  return dist - step;
}

export function stepWildlife(city: CityState): void {
  // Towns that still have some lose them
  if (!WILDLIFE.on && city.progress?.wildlife) delete city.progress.wildlife;
  const wl = ensureWildlife(city);
  if (!wl) return;

  // 1. Periodic spawning in unbuilt wilderness (initial spawn early at tick 25, then every 140 ticks).
  const shouldTrySpawn =
    (wl.animals.length === 0 && city.tick >= 25 && city.tick % 25 === 0) ||
    (wl.animals.length < MAX_WILD_ANIMALS && city.tick > 0 && city.tick % 140 === 0);
  if (shouldTrySpawn) {
    spawnWildAnimal(city);
  }

  // 2. Step Safari Missions.
  const finishedMissionIds = new Set<number>();
  const despawnAnimalIds = new Set<number>();

  for (const m of wl.missions) {
    const wild = wl.animals.find((a) => a.id === m.wildId);
    if (m.phase === "driving_out") {
      if (!wild) {
        finishedMissionIds.add(m.id);
        continue;
      }
      const lastIdx = Math.max(0, m.route.length - 1);
      m.progress = Math.min(lastIdx, round2(m.progress + SAFARI_TRUCK_CELLS_PER_TICK));
      if (m.progress >= lastIdx - 0.01) {
        m.progress = lastIdx;
        m.phase = "on_foot";
        m.phaseTicks = 0;
      }
    } else if (m.phase === "on_foot") {
      if (!wild) {
        finishedMissionIds.add(m.id);
        continue;
      }
      m.phaseTicks += 1;
      if (wild) {
        if (m.action === "chase") {
          // Halfway through on_foot, the animal bolts toward the map edge!
          if (m.phaseTicks === Math.floor(SAFARI_ON_FOOT_TICKS * 0.45)) {
            wild.mood = "fleeing";
            // Flee away from the road cell toward the nearest map border.
            const rx = (m.roadCell % city.width) + 0.5;
            const ry = Math.floor(m.roadCell / city.width) + 0.5;
            let dx = wild.x - rx;
            let dy = wild.y - ry;
            const len = Math.hypot(dx, dy) || 1;
            dx /= len;
            dy /= len;
            wild.targetX = round2(clamp(wild.x + dx * 18, 0.5, city.width - 0.5));
            wild.targetY = round2(clamp(wild.y + dy * 18, 0.5, city.height - 0.5));
          }
          if (wild.mood === "fleeing") {
            moveAnimalToward(wild, wild.targetX, wild.targetY, 0.42);
          }
        } else {
          // Capture: halfway through on_foot, rangers lead/load the animal onto the truck!
          const rx = (m.roadCell % city.width) + 0.5;
          const ry = Math.floor(m.roadCell / city.width) + 0.5;
          if (m.phaseTicks >= Math.floor(SAFARI_ON_FOOT_TICKS * 0.55)) {
            const rem = moveAnimalToward(wild, rx, ry, 0.35);
            if (rem < 0.7 || m.phaseTicks >= SAFARI_ON_FOOT_TICKS - 2) {
              wild.mood = "captured";
            }
          }
        }
      }

      if (m.phaseTicks >= SAFARI_ON_FOOT_TICKS) {
        if (m.action === "chase") {
          if (wild) despawnAnimalIds.add(wild.id);
          wl.lastAlert = {
            tick: city.tick,
            wildId: m.wildId,
            kind: "chased",
            species: m.species,
            cell: m.roadCell,
          };
          // Truck drives back home cleanly.
          m.phase = "returning";
          m.phaseTicks = 0;
        } else {
          if (wild) wild.mood = "captured";
          m.phase = "returning";
          m.phaseTicks = 0;
        }
      }
    } else if (m.phase === "returning") {
      m.progress = Math.max(0, round2(m.progress - SAFARI_TRUCK_CELLS_PER_TICK));
      if (m.progress <= 0.01) {
        m.progress = 0;
        finishedMissionIds.add(m.id);
        if (m.action === "capture") {
          despawnAnimalIds.add(m.wildId);
          const placed = captureWildAnimalIntoZoo(city, m.species, m.habitatCell);
          wl.lastAlert = {
            tick: city.tick,
            wildId: m.wildId,
            kind: placed.ok ? "captured" : "chased",
            species: m.species,
            cell: m.startCell,
            ...(placed.animalName ? { animalName: placed.animalName } : {}),
            ...(placed.habitatName ? { habitatName: placed.habitatName } : {}),
          };
        }
      }
    }
  }

  if (finishedMissionIds.size > 0) {
    wl.missions = wl.missions.filter((m) => !finishedMissionIds.has(m.id));
  }
  if (despawnAnimalIds.size > 0) {
    wl.animals = wl.animals.filter((a) => !despawnAnimalIds.has(a.id));
    despawnAnimalIds.clear();
  }

  // 3. Step free-roaming wild animals & check building proximity threat.
  const missionByWild = new Map<number, SafariMission>();
  for (const m of wl.missions) missionByWild.set(m.wildId, m);

  for (const animal of wl.animals) {
    if (animal.mood === "captured") {
      if (!missionByWild.has(animal.id)) despawnAnimalIds.add(animal.id);
      continue;
    }
    const m = missionByWild.get(animal.id);
    if (m && m.phase === "on_foot") continue;
    if (animal.mood === "fleeing") {
      const rem = moveAnimalToward(animal, animal.targetX, animal.targetY, 0.42);
      if (rem < 0.25) despawnAnimalIds.add(animal.id);
      continue;
    }

    const threat = nearestThreatenedBuilding(city, animal.x, animal.y, WILD_THREAT_RADIUS);
    if (threat) {
      const bx = (threat.cell % city.width) + 0.5;
      const by = Math.floor(threat.cell / city.width) + 0.5;
      if (animal.aggressive || threat.dist <= 3.0) {
        animal.mood = "attacking";
        animal.targetCell = threat.cell;
        // Circle / lunge near the threatened building without standing directly inside it.
        const angle = (city.tick * 0.22 + animal.id * 1.7) % (Math.PI * 2);
        const goalX = clamp(bx + Math.cos(angle) * 1.15, 1.5, city.width - 1.5);
        const goalY = clamp(by + Math.sin(angle) * 1.15, 1.5, city.height - 1.5);
        moveAnimalToward(animal, goalX, goalY, 0.26);

        // Emit periodic attack alert (cooldown 85 ticks) — fair & fun, not game-breaking.
        if (animal.attackTick === undefined || city.tick - animal.attackTick >= 85) {
          animal.attackTick = city.tick;
          wl.lastAlert = {
            tick: city.tick,
            wildId: animal.id,
            kind: "attack",
            species: animal.species,
            cell: threat.cell,
          };
        }
      } else {
        animal.mood = "agitated";
        animal.targetCell = threat.cell;
        // Pace restlessly near the edge.
        if (Math.hypot(animal.targetX - animal.x, animal.targetY - animal.y) < 0.35 || city.tick % 25 === 0) {
          const picked = pickRoamTarget(city, animal);
          animal.targetX = picked.x;
          animal.targetY = picked.y;
        }
        moveAnimalToward(animal, animal.targetX, animal.targetY, 0.18);
      }
    } else {
      animal.mood = "calm";
      delete animal.targetCell;
      const dist = Math.hypot(animal.targetX - animal.x, animal.targetY - animal.y);
      if (dist < 0.25) {
        if ((city.tick + animal.id * 13) % 18 === 0) {
          const picked = pickRoamTarget(city, animal);
          animal.targetX = picked.x;
          animal.targetY = picked.y;
        }
      } else {
        moveAnimalToward(animal, animal.targetX, animal.targetY, 0.13);
      }
    }
  }

  if (despawnAnimalIds.size > 0) {
    wl.animals = wl.animals.filter((a) => !despawnAnimalIds.has(a.id));
  }
}
