/** 0.197 / 0.202: Expressive modular stylized player avatar configuration & deterministic legacy fallback. */

import { isArtId } from "../../../shared/src/art.ts";
import { SHOP } from "../../../shared/src/wallet.ts";

export type AvatarHairStyle =
  | "short"
  | "quiff"
  | "sidepart"
  | "bob"
  | "ponytail"
  | "pigtails"
  | "bun"
  | "curly"
  | "long"
  | "afro"
  | "mohawk"
  | "buzz"
  | "braid"
  | "bald"
  | "wavy"
  | "undercut"
  | "mullet"
  | "spacebuns"
  | "topknot"
  | "dreads"
  | "cornrows"
  | "braids";

export type AvatarExpression = "friendly" | "grin" | "cool";
export type AvatarFacialDetail = "none" | "freckles" | "mustache" | "beard";
export type AvatarShirtStyle = "tee" | "striped" | "polo" | "hoodie" | "jacket" | "overalls" | "sweater" | "suit" | "hivis" | "dress" | "tank" | "hawaii" | "jersey" | "flannel" | "puffer" | "cardigan";
export type AvatarAccessory = "none" | "glasses" | "sunglasses" | "cap" | "beanie" | "sunhat" | "scarf" | "headphones" | "backpack" | "tophat" | "crown" | "flower" | "headband" | "buckethat" | "earrings" | "bowtie" | ShopWear;
/** Bought with the player's own money, never put on by chance. */
export type ShopWear = "cowboy" | "goggles" | "helm" | "wreath" | "guitar" | "cape" | "viking" | "wings";
export type AvatarBottomStyle = "jeans" | "shorts" | "skirt" | "cargo" | "joggers" | "wide" | "leggings";
export type AvatarShoeStyle = "sneaker" | "boots" | "sandals" | "hightops" | "bunny";
export type AvatarBuild = "slim" | "normal" | "sturdy";
export type AvatarHeight = "small" | "medium" | "tall";

export interface AvatarConfig {
  skin: number;
  hairStyle: AvatarHairStyle;
  hairColor: number;
  expression: AvatarExpression;
  facialDetail: AvatarFacialDetail;
  shirtStyle: AvatarShirtStyle;
  shirtColor: number;
  pantsColor: number;
  accessory: AvatarAccessory;
  backdrop: number;
  bottomStyle: AvatarBottomStyle;
  shoeStyle: AvatarShoeStyle;
  build: AvatarBuild;
  height: AvatarHeight;
  /** Own paintings (art.ts) on the board and on the shirt. */
  artBoard?: string;
  artShirt?: string;
  /** "2nd" on the back for a few minutes after a lost race; never saved. */
  sticker?: boolean;
}

export interface SwatchOption {
  label: string;
  hex: string;
  num: number;
}

export interface BackdropOption extends SwatchOption {
  /** Deeper outer studio vignette tone for radial portrait gradient. */
  edgeHex: string;
  /** Soft inner highlight tone behind head. */
  glowHex: string;
}

export const AVATAR_SKINS: readonly SwatchOption[] = [
  { label: "Hell", hex: "#f4d6b8", num: 0xf4d6b8 },
  { label: "Pfirsich", hex: "#ecc39b", num: 0xecc39b },
  { label: "Warm", hex: "#dfb082", num: 0xdfb082 },
  { label: "Olive", hex: "#c79161", num: 0xc79161 },
  { label: "Karamell", hex: "#9d6840", num: 0x9d6840 },
  { label: "Dunkel", hex: "#6f462c", num: 0x6f462c },
  { label: "Porzellan", hex: "#f9e2cd", num: 0xf9e2cd },
  { label: "Ebenholz", hex: "#4e3122", num: 0x4e3122 },
] as const;

export const AVATAR_EXPRESSIONS: readonly { id: AvatarExpression; label: string }[] = [
  { id: "friendly", label: "Freundlich" },
  { id: "grin", label: "Grinsen" },
  { id: "cool", label: "Schmunzeln" },
] as const;

