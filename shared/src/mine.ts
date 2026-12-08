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
