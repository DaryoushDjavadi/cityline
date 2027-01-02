/**
 * A home for every player: the floor plan, what can stand in it and where. A home hangs on a dwelling of the city
 * (`cell`), but its rooms are a place of their own. World units like in the city, -z is the garden side.
 */
import { SKATE_SHAPES, type SkateKind, type SkatePiece } from "./skatePieces.ts";
import { SHOP } from "./wallet.ts";

export const WALL_H = 3.1;
export const WALL_T = 0.24;
export const HOMES_MAX = 32;
export const PIECES_MAX = 100;
/** Furniture stands on this grid. */
export const HOME_STEP = 0.25;

/** Houses to choose from, each once per player and city. Bought once (`b_…` in the shop), free to put up again. */
export interface OwnHomeKind { id: string; name: string; price: number; blurb: string; wall: number; floor: number; /** Has an upper floor with a balcony. */ up: boolean }
export const HOME_KINDS: readonly OwnHomeKind[] = [
  ["bungalow", "Bungalow", "Flaches Haus mit rotem Dach, Garage und Pool. Passt überall hin.", 0, 0],
  ["strand", "Strandhaus", "Helles Holzhaus auf Pfählen mit großer Veranda. Am schönsten direkt am Meer.", 3, 0],
  ["berg", "Berghütte", "Dunkles Holz, Steinsockel und steiles Dach. Am schönsten oben im Schnee.", 1, 1],
  ["stadt", "Stadthaus", "Schmales Haus mit Obergeschoss, Balkon, Erker und Dachterrasse.", 2, 1],
  ["villa", "Villa", "Großes Haus mit Wendeltreppe, drei Zimmern oben und Balkon über dem Pool.", 0, 1],
].map(([id, name, blurb, wall, floor]) => ({ id, name, blurb, wall, floor, up: id === "stadt" || id === "villa", price: SHOP.find((item) => item.id === `b_${id}`)?.price ?? 0 }) as OwnHomeKind);
/** Friends who may furnish as well. */
export const HELPERS_MAX = 8;

export type RoomId = "living" | "bed" | "hall" | "garage" | "garden" | "loft" | "guest" | "gallery" | "balcony" | "annex" | "den";
export interface Room { id: RoomId; name: string; x0: number; z0: number; x1: number; z1: number }
/** The upper floor lies beside the house in the plan. The stairs lead over, and the picture puts it on top (homeScene.ts). */
export const UP = 40;
export const isUp = (x: number): boolean => x > UP / 2;
export const ROOMS: readonly Room[] = [
  { id: "living", name: "Wohnzimmer", x0: -9, z0: -4, x1: 3, z1: 4 },
  { id: "bed", name: "Schlafzimmer", x0: -9, z0: 4, x1: -2, z1: 10 },
  { id: "hall", name: "Flur", x0: -2, z0: 4, x1: 3, z1: 10 },
  { id: "garage", name: "Garage", x0: 3, z0: -1, x1: 12, z1: 10 },
  { id: "garden", name: "Garten", x0: -15, z0: -25, x1: 15, z1: -4 },
  { id: "loft", name: "Wohnzimmer oben", x0: UP - 9, z0: -4, x1: UP + 3, z1: 3 },
  { id: "guest", name: "Zimmer oben", x0: UP - 9, z0: 3, x1: UP - 2, z1: 10 },
  { id: "gallery", name: "Galerie", x0: UP - 2, z0: 3, x1: UP + 3, z1: 10 },
  { id: "balcony", name: "Balkon", x0: UP - 9, z0: -7, x1: UP + 3, z1: -4 },
  // Only there once they are built, see `annexOf`
  { id: "annex", name: "Anbau", x0: -15, z0: -4, x1: -9, z1: 4 },
  { id: "den", name: "Anbau hinten", x0: -15, z0: 4, x1: -9, z1: 10 },
];
/** Under the open sky. */
export const isOpen = (room: Room | undefined): boolean => room?.id === "garden" || room?.id === "balcony";
export const POOL = { x0: -10, z0: -18, x1: 0, z1: -11, water: -0.12, floor: -1.3 } as const;

