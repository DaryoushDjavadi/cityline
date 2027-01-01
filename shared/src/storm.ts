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
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";
import { MAX_STORM_DAMAGE, cleanStormDamage, cleanStormDamageChanges, type DamagedBuilding, type StormDamageCause } from "./stormDamage.ts";
import { ensureProgress } from "./progressState.ts";

export type StormKind = "storm" | "tornado";
export type StormPhase = "idle" | "warning" | "active" | "aftermath";
export type { StormDamageCause } from "./stormDamage.ts";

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

export type { DamagedBuilding } from "./stormDamage.ts";

/**
 * Clean interface for lasting building damage & repair state.
 * Persisted via the optional
 * `progress.stormDamage?: DamagedBuilding[]` save field.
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
  const hasService = svc !== ServiceKind.None && svc !== ServiceKind.Lamp && svc !== ServiceKind.Dike && svc !== ServiceKind.LightningRod;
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
    if (this.items.size >= MAX_STORM_DAMAGE) return null;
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
    for (const e of cleanStormDamage(entries) ?? []) this.items.set(e.cell, e);
  }

  restore(city: CityState): void {
    const saved = cleanStormDamage(city.progress?.stormDamage) ?? [];
    this.hydrate(saved.filter((d) => isDamageableCell(city, d.cell)));
  }
}

/** Copy the current damage into the city state that is saved and sent on. */
export function storeStormDamage(city: CityState, store: StormDamageStore): void {
  if (store.count() === 0) {
    if (city.progress?.stormDamage) delete city.progress.stormDamage;
    return;
  }
  ensureProgress(city).stormDamage = store.serialize().slice(0, MAX_STORM_DAMAGE);
}

