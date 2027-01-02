/**
 * Pieces of a skate park: their shape is one height function, used for riding as well as for the model, so both always match.
 * No runtime imports: progressState.ts needs this without cycles.
 */

export type SkateKind = "quarter" | "vert" | "spine" | "bowl" | "kicker" | "funbox" | "pyramid" | "stairs" | "rail" | "slant" | "rainbow" | "ledge" | "pad" | "bench" | "mini_s" | "mini_m" | "mini_l" | DirtKind | WakeStreetKind | PierKind;
/** Pier at a wave beach: deck segments and Santa Monica end plaza (progress.street). */
export type PierKind = "pier_seg" | "pier_end";
/** Wakeboard obstacles standing free in the city, on water or on land (streetPieces.ts). */
export type WakeStreetKind = "wake_kicker" | "wake_big" | "wake_slider" | "wake_rail" | "wake_rainbow" | "wake_table" | "wake_uprail" | "wake_rooftop" | "wake_flatbar" | "wake_pad_s" | "wake_pad_m" | "wake_pad_l" | "wake_pad_xl";
/** Heaps of earth for the motocross bike, also fun on the BMX. They stand free in the city, never in a skate park. */
export type DirtKind = "dirtkick" | "dirttable" | "dirtdouble" | "dirtroll" | "dirtwhoops" | "dirtberm" | "dirtgate";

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
  /** Cells added on each side after building. */
  ext?: SkateExt;
}

/** Cells added to the west (-x), north (-z), east and south. */
export type SkateExt = readonly [w: number, n: number, e: number, s: number];
export const NO_EXT: SkateExt = [0, 0, 0, 0];
/** Cells a park can grow in each direction, both sides together. */
export const SKATE_GROW = 4;
export const SKATE_CELL_COST = 560;

/** Half of the side of a new park: four cells of 10 m. */
export const SKATE_HALF = 20;
/** Edges of the slab in metres from the middle of the first sixteen cells: what already stands never moves. */
export interface SkateBounds { x0: number; z0: number; x1: number; z1: number }
export const skateBounds = ([w, n, e, s]: SkateExt = NO_EXT): SkateBounds => ({ x0: -SKATE_HALF - w * 10, z0: -SKATE_HALF - n * 10, x1: SKATE_HALF + e * 10, z1: SKATE_HALF + s * 10 });
const BASE = skateBounds();
export const skateArea = ([w, n, e, s]: SkateExt): number => (4 + w + e) * (4 + n + s);
export const skateMaxPieces = (ext: SkateExt = NO_EXT): number => Math.round((60 * skateArea(ext)) / 16);

export function cleanSkateExt(raw: unknown): SkateExt {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((v) => Number.isInteger(v) && v >= 0 && v <= SKATE_GROW)) return NO_EXT;
  const [w, n, e, s] = raw as [number, number, number, number];
  return w + e > SKATE_GROW || n + s > SKATE_GROW ? NO_EXT : [w, n, e, s];
}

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
  /** The same railing at the near end as well. */
  twoEnds?: boolean;
  /** Heaped up from earth. */
  dirt?: boolean;
  /** A wakeboard obstacle: free in the city, on water as well. */
  wake?: boolean;
  /** Pier at a wave beach: free in the city, over beach and water. */
  pier?: boolean;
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

