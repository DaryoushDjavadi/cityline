import { LEVEL_COUNT } from "../../../shared/src/index.ts";

const LEGACY_KEY = "cityline-levels";
const NAME_KEY = "cityline-name";

function levelsKey(profileId?: string | null): string {
  return profileId ? `${LEGACY_KEY}:${profileId}` : LEGACY_KEY;
}

function readUnlocked(raw: string | null): number {
  if (!raw) return 1;
  try {
    const parsed = JSON.parse(raw) as { unlocked?: unknown };
    const unlocked = Number(parsed.unlocked);
    if (!Number.isInteger(unlocked)) return 1;
    return Math.min(LEVEL_COUNT + 1, Math.max(1, unlocked));
  } catch {
    return 1;
  }
}

/** Level unlock is per profile. Legacy global progress is copied once onto a profile. */
export function loadUnlockedLevel(profileId?: string | null): number {
  try {
    if (profileId) {
      const scoped = localStorage.getItem(levelsKey(profileId));
      if (scoped) return readUnlocked(scoped);
      const legacy = readUnlocked(localStorage.getItem(LEGACY_KEY));
      if (legacy > 1) localStorage.setItem(levelsKey(profileId), JSON.stringify({ unlocked: legacy }));
      return legacy;
    }
    return readUnlocked(localStorage.getItem(LEGACY_KEY));
  } catch {
    return 1;
  }
}

export function unlockAfterWin(id: number, profileId?: string | null): number {
  const next = Math.max(loadUnlockedLevel(profileId), id + 1);
  try {
    localStorage.setItem(levelsKey(profileId), JSON.stringify({ unlocked: next }));
  } catch {
    // Storage can be blocked; keep returning the computed unlock.
  }
  return next;
}

export function isLevelOpen(id: number, unlocked: number): boolean {
  return id >= 1 && id <= LEVEL_COUNT && id <= Math.min(unlocked, LEVEL_COUNT);
}

export function loadPlayerName(): string {
  try {
    const raw = localStorage.getItem(NAME_KEY);
    if (typeof raw !== "string") return "";
    return raw.trim().replace(/\s+/g, " ").slice(0, 18);
  } catch {
    return "";
  }
}

export function savePlayerName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 18);
  if (clean.length > 0) localStorage.setItem(NAME_KEY, clean);
  return clean;
}
