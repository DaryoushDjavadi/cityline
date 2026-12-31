/**
 * Player fishing: baits, fish species, catch rolling, and optional saved state (progress.fishing).
 * Old saves without `progress.fishing` load unchanged.
 */

/** Maximum realistic cast distance in world metres. */
export const FISH_MAX_CAST_M = 150;
/** Minimum cast distance in world metres. */
export const FISH_MIN_CAST_M = 3;
/** Maximum number of recent catches stored in the save. */
export const FISH_RECENT_MAX = 30;

export type FishRarity = "common" | "uncommon" | "rare" | "legendary";
export type FishHabitat = "fresh" | "coast" | "deep" | "any";

export interface FishingBait {
  id: string;
  name: string;
  /** Price in Taler (0 = free starter bait). */
  price: number;
  /** Multiplier for rare/big fish probability (>= 1). */
  luck: number;
  /** Multiplier for faster bites (>= 1). */
  biteSpeed: number;
  color: string;
  note: string;
}

export const FISHING_BAITS: readonly FishingBait[] = [
  { id: "bait_wurm", name: "Regenwurm", price: 0, luck: 1.0, biteSpeed: 1.0, color: "#d97757", note: "Kostenloser Startköder für Ufer, Fluss, See und Pier." },
  { id: "bait_mais", name: "Honig-Mais", price: 40, luck: 1.35, biteSpeed: 1.12, color: "#f5b83a", note: "Lockt Forellen, Karpfen und größere Küstenfische an." },
  { id: "bait_blinker", name: "Silber-Blinker", price: 80, luck: 1.7, biteSpeed: 1.2, color: "#8ec8ea", note: "Glänzender Metallköder für Hecht, Wolfsbarsch & Makrele." },
  { id: "bait_wobbler", name: "Profi-Wobbler", price: 150, luck: 2.15, biteSpeed: 1.28, color: "#2f9c9c", note: "Lebensechter Kunstköder für starke Raubfische & Lachse." },
  { id: "bait_pilker", name: "Tiefsee-Pilker", price: 280, luck: 2.7, biteSpeed: 1.35, color: "#d9482c", note: "Schwerer Meeresköder für Dorade, Thunfisch & Schwertfisch." },
  { id: "bait_gold", name: "Goldener Meisterköder", price: 450, luck: 3.4, biteSpeed: 1.45, color: "#f0a83c", note: "Legendärer Köder mit höchster Chance auf Riesen-Rekorde!" },
];

export const DEFAULT_BAIT_ID = FISHING_BAITS[0]!.id;

export function baitById(id: unknown): FishingBait | null {
  if (typeof id !== "string") return null;
  return FISHING_BAITS.find((b) => b.id === id) ?? null;
}

export interface FishSpecies {
  id: string;
  name: string;
  rarity: FishRarity;
  habitat: FishHabitat;
  minCm: number;
  maxCm: number;
  minKg: number;
  maxKg: number;
  /** Taler earned on catch (before record bonus). */
  coins: number;
  /** Primary body color for 3D model and UI badge. */
  color: number;
  /** Accent/fin color. */
  accent: number;
}