export const AVATAR_FACIAL_DETAILS: readonly { id: AvatarFacialDetail; label: string }[] = [
  { id: "none", label: "Keins" },
  { id: "freckles", label: "Sommersprossen" },
  { id: "mustache", label: "Schnurrbart" },
  { id: "beard", label: "Vollbart" },
] as const;

export const AVATAR_HAIR_STYLES: readonly { id: AvatarHairStyle; label: string }[] = [
  { id: "short", label: "Kurz" },
  { id: "quiff", label: "Tolle" },
  { id: "sidepart", label: "Scheitel" },
  { id: "bob", label: "Bob" },
  { id: "ponytail", label: "Zopf" },
  { id: "pigtails", label: "Doppelzopf" },
  { id: "bun", label: "Dutt" },
  { id: "curly", label: "Locken" },
  { id: "long", label: "Lang" },
  { id: "afro", label: "Afro" },
  { id: "mohawk", label: "Irokese" },
  { id: "buzz", label: "Stoppeln" },
  { id: "braid", label: "Flechtzopf" },
  { id: "bald", label: "Glatze" },
  { id: "wavy", label: "Wellen" },
  { id: "undercut", label: "Undercut" },
  { id: "mullet", label: "Vokuhila" },
  { id: "spacebuns", label: "Zwei Dutts" },
  { id: "topknot", label: "Topknot" },
  { id: "dreads", label: "Dreads" },
  { id: "cornrows", label: "Cornrows" },
  { id: "braids", label: "Zwei Zöpfe" },
] as const;

export const AVATAR_HAIR_COLORS: readonly SwatchOption[] = [
  { label: "Schwarz", hex: "#231d1a", num: 0x231d1a },
  { label: "Dunkelbraun", hex: "#4a3122", num: 0x4a3122 },
  { label: "Kastanie", hex: "#7c4728", num: 0x7c4728 },
  { label: "Kupfer", hex: "#b8552a", num: 0xb8552a },
  { label: "Blond", hex: "#dfb563", num: 0xdfb563 },
  { label: "Silber", hex: "#c7ccd2", num: 0xc7ccd2 },
  { label: "Parkgrün", hex: "#2f7450", num: 0x2f7450 },
  { label: "Rosé", hex: "#dd8b9c", num: 0xdd8b9c },
  { label: "Petrol", hex: "#2f8f96", num: 0x2f8f96 },
  { label: "Flieder", hex: "#9a82b8", num: 0x9a82b8 },
  { label: "Platin", hex: "#efe3c8", num: 0xefe3c8 },
] as const;

export const AVATAR_SHIRT_STYLES: readonly { id: AvatarShirtStyle; label: string }[] = [
  { id: "tee", label: "Shirt" },
  { id: "striped", label: "Streifen" },
  { id: "polo", label: "Polo" },
  { id: "hoodie", label: "Hoodie" },
  { id: "jacket", label: "Jacke" },
  { id: "overalls", label: "Latzhose" },
  { id: "sweater", label: "Pullover" },
  { id: "suit", label: "Anzug" },
  { id: "hivis", label: "Warnweste" },
  { id: "dress", label: "Kleid" },
  { id: "tank", label: "Tanktop" },
  { id: "hawaii", label: "Hawaiihemd" },
  { id: "jersey", label: "Trikot" },
  { id: "flannel", label: "Karohemd" },
  { id: "puffer", label: "Daunenjacke" },
  { id: "cardigan", label: "Strickjacke" },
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
  { label: "Petrol", hex: "#2f9c9c", num: 0x2f9c9c },
  { label: "Rosé", hex: "#e59aa0", num: 0xe59aa0 },
  { label: "Flieder", hex: "#9a82b8", num: 0x9a82b8 },
  { label: "Pflaume", hex: "#5b4c58", num: 0x5b4c58 },
] as const;

