/** Local player profiles on this device. Names are not a server login. */

import type { OpenProfile } from "../../../shared/src/index.ts";
import { LEVEL_COUNT, isReadyMade, listCitySlots } from "../../../shared/src/index.ts";
import { avatarShirtHex, defaultAvatarForSeed, sanitizeAvatarConfig, type AvatarConfig } from "./avatarConfig.ts";
import { loadUnlockedLevel } from "./levelProgress.ts";

export interface PlayerProfile {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  avatar?: AvatarConfig;
}

export type LevelBadgeTier = "starter" | "bronze" | "silver" | "gold" | "platinum";

export interface ProfileLevelBadge {
  level: number;
  tier: LevelBadgeTier;
  tierLabel: string;
  shortLabel: string;
}

/** 0.197: Compute player level & tiered badge nobility from unlocked campaign level. */
export function profileLevelBadge(levelUnlocked: number, levelCount = LEVEL_COUNT): ProfileLevelBadge {
  const safeCount = Math.max(1, Math.floor(levelCount));
  const raw = Number.isFinite(levelUnlocked) ? Math.floor(levelUnlocked) : 1;
  const level = Math.max(1, Math.min(safeCount + 1, raw));
  const clearedAll = level > safeCount;
  if (clearedAll || level >= 8) {
    return { level: clearedAll ? safeCount : level, tier: "platinum", tierLabel: "Platin", shortLabel: `Lv. ${clearedAll ? safeCount : level}` };
  }
  if (level >= 6) {
    return { level, tier: "gold", tierLabel: "Gold", shortLabel: `Lv. ${level}` };
  }
  if (level >= 4) {
    return { level, tier: "silver", tierLabel: "Silber", shortLabel: `Lv. ${level}` };
  }
  if (level >= 2) {
    return { level, tier: "bronze", tierLabel: "Bronze", shortLabel: `Lv. ${level}` };
  }
  return { level: 1, tier: "starter", tierLabel: "Einsteiger", shortLabel: "Lv. 1" };
}

/**
 * 0.199.1: overall player level from the whole profile — cleared campaign levels, built cities,
 * total population and total funds — not only the campaign unlock. Money counts less the more there is,
 * and the start money of a new city does not count at all.
 */
export function profileOverallLevel(stats: Pick<ProfileStats, "cities" | "population" | "funds" | "levelsCleared">): number {
  const cities = Math.max(0, Number.isFinite(stats.cities) ? stats.cities : 0);
  const population = Math.max(0, Number.isFinite(stats.population) ? stats.population : 0);
  const funds = Math.max(0, Number.isFinite(stats.funds) ? stats.funds : 0);
  const cleared = Math.max(0, Number.isFinite(stats.levelsCleared) ? stats.levelsCleared : 0);
  const points = cleared * 1.5 + cities * 0.9 + population / 220 + Math.sqrt(Math.max(0, funds - 50_000) / 40_000);
  return Math.max(1, 1 + Math.floor(points));
}

/** Badge for the overall profile level. Tiers stay compatible with profileLevelBadge. */
export function profileLevelBadgeFromStats(stats: Pick<ProfileStats, "cities" | "population" | "funds" | "levelsCleared">): ProfileLevelBadge {
  const level = profileOverallLevel(stats);
  if (level >= 8) return { level, tier: "platinum", tierLabel: "Platin", shortLabel: `Lv. ${level}` };
  if (level >= 6) return { level, tier: "gold", tierLabel: "Gold", shortLabel: `Lv. ${level}` };
  if (level >= 4) return { level, tier: "silver", tierLabel: "Silber", shortLabel: `Lv. ${level}` };
  if (level >= 2) return { level, tier: "bronze", tierLabel: "Bronze", shortLabel: `Lv. ${level}` };
  return { level: 1, tier: "starter", tierLabel: "Einsteiger", shortLabel: "Lv. 1" };
}

/** Resolve a profile's modular avatar config with deterministic fallback for legacy profiles. */
export function profileAvatar(profile: Pick<PlayerProfile, "id" | "name" | "avatar">): AvatarConfig {
  return profile.avatar
    ? sanitizeAvatarConfig(profile.avatar, profile.id || profile.name)
    : defaultAvatarForSeed(profile.id || profile.name);
}

