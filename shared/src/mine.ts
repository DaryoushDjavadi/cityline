import type { CityState } from "./types.ts";
import { Zone } from "./types.ts";
import { ensureProgress, type MineCellExplore, type MineExplorationState } from "./progressState.ts";

export type { MineCellExplore, MineExplorationState };

/** Stored in city.skills on Mine cells (residential uses bits 0–2, farm uses 3–5). */
export const MINE_SHAFT = 0b1000;
export const MINE_FURNACE = 0b10000;
export const MINE_FOUNDRY = 0b100000;

export type MineAction = "shaft" | "furnace" | "foundry" | "smelt";

export interface MineUpgrade {
  action: MineAction;
  name: string;
  detail: string;
  cost: number;
  side: "import" | "export";
}

export const MINE_UPGRADES: Record<Exclude<MineAction, "smelt">, MineUpgrade> = {
  shaft: {
    action: "shaft",
    name: "Tiefer Schacht",
    detail: "+40 % Erz je Arbeiter",
    cost: 3200,
    side: "import",
  },
  furnace: {
    action: "furnace",
    name: "Schmelzofen",
    detail: "Erz zu Stahl einschmelzen · etwas Auto-Schmelze",
    cost: 4800,
    side: "import",
  },
  foundry: {
    action: "foundry",
    name: "Gießerei",
    detail: "Bessere Ausbeute: 3 Erz → 2 Stahl",
    cost: 6200,
    side: "import",
  },
};

/** What a miner brings in per growth tick once a vein is open; without a vein half of it. */
export const MINE_WORKER_INCOME = 15;
export const ORE_PER_WORKER = 2;
export const ORE_STOCK_MAX = 200;
export const STEEL_STOCK_MAX = 160;
/** Manual smelt batch: this many ore become steel (or foundry ratio). */
export const SMELT_BATCH_ORE = 6;
export const SMELT_COST = 180;

export interface MineStatus {
  shaft: boolean;
  furnace: boolean;
  foundry: boolean;
  modeLabel: string;
  yieldMult: number;
  /** Ore consumed per steel when smelting. */
  orePerSteel: number;
}

export function mineStatus(city: CityState, index: number): MineStatus | null {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) return null;
  const bits = city.skills[index];
  const shaft = (bits & MINE_SHAFT) !== 0;
  const furnace = (bits & MINE_FURNACE) !== 0;
  const foundry = (bits & MINE_FOUNDRY) !== 0;
  let yieldMult = 1;
  if (shaft) yieldMult *= 1.4;
  return {
    shaft,
    furnace,
    foundry,
    modeLabel: furnace ? (foundry ? "Bergwerk mit Gießerei" : "Bergwerk mit Ofen") : "Bergwerk · Erzabbau",
    yieldMult,
    orePerSteel: foundry ? 1.5 : 2,
  };
}

export function mineActionAvailable(city: CityState, index: number, action: MineAction): { ok: boolean; hint?: string } {
  const status = mineStatus(city, index);
  if (!status) return { ok: false, hint: "Kein Bergwerk." };
  if (action === "shaft") {
    if (status.shaft) return { ok: false, hint: "Schacht ist schon tiefer." };
    return { ok: true };
  }
  if (action === "furnace") {
    if (status.furnace) return { ok: false, hint: "Ofen steht schon." };
    return { ok: true };
  }
  if (action === "foundry") {
    if (!status.furnace) return { ok: false, hint: "Erst den Schmelzofen bauen." };
    if (status.foundry) return { ok: false, hint: "Gießerei steht schon." };
    return { ok: true };
  }
  if (action === "smelt") {
    if (!status.furnace) return { ok: false, hint: "Ohne Schmelzofen geht das nicht." };
    const need = Math.ceil(status.orePerSteel);
    if ((city.ore ?? 0) < need) return { ok: false, hint: "Zu wenig Erz im Lager." };
    if ((city.steel ?? 0) >= STEEL_STOCK_MAX) return { ok: false, hint: "Stahllager ist voll." };
    return { ok: true };
  }
  return { ok: false, hint: "Unbekannt." };
}

