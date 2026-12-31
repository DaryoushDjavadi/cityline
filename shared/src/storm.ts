/**
 * Visible storm & tornado simulation state (pure shared logic, zero Three.js).
 *
 * Ties into the existing `Sturmwarnung` city event (prepared = less damage),
 * drives pre-storm evacuation, dark sky / heavy rain / wind / lightning / hail /
 * coastal & river flooding, post-storm huge surf waves, and a clean in-session
 * building-damage interface (ready for future save persistence if approved).
 */
import { CELL_SIZE, cellCoords, cellIndex, cellToWorld } from "./grid.ts";
import { isWater } from "./city.ts";
import { cellHeight } from "./terrain.ts";
import { ServiceKind, Zone, type CityState } from "./types.ts";

export type StormKind = "storm" | "tornado";
export type StormPhase = "idle" | "warning" | "active" | "aftermath";
export type StormDamageCause = "lightning" | "flood" | "wind" | "tornado";

/** Cells protected around each Dike (Deich) against coastal & river flooding. */
export const DIKE_PROTECT_RADIUS = 4;
/** Cells protected around each Lightning Rod (Blitzableiter) against lightning strikes. */
export const LIGHTNING_ROD_RADIUS = 6;

/** Default phase durations in real seconds. */
export const STORM_WARNING_SECS = 10;
export const STORM_ACTIVE_SECS = 55;
export const TORNADO_ACTIVE_SECS = 48;
/** Post-storm huge surf waves last 3.5 minutes (210 s), tapering over the last 30 s. */
export const STORM_AFTERMATH_SECS = 210;
export const STORM_WAVE_BOOST_MAX = 1.68;

export interface LightningStrike {
  id: number;
  x: number;
  y: number;
  z: number;
  cell: number;
  /** True when a Lightning Rod safely intercepted and grounded the bolt. */
  groundedByRod: boolean;
  /** Remaining visual lifetime in seconds. */
  life: number;
  maxLife: number;
  seed: number;
}

export interface TornadoPathState {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  strength: number;
  /** World-space waypoints the funnel follows across the city. */
  waypoints: { x: number; z: number }[];
  waypointIndex: number;
}

export interface DamagedBuilding {
  cell: number;
  severity: 1 | 2 | 3;
  cause: StormDamageCause;
  /** Cost in € charged when construction workers repair this building. */
  repairCost: number;
  /** 0 = freshly damaged, 1 = fully repaired. */
  progress: number;
  /** True once repair cost has been deducted from city funds. */
  paid: boolean;
  createdAt: number;
}

/**
 * Clean interface for lasting building damage & repair state.
 * Currently backed by in-session memory; can be persisted later via an optional
 * `progress.stormDamage?: DamagedBuilding[]` save field once approved.
 */
export interface StormDamageStore {
  list(): readonly DamagedBuilding[];
  get(cell: number): DamagedBuilding | undefined;
  count(): number;
  damage(city: CityState, cell: number, cause: StormDamageCause, severity: 1 | 2 | 3, now?: number): DamagedBuilding | null;
  clear(cell: number): void;
  reset(): void;
  serialize(): DamagedBuilding[];
  hydrate(entries: readonly DamagedBuilding[]): void;
}

const REPAIR_BASE_COST: Record<1 | 2 | 3, number> = {
  1: 350,
  2: 750,
  3: 1_400,
};

export function repairCostFor(severity: 1 | 2 | 3, isService: boolean): number {
  return Math.round(REPAIR_BASE_COST[severity] * (isService ? 1.4 : 1));
}

export function isDamageableCell(city: CityState, cell: number): boolean {
  if (cell < 0 || cell >= city.width * city.height) return false;
  if (isWater(city, cell)) return false;
  const hasZoneBuilding = city.zones[cell] !== Zone.None && city.levels[cell] > 0;
  const svc = city.services[cell] ?? ServiceKind.None;
  const hasService = svc !== ServiceKind.None && svc !== ServiceKind.Lamp;
  return hasZoneBuilding || hasService;
}

export class InSessionStormDamageStore implements StormDamageStore {
  private readonly items = new Map<number, DamagedBuilding>();

  list(): readonly DamagedBuilding[] {
    return [...this.items.values()];
  }

  get(cell: number): DamagedBuilding | undefined {
    return this.items.get(cell);
  }

  count(): number {
    return this.items.size;
  }