export const FISH_SPECIES: readonly FishSpecies[] = [
  { id: "rotauge", name: "Rotauge", rarity: "common", habitat: "fresh", minCm: 14, maxCm: 30, minKg: 0.12, maxKg: 0.55, coins: 6, color: 0xb9c6d2, accent: 0xd9482c },
  { id: "flussbarsch", name: "Flussbarsch", rarity: "common", habitat: "fresh", minCm: 18, maxCm: 44, minKg: 0.2, maxKg: 1.5, coins: 8, color: 0x6f9952, accent: 0xe8652d },
  { id: "hering", name: "Hering", rarity: "common", habitat: "any", minCm: 20, maxCm: 38, minKg: 0.15, maxKg: 0.65, coins: 7, color: 0x8fb3cc, accent: 0x3f6b8c },
  { id: "makrele", name: "Makrele", rarity: "common", habitat: "coast", minCm: 24, maxCm: 48, minKg: 0.3, maxKg: 1.3, coins: 9, color: 0x2f8a9c, accent: 0x1e4d63 },
  { id: "bachforelle", name: "Bachforelle", rarity: "uncommon", habitat: "fresh", minCm: 28, maxCm: 60, minKg: 0.45, maxKg: 3.0, coins: 14, color: 0x9b7e53, accent: 0xd9482c },
  { id: "karpfen", name: "Spiegelkarpfen", rarity: "uncommon", habitat: "fresh", minCm: 42, maxCm: 88, minKg: 1.8, maxKg: 13.5, coins: 16, color: 0xc9934a, accent: 0x8c5a2b },
  { id: "wolfsbarsch", name: "Wolfsbarsch", rarity: "uncommon", habitat: "coast", minCm: 36, maxCm: 80, minKg: 0.9, maxKg: 6.8, coins: 16, color: 0x7b96a8, accent: 0x385266 },
  { id: "dorade", name: "Goldbrasse", rarity: "uncommon", habitat: "coast", minCm: 28, maxCm: 62, minKg: 0.55, maxKg: 4.2, coins: 18, color: 0xc9b47a, accent: 0xf5b83a },
  { id: "hecht", name: "Hecht", rarity: "rare", habitat: "fresh", minCm: 58, maxCm: 128, minKg: 2.2, maxKg: 17.5, coins: 24, color: 0x4b7843, accent: 0xd6c278 },
  { id: "lachs", name: "Atlantiklachs", rarity: "rare", habitat: "coast", minCm: 60, maxCm: 118, minKg: 3.2, maxKg: 16.0, coins: 26, color: 0x6f8fa6, accent: 0xe3846b },
  { id: "thunfisch", name: "Thunfisch", rarity: "rare", habitat: "deep", minCm: 92, maxCm: 210, minKg: 18.0, maxKg: 96.0, coins: 34, color: 0x2a5485, accent: 0xf5b83a },
  { id: "schwertfisch", name: "Schwertfisch", rarity: "legendary", habitat: "deep", minCm: 145, maxCm: 295, minKg: 48.0, maxKg: 185.0, coins: 45, color: 0x2d4b73, accent: 0x9ec5e6 },
  { id: "goldkarpfen", name: "Goldener Riesenkarpfen", rarity: "legendary", habitat: "any", minCm: 76, maxCm: 135, minKg: 10.5, maxKg: 29.0, coins: 42, color: 0xf5b83a, accent: 0xd9482c },
];

export const RARITY_LABEL: Record<FishRarity, string> = {
  common: "Gewöhnlich",
  uncommon: "Ungewöhnlich",
  rare: "Selten",
  legendary: "Legendär",
};

export function fishSpeciesById(id: unknown): FishSpecies | null {
  if (typeof id !== "string") return null;
  return FISH_SPECIES.find((s) => s.id === id) ?? null;
}

export interface FishRecord {
  count: number;
  maxCm: number;
  maxKg: number;
  lastTick?: number;
}

export interface FishingCatch {
  species: string;
  cm: number;
  kg: number;
  bait: string;
  tick: number;
}

export interface FishingState {
  /** Unlocked bait ids (beyond free starter bait, or including it). */
  baits: string[];
  /** Best records keyed by species id. */
  records: Record<string, FishRecord>;
  /** Most recent catches, newest first. */
  recent: FishingCatch[];
  /** Total number of fish caught in this city. */
  total: number;
}