/** Holes in a wall, measured along it. `door` is open, `gate` and `glass` are not to walk through. */
export interface Gap { from: number; to: number; low: number; high: number; kind: "door" | "glass" | "gate" }
export interface Wall { axis: "x" | "z"; at: number; from: number; to: number; gaps: readonly Gap[] }
const door = (from: number, to: number, high = 2.3): Gap => ({ from, to, low: 0, high, kind: "door" });
const glass = (from: number, to: number, low = 0.9, high = 2.4): Gap => ({ from, to, low, high, kind: "glass" });
const GROUND_WALLS: readonly Wall[] = [
  { axis: "x", at: -4, from: -9, to: 3, gaps: [glass(-8.2, -3.2, 0.12, 2.6), door(-2.6, -0.4, 2.6), glass(0.2, 2.4, 0.12, 2.6)] },
  { axis: "z", at: -9, from: -4, to: 10, gaps: [glass(-2, 1), glass(6, 8.4)] },
  { axis: "x", at: 10, from: -9, to: 3, gaps: [glass(-7.4, -4.6), { ...door(0, 1.3), kind: "gate" }] },
  { axis: "z", at: 3, from: -4, to: 10, gaps: [glass(-3.3, -1.7), door(6.4, 7.8)] },
  { axis: "x", at: 4, from: -9, to: 3, gaps: [door(-0.8, 1.8, 2.6)] },
  { axis: "z", at: -2, from: 4, to: 10, gaps: [door(6.4, 7.8)] },
  { axis: "x", at: -1, from: 3, to: 12, gaps: [glass(6, 9)] },
  { axis: "z", at: 12, from: -1, to: 10, gaps: [] },
  { axis: "x", at: 10, from: 3, to: 12, gaps: [{ from: 4.6, to: 10.4, low: 0, high: 2.6, kind: "gate" }] },
];
const UPPER_WALLS: readonly Wall[] = ([
  { axis: "x", at: -4, from: -9, to: 3, gaps: [glass(-8.4, -4.2, 0.12, 2.6), door(-2.6, -0.4, 2.6), glass(0.4, 2.4, 0.12, 2.6)] },
  { axis: "z", at: -9, from: -4, to: 10, gaps: [glass(-2, 1), glass(5.4, 7.8)] },
  { axis: "x", at: 10, from: -9, to: 3, gaps: [glass(-7.2, -4.4), glass(-1, 0.8)] },
  { axis: "z", at: 3, from: -4, to: 10, gaps: [glass(-2.6, -0.4), glass(4.4, 6.6)] },
  { axis: "x", at: 3, from: -9, to: 3, gaps: [door(-0.8, 1.4, 2.6)] },
  { axis: "z", at: -2, from: 3, to: 10, gaps: [door(5.4, 6.8)] },
] as Wall[]).map((wall) => (wall.axis === "z" ? { ...wall, at: wall.at + UP } : { ...wall, from: wall.from + UP, to: wall.to + UP, gaps: wall.gaps.map((gap) => ({ ...gap, from: gap.from + UP, to: gap.to + UP })) }));
export const WALLS: readonly Wall[] = [...GROUND_WALLS, ...UPPER_WALLS];
/** The annex beside the living room: one room, or two with a passage between them. */
const annexWalls = (size: number): Wall[] => [
  // The window there becomes the way in
  ...WALLS.map((wall) => (wall.axis === "z" && wall.at === -9 ? { ...wall, gaps: size > 1 ? [door(-0.7, 0.9)] : [door(-0.7, 0.9), glass(6, 8.4)] } : wall)),
  { axis: "x", at: -4, from: -15, to: -9, gaps: [glass(-13.6, -10.4, 0.12, 2.6)] },
  { axis: "z", at: -15, from: -4, to: size > 1 ? 10 : 4, gaps: size > 1 ? [glass(-1.5, 1.5), glass(6, 8)] : [glass(-1.5, 1.5)] },
  { axis: "x", at: 4, from: -15, to: -9, gaps: [size > 1 ? door(-12.8, -11.2, 2.6) : glass(-13, -11)] },
  ...(size > 1 ? [{ axis: "x", at: 10, from: -15, to: -9, gaps: [glass(-13, -11)] } as Wall] : []),
];
const ALL_WALLS: readonly (readonly Wall[])[] = [WALLS, annexWalls(1), annexWalls(2)];
/** All walls of a house whose annex has so many rooms. */
export const wallsOf = (annex = 0): readonly Wall[] => ALL_WALLS[annex] ?? WALLS;
export const ANNEX_MAX = 2;
export const GARAGE_MAX = 3;
/** Travels with the furniture wherever it is asked what stands in the way, and tells how big the annex is. */
const ANNEX_MARK = "anbau";
export const annexOf = (pieces: readonly HomePiece[]): number => pieces.find((piece) => piece.k === ANNEX_MARK)?.n ?? 0;
const built = (room: Room, annex: number): boolean => (room.id === "annex" ? annex > 0 : room.id === "den" ? annex > 1 : true);
/** Things of the house itself that nobody moves: vehicles in the garage, the shelf for the cups. */
export const FIXED: readonly { x0: number; z0: number; x1: number; z1: number }[] = [
  { x0: 6.35, z0: 3.3, x1: 8.65, z1: 8 }, // car
  { x0: 10.1, z0: 4.6, x1: 11.3, z1: 7 }, // pitbike
  { x0: 10.1, z0: 1.4, x1: 11.3, z1: 3.6 }, // BMX
  { x0: 3.6, z0: 0, x1: 5.2, z1: 3 }, // snowmobile
  { x0: -8.88, z0: 1.5, x1: -8.4, z1: 3.7 }, // cups
];