export function mineModelKey(skills: number): string {
  const shaft = (skills & MINE_SHAFT) !== 0;
  const furnace = (skills & MINE_FURNACE) !== 0;
  const foundry = (skills & MINE_FOUNDRY) !== 0;
  if (furnace && foundry && shaft) return "mineFull";
  if (furnace && foundry) return "mineFoundry";
  if (furnace && shaft) return "mineFurnaceShaft";
  if (furnace) return "mineFurnace";
  if (shaft) return "mineShaft";
  return "mine";
}

export function isMineAction(value: string): value is MineAction {
  return value === "shaft" || value === "furnace" || value === "foundry" || value === "smelt";
}

/** Convert ore into steel at one mine (manual batch). Returns steel gained. */
export function smeltAtMine(city: CityState, index: number): number {
  const status = mineStatus(city, index);
  if (!status?.furnace) return 0;
  const ore = city.ore ?? 0;
  const room = STEEL_STOCK_MAX - (city.steel ?? 0);
  if (ore <= 0 || room <= 0) return 0;
  const maxSteel = Math.min(room, Math.floor(SMELT_BATCH_ORE / status.orePerSteel), Math.floor(ore / status.orePerSteel));
  if (maxSteel <= 0) return 0;
  const used = Math.ceil(maxSteel * status.orePerSteel);
  city.ore = Math.max(0, ore - used);
  city.steel = Math.min(STEEL_STOCK_MAX, (city.steel ?? 0) + maxSteel);
  return maxSteel;
}

/** 0.186: 4 parallel underground mine materials stored in unused city.skills bits on Zone.Mine cells.
 * Bit 6 (NO_IRON) is inverted so Iron is enabled automatically as soon as the first Iron vein is discovered. */
export const MINE_MAT_COAL = 0b0000_0001;
export const MINE_MAT_COPPER = 0b0000_0010;
export const MINE_MAT_GOLD = 0b0000_0100;
export const MINE_MAT_NO_IRON = 0b0100_0000;

export type MineMaterial = "iron" | "coal" | "copper" | "gold";

export interface MineMaterialSpec {
  id: MineMaterial;
  name: string;
  short: string;
  rewardLabel: string;
  detail: string;
  /** Seconds for one auto-worker cycle at base speed (1 worker on this vein). */
  cycleSec: number;
  /** Direct underground cycle yield. */
  steel: number;
  ore: number;
  funds: number;
  /** Ongoing city-tick income multiplier contribution when active. */
  incomeBonus: number;
  color: string;
  accent: string;
}

export const MINE_MATERIALS: readonly MineMaterialSpec[] = [
  {
    id: "iron",
    name: "Eisen",
    short: "Eisen",
    rewardLabel: "+2 Stahl",
    detail: "Stahl & Erz für Stadt & Achterbahnen",
    cycleSec: 6.0,
    steel: 2,
    ore: 2,
    funds: 0,
    incomeBonus: 0,
    color: "#98a9bc",
    accent: "#d6e4f2",
  },
  {
    id: "coal",
    name: "Kohle",
    short: "Kohle",
    rewardLabel: "+85 €",
    detail: "Energie-Bonus & laufendes Einkommen",
    cycleSec: 5.2,
    steel: 0,
    ore: 0,
    funds: 85,
    incomeBonus: 0.28,
    color: "#4d525b",
    accent: "#f08c38",
  },
  {
    id: "copper",
    name: "Kupfer",
    short: "Kupfer",
    rewardLabel: "+115 € · +1 Stahl",
    detail: "Einnahmen & Bau-Material-Bonus",
    cycleSec: 7.0,
    steel: 1,
    ore: 0,
    funds: 115,
    incomeBonus: 0.38,
    color: "#cf753e",
    accent: "#55c2a8",
  },
  {
    id: "gold",
    name: "Gold & Edelsteine",
    short: "Gold",
    rewardLabel: "+290 €",
    detail: "Selten, langsamer, besonders lukrativ",
    cycleSec: 11.2,
    steel: 0,
    ore: 0,
    funds: 290,
    incomeBonus: 0.72,
    color: "#ecc040",
    accent: "#60e5e8",
  },
] as const;

export function mineMaterialSpec(mat: MineMaterial): MineMaterialSpec {
  return MINE_MATERIALS.find((m) => m.id === mat) ?? MINE_MATERIALS[0];
}

export function isMineMaterial(value: unknown): value is MineMaterial {
  return value === "iron" || value === "coal" || value === "copper" || value === "gold";
}

