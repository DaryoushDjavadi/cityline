/**
 * Headless simulation for Cityline forest wildlife & hunting ("Jagen", Phase 1).
 *
 * Performance rules:
 * - Forest spawn anchors are cached per city revision/seed; never scanned every frame.
 * - Only simulates a small local pool of animals (<= 22) around the player or build camera.
 * - Pure math: testable in Node without Three.js or DOM.
 */

import {
  CELL_SIZE,
  ServiceKind,
  Zone,
  cellIndex,
  cellToWorld,
  cityGroundY,
  cityTreeAt,
  isWater,
  windAt,
  windDirAt,
  worldToCell,
  type CityState,
} from "../../../shared/src/index.ts";
import {
  HUNTING_SPECIES,
  HUNTING_SPECIES_BY_KIND,
  type HuntingAnimalKind,
  HUNTING_WEAPON_BY_ID,
  type HuntingLureDef,
  type HuntingSpeciesDef,
  type HuntingStore,
  type HuntingWeaponDef,
} from "./huntingStore.ts";

export type AnimalAiState = "graze" | "walk" | "alert" | "flee" | "chase" | "fallen";

export interface HuntingAnimal {
  id: number;
  kind: HuntingAnimalKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  state: AnimalAiState;
  stateTimer: number;
  /** Target world point for walking/fleeing. */
  tx: number;
  tz: number;
  /** Animation phase for walking/hopping. */
  phase: number;
  /** 0..1.45 stylized tip-over & disappear progress (NO blood). */
  fallProgress: number;
  /** Individual size/weight factor (0..1). */
  sizeRoll: number;
  /** Cooldown before a hostile predator can strike again (seconds). */
  attackCooldown: number;
  /** Optional pack id for wolves/flocks. */
  packId: number;
}

export interface HunterSenseInput {
  active: boolean;
  x: number;
  y: number;
  z: number;
  /** Current horizontal movement speed (m/s). */
  speed: number;
  sneaking: boolean;
  /** True during the frame a shot was fired. */
  shotFired?: boolean;
  /** Noise radius of the shot fired this frame (metres; bow is quiet ~14 m). */
  shotNoiseRadius?: number;
  /** Camouflage multiplier on hearing/smell radii (1 = normal, 0.65 = forest, 0.45 = pro). */
  camoFactor?: number;
  /** True when the hunter is elevated on a HuntingStand (Hochsitz): −55 % scent & hearing. */
  onStand?: boolean;
}

export interface PredatorAttackEvent {
  animalId: number;
  kind: HuntingAnimalKind;
  name: string;
  penaltyCoins: number;
}

export interface ShotHitResult {
  hit: true;
  animal: HuntingAnimal;
  distanceM: number;
  weightKg: number;
  sizeCm: number;
  coins: number;
  points: number;
}

export interface ShotMissResult {
  hit: false;
}

export type ShotResult = ShotHitResult | ShotMissResult;

export interface ForestAnchor {
  x: number;
  z: number;
  nearWater: boolean;
}

export interface SenseCheck {
  heard: boolean;
  smelled: boolean;
  detected: boolean;
}

/** Max active animals simulated near the focus point at once. */
export const MAX_LOCAL_ANIMALS = 22;
/** Active simulation radius around player / build camera (metres). */
export const SIM_RADIUS = 115;
/** Despawn radius for distant animals (metres). */
export const DESPAWN_RADIUS = 148;
/** Stock lost per animal shot (overhunting empties the forest). */
export const STOCK_LOSS_PER_KILL = 0.085;
/** Stock regrowth rate per second when not overhunted. */
export const STOCK_REGROWTH_PER_SEC = 0.0045;
/** Maximum shot range (metres). */
export const MAX_SHOT_RANGE = 125;

/** Convert city tick (600 ticks = 24 h) to hour 0..24. */
export function cityHourOf(city: CityState, overrideHour?: number | null): number {
  if (typeof overrideHour === "number" && Number.isFinite(overrideHour)) {
    return ((overrideHour % 24) + 24) % 24;
  }
  return ((((city.tick % 600) + 600) % 600) / 600) * 24;
}

/** Dusk/dawn (17-21h or 5-8h) brings extra game; night (21-5h) brings boar & wolves. */
export function timePeriodOf(hour: number): "day" | "dusk" | "night" {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 21 || h < 5) return "night";
  if ((h >= 17 && h < 21) || (h >= 5 && h < 8)) return "dusk";
  return "day";
}