/** `wall`: hangs on a wall inside, above low furniture. */
export type PieceArea = "in" | "out" | "any" | "pool" | "wall";
export interface HomeKind {
  id: string;
  name: string;
  /** Width along x and depth along z while `turn` is 0; the front looks to +z. */
  w: number;
  d: number;
  h: number;
  area: PieceArea;
  /** 0 = belongs to every home. */
  price: number;
  /** Walked over: carpets. */
  flat?: true;
  /** What a tap on it does. */
  use?: string;
  group: "wohnen" | "schlafen" | "spass" | "deko" | "garten" | "skate" | "wand" | "werkstatt" | "kino";
  /** To ride on: the shape is that of the skate park. */
  ramp?: SkateKind;
}
const free = (id: string, name: string, group: HomeKind["group"], w: number, d: number, h: number, area: PieceArea = "in", more: Partial<HomeKind> = {}): HomeKind => ({ id, name, group, w, d, h, area, price: 0, ...more });
const sold = (id: string, group: HomeKind["group"], w: number, d: number, h: number, area: PieceArea = "in", more: Partial<HomeKind> = {}): HomeKind => {
  const item = SHOP.find((entry) => entry.id === `h_${id}`)!;
  return { id, name: item.name, group, w, d, h, area, price: item.price, ...more };
};
/** Ramps take their size from the skate park, rounded up to the grid. */
const ramp = (kind: SkateKind): HomeKind => {
  const { name, w, d, edges, profile } = SKATE_SHAPES[kind];
  return free(`sk_${kind}`, name, "skate", Math.max(0.5, w), d, Math.max(0.1, ...edges.map((edge) => edge[1]), ...(profile ?? []).map(([, y]) => y)), "out", { ramp: kind });
};
export const PIECES: readonly HomeKind[] = [
  free("sofa", "Sofa", "wohnen", 2.5, 1, 0.85),
  free("sessel", "Sessel", "wohnen", 1, 1, 0.9),
  free("tisch", "Esstisch", "wohnen", 2, 1, 0.76),
  free("stuhl", "Stuhl", "wohnen", 0.5, 0.5, 0.95),
  free("couchtisch", "Couchtisch", "wohnen", 1.25, 0.75, 0.42),
  free("regal", "Regal", "wohnen", 1.5, 0.5, 2),
  free("kueche", "Küchenzeile", "wohnen", 3, 0.75, 2.3, "in", { use: "cook" }),
  free("bett", "Bett", "schlafen", 1.75, 2.25, 1.05),
  free("schrank", "Schrank", "schlafen", 1.75, 0.75, 2.2),
  free("nachttisch", "Nachttisch", "schlafen", 0.5, 0.5, 0.55),
  free("lampe", "Stehlampe", "deko", 0.5, 0.5, 1.7, "in", { use: "light" }),
  free("teppich", "Teppich", "deko", 3, 2, 0.02, "in", { flat: true }),
  free("pflanze", "Zimmerpflanze", "deko", 0.75, 0.75, 1.5, "any"),
  free("liege", "Liege", "garten", 0.75, 2, 0.8, "out"),
  free("bank", "Gartenbank", "garten", 1.75, 0.75, 0.9, "out"),
  free("busch", "Blumenkübel", "garten", 1, 1, 0.9, "out"),
  free("ecksofa", "Ecksofa", "wohnen", 2.75, 2, 0.85),
  free("zweisitzer", "Zweisitzer", "wohnen", 1.75, 1, 0.9),
  free("hocker", "Hocker", "wohnen", 0.5, 0.5, 0.46),
  free("schaukelstuhl", "Schaukelstuhl", "wohnen", 0.75, 1, 1.1),
  free("rundtisch", "Runder Tisch", "wohnen", 1.25, 1.25, 0.76),
  free("bartisch", "Stehtisch", "wohnen", 0.75, 0.75, 1.1),
  free("barhocker", "Barhocker", "wohnen", 0.5, 0.5, 0.8),
  free("vitrine", "Vitrine", "wohnen", 1, 0.5, 1.9),
  free("wuerfel", "Würfelregal", "wohnen", 1.25, 0.5, 1.25),
  free("einzelbett", "Einzelbett", "schlafen", 1.25, 2.25, 0.9),
  free("himmelbett", "Himmelbett", "schlafen", 2, 2.25, 2.2),
  free("kommode", "Kommode", "schlafen", 1.25, 0.5, 0.9),
  free("spiegel", "Standspiegel", "schlafen", 0.75, 0.5, 1.8),
  free("bogenlampe", "Bogenlampe", "deko", 1.25, 0.5, 2, "in", { use: "light" }),
  free("papierlampe", "Papierlampe", "deko", 0.5, 0.5, 1.1, "in", { use: "light" }),
  free("lavalampe", "Lavalampe", "deko", 0.5, 0.5, 0.9, "in", { use: "light" }),
  free("rundteppich", "Runder Teppich", "deko", 2.25, 2.25, 0.02, "in", { flat: true }),
  free("laeufer", "Läufer", "deko", 1, 3, 0.02, "in", { flat: true }),
  free("standuhr", "Standuhr", "deko", 0.5, 0.5, 2, "in"),
  free("globus", "Globus", "deko", 0.5, 0.5, 1.1, "in"),
  free("staffelei", "Staffelei", "deko", 0.75, 0.75, 1.6, "any"),
  free("gartentisch", "Gartentisch", "garten", 1.5, 1, 0.74, "out"),
  free("gartenstuhl", "Gartenstuhl", "garten", 0.5, 0.5, 0.95, "out"),
  free("hochbeet", "Hochbeet", "garten", 1.75, 0.75, 1, "out"),
  free("werkbank", "Werkbank", "werkstatt", 1.75, 0.75, 1.7, "any", { use: "craft" }),
  sold("station", "spass", 0.75, 0.75, 1.7, "in", { use: "taler" }),
  sold("fernseher", "wohnen", 2, 0.5, 1.7, "in", { use: "screen" }),
  sold("kamin", "wohnen", 1.75, 0.75, 1.35, "in", { use: "fire" }),
  sold("schreibtisch", "schlafen", 1.5, 0.75, 1.3, "in", { use: "screen" }),
  sold("plattenspieler", "spass", 1.25, 0.5, 0.95, "in", { use: "music" }),
  sold("klavier", "spass", 1.6, 0.75, 1.25, "in", { use: "piano" }),
  sold("billard", "spass", 2.75, 1.5, 0.85),
  sold("kicker", "spass", 1.5, 1.25, 0.95),
  sold("automat", "spass", 0.75, 0.75, 1.85, "in", { use: "screen" }),
  sold("boxsack", "spass", 0.75, 0.75, 2.1, "any", { use: "punch" }),
  sold("aquarium", "deko", 1.75, 0.6, 1.4),
  sold("disco", "deko", 0.5, 0.5, 2.3, "any", { use: "light" }),
  sold("kaktus", "deko", 0.75, 0.75, 1.6, "any"),
  sold("katze", "deko", 0.75, 0.75, 0.5, "any", { use: "cat" }),
  sold("hund", "deko", 0.75, 0.75, 0.3, "any", { use: "dog" }),
  sold("schirm", "garten", 2.5, 2.5, 2.5, "out"),
  sold("grill", "garten", 1, 0.75, 1.1, "out", { use: "fire" }),
  sold("feuerschale", "garten", 1, 1, 0.6, "out", { use: "fire" }),
  sold("haengematte", "garten", 3, 1.25, 1.4, "out"),
  sold("palme", "garten", 1, 1, 4.6, "out"),
  sold("whirlpool", "garten", 2.25, 2.25, 0.95, "out"),
  sold("korb", "garten", 1, 1.25, 3.2, "out"),
  sold("zwerg", "garten", 0.5, 0.5, 0.8, "out"),
  sold("lichterkette", "garten", 4, 0.25, 2.4, "out", { use: "light" }),
  free("platte", "Betonplatz klein", "skate", 3, 3, 0.02, "out", { flat: true }),
  free("platz", "Betonplatz groß", "skate", 6, 6, 0.02, "out", { flat: true }),
  ...(["mini_s", "mini_m", "mini_l", "quarter", "kicker", "funbox", "rail", "slant", "rainbow", "ledge", "pad"] as const).map(ramp),
  free("t_fisch", "Fisch", "wand", 1, 0.25, 0.6, "wall"),
  free("t_wild", "Wild", "wand", 1, 0.25, 0.9, "wall"),
  free("t_pokal", "Pokal", "wand", 0.5, 0.25, 0.7, "wall"),
  free("bild", "Bild", "wand", 1, 0.25, 0.8, "wall"),
  sold("crossbock", "werkstatt", 1, 2, 1.45, "any"),
  free("toolwagen", "Werkzeugwagen", "werkstatt", 1, 0.5, 1.1, "any"),
  free("reifenregal", "Reifenregal", "werkstatt", 1.5, 0.75, 1.9, "any"),
  free("kompressor", "Kompressor", "werkstatt", 1, 0.5, 0.9, "any"),
  free("werkzeugwand", "Werkzeugwand", "werkstatt", 1.5, 0.25, 0.9, "wall"),
  sold("zapfsaeule", "werkstatt", 0.75, 0.75, 1.95, "any", { use: "light" }),
  sold("neon", "werkstatt", 1.5, 0.25, 0.7, "wall", { use: "light" }),
  sold("leinwand", "kino", 3, 0.5, 2.6, "in", { use: "screen" }),
  free("kinosessel", "Kinosessel", "kino", 1, 1, 1.1),
  sold("kinoreihe", "kino", 2.5, 1, 1.1),
  sold("popcorn", "kino", 0.75, 0.75, 1.8, "any", { use: "light" }),
  free("beamer", "Beamer", "kino", 0.5, 0.5, 1.15, "in", { use: "light" }),
  free("lautsprecher", "Lautsprecher", "kino", 0.5, 0.5, 1.2),
  free("filmplakat", "Filmplakat", "kino", 1, 0.25, 1.2, "wall"),
  sold("ente", "garten", 1, 1, 0.9, "pool"),
  sold("einhorn", "garten", 1.75, 1.75, 1.3, "pool"),
];
/** The stairs stand like a piece of furniture, but nobody can choose or move them. */
const STAIRS_KIND: HomeKind = free("treppe", "Treppe", "deko", 1.5, 1.5, WALL_H);
const MARK_KIND: HomeKind = free(ANNEX_MARK, "Anbau", "deko", 0, 0, 0, "any", { flat: true });
const kinds = new Map([...PIECES, STAIRS_KIND, MARK_KIND].map((kind) => [kind.id, kind]));
export const homeKind = (id: string): HomeKind | undefined => kinds.get(id);
/** Colours to choose from, the first one is the usual. */
export const PIECE_PAINTS = [0xd9482c, 0x2f9c9c, 0xf5b83a, 0xf6ebd9, 0x5b4c58, 0x5c9a42] as const;
/** Any other colour: this plus the red, green and blue of it. The numbers below are places in the list. */
export const PAINT_FREE = 0x1000000;
export const freePaint = (hex: number): number => PAINT_FREE + (hex & 0xffffff);
export const paintOf = (c: number, list: readonly number[] = PIECE_PAINTS): number => (c >= PAINT_FREE ? c - PAINT_FREE : list[c] ?? list[0]!);
const cleanPaint = (value: unknown, count: number): number => (Number.isInteger(value) && (value as number) >= PAINT_FREE && (value as number) < PAINT_FREE * 2 ? value as number : whole(value, count));
export const HOME_WALLS = [0xf6ebd9, 0xf0c9a8, 0xe9b44c, 0x9ccac0, 0xd98a6c, 0xb9c69a] as const;
/** Patterns on the inner walls, in the colour of the wall. The first one is none. */
export const HOME_PAPERS = ["Glatt", "Streifen", "Blumen", "Karos", "Punkte", "Holz", "Ziegel"] as const;
export const HOME_FLOORS = ["Dielen", "Dunkles Holz", "Fliesen", "Teppichboden"] as const;