export function freshFishing(): FishingState {
  return { baits: [DEFAULT_BAIT_ID], records: {}, recent: [], total: 0 };
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Sanitize untrusted/saved fishing state. Returns undefined when empty or invalid. */
export function cleanFishing(raw: unknown): FishingState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const src = raw as Partial<FishingState>;
  const baitSet = new Set<string>([DEFAULT_BAIT_ID]);
  if (Array.isArray(src.baits)) {
    for (const id of src.baits) {
      if (baitById(id)) baitSet.add(id as string);
    }
  }
  const records: Record<string, FishRecord> = {};
  let sumCount = 0;
  if (src.records && typeof src.records === "object") {
    for (const [id, entry] of Object.entries(src.records)) {
      const sp = fishSpeciesById(id);
      if (!sp || !entry || typeof entry !== "object") continue;
      const r = entry as Partial<FishRecord>;
      const count = typeof r.count === "number" && Number.isFinite(r.count) ? Math.max(0, Math.min(100_000, Math.floor(r.count))) : 0;
      if (count <= 0) continue;
      const maxCm = typeof r.maxCm === "number" && Number.isFinite(r.maxCm) ? round1(Math.max(1, Math.min(500, r.maxCm))) : sp.minCm;
      const maxKg = typeof r.maxKg === "number" && Number.isFinite(r.maxKg) ? round2(Math.max(0.01, Math.min(500, r.maxKg))) : sp.minKg;
      const lastTick = typeof r.lastTick === "number" && Number.isFinite(r.lastTick) ? Math.max(0, Math.floor(r.lastTick)) : undefined;
      records[id] = { count, maxCm, maxKg, ...(lastTick !== undefined ? { lastTick } : {}) };
      sumCount += count;
    }
  }
  const recent: FishingCatch[] = [];
  if (Array.isArray(src.recent)) {
    for (const item of src.recent.slice(0, FISH_RECENT_MAX)) {
      if (!item || typeof item !== "object") continue;
      const c = item as Partial<FishingCatch>;
      const sp = fishSpeciesById(c.species);
      if (!sp) continue;
      const cm = typeof c.cm === "number" && Number.isFinite(c.cm) ? round1(Math.max(1, Math.min(500, c.cm))) : sp.minCm;
      const kg = typeof c.kg === "number" && Number.isFinite(c.kg) ? round2(Math.max(0.01, Math.min(500, c.kg))) : sp.minKg;
      const bait = baitById(c.bait)?.id ?? DEFAULT_BAIT_ID;
      const tick = typeof c.tick === "number" && Number.isFinite(c.tick) ? Math.max(0, Math.floor(c.tick)) : 0;
      recent.push({ species: sp.id, cm, kg, bait, tick });
    }
  }
  const rawTotal = typeof src.total === "number" && Number.isFinite(src.total) ? Math.max(0, Math.min(1_000_000, Math.floor(src.total))) : 0;
  const total = Math.max(rawTotal, sumCount);
  const baits = [...baitSet];
  if (baits.length === 1 && total === 0 && recent.length === 0 && Object.keys(records).length === 0) return undefined;
  return { baits, records, recent, total };
}

/** Merge owned baits from city save and player wallet. */
export function ownedBaitIds(state: FishingState | undefined, walletOwns?: (id: string) => boolean): string[] {
  const out = new Set<string>([DEFAULT_BAIT_ID]);
  if (state?.baits) {
    for (const id of state.baits) if (baitById(id)) out.add(id);
  }
  if (walletOwns) {
    for (const b of FISHING_BAITS) if (b.price === 0 || walletOwns(b.id)) out.add(b.id);
  }
  return FISHING_BAITS.map((b) => b.id).filter((id) => out.has(id));
}

/** Record an unlocked bait in city fishing state. */
export function applyFishingBuy(state: FishingState | undefined, baitId: string): FishingState | null {
  const bait = baitById(baitId);
  if (!bait) return null;
  const next = state ? cleanFishing(state) ?? freshFishing() : freshFishing();
  if (!next.baits.includes(bait.id)) next.baits.push(bait.id);
  return next;
}