/** Step wildlife stock regrowth (pure, unit-testable). */
export function stepWildlifeRegrowth(stock: number, dt: number): number {
  if (dt <= 0) return Math.max(0, Math.min(1, stock));
  const clamped = Math.max(0, Math.min(1, stock));
  if (clamped >= 1) return 1;
  const factor = clamped < 0.15 ? 0.55 : 1;
  return Math.min(1, clamped + STOCK_REGROWTH_PER_SEC * factor * dt);
}

/**
 * Pure sensing check: does an animal hear or smell the hunter?
 * - Hearing depends on hunter speed and sneaking state.
 * - Smell uses wind direction (windDirX, windDirZ) & wind power: hunter upwind carries scent.
 */
export function senseHunter(
  animalX: number,
  animalZ: number,
  spec: HuntingSpeciesDef,
  hunter: HunterSenseInput,
  windDirX: number,
  windDirZ: number,
  windPower: number,
): SenseCheck {
  if (!hunter.active) return { heard: false, smelled: false, detected: false };
  const dx = animalX - hunter.x;
  const dz = animalZ - hunter.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return { heard: true, smelled: true, detected: true };

  let noiseMult = 0.28;
  if (hunter.speed > 0.4) {
    if (hunter.sneaking) noiseMult = 0.34;
    else if (hunter.speed > 7.2) noiseMult = 1.75;
    else noiseMult = 1.0;
  }
  const standMult = hunter.onStand ? 0.45 : 1;
  const camo = Math.max(0.2, Math.min(1, (hunter.camoFactor ?? 1) * standMult));
  const shotNoise = hunter.shotNoiseRadius ?? 58;
  const effectiveHear = spec.hearRadius * noiseMult * camo;
  const heard = dist <= effectiveHear || (!!hunter.shotFired && dist <= shotNoise);

  const dirToAnimalX = dx / dist;
  const dirToAnimalZ = dz / dist;
  const downwindDot = dirToAnimalX * windDirX + dirToAnimalZ * windDirZ;
  const effectiveSmell = spec.smellRadius * (0.55 + 0.75 * Math.max(0, Math.min(1.5, windPower))) * camo;
  const smelled = downwindDot > 0.35 && dist <= effectiveSmell * (0.55 + 0.45 * downwindDot);

  return { heard, smelled, detected: heard || smelled };
}

/**
 * Pure arcade ray-sphere hit test ONLY against active hunting animals.
 * Never touches residents, cars, or buildings.
 */
export function evaluateHuntingShot(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  animals: readonly HuntingAnimal[],
  maxRange?: number,
  aimAssistBonus?: number,
  weapon: HuntingWeaponDef = HUNTING_WEAPON_BY_ID.rifle_basic,
  sneaking = false,
): ShotResult {
  const dirLen = Math.hypot(dirX, dirY, dirZ);
  if (dirLen < 1e-6) return { hit: false };
  const dx = dirX / dirLen;
  const dy = dirY / dirLen;
  const dz = dirZ / dirLen;

  const effRange = maxRange ?? weapon.maxRange;
  const baseAim = aimAssistBonus ?? weapon.aimAssistBonus;
  let best: HuntingAnimal | null = null;
  let bestT = effRange;

  for (const a of animals) {
    if (a.state === "fallen") continue;
    const spec = HUNTING_SPECIES_BY_KIND[a.kind];
    const cx = a.x;
    const cy = a.y + spec.hitHeight;
    const cz = a.z;
    const ocx = cx - originX;
    const ocy = cy - originY;
    const ocz = cz - originZ;
    const proj = ocx * dx + ocy * dy + ocz * dz;
    if (proj < 1.0 || proj > bestT) continue;
    const px = originX + dx * proj - cx;
    const py = originY + dy * proj - cy;
    const pz = originZ + dz * proj - cz;
    const perpSq = px * px + py * py + pz * pz;
    const isBird = a.kind === "duck" || a.kind === "pheasant";
    const r = spec.hitRadius + baseAim + (isBird ? weapon.birdAimBonus : 0) + Math.min(0.35, proj * 0.004);
    if (perpSq <= r * r) {
      bestT = proj;
      best = a;
    }
  }

  if (!best) return { hit: false };
  const spec = HUNTING_SPECIES_BY_KIND[best.kind];
  const weightKg = Number(
    (spec.minWeightKg + (spec.maxWeightKg - spec.minWeightKg) * best.sizeRoll).toFixed(1),
  );
  const sizeCm = Math.round(spec.minSizeCm + (spec.maxSizeCm - spec.minSizeCm) * best.sizeRoll);
  const isBird = best.kind === "duck" || best.kind === "pheasant";
  const distBonus = bestT >= 45 ? 1.25 * weapon.longShotPointsMult : 1;
  const sneakBonus = sneaking ? weapon.sneakPointsMult : 1;
  const birdMult = isBird ? weapon.birdRewardMult : 1;
  const coins = Math.round(spec.coins * birdMult);
  const points = Math.round(spec.points * (0.85 + 0.35 * best.sizeRoll) * distBonus * sneakBonus * birdMult);
  return {
    hit: true,
    animal: best,
    distanceM: Math.round(bestT),
    weightKg,
    sizeCm,
    coins,
    points,
  };
}

