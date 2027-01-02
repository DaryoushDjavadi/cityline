/** Things on the wall of a home: caught fish, hunted game and cups with their plates, and pictures. Centre on the piece, the wall behind it at z = −0.125. */
import * as THREE from "three";
import { FISH_SPECIES, HUNTING_SPECIES_IDS, type FishRecord, type HomePiece } from "../../../shared/src/index.ts";
import { fishGeometry } from "./diveScene.ts";
import { HUE, Yard, type P3 } from "./shipyard.ts";

export interface Cup { place: number; text: string }
export interface GameRecord { count: number; maxKg: number; maxCm: number }
/** What this city has to show. */
export interface Honours { cups: readonly Cup[]; fish: Partial<Record<string, FishRecord>>; game: Partial<Record<string, GameRecord>> }
export const NO_HONOURS: Honours = { cups: [], fish: {}, game: {} };

export const GAME_NAMES: Record<string, string> = { white_stag: "Weißer Hirsch", deer: "Hirsch", bear: "Bär", boar: "Wildschwein", wolf: "Wolf", fox: "Fuchs", pheasant: "Fasan", duck: "Wildente", hare: "Feldhase" };
const PICTURES = ["Meer", "Berge", "Sonne", "Stadt"];

/** Which records such a thing can show: the numbers for `HomePiece.n`. */
export function choicesFor(k: string, has: Honours): number[] {
  if (k === "t_fisch") return FISH_SPECIES.flatMap((fish, i) => ((has.fish[fish.id]?.count ?? 0) > 0 ? [i] : []));
  if (k === "t_wild") return HUNTING_SPECIES_IDS.flatMap((id, i) => ((has.game[id]?.count ?? 0) > 0 ? [i] : []));
  if (k === "t_pokal") return has.cups.map((_, i) => i);
  if (k === "filmplakat") return [0, 1, 2];
  return k === "bild" ? PICTURES.map((_, i) => i) : [];
}

const size = (kg: number, cm: number): string => `${kg.toLocaleString("de-DE", { maximumFractionDigits: 1 })} kg · ${Math.round(cm)} cm`;
/** Title and record on the little plate. */
export function plateOf(piece: HomePiece, has: Honours): { title: string; text: string; gold: boolean } | null {
  const n = piece.n ?? 0;
  if (piece.k === "t_fisch") {
    const kind = FISH_SPECIES[n];
    const best = kind && has.fish[kind.id];
    return best ? { title: kind.name, text: size(best.maxKg, best.maxCm), gold: kind.rarity === "legendary" } : { title: "Platz für Fische", text: "Fang erst einen", gold: false };
  }
  if (piece.k === "t_wild") {
    const id = HUNTING_SPECIES_IDS[n];
    const best = id && has.game[id];
    return best ? { title: GAME_NAMES[id] ?? id, text: size(best.maxKg, best.maxCm), gold: id === "white_stag" } : { title: "Platz für Wild", text: "Geh erst jagen", gold: false };
  }
  if (piece.k === "t_pokal") {
    const cup = has.cups[n];
    const [title = "", text = ""] = cup?.text.split("|") ?? [];
    return cup ? { title, text, gold: cup.place === 1 } : { title: "Platz für Pokale", text: "Hol einen Rekord", gold: false };
  }
  return null;
}

const ball = (y: Yard, at: P3, r: P3, color: number): Yard => y.geo(new THREE.IcosahedronGeometry(1, 2).scale(...r), color, at);

function shield(y: Yard, color: number, w: number, h: number, at: number): void {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, h * 0.5);
  shape.lineTo(w / 2, h * 0.5);
  shape.lineTo(w / 2, -h * 0.1);
  shape.quadraticCurveTo(w * 0.42, -h * 0.4, 0, -h * 0.55);
  shape.quadraticCurveTo(-w * 0.42, -h * 0.4, -w / 2, -h * 0.1);
  y.geo(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 8 }), color, [0, at, -0.11]);
}

const GAME: Record<string, { fur: number; light: number; ear: P3; long: number }> = {
  deer: { fur: 0x9a6b42, light: 0xd9b88a, ear: [0.035, 0.09, 0.02], long: 0.16 },
  white_stag: { fur: 0xf6f0e4, light: 0xffffff, ear: [0.035, 0.09, 0.02], long: 0.16 },
  boar: { fur: 0x55463d, light: 0x8a7464, ear: [0.04, 0.06, 0.02], long: 0.18 },
  fox: { fur: 0xcf6a30, light: 0xf6ebd9, ear: [0.04, 0.075, 0.02], long: 0.14 },
  hare: { fur: 0xa98a68, light: 0xe6d6bd, ear: [0.026, 0.15, 0.018], long: 0.08 },
  bear: { fur: 0x5a3c28, light: 0xa07a56, ear: [0.045, 0.045, 0.02], long: 0.13 },
  wolf: { fur: 0x7d7a80, light: 0xcfcac8, ear: [0.035, 0.08, 0.02], long: 0.16 },
};