/** Record a caught fish in city fishing state and return whether it set a new record. */
export function applyFishingCatch(
  state: FishingState | undefined,
  speciesId: string,
  cm: number,
  kg: number,
  baitId: string,
  tick: number,
): { state: FishingState; newSpecies: boolean; newRecord: boolean } | null {
  const sp = fishSpeciesById(speciesId);
  if (!sp || !Number.isFinite(cm) || !Number.isFinite(kg) || cm <= 0 || kg <= 0) return null;
  const bait = baitById(baitId)?.id ?? DEFAULT_BAIT_ID;
  const cleanCm = round1(Math.max(1, Math.min(500, cm)));
  const cleanKg = round2(Math.max(0.01, Math.min(500, kg)));
  const next = state ? cleanFishing(state) ?? freshFishing() : freshFishing();
  const prev = next.records[sp.id];
  const newSpecies = !prev;
  const newRecord = !prev || cleanKg > prev.maxKg || cleanCm > prev.maxCm;
  next.records[sp.id] = {
    count: (prev?.count ?? 0) + 1,
    maxCm: prev ? Math.max(prev.maxCm, cleanCm) : cleanCm,
    maxKg: prev ? Math.max(prev.maxKg, cleanKg) : cleanKg,
    lastTick: Math.max(0, Math.floor(tick)),
  };
  next.recent.unshift({ species: sp.id, cm: cleanCm, kg: cleanKg, bait, tick: Math.max(0, Math.floor(tick)) });
  if (next.recent.length > FISH_RECENT_MAX) next.recent.length = FISH_RECENT_MAX;
  next.total += 1;
  return { state: next, newSpecies, newRecord };
}

/** Wait time (in seconds) until bubbles start appearing. Early bites come quickly! */
export function biteDelaySec(totalCatches: number, baitId: string, rand = Math.random): number {
  const bait = baitById(baitId) ?? FISHING_BAITS[0]!;
  const early = totalCatches < 3;
  const baseMin = early ? 1.5 : 2.1;
  const baseMax = early ? 3.1 : 4.5;
  const raw = baseMin + rand() * (baseMax - baseMin);
  return Math.max(1.1, raw / bait.biteSpeed);
}

/** Roll a fish catch based on water habitat and bait luck. */
export function rollFishCatch(
  habitat: Exclude<FishHabitat, "any">,
  baitId: string,
  rand = Math.random,
): { species: FishSpecies; cm: number; kg: number; coins: number } {
  const bait = baitById(baitId) ?? FISHING_BAITS[0]!;
  const luck = bait.luck;

  const rarityWeight: Record<FishRarity, number> = {
    common: 60 / Math.pow(luck, 0.45),
    uncommon: 28 * Math.pow(luck, 0.35),
    rare: 9.5 * Math.pow(luck, 0.85),
    legendary: 2.5 * Math.pow(luck, 1.35),
  };

  const pool = FISH_SPECIES.map((sp) => {
    const habMatch = sp.habitat === habitat ? 1.5 : sp.habitat === "any" ? 1.0 : habitat === "coast" && sp.habitat === "deep" ? 0.45 : 0.15;
    return { sp, w: rarityWeight[sp.rarity] * habMatch };
  });
  const totalW = pool.reduce((sum, entry) => sum + entry.w, 0);
  let pick = rand() * totalW;
  let chosen = pool[0]!.sp;
  for (const entry of pool) {
    pick -= entry.w;
    if (pick <= 0) {
      chosen = entry.sp;
      break;
    }
  }

  // Size bias: better bait nudges toward larger specimens within the species range
  const rawT = (rand() + rand()) * 0.5;
  const sizeBoost = Math.min(0.28, (luck - 1) * 0.1);
  const t = Math.max(0, Math.min(1, rawT + sizeBoost * rand()));
  const cm = round1(chosen.minCm + (chosen.maxCm - chosen.minCm) * t);
  // Weight scales superlinearly with length
  const kgT = Math.pow(t, 1.35);
  const kg = round2(chosen.minKg + (chosen.maxKg - chosen.minKg) * kgT);
  const coins = Math.min(45, Math.round(chosen.coins * (0.9 + t * 0.35)));
  return { species: chosen, cm, kg, coins };
}