/** Collect forest anchors once per city revision (coarse stride = 2 cells for speed). */
export function scanForestAnchors(city: CityState): ForestAnchor[] {
  const anchors: ForestAnchor[] = [];
  const stride = 2;
  for (let y = 2; y < city.height - 2; y += stride) {
    for (let x = 2; x < city.width - 2; x += stride) {
      const tree = cityTreeAt(city, x, y);
      if (!tree) continue;
      let nearWater = false;
      for (let oy = -2; oy <= 2 && !nearWater; oy += 2) {
        for (let ox = -2; ox <= 2 && !nearWater; ox += 2) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx >= 0 && nx < city.width && ny >= 0 && ny < city.height) {
            if (isWater(city, cellIndex(city, nx, ny))) nearWater = true;
          }
        }
      }
      anchors.push({ x: tree.x, z: tree.z, nearWater });
    }
  }
  return anchors;
}


export interface HuntingDogState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
  mode: "follow" | "track" | "point";
  targetKind: HuntingAnimalKind | null;
  targetDistM: number;
  targetDirDeg: number;
}

/** Find a HuntingStand (Hochsitz) within maxDistM of (x, z), returning its cell center & ground height. */
export function findNearbyHuntingStand(
  city: CityState,
  x: number,
  z: number,
  maxDistM = 6.2,
): { cell: number; x: number; z: number; deckY: number } | null {
  const c = worldToCell(city, x, z);
  if (!c) return null;
  let best: { cell: number; x: number; z: number; deckY: number; d: number } | null = null;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const idx = cellIndex(city, nx, ny);
      if (city.services[idx] !== ServiceKind.HuntingStand) continue;
      const w = cellToWorld(city, nx, ny);
      const d = Math.hypot(w.x - x, w.z - z);
      if (d <= maxDistM && (!best || d < best.d)) {
        best = { cell: idx, x: w.x, z: w.z, deckY: cityGroundY(city, w.x, w.z) + 4.85, d };
      }
    }
  }
  return best ? { cell: best.cell, x: best.x, z: best.z, deckY: best.deckY } : null;
}


export interface BoarRaidState {
  active: boolean;
  farmX: number;
  farmZ: number;
  boarIds: number[];
  remaining: number;
  rewardCoins: number;
}

export class HuntingSim {
  readonly animals: HuntingAnimal[] = [];
  readonly dog: HuntingDogState = { active: false, x: 0, y: 0, z: 0, yaw: 0, phase: 0, mode: "follow", targetKind: null, targetDistM: 0, targetDirDeg: 0 };
  private nextId = 1;
  private nextPackId = 1;
  private anchors: ForestAnchor[] = [];
  private cachedCity: CityState | null = null;
  private cachedRev = -1;
  private spawnTimer = 0;
  private rngState = 0x9e3779b9;
  private lure: { x: number; z: number; radius: number; remaining: number; kinds?: readonly HuntingAnimalKind[] } | null = null;
  private lureCooldown = 0;
  readonly boarRaid: BoarRaidState = { active: false, farmX: 0, farmZ: 0, boarIds: [], remaining: 0, rewardCoins: 90 };
  private raidCooldown = 210;
  whiteStagSighting: { x: number; z: number } | null = null;

  constructor(readonly store: HuntingStore) {}

  private rand(): number {
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 0xffffffff;
  }

  private ensureAnchors(city: CityState): void {
    const rev = city.revision ?? 0;
    if (this.cachedCity !== city || this.cachedRev !== rev) {
      const isNewCity = this.cachedCity !== city;
      this.cachedCity = city;
      this.cachedRev = rev;
      this.anchors = scanForestAnchors(city);
      if (isNewCity) {
        const key = String(city.gen?.seed ?? 1) + ":" + String(city.width) + "x" + String(city.height);
        this.store.resetForCity(key);
        this.animals.length = 0;
        this.rngState = (((city.gen?.seed ?? 1) * 2654435761) >>> 0) || 0x12345678;
      }
    }
  }

  get forestAnchorCount(): number {
    return this.anchors.length;
  }

