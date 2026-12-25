import type { CityState } from "./types.ts";
import { Zone } from "./types.ts";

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
 * Bit 6 (NO_IRON) is inverted so existing saves & newly placed mines (bits=0) default to Iron ON. */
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

export function mineMaterials(city: CityState, index: number): MineMaterial[] {
  if (city.zones[index] !== Zone.Mine || city.levels[index] <= 0) return [];
  const bits = city.skills[index];
  const out: MineMaterial[] = [];
  if (mineMaterialActive(bits, "iron")) out.push("iron");
  if (mineMaterialActive(bits, "coal")) out.push("coal");
  if (mineMaterialActive(bits, "copper")) out.push("copper");
  if (mineMaterialActive(bits, "gold")) out.push("gold");
  return out;
}

export function toggleMineMaterialBits(bits: number, mat: MineMaterial): number {
  if (mat === "iron") return bits ^ MINE_MAT_NO_IRON;
  if (mat === "coal") return bits ^ MINE_MAT_COAL;
  if (mat === "copper") return bits ^ MINE_MAT_COPPER;
  return bits ^ MINE_MAT_GOLD;
}

/** Parallel effort share per active material: 1.0 for 1 vein, slight parallel efficiency bonus for 2–4. */
export function mineMaterialShare(activeCount: number): number {
  if (activeCount <= 0) return 0;
  if (activeCount === 1) return 1;
  return 1 / Math.pow(activeCount, 0.72);
}

/** Background city-tick income multiplier from active non-iron materials (1.0 when only Iron is active). */
export function mineMaterialIncomeMult(city: CityState, index: number): number {
  const mats = mineMaterials(city, index);
  if (mats.length === 0) return 0.35;
  const share = mineMaterialShare(mats.length);
  let bonus = 0;
  for (const m of mats) bonus += mineMaterialSpec(m).incomeBonus * share;
  return 1 + bonus;
}

export function mineMaterialSummary(city: CityState, index: number): string {
  const mats = mineMaterials(city, index);
  if (mats.length === 0) return "Pausiert (kein Material)";
  if (mats.length === 4) return "Alle 4 parallel";
  return mats.map((m) => mineMaterialSpec(m).short).join(", ");
}

/** Apply one completed underground mining cycle to the city state. */
export function harvestAtMine(
  city: CityState,
  index: number,
  mat: MineMaterial,
): { steel: number; ore: number; funds: number } {
  const status = mineStatus(city, index);
  if (!status) return { steel: 0, ore: 0, funds: 0 };
  const spec = mineMaterialSpec(mat);
  const mult = status.shaft ? 1.25 : 1;
  let steelGain = 0;
  let oreGain = 0;
  const fundsGain = Math.round(spec.funds * mult);
  if (spec.steel > 0) {
    const cur = city.steel ?? 0;
    const add = Math.max(1, Math.round(spec.steel * (status.foundry ? 1.35 : 1)));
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