function beast(y: Yard, id: string): void {
  if (id === "duck" || id === "pheasant") {
    // A bird with its wings spread
    const [body, head, wing] = id === "duck" ? [0x9a7f62, 0x2f7a55, 0xb9a58c] : [0xb0622d, 0x2f6a6a, 0xcf8a45];
    ball(y, [0, 1.84, -0.02], [0.11, 0.16, 0.09], body);
    ball(y, [0, 2.06, 0.01], [0.065, 0.07, 0.065], head);
    y.box([0, 2.05, 0.09], [0.05, 0.025, 0.08], HUE.yellow).box([0, 1.985, 0.01], [0.115, 0.022, 0.11], HUE.cream);
    for (const s of [-1, 1]) for (const [i, long] of [[0, 0.3], [1, 0.26], [2, 0.2]] as const) y.box([s * (0.11 + long / 2), 1.93 - i * 0.065, -0.05], [long, 0.07, 0.03], i % 2 ? body : wing, [0, 0, s * (0.35 - i * 0.16)]);
    for (const x of [-0.04, 0, 0.04]) y.box([x, id === "duck" ? 1.66 : 1.645, -0.05], [0.035, id === "duck" ? 0.12 : 0.19, 0.02], wing, [0, 0, x * 3]);
    return;
  }
  const { fur, light, ear, long } = GAME[id] ?? GAME.deer!;
  const wide = id === "bear" ? 1.25 : id === "hare" ? 0.8 : 1;
  ball(y, [0, 1.8, -0.02], [0.13 * wide, 0.17, 0.11], fur);
  ball(y, [0, 1.93, 0.06], [0.115 * wide, 0.115, 0.12], fur);
  ball(y, [0, 1.885, 0.14 + long * 0.4], [0.06 * wide, 0.055, long * 0.62], light);
  ball(y, [0, 1.9, 0.14 + long], [0.03, 0.022, 0.02], 0x2c2129);
  for (const s of [-1, 1]) {
    ball(y, [s * 0.062 * wide, 1.965, 0.15], [0.016, 0.018, 0.014], 0x2c2129);
    y.geo(new THREE.ConeGeometry(1, 2, 7).scale(...ear), fur, [s * 0.1 * wide, 2.03 + ear[1] * 0.5, 0.02], [0, 0, -s * (id === "hare" ? 0.12 : id === "deer" || id === "white_stag" ? 0.9 : 0.3)]);
    if (id === "boar") y.geo(new THREE.ConeGeometry(0.016, 0.09, 6), HUE.white, [s * 0.065, 1.885, 0.2], [0.3, 0, -s * 0.35]);
    if (id === "deer" || id === "white_stag") {
      const horn = id === "deer" ? 0xe2d2ae : 0xf2b632;
      const points: P3[] = [[0.05, 2.03, 0.03], [0.13, 2.13, 0], [0.19, 2.25, -0.01], [0.17, 2.38, 0.02]];
      for (let i = 0; i < 3; i += 1) y.bar([s * points[i]![0], points[i]![1], points[i]![2]], [s * points[i + 1]![0], points[i + 1]![1], points[i + 1]![2]], 0.016 - i * 0.002, horn, 7);
      for (const [i, dx, dy] of [[1, -0.03, 0.1], [2, 0.09, 0.06]] as const) y.bar([s * points[i]![0], points[i]![1], points[i]![2]], [s * (points[i]![0] + dx), points[i]![1] + dy, points[i]![2] + 0.06], 0.011, horn, 6);
    }
  }
}

export function cupModel(y: Yard, place: number, at: P3, s = 1): void {
  const c = [0xf2b632, 0xcfd3d4, 0xc98148][place - 1] ?? 0xc98148;
  y.box([at[0], at[1] + 0.05, at[2]], [0.15, 0.1, 0.15], HUE.plumDark);
  y.geo(new THREE.LatheGeometry(([[0, 0.1], [0.06, 0.1], [0.022, 0.16], [0.022, 0.21], [0.09, 0.29], [0.1, 0.41], [0.085, 0.41], [0.07, 0.3], [0, 0.26]] as const).map(([r, v]) => new THREE.Vector2(r * s, 0.1 + (v - 0.1) * s)), 14), c, at);
}