  /** Find a forest anchor near (x, z), useful for quick test/playtest positioning. */
  nearestForestAnchor(x: number, z: number): ForestAnchor | null {
    let best: ForestAnchor | null = null;
    let bestD = Infinity;
    for (const a of this.anchors) {
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  private pickSpecies(period: "day" | "dusk" | "night", nearWater: boolean): HuntingSpeciesDef {
    let total = 0;
    const weights: number[] = [];
    for (const s of HUNTING_SPECIES) {
      let w = s.weight;
      if (s.nearWater && !nearWater) w *= 0.25;
      if (s.nearWater && nearWater) w *= 2.8;
      if (period === "dusk") {
        if (s.timePref === "dusk") w *= 1.85;
      } else if (period === "night") {
        if (s.kind === "boar" || s.kind === "wolf") w *= 3.2;
        else if (s.kind === "duck" || s.kind === "pheasant") w *= 0.35;
      } else {
        if (s.kind === "wolf") w *= 0.45;
        if (s.kind === "boar") w *= 0.7;
      }
      weights.push(w);
      total += w;
    }
    let roll = this.rand() * total;
    for (let i = 0; i < HUNTING_SPECIES.length; i += 1) {
      roll -= weights[i]!;
      if (roll <= 0) return HUNTING_SPECIES[i]!;
    }
    return HUNTING_SPECIES[0]!;
  }

  targetCount(period: "day" | "dusk" | "night"): number {
    const stock = this.store.getStock();
    if (stock <= 0.04 || this.anchors.length === 0) return 0;
    const base = period === "dusk" ? 18 : period === "night" ? 14 : 12;
    return Math.min(MAX_LOCAL_ANIMALS, Math.max(1, Math.round(base * stock)));
  }

  private trySpawnNear(city: CityState, focusX: number, focusZ: number, period: "day" | "dusk" | "night", minDist = 16): boolean {
    if (this.anchors.length === 0) return false;
    let chosen: ForestAnchor | null = null;
    for (let tries = 0; tries < 24; tries += 1) {
      const a = this.anchors[Math.floor(this.rand() * this.anchors.length)]!;
      const d = Math.hypot(a.x - focusX, a.z - focusZ);
      if (d >= minDist && d <= SIM_RADIUS - 8) {
        chosen = a;
        break;
      }
    }
    if (!chosen) return false;
    const spec = this.pickSpecies(period, chosen.nearWater);
    const count =
      spec.packMin === spec.packMax
        ? spec.packMin
        : spec.packMin + Math.floor(this.rand() * (spec.packMax - spec.packMin + 1));
    const packId = count > 1 ? this.nextPackId++ : 0;
    for (let i = 0; i < count && this.animals.length < MAX_LOCAL_ANIMALS; i += 1) {
      const ang = this.rand() * Math.PI * 2;
      const spread = i === 0 ? 0 : 2.2 + this.rand() * 3.8;
      const x = chosen.x + Math.cos(ang) * spread;
      const z = chosen.z + Math.sin(ang) * spread;
      const cell = worldToCell(city, x, z);
      if (!cell || isWater(city, cellIndex(city, cell.x, cell.y))) continue;
      const y = cityGroundY(city, x, z);
      if (spec.kind === "white_stag") this.whiteStagSighting = { x, z };
      this.animals.push({
        id: this.nextId++,
        kind: spec.kind,
        x,
        y,
        z,
        yaw: this.rand() * Math.PI * 2,
        speed: 0,
        state: "graze",
        stateTimer: 1.5 + this.rand() * 4,
        tx: x,
        tz: z,
        phase: this.rand() * Math.PI * 2,
        fallProgress: 0,
        sizeRoll: this.rand(),
        attackCooldown: 0,
        packId,
      });
    }
    return true;
  }

  activateLure(x: number, z: number, lureDef: HuntingLureDef): { ok: boolean; attracted: number; cooldownLeft: number } {
    if (lureDef.id === "lure_none" || lureDef.radius <= 0) {
      return { ok: false, attracted: 0, cooldownLeft: 0 };
    }
    if (this.lureCooldown > 0.05) {
      return { ok: false, attracted: 0, cooldownLeft: Math.ceil(this.lureCooldown) };
    }
    this.lure = { x, z, radius: lureDef.radius, remaining: lureDef.durationSec, kinds: lureDef.kinds };
    this.lureCooldown = lureDef.cooldownSec;
    let attracted = 0;
    for (const a of this.animals) {
      if (a.state === "fallen" || a.state === "flee" || a.state === "chase") continue;
      if (HUNTING_SPECIES_BY_KIND[a.kind].hostile) continue;
      if (lureDef.kinds && !lureDef.kinds.includes(a.kind)) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d <= lureDef.radius && d > 8) {
        a.state = "walk";
        a.stateTimer = Math.max(a.stateTimer, 5);
        a.tx = x + (a.x - x) * (7 / d);
        a.tz = z + (a.z - z) * (7 / d);
        attracted += 1;
      }
    }
    return { ok: true, attracted, cooldownLeft: 0 };
  }

  getLureCooldown(): number {
    return Math.max(0, this.lureCooldown);
  }

  isLureActive(): boolean {
    return this.lure !== null && this.lure.remaining > 0;
  }

  fireShot(
    originX: number,
    originY: number,
    originZ: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    weapon: HuntingWeaponDef = HUNTING_WEAPON_BY_ID.rifle_basic,
    sneaking = false,
  ): ShotResult {
    const result = evaluateHuntingShot(originX, originY, originZ, dirX, dirY, dirZ, this.animals, undefined, undefined, weapon, sneaking);
    if (result.hit) {
      result.animal.state = "fallen";
      result.animal.fallProgress = 0;
      result.animal.speed = 0;
      this.store.setStock(Math.max(0, this.store.getStock() - STOCK_LOSS_PER_KILL));
    }
    for (const a of this.animals) {
      if (a.state === "fallen") continue;
      if (result.hit && a.id === result.animal.id) continue;
      const d = Math.hypot(a.x - originX, a.z - originZ);
      const spookR = weapon.noiseRadius;
      if (d <= spookR) {
        const spec = HUNTING_SPECIES_BY_KIND[a.kind];
        if (spec.hostile && d <= Math.min(26, spookR)) {
          a.state = "chase";
          a.stateTimer = 7;
        } else {
          this.setFleeFrom(a, originX, originZ, 6 + this.rand() * 4);
        }
      }
    }
    return result;
  }

  private setFleeFrom(a: HuntingAnimal, fromX: number, fromZ: number, duration: number): void {
    const dx = a.x - fromX;
    const dz = a.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    const jitter = (this.rand() - 0.5) * 0.55;
    const baseAng = Math.atan2(dx / len, dz / len) + jitter;
    a.state = "flee";
    a.stateTimer = duration;
    a.tx = a.x + Math.sin(baseAng) * 45;
    a.tz = a.z + Math.cos(baseAng) * 45;
  }

  update(
    dt: number,
    city: CityState,
    focusX: number,
    focusZ: number,
    hunter: HunterSenseInput,
    overrideHour?: number | null,
  ): PredatorAttackEvent | null {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    if (clampedDt <= 0) return null;

    this.ensureAnchors(city);
    this.store.setStock(stepWildlifeRegrowth(this.store.getStock(), clampedDt));
    if (this.lureCooldown > 0) this.lureCooldown = Math.max(0, this.lureCooldown - clampedDt);
    if (this.lure) {
      this.lure.remaining -= clampedDt;
      if (this.lure.remaining <= 0) this.lure = null;
    }

    const hour = cityHourOf(city, overrideHour);
    const period = timePeriodOf(hour);
    const windAngle = windDirAt(city.tick);
    const windDirX = Math.cos(windAngle);
    const windDirZ = Math.sin(windAngle);
    const windPower = windAt(city.tick);

    for (let i = this.animals.length - 1; i >= 0; i -= 1) {
      const a = this.animals[i]!;
      if (a.state === "fallen") {
        a.fallProgress += clampedDt * 1.15;
        if (a.fallProgress >= 1.45) {
          this.animals.splice(i, 1);
        }
        continue;
      }
      if (Math.hypot(a.x - focusX, a.z - focusZ) > DESPAWN_RADIUS) {
        this.animals.splice(i, 1);
      }
    }

    const target = this.targetCount(period);
    this.spawnTimer -= clampedDt;
    if (this.animals.length < target && this.spawnTimer <= 0) {
      const batch = this.animals.length < Math.min(6, target) ? 3 : 1;
      for (let b = 0; b < batch && this.animals.length < target; b += 1) {
        this.trySpawnNear(city, focusX, focusZ, period, hunter.active ? 22 : 8);
      }
      this.spawnTimer = 1.2;
    }

    let attackEvent: PredatorAttackEvent | null = null;
    const halfW = (city.width * CELL_SIZE) / 2 - CELL_SIZE * 2;
    const halfH = (city.height * CELL_SIZE) / 2 - CELL_SIZE * 2;

    for (const a of this.animals) {
      if (a.state === "fallen") continue;
      if (a.attackCooldown > 0) a.attackCooldown = Math.max(0, a.attackCooldown - clampedDt);

      const spec = HUNTING_SPECIES_BY_KIND[a.kind];
      a.stateTimer -= clampedDt;

      if (hunter.active && a.state !== "flee" && a.state !== "chase") {
        const sense = senseHunter(a.x, a.z, spec, hunter, windDirX, windDirZ, windPower);
        if (sense.detected) {
          const dist = Math.hypot(a.x - hunter.x, a.z - hunter.z);
          if (spec.hostile && dist <= 22 && a.attackCooldown <= 0) {
            a.state = "chase";
            a.stateTimer = 8;
            if (a.packId > 0) {
              for (const mate of this.animals) {
                if (mate.packId === a.packId && mate.state !== "fallen") {
                  mate.state = "chase";
                  mate.stateTimer = 8;
                }
              }
            }
          } else if (a.state === "alert" && a.stateTimer <= 0.4) {
            this.setFleeFrom(a, hunter.x, hunter.z, 5.5 + this.rand() * 3.5);
          } else if (dist <= spec.hearRadius * 0.65 || sense.smelled) {
            this.setFleeFrom(a, hunter.x, hunter.z, 5.5 + this.rand() * 3.5);
          } else {
            a.state = "alert";
            a.stateTimer = 0.85;
            a.yaw = Math.atan2(hunter.x - a.x, hunter.z - a.z);
          }
        }
      }

      let moveSpeed = 0;
      if (this.lure && (a.state === "graze" || a.state === "walk") && !spec.hostile) {
        if (!this.lure.kinds || this.lure.kinds.includes(a.kind)) {
          const ld = Math.hypot(a.x - this.lure.x, a.z - this.lure.z);
          if (ld <= this.lure.radius && ld > 8.5) {
            a.state = "walk";
            a.tx = this.lure.x + (a.x - this.lure.x) * (7.5 / ld);
            a.tz = this.lure.z + (a.z - this.lure.z) * (7.5 / ld);
            if (a.stateTimer < 1.2) a.stateTimer = 2.5;
          }
        }
      }
      if (a.state === "graze") {
        moveSpeed = 0;
        if (a.stateTimer <= 0) {
          a.state = "walk";
          a.stateTimer = 3.5 + this.rand() * 5;
          const ang = this.rand() * Math.PI * 2;
          const r = 8 + this.rand() * 14;
          a.tx = Math.max(-halfW, Math.min(halfW, a.x + Math.sin(ang) * r));
          a.tz = Math.max(-halfH, Math.min(halfH, a.z + Math.cos(ang) * r));
        }
      } else if (a.state === "alert") {
        moveSpeed = 0;
        if (a.stateTimer <= 0) {
          if (hunter.active) this.setFleeFrom(a, hunter.x, hunter.z, 5 + this.rand() * 3);
          else {
            a.state = "graze";
            a.stateTimer = 2 + this.rand() * 3;
          }
        }
      } else if (a.state === "walk") {
        moveSpeed = spec.walkSpeed;
        const d = Math.hypot(a.tx - a.x, a.tz - a.z);
        if (d < 1.2 || a.stateTimer <= 0) {
          a.state = "graze";
          a.stateTimer = 2 + this.rand() * 4.5;
          moveSpeed = 0;
        }
      } else if (a.state === "flee") {
        moveSpeed = spec.fleeSpeed;
        if (a.stateTimer <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 2) {
          a.state = "graze";
          a.stateTimer = 2 + this.rand() * 3;
          moveSpeed = 0;
        }
      } else if (a.state === "chase") {
        if (!hunter.active || a.stateTimer <= 0 || Math.hypot(hunter.x - a.x, hunter.z - a.z) > 42) {
          a.state = "walk";
          a.stateTimer = 3;
          a.tx = a.x + (this.rand() - 0.5) * 16;
          a.tz = a.z + (this.rand() - 0.5) * 16;
        } else {
          a.tx = hunter.x;
          a.tz = hunter.z;
          moveSpeed = spec.fleeSpeed * 0.92;
          const dist = Math.hypot(hunter.x - a.x, hunter.z - a.z);
          if (dist < 1.85 && a.attackCooldown <= 0) {
            a.attackCooldown = 6;
            if (!attackEvent) {
              attackEvent = {
                animalId: a.id,
                kind: a.kind,
                name: spec.name,
                penaltyCoins: spec.penaltyCoins,
              };
            }
            this.setFleeFrom(a, hunter.x, hunter.z, 3.2);
          }
        }
      }

      a.speed = moveSpeed;
      if (moveSpeed > 0.05) {
        const dx = a.tx - a.x;
        const dz = a.tz - a.z;
        const targetYaw = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(targetYaw - a.yaw), Math.cos(targetYaw - a.yaw));
        a.yaw += diff * Math.min(1, clampedDt * 8);
        const nx = Math.max(-halfW, Math.min(halfW, a.x + Math.sin(a.yaw) * moveSpeed * clampedDt));
        const nz = Math.max(-halfH, Math.min(halfH, a.z + Math.cos(a.yaw) * moveSpeed * clampedDt));
        const cell = worldToCell(city, nx, nz);
        if (cell && !isWater(city, cellIndex(city, cell.x, cell.y))) {
          a.x = nx;
          a.z = nz;
          a.y = cityGroundY(city, nx, nz);
        } else {
          a.yaw += Math.PI * 0.7;
          a.tx = a.x + Math.sin(a.yaw) * 12;
          a.tz = a.z + Math.cos(a.yaw) * 12;
        }
        a.phase += clampedDt * (moveSpeed > spec.walkSpeed * 1.5 ? 12 : 6.5);
      } else {
        a.phase += clampedDt * 1.5;
      }
    }

    return attackEvent;
  }