export interface HomePiece { k: string; x: number; z: number; /** Quarter turns. */ r: number; c: number; /** How far it was improved; on a wall: which record it shows. Missing = the first. */ n?: number }
/** Own colours, put together by the player. */
export interface Palette { name: string; colors: number[] }
export const PALETTES_MAX = 8;
export const PALETTE_COLOURS = 8;

export interface Home {
  owner: string;
  name: string;
  /** Which house, see HOME_KINDS. */
  kind: number;
  /** Where it stands in the city, -1 = nowhere. */
  cell: number;
  wall: number;
  floor: number;
  pieces: HomePiece[];
  /** Designs on the wall of the garage. */
  boards: number[];
  /** Names of friends who may furnish and move it. */
  helpers: string[];
  /** Another colour for the floor (0xrrggbb), missing = as it comes. */
  tint?: number;
  palettes?: Palette[];
  /** Rooms of the annex (1, 2) and how far the garage was done up (1..3). Missing = as it was built. */
  annex?: number;
  /** Pattern of the walls (HOME_PAPERS), missing = plain. */
  paper?: number;
  garage?: number;
  /** Curtains closed: nobody sees from outside who is in. */
  curtain?: 1;
}

export const STAIRS: readonly HomePiece[] = [{ k: "treppe", x: 2, z: 9, r: 0, c: 0 }, { k: "treppe", x: UP + 2, z: 9, r: 0, c: 0 }];
/** Where one stands after the stairs, on the ground floor and upstairs. */
export const LANDINGS = [{ x: 0.7, z: 8, yaw: 0 }, { x: UP + 0.6, z: 8.2, yaw: 0 }] as const;
export const hasUpper = (home: { kind: number }): boolean => HOME_KINDS[home.kind]?.up === true;
/** Everything that stands in the way: the furniture, and the stairs where there are some. */
const fixtures = (home: { kind: number; annex?: number }): readonly HomePiece[] => [
  ...(hasUpper(home) ? STAIRS : []), ...(home.annex ? [{ k: ANNEX_MARK, x: -1000, z: -1000, r: 0, c: 0, n: home.annex }] : []),
];
export const solids = (home: Home): readonly HomePiece[] => (hasUpper(home) || home.annex ? [...home.pieces, ...fixtures(home)] : home.pieces);

