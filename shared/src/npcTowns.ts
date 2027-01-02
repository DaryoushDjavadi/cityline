/**
 * Islands around the own one that nobody plays: wild ones and towns of computer people, from a handful of houses to
 * a big city. Everything about one follows from its room code, so nothing of it is ever stored: whoever sails there
 * gets it built anew, friends with the same code meet on the same island.
 */
import type { BiomeId } from "./types.ts";

export type IsleSize = "w" | "v" | "s" | "m" | "l" | "x";
export interface IsleSpec { size: IsleSize; biome: BiomeId; seed: number; /** 0..STAGES: how far it has grown. */ stage: number }

export const ISLE_STAGES = 6;
const BIOMES: readonly BiomeId[] = ["temperate", "alpine", "arid", "tropical", "archipelago"];
export const ISLE_SIZES: Record<IsleSize, { title: string; text: string; rx: number; ry: number; tall: number; green: number; gaps: number }> = {
  w: { title: "Wilde Insel", text: "Niemand wohnt hier. Viel Natur, lange Strände und gute Wellen.", rx: 0, ry: 0, tall: 0, green: 0, gaps: 0 },
  v: { title: "Dorf", text: "Ein paar Häuser, ein Hafen und nette Leute.", rx: 5, ry: 4, tall: 0, green: 0.85, gaps: 0.2 },
  s: { title: "Kleine Stadt", text: "Läden, Gassen und ein Hafen.", rx: 9, ry: 7, tall: 0.15, green: 0.4, gaps: 0.25 },
  m: { title: "Stadt", text: "Viele Straßen, Fabriken und hohe Häuser in der Mitte.", rx: 14, ry: 11, tall: 0.45, green: 0.22, gaps: 0.2 },
  l: { title: "Großstadt", text: "Dicht bebaut, mit Park, Flughafen und Bahn.", rx: 22, ry: 17, tall: 0.75, green: 0.13, gaps: 0.12 },
  x: { title: "Riesenstadt", text: "Hochhaus an Hochhaus, so weit man schaut.", rx: 38, ry: 30, tall: 1, green: 0.06, gaps: 0.06 },
};

export function isleCode({ size, biome, seed, stage }: IsleSpec): string {
  return `npc-${size}${BIOMES.indexOf(biome)}${(seed >>> 0).toString(36)}-${stage}`;
}

export function parseIsle(code: string): IsleSpec | null {
  const hit = /^npc-([wvsmlx])([0-4])([0-9a-z]{1,7})-([0-6])$/.exec(code);
  if (!hit) return null;
  const seed = parseInt(hit[3]!, 36);
  if (seed > 0xffffffff || seed.toString(36) !== hit[3]) return null;
  return { size: hit[1] as IsleSize, biome: BIOMES[Number(hit[2])]!, seed, stage: Number(hit[4]) };
}

const TOWN = ["Möwen", "Salz", "Birken", "Korallen", "Silber", "Sonnen", "Nebel", "Anker", "Felsen", "Linden", "Perlen", "Wolken", "Honig", "Fuchs", "Stern", "Kupfer"];
const TAIL = ["bucht", "hafen", "au", "stadt", "burg", "dorf", "brück", "tal", "holm", "berg"];
const WILD = ["Farnholm", "Hirschinsel", "Nebelwald", "Muschelsand", "Fuchsrücken", "Brandungseck", "Kranichland", "Wellenkamm"];

export function isleName({ size, seed }: Pick<IsleSpec, "size" | "seed">): string {
  const a = Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) >>> 0;
  if (size === "w") return WILD[a % WILD.length]!;
  const tails = TAIL.filter((tail) => (tail !== "dorf" || size === "v") && (tail !== "stadt" || size === "m" || size === "l" || size === "x"));
  return TOWN[a % TOWN.length]! + tails[(a >>> 8) % tails.length]!;
}

/** Days and good trade let a town grow. */
export function isleStage(size: IsleSize, bornDay: number, today: number, favours: number): number {
  return size === "w" ? 0 : Math.max(0, Math.min(ISLE_STAGES, Math.floor((today - bornDay) / 2) + Math.floor(favours / 2)));
}

// ------------------------------------------------------------ what they ask for

export type ErrandSport = "surf" | "wake" | "snow" | "skate" | "bike" | "bmx" | "foot";
export interface Errand { sport: ErrandSport; text: string; /** Points in one go, metres on foot. */ need: number; pay: number }
const ERRANDS: readonly Errand[] = [
  { sport: "surf", text: "Surf eine Welle mit 400 Punkten", need: 400, pay: 20 },
  { sport: "surf", text: "Surf eine Welle mit 1.500 Punkten", need: 1500, pay: 35 },
  { sport: "wake", text: "Wakeboard-Fahrt mit 800 Punkten", need: 800, pay: 20 },
  { sport: "wake", text: "Wakeboard-Fahrt mit 3.000 Punkten", need: 3000, pay: 35 },
  { sport: "skate", text: "Skate 500 Punkte am Stück", need: 500, pay: 20 },
  { sport: "bike", text: "Pitbike-Tricks für 800 Punkte", need: 800, pay: 25 },
  { sport: "bmx", text: "BMX-Tricks für 500 Punkte", need: 500, pay: 20 },
  { sport: "foot", text: "Lauf 400 Meter über die Insel", need: 400, pay: 15 },
  { sport: "foot", text: "Lauf 900 Meter über die Insel", need: 900, pay: 25 },
];
/** Three a day, each a different sport. Out in the wild there are no streets. */
export function errandsOf(seed: number, day: number, wild = false): Errand[] {
  const some = wild ? ERRANDS.filter(({ sport }) => sport !== "skate" && sport !== "bmx") : ERRANDS;
  const out: Errand[] = [];
  for (let k = 0; out.length < 3; k += 1) {
    const roll = Math.imul((seed ^ Math.imul(day, 7919)) + k * 0x6d2b79f5, 0x9e3779b1) >>> 0;
    const one = some[(roll >>> 9) % some.length]!;
    if (!out.some((other) => other.sport === one.sport)) out.push(one);
  }
  return out;
}