  damage(city: CityState, cell: number, cause: StormDamageCause, severity: 1 | 2 | 3, now = Date.now()): DamagedBuilding | null {
    if (!isDamageableCell(city, cell)) return null;
    const existing = this.items.get(cell);
    const isSvc = (city.services[cell] ?? ServiceKind.None) !== ServiceKind.None;
    if (existing) {
      if (severity > existing.severity) {
        existing.severity = severity;
        existing.cause = cause;
        existing.repairCost = repairCostFor(severity, isSvc);
        existing.progress = Math.max(0, existing.progress - 0.35);
      }
      return existing;
    }
    const entry: DamagedBuilding = {
      cell,
      severity,
      cause,
      repairCost: repairCostFor(severity, isSvc),
      progress: 0,
      paid: false,
      createdAt: now,
    };
    this.items.set(cell, entry);
    return entry;
  }

  clear(cell: number): void {
    this.items.delete(cell);
  }

  reset(): void {
    this.items.clear();
  }

  serialize(): DamagedBuilding[] {
    return [...this.items.values()].map((d) => ({ ...d }));
  }

  hydrate(entries: readonly DamagedBuilding[]): void {
    this.items.clear();
    for (const e of entries) {
      if (Number.isInteger(e.cell) && e.cell >= 0 && e.progress < 1) {
        this.items.set(e.cell, { ...e });
      }
    }
  }
}

export interface FloodCell {
  cell: number;
  x: number;
  z: number;
  groundY: number;
  /** 0..1: how close to water/low-lying (determines when flood reaches it). */
  depthFactor: number;
}

interface FloodCache {
  key: string;
  cells: FloodCell[];
}

let floodCache: FloodCache = { key: "", cells: [] };

/**
 * Low-lying coastal & river-adjacent land cells that flood during heavy storms.
 * Any cell within DIKE_PROTECT_RADIUS of a Dike service is protected and excluded.
 * Cached by city revision + terrain revision so it never recomputes per frame.
 */
export function floodableCells(city: CityState, dikeKind = -1): readonly FloodCell[] {
  const key = `${city.width}x${city.height}:${city.revision}:${city.terrainDeltas?.rev ?? 0}:${dikeKind}`;
  if (floodCache.key === key) return floodCache.cells;

  const w = city.width;
  const h = city.height;
  const dikes: { x: number; y: number }[] = [];
  if (dikeKind > 0) {
    for (let i = 0; i < w * h; i += 1) {
      if (city.services[i] === dikeKind) {
        dikes.push(cellCoords(city, i));
      }
    }
  }

  const out: FloodCell[] = [];
  const r2 = DIKE_PROTECT_RADIUS * DIKE_PROTECT_RADIUS;

  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = cellIndex(city, x, y);
      if (isWater(city, i)) continue;
      const gh = cellHeight(city, x, y);
      if (gh > 2.35) continue;

      // Must be within 2 cells of water (coast, lake, or river)
      let waterDist = 99;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (isWater(city, cellIndex(city, nx, ny))) {
            const d = Math.hypot(dx, dy);
            if (d < waterDist) waterDist = d;
          }
        }
      }
      if (waterDist > 2.25) continue;

      // Excluded if protected by any Dike
      let protectedByDike = false;
      for (let d = 0; d < dikes.length; d += 1) {
        const dk = dikes[d]!;
        const dx = x - dk.x;
        const dy = y - dk.y;
        if (dx * dx + dy * dy <= r2) {
          protectedByDike = true;
          break;
        }
      }
      if (protectedByDike) continue;

      const world = cellToWorld(city, x, y);
      const heightScore = Math.max(0.15, 1 - gh / 2.5);
      const distScore = waterDist <= 1.1 ? 1 : 0.65;
      out.push({
        cell: i,
        x: world.x,
        z: world.z,
        groundY: gh,
        depthFactor: Math.min(1, heightScore * distScore),
      });
    }
  }

  floodCache = { key, cells: out };
  return out;
}

/** Find the nearest Lightning Rod within LIGHTNING_ROD_RADIUS of cell (cx, cy). */
export function findProtectingLightningRod(city: CityState, cx: number, cy: number, rodKind = -1): number {
  if (rodKind <= 0) return -1;
  const w = city.width;
  const h = city.height;
  const r = LIGHTNING_ROD_RADIUS;
  let best = -1;
  let bestD2 = r * r + 0.01;
  const minY = Math.max(0, cy - r);
  const maxY = Math.min(h - 1, cy + r);
  const minX = Math.max(0, cx - r);
  const maxX = Math.min(w - 1, cx + r);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const i = cellIndex(city, x, y);
      if (city.services[i] !== rodKind) continue;
      const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  return best;
}