  /** Coop sync: apply a partner's kill to the nearest matching animal so both players see it fall. */
  applyRemoteKill(kind: string, x: number, z: number): boolean {
    let best: HuntingAnimal | null = null;
    let bestD = 18;
    for (const a of this.animals) {
      if (a.state === "fallen" || a.kind !== kind) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    if (best) {
      best.state = "fallen";
      best.fallProgress = 0;
      best.speed = 0;
    }
    this.applyRemoteSpook(x, z, 52);
    return best !== null;
  }

  /** Coop sync: a partner fired a loud shot at (x, z) — spook nearby animals. */
  applyRemoteSpook(x: number, z: number, radius = 58): void {
    const r = Math.max(5, Math.min(120, radius));
    for (const a of this.animals) {
      if (a.state === "fallen") continue;
      if (Math.hypot(a.x - x, a.z - z) <= r) {
        this.setFleeFrom(a, x, z, 5 + this.rand() * 3);
      }
    }
  }

  /** Coop sync: a partner activated a lure at (x, z) — draw nearby non-hostile animals. */
  applyRemoteLure(x: number, z: number, radius = 55): void {
    const r = Math.max(8, Math.min(120, radius));
    for (const a of this.animals) {
      if (a.state === "fallen" || a.state === "flee" || a.state === "chase") continue;
      if (HUNTING_SPECIES_BY_KIND[a.kind].hostile) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d <= r && d > 8) {
        a.state = "walk";
        a.stateTimer = Math.max(a.stateTimer, 5);
        a.tx = x + (a.x - x) * (7 / d);
        a.tz = z + (a.z - z) * (7 / d);
      }
    }
  }


