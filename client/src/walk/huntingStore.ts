import type { HuntingSaveState } from "../../../shared/src/hunting.ts";
/**
 * Phase 1 Hunting ("Jagen") state & species definitions.
 * Kept behind a clean HuntingStore interface so save persistence can be wired later
 * without changing any gameplay or UI callers.
 */

export type HuntingAnimalKind =
  | "deer"
  | "boar"
  | "fox"
  | "hare"
  | "duck"
  | "pheasant"
  | "bear"
  | "wolf"
  | "white_stag";

export type ActiveTimePref = "any" | "dusk" | "night";

export interface HuntingSpeciesDef {
  readonly kind: HuntingAnimalKind;
  readonly name: string;
  readonly plural: string;
  readonly minWeightKg: number;
  readonly maxWeightKg: number;
  readonly minSizeCm: number;
  readonly maxSizeCm: number;
  readonly coins: number;
  readonly points: number;
  /** Base hearing radius while player walks normally (metres). */
  readonly hearRadius: number;
  /** Base downwind scent detection radius (metres). */
  readonly smellRadius: number;
  readonly walkSpeed: number;
  readonly fleeSpeed: number;
  readonly hostile: boolean;
  /** Taler lost if this predator catches the hunter. */
  readonly penaltyCoins: number;
  readonly timePref: ActiveTimePref;
  /** 1 = solitary, >1 = pack/group size. */
  readonly packMin: number;
  readonly packMax: number;
  /** Hit-sphere radius (metres) for arcade crosshair shots. */
  readonly hitRadius: number;
  /** Center height of hit sphere above ground (metres). */
  readonly hitHeight: number;
  /** Relative spawn weight in forest. */
  readonly weight: number;
  /** Prefers forest edges near water (e.g. duck). */
  readonly nearWater?: boolean;
}