/** Apply coop changes to the shared city. Repair costs are charged here once per damaged building. */
export function applyStormDamageChanges(city: CityState, input: unknown): ApplyResult {
  const changes = cleanStormDamageChanges(input);
  if (!changes) return { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
  const items = new Map((city.progress?.stormDamage ?? []).map((d) => [d.cell, { ...d }]));
  let changed = false;
  for (const c of changes) {
    const old = items.get(c.cell);
    if (c.op === "remove") {
      if (old && old.createdAt === c.createdAt) {
        items.delete(c.cell);
        changed = true;
      }
      continue;
    }
    const d = c.damage;
    if (!d) continue;
    const isSvc = (city.services[c.cell] ?? ServiceKind.None) !== ServiceKind.None;
    let target: DamagedBuilding;
    if (c.op === "add") {
      if (old || items.size >= MAX_STORM_DAMAGE || !isDamageableCell(city, c.cell)) continue;
      target = { ...d, repairCost: repairCostFor(d.severity, isSvc), paid: false };
      items.set(c.cell, target);
    } else {
      if (!old || old.createdAt !== c.createdAt) continue;
      target = old;
      if (d.severity > old.severity) {
        old.severity = d.severity;
        old.cause = d.cause;
        old.repairCost = repairCostFor(d.severity, isSvc);
        old.progress = d.progress;
      } else if (d.severity === old.severity) {
        old.progress = Math.max(old.progress, d.progress);
      }
    }
    if (d.paid && !target.paid && city.funds >= target.repairCost) {
      city.funds -= target.repairCost;
      target.paid = true;
    }
    changed = true;
  }
  if (changed) {
    const progress = ensureProgress(city);
    if (items.size > 0) progress.stormDamage = [...items.values()];
    else delete progress.stormDamage;
  }
  return { ok: true, spent: 0, applied: [], rejected: [] };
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

  /** Protective ServiceKind ids (Deich & Blitzableiter). */
  dikeKind: number = ServiceKind.Dike;
  lightningRodKind: number = ServiceKind.LightningRod;
  private tornadoHitCells = new Set<number>();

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
    this.tornadoHitCells.clear();
    this.tornado = null;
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
    this.tornadoHitCells.clear();
  }

  /** Advance storm simulation by dt seconds. Sky, rain, wind and waves follow slowly: no phase begins with a jump. */
  step(dt: number, city: CityState | null, damageStore?: StormDamageStore): StormStepEvents {
    const { intensity, rain, wind, stormWaveBoost } = this;
    const events = this.advance(dt, city, damageStore);
    const t = Math.min(0.25, Math.max(0, dt));
    const ease = (from: number, to: number, up: number, down: number): number => Math.max(from - down * t, Math.min(from + up * t, to));
    this.intensity = ease(intensity, this.intensity, 0.055, 0.06);
    this.rain = ease(rain, this.rain, 0.06, 0.07);
    this.wind = ease(wind, this.wind, 0.13, 0.12);
    this.stormWaveBoost = ease(stormWaveBoost, this.stormWaveBoost, 0.045, 0.05);
    return events;
  }

  private advance(dt: number, city: CityState | null, damageStore?: StormDamageStore): StormStepEvents {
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


      // Tornado movement & building damage along its path
      if (this.kind === "tornado" && city) {
        if (!this.tornado) {
          this.tornado = this.createTornadoPath(city);
        }
        const tn = this.tornado;
        if (tn.active && tn.waypoints.length > 0) {
          const wp = tn.waypoints[Math.min(tn.waypointIndex, tn.waypoints.length - 1)]!;
          const dx = wp.x - tn.x;
          const dz = wp.z - tn.z;
          const dist = Math.hypot(dx, dz);
          const speed = 9.5;
          if (dist < 3.5) {
            if (tn.waypointIndex < tn.waypoints.length - 1) {
              tn.waypointIndex += 1;
            }
          } else {
            tn.vx = (dx / dist) * speed;
            tn.vz = (dz / dist) * speed;
            tn.x += tn.vx * safeDt;
            tn.z += tn.vz * safeDt;
          }
          tn.strength = clamp01(0.45 + 0.55 * env);

          // Damage buildings along tornado path
          if (damageStore) {
            const cx = Math.round(tn.x / CELL_SIZE + city.width / 2 - 0.5);
            const cy = Math.round(tn.z / CELL_SIZE + city.height / 2 - 0.5);
            const radCells = 2;
            for (let oy = -radCells; oy <= radCells; oy += 1) {
              for (let ox = -radCells; ox <= radCells; ox += 1) {
                const gx = cx + ox;
                const gy = cy + oy;
                if (gx < 0 || gy < 0 || gx >= city.width || gy >= city.height) continue;
                const cell = cellIndex(city, gx, gy);
                if (this.tornadoHitCells.has(cell)) continue;
                const wpos = cellToWorld(city, gx, gy);
                if (Math.hypot(wpos.x - tn.x, wpos.z - tn.z) > tn.radius * 1.15) continue;
                if (!isDamageableCell(city, cell)) continue;
                this.tornadoHitCells.add(cell);
                // Prepared cities suffer fewer/lighter tornado hits
                if (this.prepared && this.rand() < 0.45) continue;
                const sev: 1 | 2 | 3 = this.prepared ? (this.rand() < 0.5 ? 1 : 2) : (this.rand() < 0.35 ? 2 : 3);
                const dmg = damageStore.damage(city, cell, "tornado", sev);
                if (dmg) events.damagedCells.push(cell);
              }
            }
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


  private createTornadoPath(city: CityState): TornadoPathState {
    // Find bounding box / centroid of built buildings so the tornado sweeps visibly through the city
    let sumX = 0;
    let sumZ = 0;
    let count = 0;
    const total = city.width * city.height;
    for (let i = 0; i < total; i += 1) {
      if (isDamageableCell(city, i)) {
        const c = cellCoords(city, i);
        const w = cellToWorld(city, c.x, c.y);
        sumX += w.x;
        sumZ += w.z;
        count += 1;
      }
    }
    const midX = count > 0 ? sumX / count : 0;
    const midZ = count > 0 ? sumZ / count : 0;
    const angle = this.rand() * Math.PI * 2;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const perpX = -dirZ;
    const perpZ = dirX;
    const startX = midX - dirX * 48;
    const startZ = midZ - dirZ * 48;
    const waypoints = [
      { x: midX - dirX * 14 + perpX * 10, z: midZ - dirZ * 14 + perpZ * 10 },
      { x: midX + dirX * 14 - perpX * 8, z: midZ + dirZ * 14 - perpZ * 8 },
      { x: midX + dirX * 56 + perpX * 6, z: midZ + dirZ * 56 + perpZ * 6 },
    ];
    return {
      active: true,
      x: startX,
      z: startZ,
      vx: dirX * 9.5,
      vz: dirZ * 9.5,
      radius: 13.5,
      strength: 1,
      waypoints,
      waypointIndex: 0,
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

/** Compute lifted/swirling 3D car pose when a tornado catches a car. Returns null if unaffected. */
export function tornadoCarPose(
  tornado: TornadoPathState | null,
  wx: number,
  wy: number,
  wz: number,
  time: number,
  carSeed: number,
): { x: number; y: number; z: number; rx: number; ry: number; rz: number } | null {
  if (!tornado || !tornado.active || tornado.strength <= 0.05) return null;
  const dx = wx - tornado.x;
  const dz = wz - tornado.z;
  const dist = Math.hypot(dx, dz);
  const reach = tornado.radius * 2.15;
  if (dist > reach) return null;
  const pull = Math.max(0, Math.min(1, 1 - dist / reach));
  const lift = pull * pull * (14 + (carSeed % 7) * 1.8) * tornado.strength;
  const orbitAngle = Math.atan2(dz, dx) + time * (3.6 + pull * 2.8) + (carSeed % 13) * 0.4;
  const orbitR = Math.max(2.6, dist * (1 - pull * 0.55) + lift * 0.22);
  return {
    x: tornado.x + Math.cos(orbitAngle) * orbitR,
    y: wy + lift,
    z: tornado.z + Math.sin(orbitAngle) * orbitR,
    rx: Math.sin(time * 4.5 + carSeed) * pull * 1.9,
    ry: orbitAngle + Math.PI / 2,
    rz: Math.cos(time * 5.2 + carSeed * 1.3) * pull * 2.1,
  };
}

export interface StormRepairWorker {
  id: number;
  variant: 0 | 1 | 2 | 3;
  targetCell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: "idle" | "walking" | "repairing";
  phase: number;
}

export const MAX_REPAIR_WORKERS = 4;

/**
 * Automatically dispatches construction workers to damaged buildings, deducts repair cost
 * from city funds when affordable, animates repair progress, and clears repaired cells.
 */
export function stepStormRepairs(
  dt: number,
  city: CityState,
  store: StormDamageStore,
  workers: StormRepairWorker[],
  spend: (cost: number) => boolean,
): { repaired: number[]; spent: number } {
  const repaired: number[] = [];
  let spent = 0;
  const safeDt = Math.min(0.25, Math.max(0, dt));
  const damaged = store.list();

  if (damaged.length === 0) {
    workers.length = 0;
    return { repaired, spent };
  }

  // Ensure up to MAX_REPAIR_WORKERS active workers (scaled to number of damaged buildings)
  const wanted = Math.min(MAX_REPAIR_WORKERS, damaged.length);
  while (workers.length < wanted) {
    const id = workers.length;
    const first = damaged[id % damaged.length]!;
    const c = cellCoords(city, first.cell);
    const w = cellToWorld(city, c.x, c.y);
    workers.push({
      id,
      variant: (id % 4) as 0 | 1 | 2 | 3,
      targetCell: -1,
      x: w.x + (id % 2 === 0 ? -5.5 : 5.5),
      y: cellHeight(city, c.x, c.y),
      z: w.z + 5.2,
      yaw: 0,
      state: "idle",
      phase: id * 1.7,
    });
  }
  if (workers.length > wanted) workers.length = wanted;

  const claimed = new Set<number>();
  for (const wk of workers) {
    if (wk.targetCell >= 0 && store.get(wk.targetCell)) claimed.add(wk.targetCell);
    else wk.targetCell = -1;
  }

  for (const wk of workers) {
    wk.phase += safeDt * 3.8;
    if (wk.targetCell < 0) {
      // Pick closest unclaimed damaged building (or share if all claimed)
      let best: DamagedBuilding | null = null;
      let bestDist = Infinity;
      for (const d of damaged) {
        if (claimed.has(d.cell) && damaged.length >= workers.length) continue;
        const c = cellCoords(city, d.cell);
        const w = cellToWorld(city, c.x, c.y);
        const dist = Math.hypot(w.x - wk.x, w.z - wk.z);
        if (dist < bestDist) {
          bestDist = dist;
          best = d;
        }
      }
      if (!best) best = damaged[0]!;
      wk.targetCell = best.cell;
      claimed.add(best.cell);
      wk.state = "walking";
    }

    const dmg = store.get(wk.targetCell);
    if (!dmg) {
      wk.targetCell = -1;
      wk.state = "idle";
      continue;
    }

    const c = cellCoords(city, dmg.cell);
    const w = cellToWorld(city, c.x, c.y);
    const standOffsetX = (wk.id % 2 === 0 ? -1 : 1) * 3.1;
    const standOffsetZ = (wk.id < 2 ? 1 : -1) * 3.1;
    const tx = w.x + standOffsetX;
    const tz = w.z + standOffsetZ;
    const dx = tx - wk.x;
    const dz = tz - wk.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.7) {
      wk.state = "walking";
      const spd = 6.8;
      const step = Math.min(dist, spd * safeDt);
      wk.x += (dx / dist) * step;
      wk.z += (dz / dist) * step;
      wk.yaw = Math.atan2(dx, dz);
      const gx = Math.max(0, Math.min(city.width - 1, Math.round(wk.x / CELL_SIZE + city.width / 2 - 0.5)));
      const gy = Math.max(0, Math.min(city.height - 1, Math.round(wk.z / CELL_SIZE + city.height / 2 - 0.5)));
      wk.y = cellHeight(city, gx, gy);
    } else {
      // Face the damaged building
      wk.yaw = Math.atan2(w.x - wk.x, w.z - wk.z);
      wk.y = cellHeight(city, c.x, c.y);
      if (!dmg.paid) {
        if (spend(dmg.repairCost)) {
          dmg.paid = true;
          spent += dmg.repairCost;
        } else {
          wk.state = "idle"; // wait until player has enough funds
          continue;
        }
      }
      wk.state = "repairing";
      const rate = dmg.severity === 3 ? 0.085 : dmg.severity === 2 ? 0.115 : 0.15;
      dmg.progress = Math.min(1, dmg.progress + rate * safeDt);
      if (dmg.progress >= 1) {
        store.clear(dmg.cell);
        repaired.push(dmg.cell);
        wk.targetCell = -1;
        wk.state = "idle";
      }
    }
  }

  return { repaired, spent };
}