export interface Box { x0: number; z0: number; x1: number; z1: number }
export function pieceBox(piece: HomePiece): Box {
  const kind = kinds.get(piece.k)!;
  const [w, d] = piece.r % 2 ? [kind.d, kind.w] : [kind.w, kind.d];
  return { x0: piece.x - w / 2, z0: piece.z - d / 2, x1: piece.x + w / 2, z1: piece.z + d / 2 };
}
const EPS = 0.001;
const meet = (a: Box, b: Box, room = 0): boolean => a.x0 < b.x1 + room - EPS && a.x1 > b.x0 - room + EPS && a.z0 < b.z1 + room - EPS && a.z1 > b.z0 - room + EPS;
const inside = (a: Box, b: Box, room = 0): boolean => a.x0 >= b.x0 + room - EPS && a.x1 <= b.x1 - room + EPS && a.z0 >= b.z0 + room - EPS && a.z1 <= b.z1 - room + EPS;

/** In front of every door and window door stays room to pass. */
const PASSAGES: readonly (readonly Box[])[] = ALL_WALLS.map((walls) => walls.flatMap((wall) => wall.gaps.filter((gap) => gap.kind !== "glass" && gap.to - gap.from < 4).map((gap): Box => (wall.axis === "x"
  ? { x0: gap.from, x1: gap.to, z0: wall.at - 0.8, z1: wall.at + 0.8 }
  : { x0: wall.at - 0.8, x1: wall.at + 0.8, z0: gap.from, z1: gap.to }))));