export const HUNTING_SPECIES: readonly HuntingSpeciesDef[] = [
  {
    kind: "deer",
    name: "Hirsch",
    plural: "Hirsche",
    minWeightKg: 65,
    maxWeightKg: 195,
    minSizeCm: 115,
    maxSizeCm: 155,
    coins: 28,
    points: 220,
    hearRadius: 22,
    smellRadius: 34,
    walkSpeed: 2.1,
    fleeSpeed: 9.8,
    hostile: false,
    penaltyCoins: 0,
    timePref: "dusk",
    packMin: 1,
    packMax: 2,
    hitRadius: 1.05,
    hitHeight: 1.05,
    weight: 22,
  },
  {
    kind: "boar",
    name: "Wildschwein",
    plural: "Wildschweine",
    minWeightKg: 45,
    maxWeightKg: 150,
    minSizeCm: 75,
    maxSizeCm: 105,
    coins: 30,
    points: 250,
    hearRadius: 19,
    smellRadius: 30,
    walkSpeed: 2.3,
    fleeSpeed: 8.6,
    hostile: false,
    penaltyCoins: 0,
    timePref: "night",
    packMin: 1,
    packMax: 3,
    hitRadius: 0.9,
    hitHeight: 0.68,
    weight: 18,
  },
  {
    kind: "fox",
    name: "Fuchs",
    plural: "Füchse",
    minWeightKg: 4.5,
    maxWeightKg: 11,
    minSizeCm: 55,
    maxSizeCm: 80,
    coins: 22,
    points: 180,
    hearRadius: 24,
    smellRadius: 32,
    walkSpeed: 2.6,
    fleeSpeed: 9.4,
    hostile: false,
    penaltyCoins: 0,
    timePref: "dusk",
    packMin: 1,
    packMax: 1,
    hitRadius: 0.72,
    hitHeight: 0.45,
    weight: 16,
  },
  {
    kind: "hare",
    name: "Feldhase",
    plural: "Feldhasen",
    minWeightKg: 2.2,
    maxWeightKg: 5.8,
    minSizeCm: 42,
    maxSizeCm: 64,
    coins: 14,
    points: 120,
    hearRadius: 20,
    smellRadius: 24,
    walkSpeed: 2.2,
    fleeSpeed: 8.8,
    hostile: false,
    penaltyCoins: 0,
    timePref: "dusk",
    packMin: 1,
    packMax: 2,
    hitRadius: 0.58,
    hitHeight: 0.34,
    weight: 22,
  },
  {
    kind: "duck",
    name: "Wildente",
    plural: "Wildenten",
    minWeightKg: 0.9,
    maxWeightKg: 1.9,
    minSizeCm: 36,
    maxSizeCm: 58,
    coins: 12,
    points: 110,
    hearRadius: 17,
    smellRadius: 16,
    walkSpeed: 1.6,
    fleeSpeed: 7.5,
    hostile: false,
    penaltyCoins: 0,
    timePref: "any",
    packMin: 2,
    packMax: 3,
    hitRadius: 0.56,
    hitHeight: 0.32,
    weight: 14,
    nearWater: true,
  },
  {
    kind: "pheasant",
    name: "Fasan",
    plural: "Fasane",
    minWeightKg: 1.0,
    maxWeightKg: 2.1,
    minSizeCm: 55,
    maxSizeCm: 88,
    coins: 16,
    points: 140,
    hearRadius: 18,
    smellRadius: 18,
    walkSpeed: 1.8,
    fleeSpeed: 7.8,
    hostile: false,
    penaltyCoins: 0,
    timePref: "dusk",
    packMin: 1,
    packMax: 2,
    hitRadius: 0.6,
    hitHeight: 0.38,
    weight: 15,
  },
  {
    kind: "bear",
    name: "Braunbär",
    plural: "Braunbären",
    minWeightKg: 140,
    maxWeightKg: 340,
    minSizeCm: 175,
    maxSizeCm: 235,
    coins: 55,
    points: 450,
    hearRadius: 18,
    smellRadius: 38,
    walkSpeed: 2.2,
    fleeSpeed: 7.6,
    hostile: true,
    penaltyCoins: 25,
    timePref: "any",
    packMin: 1,
    packMax: 1,
    hitRadius: 1.25,
    hitHeight: 1.15,
    weight: 6,
  },
  {
    kind: "wolf",
    name: "Wolf",
    plural: "Wölfe",
    minWeightKg: 28,
    maxWeightKg: 62,
    minSizeCm: 105,
    maxSizeCm: 145,
    coins: 36,
    points: 310,
    hearRadius: 23,
    smellRadius: 38,
    walkSpeed: 2.8,
    fleeSpeed: 8.9,
    hostile: true,
    penaltyCoins: 15,
    timePref: "night",
    packMin: 2,
    packMax: 4,
    hitRadius: 0.88,
    hitHeight: 0.72,
    weight: 10,
  },
  {
    kind: "white_stag",
    name: "Weißer Hirsch",
    plural: "Weiße Hirsche",
    minWeightKg: 190,
    maxWeightKg: 265,
    minSizeCm: 155,
    maxSizeCm: 188,
    coins: 180,
    points: 950,
    hearRadius: 28,
    smellRadius: 42,
    walkSpeed: 2.4,
    fleeSpeed: 10.6,
    hostile: false,
    penaltyCoins: 0,
    timePref: "dusk",
    packMin: 1,
    packMax: 1,
    hitRadius: 1.1,
    hitHeight: 1.15,
    weight: 0.85,
  },
];

export const HUNTING_SPECIES_BY_KIND: Record<HuntingAnimalKind, HuntingSpeciesDef> = Object.fromEntries(
  HUNTING_SPECIES.map((s) => [s.kind, s]),
) as Record<HuntingAnimalKind, HuntingSpeciesDef>;


export type HuntingWeaponId = "rifle_basic" | "rifle_long" | "shotgun" | "bow";
export type HuntingScopeId = "scope_4x" | "scope_8x" | "scope_12x";
export type HuntingLureId = "lure_none" | "lure_deer" | "lure_all";
export type HuntingCamoId = "camo_none" | "camo_forest" | "camo_pro";
export type HuntingGearId = HuntingWeaponId | HuntingScopeId | HuntingLureId | HuntingCamoId;
export type HuntingGearCategory = "weapon" | "scope" | "lure" | "camo";

