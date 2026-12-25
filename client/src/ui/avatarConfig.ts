/** 0.197: Modular low-poly player avatar configuration (resident-style) & deterministic legacy fallback. */

export type AvatarHairStyle = "short" | "quiff" | "bob" | "bun" | "curly" | "bald";
export type AvatarShirtStyle = "tee" | "polo" | "hoodie" | "jacket";
export type AvatarAccessory = "none" | "cap" | "sunhat" | "glasses" | "scarf";

export interface AvatarConfig {
  skin: number;
  hairStyle: AvatarHairStyle;
  hairColor: number;
  shirtStyle: AvatarShirtStyle;
  shirtColor: number;
  pantsColor: number;
  accessory: AvatarAccessory;
}

export interface SwatchOption {
  label: string;
  hex: string;
  num: number;
}

export const AVATAR_SKINS: readonly SwatchOption[] = [
  { label: "Hell", hex: "#f4d6b8", num: 0xf4d6b8 },
  { label: "Pfirsich", hex: "#ecc39b", num: 0xecc39b },
  { label: "Warm", hex: "#dfb082", num: 0xdfb082 },
  { label: "Olive", hex: "#c79161", num: 0xc79161 },
  { label: "Karamell", hex: "#9d6840", num: 0x9d6840 },
  { label: "Dunkel", hex: "#6f462c", num: 0x6f462c },
] as const;

export const AVATAR_HAIR_STYLES: readonly { id: AvatarHairStyle; label: string }[] = [
  { id: "short", label: "Kurz" },
  { id: "quiff", label: "Tolle" },
  { id: "bob", label: "Bob" },
  { id: "bun", label: "Dutt" },
  { id: "curly", label: "Locken" },
  { id: "bald", label: "Glatze" },
] as const;

export const AVATAR_HAIR_COLORS: readonly SwatchOption[] = [
  { label: "Schwarz", hex: "#231d1a", num: 0x231d1a },
  { label: "Dunkelbraun", hex: "#4a3122", num: 0x4a3122 },
  { label: "Kastanie", hex: "#7c4728", num: 0x7c4728 },
  { label: "Kupfer", hex: "#b8552a", num: 0xb8552a },
  { label: "Blond", hex: "#dfb563", num: 0xdfb563 },
  { label: "Silber", hex: "#c7ccd2", num: 0xc7ccd2 },
  { label: "Parkgrün", hex: "#2f7450", num: 0x2f7450 },
] as const;

export const AVATAR_SHIRT_STYLES: readonly { id: AvatarShirtStyle; label: string }[] = [
  { id: "tee", label: "Shirt" },
  { id: "polo", label: "Polo" },
  { id: "hoodie", label: "Hoodie" },
  { id: "jacket", label: "Jacke" },
] as const;

export const AVATAR_SHIRT_COLORS: readonly SwatchOption[] = [
  { label: "Signalrot", hex: "#d64527", num: 0xd64527 },
  { label: "Parkgrün", hex: "#2f6b47", num: 0x2f6b47 },
  { label: "Marquee-Gold", hex: "#e2a634", num: 0xe2a634 },
  { label: "Himmelblau", hex: "#3576a8", num: 0x3576a8 },
  { label: "Creme", hex: "#ebe2cc", num: 0xebe2cc },
  { label: "Terrakotta", hex: "#c46b3a", num: 0xc46b3a },
  { label: "Beere", hex: "#8e405e", num: 0x8e405e },
  { label: "Marine", hex: "#2a3e59", num: 0x2a3e59 },
] as const;

export const AVATAR_PANTS_COLORS: readonly SwatchOption[] = [
  { label: "Jeans", hex: "#334d6e", num: 0x334d6e },
  { label: "Anthrazit", hex: "#363b40", num: 0x363b40 },
  { label: "Khaki", hex: "#9b8764", num: 0x9b8764 },
  { label: "Oliv", hex: "#4a5c3d", num: 0x4a5c3d },
  { label: "Braun", hex: "#5f4432", num: 0x5f4432 },
  { label: "Bordeaux", hex: "#6a2e35", num: 0x6a2e35 },
] as const;

export const AVATAR_ACCESSORIES: readonly { id: AvatarAccessory; label: string }[] = [
  { id: "none", label: "Keine" },
  { id: "cap", label: "Kappe" },
  { id: "sunhat", label: "Sonnenhut" },
  { id: "glasses", label: "Brille" },
  { id: "scarf", label: "Schal" },
] as const;