function picture(y: Yard, n: number, c: number): void {
  const flat = (x: number, h: number, w: number, d: number, color: number, z = -0.085, turn = 0): Yard => y.box([x, h, z], [w, d, 0.012], color, [0, 0, turn]);
  y.box([0, 1.85, -0.105], [0.98, 0.74, 0.04], c);
  flat(0, 1.85, 0.86, 0.62, n === 2 ? 0xf5b83a : 0xbfe3e0);
  if (n === 0) {
    flat(0, 1.67, 0.86, 0.26, 0x2f9c9c, -0.08).tri([-0.05, 1.77, -0.07], [0.2, 1.77, -0.07], [-0.05, 2.06, -0.07], 0xf6ebd9).tri([-0.3, 1.77, -0.07], [-0.08, 1.77, -0.07], [-0.08, 2.0, -0.07], 0xd9482c);
    flat(-0.04, 1.74, 0.42, 0.05, 0x6d4534, -0.072);
  } else if (n === 1) {
    for (const [x, h, w, color] of [[-0.2, 2.06, 0.3, 0x7f8f9c], [0.16, 2.12, 0.27, 0x5b6a78]] as const) y.tri([x - w, 1.54, -0.075], [Math.min(0.43, x + w), 1.54, -0.075], [x, h, -0.075], color).tri([x - 0.07, h - 0.14, -0.072], [x + 0.07, h - 0.14, -0.072], [x, h, -0.072], 0xffffff);
  } else if (n === 2) {
    y.cyl([0, 1.83, -0.08], 0.19, 0.012, 0xd9482c, [Math.PI / 2, 0, 0], 26);
    for (const [h, w] of [[1.7, 0.86], [1.6, 0.86]] as const) flat(0, h, w, 0.045, 0xf6ebd9, -0.07);
  } else for (const [x, h, w, color] of [[-0.3, 0.3, 0.18, 0xd9482c], [-0.1, 0.44, 0.18, 0x5b4c58], [0.1, 0.24, 0.18, 0xf5b83a], [0.3, 0.5, 0.18, 0x2f9c9c]] as const) {
    flat(x, 1.54 + h / 2, w, h, color, -0.08);
    for (let k = 0; k < Math.floor(h / 0.12); k += 1) flat(x, 1.62 + k * 0.12, 0.1, 0.04, 0xfff0b0, -0.072);
  }
}

/** The whole thing as one shape; where nothing was caught yet the bare board hangs there. `c`: colour of the board or frame. */
export function wallModel(y: Yard, piece: Pick<HomePiece, "k" | "n">, c: number, has: Honours): void {
  const n = piece.n ?? 0;
  if (piece.k === "bild") return picture(y, n % PICTURES.length, c);
  const wood = c === 0xd9482c ? 0x8a5a36 : c;
  if (piece.k === "t_fisch") {
    y.geo(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 30).scale(0.98, 1, 0.5), wood, [0, 1.88, -0.105], [Math.PI / 2, 0, 0]);
    const kind = FISH_SPECIES[n];
    const best = kind && has.fish[kind.id];
    if (!best) return;
    // Longer fish look longer, all of them stay on their board
    const long = 0.52 + 0.3 * Math.min(1, best.maxCm / 200);
    const tall = long * (kind.id.includes("karpfen") || kind.id === "dorade" ? 1.25 : kind.id === "hecht" || kind.id === "schwertfisch" ? 0.6 : 0.9);
    const body = fishGeometry().scale(long * 0.9, tall, long);
    y.geo(body, kind.color, [0.05, 1.89, -0.01], [0, Math.PI / 2, 0]);
    ball(y, [0.05 + long * 0.1, 1.89 - tall * 0.09, 0.0], [long * 0.27, tall * 0.07, long * 0.07], kind.accent);
    ball(y, [0.05 + long * 0.35, 1.91, long * 0.055], [0.017, 0.017, 0.012], 0x2c2129);
    if (kind.id === "schwertfisch") y.bar([0.05 + long * 0.45, 1.9, -0.01], [0.47, 1.91, -0.01], 0.012, 0x4b5b6b, 6);
  } else if (piece.k === "t_wild") {
    const id = HUNTING_SPECIES_IDS[n];
    shield(y, id === "white_stag" && has.game[id] ? 0xf2b632 : wood, 0.48, 0.62, 1.9);
    if (id && has.game[id]) beast(y, id);
  } else {
    y.box([0, 1.7, -0.01], [0.46, 0.04, 0.22], wood).box([0, 1.63, -0.08], [0.3, 0.1, 0.05], wood);
    const cup = has.cups[n];
    if (cup) cupModel(y, cup.place, [0, 1.72, 0], 0.95);
  }
}
/** Middle of the plate under it. */
export const plateAt = (k: string): P3 => (k === "t_pokal" ? [0, 1.5, -0.1] : k === "t_wild" ? [0, 1.46, -0.1] : [0, 1.52, -0.1]);