/** Two quarter pipes facing each other with a flat between them. */
function mini(w: number, radius: number, flat: number, deck: number): Pick<SkateShape, "w" | "d" | "profile" | "edges" | "railing" | "twoEnds"> {
  const up = arc(flat / 2, radius, 72, 16);
  const [lip, h] = up[up.length - 1]!;
  const end = lip + deck;
  const right: Point[] = [...up, [end, h], [end, 0]];
  return {
    w, d: end * 2, railing: 1, twoEnds: true, profile: [...right.map(([v, y]): Point => [-v, y]).reverse(), ...right],
    edges: [[-w / 2, h, -lip, w / 2, h, -lip], [-w / 2, h, lip, w / 2, h, lip]],
  };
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

/** Rounded humps one after the other. */
const humps = (length: number, count: number, h: number): Point[] => Array.from({ length: count * 10 + 1 }, (_, i): Point => [-length / 2 + (i / (count * 10)) * length, h * Math.sin((i / 10) * Math.PI) ** 2]);
/** Way up of a jump: starts flat and gets steeper; ends `h` high after `run` metres. */
const lipUp = (from: number, run: number, h: number): Point[] => Array.from({ length: 11 }, (_, i): Point => [from + (run * i) / 10, h * (i / 10) ** 1.25]);
/** Landing: steep first, then it runs out. */
const landing = (from: number, run: number, h: number): Point[] => Array.from({ length: 11 }, (_, i): Point => [from + (run * i) / 10, h * (1 - i / 10) ** 1.35]);
const BERM = 9;
/** A quarter of a turn around the corner at (-, -); the outside is banked. */
function bermHeight(u: number, v: number): number {
  const r = Math.hypot(u + BERM / 2, v + BERM / 2);
  if (r < 3.4 || r > BERM) return 0;
  return r < 7.8 ? 1.7 * ((r - 3.4) / 4.4) ** 1.8 : 1.7 * Math.max(0, 1 - ((r - 7.8) / 1.2) ** 2);
}

/** Way up, landing, four steps down. */
const STAIRS: Point[] = [[-3.7, 0], [-0.7, 1.2], [1.9, 1.2], [1.9, 0.9], [2.35, 0.9], [2.35, 0.6], [2.8, 0.6], [2.8, 0.3], [3.25, 0.3], [3.25, 0]];

/** Same deck as the floating wakeboard obstacles (boatRoutes.ts deckHeight). */
function wakeDeck(kind: WakeStreetKind, along: number): number {
  const shape = WAKE_STREET[kind];
  if (kind === "wake_kicker" || kind === "wake_big") return shape.h * Math.pow(along, 1.5);
  if (kind === "wake_rainbow") return shape.h * Math.pow(Math.sin(along * Math.PI), 0.8);
  const twoWay = kind === "wake_table" || kind === "wake_uprail" || kind === "wake_rooftop" || kind === "wake_flatbar";
  const metres = (twoWay ? Math.min(along, 1 - along) : along) * shape.d;
  const t = Math.min(1, metres / shape.ramp);
  return shape.h * t * t * (3 - 2 * t);
}
const WAKE_STREET: Record<WakeStreetKind, { name: string; blurb: string; w: number; d: number; h: number; ramp: number }> = {
  wake_kicker: { name: "Wake-Kicker", blurb: "Schanze für Sprünge und Spins. Auf dem Wasser und an Land.", w: 4.6, d: 6.4, h: 1.9, ramp: 0 },
  wake_big: { name: "Großer Wake-Kicker", blurb: "Lang und hoch: viel Zeit in der Luft für Saltos.", w: 5.4, d: 9.6, h: 2.9, ramp: 0 },
  wake_slider: { name: "Slider", blurb: "Breite Box zum Rutschen und Grinden, leichter Einstieg.", w: 2.6, d: 15, h: 0.8, ramp: 3 },
  wake_rail: { name: "Wake-Rail", blurb: "Schmales Rohr mit kurzer Rampe, für genaue Slides.", w: 1.7, d: 18, h: 1.05, ramp: 2.6 },
  wake_rainbow: { name: "Regenbogen", blurb: "Gebogenes Rail, oben ist der beste Absprung.", w: 1.9, d: 17, h: 2.1, ramp: 0 },
  wake_table: { name: "Tisch", blurb: "Hoch, gerade und wieder runter: Rampe von beiden Seiten.", w: 4.4, d: 17, h: 1.5, ramp: 5 },
  wake_uprail: { name: "A-Frame Rail", blurb: "Hoch, gerade oben drüber und wieder runter: perfekt für Grind-Wechsel am Knick.", w: 1.8, d: 18, h: 1.45, ramp: 5.8 },
  wake_rooftop: { name: "Rooftop-Box", blurb: "Breite Dach-Box mit Rampe, Plateau und Abfahrt für Ollie-180-Kombos.", w: 3.2, d: 17, h: 1.35, ramp: 5.5 },
  wake_pad_s: { name: "Manual-Pad S", blurb: "", w: 2.4, d: 3.2, h: 0.24, ramp: 0 },
  wake_pad_m: { name: "Manual-Pad M", blurb: "", w: 3.2, d: 5.5, h: 0.24, ramp: 0 },
  wake_pad_l: { name: "Manual-Pad L", blurb: "", w: 4.2, d: 8, h: 0.24, ramp: 0 },
  wake_pad_xl: { name: "Manual-Pad XL", blurb: "", w: 5.5, d: 12, h: 0.24, ramp: 0 },
  wake_flatbar: { name: "Flach-Rail", blurb: "Langes, niedriges Rohr von beiden Seiten: ideal für Boardslide und 50-50.", w: 1.6, d: 14, h: 0.72, ramp: 2.1 },
};
/** On land, wakeboard obstacles sit flush on the ground with no float pontoons underneath. */
export const WAKE_STREET_LIFT = 0;
function wakeShape(kind: WakeStreetKind): SkateShape {
  const s = WAKE_STREET[kind];
  const n = kind === "wake_rainbow" || kind === "wake_uprail" || kind === "wake_rooftop" ? 16 : 12;
  const pts: Point[] = Array.from({ length: n + 1 }, (_, i): Point => [-s.d / 2 + (s.d * i) / n, WAKE_STREET_LIFT + wakeDeck(kind, i / n)]);
  const jump = kind === "wake_kicker" || kind === "wake_big";
  const pipe = kind === "wake_rail" || kind === "wake_rainbow" || kind === "wake_uprail" || kind === "wake_flatbar";
  const line = (u: number): SkateEdge[] => Array.from({ length: n }, (_, i): SkateEdge => [u, pts[i]![1], pts[i]![0], u, pts[i + 1]![1], pts[i + 1]![0]]);
  // Pipes are open underneath (no invisible solid wall); boxes/tables/rooftops have a rideable deck + centre and side grind edges
  const edges: SkateEdge[] = jump ? [] : pipe ? line(0) : [...line(0), ...line(-s.w * 0.3), ...line(s.w * 0.3)];
  return pipe
    ? { name: s.name, blurb: s.blurb, cost: 0, w: s.w, d: s.d, edges, bars: true, wake: true }
    : { name: s.name, blurb: s.blurb, cost: 0, w: s.w, d: s.d, profile: pts, edges, wake: true };
}


export const SKATE_SHAPES: Record<SkateKind, SkateShape> = {
  quarter: { name: "Quarterpipe", blurb: "Hochfahren und abspringen. Nach vorn drücken hält das Board oben auf dem Rohr.", cost: 650, ...quarter(4, 2.9, 1.4), railing: 1 },
  vert: { name: "Vert-Rampe", blurb: "Groß und steil für die höchsten Sprünge.", cost: 1400, ...quarter(6, 4.6, 1.8), railing: 1 },
  spine: { name: "Spine", blurb: "Zwei Rampen Rücken an Rücken. Nach vorn halten springt hinüber.", cost: 1100, ...spine() },
  mini_s: { name: "Miniramp klein", blurb: "Hin und her zwischen zwei niedrigen Rampen. Gut zum Lernen.", cost: 900, ...mini(4, 1.5, 2.4, 0.8) },
  mini_m: { name: "Miniramp mittel", blurb: "Hin und her mit genug Höhe für Sprünge.", cost: 1400, ...mini(5, 2, 3, 1) },
  mini_l: { name: "Miniramp groß", blurb: "Breit und hoch für weite Sprünge von Rand zu Rand.", cost: 2100, ...mini(6, 2.6, 3.6, 1.2) },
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
  dirtkick: { name: "Absprung", blurb: "Erdschanze zum Abheben, dahinter ist frei.", cost: 240, w: 3.4, d: 5.6, dirt: true, profile: [...lipUp(-2.8, 4.6, 1.5), [2.8, 0]], edges: [] },
  dirttable: { name: "Table", blurb: "Hoch, oben flach, wieder runter. Verzeiht auch kurze Sprünge.", cost: 520, w: 4, d: 15, dirt: true, profile: [...lipUp(-7.5, 5, 1.7), ...landing(2, 5.5, 1.7)], edges: [] },
  dirtdouble: { name: "Double", blurb: "Zwei Hügel mit einer Lücke. Mit Schwung drüber!", cost: 480, w: 4, d: 14, dirt: true, profile: [...lipUp(-7, 4.4, 1.5), [-1.7, 0], [1.5, 0], ...landing(2.5, 4.5, 1.5)], edges: [] },
  dirtroll: { name: "Welle", blurb: "Ein runder Hügel zum Abfedern oder Abspringen.", cost: 180, w: 4, d: 5, dirt: true, profile: humps(5, 1, 0.75), edges: [] },
  dirtwhoops: { name: "Whoops", blurb: "Viele kleine Wellen hintereinander. Gewicht nach hinten!", cost: 380, w: 4, d: 14, dirt: true, profile: humps(14, 5, 0.42), edges: [] },
  dirtberm: { name: "Steilkurve", blurb: "Erhöhte Kurve: schnell herum, ohne zu bremsen.", cost: 420, w: BERM, d: BERM, dirt: true, field: bermHeight, edges: [] },
  dirtgate: { name: "Startbogen", blurb: "Bogen mit Karos für Start und Ziel, Strohballen dabei.", cost: 300, w: 6.4, d: 1.4, dirt: true, edges: [] },
  wake_kicker: wakeShape("wake_kicker"),
  wake_big: wakeShape("wake_big"),
  wake_slider: wakeShape("wake_slider"),
  wake_rail: wakeShape("wake_rail"),
  wake_rainbow: wakeShape("wake_rainbow"),
  wake_table: wakeShape("wake_table"),
  wake_uprail: wakeShape("wake_uprail"),
  wake_rooftop: wakeShape("wake_rooftop"),
  wake_flatbar: wakeShape("wake_flatbar"),
  wake_pad_s: { name: "Manual-Pad S", blurb: "Kurze flache Platte zum Manual. An Land und auf dem Wasser (mit Schwimmkörpern).", cost: 0, w: 2.4, d: 3.2, profile: [[-1.6, 0], [-1.6, 0.24], [1.6, 0.24], [1.6, 0]], edges: [[-1.2, 0.24, -1.6, -1.2, 0.24, 1.6], [1.2, 0.24, -1.6, 1.2, 0.24, 1.6]], wake: true },
  wake_pad_m: { name: "Manual-Pad M", blurb: "Mittlere Platte für Manual-Linien zwischen Rails. An Land und auf dem Wasser.", cost: 0, w: 3.2, d: 5.5, profile: [[-2.75, 0], [-2.75, 0.24], [2.75, 0.24], [2.75, 0]], edges: [[-1.6, 0.24, -2.75, -1.6, 0.24, 2.75], [1.6, 0.24, -2.75, 1.6, 0.24, 2.75]], wake: true },
  wake_pad_l: { name: "Manual-Pad L", blurb: "Lange Platte, gut für Manuals über das Wasser. An Land und auf dem Wasser.", cost: 0, w: 4.2, d: 8, profile: [[-4, 0], [-4, 0.24], [4, 0.24], [4, 0]], edges: [[-2.1, 0.24, -4, -2.1, 0.24, 4], [2.1, 0.24, -4, 2.1, 0.24, 4]], wake: true },
  wake_pad_xl: { name: "Manual-Pad XL", blurb: "Sehr lange Platte für lange Manuals und weite Grind-Linien. An Land und auf dem Wasser.", cost: 0, w: 5.5, d: 12, profile: [[-6, 0], [-6, 0.24], [6, 0.24], [6, 0]], edges: [[-2.75, 0.24, -6, -2.75, 0.24, 6], [2.75, 0.24, -6, 2.75, 0.24, 6]], wake: true },
  pier_seg: { name: "Pier-Steg", blurb: "Holzsteg auf Pfosten am Wellenstrand.", cost: 280, w: 6.4, d: 12, pier: true, edges: [] },
  pier_end: { name: "Pier-Kopf", blurb: "Pier-Ende mit Essensständen und Riesenrad.", cost: 1400, w: 14, d: 14, pier: true, edges: [] },
};

const ALL_KINDS = Object.keys(SKATE_SHAPES) as SkateKind[];
/** What a skate park is built from. */
export const SKATE_KINDS: readonly SkateKind[] = ALL_KINDS.filter((k) => !SKATE_SHAPES[k].dirt && !SKATE_SHAPES[k].wake && !SKATE_SHAPES[k].pier);
/** Motocross track in the city. */
export const DIRT_KINDS: readonly SkateKind[] = ALL_KINDS.filter((k) => SKATE_SHAPES[k].dirt);
/** Wakeboard obstacles placed free in the city. */
export const WAKE_STREET_KINDS: readonly SkateKind[] = ALL_KINDS.filter((k) => SKATE_SHAPES[k].wake);
/** Pier segments and pier head at a wave beach. */
export const PIER_KINDS: readonly PierKind[] = ["pier_seg", "pier_end"];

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
    return ya + ((yb - ya) * (v - a)) / (b - a) + (s.railing && (v > s.d / 2 - 0.12 || (s.twoEnds && v < 0.12 - s.d / 2)) ? s.railing : 0);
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

export interface SkateLine { ax: number; ay: number; az: number; bx: number; by: number; bz: number; /** Not steel. */ m?: "stone" | "wood" }

/** What the edges of a piece are made of; undefined = steel. */
export const edgeMaterial = (kind: SkateKind): { m?: "stone" | "wood" } => (kind === "bench" ? { m: "wood" } : kind === "ledge" || kind === "pad" || kind === "stairs" || kind === "pyramid" ? { m: "stone" } : {});

/** Everything that can be ground on, in metres from the middle of the park. */
export function skateLines(pieces: readonly SkatePiece[]): SkateLine[] {
  const out: SkateLine[] = [];
  for (const piece of pieces) {
    const { sin, cos } = pieceTurn(piece);
    for (const [u1, y1, v1, u2, y2, v2] of SKATE_SHAPES[piece.k].edges) {
      out.push({
        ax: piece.x + u1 * cos + v1 * sin, ay: y1, az: piece.z - u1 * sin + v1 * cos,
        bx: piece.x + u2 * cos + v2 * sin, by: y2, bz: piece.z - u2 * sin + v2 * cos, ...edgeMaterial(piece.k),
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

/** Moves a piece so that it lies completely on the slab. Pieces joined end to end are off the half metre grid (`step` 0.01). */
export function fitPiece(piece: SkatePiece, bounds: SkateBounds = BASE, step = 0.01): SkatePiece {
  const reach = pieceReach(piece);
  const fit = (value: number, half: number, from: number, to: number): number => {
    const lo = Math.ceil((from + half) / 0.5 - 1e-6) * 0.5;
    const hi = Math.floor((to - half) / 0.5 + 1e-6) * 0.5;
    if (lo > hi) return (from + to) / 2;
    const at = Math.max(lo, Math.min(hi, Math.round(value / step) * step));
    return Math.round(at * 100) / 100 || 0;
  };
  return { ...piece, x: fit(piece.x, reach.x, bounds.x0, bounds.x1), z: fit(piece.z, reach.z, bounds.z0, bounds.z1) };
}

interface Joint { x: number; y: number; z: number; /** Way out of the piece. */ ox: number; oz: number }

/** Where another piece can follow on: the ends of everything that is slid along, the sides of ramps. */
function joints(piece: SkatePiece): Joint[] {
  const s = SKATE_SHAPES[piece.k];
  const { sin, cos } = pieceTurn(piece);
  const at = (u: number, y: number, v: number, ou: number, ov: number): Joint => ({ x: piece.x + u * cos + v * sin, y, z: piece.z - u * sin + v * cos, ox: ou * cos + ov * sin, oz: -ou * sin + ov * cos });
  const first = s.edges[0];
  if (!first) return [];
  if (LONG.has(piece.k)) {
    const last = s.edges[s.edges.length - 1]!;
    return s.bars ? [at(0, first[1], -s.d / 2, 0, -1), at(0, last[4], s.d / 2, 0, 1)] : [at(0, first[1], -s.d / 2, 0, -1), at(0, first[1], s.d / 2, 0, 1)];
  }
  if (piece.k === "quarter" || piece.k === "vert" || piece.k === "spine") return [at(-s.w / 2, first[1], 0, -1, 0), at(s.w / 2, first[1], 0, 1, 0)];
  return [];
}
const LONG = new Set<SkateKind>(["rail", "slant", "rainbow", "ledge", "bench"]);

/** Pulls a piece onto the end of one nearby, so that a grind runs on. Null when nothing fits within `reach` metres. */
export function snapPiece(piece: SkatePiece, others: readonly SkatePiece[], bounds: SkateBounds = BASE, reach = 1.3): SkatePiece | null {
  let best: SkatePiece | null = null;
  let near = reach;
  const own = joints(piece);
  if (own.length === 0) return null;
  const ends = others.flatMap((o) => (LONG.has(o.k) === LONG.has(piece.k) ? joints(o).map((j) => ({ j, o })) : []));
  for (const { j, o } of ends) {
    // An end that already carries on has no room for a second piece
    if (ends.some((e) => e.o !== o && Math.hypot(e.j.x - j.x, e.j.z - j.z) < 0.2)) continue;
    for (const mine of own) {
      const d = Math.hypot(mine.x - j.x, mine.z - j.z);
      // Bends up to 45 degrees keep a grind alive, ramps only stand in one line
      if (d >= near || Math.abs(mine.y - j.y) > (LONG.has(piece.k) ? 0.2 : 0.01) || mine.ox * j.ox + mine.oz * j.oz > (LONG.has(piece.k) ? -0.7 : -0.99)) continue;
      if (!LONG.has(piece.k) && (o.k !== piece.k || o.r !== piece.r)) continue;
      const moved = { ...piece, x: piece.x + j.x - mine.x, z: piece.z + j.z - mine.z };
      const fitted = fitPiece(moved, bounds);
      if (Math.hypot(fitted.x - moved.x, fitted.z - moved.z) > 0.02) continue;
      near = d;
      best = fitted;
    }
  }
  return best;
}

/** The same piece set on at its far end, for rows of rails. Null when there is no room. */
export function followPiece(piece: SkatePiece, others: readonly SkatePiece[], bounds: SkateBounds = BASE): SkatePiece | null {
  const [a, b] = joints(piece);
  if (!a || !b) return null;
  for (const sign of [1, -1]) {
    const next = { ...piece, x: piece.x + (b.x - a.x) * sign, z: piece.z + (b.z - a.z) * sign };
    const fitted = fitPiece(next, bounds);
    if (Math.hypot(fitted.x - next.x, fitted.z - next.z) > 0.02 || Math.abs(a.y - b.y) > 0.2) continue;
    if (others.some((o) => Math.hypot(o.x - fitted.x, o.z - fitted.z) < 1)) continue;
    return fitted;
  }
  return null;
}

const nameOf = (p: SkatePiece): string => `${p.k},${p.x},${p.z},${p.r},${p.c}`;

/** What somebody changed: pieces gone and pieces new, a moved one is both. */
export function skateDiff(before: readonly SkatePiece[], after: readonly SkatePiece[]): { gone: SkatePiece[]; fresh: SkatePiece[] } {
  const fresh = [...after];
  const gone: SkatePiece[] = [];
  for (const piece of before) {
    const at = fresh.findIndex((p) => nameOf(p) === nameOf(piece));
    if (at >= 0) fresh.splice(at, 1);
    else gone.push(piece);
  }
  return { gone, fresh };
}

/** An unsaved change, as the other players get it while somebody builds. */
export interface SkateDraft {
  gone: SkatePiece[];
  fresh: SkatePiece[];
  /** New shape of the slab, null = as saved. */
  ext: SkateExt | null;
}

/** `street`: pieces standing free in the city, in metres of the world. */
export function cleanSkateDraft(raw: unknown, street = false): SkateDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const { gone, fresh, ext } = raw as Record<string, unknown>;
  if (street) return { gone: cleanStreetPieces(gone), fresh: cleanStreetPieces(fresh), ext: null };
  const wide: SkateExt = [SKATE_GROW, SKATE_GROW, SKATE_GROW, SKATE_GROW];
  return { gone: cleanSkatePieces(gone, wide), fresh: cleanSkatePieces(fresh, wide), ext: Array.isArray(ext) ? cleanSkateExt(ext) : null };
}

/** Lays one player's change over a park that somebody else changed meanwhile. Whoever moved a piece first keeps it there. */
export function mergeSkate(now: readonly SkatePiece[], change: { gone: readonly SkatePiece[]; fresh: readonly SkatePiece[] }): SkatePiece[] {
  const out = [...now];
  const fresh = [...change.fresh];
  for (const piece of change.gone) {
    const at = out.findIndex((p) => nameOf(p) === nameOf(piece));
    if (at >= 0) {
      out.splice(at, 1);
      continue;
    }
    // Moved or removed by the other player already: the own copy of it would stand there twice
    let twin = -1;
    let near = Infinity;
    fresh.forEach((p, i) => {
      const d = Math.hypot(p.x - piece.x, p.z - piece.z);
      if (p.k === piece.k && d < near) {
        near = d;
        twin = i;
      }
    });
    if (twin >= 0) fresh.splice(twin, 1);
  }
  for (const piece of fresh) if (!out.some((p) => nameOf(p) === nameOf(piece))) out.push(piece);
  return out;
}

/** Each side of the slab: whoever changed it decides. */
export function mergeSkateExt(now: SkateExt, base: SkateExt, mine: SkateExt): SkateExt {
  const next = [0, 1, 2, 3].map((k) => (mine[k] !== base[k] ? mine[k]! : now[k]!)) as [number, number, number, number];
  for (const [a, b] of [[0, 2], [1, 3]] as const) if (next[a] + next[b] > SKATE_GROW) next[mine[a] !== base[a] ? a : b] = SKATE_GROW - next[mine[a] !== base[a] ? b : a];
  return next;
}

export function cleanSkatePieces(raw: unknown, ext: SkateExt = NO_EXT): SkatePiece[] {
  if (!Array.isArray(raw)) return [];
  const out: SkatePiece[] = [];
  const bounds = skateBounds(ext);
  for (const entry of raw.slice(0, skateMaxPieces(ext))) {
    const p = entry as Partial<SkatePiece> | null;
    if (!p || typeof p !== "object" || typeof p.k !== "string" || !Object.hasOwn(SKATE_SHAPES, p.k) || isWakeStreet(p.k) || isPierStreet(p.k)) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const r = Number.isInteger(p.r) ? (p.r! % 8 + 8) % 8 : 0;
    const c = Number.isInteger(p.c) && p.c! >= 0 && p.c! < SKATE_PAINTS.length ? p.c! : 0;
    out.push(fitPiece({ k: p.k as SkateKind, x: p.x!, z: p.z!, r, c }, bounds));
  }
  return out;
}

export function cloneSkateparks(raw: unknown): Record<number, SkateparkState> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, SkateparkState> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cell = Number(key);
    if (!Number.isInteger(cell) || cell < 0 || cell >= 65536) continue;
    const park = value as SkateparkState | null;
    const ext = cleanSkateExt(park?.ext);
    out[cell] = { pieces: cleanSkatePieces(park?.pieces, ext), ...(skateArea(ext) > 16 ? { ext } : {}) };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const skateValue = (pieces: readonly SkatePiece[]): number => pieces.reduce((sum, p) => sum + SKATE_SHAPES[p.k].cost, 0);
/** What a change of the park costs: new pieces in full, removed ones give half back. Moving and painting is free. */
export function skateChangeCost(before: readonly SkatePiece[], after: readonly SkatePiece[], from: SkateExt = NO_EXT, to: SkateExt = from): number {
  const cells = skateArea(to) - skateArea(from);
  let cost = cells * SKATE_CELL_COST * (cells > 0 ? 1 : 0.5);
  for (const kind of SKATE_KINDS) {
    const more = after.filter((p) => p.k === kind).length - before.filter((p) => p.k === kind).length;
    cost += more * SKATE_SHAPES[kind].cost * (more > 0 ? 1 : 0.5);
  }
  // Pier-Teile zählen nicht zu SKATE_KINDS, kosten aber trotzdem (Abriss gibt wie sonst die Hälfte zurück).
  for (const kind of PIER_KINDS) {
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

/** The bowl needs a level slab, everything else stands on any street. */
export const STREET_KINDS: readonly SkateKind[] = SKATE_KINDS.filter((k) => k !== "bowl");
export const isWakeStreet = (kind: string): boolean => SKATE_SHAPES[kind as SkateKind]?.wake === true;
export const isPierStreet = (kind: string): boolean => SKATE_SHAPES[kind as SkateKind]?.pier === true;
export const STREET_MAX = 180;
/** Stands for the whole city in place of the anchor cell of a park. */
export const STREET_CELL = -2;

export function cleanStreetPieces(raw: unknown): SkatePiece[] {
  if (!Array.isArray(raw)) return [];
  const out: SkatePiece[] = [];
  for (const entry of raw.slice(0, STREET_MAX)) {
    const p = entry as Partial<SkatePiece> | null;
    if (!p || typeof p !== "object" || (!STREET_KINDS.includes(p.k as SkateKind) && !DIRT_KINDS.includes(p.k as SkateKind) && !WAKE_STREET_KINDS.includes(p.k as SkateKind) && !PIER_KINDS.includes(p.k as PierKind))) continue;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || Math.abs(p.x!) > 2000 || Math.abs(p.z!) > 2000) continue;
    out.push({
      k: p.k as SkateKind,
      x: Math.round(p.x! * 100) / 100 || 0,
      z: Math.round(p.z! * 100) / 100 || 0,
      r: Number.isInteger(p.r) ? ((p.r! % 8) + 8) % 8 : 0,
      c: Number.isInteger(p.c) && p.c! >= 0 && p.c! < SKATE_PAINTS.length ? p.c! : 0,
    });
  }
  return out;
}

/** Is this spot on the piece? Thin rails are hard to hit with a finger, so there is some room around. */
export function overPiece(p: SkatePiece, x: number, z: number): boolean {
  const s = SKATE_SHAPES[p.k];
  const { sin, cos } = pieceTurn(p);
  const u = (x - p.x) * cos - (z - p.z) * sin;
  const v = (x - p.x) * sin + (z - p.z) * cos;
  return Math.abs(u) <= Math.max(0.8, s.w / 2 + 0.2) && Math.abs(v) <= s.d / 2 + 0.4;
}