function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function nextRand(state: { s: number }): number {
  let x = state.s >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.s = x >>> 0;
  return (state.s >>> 0) / 4294967296;
}

function pickFrom<T>(arr: readonly T[], r: number): T {
  const idx = Math.max(0, Math.min(arr.length - 1, Math.floor(r * arr.length)));
  return arr[idx]!;
}

function clampIndex(value: unknown, length: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const n = Math.floor(value);
  return n >= 0 && n < length ? n : fallback;
}

/** Deterministic, friendly resident avatar for legacy profiles without a saved custom avatar. */
export function defaultAvatarForSeed(seed: string): AvatarConfig {
  const st = { s: hashSeed(seed || "cityline") };
  return {
    skin: Math.floor(nextRand(st) * AVATAR_SKINS.length),
    hairStyle: pickFrom(AVATAR_HAIR_STYLES, nextRand(st)).id,
    hairColor: Math.floor(nextRand(st) * (AVATAR_HAIR_COLORS.length - 1)),
    shirtStyle: pickFrom(AVATAR_SHIRT_STYLES, nextRand(st)).id,
    shirtColor: Math.floor(nextRand(st) * AVATAR_SHIRT_COLORS.length),
    pantsColor: Math.floor(nextRand(st) * AVATAR_PANTS_COLORS.length),
    accessory: nextRand(st) < 0.45 ? pickFrom(AVATAR_ACCESSORIES.slice(1), nextRand(st)).id : "none",
  };
}

/** Roll a cohesive random avatar look. */
export function randomizeAvatar(rng: () => number = Math.random): AvatarConfig {
  const skin = Math.floor(rng() * AVATAR_SKINS.length);
  const hairStyle = pickFrom(AVATAR_HAIR_STYLES, rng()).id;
  const hairColor = Math.floor(rng() * AVATAR_HAIR_COLORS.length);
  const shirtStyle = pickFrom(AVATAR_SHIRT_STYLES, rng()).id;
  const shirtColor = Math.floor(rng() * AVATAR_SHIRT_COLORS.length);
  const pantsColor = Math.floor(rng() * AVATAR_PANTS_COLORS.length);
  const accessory = rng() < 0.65 ? pickFrom(AVATAR_ACCESSORIES.slice(1), rng()).id : "none";
  return { skin, hairStyle, hairColor, shirtStyle, shirtColor, pantsColor, accessory };
}

/** Validate and normalize any stored or partial avatar config with safe fallback. */
export function sanitizeAvatarConfig(raw: unknown, fallbackSeed = "cityline"): AvatarConfig {
  const base = defaultAvatarForSeed(fallbackSeed);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<AvatarConfig>;
  const hairStyle = AVATAR_HAIR_STYLES.some((h) => h.id === obj.hairStyle) ? obj.hairStyle! : base.hairStyle;
  const shirtStyle = AVATAR_SHIRT_STYLES.some((s) => s.id === obj.shirtStyle) ? obj.shirtStyle! : base.shirtStyle;
  const accessory = AVATAR_ACCESSORIES.some((a) => a.id === obj.accessory) ? obj.accessory! : base.accessory;
  return {
    skin: clampIndex(obj.skin, AVATAR_SKINS.length, base.skin),
    hairStyle,
    hairColor: clampIndex(obj.hairColor, AVATAR_HAIR_COLORS.length, base.hairColor),
    shirtStyle,
    shirtColor: clampIndex(obj.shirtColor, AVATAR_SHIRT_COLORS.length, base.shirtColor),
    pantsColor: clampIndex(obj.pantsColor, AVATAR_PANTS_COLORS.length, base.pantsColor),
    accessory,
  };
}

export function avatarKey(config: AvatarConfig): string {
  return `${config.skin}-${config.hairStyle}-${config.hairColor}-${config.shirtStyle}-${config.shirtColor}-${config.pantsColor}-${config.accessory}`;
}

export function avatarShirtHex(config: AvatarConfig): string {
  return AVATAR_SHIRT_COLORS[config.shirtColor]?.hex ?? AVATAR_SHIRT_COLORS[0]!.hex;
}

export function avatarShirtNum(config: AvatarConfig): number {
  return AVATAR_SHIRT_COLORS[config.shirtColor]?.num ?? AVATAR_SHIRT_COLORS[0]!.num;
}

