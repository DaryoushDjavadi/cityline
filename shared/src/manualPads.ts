/**
 * Manual Pads in four sizes, free in the city on land and on water (progress.street, kinds wake_pad_*).
 * On water they rest on float pontoons, on land on a flat base. Skateboard and BMX ride them on both,
 * snowboard and ski only on land. Rail ends snap to the short ends of a pad.
 */
import { pieceTurn, SKATE_SHAPES, type SkateKind, type SkatePiece } from "./skatePieces.ts";
import { onWater, streetPieces } from "./streetPieces.ts";
import type { CityState } from "./types.ts";

export const MANUAL_PAD_KINDS = ["wake_pad_s", "wake_pad_m", "wake_pad_l", "wake_pad_xl"] as const;
export type ManualPadKind = (typeof MANUAL_PAD_KINDS)[number];

export const isManualPad = (kind: string): kind is ManualPadKind => (MANUAL_PAD_KINDS as readonly string[]).includes(kind);

/** Deck thickness above the base. */
export const PAD_DECK = 0.24;
/** Floating pad: deck top above the floating origin (WAKE_WATER_Y + WAKE_REST), clear of the pontoons. */
export const PAD_WATER_RISE = 0.58;
export const PAD_WATER_BASE = 0.12 - 0.2;

export function padSize(kind: string): { w: number; d: number } {
  const s = SKATE_SHAPES[kind as SkateKind];
  return { w: s?.w ?? 3, d: s?.d ?? 5 };
}

/** Local coordinates of a world point on a piece. */
export function padLocal(piece: SkatePiece, x: number, z: number): { u: number; v: number } {
  const { sin, cos } = pieceTurn(piece);
  const dx = x - piece.x;
  const dz = z - piece.z;
  return { u: dx * cos - dz * sin, v: dx * sin + dz * cos };
}

export function onPad(piece: SkatePiece, x: number, z: number, margin = 0): boolean {
  if (!isManualPad(piece.k)) return false;
  const { w, d } = padSize(piece.k);
  const { u, v } = padLocal(piece, x, z);
  return Math.abs(u) <= w / 2 + margin && Math.abs(v) <= d / 2 + margin;
}

export const manualPads = (city: CityState): SkatePiece[] => streetPieces(city).filter((p) => isManualPad(p.k));

/** The pad under this point, if any. */
export function padUnder(city: CityState, x: number, z: number, margin = 0): SkatePiece | null {
  for (const p of streetPieces(city)) if (onPad(p, x, z, margin)) return p;
  return null;
}

/** World height of a pad deck. */
export function padDeckY(city: CityState, piece: SkatePiece, ground: (x: number, z: number) => number): number {
  return onWater(city, piece.x, piece.z) ? PAD_WATER_BASE + PAD_WATER_RISE : ground(piece.x, piece.z) + PAD_DECK;
}

/** Short ends of a pad (middle of the front and back edge), where rails connect. */
export function padEnds(piece: SkatePiece): { x: number; z: number }[] {
  const { sin, cos } = pieceTurn(piece);
  const { d } = padSize(piece.k);
  return [-1, 1].map((s) => ({ x: piece.x + (s * d) / 2 * sin, z: piece.z + (s * d) / 2 * cos }));
}

const RAIL_LIKE = new Set<string>(["rail", "slant", "rainbow", "ledge", "bench", "wake_rail", "wake_flatbar", "wake_slider", "wake_rainbow", "wake_uprail", "wake_table", "wake_rooftop"]);

function railEnds(piece: SkatePiece): { x: number; z: number }[] {
  if (!RAIL_LIKE.has(piece.k)) return [];
  const { sin, cos } = pieceTurn(piece);
  const d = SKATE_SHAPES[piece.k].d;
  return [-1, 1].map((s) => ({ x: piece.x + (s * d) / 2 * sin, z: piece.z + (s * d) / 2 * cos }));
}

/**
 * Snap a pad or a rail so a rail end meets a pad end. Keeps the rotation.
 * Null when nothing is close enough.
 */
export function snapPad(piece: SkatePiece, others: readonly SkatePiece[], reach = 1.6): SkatePiece | null {
  const mine = isManualPad(piece.k) ? padEnds(piece) : railEnds(piece);
  if (mine.length === 0) return null;
  let best: SkatePiece | null = null;
  let near = reach;
  for (const o of others) {
    if (o === piece) continue;
    const theirs = isManualPad(piece.k) ? railEnds(o) : isManualPad(o.k) ? padEnds(o) : [];
    for (const t of theirs) {
      for (const m of mine) {
        const dist = Math.hypot(t.x - m.x, t.z - m.z);
        if (dist >= near || dist < 0.03) continue;
        near = dist;
        best = { ...piece, x: Math.round((piece.x + t.x - m.x) * 100) / 100, z: Math.round((piece.z + t.z - m.z) * 100) / 100 };
      }
    }
  }
  return best;
}

/** Nearest pad end to a point, for custom rail anchors. */
export function nearestPadEnd(city: CityState, x: number, z: number, reach = 1.8): { x: number; z: number; piece: SkatePiece } | null {
  let best: { x: number; z: number; piece: SkatePiece } | null = null;
  let near = reach;
  for (const p of manualPads(city)) {
    for (const e of padEnds(p)) {
      const dist = Math.hypot(e.x - x, e.z - z);
      if (dist < near) {
        near = dist;
        best = { ...e, piece: p };
      }
    }
  }
  return best;
}
