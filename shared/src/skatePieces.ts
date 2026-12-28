/**
 * Pieces of a skate park: their shape is one height function, used for riding as well as for the model, so both always match.
 * No runtime imports: progressState.ts needs this without cycles.
 */

export type SkateKind = "quarter" | "vert" | "spine" | "bowl" | "kicker" | "funbox" | "pyramid" | "stairs" | "rail" | "slant" | "rainbow" | "ledge" | "pad" | "bench";

/** One placed piece. Metres from the middle of the park, half metres allowed, direction in steps of 45 degrees. */
export interface SkatePiece {
  k: SkateKind;
  x: number;
  z: number;
  /** 0..7, 0 = the way up points to +z. */
  r: number;
  /** Paint, index into SKATE_PAINTS. */
  c: number;
}

export interface SkateparkState {
  pieces: SkatePiece[];
}

/** Half of the park's side: four cells of 10 m. */
export const SKATE_HALF = 20;
export const SKATE_MAX_PIECES = 60;

export const SKATE_PAINTS = [
  { name: "Rot", hex: 0xd9482c },
  { name: "Gelb", hex: 0xf5b83a },
  { name: "Petrol", hex: 0x2f9c9c },
  { name: "Grün", hex: 0x5f9e4a },
  { name: "Blau", hex: 0x3a7fc4 },
  { name: "Rosa", hex: 0xe57f9c },
  { name: "Pflaume", hex: 0x5b4c58 },
  { name: "Creme", hex: 0xf6ebd9 },
] as const;

type Point = readonly [v: number, y: number];
/** A line to grind on: from and to, each across, up, along. */
export type SkateEdge = readonly [number, number, number, number, number, number];

export interface SkateShape {
  name: string;
  blurb: string;
  cost: number;
  w: number;
  d: number;
  /** Side view from the entry (-d/2) to the far end; the piece is this line pulled across its width. */
  profile?: Point[];
  /** Round and square pieces: height over the ground plan. */
  field?: (u: number, v: number) => number;
  edges: SkateEdge[];
  /** Pipes standing on posts instead of solid edges. */
  bars?: boolean;
  /** Railing on the far edge of the platform: nobody rolls off the back. */
  railing?: number;
}

const arc = (from: number, radius: number, degrees: number, steps = 12): Point[] => {
  const out: Point[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = ((degrees * Math.PI) / 180) * (i / steps);
    out.push([from + radius * Math.sin(a), radius * (1 - Math.cos(a))]);
  }
  return out;
};

function quarter(w: number, radius: number, deck: number): Pick<SkateShape, "w" | "d" | "profile" | "edges"> {
  const run = radius * Math.sin((72 * Math.PI) / 180);
  const h = radius * (1 - Math.cos((72 * Math.PI) / 180));
  const d = run + deck;
  const lip = -d / 2 + run;
  return { w, d, profile: [...arc(-d / 2, radius, 72, 16), [d / 2, h], [d / 2, 0]], edges: [[-w / 2, h, lip, w / 2, h, lip]] };
}

function spine(): Pick<SkateShape, "w" | "d" | "profile" | "edges"> {
  const w = 5;
  const up = arc(0, 2.6, 72, 14);
  const [run, h] = up[up.length - 1]!;
  const d = run * 2 + 0.36;
  const left = up.map(([v, y]): Point => [v - d / 2, y]);
  return { w, d, profile: [...left, ...left.map(([v, y]): Point => [-v, y]).reverse()], edges: [[-w / 2, h, -0.18, w / 2, h, -0.18], [-w / 2, h, 0.18, w / 2, h, 0.18]] };
}

const BOWL_FLAT = 2.6;
const BOWL_R = 2.6;
const BOWL_RUN = BOWL_R * Math.sin((70 * Math.PI) / 180);
const BOWL_H = BOWL_R * (1 - Math.cos((70 * Math.PI) / 180));
const BOWL_LIP = BOWL_FLAT + BOWL_RUN;
const BOWL_DECK = BOWL_LIP + 1.2;
const BOWL_OUT = 9;

function bowlHeight(u: number, v: number): number {
  const q = Math.cbrt(Math.abs(u) ** 3 + Math.abs(v) ** 3);
  if (q <= BOWL_FLAT) return 0;
  if (q < BOWL_LIP) return BOWL_R - Math.sqrt(BOWL_R * BOWL_R - (q - BOWL_FLAT) ** 2);
  if (q <= BOWL_DECK) return BOWL_H;
  return Math.max(0, BOWL_H * (1 - (q - BOWL_DECK) / (BOWL_OUT - BOWL_DECK)));
}