export function mineMaterialActive(bits: number, mat: MineMaterial): boolean {
  if (mat === "iron") return (bits & MINE_MAT_NO_IRON) === 0;
  if (mat === "coal") return (bits & MINE_MAT_COAL) !== 0;
  if (mat === "copper") return (bits & MINE_MAT_COPPER) !== 0;
  return (bits & MINE_MAT_GOLD) !== 0;
}

export function enableMineMaterialBit(bits: number, mat: MineMaterial): number {
  if (mat === "iron") return bits & ~MINE_MAT_NO_IRON;
  if (mat === "coal") return bits | MINE_MAT_COAL;
  if (mat === "copper") return bits | MINE_MAT_COPPER;
  return bits | MINE_MAT_GOLD;
}

export function toggleMineMaterialBits(bits: number, mat: MineMaterial): number {
  if (mat === "iron") return bits ^ MINE_MAT_NO_IRON;
  if (mat === "coal") return bits ^ MINE_MAT_COAL;
  if (mat === "copper") return bits ^ MINE_MAT_COPPER;
  return bits ^ MINE_MAT_GOLD;
}

// ------------------------------------------------------------------ 0.192 Walkable Mine Exploration & Blasting

export const MINE_PASSAGE_COUNT = 8;
export const MINE_BLAST_COST_PRIMARY = 150;
export const MINE_BLAST_COST_DEEP = 250;

export interface MinePassageMeta {
  id: number;
  label: string;
  /** Parent passage id (-1 = opens directly from the central start chamber). */
  parent: number;
  deep: boolean;
}

export const MINE_PASSAGE_META: readonly MinePassageMeta[] = [
  { id: 0, label: "Nord-Stollen", parent: -1, deep: false },
  { id: 1, label: "West-Stollen", parent: -1, deep: false },
  { id: 2, label: "Ost-Stollen", parent: -1, deep: false },
  { id: 3, label: "Südwest-Stollen", parent: -1, deep: false },
  { id: 4, label: "Südost-Stollen", parent: -1, deep: false },
  { id: 5, label: "Tiefer Nord-Schacht", parent: 0, deep: true },
  { id: 6, label: "Tiefer West-Stollen", parent: 1, deep: true },
  { id: 7, label: "Tiefer Ost-Stollen", parent: 2, deep: true },
] as const;

export interface MinePassageSpec extends MinePassageMeta {
  kind: "vein" | "cache";
  material?: MineMaterial;
  cacheFunds?: number;
  cacheLabel?: string;
}