/** Crisp low-poly faceted SVG close-up portrait (used as fallback when WebGL is unavailable). */
export function renderAvatarPortraitSvg(config: AvatarConfig): string {
  const skin = AVATAR_SKINS[config.skin]?.hex ?? AVATAR_SKINS[0]!.hex;
  const hair = AVATAR_HAIR_COLORS[config.hairColor]?.hex ?? AVATAR_HAIR_COLORS[0]!.hex;
  const shirt = AVATAR_SHIRT_COLORS[config.shirtColor]?.hex ?? AVATAR_SHIRT_COLORS[0]!.hex;

  let hairBack = "";
  let hairFront = "";
  if (config.hairStyle === "short") {
    hairFront = `<polygon points="24,42 30,22 50,18 70,22 76,42 68,34 50,31 32,34" fill="${hair}"/>`;
  } else if (config.hairStyle === "quiff") {
    hairFront = `<polygon points="24,43 27,20 46,12 68,17 76,41 67,33 50,28 32,34" fill="${hair}"/>`;
  } else if (config.hairStyle === "bob") {
    hairBack = `<polygon points="20,40 24,72 76,72 80,40 72,20 28,20" fill="${hair}"/>`;
    hairFront = `<polygon points="24,42 29,20 50,17 71,20 76,42 67,32 50,30 33,32" fill="${hair}"/>`;
  } else if (config.hairStyle === "bun") {
    hairBack = `<circle cx="50" cy="14" r="10" fill="${hair}"/>`;
    hairFront = `<polygon points="25,41 30,21 50,18 70,21 75,41 66,33 50,30 34,33" fill="${hair}"/>`;
  } else if (config.hairStyle === "curly") {
    hairBack = `<circle cx="26" cy="34" r="10" fill="${hair}"/><circle cx="74" cy="34" r="10" fill="${hair}"/>`;
    hairFront = `<circle cx="34" cy="23" r="10" fill="${hair}"/><circle cx="50" cy="19" r="11" fill="${hair}"/><circle cx="66" cy="23" r="10" fill="${hair}"/>`;
  }

  let accSvg = "";
  if (config.accessory === "cap") {
    accSvg = `<polygon points="23,32 30,17 70,17 77,32" fill="${shirt}"/><polygon points="21,31 82,31 76,37 25,37" fill="#182c21"/>`;
  } else if (config.accessory === "sunhat") {
    accSvg = `<ellipse cx="50" cy="28" rx="38" ry="8" fill="#e6c885"/><polygon points="30,27 35,14 65,14 70,27" fill="#f0d79d"/><rect x="31" y="23" width="38" height="4" fill="${shirt}"/>`;
  } else if (config.accessory === "glasses") {
    accSvg = `<rect x="30" y="42" width="16" height="11" rx="3" fill="none" stroke="#1b2420" stroke-width="3"/><rect x="54" y="42" width="16" height="11" rx="3" fill="none" stroke="#1b2420" stroke-width="3"/><line x1="46" y1="47" x2="54" y2="47" stroke="#1b2420" stroke-width="3"/>`;
  } else if (config.accessory === "scarf") {
    accSvg = `<polygon points="28,72 72,72 68,85 32,85" fill="#d64527"/><polygon points="56,78 68,78 72,96 58,96" fill="#b7361c"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="14" fill="#355c47"/>
    <circle cx="50" cy="52" r="42" fill="#46765c" opacity="0.45"/>
    ${hairBack}
    <path d="M18,100 L28,75 Q50,70 72,75 L82,100 Z" fill="${shirt}"/>
    <rect x="43" y="65" width="14" height="14" rx="5" fill="${skin}"/>
    <circle cx="27" cy="50" r="5.5" fill="${skin}"/>
    <circle cx="73" cy="50" r="5.5" fill="${skin}"/>
    <ellipse cx="50" cy="49" rx="22" ry="23" fill="${skin}"/>
    <ellipse cx="35" cy="56" rx="5" ry="3" fill="#f28c7d" opacity="0.35"/>
    <ellipse cx="65" cy="56" rx="5" ry="3" fill="#f28c7d" opacity="0.35"/>
    ${hairFront}
    <ellipse cx="40" cy="48" rx="3.4" ry="4" fill="#231b17"/>
    <ellipse cx="60" cy="48" rx="3.4" ry="4" fill="#231b17"/>
    <circle cx="41.2" cy="46.4" r="1.3" fill="#ffffff"/>
    <circle cx="61.2" cy="46.4" r="1.3" fill="#ffffff"/>
    <path d="M43 59 Q50 65 57 59" fill="none" stroke="#9b4d40" stroke-width="2.6" stroke-linecap="round"/>
    ${accSvg}
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