function bowlLip(): SkateEdge[] {
  const at = (i: number): [number, number] => {
    const a = (i / 24) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = BOWL_LIP / Math.cbrt(Math.abs(c) ** 3 + Math.abs(s) ** 3);
    return [c * k, s * k];
  };
  return Array.from({ length: 24 }, (_, i): SkateEdge => {
    const [a, b] = at(i);
    const [c, d] = at(i + 1);
    return [a, BOWL_H, b, c, BOWL_H, d];
  });
}

const box = (w: number, d: number, h: number): Pick<SkateShape, "w" | "d" | "profile" | "edges"> => ({
  w,
  d,
  profile: [[-d / 2, 0], [-d / 2, h], [d / 2, h], [d / 2, 0]],
  edges: [[-w / 2, h, -d / 2, -w / 2, h, d / 2], [w / 2, h, -d / 2, w / 2, h, d / 2]],
});

/** Way up, landing, four steps down. */
const STAIRS: Point[] = [[-3.7, 0], [-0.7, 1.2], [1.9, 1.2], [1.9, 0.9], [2.35, 0.9], [2.35, 0.6], [2.8, 0.6], [2.8, 0.3], [3.25, 0.3], [3.25, 0]];

export const SKATE_SHAPES: Record<SkateKind, SkateShape> = {
  quarter: { name: "Quarterpipe", blurb: "Hochfahren und abspringen. Nach vorn drücken hält das Board oben auf dem Rohr.", cost: 650, ...quarter(4, 2.9, 1.4), railing: 1 },
  vert: { name: "Vert-Rampe", blurb: "Groß und steil für die höchsten Sprünge.", cost: 1400, ...quarter(6, 4.6, 1.8), railing: 1 },
  spine: { name: "Spine", blurb: "Zwei Rampen Rücken an Rücken. Nach vorn halten springt hinüber.", cost: 1100, ...spine() },
  bowl: { name: "Bowl", blurb: "Runde Schüssel, von außen überall befahrbar.", cost: 3200, w: BOWL_OUT * 2, d: BOWL_OUT * 2, field: bowlHeight, edges: bowlLip() },
  kicker: { name: "Kicker", blurb: "Kleine Schanze für Flips über Lücken.", cost: 260, w: 2.6, d: 2.4, profile: [...arc(-1.2, 4.4, 33, 8), [1.2, 0]], edges: [] },
  funbox: { name: "Funbox", blurb: "Schräge hoch, oben drüber, Schräge runter. Die Kanten kann man grinden.", cost: 780, w: 3.5, d: 8.4, profile: [[-4.2, 0], [-1.5, 1], [1.5, 1], [4.2, 0]], edges: [[-1.75, 1, -1.5, -1.75, 1, 1.5], [1.75, 1, -1.5, 1.75, 1, 1.5]] },
  pyramid: { name: "Pyramide", blurb: "Von allen vier Seiten befahrbar.", cost: 1200, w: 8, d: 8, field: (u, v) => Math.max(0, Math.min(1.1, ((4 - Math.max(Math.abs(u), Math.abs(v))) / 2.7) * 1.1)), edges: [] },
  stairs: { name: "Treppe", blurb: "Vier Stufen mit Geländer. Drüberspringen oder das Geländer hinunter.", cost: 900, w: 4, d: 7.4, profile: STAIRS, edges: [[0, 1.75, 1.5, 0, 0.5, 3.6]], bars: true },
  rail: { name: "Rail", blurb: "Gerade Stange, sechs Meter.", cost: 180, w: 0.3, d: 6, edges: [[0, 0.45, -3, 0, 0.45, 3]], bars: true },
  slant: { name: "Schräges Rail", blurb: "Fällt nach vorn ab und macht schnell.", cost: 220, w: 0.3, d: 6, edges: [[0, 0.95, -3, 0, 0.35, 3]], bars: true },
  rainbow: {
    name: "Regenbogen-Rail", blurb: "Gebogene Stange: erst hoch, dann runter.", cost: 280, w: 0.3, d: 6, bars: true,
    edges: Array.from({ length: 8 }, (_, i): SkateEdge => {
      const y = (n: number): number => 0.35 + 0.65 * Math.sin((n / 8) * Math.PI);
      return [0, y(i), -3 + i * 0.75, 0, y(i + 1), -3 + (i + 1) * 0.75];
    }),
  },
  ledge: { name: "Curb", blurb: "Niedrige Betonkante zum Grinden, links und rechts.", cost: 240, ...box(0.9, 5, 0.42) },
  pad: { name: "Manual-Pad", blurb: "Flache Platte: hochspringen und auf zwei Rollen drüber.", cost: 320, ...box(3, 5.5, 0.2) },
  bench: { name: "Sitzbank", blurb: "Zum Hinsetzen gedacht. Meistens wird sie gegrindet.", cost: 160, ...box(0.55, 2.4, 0.46) },
};
export const SKATE_KINDS = Object.keys(SKATE_SHAPES) as SkateKind[];