export interface HuntingWeaponDef {
  readonly id: HuntingWeaponId;
  readonly category: "weapon";
  readonly name: string;
  readonly shortName: string;
  readonly price: number;
  readonly desc: string;
  readonly maxRange: number;
  readonly noiseRadius: number;
  readonly cooldownSec: number;
  readonly aimAssistBonus: number;
  /** Extra hit radius & reward multiplier for ducks and pheasants (shotgun). */
  readonly birdAimBonus: number;
  readonly birdRewardMult: number;
  /** Extra points multiplier on long shots (>= 45 m). */
  readonly longShotPointsMult: number;
  /** Extra points multiplier when sneaking (bow). */
  readonly sneakPointsMult: number;
}

export interface HuntingScopeDef {
  readonly id: HuntingScopeId;
  readonly category: "scope";
  readonly name: string;
  readonly shortName: string;
  readonly price: number;
  readonly desc: string;
  readonly zoomLabel: string;
  readonly fov: number;
  readonly lookSens: number;
}

export interface HuntingLureDef {
  readonly id: HuntingLureId;
  readonly category: "lure";
  readonly name: string;
  readonly shortName: string;
  readonly price: number;
  readonly desc: string;
  readonly radius: number;
  readonly durationSec: number;
  readonly cooldownSec: number;
  /** Undefined means all non-hostile wildlife; otherwise listed species. */
  readonly kinds?: readonly HuntingAnimalKind[];
}

export interface HuntingCamoDef {
  readonly id: HuntingCamoId;
  readonly category: "camo";
  readonly name: string;
  readonly shortName: string;
  readonly price: number;
  readonly desc: string;
  /** Multiplier on animal hearing & smell detection radii (lower = stealthier). */
  readonly senseMult: number;
}

export type HuntingGearDef = HuntingWeaponDef | HuntingScopeDef | HuntingLureDef | HuntingCamoDef;

export const HUNTING_WEAPONS: readonly HuntingWeaponDef[] = [
  {
    id: "rifle_basic",
    category: "weapon",
    name: "Jagdgewehr",
    shortName: "Gewehr",
    price: 0,
    desc: "Solides Einsteiger-Gewehr für alle Wildarten im Wald.",
    maxRange: 120,
    noiseRadius: 58,
    cooldownSec: 0.44,
    aimAssistBonus: 0.22,
    birdAimBonus: 0,
    birdRewardMult: 1,
    longShotPointsMult: 1,
    sneakPointsMult: 1,
  },
  {
    id: "shotgun",
    category: "weapon",
    name: "Schrotflinte",
    shortName: "Schrot",
    price: 140,
    desc: "Breite Streuung für Wildenten & Fasane (+25 % Taler auf Flugwild).",
    maxRange: 60,
    noiseRadius: 68,
    cooldownSec: 0.56,
    aimAssistBonus: 0.65,
    birdAimBonus: 0.45,
    birdRewardMult: 1.25,
    longShotPointsMult: 1,
    sneakPointsMult: 1,
  },
  {
    id: "rifle_long",
    category: "weapon",
    name: "Präzisionsgewehr",
    shortName: "Präzision",
    price: 180,
    desc: "Extra Reichweite (185 m) und +20 % Punkte auf Weitschüsse ab 45 m.",
    maxRange: 185,
    noiseRadius: 62,
    cooldownSec: 0.52,
    aimAssistBonus: 0.32,
    birdAimBonus: 0,
    birdRewardMult: 1,
    longShotPointsMult: 1.2,
    sneakPointsMult: 1,
  },
  {
    id: "bow",
    category: "weapon",
    name: "Jagdbogen",
    shortName: "Bogen",
    price: 220,
    desc: "Flüsterleise (14 m): verschreckt kaum Tiere. +25 % Punkte beim Schleichen.",
    maxRange: 80,
    noiseRadius: 14,
    cooldownSec: 0.62,
    aimAssistBonus: 0.26,
    birdAimBonus: 0.1,
    birdRewardMult: 1,
    longShotPointsMult: 1.1,
    sneakPointsMult: 1.25,
  },
];