/** Things on the wall hang from here up; nothing taller may stand below. */
export const HANG = 1.35;
const WALL_ROOMS = ROOMS.filter((room) => !isOpen(room));
/** Is there wall behind it, all along its back? r = 0 looks to +z and hangs on the wall on its −z side. */
function onWall(piece: HomePiece, w: number, annex: number): boolean {
  const [axis, sign] = piece.r % 2 ? ["z", piece.r === 1 ? 1 : -1] as const : ["x", piece.r === 0 ? 1 : -1] as const;
  const [along, off] = axis === "x" ? [piece.x, piece.z] : [piece.z, piece.x];
  return wallsOf(annex).some((wall) => wall.axis === axis && Math.abs(off - sign * 0.25 - wall.at) < EPS && along - w / 2 >= wall.from - EPS && along + w / 2 <= wall.to + EPS
    && !wall.gaps.some((gap) => along + w / 2 > gap.from - 0.05 && along - w / 2 < gap.to + 0.05));
}
/** The nearest place on a wall for it, on the same floor; null = all taken. */
export function hangAt(piece: HomePiece, others: readonly HomePiece[]): HomePiece | null {
  let best: HomePiece | null = null;
  let near = Infinity;
  for (const wall of wallsOf(annexOf(others))) for (const sign of [1, -1] as const) for (let along = Math.ceil(wall.from / HOME_STEP) * HOME_STEP; along <= wall.to; along += HOME_STEP) {
    const off = wall.at + sign * 0.25;
    const [x, z] = wall.axis === "x" ? [along, off] : [off, along];
    const d = Math.hypot(x - piece.x, z - piece.z);
    if (d >= near || isUp(x) !== isUp(piece.x)) continue;
    const here = { ...piece, x, z, r: wall.axis === "x" ? (sign > 0 ? 0 : 2) : (sign > 0 ? 1 : 3) };
    if (homeProblem(here, others.filter((other) => other !== piece))) continue;
    best = here;
    near = d;
  }
  return best;
}

/** Why it cannot stand there, or null. */
export function homeProblem(piece: HomePiece, others: readonly HomePiece[]): string | null {
  const kind = kinds.get(piece.k);
  if (!kind) return "Unbekannt";
  const box = pieceBox(piece);
  const annex = annexOf(others);
  if (kind.area === "wall") {
    if (!WALL_ROOMS.some((entry) => built(entry, annex) && inside(box, entry, WALL_T / 2)) || !onWall(piece, kind.w, annex)) return "Das hängt nur an einer freien Wand";
    if (meet(box, FIXED[4]!)) return "Hier hängt schon etwas";
    return others.some((other) => other !== piece && (kinds.get(other.k)?.area === "wall" || (kinds.get(other.k)?.h ?? 0) > HANG) && meet(box, pieceBox(other))) ? "Hier ist schon etwas" : null;
  }
  if (kind.h > HANG && others.some((other) => other !== piece && kinds.get(other.k)?.area === "wall" && meet(box, pieceBox(other)))) return "Hier hängt etwas an der Wand";
  if (kind.area === "pool") {
    if (!inside(box, POOL, 0.1)) return "Das schwimmt nur im Pool";
  } else {
    const room = ROOMS.find((entry) => built(entry, annex) && (kind.area === "any" || (kind.area === "out") === isOpen(entry)) && inside(box, entry, entry.id === "garden" ? 0.3 : entry.id === "balcony" ? 0.2 : WALL_T / 2));
    if (!room) return kind.area === "out" ? (isUp(piece.x) ? "Das gehört nach draußen" : "Das gehört in den Garten") : kind.area === "in" ? "Das gehört ins Haus" : "Hier ist eine Wand";
    if (room.id === "balcony" && piece.k === "korb") return "Dafür ist der Balkon zu klein";
    if (meet(box, POOL, 0.35)) return "Hier ist der Pool";
    if (!kind.flat) {
      if (PASSAGES[annex]!.some((way) => meet(box, way))) return "Hier muss man durchgehen können";
      if (FIXED.some((thing) => meet(box, thing))) return "Hier steht schon etwas";
    }
  }
  if (others.some((other) => other !== piece && kinds.get(other.k)?.area !== "wall" && !!kinds.get(other.k)?.flat === !!kind.flat && meet(box, pieceBox(other)))) return "Hier steht schon etwas";
  return null;
}

export const snapHome = (v: number): number => Math.round(v / HOME_STEP) * HOME_STEP;