/** Height of a piece over its own ground plan (u across, v along), -1 outside. */
export function shapeHeight(kind: SkateKind, u: number, v: number): number {
  const s = SKATE_SHAPES[kind];
  if (Math.abs(u) > s.w / 2 || Math.abs(v) > s.d / 2) return -1;
  if (s.field) return s.field(u, v);
  const p = s.profile;
  if (!p) return -1;
  for (let i = 1; i < p.length; i += 1) {
    const [a, ya] = p[i - 1]!;
    const [b, yb] = p[i]!;
    if (v > b || b - a < 1e-6) continue;
    return ya + ((yb - ya) * (v - a)) / (b - a) + (s.railing && v > s.d / 2 - 0.12 ? s.railing : 0);
  }
  return -1;
}

/** Cosine and sine of a piece's direction. */
export const pieceTurn = (piece: SkatePiece): { sin: number; cos: number } => {
  const a = (piece.r * Math.PI) / 4;
  return { sin: Math.sin(a), cos: Math.cos(a) };
};

/** Highest piece at a spot of the park (metres from the middle), 0 = bare slab. */
export function skateHeight(pieces: readonly SkatePiece[], x: number, z: number): number {
  let top = 0;
  for (const piece of pieces) {
    const s = SKATE_SHAPES[piece.k];
    const dx = x - piece.x;
    const dz = z - piece.z;
    const reach = (s.w + s.d) / 2;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
    const { sin, cos } = pieceTurn(piece);
    top = Math.max(top, shapeHeight(piece.k, dx * cos - dz * sin, dx * sin + dz * cos));
  }
  return top;
}

export interface SkateLine { ax: number; ay: number; az: number; bx: number; by: number; bz: number }

/** Everything that can be ground on, in metres from the middle of the park. */
export function skateLines(pieces: readonly SkatePiece[]): SkateLine[] {
  const out: SkateLine[] = [];
  for (const piece of pieces) {
    const { sin, cos } = pieceTurn(piece);
    for (const [u1, y1, v1, u2, y2, v2] of SKATE_SHAPES[piece.k].edges) {
      out.push({
        ax: piece.x + u1 * cos + v1 * sin, ay: y1, az: piece.z - u1 * sin + v1 * cos,
        bx: piece.x + u2 * cos + v2 * sin, by: y2, bz: piece.z - u2 * sin + v2 * cos,
      });
    }
  }
  return out;
}

/** Half extents on the slab after turning. */
export function pieceReach(piece: Pick<SkatePiece, "k" | "r">): { x: number; z: number } {
  const { w, d } = SKATE_SHAPES[piece.k];
  const a = (piece.r * Math.PI) / 4;
  const s = Math.abs(Math.sin(a));
  const c = Math.abs(Math.cos(a));
  // The bowl is round enough to turn without needing more room
  if (piece.k === "bowl") return { x: w / 2, z: d / 2 };
  return { x: (w * c + d * s) / 2, z: (w * s + d * c) / 2 };
}

/** Moves a piece so that it lies completely on the slab, on the half metre grid. */
export function fitPiece(piece: SkatePiece): SkatePiece {
  const reach = pieceReach(piece);
  const fit = (value: number, half: number): number => {
    const room = Math.max(0, Math.floor((SKATE_HALF - half) * 2) / 2);
    return Math.max(-room, Math.min(room, Math.round(value * 2) / 2));
  };
  return { ...piece, x: fit(piece.x, reach.x), z: fit(piece.z, reach.z) };
}