export const HUNTING_SCOPES: readonly HuntingScopeDef[] = [
  {
    id: "scope_4x",
    category: "scope",
    name: "Zielfernrohr 4×",
    shortName: "4×",
    price: 0,
    desc: "Standard-Optik mit 4-facher Vergrößerung.",
    zoomLabel: "4×",
    fov: 25,
    lookSens: 0.42,
  },
  {
    id: "scope_8x",
    category: "scope",
    name: "Zielfernrohr 8×",
    shortName: "8×",
    price: 120,
    desc: "8-facher Zoom für mittlere bis weite Distanzen.",
    zoomLabel: "8×",
    fov: 15,
    lookSens: 0.26,
  },
  {
    id: "scope_12x",
    category: "scope",
    name: "Zielfernrohr 12×",
    shortName: "12×",
    price: 240,
    desc: "12-facher Weitschuss-Zoom mit extra ruhiger Zielsteuerung.",
    zoomLabel: "12×",
    fov: 9.5,
    lookSens: 0.17,
  },
];

export const HUNTING_LURES: readonly HuntingLureDef[] = [
  {
    id: "lure_none",
    category: "lure",
    name: "Kein Lockmittel",
    shortName: "Aus",
    price: 0,
    desc: "Ohne Lockruf pirschen.",
    radius: 0,
    durationSec: 0,
    cooldownSec: 0,
  },
  {
    id: "lure_deer",
    category: "lure",
    name: "Wild-Lockruf",
    shortName: "Lockruf",
    price: 60,
    desc: "Lockt Hirsch, Fuchs & Feldhase im Umkreis von 52 m näher (Taste L).",
    radius: 52,
    durationSec: 16,
    cooldownSec: 28,
    kinds: ["deer", "fox", "hare"],
  },
  {
    id: "lure_all",
    category: "lure",
    name: "Meister-Lockmittel",
    shortName: "Meister-Lock",
    price: 130,
    desc: "Lockt alle friedlichen Wildtiere im Umkreis von 68 m heran (Taste L).",
    radius: 68,
    durationSec: 22,
    cooldownSec: 24,
  },
];

export const HUNTING_CAMOS: readonly HuntingCamoDef[] = [
  {
    id: "camo_none",
    category: "camo",
    name: "Alltagskleidung",
    shortName: "Normal",
    price: 0,
    desc: "Normale Sicht- und Witterungsreichweite.",
    senseMult: 1.0,
  },
  {
    id: "camo_forest",
    category: "camo",
    name: "Wald-Tarnung",
    shortName: "Waldtarn",
    price: 160,
    desc: "Reduziert Hör- und Witterungsradius der Tiere um 35 %.",
    senseMult: 0.65,
  },
  {
    id: "camo_pro",
    category: "camo",
    name: "Profi-Tarnanzug",
    shortName: "Profi-Tarn",
    price: 320,
    desc: "Geruchsblocker & Blatt-Tarnung: −55 % Hör- und Witterungsradius.",
    senseMult: 0.45,
  },
];

export const HUNTING_ALL_GEAR: readonly HuntingGearDef[] = [
  ...HUNTING_WEAPONS,
  ...HUNTING_SCOPES,
  ...HUNTING_LURES,
  ...HUNTING_CAMOS,
];

export const HUNTING_GEAR_BY_ID: Record<HuntingGearId, HuntingGearDef> = Object.fromEntries(
  HUNTING_ALL_GEAR.map((g) => [g.id, g]),
) as Record<HuntingGearId, HuntingGearDef>;

export const HUNTING_WEAPON_BY_ID: Record<HuntingWeaponId, HuntingWeaponDef> = Object.fromEntries(
  HUNTING_WEAPONS.map((w) => [w.id, w]),
) as Record<HuntingWeaponId, HuntingWeaponDef>;

export const HUNTING_SCOPE_BY_ID: Record<HuntingScopeId, HuntingScopeDef> = Object.fromEntries(
  HUNTING_SCOPES.map((s) => [s.id, s]),
) as Record<HuntingScopeId, HuntingScopeDef>;