export const AVATAR_PANTS_COLORS: readonly SwatchOption[] = [
  { label: "Jeans", hex: "#334d6e", num: 0x334d6e },
  { label: "Anthrazit", hex: "#363b40", num: 0x363b40 },
  { label: "Khaki", hex: "#9b8764", num: 0x9b8764 },
  { label: "Oliv", hex: "#4a5c3d", num: 0x4a5c3d },
  { label: "Braun", hex: "#5f4432", num: 0x5f4432 },
  { label: "Bordeaux", hex: "#6a2e35", num: 0x6a2e35 },
  { label: "Creme", hex: "#e6dcc4", num: 0xe6dcc4 },
  { label: "Petrol", hex: "#2f7f86", num: 0x2f7f86 },
  { label: "Rost", hex: "#b5553c", num: 0xb5553c },
] as const;

export const AVATAR_ACCESSORIES: readonly { id: AvatarAccessory; label: string }[] = [
  { id: "none", label: "Keine" },
  { id: "glasses", label: "Brille" },
  { id: "sunglasses", label: "Sonnenbrille" },
  { id: "cap", label: "Kappe" },
  { id: "beanie", label: "Beanie" },
  { id: "sunhat", label: "Strohhut" },
  { id: "scarf", label: "Halstuch" },
  { id: "headphones", label: "Kopfhörer" },
  { id: "backpack", label: "Rucksack" },
  { id: "tophat", label: "Zylinder" },
  { id: "crown", label: "Krone" },
  { id: "flower", label: "Blume" },
  { id: "headband", label: "Stirnband" },
  { id: "buckethat", label: "Fischerhut" },
  { id: "earrings", label: "Ohrringe" },
  { id: "bowtie", label: "Fliege" },
] as const;

/** Same ids as in the shop (`w_…`), see shared/src/wallet.ts. */
export const SHOP_WEAR: readonly { id: ShopWear; label: string }[] = SHOP.flatMap((item) => (item.kind === "wear" ? [{ id: item.id.slice(2) as ShopWear, label: item.name }] : []));

export const AVATAR_BOTTOM_STYLES: readonly { id: AvatarBottomStyle; label: string }[] = [
  { id: "jeans", label: "Lange Hose" },
  { id: "shorts", label: "Shorts" },
  { id: "skirt", label: "Rock" },
  { id: "cargo", label: "Cargohose" },
  { id: "joggers", label: "Jogginghose" },
  { id: "wide", label: "Schlaghose" },
  { id: "leggings", label: "Leggings" },
] as const;

export const AVATAR_SHOE_STYLES: readonly { id: AvatarShoeStyle; label: string }[] = [
  { id: "sneaker", label: "Sneaker" },
  { id: "boots", label: "Stiefel" },
  { id: "sandals", label: "Sandalen" },
  { id: "hightops", label: "Hohe Sneaker" },
  { id: "bunny", label: "Hasenschuhe" },
] as const;

export const AVATAR_BUILDS: readonly { id: AvatarBuild; label: string }[] = [
  { id: "slim", label: "Schlank" },
  { id: "normal", label: "Normal" },
  { id: "sturdy", label: "Kräftig" },
] as const;

export const AVATAR_HEIGHTS: readonly { id: AvatarHeight; label: string }[] = [
  { id: "small", label: "Klein" },
  { id: "medium", label: "Mittel" },
  { id: "tall", label: "Groß" },
] as const;