function hashStep(state: number): number {
  let x = state | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = (seed >>> 0) || 0x9e3779b9;
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = hashStep(s);
    const j = s % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Deterministic tunnel contents for one mine cell, derived from city seed & cell index.
 * Primary 5 passages always hold 2× Eisen, 1× Kohle, 1× Kupfer, 1× Kristall-Grotte.
 * Deep 3 passages always hold 1× Eisen (3rd Eisen vein!), 1× Gold & Edelsteine, 1× Edelstein-Kammer.
 */
export function minePassages(city: CityState, index: number): MinePassageSpec[] {
  const baseSeed = ((city.gen?.seed ?? 1337) ^ Math.imul(index + 17, 0x9e3779b1)) >>> 0;
  const primaryPool: Array<{ kind: "vein"; material: MineMaterial } | { kind: "cache"; cacheFunds: number; cacheLabel: string }> = [
    { kind: "vein", material: "iron" },
    { kind: "vein", material: "iron" },
    { kind: "vein", material: "coal" },
    { kind: "vein", material: "copper" },
    { kind: "cache", cacheFunds: 240, cacheLabel: "Kristall-Grotte" },
  ];
  const deepPool: Array<{ kind: "vein"; material: MineMaterial } | { kind: "cache"; cacheFunds: number; cacheLabel: string }> = [
    { kind: "vein", material: "iron" },
    { kind: "vein", material: "gold" },
    { kind: "cache", cacheFunds: 450, cacheLabel: "Edelstein-Kammer" },
  ];
  const primary = seededShuffle(primaryPool, baseSeed ^ 0x13579bdf);
  const deep = seededShuffle(deepPool, baseSeed ^ 0x2468ace0);

  return MINE_PASSAGE_META.map((meta, i) => {
    const reward = i < 5 ? primary[i] : deep[i - 5];
    return { ...meta, ...reward };
  });
}

export function mineCellExplore(city: CityState, index: number): MineCellExplore {
  const entry = city.progress?.mines?.cells?.[String(index)];
  if (!entry) return { blasted: 0, discovered: 0 };
  const blasted = entry.blasted & 0xff;
  return { blasted, discovered: (entry.discovered & 0xff) & blasted };
}

function ensureMineExploreSlot(city: CityState, index: number): MineCellExplore {
  const progress = ensureProgress(city);
  if (!progress.mines) progress.mines = { cells: {} };
  const key = String(index);
  let entry = progress.mines.cells[key];
  if (!entry) {
    entry = { blasted: 0, discovered: 0 };
    progress.mines.cells[key] = entry;
  }
  return entry;
}

export function clearMineExplore(city: CityState, index: number): void {
  const cells = city.progress?.mines?.cells;
  if (cells) delete cells[String(index)];
}

export function moveMineExplore(city: CityState, from: number, to: number): void {
  const cells = city.progress?.mines?.cells;
  if (!cells) return;
  const entry = cells[String(from)];
  if (!entry) return;
  delete cells[String(from)];
  cells[String(to)] = { blasted: entry.blasted & 0xff, discovered: (entry.discovered & 0xff) & (entry.blasted & 0xff) };
}

/** First blast in a mine is free so newly built mines can always start exploring immediately. */
export function mineBlastCost(blastedMask: number, passageId: number): number {
  if ((blastedMask & 0xff) === 0) return 0;
  const meta = MINE_PASSAGE_META[passageId];
  return meta?.deep ? MINE_BLAST_COST_DEEP : MINE_BLAST_COST_PRIMARY;
}

export function canBlastMinePassage(
  city: CityState,
  index: number,
  passageId: number,
): { ok: boolean; cost: number; hint?: string } {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) {
    return { ok: false, cost: 0, hint: "Kein Bergwerk." };
  }
  if (!Number.isInteger(passageId) || passageId < 0 || passageId >= MINE_PASSAGE_COUNT) {
    return { ok: false, cost: 0, hint: "Unbekannter Stollen." };
  }
  const explore = mineCellExplore(city, index);
  const bit = 1 << passageId;
  if ((explore.blasted & bit) !== 0) {
    return { ok: false, cost: 0, hint: "Stollen ist bereits offen." };
  }
  const meta = MINE_PASSAGE_META[passageId];
  if (meta.parent >= 0 && (explore.blasted & (1 << meta.parent)) === 0) {
    return { ok: false, cost: 0, hint: "Erst den vorderen Stollen aufsprengen." };
  }
  const cost = mineBlastCost(explore.blasted, passageId);
  if (city.funds < cost) {
    return { ok: false, cost, hint: `Nicht genug Geld (${cost} € nötig).` };
  }
  return { ok: true, cost };
}

export function blastMinePassage(
  city: CityState,
  index: number,
  passageId: number,
): { ok: boolean; cost: number; reason?: string } {
  const check = canBlastMinePassage(city, index, passageId);
  if (!check.ok) {
    return { ok: false, cost: 0, reason: city.funds < check.cost ? "funds" : "rejected" };
  }
  if (check.cost > 0) city.funds -= check.cost;
  const slot = ensureMineExploreSlot(city, index);
  slot.blasted = (slot.blasted | (1 << passageId)) & 0xff;
  return { ok: true, cost: check.cost };
}

export function mineVeinCount(city: CityState, index: number, mat: MineMaterial): number {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) return 0;
  const explore = mineCellExplore(city, index);
  if (explore.discovered === 0) return 0;
  const passages = minePassages(city, index);
  let count = 0;
  for (const p of passages) {
    if ((explore.discovered & (1 << p.id)) !== 0 && p.kind === "vein" && p.material === mat) {
      count += 1;
    }
  }
  return count;
}

export function mineTotalVeinCount(city: CityState, index: number, mat: MineMaterial): number {
  const passages = minePassages(city, index);
  let count = 0;
  for (const p of passages) {
    if (p.kind === "vein" && p.material === mat) count += 1;
  }
  return count;
}

export function mineDiscoveredMaterials(city: CityState, index: number): MineMaterial[] {
  const out: MineMaterial[] = [];
  for (const spec of MINE_MATERIALS) {
    if (mineVeinCount(city, index, spec.id) > 0) out.push(spec.id);
  }
  return out;
}