export function homeBlocked(x: number, z: number, pieces: readonly HomePiece[], r = 0.28): boolean {
  if (isUp(x) ? x < UP - 9 + r || x > UP + 3 - r || z < -6.85 + r || z > 10 - r : x < -15 + r || x > 15 - r || z < -25 + r || z > 10 - r) return true;
  const annex = annexOf(pieces);
  // Beside the house there is only hedge
  if (!isUp(x) && z > -4 - r && !(x > -9 && x <= 3) && !(annex > 0 && x <= -9 && z < (annex > 1 ? 10 : 4)) && !(z > -1 && x >= 3 && x < 12)) return true;
  const half = WALL_T / 2 + r;
  for (const wall of wallsOf(annex)) {
    const [along, off] = wall.axis === "x" ? [x, z - wall.at] : [z, x - wall.at];
    if (Math.abs(off) >= half || along < wall.from - half || along > wall.to + half) continue;
    if (!wall.gaps.some((gap) => gap.kind === "door" && along > gap.from + r && along < gap.to - r)) return true;
  }
  const hit = (box: Box): boolean => x > box.x0 - r && x < box.x1 + r && z > box.z0 - r && z < box.z1 + r;
  if (FIXED.some(hit)) return true;
  return pieces.some((piece) => {
    const kind = kinds.get(piece.k);
    if (!kind || kind.flat || kind.area === "pool" || kind.area === "wall") return false;
    const box = pieceBox(piece);
    // Under the parasol and between the posts one can walk
    if (piece.k === "schirm") return Math.hypot(x - piece.x, z - piece.z) < 0.35 + r;
    if (piece.k === "lichterkette") return false;
    return hit(box);
  });
}
export const inPool = (x: number, z: number): boolean => x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1;
/** The ramps of a garden in the way of the skate park. */
export const homeRamps = (pieces: readonly HomePiece[]): SkatePiece[] => pieces.flatMap((piece) => {
  const kind = kinds.get(piece.k)?.ramp;
  return kind ? [{ k: kind, x: piece.x, z: piece.z, r: piece.r * 2, c: 0 }] : [];
});
/** Hard ground out there: the terrace, the way between the houses and every slab of concrete. */
export function homePaved(x: number, z: number, pieces: readonly HomePiece[]): boolean {
  if (z > -7.6 && x > -9.4 && x < 3.4 || z > -4) return true;
  return pieces.some((piece) => {
    if (piece.k !== "platte" && piece.k !== "platz") return false;
    const box = pieceBox(piece);
    return x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1;
  });
}
/** Three steps lead down on the side of the house. */
export function homeGround(x: number, z: number): number {
  if (!inPool(x, z)) return 0;
  const step = x > POOL.x1 - 2 ? Math.floor((POOL.z1 - z) / 0.45) : 9;
  return Math.max(POOL.floor, -0.35 * (step + 1));
}
export const roomAt = (x: number, z: number): Room | undefined => ROOMS.find((room) => x >= room.x0 && x <= room.x1 && z >= room.z0 && z <= room.z1);
/** Where one comes in: at the front door, looking to the garden. */
export const HOME_DOOR = { x: 0.65, z: 8.9, yaw: 0 } as const;

/** What stands there on the first day. */
export function freshPieces(): HomePiece[] {
  const at = (k: string, x: number, z: number, r = 0, c = 0): HomePiece => ({ k, x, z, r, c });
  return [
    at("teppich", -5.5, -1.25, 0, 1), at("sofa", -5.5, 0.25, 2), at("sessel", -7.75, -1.25, 1, 2), at("couchtisch", -5.5, -1.25),
    at("kueche", -3.75, 3.5, 2, 1), at("tisch", 1.5, -0.25, 1), at("stuhl", 0.5, -0.75, 1, 1), at("stuhl", 0.5, 0.25, 1, 1), at("lampe", -8.5, -3.5), at("pflanze", 2.25, 2.75),
    at("bett", -7.75, 8.5, 2, 1), at("nachttisch", -6.25, 9.5, 2), at("schrank", -4, 4.75), at("regal", -1.5, 5, 1), at("teppich", -4.5, 7.5, 1, 2),
    at("liege", 2, -14, 1), at("liege", 2, -15.5, 1, 2), at("busch", 4.5, -5.25), at("busch", -8.25, -5.25, 0, 2), at("bank", 9, -6, 0),
  ];
}
/** And upstairs. */
export function freshUpper(): HomePiece[] {
  const at = (k: string, x: number, z: number, r = 0, c = 0): HomePiece => ({ k, x: UP + x, z, r, c });
  return [
    at("teppich", -5.5, -0.5, 0, 2), at("sofa", -5.5, 1.25, 2, 1), at("couchtisch", -5.5, -0.5), at("sessel", -7.75, -0.5, 1, 1), at("regal", 2.5, 1.5, 3), at("lampe", -8.5, 2.5), at("pflanze", 2.25, -3.25),
    at("bett", -7.75, 8.5, 2, 2), at("nachttisch", -6.25, 9.5, 2), at("schrank", -4.75, 3.75), at("teppich", -4.5, 7, 1, 4), at("pflanze", -1.25, 9.25),
    at("liege", -7.5, -5.5, 1, 1), at("liege", -5, -5.5, 1), at("busch", 2, -6),
  ];
}
export const freshHome = (owner: string, name: string, cell: number, kind = 0): Home => ({ owner, name, kind, cell, wall: HOME_KINDS[kind]?.wall ?? 0, floor: HOME_KINDS[kind]?.floor ?? 0, pieces: HOME_KINDS[kind]?.up ? [...freshPieces(), ...freshUpper()] : freshPieces(), boards: [], helpers: [] });
/** Builds the next room on. Furniture in the new ways moves over into the new room, which is still empty. */
export function buildAnnex(home: Home): void {
  home.annex = Math.min(ANNEX_MAX, (home.annex ?? 0) + 1);
  const room = ROOMS.find((entry) => entry.id === (home.annex === 1 ? "annex" : "den"))!;
  for (const piece of home.pieces) {
    const others = solids(home).filter((other) => other !== piece);
    if (!homeProblem(piece, others)) continue;
    if (homeKind(piece.k)!.area === "wall") { Object.assign(piece, hangAt(piece, others) ?? {}); continue; }
    search: for (let z = room.z1 - 0.5; z > room.z0; z -= HOME_STEP) for (let x = room.x0 + 0.5; x < room.x1; x += HOME_STEP) for (const r of [piece.r, (piece.r + 1) % 4]) {
      if (homeProblem({ ...piece, x, z, r }, others)) continue;
      Object.assign(piece, { x, z, r });
      break search;
    }
  }
}
/** Who may furnish, move and take it down. */
export const mayFurnish = (home: Home, owner: string | null, name: string): boolean => home.owner === owner || home.helpers.includes(name);
export function homeTitle(home: Home, owner: string | null): string {
  const { name } = HOME_KINDS[home.kind]!;
  return home.owner !== owner ? `${name} von ${home.name}` : `${/[ae]$/.test(name) ? "Deine" : "Dein"} ${name}`;
}