/** Warm Parkschild-style portrait backdrop tones (no AI-slop neon/purple). */
export const AVATAR_BACKDROPS: readonly BackdropOption[] = [
  { label: "Salbei", hex: "#5b8e72", edgeHex: "#2e5440", glowHex: "#87b99b", num: 0x3c6950 },
  { label: "Sonnengold", hex: "#e2be74", edgeHex: "#a77c32", glowHex: "#f4dfac", num: 0xc29747 },
  { label: "Terrakotta", hex: "#d68a6a", edgeHex: "#8f4a31", glowHex: "#ebb196", num: 0xb16549 },
  { label: "Himmel", hex: "#6da0be", edgeHex: "#3a6582", glowHex: "#9fc8de", num: 0x4e7f9e },
  { label: "Wiese", hex: "#82a868", edgeHex: "#466837", glowHex: "#b0cf98", num: 0x60864c },
  { label: "Creme", hex: "#dac9a9", edgeHex: "#9c8765", glowHex: "#f2e7d0", num: 0xb8a381 },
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

/** The same for a child: no beard, no suit, small. */
export function childAvatarForSeed(seed: string): AvatarConfig {
  const base = defaultAvatarForSeed(seed);
  const grown = base.shirtStyle === "suit" || base.shirtStyle === "hivis";
  return {
    ...base,
    facialDetail: base.facialDetail === "freckles" ? "freckles" : "none",
    shirtStyle: grown ? "striped" : base.shirtStyle,
    accessory: base.accessory === "tophat" ? "cap" : base.accessory,
    build: "slim",
    height: "small",
  };
}

/** Deterministic, expressive resident avatar for profiles without a saved custom avatar. */
export function defaultAvatarForSeed(seed: string): AvatarConfig {
  const st = { s: hashSeed(seed || "cityline") };
  // Only from the first collection: whoever never chose a look keeps the one they have
  const detailRoll = nextRand(st);
  const facialDetail: AvatarFacialDetail =
    detailRoll < 0.22 ? "freckles" : detailRoll < 0.34 ? "mustache" : detailRoll < 0.46 ? "beard" : "none";
  return {
    skin: Math.floor(nextRand(st) * 6),
    hairStyle: pickFrom(AVATAR_HAIR_STYLES.slice(0, 14), nextRand(st)).id,
    hairColor: Math.floor(nextRand(st) * 6),
    expression: pickFrom(AVATAR_EXPRESSIONS, nextRand(st)).id,
    facialDetail,
    shirtStyle: pickFrom(AVATAR_SHIRT_STYLES.slice(0, 10), nextRand(st)).id,
    shirtColor: Math.floor(nextRand(st) * 8),
    pantsColor: Math.floor(nextRand(st) * 6),
    accessory: nextRand(st) < 0.6 ? pickFrom(AVATAR_ACCESSORIES.slice(1, 12), nextRand(st)).id : "none",
    backdrop: Math.floor(nextRand(st) * AVATAR_BACKDROPS.length),
    bottomStyle: pickFrom(AVATAR_BOTTOM_STYLES.slice(0, 4), nextRand(st)).id,
    shoeStyle: pickFrom(AVATAR_SHOE_STYLES.slice(0, 3), nextRand(st)).id,
    build: pickFrom(AVATAR_BUILDS, nextRand(st)).id,
    height: pickFrom(AVATAR_HEIGHTS, nextRand(st)).id,
  };
}

/** Roll a cohesive, expressive random avatar look. */
export function randomizeAvatar(rng: () => number = Math.random): AvatarConfig {
  const skin = Math.floor(rng() * AVATAR_SKINS.length);
  const hairStyle = pickFrom(AVATAR_HAIR_STYLES, rng()).id;
  const hairColor = Math.floor(rng() * AVATAR_HAIR_COLORS.length);
  const expression = pickFrom(AVATAR_EXPRESSIONS, rng()).id;
  const detailRoll = rng();
  const facialDetail: AvatarFacialDetail =
    detailRoll < 0.24 ? "freckles" : detailRoll < 0.38 ? "mustache" : detailRoll < 0.52 ? "beard" : "none";
  const shirtStyle = pickFrom(AVATAR_SHIRT_STYLES, rng()).id;
  const shirtColor = Math.floor(rng() * AVATAR_SHIRT_COLORS.length);
  const pantsColor = Math.floor(rng() * AVATAR_PANTS_COLORS.length);
  const accessory = rng() < 0.75 ? pickFrom(AVATAR_ACCESSORIES.slice(1), rng()).id : "none";
  const backdrop = Math.floor(rng() * AVATAR_BACKDROPS.length);
  return {
    skin,
    hairStyle,
    hairColor,
    expression,
    facialDetail,
    shirtStyle,
    shirtColor,
    pantsColor,
    accessory,
    backdrop,
    bottomStyle: pickFrom(AVATAR_BOTTOM_STYLES, rng()).id,
    shoeStyle: pickFrom(AVATAR_SHOE_STYLES, rng()).id,
    build: pickFrom(AVATAR_BUILDS, rng()).id,
    height: pickFrom(AVATAR_HEIGHTS, rng()).id,
  };
}

/** Validate and normalize any stored or partial avatar config with safe fallback. */
export function sanitizeAvatarConfig(raw: unknown, fallbackSeed = "cityline"): AvatarConfig {
  const base = defaultAvatarForSeed(fallbackSeed);
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<AvatarConfig>;
  const hairStyle = AVATAR_HAIR_STYLES.some((h) => h.id === obj.hairStyle) ? obj.hairStyle! : base.hairStyle;
  const expression = AVATAR_EXPRESSIONS.some((e) => e.id === obj.expression) ? obj.expression! : base.expression;
  const facialDetail = AVATAR_FACIAL_DETAILS.some((f) => f.id === obj.facialDetail)
    ? obj.facialDetail!
    : base.facialDetail;
  const shirtStyle = AVATAR_SHIRT_STYLES.some((s) => s.id === obj.shirtStyle) ? obj.shirtStyle! : base.shirtStyle;
  const accessory = [...AVATAR_ACCESSORIES, ...SHOP_WEAR].some((a) => a.id === obj.accessory) ? obj.accessory! : base.accessory;
  return {
    skin: clampIndex(obj.skin, AVATAR_SKINS.length, base.skin),
    hairStyle,
    hairColor: clampIndex(obj.hairColor, AVATAR_HAIR_COLORS.length, base.hairColor),
    expression,
    facialDetail,
    shirtStyle,
    shirtColor: clampIndex(obj.shirtColor, AVATAR_SHIRT_COLORS.length, base.shirtColor),
    pantsColor: clampIndex(obj.pantsColor, AVATAR_PANTS_COLORS.length, base.pantsColor),
    accessory,
    backdrop: clampIndex(obj.backdrop, AVATAR_BACKDROPS.length, base.backdrop),
    bottomStyle: AVATAR_BOTTOM_STYLES.some((b) => b.id === obj.bottomStyle) ? obj.bottomStyle! : "jeans",
    shoeStyle: AVATAR_SHOE_STYLES.some((b) => b.id === obj.shoeStyle) ? obj.shoeStyle! : "sneaker",
    build: AVATAR_BUILDS.some((b) => b.id === obj.build) ? obj.build! : "normal",
    height: AVATAR_HEIGHTS.some((b) => b.id === obj.height) ? obj.height! : "medium",
    ...(isArtId(obj.artBoard) ? { artBoard: obj.artBoard } : {}),
    ...(isArtId(obj.artShirt) ? { artShirt: obj.artShirt } : {}),
  };
}

export function avatarKey(config: AvatarConfig): string {
  return [
    config.skin,
    config.hairStyle,
    config.hairColor,
    config.expression,
    config.facialDetail,
    config.shirtStyle,
    config.shirtColor,
    config.pantsColor,
    config.accessory,
    config.backdrop,
    config.bottomStyle,
    config.shoeStyle,
    config.build,
    config.height,
    config.sticker ? "2nd" : "",
    config.artShirt ?? "",
    config.artBoard ?? "",
  ].join("-");
}

export function avatarShirtHex(config: AvatarConfig): string {
  return AVATAR_SHIRT_COLORS[config.shirtColor]?.hex ?? AVATAR_SHIRT_COLORS[0]!.hex;
}

export function avatarShirtNum(config: AvatarConfig): number {
  return AVATAR_SHIRT_COLORS[config.shirtColor]?.num ?? AVATAR_SHIRT_COLORS[0]!.num;
}

export function avatarSkinNumber(config: AvatarConfig): number {
  return (AVATAR_SKINS[config.skin] ?? AVATAR_SKINS[0]!).num;
}

export function avatarBackdrop(config: AvatarConfig): BackdropOption {
  return AVATAR_BACKDROPS[config.backdrop] ?? AVATAR_BACKDROPS[0]!;
}

/** Crisp stylized SVG close-up portrait (used as fallback when WebGL is unavailable). */
export function renderAvatarPortraitSvg(config: AvatarConfig): string {
  const skin = AVATAR_SKINS[config.skin]?.hex ?? AVATAR_SKINS[0]!.hex;
  const hair = AVATAR_HAIR_COLORS[config.hairColor]?.hex ?? AVATAR_HAIR_COLORS[0]!.hex;
  const shirt = AVATAR_SHIRT_COLORS[config.shirtColor]?.hex ?? AVATAR_SHIRT_COLORS[0]!.hex;
  const pants = AVATAR_PANTS_COLORS[config.pantsColor]?.hex ?? AVATAR_PANTS_COLORS[0]!.hex;
  const bg = avatarBackdrop(config);

  let hairBack = "";
  let hairFront = "";
  if (config.hairStyle === "short") {
    hairFront = `<path d="M24,44 Q28,19 50,17 Q72,19 76,44 Q67,33 52,31 Q37,33 24,44 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "quiff") {
    hairFront = `<path d="M25,44 Q26,20 44,11 Q68,12 75,39 Q65,29 50,27 Q35,31 25,44 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "sidepart") {
    hairFront = `<path d="M24,44 Q27,18 52,17 Q74,20 76,44 Q68,31 58,28 Q42,35 24,44 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "bob") {
    hairBack = `<path d="M20,40 Q22,74 34,74 L66,74 Q78,74 80,40 Q74,19 50,18 Q26,19 20,40 Z" fill="${hair}"/>`;
    hairFront = `<path d="M25,42 Q30,19 50,17 Q70,19 75,42 Q64,31 50,30 Q36,31 25,42 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "ponytail") {
    hairBack = `<path d="M68,26 Q86,28 84,56 Q77,64 70,54 Z" fill="${hair}"/><circle cx="69" cy="28" r="4.5" fill="${shirt}"/>`;
    hairFront = `<path d="M25,42 Q30,19 50,17 Q70,19 75,42 Q64,32 50,30 Q36,32 25,42 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "pigtails") {
    hairBack = `<circle cx="20" cy="48" r="10" fill="${hair}"/><circle cx="80" cy="48" r="10" fill="${hair}"/><circle cx="24" cy="39" r="3.5" fill="${shirt}"/><circle cx="76" cy="39" r="3.5" fill="${shirt}"/>`;
    hairFront = `<path d="M25,42 Q30,19 50,17 Q70,19 75,42 Q64,32 50,30 Q36,32 25,42 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "bun") {
    hairBack = `<circle cx="50" cy="14" r="10.5" fill="${hair}"/><rect x="42" y="20" width="16" height="3.5" rx="2" fill="${shirt}"/>`;
    hairFront = `<path d="M25,41 Q30,20 50,18 Q70,20 75,41 Q66,32 50,30 Q34,32 25,41 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "curly") {
    hairBack = `<circle cx="24" cy="35" r="11" fill="${hair}"/><circle cx="76" cy="35" r="11" fill="${hair}"/>`;
    hairFront = `<circle cx="33" cy="23" r="11" fill="${hair}"/><circle cx="50" cy="18" r="12" fill="${hair}"/><circle cx="67" cy="23" r="11" fill="${hair}"/>`;
  }

  if (config.hairStyle === "long" || config.hairStyle === "braid") {
    hairBack = `<path d="M21,40 Q18,84 32,86 L68,86 Q82,84 79,40 Q74,17 50,16 Q26,17 21,40 Z" fill="${hair}"/>`;
    hairFront = `<path d="M25,42 Q30,19 50,17 Q70,19 75,42 Q64,31 50,30 Q36,31 25,42 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "afro") {
    hairBack = `<circle cx="50" cy="36" r="34" fill="${hair}"/>`;
    hairFront = `<path d="M25,42 Q30,19 50,17 Q70,19 75,42 Q64,31 50,30 Q36,31 25,42 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "mohawk") {
    hairFront = `<path d="M42,32 L45,6 L50,14 L55,6 L58,32 Z" fill="${hair}"/>`;
  } else if (config.hairStyle === "buzz") {
    hairFront = `<path d="M28,42 Q32,24 50,23 Q68,24 72,42 Q62,32 50,32 Q38,32 28,42 Z" fill="${hair}" opacity="0.7"/>`;
  }

  let outfitSvg = `<path d="M18,100 L28,74 Q50,69 72,74 L82,100 Z" fill="${shirt}"/>`;
  if (config.shirtStyle === "striped") {
    outfitSvg += `<path d="M24,84 L76,84" stroke="#faf4e4" stroke-width="4"/><path d="M21,93 L79,93" stroke="#faf4e4" stroke-width="4"/>`;
  } else if (config.shirtStyle === "overalls") {
    outfitSvg += `<rect x="33" y="74" width="7" height="26" fill="${pants}"/><rect x="60" y="74" width="7" height="26" fill="${pants}"/><rect x="35" y="84" width="30" height="16" fill="${pants}"/><circle cx="36.5" cy="86" r="2" fill="#e2a634"/><circle cx="63.5" cy="86" r="2" fill="#e2a634"/>`;
  } else if (config.shirtStyle === "jacket") {
    outfitSvg += `<polygon points="43,74 57,74 55,100 45,100" fill="#faf4e4"/>`;
  } else if (config.shirtStyle === "polo") {
    outfitSvg += `<polygon points="39,73 50,82 61,73" fill="#faf4e4"/>`;
  }

  let detailSvg = "";
  if (config.facialDetail === "freckles") {
    detailSvg = `<g fill="#9e5a3a" opacity="0.65"><circle cx="35" cy="54" r="1.1"/><circle cx="39" cy="56" r="1.1"/><circle cx="33" cy="57" r="1"/><circle cx="65" cy="54" r="1.1"/><circle cx="61" cy="56" r="1.1"/><circle cx="67" cy="57" r="1"/></g>`;
  } else if (config.facialDetail === "mustache") {
    detailSvg = `<path d="M40,58 Q45,54 50,57 Q55,54 60,58 Q55,61 50,59 Q45,61 40,58 Z" fill="${hair}"/>`;
  } else if (config.facialDetail === "beard") {
    detailSvg = `<path d="M29,52 Q30,72 50,74 Q70,72 71,52 Q66,58 59,57 Q50,55 41,57 Q34,58 29,52 Z" fill="${hair}"/>`;
  }

  let mouthSvg = `<path d="M43 59 Q50 65 57 59" fill="none" stroke="#9b4d40" stroke-width="2.6" stroke-linecap="round"/>`;
  let browsSvg = `<path d="M35,41 Q40,39 45,41" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/><path d="M55,41 Q60,39 65,41" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/>`;
  if (config.expression === "grin") {
    mouthSvg = `<path d="M41 58 Q50 68 59 58 Z" fill="#8b3b30"/><path d="M43 59 Q50 62 57 59" fill="none" stroke="#faf6ec" stroke-width="2.4" stroke-linecap="round"/>`;
    browsSvg = `<path d="M35,39 Q40,36 45,39" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/><path d="M55,39 Q60,36 65,39" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/>`;
  } else if (config.expression === "cool") {
    mouthSvg = `<path d="M44 60 Q52 63 59 57" fill="none" stroke="#9b4d40" stroke-width="2.6" stroke-linecap="round"/>`;
    browsSvg = `<path d="M35,41 Q40,40 45,41" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/><path d="M55,40 Q60,36 65,39" fill="none" stroke="${hair}" stroke-width="2.3" stroke-linecap="round"/>`;
  }

  let accSvg = "";
  if (config.accessory === "cap") {
    accSvg = `<path d="M23,33 Q30,15 70,15 Q77,33 77,33 Z" fill="${shirt}"/><path d="M21,31 L84,31 Q78,38 25,37 Z" fill="#1e2d24"/>`;
  } else if (config.accessory === "beanie") {
    accSvg = `<path d="M24,35 Q28,12 50,12 Q72,12 76,35 Z" fill="${shirt}"/><rect x="22" y="29" width="56" height="9" rx="4" fill="${shirt}" stroke="#1c2a21" stroke-opacity="0.2"/><circle cx="50" cy="10" r="6" fill="#f3ebd8"/>`;
  } else if (config.accessory === "sunhat") {
    accSvg = `<ellipse cx="50" cy="28" rx="39" ry="8" fill="#e6c885"/><polygon points="30,27 35,13 65,13 70,27" fill="#f0d79d"/><rect x="31" y="22" width="38" height="4.5" fill="${shirt}"/>`;
  } else if (config.accessory === "glasses") {
    accSvg = `<circle cx="39" cy="48" r="8.5" fill="#d8f0ff" fill-opacity="0.22" stroke="#252c28" stroke-width="2.8"/><circle cx="61" cy="48" r="8.5" fill="#d8f0ff" fill-opacity="0.22" stroke="#252c28" stroke-width="2.8"/><line x1="47.5" y1="48" x2="52.5" y2="48" stroke="#252c28" stroke-width="2.6"/>`;
  } else if (config.accessory === "sunglasses") {
    accSvg = `<rect x="29" y="42" width="18" height="12" rx="4" fill="#1f2523" stroke="#d9a441" stroke-width="1.8"/><rect x="53" y="42" width="18" height="12" rx="4" fill="#1f2523" stroke="#d9a441" stroke-width="1.8"/><line x1="47" y1="46" x2="53" y2="46" stroke="#d9a441" stroke-width="2.2"/>`;
  } else if (config.accessory === "scarf") {
    accSvg = `<path d="M27,72 Q50,78 73,72 L70,86 Q50,90 30,86 Z" fill="#d64527"/><polygon points="56,79 68,79 72,98 58,98" fill="#b7361c"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs>
      <radialGradient id="g" cx="46%" cy="38%" r="68%">
        <stop offset="0%" stop-color="${bg.glowHex}"/>
        <stop offset="52%" stop-color="${bg.hex}"/>
        <stop offset="100%" stop-color="${bg.edgeHex}"/>
      </radialGradient>
    </defs>
    <rect width="100" height="100" rx="14" fill="url(#g)"/>
    ${hairBack}
    ${outfitSvg}
    <rect x="43" y="64" width="14" height="14" rx="5" fill="${skin}"/>
    <circle cx="27" cy="50" r="5.5" fill="${skin}"/>
    <circle cx="73" cy="50" r="5.5" fill="${skin}"/>
    <ellipse cx="50" cy="49" rx="22" ry="23" fill="${skin}"/>
    <ellipse cx="35" cy="56" rx="5" ry="3" fill="#f28c7d" opacity="0.34"/>
    <ellipse cx="65" cy="56" rx="5" ry="3" fill="#f28c7d" opacity="0.34"/>
    ${hairFront}
    ${detailSvg}
    ${browsSvg}
    <ellipse cx="40" cy="48" rx="3.4" ry="4.1" fill="#231b17"/>
    <ellipse cx="60" cy="48" rx="3.4" ry="4.1" fill="#231b17"/>
    <circle cx="41.3" cy="46.2" r="1.4" fill="#ffffff"/>
    <circle cx="61.3" cy="46.2" r="1.4" fill="#ffffff"/>
    <circle cx="38.9" cy="49.5" r="0.7" fill="#ffffff" opacity="0.85"/>
    <circle cx="58.9" cy="49.5" r="0.7" fill="#ffffff" opacity="0.85"/>
    ${mouthSvg}
    ${accSvg}
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