export const HUNTING_LURE_BY_ID: Record<HuntingLureId, HuntingLureDef> = Object.fromEntries(
  HUNTING_LURES.map((l) => [l.id, l]),
) as Record<HuntingLureId, HuntingLureDef>;

export const HUNTING_CAMO_BY_ID: Record<HuntingCamoId, HuntingCamoDef> = Object.fromEntries(
  HUNTING_CAMOS.map((c) => [c.id, c]),
) as Record<HuntingCamoId, HuntingCamoDef>;

const STARTER_GEAR: readonly HuntingGearId[] = ["rifle_basic", "scope_4x", "lure_none", "camo_none"];


export interface ForesterJobDef {
  readonly id: string;
  readonly title: string;
  readonly target: number;
  readonly rewardCoins: number;
  readonly match: (ctx: { kind: HuntingAnimalKind; sneaking: boolean; distanceM: number; period: "day" | "dusk" | "night" }) => boolean;
}

export interface ForesterJobState {
  readonly def: ForesterJobDef;
  progress: number;
  done: boolean;
}

export const FORESTER_JOB_POOL: readonly ForesterJobDef[] = [
  { id: "deer_2", title: "2 Hirsche im Wald erlegen", target: 2, rewardCoins: 85, match: (c) => c.kind === "deer" || c.kind === "white_stag" },
  { id: "sneak_1", title: "1 Wildtier im Schleichen treffen", target: 1, rewardCoins: 75, match: (c) => c.sneaking },
  { id: "birds_2", title: "2 Wildenten oder Fasane erlegen", target: 2, rewardCoins: 80, match: (c) => c.kind === "duck" || c.kind === "pheasant" },
  { id: "far_1", title: "1 Weitschuss ab 45 m landen", target: 1, rewardCoins: 95, match: (c) => c.distanceM >= 45 },
  { id: "boar_2", title: "2 Wildschweine erlegen", target: 2, rewardCoins: 90, match: (c) => c.kind === "boar" },
  { id: "fox_hare_2", title: "2 Füchse oder Feldhasen erlegen", target: 2, rewardCoins: 70, match: (c) => c.kind === "fox" || c.kind === "hare" },
  { id: "night_1", title: "Nachts 1 Wildschwein oder Wolf treffen", target: 1, rewardCoins: 110, match: (c) => c.period === "night" && (c.kind === "boar" || c.kind === "wolf") },
];