export function cleanSkatePieces(raw: unknown): SkatePiece[] {
  if (!Array.isArray(raw)) return [];
  const out: SkatePiece[] = [];
  for (const entry of raw.slice(0, SKATE_MAX_PIECES)) {
    const p = entry as Partial<SkatePiece> | null;
    if (!p || typeof p !== "object" || typeof p.k !== "string" || !Object.hasOwn(SKATE_SHAPES, p.k)) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const r = Number.isInteger(p.r) ? (p.r! % 8 + 8) % 8 : 0;
    const c = Number.isInteger(p.c) && p.c! >= 0 && p.c! < SKATE_PAINTS.length ? p.c! : 0;
    out.push(fitPiece({ k: p.k as SkateKind, x: p.x!, z: p.z!, r, c }));
  }
  return out;
}

export function cloneSkateparks(raw: unknown): Record<number, SkateparkState> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, SkateparkState> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cell = Number(key);
    if (Number.isInteger(cell) && cell >= 0 && cell < 65536) out[cell] = { pieces: cleanSkatePieces((value as SkateparkState | null)?.pieces) };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const skateValue = (pieces: readonly SkatePiece[]): number => pieces.reduce((sum, p) => sum + SKATE_SHAPES[p.k].cost, 0);
/** What a change of the park costs: new pieces in full, removed ones give half back. Moving and painting is free. */
export function skateChangeCost(before: readonly SkatePiece[], after: readonly SkatePiece[]): number {
  let cost = 0;
  for (const kind of SKATE_KINDS) {
    const more = after.filter((p) => p.k === kind).length - before.filter((p) => p.k === kind).length;
    cost += more * SKATE_SHAPES[kind].cost * (more > 0 ? 1 : 0.5);
  }
  return Math.round(cost);
}

const P = (k: SkateKind, x: number, z: number, r = 0, c = 0): SkatePiece => ({ k, x, z, r, c });

/** Ready-made parks to start from. */
export const SKATE_PLANS: { id: string; name: string; blurb: string; pieces: SkatePiece[] }[] = [
  {
    id: "plaza", name: "Street-Plaza", blurb: "Treppe, Rails, Curbs und zwei Rampenreihen für den Schwung.",
    pieces: [
      P("quarter", -14, 17.5, 0, 0), P("quarter", -10, 17.5, 0, 1), P("quarter", -6, 17.5, 0, 0),
      P("quarter", -14, -17.5, 4, 2), P("quarter", -10, -17.5, 4, 1), P("quarter", -6, -17.5, 4, 2),
      P("funbox", -10, 0, 0, 2), P("rail", -5.5, 0, 0, 1),
      P("stairs", 2, 1, 0, 0), P("ledge", 7, -6, 0, 1), P("ledge", 7, 7, 0, 0), P("rainbow", 11, 0, 0, 5),
      P("pad", 15, -8, 0, 4), P("bench", 15, 2, 0, 3), P("slant", 2, -10, 0, 1), P("kicker", 15, 8, 0, 0),
      P("quarter", 6, 17.5, 0, 4), P("quarter", 10, 17.5, 0, 5), P("quarter", 6, -17.5, 4, 5), P("quarter", 10, -17.5, 4, 4),
    ],
  },
  {
    id: "vert", name: "Vert-Halle", blurb: "Hohe Rampen gegenüber, Spine in der Mitte.",
    pieces: [
      P("vert", -12, 16.5, 0, 0), P("vert", -6, 16.5, 0, 1), P("vert", -12, -16.5, 4, 0), P("vert", -6, -16.5, 4, 1),
      P("quarter", 6, 17.5, 0, 2), P("quarter", 10, 17.5, 0, 4), P("quarter", 14, 17.5, 0, 2),
      P("quarter", 6, -17.5, 4, 4), P("quarter", 10, -17.5, 4, 2), P("quarter", 14, -17.5, 4, 4),
      P("spine", 8, 0, 0, 5), P("spine", 13, 0, 0, 5), P("rail", 1, 0, 0, 1),
    ],
  },
  {
    id: "bowl", name: "Bowl", blurb: "Große Schüssel mit Street-Ecke daneben.",
    pieces: [
      P("bowl", -9.5, 2, 0, 2), P("quarter", 8, 17.5, 0, 0), P("quarter", 12, 17.5, 0, 1), P("quarter", 8, -17.5, 4, 1), P("quarter", 12, -17.5, 4, 0),
      P("pyramid", 11, 0, 0, 5), P("ledge", 4.5, -8, 0, 1), P("rail", 17.5, 0, 0, 0), P("rainbow", -10, -14, 2, 1), P("bench", -16, -17, 2, 3),
    ],
  },
  { id: "leer", name: "Leere Platte", blurb: "Selbst alles aufstellen.", pieces: [] },
];
