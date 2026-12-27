/**
 * 0.222: every profile has a personal code. Whoever knows it can open the profile on another device; there is no
 * e-mail and no password. 12 letters and digits without look-alikes (no I, L, O, U, 0, 1) = 2^58 possibilities.
 */
const LETTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
export const CLOUD_CODE_LENGTH = 12;

export function newCloudCode(random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> = (bytes) => crypto.getRandomValues(bytes)): string {
  let code = "";
  while (code.length < CLOUD_CODE_LENGTH) {
    for (const byte of random(new Uint8Array(24))) {
      // 240 = 8 × 30: every letter equally likely
      if (byte < 240 && code.length < CLOUD_CODE_LENGTH) code += LETTERS[byte % LETTERS.length];
    }
  }
  return code;
}

/** Accepts what people type: small letters, spaces, dashes. Null when it cannot be a code. */
export function cleanCloudCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 60) return null;
  const code = raw.toUpperCase().replace(/[\s\-–—_.]/g, "");
  return code.length === CLOUD_CODE_LENGTH && [...code].every((letter) => LETTERS.includes(letter)) ? code : null;
}

export function showCloudCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, "$1-");
}

/** What the server keeps about one city of a profile (the city itself is a file of its own). */
export interface CloudCity {
  name: string;
  savedAt: string;
  population: number;
  /** Deleted by the player at this time; other devices then delete their copy too. */
  gone?: string;
}

export interface CloudDoc {
  /** As stored by the client (PlayerProfile). */
  profile: Record<string, unknown> | null;
  profileAt: number;
  /** Highest unlocked campaign level. */
  unlocked: number;
  cities: Record<string, CloudCity>;
}