/** Deterministically pick 3 daily forester jobs for a YYYY-MM-DD key. */
export function dailyForesterJobs(dayKey: string): readonly ForesterJobDef[] {
  let h = 2166136261;
  for (let i = 0; i < dayKey.length; i += 1) {
    h ^= dayKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const picked: ForesterJobDef[] = [];
  const used = new Set<number>();
  for (let k = 0; k < 3; k += 1) {
    let idx = (h + k * 7) % FORESTER_JOB_POOL.length;
    while (used.has(idx)) idx = (idx + 1) % FORESTER_JOB_POOL.length;
    used.add(idx);
    picked.push(FORESTER_JOB_POOL[idx]!);
  }
  return picked;
}

export interface HuntingRecord {
  count: number;
  maxWeightKg: number;
  maxSizeCm: number;
}

export interface HuntingCatch {
  kind: HuntingAnimalKind;
  name: string;
  weightKg: number;
  sizeCm: number;
  distanceM: number;
  coins: number;
  /** Extra Taler awarded on the same shot from Sportziele / rank-up, shown transparently on the catch card. */
  bonusCoins?: number;
  /** City food units delivered to Metzgerei if built. */
  meatFood?: number;
  points: number;
  isNewSpecies: boolean;
  isNewRecord: boolean;
  at: number;
}

export interface HuntingStore {
  getRecords(): Partial<Record<HuntingAnimalKind, HuntingRecord>>;
  getRecord(kind: HuntingAnimalKind): HuntingRecord | undefined;
  getTotalCaught(): number;
  getSpeciesCount(): number;
  getTotalPoints(): number;
  getStock(): number;
  setStock(stock: number): void;
  recordCatch(
    kind: HuntingAnimalKind,
    weightKg: number,
    sizeCm: number,
    points: number,
  ): { isNewSpecies: boolean; isNewRecord: boolean };
  resetForCity(cityKey: string): void;
  loadFromSave(saved: HuntingSaveState | undefined): void;
  ownsGear(id: HuntingGearId): boolean;
  unlockGear(id: HuntingGearId): void;
  getOwnedGear(): readonly HuntingGearId[];
  getWeaponId(): HuntingWeaponId;
  setWeaponId(id: HuntingWeaponId): boolean;
  getScopeId(): HuntingScopeId;
  setScopeId(id: HuntingScopeId): boolean;
  getLureId(): HuntingLureId;
  setLureId(id: HuntingLureId): boolean;
  getCamoId(): HuntingCamoId;
  setCamoId(id: HuntingCamoId): boolean;
  getForesterJobs(dayKey?: string): readonly ForesterJobState[];
  advanceForesterJobs(ctx: { kind: HuntingAnimalKind; sneaking: boolean; distanceM: number; period: "day" | "dusk" | "night" }, dayKey?: string): ForesterJobDef[];
}

interface CityHuntMemory {
  stock: number;
  records: Partial<Record<HuntingAnimalKind, HuntingRecord>>;
  totalCaught: number;
  totalPoints: number;
  ownedGear: Set<HuntingGearId>;
  weaponId: HuntingWeaponId;
  scopeId: HuntingScopeId;
  lureId: HuntingLureId;
  camoId: HuntingCamoId;
  jobDay: string;
  jobs: ForesterJobState[];
}

export class InMemoryHuntingStore implements HuntingStore {
  private readonly byCity = new Map<string, CityHuntMemory>();
  private currentKey = "default";

  private mem(): CityHuntMemory {
    let m = this.byCity.get(this.currentKey);
    if (!m) {
      m = {
        stock: 1,
        records: {},
        totalCaught: 0,
        totalPoints: 0,
        ownedGear: new Set<HuntingGearId>(STARTER_GEAR),
        weaponId: "rifle_basic",
        scopeId: "scope_4x",
        lureId: "lure_none",
        camoId: "camo_none",
        jobDay: "",
        jobs: [],
      };
      this.byCity.set(this.currentKey, m);
    }
    return m;
  }

  resetForCity(cityKey: string): void {
    this.currentKey = cityKey || "default";
    this.mem();
  }

  loadFromSave(saved: HuntingSaveState | undefined): void {
    const m = this.mem();
    m.stock = 1;
    m.records = {};
    m.totalCaught = 0;
    m.totalPoints = 0;
    m.ownedGear = new Set<HuntingGearId>(STARTER_GEAR);
    m.weaponId = "rifle_basic";
    m.scopeId = "scope_4x";
    m.lureId = "lure_none";
    m.camoId = "camo_none";
    if (!saved) return;
    m.stock = Math.max(0, Math.min(1, saved.stock));
    m.totalCaught = Math.max(0, Math.floor(saved.total));
    m.totalPoints = Math.max(0, Math.floor(saved.points));
    for (const id of saved.gear) {
      if (id in HUNTING_GEAR_BY_ID) m.ownedGear.add(id as HuntingGearId);
    }
    if (saved.weapon in HUNTING_WEAPON_BY_ID && m.ownedGear.has(saved.weapon as HuntingGearId)) m.weaponId = saved.weapon as HuntingWeaponId;
    if (saved.scope in HUNTING_SCOPE_BY_ID && m.ownedGear.has(saved.scope as HuntingGearId)) m.scopeId = saved.scope as HuntingScopeId;
    if (saved.lure in HUNTING_LURE_BY_ID && m.ownedGear.has(saved.lure as HuntingGearId)) m.lureId = saved.lure as HuntingLureId;
    if (saved.camo in HUNTING_CAMO_BY_ID && m.ownedGear.has(saved.camo as HuntingGearId)) m.camoId = saved.camo as HuntingCamoId;
    for (const [k, rec] of Object.entries(saved.records)) {
      if (k in HUNTING_SPECIES_BY_KIND && rec) {
        m.records[k as HuntingAnimalKind] = { count: rec.count, maxWeightKg: rec.maxKg, maxSizeCm: rec.maxCm };
      }
    }
  }

  getRecords(): Partial<Record<HuntingAnimalKind, HuntingRecord>> {
    return this.mem().records;
  }

  getRecord(kind: HuntingAnimalKind): HuntingRecord | undefined {
    return this.mem().records[kind];
  }

  getTotalCaught(): number {
    return this.mem().totalCaught;
  }

  getSpeciesCount(): number {
    return Object.keys(this.mem().records).length;
  }

  getTotalPoints(): number {
    return this.mem().totalPoints;
  }

  getStock(): number {
    return this.mem().stock;
  }

  setStock(stock: number): void {
    this.mem().stock = Math.max(0, Math.min(1, stock));
  }

  recordCatch(
    kind: HuntingAnimalKind,
    weightKg: number,
    sizeCm: number,
    points: number,
  ): { isNewSpecies: boolean; isNewRecord: boolean } {
    const m = this.mem();
    const prev = m.records[kind];
    const isNewSpecies = !prev;
    const isNewRecord = !prev || weightKg > prev.maxWeightKg || sizeCm > prev.maxSizeCm;
    if (!prev) {
      m.records[kind] = { count: 1, maxWeightKg: weightKg, maxSizeCm: sizeCm };
    } else {
      prev.count += 1;
      if (weightKg > prev.maxWeightKg) prev.maxWeightKg = weightKg;
      if (sizeCm > prev.maxSizeCm) prev.maxSizeCm = sizeCm;
    }
    m.totalCaught += 1;
    m.totalPoints += points;
    return { isNewSpecies, isNewRecord };
  }

  ownsGear(id: HuntingGearId): boolean {
    return this.mem().ownedGear.has(id);
  }

  unlockGear(id: HuntingGearId): void {
    this.mem().ownedGear.add(id);
  }

  getOwnedGear(): readonly HuntingGearId[] {
    return [...this.mem().ownedGear];
  }

  getWeaponId(): HuntingWeaponId {
    return this.mem().weaponId;
  }

  setWeaponId(id: HuntingWeaponId): boolean {
    const m = this.mem();
    if (!m.ownedGear.has(id)) return false;
    m.weaponId = id;
    return true;
  }

  getScopeId(): HuntingScopeId {
    return this.mem().scopeId;
  }

  setScopeId(id: HuntingScopeId): boolean {
    const m = this.mem();
    if (!m.ownedGear.has(id)) return false;
    m.scopeId = id;
    return true;
  }

  getLureId(): HuntingLureId {
    return this.mem().lureId;
  }

  setLureId(id: HuntingLureId): boolean {
    const m = this.mem();
    if (!m.ownedGear.has(id)) return false;
    m.lureId = id;
    return true;
  }

  getCamoId(): HuntingCamoId {
    return this.mem().camoId;
  }

  setCamoId(id: HuntingCamoId): boolean {
    const m = this.mem();
    if (!m.ownedGear.has(id)) return false;
    m.camoId = id;
    return true;
  }

  private ensureJobs(dayKey?: string): ForesterJobState[] {
    const key = dayKey || new Date().toISOString().slice(0, 10);
    const m = this.mem();
    if (m.jobDay !== key || m.jobs.length === 0) {
      m.jobDay = key;
      m.jobs = dailyForesterJobs(key).map((def) => ({ def, progress: 0, done: false }));
    }
    return m.jobs;
  }

  getForesterJobs(dayKey?: string): readonly ForesterJobState[] {
    return this.ensureJobs(dayKey);
  }

  advanceForesterJobs(
    ctx: { kind: HuntingAnimalKind; sneaking: boolean; distanceM: number; period: "day" | "dusk" | "night" },
    dayKey?: string,
  ): ForesterJobDef[] {
    const jobs = this.ensureJobs(dayKey);
    const completed: ForesterJobDef[] = [];
    for (const j of jobs) {
      if (j.done) continue;
      if (j.def.match(ctx)) {
        j.progress = Math.min(j.def.target, j.progress + 1);
        if (j.progress >= j.def.target) {
          j.done = true;
          completed.push(j.def);
        }
      }
    }
    return completed;
  }
}