/** Cross-city rollup for one profile on this device. */
export interface ProfileStats {
  cities: number;
  population: number;
  funds: number;
  levelUnlocked: number;
  levelCount: number;
  /** Cleared campaign levels (unlocked - 1, floored at 0). */
  levelsCleared: number;
  createdAt: string;
  biggestCity: string | null;
}

export interface ProfileStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PROFILES_KEY = "cityline-profiles";
export const NAME_KEY = "cityline-name";
export const MAX_PROFILES = 40;

export const PROFILE_COLORS = [
  "#c73e1d",
  "#e2b15a",
  "#3d7a4a",
  "#3d88c8",
  "#8b5a9c",
  "#c46b3a",
  "#5e7a8a",
  "#a34b3c",
] as const;

interface ProfileIndex {
  version: 1;
  profiles: PlayerProfile[];
  active: string | null;
}

export function profileInitial(name: string): string {
  const trim = name.trim();
  const letter = trim[0] ?? "?";
  return letter.toLocaleUpperCase("de-DE");
}

export function cleanProfileName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 18);
}

export function loadProfileIndex(storage: ProfileStore): ProfileIndex {
  try {
    const raw = storage.getItem(PROFILES_KEY);
    if (!raw) return { version: 1, profiles: [], active: null };
    const parsed = JSON.parse(raw) as Partial<ProfileIndex>;
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.filter(isProfile).slice(0, MAX_PROFILES).map((entry) => (
        entry.avatar ? { ...entry, avatar: sanitizeAvatarConfig(entry.avatar, entry.id) } : entry
      ))
      : [];
    const active = typeof parsed.active === "string" && profiles.some((entry) => entry.id === parsed.active)
      ? parsed.active
      : profiles[0]?.id ?? null;
    return { version: 1, profiles, active };
  } catch {
    return { version: 1, profiles: [], active: null };
  }
}

export function listProfiles(storage: ProfileStore): PlayerProfile[] {
  return loadProfileIndex(storage).profiles;
}

export function activeProfileId(storage: ProfileStore): string | null {
  return loadProfileIndex(storage).active;
}

export function activeProfile(storage: ProfileStore): PlayerProfile | null {
  const index = loadProfileIndex(storage);
  return index.profiles.find((entry) => entry.id === index.active) ?? index.profiles[0] ?? null;
}

export function writeProfileIndex(storage: ProfileStore, index: ProfileIndex): void {
  storage.setItem(PROFILES_KEY, JSON.stringify({
    version: 1,
    profiles: index.profiles.slice(0, MAX_PROFILES),
    active: index.active && index.profiles.some((entry) => entry.id === index.active)
      ? index.active
      : index.profiles[0]?.id ?? null,
  } satisfies ProfileIndex));
}

export function setActiveProfile(storage: ProfileStore, id: string | null): PlayerProfile | null {
  const index = loadProfileIndex(storage);
  const next = id && index.profiles.some((entry) => entry.id === id) ? id : null;
  writeProfileIndex(storage, { ...index, active: next });
  const profile = index.profiles.find((entry) => entry.id === next) ?? null;
  if (profile) storage.setItem(NAME_KEY, profile.name);
  return profile;
}

/** Create a profile. Returns null if the name is empty or the cap is reached. */
export function createProfile(storage: ProfileStore, name: string, avatar?: AvatarConfig): PlayerProfile | null {
  const clean = cleanProfileName(name);
  if (!clean) return null;
  const index = loadProfileIndex(storage);
  if (index.profiles.length >= MAX_PROFILES) return null;
  const id = newProfileId();
  const safeAvatar = avatar ? sanitizeAvatarConfig(avatar, id) : undefined;
  const profile: PlayerProfile = {
    id,
    name: clean,
    color: safeAvatar ? avatarShirtHex(safeAvatar) : (PROFILE_COLORS[index.profiles.length % PROFILE_COLORS.length] ?? PROFILE_COLORS[0]),
    createdAt: new Date().toISOString(),
    ...(safeAvatar ? { avatar: safeAvatar } : {}),
  };
  index.profiles.push(profile);
  index.active = profile.id;
  writeProfileIndex(storage, index);
  storage.setItem(NAME_KEY, profile.name);
  return profile;
}