export function mineDiscoveredVeinTotal(city: CityState, index: number): number {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) return 0;
  const explore = mineCellExplore(city, index);
  if (explore.discovered === 0) return 0;
  const passages = minePassages(city, index);
  let count = 0;
  for (const p of passages) {
    if ((explore.discovered & (1 << p.id)) !== 0 && p.kind === "vein") count += 1;
  }
  return count;
}

/** Yield & speed bonus for discovering multiple veins of the same material (e.g. 2–3 Iron veins). */
export function mineVeinBonusMult(count: number): number {
  if (count <= 0) return 0;
  return 1 + (count - 1) * 0.45;
}

export interface MineDiscoverResult {
  ok: boolean;
  spec?: MinePassageSpec;
  bonus: number;
  firstOfMaterial: boolean;
  veinCount: number;
  totalOfMaterial: number;
}

export function discoverMinePassage(city: CityState, index: number, passageId: number): MineDiscoverResult {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) {
    return { ok: false, bonus: 0, firstOfMaterial: false, veinCount: 0, totalOfMaterial: 0 };
  }
  if (!Number.isInteger(passageId) || passageId < 0 || passageId >= MINE_PASSAGE_COUNT) {
    return { ok: false, bonus: 0, firstOfMaterial: false, veinCount: 0, totalOfMaterial: 0 };
  }
  const explore = mineCellExplore(city, index);
  const bit = 1 << passageId;
  if ((explore.blasted & bit) === 0 || (explore.discovered & bit) !== 0) {
    return { ok: false, bonus: 0, firstOfMaterial: false, veinCount: 0, totalOfMaterial: 0 };
  }
  const spec = minePassages(city, index)[passageId];
  const beforeCount = spec.kind === "vein" && spec.material ? mineVeinCount(city, index, spec.material) : 0;

  const slot = ensureMineExploreSlot(city, index);
  slot.discovered = (slot.discovered | bit) & 0xff;

  let bonus = 0;
  let firstOfMaterial = false;
  let veinCount = 0;
  let totalOfMaterial = 0;

  if (spec.kind === "vein" && spec.material) {
    firstOfMaterial = beforeCount === 0;
    veinCount = beforeCount + 1;
    totalOfMaterial = mineTotalVeinCount(city, index, spec.material);
    if (firstOfMaterial) {
      city.skills[index] = enableMineMaterialBit(city.skills[index], spec.material);
    }
    bonus = spec.material === "gold" ? 220 : 100;
    city.funds += bonus;
  } else if (spec.kind === "cache") {
    bonus = spec.cacheFunds ?? 240;
    city.funds += bonus;
  }

  return { ok: true, spec, bonus, firstOfMaterial, veinCount, totalOfMaterial };
}

/** Active materials in this mine — only materials with at least 1 discovered vein can be mined. */
export function mineMaterials(city: CityState, index: number): MineMaterial[] {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) return [];
  const bits = city.skills[index];
  const out: MineMaterial[] = [];
  if (mineVeinCount(city, index, "iron") > 0 && mineMaterialActive(bits, "iron")) out.push("iron");
  if (mineVeinCount(city, index, "coal") > 0 && mineMaterialActive(bits, "coal")) out.push("coal");
  if (mineVeinCount(city, index, "copper") > 0 && mineMaterialActive(bits, "copper")) out.push("copper");
  if (mineVeinCount(city, index, "gold") > 0 && mineMaterialActive(bits, "gold")) out.push("gold");
  return out;
}

/** Parallel effort share per active material: 1.0 for 1 vein, slight parallel efficiency bonus for 2–4. */
export function mineMaterialShare(activeCount: number): number {
  if (activeCount <= 0) return 0;
  if (activeCount === 1) return 1;
  return 1 / Math.pow(activeCount, 0.72);
}

/** Background city-tick income multiplier from active discovered materials. */
export function mineMaterialIncomeMult(city: CityState, index: number): number {
  const mats = mineMaterials(city, index);
  if (mats.length === 0) return 0.5;
  const share = mineMaterialShare(mats.length);
  let bonus = 0;
  for (const m of mats) {
    const veins = mineVeinCount(city, index, m);
    bonus += mineMaterialSpec(m).incomeBonus * mineVeinBonusMult(veins) * share;
  }
  return 1 + bonus;
}