  setDogActive(on: boolean, hunterX = 0, hunterZ = 0, city?: CityState): void {
    this.dog.active = on;
    if (on) {
      this.dog.x = hunterX + 1.8;
      this.dog.z = hunterZ + 1.2;
      this.dog.y = city ? cityGroundY(city, this.dog.x, this.dog.z) : this.dog.y;
      this.dog.mode = "follow";
      this.dog.targetKind = null;
      this.dog.targetDistM = 0;
    }
  }

  /** Step the hunting dog: tracks & points toward the nearest active game within 85 m. */
  updateDog(dt: number, city: CityState, hunterX: number, hunterZ: number, hunterYaw: number): void {
    if (!this.dog.active) return;
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    if (clampedDt <= 0) return;

    let nearest: HuntingAnimal | null = null;
    let nearestD = 85;
    for (const a of this.animals) {
      if (a.state === "fallen") continue;
      const d = Math.hypot(a.x - hunterX, a.z - hunterZ);
      if (d < nearestD) {
        nearestD = d;
        nearest = a;
      }
    }

    let tx = hunterX + Math.sin(hunterYaw + 0.7) * 2.4;
    let tz = hunterZ + Math.cos(hunterYaw + 0.7) * 2.4;
    let speed = 5.4;

    if (nearest) {
      this.dog.targetKind = nearest.kind;
      this.dog.targetDistM = Math.round(nearestD);
      const angToTarget = Math.atan2(nearest.x - hunterX, nearest.z - hunterZ);
      this.dog.targetDirDeg = ((angToTarget - hunterYaw) * 180) / Math.PI;
      const dogToTarget = Math.hypot(nearest.x - this.dog.x, nearest.z - this.dog.z);
      const dogToHunter = Math.hypot(this.dog.x - hunterX, this.dog.z - hunterZ);
      if (dogToTarget <= 9.5) {
        this.dog.mode = "point";
        this.dog.yaw = Math.atan2(nearest.x - this.dog.x, nearest.z - this.dog.z);
        speed = 0;
      } else if (dogToHunter > 22) {
        // Wait partway along the line between hunter and game
        this.dog.mode = "point";
        this.dog.yaw = Math.atan2(nearest.x - this.dog.x, nearest.z - this.dog.z);
        speed = 0;
      } else {
        this.dog.mode = "track";
        tx = nearest.x;
        tz = nearest.z;
        speed = 6.2;
      }
    } else {
      this.dog.targetKind = null;
      this.dog.targetDistM = 0;
      this.dog.mode = "follow";
      const dHunter = Math.hypot(tx - this.dog.x, tz - this.dog.z);
      if (dHunter < 1.6) speed = 0;
      else if (dHunter > 32) {
        this.dog.x = tx;
        this.dog.z = tz;
        speed = 0;
      }
    }

    if (speed > 0.1) {
      const dx = tx - this.dog.x;
      const dz = tz - this.dog.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25) {
        const targetYaw = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(targetYaw - this.dog.yaw), Math.cos(targetYaw - this.dog.yaw));
        this.dog.yaw += diff * Math.min(1, clampedDt * 10);
        const step = Math.min(dist, speed * clampedDt);
        const nx = this.dog.x + (dx / dist) * step;
        const nz = this.dog.z + (dz / dist) * step;
        const cell = worldToCell(city, nx, nz);
        if (cell && !isWater(city, cellIndex(city, cell.x, cell.y))) {
          this.dog.x = nx;
          this.dog.z = nz;
        }
      }
      this.dog.phase += clampedDt * 11;
    } else {
      this.dog.phase += clampedDt * 3.5;
    }
    this.dog.y = cityGroundY(city, this.dog.x, this.dog.z);
  }


  /** Start a wild-boar crop-damage event on a city Farm cell (returns true if started). */
  triggerBoarRaid(city: CityState): boolean {
    if (this.boarRaid.active) return false;
    const farmCells: number[] = [];
    for (let i = 0; i < city.zones.length; i += 1) {
      if (city.zones[i] === Zone.Farm && city.levels[i] > 0) farmCells.push(i);
    }
    if (farmCells.length === 0) return false;
    const chosen = farmCells[Math.floor(this.rand() * farmCells.length)]!;
    const cx = chosen % city.width;
    const cy = Math.floor(chosen / city.width);
    const w = cellToWorld(city, cx, cy);
    const ids: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const ang = (i / 3) * Math.PI * 2 + 0.3;
      const b = this.spawnAt(city, "boar", w.x + Math.cos(ang) * 4.5, w.z + Math.sin(ang) * 4.5, ang);
      ids.push(b.id);
    }
    this.boarRaid.active = true;
    this.boarRaid.farmX = w.x;
    this.boarRaid.farmZ = w.z;
    this.boarRaid.boarIds = ids;
    this.boarRaid.remaining = 120;
    this.raidCooldown = 360;
    return true;
  }

  /** Step an active boar crop-damage raid; returns "cleared" when all raiding boars are driven off or shot, "expired" on timeout, or null. */
  stepBoarRaid(dt: number, city: CityState, allowAutoStart = true): "started" | "cleared" | "expired" | null {
    const clampedDt = Math.min(0.1, Math.max(0, dt));
    if (!this.boarRaid.active) {
      if (!allowAutoStart) return null;
      this.raidCooldown -= clampedDt;
      if (this.raidCooldown <= 0) {
        this.raidCooldown = 240;
        if (this.triggerBoarRaid(city)) return "started";
      }
      return null;
    }
    this.boarRaid.remaining -= clampedDt;
    // Filter out boars that were shot (fallen/removed) or driven > 26 m away from the farm
    this.boarRaid.boarIds = this.boarRaid.boarIds.filter((id) => {
      const a = this.animals.find((x) => x.id === id);
      if (!a || a.state === "fallen") return false;
      const distFromFarm = Math.hypot(a.x - this.boarRaid.farmX, a.z - this.boarRaid.farmZ);
      return distFromFarm <= 26;
    });
    if (this.boarRaid.boarIds.length === 0) {
      this.boarRaid.active = false;
      return "cleared";
    }
    if (this.boarRaid.remaining <= 0) {
      this.boarRaid.active = false;
      this.boarRaid.boarIds = [];
      return "expired";
    }
    return null;
  }

  /** Helper for tests & screenshots: spawn a specific animal at an exact world point. */
  spawnAt(city: CityState, kind: HuntingAnimalKind, x: number, z: number, yaw = 0): HuntingAnimal {
    this.ensureAnchors(city);
    const y = cityGroundY(city, x, z);
    const animal: HuntingAnimal = {
      id: this.nextId++,
      kind,
      x,
      y,
      z,
      yaw,
      speed: 0,
      state: "graze",
      stateTimer: 5,
      tx: x,
      tz: z,
      phase: 0,
      fallProgress: 0,
      sizeRoll: 0.65,
      attackCooldown: 0,
      packId: 0,
    };
    this.animals.push(animal);
    return animal;
  }
}