export interface StormSnapshot {
  kind: StormKind;
  phase: StormPhase;
  prepared: boolean;
  elapsed: number;
  duration: number;
  /** 0..1 overall storm intensity (dark sky, clouds, atmosphere). */
  intensity: number;
  /** 0..1 pre-storm & active evacuation (streets & beaches empty out). */
  evacuation: number;
  /** 0..1 heavy storm rain strength. */
  rain: number;
  /** 1..3.4 wind multiplier (tree sway, rain slant). */
  wind: number;
  /** 0..1 hail intensity during storm peak. */
  hail: number;
  /** 0..1 coastal & river flood rise. */
  flood: number;
  /** 1..STORM_WAVE_BOOST_MAX surf wave height boost during & after storm. */
  stormWaveBoost: number;
  /** Seconds left in aftermath surf wave window. */
  aftermathLeft: number;
  /** 0..1 lightning flash illumination decay. */
  flash: number;
  /** Currently active visual lightning strikes. */
  strikes: readonly LightningStrike[];
  /** Tornado funnel state when kind === "tornado" and phase === "active". */
  tornado: TornadoPathState | null;
}

export interface StormStepEvents {
  newStrikes: LightningStrike[];
  phaseChanged: StormPhase | null;
  damagedCells: number[];
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smoothstep = (t: number): number => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

export class StormController {
  kind: StormKind = "storm";
  phase: StormPhase = "idle";
  prepared = false;
  elapsed = 0;
  duration = 0;
  intensity = 0;
  evacuation = 0;
  rain = 0;
  wind = 1;
  hail = 0;
  flood = 0;
  stormWaveBoost = 1;
  aftermathLeft = 0;
  flash = 0;
  tornado: TornadoPathState | null = null;

  private strikes: LightningStrike[] = [];
  private nextStrikeId = 1;
  private lightningTimer = 3.5;
  private floodDamageTimer = 6;
  private rng = 0x51a7b3c9;

  /** Optional ServiceKind ids for Dike and LightningRod (wired in PR 2). */
  dikeKind = -1;
  lightningRodKind = -1;

  private rand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  /** Enter warning/evacuation phase (e.g. when Sturmwarnung / Tornadowarnung card opens). */
  beginWarning(kind: StormKind, durationSecs = STORM_WARNING_SECS): void {
    if (this.phase === "active" && this.kind === kind) return;
    this.kind = kind;
    this.phase = "warning";
    this.prepared = false;
    this.elapsed = 0;
    this.duration = durationSecs;
    this.tornado = null;
  }

  /** Start the active storm or tornado (prepared = player chose "Alles sichern"). */
  startActive(kind: StormKind, prepared: boolean, durationSecs?: number): void {
    this.kind = kind;
    this.phase = "active";
    this.prepared = prepared;
    this.elapsed = 0;
    this.duration = durationSecs ?? (kind === "tornado" ? TORNADO_ACTIVE_SECS : STORM_ACTIVE_SECS);
    this.lightningTimer = 1.4;
    this.floodDamageTimer = 5;
    this.evacuation = Math.max(this.evacuation, 0.85);
  }

  /** Immediately stop any storm, flood, or aftermath wave boost. */
  stop(): void {
    this.phase = "idle";
    this.elapsed = 0;
    this.duration = 0;
    this.intensity = 0;
    this.evacuation = 0;
    this.rain = 0;
    this.wind = 1;
    this.hail = 0;
    this.flood = 0;
    this.stormWaveBoost = 1;
    this.aftermathLeft = 0;
    this.flash = 0;
    this.strikes = [];
    this.tornado = null;
  }