/** 0.200: Delete a local profile on this device. Returns remaining profiles and clears NAME_KEY if empty. */
export function deleteProfile(
  storage: ProfileStore,
  id: string,
): { deleted: boolean; wasActive: boolean; remaining: PlayerProfile[] } {
  const index = loadProfileIndex(storage);
  const exists = index.profiles.some((entry) => entry.id === id);
  if (!exists) return { deleted: false, wasActive: false, remaining: index.profiles };
  const wasActive = index.active === id;
  const remaining = index.profiles.filter((entry) => entry.id !== id);
  const nextActive = wasActive ? null : index.active;
  storage.setItem(
    PROFILES_KEY,
    JSON.stringify({
      version: 1,
      profiles: remaining.slice(0, MAX_PROFILES),
      active: nextActive && remaining.some((entry) => entry.id === nextActive) ? nextActive : null,
    } satisfies ProfileIndex),
  );
  if (wasActive || remaining.length === 0) {
    storage.removeItem(NAME_KEY);
  }
  return { deleted: true, wasActive, remaining };
}

/** Update an existing profile's modular avatar configuration & accent color. */
export function updateProfileAvatar(storage: ProfileStore, id: string, avatar: AvatarConfig): PlayerProfile | null {
  const index = loadProfileIndex(storage);
  const entry = index.profiles.find((p) => p.id === id);
  if (!entry) return null;
  const safe = sanitizeAvatarConfig(avatar, entry.id);
  entry.avatar = safe;
  entry.color = avatarShirtHex(safe);
  writeProfileIndex(storage, index);
  return entry;
}

/**
 * If this device still only has the old single name, turn it into the first profile.
 * Existing city library is adopted onto that profile (see adoptLegacyLibrary).
 */
export function migrateLegacyName(storage: ProfileStore): PlayerProfile | null {
  const index = loadProfileIndex(storage);
  if (index.profiles.length > 0) return index.profiles.find((entry) => entry.id === index.active) ?? index.profiles[0] ?? null;
  try {
    const raw = storage.getItem(NAME_KEY);
    const name = typeof raw === "string" ? cleanProfileName(raw) : "";
    if (!name) return null;
    return createProfile(storage, name);
  } catch {
    return null;
  }
}

/** The same numbers for a profile that is only on the server so far. */
export function openProfileStats(entry: OpenProfile, profile: PlayerProfile): ProfileStats {
  return {
    cities: entry.cities,
    population: entry.population,
    funds: entry.funds,
    levelUnlocked: Math.min(entry.unlocked, LEVEL_COUNT),
    levelCount: LEVEL_COUNT,
    levelsCleared: Math.max(0, Math.min(LEVEL_COUNT, entry.unlocked - 1)),
    createdAt: profile.createdAt,
    biggestCity: entry.biggest,
  };
}

/** Aggregate library + campaign progress for the profile sheet in the lobby. */
export function profileStats(storage: ProfileStore, profile: PlayerProfile): ProfileStats {
  const cities = listCitySlots(storage, profile.id).filter((city) => !isReadyMade(city.id));
  let population = 0;
  let funds = 0;
  let biggest: { name: string; population: number } | null = null;
  for (const city of cities) {
    population += city.population;
    funds += city.funds;
    if (!biggest || city.population > biggest.population) biggest = { name: city.name, population: city.population };
  }
  const levelUnlocked = loadUnlockedLevel(profile.id);
  return {
    cities: cities.length,
    population,
    funds,
    levelUnlocked: Math.min(levelUnlocked, LEVEL_COUNT),
    levelCount: LEVEL_COUNT,
    levelsCleared: Math.max(0, Math.min(LEVEL_COUNT, levelUnlocked - 1)),
    createdAt: profile.createdAt,
    biggestCity: biggest && biggest.population > 0 ? biggest.name : null,
  };
}

export function isProfile(value: unknown): value is PlayerProfile {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<PlayerProfile>;
  return typeof row.id === "string" && /^p-[a-z0-9]+$/i.test(row.id)
    && typeof row.name === "string" && row.name.trim().length > 0
    && typeof row.color === "string" && /^#[0-9a-fA-F]{6}$/.test(row.color)
    && typeof row.createdAt === "string";
}

function newProfileId(): string {
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  return `p-${Date.now().toString(36)}${rand}`.slice(0, 24);
}