export function mineMaterialSummary(city: CityState, index: number): string {
  const discovered = mineDiscoveredMaterials(city, index);
  if (discovered.length === 0) return "Noch keine Ader entdeckt · Gänge aufsprengen!";
  const mats = mineMaterials(city, index);
  if (mats.length === 0) return "Pausiert (kein Material aktiv)";
  return mats
    .map((m) => {
      const c = mineVeinCount(city, index, m);
      const short = mineMaterialSpec(m).short;
      return c > 1 ? `${short} ×${c}` : short;
    })
    .join(", ");
}

/** Apply one completed underground mining cycle to the city state. */
export function harvestAtMine(
  city: CityState,
  index: number,
  mat: MineMaterial,
  /** A load broken with full hits only is worth half as much again. */
  full = false,
): { steel: number; ore: number; funds: number } {
  const status = mineStatus(city, index);
  if (!status) return { steel: 0, ore: 0, funds: 0 };
  const veins = mineVeinCount(city, index, mat);
  if (veins <= 0) return { steel: 0, ore: 0, funds: 0 };
  const spec = mineMaterialSpec(mat);
  const veinMult = mineVeinBonusMult(veins);
  const extra = full ? 1.5 : 1;
  const mult = (status.shaft ? 1.25 : 1) * veinMult * extra;
  let steelGain = 0;
  let oreGain = 0;
  const fundsGain = Math.round(spec.funds * mult);
  if (spec.steel > 0) {
    const cur = city.steel ?? 0;
    const add = Math.max(1, Math.round(spec.steel * (status.foundry ? 1.35 : 1) * veinMult * extra));
    const next = Math.min(STEEL_STOCK_MAX, cur + add);
    steelGain = next - cur;
    city.steel = next;
  }
  if (spec.ore > 0) {
    const cur = city.ore ?? 0;
    const add = Math.max(1, Math.round(spec.ore * mult));
    const next = Math.min(ORE_STOCK_MAX, cur + add);
    oreGain = next - cur;
    city.ore = next;
  }
  if (fundsGain > 0) {
    city.funds += fundsGain;
  }
  return { steel: steelGain, ore: oreGain, funds: fundsGain };
}

// ------------------------------------------------------------------ 0.244 Working a vein by hand

/** Blows a load of ore takes, in units of power. */
export const MINE_LOAD = 6;
/** The ring closes on the weak spot at this share of its way. */
export const MINE_RING_PEAK = 0.78;

export type MineHit = "perfect" | "good" | "weak";
export const MINE_HIT_POWER: Record<MineHit, number> = { perfect: 2, good: 1.25, weak: 0.35 };

/** Seconds from ring to ring; faster with every full hit in a row. */
export function mineRingPeriod(streak: number): number {
  return Math.max(0.85, 1.25 - streak * 0.07);
}

export function mineHitQuality(phase: number, period: number): MineHit {
  const off = Math.abs(phase - MINE_RING_PEAK) * period;
  return off <= 0.1 ? "perfect" : off <= 0.25 ? "good" : "weak";
}

/** Underground messages between players in one room: where they stand and what they do there. */
export interface MineMessage {
  cell: number;
  gone?: true;
  x?: number;
  z?: number;
  yaw?: number;
  act?: "fuse" | "hit" | "break";
  passage?: number;
  power?: number;
}

export function cleanMineMessage(value: unknown): MineMessage | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  if (!Number.isInteger(body.cell) || (body.cell as number) < 0 || (body.cell as number) > 1e6) return null;
  const cell = body.cell as number;
  if (body.gone === true) return { cell, gone: true };
  if (body.act !== undefined) {
    if (body.act !== "fuse" && body.act !== "hit" && body.act !== "break") return null;
    if (!Number.isInteger(body.passage) || (body.passage as number) < 0 || (body.passage as number) >= MINE_PASSAGE_COUNT) return null;
    const power = typeof body.power === "number" && Number.isFinite(body.power) ? Math.max(0, Math.min(2, body.power)) : 0;
    return { cell, act: body.act, passage: body.passage as number, power };
  }
  const { x, z, yaw } = body;
  if (typeof x !== "number" || typeof z !== "number" || typeof yaw !== "number" || ![x, z, yaw].every(Number.isFinite) || Math.abs(x) > 40 || Math.abs(z) > 40) return null;
  return { cell, x, z, yaw };
}