  /** Advance storm simulation by dt seconds. */
  step(dt: number, city: CityState | null, damageStore?: StormDamageStore): StormStepEvents {
    const events: StormStepEvents = { newStrikes: [], phaseChanged: null, damagedCells: [] };
    const safeDt = Math.min(0.25, Math.max(0, dt));

    // Decay active lightning bolts & sky flash
    this.flash = Math.max(0, this.flash - safeDt * 3.8);
    for (let i = this.strikes.length - 1; i >= 0; i -= 1) {
      const s = this.strikes[i]!;
      s.life -= safeDt;
      if (s.life <= 0) this.strikes.splice(i, 1);
    }

    if (this.phase === "idle") {
      this.intensity = Math.max(0, this.intensity - safeDt * 0.4);
      this.evacuation = Math.max(0, this.evacuation - safeDt * 0.35);
      this.rain = Math.max(0, this.rain - safeDt * 0.5);
      this.wind = Math.max(1, this.wind - safeDt * 0.8);
      this.hail = Math.max(0, this.hail - safeDt * 0.6);
      this.flood = Math.max(0, this.flood - safeDt * 0.15);
      this.stormWaveBoost = Math.max(1, this.stormWaveBoost - safeDt * 0.25);
      return events;
    }

    this.elapsed += safeDt;

    if (this.phase === "warning") {
      const p = this.duration > 0 ? clamp01(this.elapsed / this.duration) : 1;
      // Sky darkens, wind picks up, residents & cars hurry indoors
      this.intensity = 0.22 + 0.32 * smoothstep(p);
      this.evacuation = smoothstep(Math.min(1, p * 1.4));
      this.rain = p > 0.55 ? smoothstep((p - 0.55) / 0.45) * 0.35 : 0;
      this.wind = 1 + 0.85 * smoothstep(p);
      this.hail = 0;
      this.flood = 0;
      this.stormWaveBoost = 1 + 0.2 * smoothstep(p);
      if (this.duration > 0 && this.elapsed >= this.duration) {
        this.startActive(this.kind, this.prepared);
        events.phaseChanged = "active";
      }
      return events;
    }

    if (this.phase === "active") {
      const p = clamp01(this.elapsed / Math.max(1, this.duration));
      // Smooth bell envelope: builds fast (first 15%), peaks across middle, eases over last 15%
      const rampIn = smoothstep(p / 0.15);
      const rampOut = smoothstep((1 - p) / 0.15);
      const env = rampIn * rampOut;
      const severityMult = this.kind === "tornado" ? 1.15 : this.prepared ? 0.78 : 1.0;

      this.intensity = clamp01(0.35 + 0.65 * env * severityMult);
      this.evacuation = Math.max(this.evacuation, 0.92);
      this.rain = clamp01((0.45 + 0.55 * env) * (this.prepared ? 0.9 : 1.0));
      this.wind = 1 + (1.45 + 0.95 * env) * severityMult;
      // Hail bursts during the storm core (p between 0.2 and 0.78)
      const hailEnv = p > 0.18 && p < 0.82 ? Math.sin(((p - 0.18) / 0.64) * Math.PI) : 0;
      this.hail = clamp01(hailEnv * (this.prepared ? 0.65 : 1.0));
      // Flooding rises over the first 60% of the storm and holds until aftermath
      const floodTarget = clamp01(smoothstep(p / 0.55) * (this.prepared ? 0.55 : 1.0));
      this.flood += (floodTarget - this.flood) * Math.min(1, safeDt * 0.8);
      this.stormWaveBoost = 1 + (STORM_WAVE_BOOST_MAX - 1) * clamp01(0.4 + 0.6 * rampIn);

      // Periodic lightning strikes
      this.lightningTimer -= safeDt;
      if (this.lightningTimer <= 0 && city) {
        const strike = this.spawnLightning(city, damageStore);
        if (strike) {
          this.strikes.push(strike);
          this.flash = strike.groundedByRod ? 0.65 : 1.0;
          events.newStrikes.push(strike);
          if (!strike.groundedByRod && strike.cell >= 0 && damageStore?.get(strike.cell)) {
            events.damagedCells.push(strike.cell);
          }
        }
        const gapBase = this.prepared ? 4.4 : 2.6;
        this.lightningTimer = gapBase + this.rand() * 3.0;
      }

      // Flood damage on unprotected flooded buildings (only when unprepared or severe flood)
      if (damageStore && city && this.flood > 0.55) {
        this.floodDamageTimer -= safeDt;
        if (this.floodDamageTimer <= 0) {
          this.floodDamageTimer = this.prepared ? 14 : 7.5;
          const flooded = floodableCells(city, this.dikeKind);
          const targets = flooded.filter((f) => f.depthFactor >= 0.5 && isDamageableCell(city, f.cell));
          if (targets.length > 0) {
            const pick = targets[Math.floor(this.rand() * targets.length)]!;
            const sev: 1 | 2 | 3 = this.prepared ? 1 : this.rand() < 0.4 ? 2 : 1;
            const dmg = damageStore.damage(city, pick.cell, "flood", sev);
            if (dmg) events.damagedCells.push(pick.cell);
          }
        }
      }

      if (this.elapsed >= this.duration) {
        this.phase = "aftermath";
        this.elapsed = 0;
        this.duration = STORM_AFTERMATH_SECS;
        this.aftermathLeft = STORM_AFTERMATH_SECS;
        this.tornado = null;
        events.phaseChanged = "aftermath";
      }
      return events;
    }

    // aftermath: sky clears quickly, flood recedes over ~25s, residents return, HUGE surf waves last ~3.5 min!
    const p = clamp01(this.elapsed / Math.max(1, this.duration));
    this.aftermathLeft = Math.max(0, this.duration - this.elapsed);
    this.intensity = Math.max(0, this.intensity - safeDt * 0.18);
    this.evacuation = Math.max(0, this.evacuation - safeDt * 0.12);
    this.rain = Math.max(0, this.rain - safeDt * 0.25);
    this.wind = Math.max(1, this.wind - safeDt * 0.22);
    this.hail = 0;
    this.flood = Math.max(0, this.flood - safeDt * 0.045);

    // Keep surf waves big until final 30s, then taper smoothly back to 1.0
    const waveFade = this.aftermathLeft < 30 ? smoothstep(this.aftermathLeft / 30) : 1;
    this.stormWaveBoost = 1 + (STORM_WAVE_BOOST_MAX - 1) * waveFade;

    if (p >= 1) {
      this.phase = "idle";
      this.aftermathLeft = 0;
      this.stormWaveBoost = 1;
      events.phaseChanged = "idle";
    }
    return events;
  }

