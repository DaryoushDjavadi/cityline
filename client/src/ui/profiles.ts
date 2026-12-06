/** Local player profiles on this device. Names are not a server login. */

export interface PlayerProfile {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ProfileStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PROFILES_KEY = "cityline-profiles";
export const NAME_KEY = "cityline-name";
export const MAX_PROFILES = 8;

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
      ? parsed.profiles.filter(isProfile).slice(0, MAX_PROFILES)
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
export function createProfile(storage: ProfileStore, name: string): PlayerProfile | null {
  const clean = cleanProfileName(name);
  if (!clean) return null;
  const index = loadProfileIndex(storage);
  if (index.profiles.length >= MAX_PROFILES) return null;
  const profile: PlayerProfile = {
    id: newProfileId(),
    name: clean,
    color: PROFILE_COLORS[index.profiles.length % PROFILE_COLORS.length] ?? PROFILE_COLORS[0],
    createdAt: new Date().toISOString(),
  };
  index.profiles.push(profile);
  index.active = profile.id;
  writeProfileIndex(storage, index);
  storage.setItem(NAME_KEY, profile.name);
  return profile;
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

function isProfile(value: unknown): value is PlayerProfile {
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