const whole = (value: unknown, count: number): number => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < count ? value as number : 0);
export const OWNER = /^[\w-]{1,48}$/;

const homeName = (value: string): string => value.replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
/** Anything unknown, outside or inside another piece falls out. */
const isHex = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffffff;
const cleanPalettes = (raw: unknown[]): Palette[] => raw.slice(0, PALETTES_MAX).flatMap((entry) => {
  const { name, colors } = (entry ?? {}) as Partial<Palette>;
  if (typeof name !== "string" || !Array.isArray(colors)) return [];
  return [{ name: homeName(name) || "Palette", colors: [...new Set(colors.filter(isHex))].slice(0, PALETTE_COLOURS) }];
});

export function cleanHome(raw: unknown): Home | null {
  if (!raw || typeof raw !== "object") return null;
  const { owner, name, kind, cell, wall, floor, pieces, boards, helpers, tint, palettes, curtain, annex, garage, paper } = raw as Record<string, unknown>;
  if (typeof owner !== "string" || !OWNER.test(owner) || typeof name !== "string" || !Number.isInteger(cell) || (cell as number) < -1 || (cell as number) > 1_000_000) return null;
  const text = homeName(name) || "Unbekannt";
  const house = whole(kind, HOME_KINDS.length);
  const list: HomePiece[] = [];
  const more = { ...(whole(annex, ANNEX_MAX + 1) ? { annex: annex as number } : {}), ...(whole(garage, GARAGE_MAX + 1) ? { garage: garage as number } : {}) };
  const fixed = fixtures({ kind: house, ...more });
  for (const entry of Array.isArray(pieces) ? pieces.slice(0, PIECES_MAX) : []) {
    const p = entry as Partial<HomePiece> | null;
    if (!p || typeof p.k !== "string" || !kinds.has(p.k) || p.k === STAIRS_KIND.id || p.k === ANNEX_MARK || typeof p.x !== "number" || typeof p.z !== "number" || !Number.isFinite(p.x + p.z)) continue;
    const piece: HomePiece = { k: p.k, x: snapHome(p.x), z: snapHome(p.z), r: whole(p.r, 4), c: cleanPaint(p.c, PIECE_PAINTS.length), ...(whole(p.n, kinds.get(p.k)!.area === "wall" ? 64 : 10) ? { n: p.n as number } : {}) };
    if ((!isUp(piece.x) || hasUpper({ kind: house })) && !homeProblem(piece, [...list, ...fixed])) list.push(piece);
  }
  return {
    owner, name: text, kind: house, cell: cell as number, wall: cleanPaint(wall, HOME_WALLS.length), floor: whole(floor, HOME_FLOORS.length), pieces: list,
    boards: [...new Set((Array.isArray(boards) ? boards : []).filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 40))].slice(0, 12),
    helpers: [...new Set((Array.isArray(helpers) ? helpers : []).filter((n): n is string => typeof n === "string").map(homeName).filter(Boolean))].slice(0, HELPERS_MAX),
    ...more,
    ...(isHex(tint) ? { tint } : {}),
    ...(whole(paper, HOME_PAPERS.length) ? { paper: paper as number } : {}),
    ...(curtain === 1 ? { curtain } : {}),
    ...(Array.isArray(palettes) && palettes.length ? { palettes: cleanPalettes(palettes) } : {}),
  };
}

const homeKey = (home: Home): string => `${home.owner}:${home.kind}`;
export function cleanHomes(raw: unknown): Home[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).map(cleanHome).filter((home): home is Home => home !== null && !seen.has(homeKey(home)) && !!seen.add(homeKey(home))).slice(0, HOMES_MAX);
}

/** The list after building or changing one; null = not possible. */
export function changeHomes(list: readonly Home[], home: Home): Home[] | null {
  const known = list.some((entry) => homeKey(entry) === homeKey(home));
  if ((!known && list.length >= HOMES_MAX) || (home.cell >= 0 && list.some((entry) => entry.cell === home.cell && homeKey(entry) !== homeKey(home)))) return null;
  return known ? list.map((entry) => (homeKey(entry) === homeKey(home) ? home : entry)) : [...list, home];
}