  private spawnLightning(city: CityState, damageStore?: StormDamageStore): LightningStrike | null {
    // Prefer hitting near built cells so the player actually sees strikes over the city
    const candidates: number[] = [];
    const total = city.width * city.height;
    for (let i = 0; i < total; i += 1) {
      if (isDamageableCell(city, i)) candidates.push(i);
    }

    let targetCell = -1;
    let cx = Math.floor(city.width / 2);
    let cy = Math.floor(city.height / 2);

    if (candidates.length > 0 && this.rand() < 0.78) {
      targetCell = candidates[Math.floor(this.rand() * candidates.length)]!;
      const coords = cellCoords(city, targetCell);
      cx = coords.x;
      cy = coords.y;
    } else {
      cx = Math.max(4, Math.min(city.width - 5, Math.floor(city.width * (0.25 + this.rand() * 0.5))));
      cy = Math.max(4, Math.min(city.height - 5, Math.floor(city.height * (0.25 + this.rand() * 0.5))));
      targetCell = cellIndex(city, cx, cy);
    }

    // Check if a Lightning Rod intercepts the bolt!
    const rodCell = findProtectingLightningRod(city, cx, cy, this.lightningRodKind);
    let groundedByRod = false;
    if (rodCell >= 0) {
      groundedByRod = true;
      targetCell = rodCell;
      const rc = cellCoords(city, rodCell);
      cx = rc.x;
      cy = rc.y;
    }

    const world = cellToWorld(city, cx, cy);
    const groundY = cellHeight(city, cx, cy);

    if (!groundedByRod && damageStore && targetCell >= 0 && isDamageableCell(city, targetCell)) {
      // Prepared cities suffer fewer/lighter lightning hits
      const hitChance = this.prepared ? 0.35 : 0.72;
      if (this.rand() < hitChance) {
        const sev: 1 | 2 | 3 = this.prepared ? 1 : this.rand() < 0.35 ? 2 : 1;
        damageStore.damage(city, targetCell, "lightning", sev);
      }
    }

    const maxLife = 0.42;
    return {
      id: this.nextStrikeId++,
      x: world.x + (groundedByRod ? 0 : (this.rand() - 0.5) * CELL_SIZE * 0.4),
      y: groundY + (groundedByRod ? 7.5 : 3.2),
      z: world.z + (groundedByRod ? 0 : (this.rand() - 0.5) * CELL_SIZE * 0.4),
      cell: targetCell,
      groundedByRod,
      life: maxLife,
      maxLife,
      seed: Math.floor(this.rand() * 1e6),
    };
  }

  snapshot(): StormSnapshot {
    return {
      kind: this.kind,
      phase: this.phase,
      prepared: this.prepared,
      elapsed: this.elapsed,
      duration: this.duration,
      intensity: this.intensity,
      evacuation: this.evacuation,
      rain: this.rain,
      wind: this.wind,
      hail: this.hail,
      flood: this.flood,
      stormWaveBoost: this.stormWaveBoost,
      aftermathLeft: this.aftermathLeft,
      flash: this.flash,
      strikes: this.strikes,
      tornado: this.tornado,
    };
  }
}
