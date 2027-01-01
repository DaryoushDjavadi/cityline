/**
 * Zoo / Tiergehege: habitats are services on the grid; animals, items and needs live in
 * city.progress.zoo. Everything here is deterministic (tick + map seed + ids) so the server,
 * the solo worker and coop clients compute the same births, names and genes.
 */
import { seasonOf, type SeasonId } from "./season.ts";
import { cellsWith } from "./cells.ts";
import type { ApplyResult, CityState } from "./types.ts";
import { climateAt, RAIN_VISIT_FACTOR } from "./climate.ts";
import { MILESTONE_MASK, VISITORS_PER_BIN, freshMilestones, parkStars, type StarInput, type StarReport } from "./stars.ts";
import {
  HABITAT_COST,
  HABITAT_TILES,
  PARK_INFO,
  PARK_OBJECTS,
  PARK_SIZE,
  PARK_TILES,
  TIERPARK_KIND,
  TILE,
  cleanPark,
  freshPark,
  isLegacyPark,
  remapLegacyParkTile,
  habitatAtTile,
  habitatFits,
  habitatTiles,
  isEdge,
  occupancy,
  canBuildAt,
  isRotatableCode,
  trackClearance,
  ROTATABLE,
  parkEconomy,
  parkIndex,
  summarize,
  tileAt,
  writeTiles,
  STANDS,
  PRICE_MAX,
  PHOTO_PRICE_MAX,
  PHOTO_FAIR,
  pickStaffFirstName,
  cleanStaffFirstName,
  ENTRY_DEFAULT,
  ACT_INFO,
  JANITOR,
  MECH,
  SHOW,
  LITTER_MAX,
  LITTER_RATE,
  MAX_ACTS,
  litterShare,
  assignMissingStaffNames,
  type ActKind,
  type ParkAct,
  type ParkEconomy,
  type ParkObject,
  type ParkState,
  type RideState,
} from "./park.ts";
import { DAY_TICKS } from "./climate.ts";
import {
  TRAIN_COST,
  TRAIN_TICKS,
  SKILL_MAX,
  isTraining,
  janitorSweepCount,
  listStaff,
  moodFactor,
  quitChance,
  skillOf,
  wageOf,
  type StaffRole,
} from "./staff.ts";
import { cancelPosting, consumeReserveForHire, returnToReserve, startPosting, stepTourism } from "./tourism.ts";
import {
  CARS_MAX,
  CARS_MIN,
  CAR_COST,
  DEFAULT_RIDE_PRICE,
  PAINT_COLORS,
  PAINT_COST,
  cleanCoasterName,
  CARS_START,
  coasterCars,
  coasterPaint,
  MAX_PIECES,
  MAX_QUEUE,
  QUEUE_COST,
  autoQueue,
  queueProblem,
  PIECE_INFO,
  PIECE_KINDS,
  RIDE_STATES,
  STATION_COST,
  STATION_STEEL,
  blockGrid,
  blueprintById,
  blueprintCost,
  blueprintSteel,
  blueprintProblem,
  pieceSteel,
  cleanCoasters,
  cleanPrice,
  closeRoute,
  pieceProblem,
  softenLifts,
  coasterAtTile,
  coasterCost,
  coasterLayout,
  rateCoaster,
  sceneryNear,
  stationProblem,
  type Coaster,
  type CoasterKind,
  type PieceKind,
} from "./coaster.ts";
import {
  PITBIKE_COLORS,
  PITBIKE_DEFAULT_PRICE,
  PITBIKE_MAX_TRACKS,
  PITBIKE_PIECE_INFO,
  PITBIKE_PIECE_KINDS,
  PITBIKE_START_COST,
  cleanPitbikeName,
  cleanPitbikes,
  closePitbikeRoute,
  pitbikeBlueprintById,
  pitbikeBlueprintCost,
  pitbikeBlueprintProblem,
  pitbikeCost,
  pitbikeLayout,
  pitbikePieceProblem,
  pitbikeStartProblem,
  type PitbikePieceKind,
  type PitbikeTrack,
} from "./pitbike.ts";
import {
  FLAT_INFO,
  FLAT_KINDS,
  FLAT_QUEUE_COST,
  MAX_FLATS,
  autoFlatQueue,
  cleanFlats,
  cleanFlatName,
  flatAtTile,
  flatProblem,
  flatQueueProblem,
  flatRideRefs,
  parkRides,
  rateFlat,
  sceneryNearFlat,
  viewFromTower,
  type FlatKind,
  type FlatRide,
} from "./flat.ts";
import {
  INSPECT_DEFAULT,
  INSPECT_TICKS,
  PHOTO_COST,
  PHOTO_REFUND,
  addPhotoSale,
  cleanJobs,
  stepMaintenance,
  suggestPhotoPiece,
  type MechJob,
} from "./maint.ts";

// Plain numbers on purpose: types.ts → progressState.ts → zoo.ts is an import cycle, so no runtime
// values from types.ts/grid.ts here. They must match ServiceKind.Zoo* and CELL_SIZE.
const CELL_SIZE = 10;

// ---------------------------------------------------------------- catalog

export type HabitatType = "savanne" | "wald" | "wasser" | "polar" | "wiese";
export const HABITAT_TYPES: HabitatType[] = ["savanne", "wald", "wasser", "polar", "wiese"];

export const HABITAT_KIND: Record<HabitatType, number> = {
  savanne: 15,
  wald: 16,
  wasser: 17,
  polar: 18,
  wiese: 19,
};

export const HABITAT_INFO: Record<HabitatType, { name: string; short: string; blurb: string }> = {
  savanne: { name: "Savannen-Gehege", short: "Savanne", blurb: "Trockenes Gras, Akazie und Holzzaun. Für Löwen, Elefanten, Giraffen, Zebras und Kängurus." },
  wald: { name: "Waldgehege", short: "Wald", blurb: "Bäume, Moos und Kletterstämme. Für Bären, Affen, Rote Pandas und Wölfe." },
  wasser: { name: "Wasser-Gehege", short: "Wasser", blurb: "Großes Becken mit Uferzone. Für Seehunde, Flamingos und Otter." },
  polar: { name: "Polar-Gehege", short: "Polar", blurb: "Eisschollen, Schnee und kaltes Becken. Für Pinguine und Eisbären." },
  wiese: { name: "Streichelzoo", short: "Wiese", blurb: "Bunte Wiese mit niedrigem Zaun. Kaninchen, Ziegen und Alpakas zum Streicheln." },
};

export function habitatTypeOf(kind: number): HabitatType | null {
  for (const type of HABITAT_TYPES) if (HABITAT_KIND[type] === kind) return type;
  return null;
}

export function isHabitatKind(kind: number): boolean {
  return habitatTypeOf(kind) !== null;
}

export interface SpeciesInfo {
  id: string;
  name: string;
  plural: string;
  habitat: HabitatType;
  price: number;
  /** Space it takes in a habitat (capacity HABITAT_SPACE). */
  space: number;
  /** Food per needs step (2 s) as adult. */
  eat: number;
  /** Visitor appeal. */
  appeal: number;
  gestation: number;
  grow: number;
  /** Base color (hex) and body size (world units, ~shoulder height). */
  color: number;
  size: number;
  /** Predators only share a habitat with their own species. */
  predator?: boolean;
}

export const SPECIES: SpeciesInfo[] = [
  { id: "lion", name: "Löwe", plural: "Löwen", habitat: "savanne", price: 2600, space: 2, eat: 0.5, appeal: 1.6, gestation: 240, grow: 900, color: 0xc89a52, size: 1.1, predator: true },
  { id: "elephant", name: "Elefant", plural: "Elefanten", habitat: "savanne", price: 5200, space: 4, eat: 1.1, appeal: 2, gestation: 360, grow: 1200, color: 0x8f8d8a, size: 2.2 },
  { id: "giraffe", name: "Giraffe", plural: "Giraffen", habitat: "savanne", price: 3800, space: 3, eat: 0.8, appeal: 1.7, gestation: 320, grow: 1100, color: 0xd9a650, size: 1.6 },
  { id: "zebra", name: "Zebra", plural: "Zebras", habitat: "savanne", price: 1500, space: 2, eat: 0.6, appeal: 1.2, gestation: 260, grow: 900, color: 0xe8e4dc, size: 1.2 },
  { id: "kangaroo", name: "Känguru", plural: "Kängurus", habitat: "savanne", price: 1200, space: 1, eat: 0.35, appeal: 1.1, gestation: 180, grow: 720, color: 0xb07a4e, size: 0.95 },
  { id: "bear", name: "Braunbär", plural: "Braunbären", habitat: "wald", price: 3000, space: 3, eat: 0.8, appeal: 1.6, gestation: 300, grow: 1000, color: 0x6b4a32, size: 1.3, predator: true },
  { id: "monkey", name: "Affe", plural: "Affen", habitat: "wald", price: 1400, space: 1, eat: 0.3, appeal: 1.4, gestation: 200, grow: 720, color: 0x7a5a3c, size: 0.75 },
  { id: "redpanda", name: "Roter Panda", plural: "Rote Pandas", habitat: "wald", price: 1600, space: 1, eat: 0.25, appeal: 1.5, gestation: 180, grow: 720, color: 0xb8502a, size: 0.6 },
  { id: "wolf", name: "Wolf", plural: "Wölfe", habitat: "wald", price: 1800, space: 2, eat: 0.45, appeal: 1.2, gestation: 200, grow: 800, color: 0x8a8580, size: 0.9, predator: true },
  { id: "seal", name: "Seehund", plural: "Seehunde", habitat: "wasser", price: 1700, space: 2, eat: 0.5, appeal: 1.4, gestation: 260, grow: 800, color: 0x7d838a, size: 0.7 },
  { id: "flamingo", name: "Flamingo", plural: "Flamingos", habitat: "wasser", price: 900, space: 1, eat: 0.2, appeal: 1.2, gestation: 160, grow: 600, color: 0xf08aa0, size: 1.1 },
  { id: "otter", name: "Otter", plural: "Otter", habitat: "wasser", price: 1100, space: 1, eat: 0.25, appeal: 1.4, gestation: 160, grow: 600, color: 0x6b4c34, size: 0.45 },
  { id: "penguin", name: "Pinguin", plural: "Pinguine", habitat: "polar", price: 1000, space: 1, eat: 0.25, appeal: 1.5, gestation: 180, grow: 640, color: 0x2a2e36, size: 0.6 },
  { id: "polarbear", name: "Eisbär", plural: "Eisbären", habitat: "polar", price: 4200, space: 3, eat: 1, appeal: 1.9, gestation: 320, grow: 1100, color: 0xf0eee6, size: 1.35, predator: true },
  { id: "rabbit", name: "Kaninchen", plural: "Kaninchen", habitat: "wiese", price: 250, space: 1, eat: 0.1, appeal: 0.7, gestation: 120, grow: 480, color: 0xd8c8b0, size: 0.35 },
  { id: "goat", name: "Ziege", plural: "Ziegen", habitat: "wiese", price: 450, space: 1, eat: 0.2, appeal: 0.8, gestation: 160, grow: 560, color: 0xeee6d6, size: 0.7 },
  { id: "alpaca", name: "Alpaka", plural: "Alpakas", habitat: "wiese", price: 900, space: 2, eat: 0.3, appeal: 1.1, gestation: 220, grow: 720, color: 0xf2e2c4, size: 1.05 },
  { id: "tiger", name: "Tiger", plural: "Tiger", habitat: "wald", price: 3400, space: 2, eat: 0.55, appeal: 1.8, gestation: 260, grow: 900, color: 0xe8842c, size: 1.15, predator: true },
  { id: "panda", name: "Großer Panda", plural: "Große Pandas", habitat: "wald", price: 4800, space: 3, eat: 0.9, appeal: 2.1, gestation: 340, grow: 1100, color: 0xf6f4ee, size: 1.1 },
  { id: "hippo", name: "Flusspferd", plural: "Flusspferde", habitat: "wasser", price: 4400, space: 4, eat: 1.1, appeal: 1.8, gestation: 340, grow: 1100, color: 0x8c7a86, size: 1.4 },
  { id: "rhino", name: "Nashorn", plural: "Nashörner", habitat: "savanne", price: 4600, space: 4, eat: 1, appeal: 1.8, gestation: 340, grow: 1150, color: 0x8e8e88, size: 1.5 },
  { id: "camel", name: "Kamel", plural: "Kamele", habitat: "savanne", price: 1900, space: 2, eat: 0.5, appeal: 1.3, gestation: 280, grow: 900, color: 0xcfa468, size: 1.6 },
  { id: "arcticfox", name: "Polarfuchs", plural: "Polarfüchse", habitat: "polar", price: 1300, space: 1, eat: 0.2, appeal: 1.3, gestation: 170, grow: 600, color: 0xf2f4f6, size: 0.55, predator: true },
  { id: "deer", name: "Hirsch", plural: "Hirsche", habitat: "wiese", price: 1100, space: 2, eat: 0.4, appeal: 1.2, gestation: 240, grow: 850, color: 0xa86c3c, size: 1.1 },
  { id: "tortoise", name: "Schildkröte", plural: "Schildkröten", habitat: "wiese", price: 700, space: 1, eat: 0.1, appeal: 1.1, gestation: 300, grow: 1300, color: 0x8a9a54, size: 0.45 },
];

export function speciesInfo(id: string): SpeciesInfo | null {
  return SPECIES.find((entry) => entry.id === id) ?? null;
}

export type OriginId = "circus" | "rescue" | "breeder" | "wild" | "born";
export const BUY_ORIGINS: Exclude<OriginId, "born">[] = ["circus", "rescue", "breeder", "wild"];

export const ORIGIN_INFO: Record<OriginId, { name: string; price: number; health: number; trust: number; happy: number; blurb: string }> = {
  circus: { name: "Zirkus-Rettung", price: 0.4, health: 45, trust: 20, happy: 25, blurb: "Günstig, aber erschöpft und schreckhaft. Braucht Futter, Ruhe und viel Zuwendung." },
  rescue: { name: "Schlechte Haltung", price: 0.3, health: 30, trust: 12, happy: 20, blurb: "Sehr günstig, krank und misstrauisch. Mit Pflege und Tierarzt wird es wieder." },
  breeder: { name: "Züchter", price: 1, health: 95, trust: 70, happy: 70, blurb: "Teurer, dafür kerngesund und an Menschen gewöhnt." },
  wild: { name: "Auswilderungsprogramm", price: 0.7, health: 85, trust: 25, happy: 50, blurb: "Gesund, aber scheu. Hilft einem Schutzprojekt." },
  born: { name: "Im Zoo geboren", price: 0, health: 80, trust: 60, happy: 70, blurb: "Hier aufgewachsen." },
};

const STORIES: Record<OriginId, string[]> = {
  circus: [
    "{name} musste jahrelang in einem Wanderzirkus durch Reifen springen. Ein Tierschutzverein hat {name} freigekauft.",
    "{name} lebte im Zirkuswagen und kennt Applaus besser als Gras. Jetzt darf {name} einfach {species} sein.",
    "Nach der Pleite eines Zirkus stand {name} plötzlich allein da. Wir haben sofort zugesagt.",
  ],
  rescue: [
    "{name} wurde aus einem viel zu kleinen Hinterhofgehege befreit – abgemagert und misstrauisch.",
    "Ein Hinweis von Nachbarn: {name} wurde in einer Garage gehalten. Jetzt beginnt ein neues Leben.",
    "{name} kam aus einer Beschlagnahmung. Das Fell ist stumpf, der Blick ängstlich – aber {name} kämpft.",
  ],
  breeder: [
    "{name} stammt von einem zertifizierten Züchter, ist kerngesund und an Menschen gewöhnt.",
    "{name} kommt aus einer Zuchtstation mit gutem Ruf und bringt beste Papiere mit.",
    "Ein Partnerzoo hat {name} abgegeben – entspannt, neugierig und gut genährt.",
  ],
  wild: [
    "{name} gehört zu einem Auswilderungsprogramm und soll bei uns stark werden, bevor es weitergeht.",
    "{name} wurde verletzt in der Wildnis gefunden, gesund gepflegt und lebt jetzt im Schutzprogramm.",
    "Ein Artenschutzprojekt vertraut uns {name} an. Noch ist {name} sehr scheu.",
  ],
  born: [
    "{name} ist hier im Zoo zur Welt gekommen – Nachwuchs der {family}-Familie.",
  ],
};

const FEMALE_NAMES = [
  "Mira", "Luna", "Ella", "Frieda", "Lotte", "Ida", "Mia", "Greta", "Hanna", "Rosa", "Nala", "Wilma", "Clara", "Lina", "Paula",
  "Mila", "Juna", "Emma", "Lisa", "Maja", "Erna", "Tilda", "Pia", "Henni", "Smilla", "Jule", "Zora", "Nele", "Ronja", "Kiki", "Flocke",
];
const MALE_NAMES = [
  "Leo", "Bruno", "Max", "Paul", "Emil", "Oskar", "Karl", "Anton", "Felix", "Theo", "Simba", "Otto", "Jonas", "Fritz", "Hugo",
  "Ben", "Moritz", "Rudi", "Kalle", "Willi", "Bodo", "Knut", "Balu", "Gustav", "Fiete", "Mats", "Elvis", "Piet",
];
const EITHER_NAMES = ["Sam", "Momo", "Pünktchen", "Socke", "Krümel", "Wolke", "Sunny", "Bambi", "Lucky", "Toni"];
export const NAME_POOL = [...FEMALE_NAMES, ...MALE_NAMES, ...EITHER_NAMES];

export type ItemKind = "food" | "water" | "toy" | "shelter" | "plant" | "rock" | "tree" | "pool" | "hay";
export const ITEM_KINDS: ItemKind[] = ["food", "water", "toy", "shelter", "plant", "rock", "tree", "pool", "hay"];
export const ITEM_INFO: Record<ItemKind, { name: string; cost: number; blurb: string }> = {
  food: { name: "Futternapf", cost: 60, blurb: "Muss nachgefüllt werden (oder ein Pfleger macht das)." },
  water: { name: "Wassertrog", cost: 60, blurb: "Frisches Wasser. Leert sich mit der Zeit." },
  toy: { name: "Spielzeug", cost: 120, blurb: "Ball und Seil. Macht glücklich, nötig zum Spielen." },
  shelter: { name: "Unterstand", cost: 400, blurb: "Schatten und Rückzug. Wichtig für scheue Tiere." },
  plant: { name: "Pflanze", cost: 40, blurb: "Busch oder Gras. Etwas mehr Wohlfühlen." },
  rock: { name: "Felsen", cost: 50, blurb: "Zum Klettern und Sonnen." },
  tree: { name: "Baum", cost: 90, blurb: "Schatten und etwas zum Knabbern. Zählt als Deko." },
  pool: { name: "Teich", cost: 250, blurb: "Kleiner Teich (2 × 2 Felder) zum Baden. Zählt als Deko." },
  hay: { name: "Heu", cost: 30, blurb: "Heuballen zum Knabbern und Kuscheln. Zählt als Deko." },
};
/** Kinds that count as decoration for animal well-being. */
export const DECOR_ITEMS: ItemKind[] = ["plant", "rock", "tree", "pool", "hay"];
/** Kinds where turning makes a visible difference. */
export const TURNABLE_ITEMS: ItemKind[] = ["water", "toy", "shelter", "rock", "hay"];
/** Footprint in grid spots (square). */
export function itemSize(kind: ItemKind): number {
  return kind === "pool" ? 2 : 1;
}
/** Does an item cover grid spot (x, y)? */
export function itemCovers(item: { kind: ItemKind; x: number; y: number }, x: number, y: number): boolean {
  const size = itemSize(item.kind);
  return x >= item.x && y >= item.y && x < item.x + size && y < item.y + size;
}
/** Item standing on a grid spot (also the larger ones), or undefined. */
export function itemAt(habitat: Habitat, x: number, y: number): HabitatItem | undefined {
  return habitat.items.find((item) => itemCovers(item, x, y));
}
/** Can a new item of this kind stand with its top-left corner on (x, y)? */
export function itemFits(habitat: Habitat, kind: ItemKind, x: number, y: number): boolean {
  const size = itemSize(kind);
  if (x < 0 || y < 0 || x + size > ITEM_GRID || y + size > ITEM_GRID) return false;
  for (let dy = 0; dy < size; dy += 1) for (let dx = 0; dx < size; dx += 1) if (itemAt(habitat, x + dx, y + dy)) return false;
  return true;
}

/** Interior grid is ITEM_GRID × ITEM_GRID. */
export const ITEM_GRID = 8;
export const MAX_ITEMS = 20;
export const HABITAT_SPACE = 8;
export const MAX_ANIMALS = 72;
export const NAME_MAX = 18;
export const ZOO_EVERY = 4;
export const BREED_EVERY = 20;
export const PET_COOLDOWN = 16;
export const VET_COST = 150;
export const VET_COOLDOWN = 120;
export const HAND_FEED_COST = 5;
export const REFILL_FOOD_COST = 30;
export const REFILL_WATER_COST = 4;
export const KEEPER_FEE = 2;
export const BREED_CHANCE = 0.12;
/** Genes: inheritance mixes the parents and adds at most this mutation (per gene, in gene units). */
export const MUTATION = 0.06;

// ---------------------------------------------------------------- state

export interface Genes {
  /** Coat hue shift −1…1. */
  hue: number;
  /** Body scale 0.8…1.2. */
  size: number;
  /** Pattern strength 0…1 (stripes/spots). */
  pattern: number;
  /** Robustness 0…1: health gain/loss. */
  robust: number;
  /** Temperament 0 (scheu) … 1 (verspielt). */
  temper: number;
}

export const GENE_RANGE: Record<keyof Genes, [number, number]> = {
  hue: [-1, 1],
  size: [0.8, 1.2],
  pattern: [0, 1],
  robust: [0, 1],
  temper: [0, 1],
};
export const GENE_KEYS = Object.keys(GENE_RANGE) as (keyof Genes)[];

export interface Animal {
  id: number;
  name: string;
  species: string;
  /** Habitat cell, or −1 while waiting for a fitting habitat. */
  cell: number;
  sex: "m" | "w";
  born: number;
  health: number;
  trust: number;
  happy: number;
  genes: Genes;
  origin: OriginId;
  story: number;
  mother?: number;
  father?: number;
  /** "Leo-&-Mira" – the parents' family; lineage is passed on to children. */
  family?: string;
  lineage?: string;
  gen: number;
  pregnantUntil?: number;
  mate?: number;
  petAt?: number;
  vetAt?: number;
  /** Rescued animal nursed back to health (counted once). */
  nursed?: boolean;
  /** Last interaction (for client reactions). */
  react?: { tick: number; kind: CareAct };
}

export interface HabitatItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  /** 0–100 for bowls. */
  fill?: number;
  /** Quarter turns (0–3), set in the build mode. */
  rot?: number;
}

export interface Habitat {
  cell: number;
  type: HabitatType;
  items: HabitatItem[];
  keeper: boolean;
  fed: boolean;
  watered: boolean;
  /** Schaufütterung: tick the running show ends / tick it started (cooldown). Missing = none yet. */
  show?: number;
  showAt?: number;
}

export interface ZooState {
  habitats: Habitat[];
  animals: Animal[];
  seq: number;
  itemSeq: number;
  visitors: number;
  /** Per growth step (2 s), used by the city ledger. */
  income: number;
  cost: number;
  born: number;
  bought: number;
  nursed: number;
  earned: number;
  lastBirth: { tick: number; id: number } | null;
  /** Tierpark level (paths, stands, habitat layout). Missing until a Tierpark is built (or migrated). */
  park?: ParkState;
  /** City cell of the Tierpark building, −1 when there is none. */
  gate: number;
  /** Visitor satisfaction 0–100. */
  satisfaction: number;
  /** Stand sales per zoo step (2 s), part of income. */
  sales: number;
  /** Roller coasters in the park (missing in old saves). */
  coasters?: Coaster[];
  coasterSeq?: number;
  /** Flat rides (Karussell, Riesenrad, Autoscooter). Missing in old saves. */
  flats?: FlatRide[];
  /** 0.203: 85cc Pitbike motocross tracks in the park. */
  pitbikes?: PitbikeTrack[];
  /** Custom stand prices by park tile (missing = default price). */
  prices?: Record<number, number>;
  /** Ride tickets per zoo step, part of income. */
  rideSales?: number;
  /** Park milestones already paid out (bit mask, see stars.ts). Missing in old saves = none. */
  milestones?: number;
  /** Entrance price in € (missing = ENTRY_DEFAULT). */
  entry?: number;
  /** Litter on path tiles: tile → pieces (1–LITTER_MAX). Missing = clean (old saves). Computed by the sim. */
  litter?: Record<number, number>;
  /** Hired janitors (0–JANITOR.max); they sweep the dirtiest path tiles. */
  janitors?: number;
  /** First names of the hired janitors, same length as `janitors`. Missing in old saves — filled stably on load. */
  janitorNames?: string[];
  /** Upkeep per zoo step per janitor; missing or shorter = default JANITOR.upkeep (old saves). */
  janitorWage?: number[];
  /** 0–2 completed trainings per janitor; missing = 0. */
  janitorSkill?: number[];
  /** City tick when that janitor is back from training; missing/0 = at work. */
  janitorTrain?: number[];
  /** Hired entertainers standing on path tiles. */
  acts?: ParkAct[];
  /** Monotonic counter so a re-hire after firing can get a new first name. */
  staffSeq?: number;
  /** Last staff notice (resignation, breakdown), for a short toast. Missing in old saves. */
  staffNote?: { tick: number; text: string };
  /** Hired mechanics (first names). They repair broken rides and inspect rides on their interval. */
  mechanics?: string[];
  /** Mechanics on their way: sim state, shown by the park view as walking figures. */
  jobs?: MechJob[];
}

export function freshZoo(): ZooState {
  return { habitats: [], animals: [], seq: 1, itemSeq: 1, visitors: 0, income: 0, cost: 0, born: 0, bought: 0, nursed: 0, earned: 0, lastBirth: null, gate: -1, satisfaction: 0, sales: 0 };
}

export function zooOf(city: CityState): ZooState | null {
  return city.progress?.zoo ?? null;
}

function ensureZoo(city: CityState): ZooState | null {
  const p = city.progress;
  if (!p || p.off) return null;
  if (!p.zoo) p.zoo = freshZoo();
  return p.zoo;
}

// ---------------------------------------------------------------- deterministic random

function mix(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** 0…1 from the map seed and a few integers. */
export function zooRand(city: CityState, ...parts: number[]): number {
  let h = mix(((city.gen?.seed ?? 1) >>> 0) ^ 0x2005);
  for (const part of parts) h = mix(h * 31 + (part | 0) * 977 + 0x9e37);
  return h / 4294967296;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const round1 = (value: number) => Math.round(value * 10) / 10;
const round3 = (value: number) => Math.round(value * 1000) / 1000;

// ---------------------------------------------------------------- genes, names, family

export function randomGenes(city: CityState, salt: number): Genes {
  const r = (n: number) => zooRand(city, salt, n);
  return {
    hue: round3(-0.6 + r(1) * 1.2),
    size: round3(0.88 + r(2) * 0.24),
    pattern: round3(r(3)),
    robust: round3(0.25 + r(4) * 0.6),
    temper: round3(0.15 + r(5) * 0.7),
  };
}

/** Each gene: blend of both parents (25–75 %) plus a mutation of at most ±MUTATION × range. */
export function inheritGenes(city: CityState, a: Genes, b: Genes, salt: number): Genes {
  const out = {} as Genes;
  GENE_KEYS.forEach((key, index) => {
    const [min, max] = GENE_RANGE[key];
    const span = max - min;
    const t = 0.25 + zooRand(city, salt, index, 1) * 0.5;
    const mutation = (zooRand(city, salt, index, 2) * 2 - 1) * MUTATION * span;
    out[key] = round3(clamp(a[key] + (b[key] - a[key]) * t + mutation, min, max));
  });
  return out;
}

/** Random German name that fits the sex (plus a few neutral pet names). */
export function randomName(city: CityState, salt: number, avoid: string[] = [], sex?: "m" | "w"): string {
  const pool = sex === "w" ? [...FEMALE_NAMES, ...EITHER_NAMES] : sex === "m" ? [...MALE_NAMES, ...EITHER_NAMES] : NAME_POOL;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const name = pool[Math.floor(zooRand(city, salt, attempt, 7) * pool.length) % pool.length];
    if (!avoid.includes(name)) return name;
  }
  return pool[salt % pool.length];
}

/** Trimmed, single-spaced name or null when invalid (empty, too long, odd characters). */
export function cleanAnimalName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
  if (name.length < 1 || name.length > NAME_MAX) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .'\-&]*$/u.test(name)) return null;
  return name;
}

export function familyLabel(animal: Animal): string | null {
  return animal.family ? `${animal.name} aus der ${animal.family}-Familie` : null;
}

export function storyText(animal: Animal): string {
  const info = speciesInfo(animal.species);
  const list = STORIES[animal.origin] ?? STORIES.born;
  const template = list[animal.story % list.length] ?? list[0];
  return template.replaceAll("{name}", animal.name).replaceAll("{species}", info?.name ?? "Tier").replaceAll("{family}", animal.family ?? "Zoo");
}

export function isAdult(animal: Animal, tick: number): boolean {
  const info = speciesInfo(animal.species);
  return tick - animal.born >= (info?.grow ?? 600);
}

/** 0.45 (newborn) … 1 (adult), times the size gene. */
export function growthScale(animal: Animal, tick: number): number {
  const info = speciesInfo(animal.species);
  const grow = info?.grow ?? 600;
  const t = clamp((tick - animal.born) / grow, 0, 1);
  return (0.45 + 0.55 * t) * animal.genes.size;
}

// ---------------------------------------------------------------- habitats

export function habitatAt(zoo: ZooState, cell: number): Habitat | null {
  return zoo.habitats.find((entry) => entry.cell === cell) ?? null;
}

export function animalsIn(zoo: ZooState, cell: number): Animal[] {
  return zoo.animals.filter((animal) => animal.cell === cell);
}

export function spaceUsed(zoo: ZooState, cell: number): number {
  let used = 0;
  for (const animal of zoo.animals) {
    if (animal.cell !== cell) continue;
    used += speciesInfo(animal.species)?.space ?? 1;
  }
  return used;
}

/** Old 0.47 city habitat services (ServiceKind 15–19). */
const LEGACY_KINDS: Record<number, HabitatType> = { 15: "savanne", 16: "wald", 17: "wasser", 18: "polar", 19: "wiese" };

/**
 * Tierpark bookkeeping, every tick and before every zoo command: find the Tierpark building, create
 * its park, migrate 0.47 habitats from the city into the park, and seat waiting animals.
 */
export function syncPark(city: CityState, zoo: ZooState): void {
  let gate = city.services.indexOf(TIERPARK_KIND);
  let legacy: number[] | null = null;
  for (const kind of Object.keys(LEGACY_KINDS)) {
    if (city.services.includes(Number(kind))) (legacy ??= []).push(...cellsWith(city.services, Number(kind)));
  }
  legacy?.sort((a, b) => a - b);
  if (legacy || (!zoo.park && zoo.habitats.length > 0)) gate = migrateHabitats(city, zoo, legacy ?? [], gate);
  zoo.gate = gate;
  if (gate >= 0 && !zoo.park) zoo.park = freshPark();
  // Animals of removed habitats wait (cell −1) and move into the first fitting habitat with room.
  for (const animal of zoo.animals) {
    const home = animal.cell >= 0 ? habitatAt(zoo, animal.cell) : null;
    const info = speciesInfo(animal.species);
    if (home && info && home.type === info.habitat) continue;
    animal.cell = -1;
    if (!info) continue;
    const target = zoo.habitats.find((habitat) => habitat.type === info.habitat && spaceUsed(zoo, habitat.cell) + info.space <= HABITAT_SPACE && !clashWith(zoo, habitat.cell, info.id));
    if (target) animal.cell = target.cell;
  }
}

/** Habitat slots for migrated habitats: both sides of the main path, then along a cross path. */
const SLOTS: { anchor: number; path: number[] }[] = (() => {
  const out: { anchor: number; path: number[] }[] = [];
  const mid = PARK_SIZE >> 1;
  const spine = (top: number) => Array.from({ length: PARK_SIZE - 1 - top }, (_, k) => parkIndex(mid, top + k));
  for (let row = 0; row < 6; row += 1) {
    const y = PARK_SIZE - 7 - row * 6;
    out.push({ anchor: parkIndex(mid - 5, y), path: spine(y) }, { anchor: parkIndex(mid + 1, y), path: spine(y) });
  }
  for (const dx of [-6, 1, -12, 7, -18, 13]) {
    const x = mid + dx;
    const cross: number[] = [];
    for (let cx = Math.min(x, mid); cx <= Math.max(x + HABITAT_TILES - 1, mid); cx += 1) cross.push(parkIndex(cx, 12));
    out.push({ anchor: parkIndex(x, 7), path: [...spine(12), ...cross] });
  }
  return out;
})();

/** Put a habitat into the first free slot and lay the path to it. Returns the anchor or −1. */
function autoSlot(zoo: ZooState): number {
  const park = zoo.park!;
  const grid = occupancy(park, zoo.habitats, parkRides(zoo));
  for (const slot of SLOTS) {
    if (!habitatTiles(slot.anchor).every((tile) => grid[tile] === TILE.grass)) continue;
    const changes = new Map<number, number>();
    for (const tile of slot.path) if (grid[tile] === TILE.grass) changes.set(tile, TILE.path);
    writeTiles(park, changes);
    return slot.anchor;
  }
  return -1;
}

function migrateHabitats(city: CityState, zoo: ZooState, legacy: number[], gate: number): number {
  const fresh = !zoo.park;
  if (!zoo.park) zoo.park = freshPark();
  const old = fresh ? zoo.habitats : [];
  if (fresh) zoo.habitats = [];
  const byCell = new Map(old.map((habitat) => [habitat.cell, habitat]));
  const types = new Map<number, HabitatType>();
  for (const habitat of old) types.set(habitat.cell, habitat.type);
  for (const index of legacy) if (!types.has(index)) types.set(index, LEGACY_KINDS[city.services[index]]);
  if (gate < 0 && legacy.length > 0) {
    gate = legacy[0];
    city.services[gate] = TIERPARK_KIND;
  }
  for (const index of legacy) if (index !== gate) city.services[index] = 0;
  const remap = new Map<number, number>();
  for (const cell of [...types.keys()].sort((a, b) => a - b)) {
    const anchor = autoSlot(zoo);
    if (anchor < 0) continue;
    const habitat = byCell.get(cell) ?? starterHabitat(zoo, anchor, types.get(cell)!);
    habitat.cell = anchor;
    zoo.habitats.push(habitat);
    remap.set(cell, anchor);
  }
  if (fresh) {
    for (const animal of zoo.animals) animal.cell = remap.get(animal.cell) ?? -1;
    // A welcome gift: stands, a bench and a bin at the gate so visitors come right away.
    if (remap.size > 0) {
      const mid = PARK_SIZE >> 1;
      const gift = new Map<number, number>([
        [parkIndex(mid + 1, PARK_SIZE - 2), TILE.food],
        [parkIndex(mid - 1, PARK_SIZE - 2), TILE.drink],
        [parkIndex(mid + 1, PARK_SIZE - 1), TILE.bench],
        [parkIndex(mid - 1, PARK_SIZE - 1), TILE.bin],
      ]);
      const grid = occupancy(zoo.park, zoo.habitats, parkRides(zoo));
      for (const [tile] of gift) if (grid[tile] !== TILE.grass) gift.delete(tile);
      writeTiles(zoo.park, gift);
    }
  }
  city.revision += 1;
  return gate;
}

function starterHabitat(zoo: ZooState, cell: number, type: HabitatType): Habitat {
  // A new habitat comes with one bowl and one trough, so it works right away.
  const items: HabitatItem[] = [
    { id: zoo.itemSeq++, kind: "food", x: 2, y: 5, fill: 100 },
    { id: zoo.itemSeq++, kind: "water", x: 5, y: 5, fill: 100 },
  ];
  return { cell, type, items, keeper: false, fed: true, watered: true };
}

// ---------------------------------------------------------------- simulation

function speciesCount(zoo: ZooState, shown?: Set<number>): number {
  return new Set(zoo.animals.filter((animal) => animal.cell >= 0 && (!shown || shown.has(animal.cell))).map((animal) => animal.species)).size;
}

/** Visitor appeal: happy, healthy animals and many species draw people. */
export function zooAppeal(zoo: ZooState, shown?: Set<number>): number {
  let appeal = 0;
  for (const animal of zoo.animals) {
    if (animal.cell < 0 || (shown && !shown.has(animal.cell))) continue;
    const info = speciesInfo(animal.species);
    if (!info) continue;
    const mood = (animal.happy * 0.65 + animal.health * 0.35) / 100;
    appeal += info.appeal * (0.25 + mood);
  }
  return appeal * (1 + speciesCount(zoo, shown) * 0.12);
}

export const TICKET = 0.4;
/** Appeal per point of excitement of an open ride: a good coaster (6) draws like two or three happy animals. */
export const RIDE_APPEAL = 0.6;

/** Excitement of all open rides a path leads to. */
function openThrill(summary: ReturnType<typeof summarize>): number {
  return summary.rides.reduce((sum, ride) => sum + (ride.state === "open" ? ride.excitement : 0), 0);
}

/** Called every sim tick from stepProgress. */
export function stepZoo(city: CityState): void {
  stepTourism(city);
  const zoo = ensureZoo(city);
  if (!zoo) return;
  syncPark(city, zoo);
  if (city.tick % ZOO_EVERY !== 0) return;
  if (zoo.habitats.length === 0 && zoo.animals.length === 0 && parkRides(zoo).length === 0) {
    zoo.visitors = 0;
    zoo.income = 0;
    zoo.cost = 0;
    zoo.sales = 0;
    zoo.satisfaction = 0;
    return;
  }
  let cost = 0;
  for (const habitat of zoo.habitats) {
    const animals = animalsIn(zoo, habitat.cell);
    let eat = 0;
    for (const animal of animals) eat += (speciesInfo(animal.species)?.eat ?? 0.3) * (isAdult(animal, city.tick) ? 1 : 0.6);
    const drink = eat * 0.8;
    habitat.fed = drain(habitat, "food", eat) || animals.length === 0;
    habitat.watered = drain(habitat, "water", drink) || animals.length === 0;
    if (habitat.keeper) {
      cost += KEEPER_FEE;
      for (const item of habitat.items) {
        if ((item.kind === "food" || item.kind === "water") && (item.fill ?? 0) < 30) {
          const fee = item.kind === "food" ? REFILL_FOOD_COST : REFILL_WATER_COST;
          if (city.funds >= fee) {
            city.funds -= fee;
            item.fill = 100;
          }
        }
      }
    }
    const place = habitatComfort(zoo, habitat);
    for (const animal of animals) stepAnimal(city, zoo, animal, habitat, place);
    for (const animal of animals) cost += (speciesInfo(animal.species)?.eat ?? 0.3) * 0.6;
  }
  for (const animal of zoo.animals) {
    if (animal.cell >= 0) continue;
    // Waiting animals (no habitat): a little sad, but fed by the keepers.
    animal.happy = round1(Math.max(15, animal.happy - 0.2));
  }
  if (city.tick % BREED_EVERY === 0) stepBreeding(city, zoo);
  // Visitors only see habitats a path leads to, and only come while the Tierpark stands.
  const pop = populationHint(city);
  stepShows(city, zoo);
  const season = seasonOf(city).id;
  const first = parkReport(zoo, city.tick, season);
  if (first) {
    const note = stepMaintenance(
      zoo,
      {
        tick: city.tick,
        rand: (...parts) => zooRand(city, ...parts),
        distance: (id) => {
          const spot = first.summary.rides.find((ride) => ride.id === id);
          let best = -1;
          for (const tile of spot?.access ?? []) {
            const d = first.summary.dist[tile];
            if (d >= 0 && (best < 0 || d < best)) best = d;
          }
          return best;
        },
        pay: (amount) => {
          if (city.funds < amount) return false;
          city.funds -= amount;
          return true;
        },
      },
    );
    if (note) zoo.staffNote = { tick: city.tick, text: note };
  }
  const report = parkReport(zoo, city.tick, season);
  const thrill = report ? openThrill(report.summary) : 0;
  if (report && (report.count > 0 || thrill > 0)) {
    const shows = activeShows(zoo, city.tick);
    // Open rides draw people on their own (more for exciting ones), and a little more to the animals.
    const appeal = (zooAppeal(zoo, report.shown) * (1 + Math.min(0.35, thrill * 0.035)) * (1 + Math.min(2, shows) * SHOW.appeal) + thrill * RIDE_APPEAL) * report.economy.factor;
    const wet = climateAt(city.tick).weather === "rain" ? RAIN_VISIT_FACTOR : 1;
    zoo.visitors = Math.round(Math.min(appeal * 7, 25 + pop * 0.5) * report.economy.entry.factor * wet);
    stepLitter(city, zoo, report.summary);
    const now = parkReport(zoo, city.tick, season)!.economy;
    zoo.satisfaction = now.satisfaction;
    zoo.sales = now.sales;
    zoo.rideSales = now.rideSales;
    cost += now.upkeep;
    claimMilestones(city, zoo);
    for (const stat of now.rides) {
      const ride = zoo.coasters?.find((entry) => entry.id === stat.id) ?? zoo.flats?.find((entry) => entry.id === stat.id) ?? zoo.pitbikes?.find((entry) => entry.id === stat.id);
      if (!ride) continue;
      ride.riders = Math.round((ride.riders + stat.riders) * 100) / 100;
      ride.revenue = Math.round((ride.revenue + stat.revenue) * 100) / 100;
      if (stat.photoRevenue && !("start" in ride)) addPhotoSale(ride, stat.photos ?? 0, stat.photoRevenue);
    }
    // Show tips: the audience of a Schaufütterung drops a few coins.
    if (shows > 0) zoo.sales = Math.round((zoo.sales + Math.min(12, zoo.visitors * 0.2) * Math.min(2, shows)) * 10) / 10;
  } else {
    if (report) stepLitter(city, zoo, report.summary);
    zoo.visitors = 0;
    zoo.sales = 0;
    zoo.rideSales = 0;
    zoo.satisfaction = report ? 50 : 0;
    if (report) cost += parkReport(zoo, city.tick, season)!.economy.upkeep;
  }
  zoo.income = Math.round((zoo.visitors * (zoo.entry ?? ENTRY_DEFAULT) * (TICKET / ENTRY_DEFAULT) + zoo.sales + (zoo.rideSales ?? 0)) * 10) / 10;
  zoo.cost = Math.round(cost * 10) / 10;
  zoo.earned = Math.round(zoo.earned + zoo.income);
}

/** How many Schaufütterungen are running at this tick. */
export function activeShows(zoo: ZooState, tick: number): number {
  let n = 0;
  for (const habitat of zoo.habitats) if (typeof habitat.show === "number" && habitat.show > tick) n += 1;
  return n;
}

/** Animals at a running show are fed and cheered up a little every step; finished shows are cleared. */
function stepShows(city: CityState, zoo: ZooState): void {
  for (const habitat of zoo.habitats) {
    if (typeof habitat.show !== "number") continue;
    if (habitat.show <= city.tick) {
      delete habitat.show;
      continue;
    }
    for (const animal of animalsIn(zoo, habitat.cell)) animal.happy = round1(Math.min(100, animal.happy + 0.5));
  }
}

export const litterTotal = (zoo: ZooState): number => Object.values(zoo.litter ?? {}).reduce((sum, amount) => sum + amount, 0);

/** Small deterministic hash (litter spots must be the same on every machine). */
function litterHash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** Janitors sweep the fullest tiles first (amount, then tile): the view uses the same order for who walks where. */
export function litterTargets(litter: Record<number, number> | undefined): number[] {
  return Object.entries(litter ?? {}).map(([tile, amount]) => ({ tile: Number(tile), amount })).sort((a, b) => b.amount - a.amount || a.tile - b.tile).map((entry) => entry.tile);
}

/**
 * Litter and staff per zoo step: visitors who find no bin drop litter on the paths (more near stands),
 * every janitor sweeps one piece from one of the dirtiest tiles. Lost paths take their litter and acts with them.
 */
function stepLitter(city: CityState, zoo: ZooState, summary: ReturnType<typeof summarize>): void {
  const onPath = (tile: number) => summary.dist[tile] >= 0 && summary.grid[tile] === TILE.path;
  if (zoo.litter) {
    for (const key of Object.keys(zoo.litter)) if (!onPath(Number(key))) delete zoo.litter[Number(key)];
    if (Object.keys(zoo.litter).length === 0) delete zoo.litter;
  }
  if (zoo.acts) {
    zoo.acts = zoo.acts.filter((act) => onPath(act.tile));
    if (zoo.acts.length === 0) delete zoo.acts;
  }
  stepStaff(city, zoo);
  if (zoo.litter) {
    const crew = listStaff(zoo, city.tick).filter((entry) => entry.role === "janitor");
    const targets = litterTargets(zoo.litter);
    let cursor = 0;
    for (const janitor of crew) {
      let n = janitorSweepCount(janitor, city.tick, janitor.index + 11);
      while (n > 0 && cursor < targets.length) {
        const tile = targets[cursor];
        if (!zoo.litter[tile]) { cursor += 1; continue; }
        zoo.litter[tile] -= 1;
        n -= 1;
        if (zoo.litter[tile] <= 0) {
          delete zoo.litter[tile];
          cursor += 1;
        }
      }
    }
    if (Object.keys(zoo.litter).length === 0) delete zoo.litter;
  }
  if (zoo.visitors <= 0) return;
  const paths: number[] = [];
  for (let tile = 0; tile < PARK_TILES; tile += 1) if (onPath(tile)) paths.push(tile);
  if (paths.length === 0) return;
  const binShare = Math.min(1, ((summary.spots.bin?.length ?? 0) * VISITORS_PER_BIN) / zoo.visitors);
  const expected = zoo.visitors * LITTER_RATE * (1 - 0.9 * binShare);
  const count = Math.floor(expected) + (litterHash(city.tick, 7) % 1000 < (expected % 1) * 1000 ? 1 : 0);
  if (count <= 0) return;
  // Hot spots: path tiles within two tiles of a stand (that is where the wrappers come from).
  const stands = STANDS.flatMap((kind) => summary.spots[kind].map((spot) => spot.tile));
  const hot = paths.filter((tile) => {
    const a = { x: tile % PARK_SIZE, y: Math.floor(tile / PARK_SIZE) };
    return stands.some((stand) => Math.max(Math.abs(a.x - (stand % PARK_SIZE)), Math.abs(a.y - Math.floor(stand / PARK_SIZE))) <= 2);
  });
  const litter = (zoo.litter ??= {});
  for (let k = 0; k < count; k += 1) {
    const pool = hot.length > 0 && litterHash(city.tick, k * 2 + 1) % 100 < 60 ? hot : paths;
    const tile = pool[litterHash(city.tick, k * 2 + 2) % pool.length];
    litter[tile] = Math.min(LITTER_MAX, (litter[tile] ?? 0) + 1);
  }
}

/** The star rating's inputs, read from the park report (the same numbers the views show). */
export function starInput(zoo: ZooState, report: NonNullable<ReturnType<typeof parkReport>>): StarInput {
  return {
    satisfaction: zoo.satisfaction,
    visitors: zoo.visitors,
    animals: zoo.animals.filter((animal) => report.shown.has(animal.cell)).map((animal) => ({ happy: animal.happy, health: animal.health, species: animal.species })),
    rides: report.summary.rides.filter((ride) => ride.state === "open").map((ride) => ({ excitement: ride.excitement })),
    bins: report.summary.spots.bin?.length ?? 0,
    toilets: report.summary.spots.toilet?.length ?? 0,
    litter: litterShare(litterTotal(zoo), report.summary.paths),
    janitors: zoo.janitors ?? 0,
  };
}

/** Park rating (stars) and the inputs it came from. Null without a Tierpark. */
export function parkRating(zoo: ZooState, tick = 0): { stars: StarReport; input: StarInput } | null {
  const report = parkReport(zoo, tick);
  if (!report) return null;
  const input = starInput(zoo, report);
  return { stars: parkStars(input), input };
}

/** Pay out park milestones that were reached (server/sim side; the money goes to the city funds). */
function claimMilestones(city: CityState, zoo: ZooState): void {
  const rating = parkRating(zoo);
  if (!rating) return;
  const fresh = freshMilestones((zoo.milestones ?? 0) & MILESTONE_MASK, rating.input, rating.stars);
  if (fresh.bits === 0) return;
  zoo.milestones = ((zoo.milestones ?? 0) | fresh.bits) & MILESTONE_MASK;
  city.funds = Math.min(50_000_000, city.funds + fresh.pay);
}

/**
 * The park's economy right now (satisfaction, stand and ride sales per stand/ride) – the zoo step
 * uses it, and the views show the same numbers. Null without a Tierpark.
 */


function janitorMeta(zoo: ZooState): { wage: number[]; skill: number[]; train: number[] } {
  const n = zoo.janitorNames?.length ?? 0;
  const fill = (raw: number[] | undefined, fallback: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < n; i += 1) {
      const value = raw?.[i];
      out.push(typeof value === "number" && Number.isFinite(value) ? value : fallback);
    }
    return out;
  };
  return { wage: fill(zoo.janitorWage, JANITOR.upkeep), skill: fill(zoo.janitorSkill, 0), train: fill(zoo.janitorTrain, 0) };
}

function writeJanitorMeta(zoo: ZooState, wage: number[], skill: number[], train: number[]): void {
  const n = zoo.janitorNames?.length ?? 0;
  if (n <= 0) {
    delete zoo.janitorWage;
    delete zoo.janitorSkill;
    delete zoo.janitorTrain;
    return;
  }
  const cut = <T,>(arr: T[]) => arr.slice(0, n);
  const w = cut(wage).map((value) => wageOf("janitor", value as number));
  const s = cut(skill).map((value) => skillOf(value as number));
  const u = cut(train).map((value) => (typeof value === "number" && value > 0 ? Math.round(value) : 0));
  if (w.some((value) => value !== JANITOR.upkeep)) zoo.janitorWage = w;
  else delete zoo.janitorWage;
  if (s.some((value) => value > 0)) zoo.janitorSkill = s;
  else delete zoo.janitorSkill;
  if (u.some((value) => value > 0)) zoo.janitorTrain = u;
  else delete zoo.janitorTrain;
}

function findStaff(zoo: ZooState, role: StaffRole, name: string): { role: StaffRole; index: number } | null {
  if (role === "janitor") {
    const index = (zoo.janitorNames ?? []).findIndex((entry) => entry === name);
    return index >= 0 ? { role, index } : null;
  }
  const index = (zoo.acts ?? []).findIndex((act) => act.kind === role && act.name === name);
  return index >= 0 ? { role, index } : null;
}

function fireStaffAt(zoo: ZooState, role: StaffRole, index: number): boolean {
  if (role === "janitor") {
    const names = zoo.janitorNames ?? [];
    if (index < 0 || index >= names.length) return false;
    const meta = janitorMeta(zoo);
    names.splice(index, 1);
    meta.wage.splice(index, 1);
    meta.skill.splice(index, 1);
    meta.train.splice(index, 1);
    const now = names.length;
    if (now <= 0) {
      delete zoo.janitors;
      delete zoo.janitorNames;
    } else {
      zoo.janitors = now;
      zoo.janitorNames = names;
    }
    writeJanitorMeta(zoo, meta.wage, meta.skill, meta.train);
    return true;
  }
  const acts = zoo.acts ?? [];
  if (index < 0 || index >= acts.length) return false;
  acts.splice(index, 1);
  if (acts.length === 0) delete zoo.acts;
  else zoo.acts = acts;
  return true;
}

function dismissStaff(city: CityState, zoo: ZooState, role: StaffRole, index: number): boolean {
  const name = role === "janitor" ? (zoo.janitorNames ?? [])[index] : (zoo.acts ?? [])[index]?.name;
  if (!fireStaffAt(zoo, role, index)) return false;
  if (name) returnToReserve(city, role, name);
  return true;
}

function stepStaff(city: CityState, zoo: ZooState): void {
  const names = zoo.janitorNames ?? [];
  if (names.length > 0) {
    const meta = janitorMeta(zoo);
    for (let i = 0; i < names.length; i += 1) {
      if (meta.train[i] > 0 && city.tick >= meta.train[i]) {
        meta.skill[i] = Math.min(SKILL_MAX, skillOf(meta.skill[i]) + 1);
        meta.train[i] = 0;
      }
    }
    writeJanitorMeta(zoo, meta.wage, meta.skill, meta.train);
  }
  for (const act of zoo.acts ?? []) {
    if (isTraining(act.trainUntil, city.tick - 1) && !isTraining(act.trainUntil, city.tick) || (act.trainUntil && city.tick >= act.trainUntil)) {
      if (act.trainUntil && city.tick >= act.trainUntil) {
        act.skill = Math.min(SKILL_MAX, skillOf(act.skill) + 1);
        delete act.trainUntil;
        if (!act.skill) delete act.skill;
      }
    }
  }
  // Resignations: at most one person per park day, only below the default wage.
  const crew = listStaff(zoo, city.tick);
  for (const entry of crew) {
    const chance = quitChance(entry);
    if (chance <= 0) continue;
    const salt = entry.index * 17 + (entry.role === "janitor" ? 3 : 9);
    if ((city.tick + salt) % DAY_TICKS >= 4) continue;
    if (zooRand(city, 91, salt, Math.floor(city.tick / DAY_TICKS)) >= chance) continue;
    dismissStaff(city, zoo, entry.role, entry.index);
    zoo.staffNote = { tick: city.tick, text: `${entry.label} hat gekündigt.` };
    break;
  }
}

function staffForReport(zoo: ZooState, tick: number): {
  litter: number;
  janitors: number;
  janitorWages?: number[];
  acts: { tile: number; kind: ActKind; wage?: number; mood?: number; away?: boolean }[];
  mechanics: number;
  shows: number;
} {
  const crew = listStaff(zoo, tick);
  const janitors = crew.filter((entry) => entry.role === "janitor");
  const acts = crew.filter((entry) => entry.role !== "janitor");
  const paths = zoo.park ? summarize(zoo.park, zoo.habitats, parkRides(zoo)).paths : 0;
  return {
    litter: litterShare(litterTotal(zoo), paths),
    janitors: janitors.length,
    mechanics: Math.min(MECH.max, zoo.mechanics?.length ?? 0),
    shows: activeShows(zoo, tick),
    janitorWages: janitors.length ? janitors.map((entry) => entry.wage) : undefined,
    acts: acts.map((entry) => {
      const kind = entry.role as ActKind;
      const mood = ACT_INFO[kind].mood * moodFactor(entry);
      return { tile: entry.tile ?? -1, kind, wage: entry.wage, mood, away: entry.training };
    }),
  };
}

export function parkReport(zoo: ZooState, tick = 0, season?: SeasonId): { economy: ParkEconomy; summary: ReturnType<typeof summarize>; shown: Set<number>; count: number } | null {
  if (!zoo.park || zoo.gate < 0) return null;
  const summary = summarize(zoo.park, zoo.habitats, parkRides(zoo));
  const shown = new Set(summary.habitats.map((spot) => spot.tile));
  let mood = 0;
  let count = 0;
  for (const animal of zoo.animals) {
    if (!shown.has(animal.cell)) continue;
    mood += animal.happy;
    count += 1;
  }
  const staff = staffForReport(zoo, tick);
  const climate = climateAt(tick, season);
  // Without animals the crowd still comes for open rides; their mood is neutral then.
  const crowd = count > 0 || openThrill(summary) > 0 ? zoo.visitors : 0;
  const economy = parkEconomy(summary, crowd, count > 0 ? mood / count : 50, count > 0 ? speciesCount(zoo, shown) : 0, zoo.prices, zoo.entry, staff, climate);
  return { economy, summary, shown, count };
}

function populationHint(city: CityState): number {
  let pop = 0;
  for (let index = 0; index < city.levels.length; index += 1) if (city.zones[index] === 1) pop += city.levels[index] * 4;
  return pop;
}

function drain(habitat: Habitat, kind: "food" | "water", amount: number): boolean {
  const bowls = habitat.items.filter((item) => item.kind === kind);
  const total = bowls.reduce((sum, item) => sum + (item.fill ?? 0), 0);
  if (bowls.length === 0 || total <= 0) return false;
  let left = amount;
  for (const bowl of [...bowls].sort((a, b) => (b.fill ?? 0) - (a.fill ?? 0))) {
    if (left <= 0) break;
    const take = Math.min(bowl.fill ?? 0, left);
    bowl.fill = round1((bowl.fill ?? 0) - take);
    left -= take;
  }
  return true;
}

export interface HabitatComfort {
  shelter: boolean;
  toy: boolean;
  /** Decoration that counts, at most DECOR_MAX. */
  decor: number;
  crowded: boolean;
}
export const DECOR_MAX = 3;

/** What a habitat offers its animals; the rules and the habitat panel read the same values. */
export function habitatComfort(zoo: ZooState, habitat: Habitat): HabitatComfort {
  return {
    shelter: habitat.items.some((item) => item.kind === "shelter"),
    toy: habitat.items.some((item) => item.kind === "toy"),
    decor: Math.min(DECOR_MAX, habitat.items.filter((item) => DECOR_ITEMS.includes(item.kind)).length),
    crowded: spaceUsed(zoo, habitat.cell) > HABITAT_SPACE,
  };
}

/** Price to fill every bowl and trough of a habitat (0 = nothing to fill). */
export function refillCost(habitat: Habitat): number {
  let cost = 0;
  for (const item of habitat.items) {
    if ((item.kind !== "food" && item.kind !== "water") || (item.fill ?? 0) >= 99) continue;
    cost += item.kind === "food" ? REFILL_FOOD_COST : REFILL_WATER_COST;
  }
  return cost;
}

function stepAnimal(
  city: CityState,
  zoo: ZooState,
  animal: Animal,
  habitat: Habitat,
  place: HabitatComfort,
): void {
  const ok = habitat.fed && habitat.watered;
  const young = !isAdult(animal, city.tick);
  const robust = animal.genes.robust;
  if (ok) animal.health += 0.45 * (0.6 + 0.8 * robust);
  else animal.health -= 0.6 * (1.4 - robust) * (young ? 1.5 : 1);
  animal.health = round1(clamp(animal.health, 5, 100));
  const calm = 50 + animal.genes.temper * 20 + (place.shelter ? 8 : 0);
  if (ok && animal.trust < calm) animal.trust += 0.12;
  if (!ok) animal.trust -= 0.1;
  animal.trust = round1(clamp(animal.trust, 0, 100));
  let target = 22 + (habitat.fed ? 16 : 0) + (habitat.watered ? 10 : 0) + (place.shelter ? 14 : 0) + (place.toy ? 10 : 0) + place.decor * 5 + animal.trust * 0.12;
  if (place.crowded) target -= 20;
  if (animal.health < 40) target -= 15;
  animal.happy = round1(clamp(animal.happy + (target - animal.happy) * 0.06, 0, 100));
  if ((animal.origin === "circus" || animal.origin === "rescue") && !animal.nursed && animal.health >= 90 && animal.trust >= 65) {
    animal.nursed = true;
    zoo.nursed += 1;
  }
  if (animal.pregnantUntil && city.tick >= animal.pregnantUntil) giveBirth(city, zoo, animal);
}

/** Two healthy, happy, trusting adults of one species with room → chance of offspring. */
export function canBreed(city: CityState, zoo: ZooState, mother: Animal, father: Animal): boolean {
  if (mother.species !== father.species || mother.cell !== father.cell || mother.cell < 0) return false;
  if (mother.sex !== "w" || father.sex !== "m") return false;
  if (mother.pregnantUntil) return false;
  const shared = (a?: number, b?: number) => a !== undefined && a === b;
  if (shared(mother.mother, father.mother) || shared(mother.father, father.father)) return false;
  if (mother.father === father.id || father.mother === mother.id) return false;
  for (const animal of [mother, father]) {
    if (!isAdult(animal, city.tick)) return false;
    if (animal.health < 70 || animal.happy < 60 || animal.trust < 45) return false;
  }
  const info = speciesInfo(mother.species);
  if (!info) return false;
  return spaceUsed(zoo, mother.cell) + info.space <= HABITAT_SPACE;
}

function stepBreeding(city: CityState, zoo: ZooState): void {
  if (zoo.animals.length >= MAX_ANIMALS) return;
  for (const mother of zoo.animals) {
    if (mother.sex !== "w" || mother.pregnantUntil) continue;
    const father = zoo.animals.find((other) => canBreed(city, zoo, mother, other));
    if (!father) continue;
    if (zooRand(city, city.tick, mother.id, father.id, 11) >= BREED_CHANCE) continue;
    const info = speciesInfo(mother.species);
    mother.pregnantUntil = city.tick + (info?.gestation ?? 240);
    mother.mate = father.id;
  }
}

function giveBirth(city: CityState, zoo: ZooState, mother: Animal): void {
  const info = speciesInfo(mother.species);
  const father = zoo.animals.find((animal) => animal.id === mother.mate) ?? null;
  if (!info || zoo.animals.length >= MAX_ANIMALS || spaceUsed(zoo, mother.cell) + info.space > HABITAT_SPACE) {
    // No room: the birth waits (the bar in the panel says why).
    mother.pregnantUntil = city.tick + 40;
    return;
  }
  const id = zoo.seq++;
  const fatherGenes = father?.genes ?? mother.genes;
  const parents = [mother.name, father?.name ?? ""].filter(Boolean);
  const family = father ? `${father.name}-&-${mother.name}` : `${mother.name}`;
  const childSex: "m" | "w" = zooRand(city, id, 3) < 0.5 ? "w" : "m";
  const child: Animal = {
    id,
    name: randomName(city, id * 7 + city.tick, parents, childSex),
    species: mother.species,
    cell: mother.cell,
    sex: childSex,
    born: city.tick,
    health: 80,
    trust: round1(clamp(((mother.trust + (father?.trust ?? mother.trust)) / 2) * 0.8, 20, 90)),
    happy: 70,
    genes: inheritGenes(city, mother.genes, fatherGenes, id * 131 + city.tick),
    origin: "born",
    story: 0,
    mother: mother.id,
    ...(father ? { father: father.id } : {}),
    family,
    lineage: mother.lineage ?? father?.lineage ?? family,
    gen: Math.max(mother.gen, father?.gen ?? 0) + 1,
  };
  zoo.animals.push(child);
  delete mother.pregnantUntil;
  delete mother.mate;
  zoo.born += 1;
  zoo.lastBirth = { tick: city.tick, id };
  const p = city.progress;
  if (p) p.last = { tick: city.tick, kind: "zoo", title: `Nachwuchs: ${child.name}`, text: `${info.name}-Baby aus der ${family}-Familie.`, pay: 0 };
}

/** Homes near a habitat with animals get a little happier (moodBonus). */
export function zooMood(city: CityState, homeX: number, homeY: number, width: number): number {
  const zoo = zooOf(city);
  if (!zoo || zoo.animals.length === 0) return 0;
  const appeal = zoo.visitors;
  if (appeal <= 0 || zoo.gate < 0) return 0;
  const hx = zoo.gate % width;
  const hy = Math.floor(zoo.gate / width);
  if (Math.max(Math.abs(hx - homeX), Math.abs(hy - homeY)) <= 10) return Math.min(0.08, 0.02 + appeal * 0.0006);
  return 0;
}

// ---------------------------------------------------------------- commands

export type CareAct = "pet" | "play" | "feed" | "vet";

export type ZooOp =
  | { op: "buy"; cell: number; species: string; origin: Exclude<OriginId, "born"> }
  | { op: "place"; cell: number; item: ItemKind; x: number; y: number; rot?: number }
  | { op: "take"; cell: number; item: number }
  | { op: "refill"; cell: number }
  | { op: "keeper"; cell: number; on: boolean }
  | { op: "care"; animal: number; act: CareAct }
  | { op: "rename"; animal: number; name: string }
  | { op: "release"; animal: number }
  /** Tierpark: build paths, stands, decor, a habitat (cells[0] = top-left tile) or move the entrance. */
  | { op: "pbuild"; kind: ParkBuild; cells: number[]; rot?: number }
  /** 0.138: turn the building (stand, bench, toilet …) or flat ride on a park tile to face rot (0–3). */
  | { op: "prot"; tile: number; rot: number }
  /** 0.139: move a stand / bench / decoration or a flat ride (from = any of its tiles) — free, keeps its state. */
  | { op: "pmove"; from: number; to: number; rot?: number }
  /** Tierpark: remove whatever stands on these tiles (not the entrance). */
  | { op: "pclear"; cells: number[] }
  /** Tierpark: take the lanterns away that stand on or beside these tiles by themselves, `on` puts them back. */
  | { op: "plamp"; cells: number[]; on?: boolean }
  /** Roller coaster: new station (3 tiles from `tile` in `dir`), pieces, undo, auto-close, delete. */
  | { op: "cstation"; tile: number; dir: number; kind?: CoasterKind }
  | { op: "fplace"; kind: FlatKind; tile: number; rot?: number }
  /** Roller coaster: a ready-made layout (Blueprint id) with its station on `tile`, facing `dir`. */
  | { op: "cblueprint"; bp: string; tile: number; dir: number }
  | { op: "cpiece"; coaster: number; piece: PieceKind }
  | { op: "cundo"; coaster: number }
  | { op: "cclose"; coaster: number }
  | { op: "cdelete"; coaster: number }
  /** 0.203: 85cc Pitbike motocross track ops. */
  | { op: "pbstart"; tile: number; dir: number }
  | { op: "pbblueprint"; bp: string; tile: number; dir: number }
  | { op: "pbpiece"; track: number; piece: PitbikePieceKind }
  | { op: "pbundo"; track: number }
  | { op: "pbclose"; track: number }
  | { op: "pbstate"; track: number; state: RideState }
  | { op: "pbprice"; track: number; price: number }
  | { op: "pbname"; track: number; name: string }
  | { op: "pbdelete"; track: number }
  | { op: "cstate"; coaster: number; state: RideState }
  | { op: "cprice"; coaster: number; price: number }
  /** Price of the stand on a park tile. */
  | { op: "sprice"; tile: number; price: number }
  /** Queue line of a coaster: tiles (head at the station), none = build one automatically, [] = remove. */
  | { op: "cqueue"; coaster: number; tiles?: number[] }
  /** Entrance price of the Tierpark. */
  | { op: "eprice"; price: number }
  /** Paint shop: colours (palette indices), cars in the train, name of a coaster. Only what is given changes. */
  | { op: "cstyle"; coaster: number; rail?: number; support?: number; train?: number; cars?: number; name?: string }
  /** Hire (or let go) a janitor. */
  | { op: "janitor"; hire: boolean }
  /** Hire an entertainer on a path tile, or let one go. */
  | { op: "act"; tile: number; kind: ActKind }
  | { op: "actfire"; tile: number }
  /** Change one person's wage (per zoo step, snapped to the role's steps). */
  | { op: "swage"; role: StaffRole; name: string; wage: number }
  /** Send one person to training (costs park money, they are away for a park day). */
  | { op: "strain"; role: StaffRole; name: string }
  /** Fire one person by name (the hire-tab janitor fire stays last-in, first-out). */
  | { op: "sfire"; role: StaffRole; name: string }
  /** Start or cancel a city job posting when the reserve for this role is empty. */
  | { op: "spost"; role: "janitor" | "artist" | "mascot" | "ranger" }
  | { op: "spostcancel"; role: "janitor" | "artist" | "mascot" | "ranger" }
  /** Hire a mechanic (Mechaniker), or let one go by first name (default: the last hired). */
  | { op: "mech"; hire: boolean; name?: string }
  /** Inspection interval of a ride: index into INSPECT_TICKS (0 = never). */
  | { op: "cinspect"; coaster: number; level: number }
  /** Fotopunkt of a ride: build one (at = track piece), move it, set the photo price, or remove it. */
  | { op: "cphoto"; coaster: number; at?: number; price?: number; remove?: boolean }
  /** Schaufütterung at a habitat. */
  | { op: "show"; cell: number };

export type ParkBuild = ParkObject | HabitatType;
export const MAX_PARK_CELLS = 400;

/**
 * Who may move in: predators live only with their own species, and no other species joins a predator
 * (the polar bear would eat the penguins). Returns the blocking species or null.
 */
export function clashWith(zoo: ZooState, cell: number, species: string): SpeciesInfo | null {
  const info = speciesInfo(species);
  if (!info) return null;
  for (const other of animalsIn(zoo, cell)) {
    if (other.species === species) continue;
    const otherInfo = speciesInfo(other.species);
    if (otherInfo && (info.predator || otherInfo.predator)) return otherInfo;
  }
  return null;
}

export function priceOf(species: SpeciesInfo, origin: OriginId): number {
  return Math.round((species.price * ORIGIN_INFO[origin].price) / 10) * 10;
}

const fail = (reason: string): ApplyResult => ({ ok: false, reason, spent: 0, applied: [], rejected: [] });
const done = (spent = 0): ApplyResult => ({ ok: true, spent, applied: [], rejected: [] });

export function applyZoo(city: CityState, op: ZooOp): ApplyResult {
  if (city.progress?.off) return fail("zoo_off");
  const zoo = ensureZoo(city);
  if (!zoo) return fail("zoo_off");
  syncPark(city, zoo);
  if (op.op === "plamp") {
    const park = zoo.park;
    if (!park || zoo.gate < 0) return fail("park_none");
    const bare = new Set(park.bare ?? []);
    const before = bare.size;
    for (const tile of op.cells) if (op.on) bare.delete(tile); else bare.add(tile);
    if (bare.size === before) return fail("park_nothing");
    if (bare.size > 0) park.bare = [...bare];
    else delete park.bare;
    return done();
  }
  if (op.op === "pbuild" || op.op === "pclear" || op.op === "prot" || op.op === "pmove") {
    // Trees, flower beds and habitats beside a track count for its thrill: tested coasters are rated again
    const before = trackScenery(zoo);
    const result = applyPark(city, zoo, op);
    if (result.ok && before.size > 0) {
      for (const [coaster, scenery] of trackScenery(zoo)) {
        if (scenery === before.get(coaster)) continue;
        const stats = rateCoaster(coaster, scenery);
        if (stats) coaster.stats = stats;
      }
    }
    return result;
  }
  if (op.op === "mech") return applyMech(city, zoo, op);
  if (op.op === "cinspect" || op.op === "cphoto") return applyCare(city, zoo, op);
  if (op.op === "show") return applyShow(city, zoo, op);
  if (op.op === "janitor" || op.op === "act" || op.op === "actfire" || op.op === "swage" || op.op === "strain" || op.op === "sfire" || op.op === "spost" || op.op === "spostcancel") return applyStaff(city, zoo, op);
  if (op.op === "cstyle" || op.op === "cstation" || op.op === "fplace" || op.op === "cblueprint" || op.op === "cpiece" || op.op === "cundo" || op.op === "cclose" || op.op === "cdelete" || op.op === "cstate" || op.op === "cprice" || op.op === "sprice" || op.op === "cqueue" || op.op === "eprice" || op.op === "pbstart" || op.op === "pbblueprint" || op.op === "pbpiece" || op.op === "pbundo" || op.op === "pbclose" || op.op === "pbstate" || op.op === "pbprice" || op.op === "pbname" || op.op === "pbdelete") return applyRide(city, zoo, op);
  if (op.op === "care" || op.op === "rename" || op.op === "release") {
    const animal = zoo.animals.find((entry) => entry.id === op.animal);
    if (!animal) return fail("zoo_gone");
    if (op.op === "rename") {
      const name = cleanAnimalName(op.name);
      if (!name) return fail("zoo_name");
      animal.name = name;
      return done();
    }
    if (op.op === "release") {
      zoo.animals = zoo.animals.filter((entry) => entry.id !== animal.id);
      for (const other of zoo.animals) if (other.mate === animal.id) delete other.mate;
      return done();
    }
    return care(city, zoo, animal, op.act);
  }
  const habitat = habitatAt(zoo, op.cell);
  if (!habitat) return fail("zoo_no_habitat");
  if (op.op === "buy") {
    const info = speciesInfo(op.species);
    if (!info || !BUY_ORIGINS.includes(op.origin)) return fail("rejected");
    if (info.habitat !== habitat.type) return fail("zoo_wrong_habitat");
    if (clashWith(zoo, habitat.cell, info.id)) return fail("zoo_predator");
    if (zoo.animals.length >= MAX_ANIMALS) return fail("zoo_full");
    if (spaceUsed(zoo, habitat.cell) + info.space > HABITAT_SPACE) return fail("zoo_full");
    const price = priceOf(info, op.origin);
    if (city.funds < price) return fail("funds");
    city.funds -= price;
    const id = zoo.seq++;
    const origin = ORIGIN_INFO[op.origin];
    const roll = (n: number) => zooRand(city, id, n, 41);
    const genes = randomGenes(city, id * 17 + 5);
    if (op.origin === "rescue" || op.origin === "circus") genes.robust = round3(Math.max(0, genes.robust - 0.1));
    const sameSpecies = animalsIn(zoo, habitat.cell).filter((entry) => entry.species === info.id);
    // Second animal of a species gets the other sex, so a pair can have young.
    const sex: "m" | "w" = sameSpecies.length > 0 ? (sameSpecies.filter((entry) => entry.sex === "w").length <= sameSpecies.filter((entry) => entry.sex === "m").length ? "w" : "m") : roll(1) < 0.5 ? "w" : "m";
    zoo.animals.push({
      id,
      name: randomName(city, id * 13, zoo.animals.map((entry) => entry.name), sex),
      species: info.id,
      cell: habitat.cell,
      sex,
      // Bought animals arrive grown up.
      born: city.tick - info.grow - Math.floor(roll(2) * 300),
      health: round1(clamp(origin.health + (roll(3) - 0.5) * 10, 5, 100)),
      trust: round1(clamp(origin.trust + (roll(4) - 0.5) * 10, 0, 100)),
      happy: origin.happy,
      genes,
      origin: op.origin,
      story: Math.floor(roll(5) * 3),
      gen: 0,
    });
    zoo.bought += 1;
    return done(price);
  }
  if (op.op === "place") {
    if (!ITEM_KINDS.includes(op.item)) return fail("rejected");
    if (habitat.items.length >= MAX_ITEMS) return fail("zoo_items_full");
    if (!itemFits(habitat, op.item, op.x, op.y)) return fail("zoo_spot_taken");
    const cost = ITEM_INFO[op.item].cost;
    if (city.funds < cost) return fail("funds");
    city.funds -= cost;
    const rot = op.rot ? op.rot & 3 : 0;
    habitat.items.push({ id: zoo.itemSeq++, kind: op.item, x: op.x, y: op.y, ...(op.item === "food" || op.item === "water" ? { fill: 100 } : {}), ...(rot ? { rot } : {}) });
    return done(cost);
  }
  if (op.op === "take") {
    const before = habitat.items.length;
    habitat.items = habitat.items.filter((item) => item.id !== op.item);
    return before === habitat.items.length ? fail("zoo_gone") : done();
  }
  if (op.op === "refill") {
    const cost = refillCost(habitat);
    if (cost === 0) return fail("zoo_full_bowls");
    if (city.funds < cost) return fail("funds");
    city.funds -= cost;
    for (const item of habitat.items) if (item.kind === "food" || item.kind === "water") item.fill = 100;
    habitat.fed = true;
    habitat.watered = true;
    return done(cost);
  }
  habitat.keeper = op.on;
  return done();
}

/** Scenery beside every running coaster. */
function trackScenery(zoo: ZooState): Map<Coaster, number> {
  const out = new Map<Coaster, number>();
  const running = (zoo.coasters ?? []).filter((coaster) => coaster.stats && coaster.state !== "closed");
  if (!zoo.park || running.length === 0) return out;
  const grid = occupancy(zoo.park, zoo.habitats, parkRides(zoo));
  for (const coaster of running) out.set(coaster, sceneryNear(grid, coaster));
  return out;
}

function applyPark(city: CityState, zoo: ZooState, op: Extract<ZooOp, { op: "pbuild" | "pclear" | "prot" | "pmove" }>): ApplyResult {
  const park = zoo.park;
  if (!park || zoo.gate < 0) return fail("park_none");
  if (op.op === "pmove") {
    // 0.139: same rules as building new, minus the thing itself; free of charge, state (prices, ride
    // stats, staff) stays because the object keeps its id / tile-keyed data moves along.
    const rides = parkRides(zoo);
    const flat = flatAtTile(zoo.flats, op.from);
    if (flat) {
      const others = parkRides({ ...zoo, flats: (zoo.flats ?? []).filter((entry) => entry.id !== flat.id) });
      const grid = occupancy(park, zoo.habitats, others);
      const problem = flatProblem(grid, op.to);
      if (problem) return fail(problem);
      flat.tile = op.to;
      if (typeof op.rot === "number") flat.rot = op.rot;
      return done();
    }
    const code = tileAt(park, op.from);
    const kind = PARK_OBJECTS.find((entry) => PARK_INFO[entry].code === code && entry !== "path" && entry !== "entrance");
    if (!kind) return fail("park_move_none");
    if (op.to === op.from) {
      if (typeof op.rot === "number" && ROTATABLE.includes(kind)) (park.rot ??= {})[op.from] = op.rot;
      return done();
    }
    const grid = occupancy(park, zoo.habitats, rides);
    grid[op.from] = TILE.grass;
    if (!canBuildAt(park, grid, trackClearance(rides), op.to, kind)) return fail("park_blocked");
    const oldRot = park.rot?.[op.from];
    writeTiles(park, new Map([[op.from, TILE.grass], [op.to, code]]));
    dropRot(park, [op.from, op.to]);
    const rot = typeof op.rot === "number" ? op.rot : oldRot;
    if (ROTATABLE.includes(kind) && typeof rot === "number") (park.rot ??= {})[op.to] = rot;
    if (zoo.prices && op.from in zoo.prices) {
      zoo.prices[op.to] = zoo.prices[op.from]!;
      delete zoo.prices[op.from];
    }
    return done();
  }
  if (op.op === "prot") {
    const flat = flatAtTile(zoo.flats, op.tile);
    if (flat) {
      flat.rot = op.rot;
      return done();
    }
    if (!isRotatableCode(tileAt(park, op.tile))) return fail("park_rot_none");
    (park.rot ??= {})[op.tile] = op.rot;
    return done();
  }
  const rides = parkRides(zoo);
  const grid = occupancy(park, zoo.habitats, rides);
  if (op.op === "pclear") {
    const changes = new Map<number, number>();
    const gone = new Set<number>();
    const torn = new Set<number>();
    for (const tile of op.cells) {
      if (tile < 0 || tile >= PARK_TILES) continue;
      if (grid[tile] === TILE.coaster) {
        const coaster = coasterAtTile(zoo.coasters, tile);
        const flat = flatAtTile(zoo.flats, tile);
        if (coaster) torn.add(coaster.id);
        else if (flat) torn.add(flat.id);
      } else if (grid[tile] === TILE.habitat) {
        const habitat = habitatAtTile(zoo.habitats, tile);
        if (habitat) gone.add(habitat.cell);
      } else if (grid[tile] !== TILE.grass && grid[tile] !== TILE.entrance && grid[tile] !== TILE.board) changes.set(tile, TILE.grass);
    }
    if (changes.size === 0 && gone.size === 0 && torn.size === 0) return fail("park_nothing");
    writeTiles(park, changes);
    dropRot(park, changes.keys());
    for (const id of torn) { removeCoaster(city, zoo, id); removeFlat(city, zoo, id); }
    if (gone.size > 0) {
      zoo.habitats = zoo.habitats.filter((habitat) => !gone.has(habitat.cell));
      syncPark(city, zoo);
    }
    return done();
  }
  if (HABITAT_TYPES.includes(op.kind as HabitatType)) {
    const anchor = op.cells[0];
    if (!habitatFits(anchor)) return fail("park_blocked");
    if (!habitatTiles(anchor).every((tile) => grid[tile] === TILE.grass)) return fail("park_blocked");
    const cost = HABITAT_COST[op.kind] ?? 2000;
    if (city.funds < cost) return fail("funds");
    city.funds -= cost;
    zoo.habitats.push(starterHabitat(zoo, anchor, op.kind as HabitatType));
    syncPark(city, zoo);
    return done(cost);
  }
  const kind = op.kind as ParkObject;
  const info = PARK_INFO[kind];
  if (kind === "entrance") {
    const tile = op.cells[0];
    if (!isEdge(tile) || tile === park.entrance || (grid[tile] !== TILE.grass && grid[tile] !== TILE.path)) return fail("park_edge");
    if (city.funds < info.cost) return fail("funds");
    city.funds -= info.cost;
    writeTiles(park, new Map([[park.entrance, TILE.path], [tile, TILE.entrance]]));
    park.entrance = tile;
    return done(info.cost);
  }
  // 0.138: meadow under a high enough coaster track counts as free (RCT3-style).
  const clearance = trackClearance(rides);
  const cells = [...new Set(op.cells)].filter((tile) => canBuildAt(park, grid, clearance, tile, kind));
  if (cells.length === 0) return fail(op.cells.some((tile) => grid[tile] === TILE.coaster && tileAt(park, tile) === TILE.grass) ? "park_track_low" : "park_blocked");
  const cost = cells.length * info.cost;
  if (city.funds < cost) return fail("funds");
  city.funds -= cost;
  writeTiles(park, new Map(cells.map((tile) => [tile, info.code])));
  dropRot(park, cells);
  if (ROTATABLE.includes(kind) && typeof op.rot === "number") {
    const rot = (park.rot ??= {});
    for (const tile of cells) rot[tile] = op.rot;
  }
  return done(cost);
}

/** Forget the stored facing of tiles that were cleared or rebuilt. */
function dropRot(park: ParkState, tiles: Iterable<number>): void {
  if (park.bare) {
    const changed = new Set(tiles);
    tiles = changed;
    park.bare = park.bare.filter((tile) => !changed.has(tile));
    if (park.bare.length === 0) delete park.bare;
  }
  if (!park.rot) return;
  for (const tile of tiles) delete park.rot[tile];
  if (Object.keys(park.rot).length === 0) delete park.rot;
}

/** Park layout of habitats (for views): which tile code is where. */
export function parkGrid(zoo: ZooState): Uint8Array | null {
  return zoo.park ? occupancy(zoo.park, zoo.habitats, parkRides(zoo)) : null;
}

/** Half the build cost comes back when a coaster is torn down. */
function removeCoaster(city: CityState, zoo: ZooState, id: number): void {
  const coaster = zoo.coasters?.find((entry) => entry.id === id);
  if (!coaster) return;
  city.funds += Math.round(coasterCost(coaster) / 2);
  // 0.138.1: half the steel comes back too, so tearing down a test track doesn't strand the park.
  const steel = STATION_STEEL + coaster.pieces.reduce((sum, piece) => sum + pieceSteel(piece), 0);
  city.steel = (city.steel ?? 0) + Math.floor(steel / 2);
  zoo.coasters = zoo.coasters!.filter((entry) => entry.id !== id);
}

function removeFlat(city: CityState, zoo: ZooState, id: number): void {
  const flat = zoo.flats?.find((entry) => entry.id === id);
  if (!flat) return;
  city.funds += Math.round(FLAT_INFO[flat.kind].cost / 2);
  zoo.flats = zoo.flats!.filter((entry) => entry.id !== id);
}

function nextRideId(zoo: ZooState): number {
  const ids = [...(zoo.coasters ?? []).map((entry) => entry.id), ...(zoo.flats ?? []).map((entry) => entry.id)];
  zoo.coasterSeq = Math.max(zoo.coasterSeq ?? 1, ...ids.map((id) => id + 1), 1);
  return zoo.coasterSeq++;
}

/** A changed track needs a new test run. */
function retrack(coaster: Coaster): void {
  coaster.state = "closed";
  delete coaster.stats;
  // A Fotopunkt follows the end of a shortened track.
  if (coaster.photo) {
    if (coaster.pieces.length === 0) delete coaster.photo;
    else coaster.photo.at = Math.min(coaster.photo.at, coaster.pieces.length - 1);
  }
}

type RideOp = Extract<ZooOp, { op: "cstation" | "fplace" | "cblueprint" | "cpiece" | "cundo" | "cclose" | "cdelete" | "cstate" | "cprice" | "sprice" | "cqueue" | "eprice" | "cstyle" | "pbstart" | "pbblueprint" | "pbpiece" | "pbundo" | "pbclose" | "pbstate" | "pbprice" | "pbname" | "pbdelete" }>;

function applyStaff(city: CityState, zoo: ZooState, op: Extract<ZooOp, { op: "janitor" | "act" | "actfire" | "swage" | "strain" | "sfire" | "spost" | "spostcancel" }>): ApplyResult {
  if (op.op === "spost" || op.op === "spostcancel") {
    const result = op.op === "spost" ? startPosting(city, op.role) : cancelPosting(city, op.role);
    if (!result.ok) return fail(result.reason ?? "rejected");
    return done();
  }
  if (!zoo.park || zoo.gate < 0) return fail("park_none");
  if (op.op === "swage" || op.op === "strain" || op.op === "sfire") {
    const found = findStaff(zoo, op.role, op.name);
    if (!found) return fail("staff_none");
    if (op.op === "sfire") {
      dismissStaff(city, zoo, found.role, found.index);
      return done();
    }
    if (op.op === "swage") {
      const wage = wageOf(op.role, op.wage);
      if (found.role === "janitor") {
        const meta = janitorMeta(zoo);
        meta.wage[found.index] = wage;
        writeJanitorMeta(zoo, meta.wage, meta.skill, meta.train);
      } else {
        const act = zoo.acts![found.index];
        if (wage === ACT_INFO[act.kind].upkeep) delete act.wage;
        else act.wage = wage;
      }
      return done();
    }
    const crew = listStaff(zoo, city.tick);
    const entry = crew.find((row) => row.role === found.role && row.index === found.index);
    if (!entry) return fail("staff_none");
    if (entry.training) return fail("staff_busy");
    if (entry.skill >= SKILL_MAX) return fail("staff_trained");
    const cost = TRAIN_COST[entry.role];
    if (city.funds < cost) return fail("funds");
    city.funds -= cost;
    const until = city.tick + TRAIN_TICKS;
    if (found.role === "janitor") {
      const meta = janitorMeta(zoo);
      meta.train[found.index] = until;
      writeJanitorMeta(zoo, meta.wage, meta.skill, meta.train);
    } else {
      zoo.acts![found.index].trainUntil = until;
    }
    return done(cost);
  }
  if (op.op === "janitor") {
    const now = zoo.janitors ?? 0;
    const names = zoo.janitorNames ?? [];
    if (!op.hire) {
      if (now <= 0) return fail("janitor_none");
      dismissStaff(city, zoo, "janitor", names.length - 1);
      return done();
    }
    if (now >= JANITOR.max) return fail("janitor_max");
    const used = [...names, ...(zoo.acts ?? []).map((act) => act.name)];
    const taken = consumeReserveForHire(city, "janitor", used);
    if (!taken) return fail("no_reserve");
    const meta = janitorMeta(zoo);
    names.push(taken.name);
    meta.wage.push(JANITOR.upkeep);
    meta.skill.push(0);
    meta.train.push(0);
    zoo.janitors = now + 1;
    zoo.janitorNames = names;
    zoo.staffSeq = (zoo.staffSeq ?? used.length) + 1;
    writeJanitorMeta(zoo, meta.wage, meta.skill, meta.train);
    return done(0);
  }
  if (op.op === "actfire") {
    const at = (zoo.acts ?? []).findIndex((act) => act.tile === op.tile);
    if (at < 0) return fail("act_none");
    dismissStaff(city, zoo, zoo.acts![at].kind, at);
    return done();
  }
  const summary = summarize(zoo.park, zoo.habitats, parkRides(zoo));
  if (!(summary.dist[op.tile] >= 0) || summary.grid[op.tile] !== TILE.path) return fail("act_tile");
  if ((zoo.acts ?? []).some((act) => act.tile === op.tile)) return fail("act_tile");
  if ((zoo.acts ?? []).length >= MAX_ACTS) return fail("act_max");
  const used = [...(zoo.janitorNames ?? []), ...(zoo.acts ?? []).map((act) => act.name)];
  const taken = consumeReserveForHire(city, op.kind, used);
  if (!taken) return fail("no_reserve");
  (zoo.acts ??= []).push({ tile: op.tile, kind: op.kind, name: taken.name });
  zoo.staffSeq = (zoo.staffSeq ?? used.length) + 1;
  return done(0);
}


function placeFlat(city: CityState, zoo: ZooState, kind: FlatKind, tile: number, rot?: number): ApplyResult {
  const park = zoo.park;
  if (!park || zoo.gate < 0) return fail("park_none");
  const flats = (zoo.flats ??= []);
  if (flats.length >= MAX_FLATS) return fail("flat_max");
  const grid = occupancy(park, zoo.habitats, parkRides(zoo));
  const problem = flatProblem(grid, tile);
  if (problem) return fail(problem);
  const info = FLAT_INFO[kind];
  if (city.funds < info.cost) return fail("funds");
  city.funds -= info.cost;
  const ratings = rateFlat(kind, sceneryNearFlat(grid, tile), viewFromTower(zoo.habitats, tile));
  const names = new Set(flats.map((entry) => entry.name));
  let name = info.name;
  for (let k = 2; names.has(name); k += 1) name = `${info.name} ${k}`;
  const made: FlatRide = {
    id: nextRideId(zoo),
    kind,
    name,
    tile,
    state: "closed",
    price: info.price,
    riders: 0,
    revenue: 0,
    ...ratings,
    ...(typeof rot === "number" && rot > 0 ? { rot } : {}),
  };
  flats.push(made);
  let spent = info.cost;
  const queue = autoFlatQueue(park, zoo.habitats, parkRides(zoo), made);
  if (queue && city.funds >= queue.length * FLAT_QUEUE_COST) {
    made.queue = queue;
    city.funds -= queue.length * FLAT_QUEUE_COST;
    spent += queue.length * FLAT_QUEUE_COST;
  }
  return done(spent);
}

function applyFlatOp(city: CityState, zoo: ZooState, flat: FlatRide, op: Extract<ZooOp, { op: "cdelete" | "cprice" | "cstate" | "cqueue" | "cstyle" } | { op: string }>): ApplyResult {
  const park = zoo.park;
  if (!park) return fail("park_none");
  if (op.op === "cdelete") {
    removeFlat(city, zoo, flat.id);
    return done();
  }
  if (op.op === "cprice") {
    flat.price = op.price;
    return done();
  }
  if (op.op === "cstyle") {
    if (op.name === undefined) return done();
    const name = cleanFlatName(op.name, "");
    if (!name) return fail("coaster_name");
    flat.name = name;
    return done();
  }
  if (op.op === "cqueue") {
    const old = flat.queue ?? [];
    const rides = parkRides(zoo);
    const tiles = op.tiles ?? autoFlatQueue(park, zoo.habitats, rides, flat);
    if (!tiles) return fail("queue_none");
    const problem = flatQueueProblem(park, zoo.habitats, rides, flat, tiles);
    if (problem) return fail(problem);
    const cost = tiles.length * FLAT_QUEUE_COST;
    if (city.funds + old.length * FLAT_QUEUE_COST < cost) return fail("funds");
    city.funds += old.length * FLAT_QUEUE_COST - cost;
    if (tiles.length > 0) flat.queue = tiles;
    else delete flat.queue;
    return done(cost);
  }
  if (op.op === "cstate") {
    if (op.state === "closed") {
      flat.state = "closed";
      return done();
    }
    const grid = occupancy(park, zoo.habitats, parkRides(zoo));
    const ratings = rateFlat(flat.kind, sceneryNearFlat(grid, flat.tile), viewFromTower(zoo.habitats, flat.tile));
    flat.excitement = ratings.excitement;
    flat.intensity = ratings.intensity;
    flat.nausea = ratings.nausea;
    // Flats have no test track: "test" or "open" both open the ride.
    flat.state = "open";
    return done();
  }
  return fail("coaster_gone");
}

function applyMech(city: CityState, zoo: ZooState, op: Extract<ZooOp, { op: "mech" }>): ApplyResult {
  if (!zoo.park || zoo.gate < 0) return fail("park_none");
  const names = [...(zoo.mechanics ?? [])];
  if (!op.hire) {
    const at = op.name ? names.indexOf(op.name) : names.length - 1;
    if (at < 0) return fail("mech_none");
    names.splice(at, 1);
    // Whoever was on the way is back at work; later mechanics move up one place.
    zoo.jobs = (zoo.jobs ?? []).filter((job) => job.mech !== at).map((job) => (job.mech > at ? { ...job, mech: job.mech - 1 } : job));
    if (zoo.jobs.length === 0) delete zoo.jobs;
    if (names.length === 0) delete zoo.mechanics;
    else zoo.mechanics = names;
    return done();
  }
  if (names.length >= MECH.max) return fail("mech_max");
  if (city.funds < MECH.cost) return fail("funds");
  const used = [...(zoo.janitorNames ?? []), ...(zoo.acts ?? []).map((act) => act.name), ...names];
  city.funds -= MECH.cost;
  names.push(pickStaffFirstName(used, 17 + names.length * 7 + used.length * 3));
  zoo.mechanics = names;
  return done(MECH.cost);
}

function applyCare(city: CityState, zoo: ZooState, op: Extract<ZooOp, { op: "cinspect" | "cphoto" }>): ApplyResult {
  if (!zoo.park || zoo.gate < 0) return fail("park_none");
  const coaster = zoo.coasters?.find((entry) => entry.id === op.coaster);
  const ride = coaster ?? zoo.flats?.find((entry) => entry.id === op.coaster);
  if (!ride) return fail("coaster_gone");
  if (op.op === "cinspect") {
    if (!Number.isInteger(op.level) || op.level < 0 || op.level >= INSPECT_TICKS.length) return fail("insp_level");
    if (op.level === INSPECT_DEFAULT) delete ride.insp;
    else ride.insp = op.level;
    return done();
  }
  if (op.remove) {
    if (!ride.photo) return fail("photo_none");
    city.funds += Math.round(PHOTO_COST * PHOTO_REFUND);
    delete ride.photo;
    return done();
  }
  const maxAt = coaster ? coaster.pieces.length - 1 : 0;
  if (maxAt < 0) return fail("photo_track");
  const at = op.at ?? ride.photo?.at ?? (coaster ? suggestPhotoPiece(coaster.pieces) : 0);
  if (!Number.isInteger(at) || at < 0 || at > maxAt) return fail("photo_track");
  if (op.price !== undefined && (!Number.isInteger(op.price) || op.price < 0 || op.price > PHOTO_PRICE_MAX)) return fail("photo_price");
  if (!ride.photo) {
    if (city.funds < PHOTO_COST) return fail("funds");
    city.funds -= PHOTO_COST;
    ride.photo = { at, price: op.price ?? PHOTO_FAIR };
    return done(PHOTO_COST);
  }
  ride.photo.at = at;
  if (op.price !== undefined) ride.photo.price = op.price;
  return done();
}

function applyShow(city: CityState, zoo: ZooState, op: Extract<ZooOp, { op: "show" }>): ApplyResult {
  if (!zoo.park || zoo.gate < 0) return fail("park_none");
  const habitat = zoo.habitats.find((entry) => entry.cell === op.cell);
  if (!habitat) return fail("zoo_gone");
  const animals = animalsIn(zoo, habitat.cell);
  if (animals.length === 0) return fail("show_empty");
  if (typeof habitat.show === "number" && habitat.show > city.tick) return fail("show_running");
  if (typeof habitat.showAt === "number" && city.tick - habitat.showAt < SHOW.cooldown) return fail("show_cooldown");
  if (!summarize(zoo.park, zoo.habitats, parkRides(zoo)).habitats.some((spot) => spot.tile === habitat.cell)) return fail("show_noway");
  if (city.funds < SHOW.cost) return fail("funds");
  city.funds -= SHOW.cost;
  habitat.show = city.tick + SHOW.ticks;
  habitat.showAt = city.tick;
  // The keeper brings the food: bowls are full, the animals perk up.
  for (const item of habitat.items) if (item.kind === "food" || item.kind === "water") item.fill = 100;
  habitat.fed = true;
  habitat.watered = true;
  for (const animal of animals) {
    animal.happy = round1(Math.min(100, animal.happy + 6));
    animal.health = round1(Math.min(100, animal.health + 2));
  }
  zoo.staffNote = { tick: city.tick, text: `Schaufütterung: ${HABITAT_INFO[habitat.type].short} — die Gäste kommen!` };
  return done(SHOW.cost);
}

function applyRide(city: CityState, zoo: ZooState, op: RideOp): ApplyResult {
  const park = zoo.park;
  if (!park || zoo.gate < 0) return fail("park_none");
  const coasters = (zoo.coasters ??= []);
  if (op.op === "eprice") {
    if (op.price === ENTRY_DEFAULT) delete zoo.entry;
    else zoo.entry = op.price;
    return done();
  }
  if (op.op === "sprice") {
    const code = tileAt(park, op.tile);
    const kind = STANDS.find((entry) => PARK_INFO[entry].code === code);
    if (!kind) return fail("park_no_stand");
    const prices = (zoo.prices ??= {});
    if (op.price === PARK_INFO[kind].price) delete prices[op.tile];
    else prices[op.tile] = op.price;
    return done();
  }
  if (op.op === "cstation") {
    const problem = stationProblem(blockGrid(park, zoo.habitats, coasters, -1, flatRideRefs(zoo.flats)), op.tile, op.dir);
    if (problem) return fail(problem);
    if (city.funds < STATION_COST) return fail("funds");
    if ((city.steel ?? 0) < STATION_STEEL) return fail("steel");
    city.funds -= STATION_COST;
    city.steel = Math.max(0, (city.steel ?? 0) - STATION_STEEL);
    zoo.coasterSeq = Math.max(zoo.coasterSeq ?? 1, ...coasters.map((entry) => entry.id + 1));
    const names = new Set(coasters.map((entry) => entry.name));
    const isRaft = op.kind === "rafting";
    const baseName = isRaft ? "Wasserrafting" : "Achterbahn";
    let k = 1;
    while (names.has(`${baseName} ${k}`)) k += 1;
    const made: Coaster = {
      id: zoo.coasterSeq++,
      ...(isRaft ? { kind: "rafting" as const, paint: { rail: 7, support: 9, train: 5 } } : {}),
      name: `${baseName} ${k}`,
      station: op.tile,
      dir: op.dir,
      pieces: [],
      state: "closed",
      price: DEFAULT_RIDE_PRICE,
      riders: 0,
      revenue: 0,
      cars: CARS_START,
    };
    coasters.push(made);
    // A queue line from the nearest path to the station comes with it when the money is there.
    const queue = autoQueue(park, zoo.habitats, coasters, made, flatRideRefs(zoo.flats));
    let spent = STATION_COST;
    if (queue && city.funds >= queue.length * QUEUE_COST) {
      made.queue = queue;
      city.funds -= queue.length * QUEUE_COST;
      spent += queue.length * QUEUE_COST;
    }
    return done(spent);
  }
  if (
    op.op === "pbstart" ||
    op.op === "pbblueprint" ||
    op.op === "pbpiece" ||
    op.op === "pbundo" ||
    op.op === "pbclose" ||
    op.op === "pbstate" ||
    op.op === "pbprice" ||
    op.op === "pbname" ||
    op.op === "pbdelete"
  ) {
    const pitbikes = (zoo.pitbikes ??= []);
    const nextRideId = () => {
      const next = Math.max(
        zoo.coasterSeq ?? 1,
        ...coasters.map((e) => e.id + 1),
        ...(zoo.flats?.map((e) => e.id + 1) ?? []),
        ...pitbikes.map((e) => e.id + 1),
      );
      zoo.coasterSeq = next + 1;
      return next;
    };
    if (op.op === "pbstart") {
      if (pitbikes.length >= PITBIKE_MAX_TRACKS) return fail("max_pitbikes");
      const grid = occupancy(park, zoo.habitats, parkRides(zoo));
      const problem = pitbikeStartProblem(grid, op.tile, op.dir);
      if (problem) return fail(problem);
      if (city.funds < PITBIKE_START_COST) return fail("funds");
      city.funds -= PITBIKE_START_COST;
      const id = nextRideId();
      const made: PitbikeTrack = {
        id,
        name: "Pitbike-Strecke #" + (pitbikes.length + 1),
        start: op.tile,
        dir: op.dir,
        pieces: [],
        state: "closed",
        price: PITBIKE_DEFAULT_PRICE,
        color: PITBIKE_COLORS[pitbikes.length % PITBIKE_COLORS.length]!,
        riders: 0,
        revenue: 0,
      };
      pitbikes.push(made);
      return done(PITBIKE_START_COST);
    }
    if (op.op === "pbblueprint") {
      if (pitbikes.length >= PITBIKE_MAX_TRACKS) return fail("max_pitbikes");
      const bp = pitbikeBlueprintById(op.bp);
      if (!bp) return fail("pitbike_gone");
      const grid = occupancy(park, zoo.habitats, parkRides(zoo));
      const problem = pitbikeBlueprintProblem(grid, bp, op.tile, op.dir);
      if (problem) return fail(problem);
      const cost = pitbikeBlueprintCost(bp);
      if (city.funds < cost) return fail("funds");
      city.funds -= cost;
      const id = nextRideId();
      const names = new Set(pitbikes.map((e) => e.name));
      let name = bp.name;
      for (let n = 2; names.has(name); n += 1) name = bp.name + " " + n;
      const made: PitbikeTrack = {
        id,
        name,
        start: op.tile,
        dir: op.dir,
        pieces: [...bp.pieces],
        state: "open",
        price: PITBIKE_DEFAULT_PRICE,
        color: bp.color,
        riders: 0,
        revenue: 0,
      };
      pitbikes.push(made);
      return done(cost);
    }
    const track = pitbikes.find((e) => e.id === op.track);
    if (!track) return fail("pitbike_gone");
    if (op.op === "pbdelete") {
      city.funds += Math.round(pitbikeCost(track) / 2);
      zoo.pitbikes = pitbikes.filter((e) => e.id !== track.id);
      if (zoo.pitbikes.length === 0) delete zoo.pitbikes;
      return done();
    }
    if (op.op === "pbname") {
      const clean = cleanPitbikeName(op.name);
      if (!clean) return fail("bad_name");
      track.name = clean;
      return done();
    }
    if (op.op === "pbprice") {
      track.price = cleanPrice(op.price, PITBIKE_DEFAULT_PRICE);
      return done();
    }
    if (op.op === "pbstate") {
      const lay = pitbikeLayout(track);
      if (op.state !== "closed" && !lay.closed) return fail("not_closed");
      track.state = op.state;
      return done();
    }
    if (op.op === "pbundo") {
      if (track.pieces.length === 0) return fail("empty");
      const removed = track.pieces.pop()!;
      city.funds += Math.round(PITBIKE_PIECE_INFO[removed].cost / 2);
      track.state = "closed";
      return done();
    }
    if (op.op === "pbpiece") {
      const others = parkRides({ coasters, flats: zoo.flats, pitbikes: pitbikes.filter((e) => e.id !== track.id) });
      const grid = occupancy(park, zoo.habitats, others);
      const problem = pitbikePieceProblem(grid, track, op.piece);
      if (problem) return fail(problem);
      const cost = PITBIKE_PIECE_INFO[op.piece].cost;
      if (city.funds < cost) return fail("funds");
      city.funds -= cost;
      track.pieces.push(op.piece);
      if (pitbikeLayout(track).closed) track.state = "open";
      return done(cost);
    }
    if (op.op === "pbclose") {
      const others = parkRides({ coasters, flats: zoo.flats, pitbikes: pitbikes.filter((e) => e.id !== track.id) });
      const grid = occupancy(park, zoo.habitats, others);
      const route = closePitbikeRoute(grid, track);
      if (!route) return fail("no_route");
      const cost = route.reduce((sum, p) => sum + PITBIKE_PIECE_INFO[p].cost, 0);
      if (city.funds < cost) return fail("funds");
      city.funds -= cost;
      track.pieces.push(...route);
      if (pitbikeLayout(track).closed) track.state = "open";
      return done(cost);
    }
  }
  if (op.op === "cblueprint") {
    const bp = blueprintById(op.bp);
    if (!bp) return fail("coaster_gone");
    const problem = blueprintProblem(blockGrid(park, zoo.habitats, coasters, -1, flatRideRefs(zoo.flats)), op.tile, op.dir, bp);
    if (problem) return fail(problem);
    const cost = blueprintCost(bp);
    const steel = blueprintSteel(bp);
    if (city.funds < cost) return fail("funds");
    if ((city.steel ?? 0) < steel) return fail("steel");
    city.funds -= cost;
    city.steel = Math.max(0, (city.steel ?? 0) - steel);
    zoo.coasterSeq = Math.max(zoo.coasterSeq ?? 1, ...coasters.map((entry) => entry.id + 1));
    const names = new Set(coasters.map((entry) => entry.name));
    let name = bp.name;
    for (let k = 2; names.has(name); k += 1) name = `${bp.name} ${k}`;
    const made: Coaster = {
      id: zoo.coasterSeq++,
      ...(bp.kind === "rafting" ? { kind: "rafting" as const, paint: { rail: 7, support: 9, train: 5 } } : {}),
      name,
      station: op.tile,
      dir: op.dir,
      pieces: [...bp.pieces],
      state: "closed",
      price: DEFAULT_RIDE_PRICE,
      riders: 0,
      revenue: 0,
      cars: CARS_START,
    };
    coasters.push(made);
    let spent = cost;
    // Ratings are known right away (the layout is proven), so it can open without a test run.
    const stats = rateCoaster(made, sceneryNear(occupancy(park, zoo.habitats, parkRides({ coasters, flats: zoo.flats })), made));
    if (stats) made.stats = stats;
    const queue = autoQueue(park, zoo.habitats, coasters, made, flatRideRefs(zoo.flats));
    if (queue && city.funds >= queue.length * QUEUE_COST) {
      made.queue = queue;
      city.funds -= queue.length * QUEUE_COST;
      spent += queue.length * QUEUE_COST;
    }
    return done(spent);
  }
  if (op.op === "fplace") return placeFlat(city, zoo, op.kind, op.tile, op.rot);
  const coaster = coasters.find((entry) => entry.id === op.coaster);
  const flat = (zoo.flats ?? []).find((entry) => entry.id === (op as { coaster?: number }).coaster);
  if (!coaster && flat) return applyFlatOp(city, zoo, flat, op);
  if (!coaster) return fail("coaster_gone");
  if (op.op === "cdelete") {
    removeCoaster(city, zoo, coaster.id);
    return done();
  }
  if (op.op === "cprice") {
    coaster.price = op.price;
    return done();
  }
  if (op.op === "cstyle") {
    const colorOk = (value: number | undefined) => value === undefined || (Number.isInteger(value) && value >= 0 && value < PAINT_COLORS.length);
    if (!colorOk(op.rail) || !colorOk(op.support) || !colorOk(op.train)) return fail("coaster_style");
    if (op.cars !== undefined && !(Number.isInteger(op.cars) && op.cars >= CARS_MIN && op.cars <= CARS_MAX)) return fail("coaster_style");
    const old = coasterPaint(coaster);
    const oldCars = coasterCars(coaster);
    const paint = { rail: op.rail ?? old.rail, support: op.support ?? old.support, train: op.train ?? old.train };
    const cars = op.cars ?? oldCars;
    const name = op.name === undefined ? coaster.name : cleanCoasterName(op.name);
    if (name === null) return fail("coaster_name");
    const painted = paint.rail !== old.rail || paint.support !== old.support || paint.train !== old.train;
    const cost = (painted ? PAINT_COST : 0) + Math.max(0, cars - oldCars) * CAR_COST;
    if (city.funds < cost) return fail("funds");
    city.funds -= cost;
    if (painted || coaster.paint) coaster.paint = paint;
    if (cars !== oldCars || coaster.cars !== undefined) coaster.cars = cars;
    coaster.name = name;
    return done(cost);
  }
  if (op.op === "cqueue") {
    const old = coaster.queue ?? [];
    const tiles = op.tiles ?? autoQueue(park, zoo.habitats, coasters, coaster, flatRideRefs(zoo.flats));
    if (!tiles) return fail("queue_none");
    const problem = queueProblem(park, zoo.habitats, coasters, coaster, tiles, flatRideRefs(zoo.flats));
    if (problem) return fail(problem);
    const cost = tiles.length * QUEUE_COST;
    if (city.funds + old.length * QUEUE_COST < cost) return fail("funds");
    city.funds += old.length * QUEUE_COST - cost;
    if (tiles.length > 0) coaster.queue = tiles;
    else delete coaster.queue;
    return done(cost);
  }
  if (op.op === "cstate") {
    if (op.state === "closed") {
      coaster.state = "closed";
      return done();
    }
    if (!coasterLayout(coaster).closed) return fail("coaster_open");
    if (op.state === "open" && !coaster.stats) return fail("coaster_untested");
    if (op.state === "test" || op.state === "open" || !coaster.stats) {
      const stats = rateCoaster(coaster, sceneryNear(occupancy(park, zoo.habitats, parkRides({ coasters, flats: zoo.flats })), coaster));
      if (!stats) return fail("coaster_stall");
      coaster.stats = stats;
    }
    coaster.state = op.state;
    return done();
  }
  const grid = blockGrid(park, zoo.habitats, coasters, coaster.id, flatRideRefs(zoo.flats));
  if (op.op === "cundo") {
    const last = coaster.pieces.pop();
    if (!last) return fail("coaster_nothing");
    city.funds += PIECE_INFO[last].cost;
    city.steel = (city.steel ?? 0) + pieceSteel(last);
    retrack(coaster);
    return done();
  }
  let add: PieceKind[];
  if (op.op === "cclose") {
    const route = closeRoute(coaster, grid);
    if (!route) return fail("coaster_noroute");
    if (route.length === 0) return fail("coaster_closed");
    add = softenLifts(coaster, route);
  } else add = [op.piece];
  if (coaster.pieces.length + add.length > MAX_PIECES) return fail("coaster_long");
  if (op.op === "cpiece") {
    const why = pieceProblem(coaster, op.piece, grid);
    if (why) return fail(why);
  }
  const layout = coasterLayout({ ...coaster, pieces: [...coaster.pieces, ...add] }, grid);
  if (layout.valid < coaster.pieces.length + add.length) return fail(layout.error ?? "coaster_blocked");
  const cost = add.reduce((sum, piece) => sum + PIECE_INFO[piece].cost, 0);
  const steel = add.reduce((sum, piece) => sum + pieceSteel(piece), 0);
  if (city.funds < cost) return fail("funds");
  if ((city.steel ?? 0) < steel) return fail("steel");
  city.funds -= cost;
  city.steel = Math.max(0, (city.steel ?? 0) - steel);
  coaster.pieces.push(...add);
  retrack(coaster);
  return done(cost);
}

export { tileAt as parkTileAt };

function care(city: CityState, zoo: ZooState, animal: Animal, act: CareAct): ApplyResult {
  if (animal.cell < 0) return fail("zoo_no_habitat");
  const tick = city.tick;
  if (act === "vet") {
    if (animal.vetAt !== undefined && tick - animal.vetAt < VET_COOLDOWN) return fail("zoo_cooldown");
    if (city.funds < VET_COST) return fail("funds");
    city.funds -= VET_COST;
    animal.vetAt = tick;
    animal.health = round1(clamp(animal.health + 25, 5, 100));
    animal.react = { tick, kind: act };
    return done(VET_COST);
  }
  if (animal.petAt !== undefined && tick - animal.petAt < PET_COOLDOWN) return fail("zoo_cooldown");
  const habitat = habitatAt(zoo, animal.cell);
  if (act === "play" && !habitat?.items.some((item) => item.kind === "toy")) return fail("zoo_need_toy");
  let spent = 0;
  if (act === "feed") {
    if (city.funds < HAND_FEED_COST) return fail("funds");
    city.funds -= HAND_FEED_COST;
    spent = HAND_FEED_COST;
  }
  // Shy animals warm up slower; playful ones love playing.
  const temper = animal.genes.temper;
  const gain = act === "pet" ? 5 + temper * 4 : act === "play" ? 3 + temper * 5 : 4;
  animal.trust = round1(clamp(animal.trust + gain, 0, 100));
  animal.happy = round1(clamp(animal.happy + (act === "play" ? 8 : act === "pet" ? 5 : 3), 0, 100));
  if (act === "feed") animal.health = round1(clamp(animal.health + 3, 5, 100));
  animal.petAt = tick;
  animal.react = { tick, kind: act };
  return done(spent);
}

export function parseZooOp(raw: unknown): ZooOp | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const int = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
  const cellOk = int(r.cell, 0, 1_000_000);
  const animalOk = int(r.animal, 0, 0x7fffffff);
  switch (r.op) {
    case "buy":
      if (!cellOk || typeof r.species !== "string" || !speciesInfo(r.species) || !BUY_ORIGINS.includes(r.origin as never)) return null;
      return { op: "buy", cell: r.cell as number, species: r.species, origin: r.origin as Exclude<OriginId, "born"> };
    case "place":
      if (!cellOk || !ITEM_KINDS.includes(r.item as ItemKind) || !int(r.x, 0, ITEM_GRID - 1) || !int(r.y, 0, ITEM_GRID - 1)) return null;
      if (r.rot !== undefined && !int(r.rot, 0, 3)) return null;
      return { op: "place", cell: r.cell as number, item: r.item as ItemKind, x: r.x as number, y: r.y as number, ...(r.rot ? { rot: r.rot as number } : {}) };
    case "take":
      if (!cellOk || !int(r.item, 0, 0x7fffffff)) return null;
      return { op: "take", cell: r.cell as number, item: r.item as number };
    case "refill":
      return cellOk ? { op: "refill", cell: r.cell as number } : null;
    case "keeper":
      return cellOk && typeof r.on === "boolean" ? { op: "keeper", cell: r.cell as number, on: r.on } : null;
    case "care":
      return animalOk && ["pet", "play", "feed", "vet"].includes(r.act as string) ? { op: "care", animal: r.animal as number, act: r.act as CareAct } : null;
    case "rename": {
      const name = cleanAnimalName(r.name);
      return animalOk && name ? { op: "rename", animal: r.animal as number, name } : null;
    }
    case "release":
      return animalOk ? { op: "release", animal: r.animal as number } : null;
    case "pmove":
      return int(r.from, 0, PARK_TILES - 1) && int(r.to, 0, PARK_TILES - 1)
        ? { op: "pmove", from: r.from as number, to: r.to as number, ...(int(r.rot, 0, 3) ? { rot: r.rot as number } : {}) }
        : null;
    case "pbuild":
    case "plamp":
    case "pclear": {
      if (!Array.isArray(r.cells) || r.cells.length === 0 || r.cells.length > MAX_PARK_CELLS) return null;
      if (!r.cells.every((tile) => int(tile, 0, PARK_TILES - 1))) return null;
      const cells = r.cells as number[];
      if (r.op === "pclear") return { op: "pclear", cells };
      if (r.op === "plamp") return { op: "plamp", cells, ...(r.on === true ? { on: true } : {}) };
      const kind = r.kind as ParkBuild;
      if (!PARK_OBJECTS.includes(kind as ParkObject) && !HABITAT_TYPES.includes(kind as HabitatType)) return null;
      return { op: "pbuild", kind, cells, ...(int(r.rot, 0, 3) ? { rot: r.rot as number } : {}) };
    }
    case "cstyle": {
      if (!int(r.coaster, 0, 0x7fffffff)) return null;
      const opt = (value: unknown, lo: number, hi: number) => value === undefined || int(value, lo, hi);
      const last = PAINT_COLORS.length - 1;
      if (!opt(r.rail, 0, last) || !opt(r.support, 0, last) || !opt(r.train, 0, last) || !opt(r.cars, CARS_MIN, CARS_MAX)) return null;
      if (r.name !== undefined && cleanCoasterName(r.name) === null) return null;
      const out: ZooOp = { op: "cstyle", coaster: r.coaster as number };
      for (const key of ["rail", "support", "train", "cars"] as const) if (r[key] !== undefined) out[key] = r[key] as number;
      if (r.name !== undefined) out.name = cleanCoasterName(r.name)!;
      return Object.keys(out).length > 2 ? out : null;
    }
    case "janitor":
      return typeof r.hire === "boolean" ? { op: "janitor", hire: r.hire } : null;
    case "act":
      return int(r.tile, 0, PARK_TILES - 1) && (r.kind === "mascot" || r.kind === "artist") ? { op: "act", tile: r.tile as number, kind: r.kind } : null;
    case "actfire":
      return int(r.tile, 0, PARK_TILES - 1) ? { op: "actfire", tile: r.tile as number } : null;
    case "spost":
    case "spostcancel": {
      const role = r.role;
      if (role !== "janitor" && role !== "artist" && role !== "mascot" && role !== "ranger") return null;
      return { op: r.op, role };
    }
    case "swage":
    case "strain":
    case "sfire": {
      const role = r.role;
      if (role !== "janitor" && role !== "artist" && role !== "mascot") return null;
      if (typeof r.name !== "string" || !r.name) return null;
      if (r.op === "swage") {
        if (typeof r.wage !== "number" || !Number.isFinite(r.wage) || r.wage <= 0) return null;
        return { op: "swage", role, name: r.name, wage: r.wage };
      }
      return { op: r.op, role, name: r.name };
    }
    case "mech":
      if (typeof r.hire !== "boolean") return null;
      if (r.name !== undefined && (typeof r.name !== "string" || r.name.length < 1 || r.name.length > 24)) return null;
      return { op: "mech", hire: r.hire, ...(typeof r.name === "string" ? { name: r.name } : {}) };
    case "cinspect":
      return int(r.coaster, 0, 0x7fffffff) && int(r.level, 0, INSPECT_TICKS.length - 1) ? { op: "cinspect", coaster: r.coaster as number, level: r.level as number } : null;
    case "cphoto": {
      if (!int(r.coaster, 0, 0x7fffffff)) return null;
      if (r.at !== undefined && !int(r.at, 0, MAX_PIECES)) return null;
      if (r.price !== undefined && !int(r.price, 0, PHOTO_PRICE_MAX)) return null;
      if (r.remove !== undefined && typeof r.remove !== "boolean") return null;
      return { op: "cphoto", coaster: r.coaster as number, ...(r.at !== undefined ? { at: r.at as number } : {}), ...(r.price !== undefined ? { price: r.price as number } : {}), ...(r.remove ? { remove: true } : {}) };
    }
    case "show":
      return cellOk ? { op: "show", cell: r.cell as number } : null;
    case "cstation": {
      if (!int(r.tile, 0, PARK_TILES - 1) || !int(r.dir, 0, 3)) return null;
      if (r.kind !== undefined && r.kind !== "coaster" && r.kind !== "rafting") return null;
      return { op: "cstation", tile: r.tile as number, dir: r.dir as number, ...(r.kind === "rafting" ? { kind: "rafting" as const } : {}) };
    }
    case "fplace":
      return FLAT_KINDS.includes(r.kind as FlatKind) && int(r.tile, 0, PARK_TILES - 1) ? { op: "fplace", kind: r.kind as FlatKind, tile: r.tile as number, ...(int(r.rot, 0, 3) ? { rot: r.rot as number } : {}) } : null;
    case "prot":
      return int(r.tile, 0, PARK_TILES - 1) && int(r.rot, 0, 3) ? { op: "prot", tile: r.tile as number, rot: r.rot as number } : null;
    case "pbstart":
      return int(r.tile, 0, PARK_TILES - 1) && int(r.dir, 0, 3) ? { op: "pbstart", tile: r.tile as number, dir: r.dir as number } : null;
    case "pbblueprint":
      return typeof r.bp === "string" && pitbikeBlueprintById(r.bp) && int(r.tile, 0, PARK_TILES - 1) && int(r.dir, 0, 3)
        ? { op: "pbblueprint", bp: r.bp as string, tile: r.tile as number, dir: r.dir as number }
        : null;
    case "pbpiece":
      return int(r.track, 0, 0x7fffffff) && PITBIKE_PIECE_KINDS.includes(r.piece as PitbikePieceKind)
        ? { op: "pbpiece", track: r.track as number, piece: r.piece as PitbikePieceKind }
        : null;
    case "pbundo":
    case "pbclose":
    case "pbdelete":
      return int(r.track, 0, 0x7fffffff) ? { op: r.op, track: r.track as number } : null;
    case "pbstate":
      return int(r.track, 0, 0x7fffffff) && RIDE_STATES.includes(r.state as RideState)
        ? { op: "pbstate", track: r.track as number, state: r.state as RideState }
        : null;
    case "pbprice":
      return int(r.track, 0, 0x7fffffff) && int(r.price, 0, PRICE_MAX)
        ? { op: "pbprice", track: r.track as number, price: r.price as number }
        : null;
    case "pbname":
      return int(r.track, 0, 0x7fffffff) && typeof r.name === "string"
        ? { op: "pbname", track: r.track as number, name: r.name }
        : null;
    case "cblueprint":
      return typeof r.bp === "string" && blueprintById(r.bp) && int(r.tile, 0, PARK_TILES - 1) && int(r.dir, 0, 3) ? { op: "cblueprint", bp: r.bp as string, tile: r.tile as number, dir: r.dir as number } : null;
    case "cpiece":
      return int(r.coaster, 0, 0x7fffffff) && PIECE_KINDS.includes(r.piece as PieceKind) ? { op: "cpiece", coaster: r.coaster as number, piece: r.piece as PieceKind } : null;
    case "cundo":
    case "cclose":
    case "cdelete":
      return int(r.coaster, 0, 0x7fffffff) ? { op: r.op, coaster: r.coaster as number } : null;
    case "cstate":
      return int(r.coaster, 0, 0x7fffffff) && RIDE_STATES.includes(r.state as RideState) ? { op: "cstate", coaster: r.coaster as number, state: r.state as RideState } : null;
    case "cprice":
      return int(r.coaster, 0, 0x7fffffff) && int(r.price, 0, PRICE_MAX) ? { op: "cprice", coaster: r.coaster as number, price: r.price as number } : null;
    case "cqueue":
      if (!int(r.coaster, 0, 0x7fffffff)) return null;
      if (r.tiles === undefined) return { op: "cqueue", coaster: r.coaster as number };
      return Array.isArray(r.tiles) && r.tiles.length <= MAX_QUEUE && r.tiles.every((tile) => int(tile, 0, PARK_TILES - 1)) ? { op: "cqueue", coaster: r.coaster as number, tiles: r.tiles as number[] } : null;
    case "eprice":
      return int(r.price, 0, PRICE_MAX) ? { op: "eprice", price: r.price as number } : null;
    case "sprice":
      return int(r.tile, 0, PARK_TILES - 1) && int(r.price, 0, PRICE_MAX) ? { op: "sprice", tile: r.tile as number, price: r.price as number } : null;
    default:
      return null;
  }
}

// ---------------------------------------------------------------- sanitize (saves / transport)

const num = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

export function cloneZoo(raw: unknown): ZooState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const z = raw as Partial<ZooState>;
  let habitats: Habitat[] = Array.isArray(z.habitats)
    ? z.habitats.slice(0, 256).flatMap((entry) => {
      if (!entry || typeof entry !== "object" || !HABITAT_TYPES.includes(entry.type)) return [];
      const items = Array.isArray(entry.items)
        ? entry.items.slice(0, MAX_ITEMS).flatMap((item) => {
          if (!item || !ITEM_KINDS.includes(item.kind)) return [];
          const size = itemSize(item.kind);
          const rot = num(item.rot) & 3;
          return [{
            id: num(item.id) >>> 0,
            kind: item.kind,
            x: clamp(num(item.x) | 0, 0, ITEM_GRID - size),
            y: clamp(num(item.y) | 0, 0, ITEM_GRID - size),
            ...(item.kind === "food" || item.kind === "water" ? { fill: clamp(num(item.fill, 100), 0, 100) } : {}),
            ...(rot ? { rot } : {}),
          }];
        })
        : [];
      const show = num(entry.show) | 0;
      const showAt = num(entry.showAt) | 0;
      return [{ cell: Math.max(0, num(entry.cell) | 0), type: entry.type, items, keeper: !!entry.keeper, fed: entry.fed !== false, watered: entry.watered !== false, ...(show > 0 ? { show } : {}), ...(showAt > 0 ? { showAt } : {}) }];
    })
    : [];
  const animals: Animal[] = Array.isArray(z.animals)
    ? z.animals.slice(0, MAX_ANIMALS).flatMap((entry) => (entry && typeof entry === "object" ? cloneAnimal(entry) : []))
    : [];
  const legacyPark = isLegacyPark(z.park);
  if (legacyPark) {
    for (const h of habitats) h.cell = remapLegacyParkTile(h.cell);
    for (const a of animals) {
      if (a.cell >= 0) a.cell = remapLegacyParkTile(a.cell);
    }
  }
  const park = cleanPark(z.park);
  if (park) {
    // Park habitats must fit and must not overlap (a hand-edited save could try).
    const taken = new Uint8Array(PARK_TILES);
    habitats = habitats.filter((habitat) => {
      if (!habitatFits(habitat.cell)) return false;
      const tiles = habitatTiles(habitat.cell);
      if (tiles.some((tile) => taken[tile] || tileAt(park, tile) !== TILE.grass)) return false;
      for (const tile of tiles) taken[tile] = 1;
      return true;
    });
  }
  const last = z.lastBirth && typeof z.lastBirth === "object" ? { tick: num(z.lastBirth.tick) | 0, id: num(z.lastBirth.id) >>> 0 } : null;
  return {
    habitats,
    animals,
    seq: Math.max(1, num(z.seq, 1) >>> 0),
    itemSeq: Math.max(1, num(z.itemSeq, 1) >>> 0),
    visitors: Math.max(0, num(z.visitors) | 0),
    income: clamp(num(z.income), 0, 100_000),
    cost: clamp(num(z.cost), 0, 100_000),
    born: num(z.born) >>> 0,
    bought: num(z.bought) >>> 0,
    nursed: num(z.nursed) >>> 0,
    earned: Math.max(0, num(z.earned)),
    lastBirth: last,
    gate: Math.max(-1, num(z.gate, -1) | 0),
    satisfaction: clamp(num(z.satisfaction), 0, 100),
    sales: clamp(num(z.sales), 0, 100_000),
    ...(park ? { park } : {}),
    ...extras(z, park, habitats, legacyPark),
  };
}

/** Coasters and stand prices (only when there are any, so old saves round-trip unchanged). */
function extras(z: Partial<ZooState>, park: ParkState | undefined, habitats: Habitat[], legacyPark = false): Partial<ZooState> {
  const out: Partial<ZooState> = {};
  const rawCoasters = legacyPark && Array.isArray(z.coasters)
    ? z.coasters.map((c) => c && typeof c === "object" ? {
        ...c,
        station: typeof c.station === "number" ? remapLegacyParkTile(c.station) : c.station,
        ...(Array.isArray(c.queue) ? { queue: c.queue.map((t) => typeof t === "number" ? remapLegacyParkTile(t) : t) } : {}),
      } : c)
    : z.coasters;
  const rawFlats = legacyPark && Array.isArray(z.flats)
    ? z.flats.map((f) => f && typeof f === "object" ? {
        ...f,
        tile: typeof f.tile === "number" ? remapLegacyParkTile(f.tile) : f.tile,
        ...(Array.isArray(f.queue) ? { queue: f.queue.map((t) => typeof t === "number" ? remapLegacyParkTile(t) : t) } : {}),
      } : f)
    : z.flats;
  const coasters = cleanCoasters(rawCoasters, park, habitats);
  if (coasters.length > 0) out.coasters = coasters;
  const flats = cleanFlats(rawFlats, park, habitats, coasters);
  if (flats.length > 0) out.flats = flats;
  const pitbikes = cleanPitbikes(z.pitbikes, park, habitats);
  if (pitbikes.length > 0) out.pitbikes = pitbikes;
  if (coasters.length > 0 || flats.length > 0 || pitbikes.length > 0 || typeof z.coasterSeq === "number") {
    out.coasterSeq = Math.max(1, num(z.coasterSeq, 1) >>> 0, ...coasters.map((coaster) => coaster.id + 1), ...flats.map((flat) => flat.id + 1), ...pitbikes.map((pb) => pb.id + 1));
  }
  if (park && z.prices && typeof z.prices === "object") {
    const prices: Record<number, number> = {};
    for (const [key, value] of Object.entries(z.prices).slice(0, 400)) {
      const rawTile = Number(key);
      const tile = legacyPark ? remapLegacyParkTile(rawTile) : rawTile;
      if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES) continue;
      if (!STANDS.some((kind) => PARK_INFO[kind].code === tileAt(park, tile))) continue;
      prices[tile] = cleanPrice(value, 0);
    }
    if (Object.keys(prices).length > 0) out.prices = prices;
  }
  if (typeof z.entry === "number" && Number.isFinite(z.entry)) {
    const entry = cleanPrice(z.entry, ENTRY_DEFAULT);
    if (entry !== ENTRY_DEFAULT) out.entry = entry;
  }
  if (typeof z.rideSales === "number") out.rideSales = clamp(num(z.rideSales), 0, 100_000);
  if (typeof z.milestones === "number" && Number.isFinite(z.milestones)) {
    const bits = (z.milestones | 0) & MILESTONE_MASK;
    if (bits !== 0) out.milestones = bits;
  }
  // Queue lines count as path (like occupancy does), so litter and acts on them survive a reload.
  const walk = park && (z.litter || z.acts) ? occupancy(park, habitats, parkRides({ coasters, flats, pitbikes })) : undefined;
  if (park && walk && z.litter && typeof z.litter === "object") {
    const litter: Record<number, number> = {};
    for (const [key, value] of Object.entries(z.litter).slice(0, PARK_TILES)) {
      const rawTile = Number(key);
      const tile = legacyPark ? remapLegacyParkTile(rawTile) : rawTile;
      if (!Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES || walk[tile] !== TILE.path) continue;
      const amount = clamp(Math.round(num(value)), 0, LITTER_MAX);
      if (amount > 0) litter[tile] = amount;
    }
    if (Object.keys(litter).length > 0) out.litter = litter;
  }
  let janitors = 0;
  if (typeof z.janitors === "number" && Number.isFinite(z.janitors)) {
    janitors = clamp(Math.round(z.janitors), 0, JANITOR.max);
  }
  const rawActs: { tile: number; kind: ActKind; name?: unknown }[] = [];
  if (park && walk && Array.isArray(z.acts)) {
    for (const entry of z.acts.slice(0, MAX_ACTS)) {
      if (!entry || typeof entry !== "object") continue;
      const rawTile = (entry as { tile?: unknown }).tile;
      const tile = legacyPark && typeof rawTile === "number" ? remapLegacyParkTile(rawTile) : rawTile;
      const kind = (entry as { kind?: unknown }).kind;
      if (typeof tile !== "number" || !Number.isInteger(tile) || tile < 0 || tile >= PARK_TILES || walk[tile] !== TILE.path) continue;
      if ((kind !== "mascot" && kind !== "artist") || rawActs.some((act) => act.tile === tile)) continue;
      rawActs.push({ tile, kind, name: (entry as { name?: unknown }).name });
    }
  }
  const named = assignMissingStaffNames(janitors, z.janitorNames, rawActs);
  if (janitors > 0) {
    out.janitors = janitors;
    out.janitorNames = named.janitorNames;
  }
  if (named.acts.length > 0) {
    const rawActsFull = Array.isArray(z.acts) ? z.acts : [];
    out.acts = named.acts.map((act) => {
      const raw = rawActsFull.find((entry) => entry && typeof entry === "object" && (entry as { tile?: unknown }).tile === act.tile && (entry as { kind?: unknown }).kind === act.kind) as { wage?: unknown; skill?: unknown; trainUntil?: unknown } | undefined;
      const wage = wageOf(act.kind, typeof raw?.wage === "number" ? raw.wage : undefined);
      const skill = skillOf(typeof raw?.skill === "number" ? raw.skill : undefined);
      const trainUntil = typeof raw?.trainUntil === "number" && Number.isFinite(raw.trainUntil) && raw.trainUntil > 0 ? Math.round(raw.trainUntil) : 0;
      return {
        ...act,
        ...(wage !== ACT_INFO[act.kind].upkeep ? { wage } : {}),
        ...(skill > 0 ? { skill } : {}),
        ...(trainUntil > 0 ? { trainUntil } : {}),
      };
    });
  }
  if (janitors > 0) {
    const rawW = Array.isArray(z.janitorWage) ? z.janitorWage : [];
    const rawS = Array.isArray(z.janitorSkill) ? z.janitorSkill : [];
    const rawT = Array.isArray(z.janitorTrain) ? z.janitorTrain : [];
    const wage = named.janitorNames!.map((_, i) => wageOf("janitor", typeof rawW[i] === "number" ? rawW[i] : undefined));
    const skill = named.janitorNames!.map((_, i) => skillOf(typeof rawS[i] === "number" ? rawS[i] : undefined));
    const train = named.janitorNames!.map((_, i) => (typeof rawT[i] === "number" && rawT[i] > 0 ? Math.round(rawT[i]) : 0));
    if (wage.some((value) => value !== JANITOR.upkeep)) out.janitorWage = wage;
    if (skill.some((value) => value > 0)) out.janitorSkill = skill;
    if (train.some((value) => value > 0)) out.janitorTrain = train;
  }
  if (z.staffNote && typeof z.staffNote === "object") {
    const tick = typeof z.staffNote.tick === "number" && Number.isFinite(z.staffNote.tick) ? Math.round(z.staffNote.tick) : 0;
    const text = typeof z.staffNote.text === "string" ? z.staffNote.text.trim().slice(0, 80) : "";
    if (tick > 0 && text) out.staffNote = { tick, text };
  }
  if (Array.isArray(z.mechanics)) {
    const taken = [...(named.janitorNames ?? []), ...named.acts.map((act) => act.name)].map((name) => name.toLowerCase());
    const mechanics: string[] = [];
    for (const raw of z.mechanics.slice(0, MECH.max)) {
      const name = cleanStaffFirstName(raw);
      if (!name || taken.includes(name.toLowerCase())) continue;
      taken.push(name.toLowerCase());
      mechanics.push(name);
    }
    if (mechanics.length > 0) out.mechanics = mechanics;
  }
  const rideIds = new Set<number>([...coasters.map((c) => c.id), ...flats.map((f) => f.id)]);
  const jobs = cleanJobs(z.jobs, rideIds, out.mechanics?.length ?? 0);
  if (jobs.length > 0) out.jobs = jobs;
  const seqFloor = (named.janitorNames?.length ?? 0) + named.acts.length;
  if (typeof z.staffSeq === "number" && Number.isFinite(z.staffSeq)) {
    const seq = Math.max(seqFloor, Math.round(z.staffSeq));
    if (seq > 0) out.staffSeq = seq;
  } else if (seqFloor > 0) out.staffSeq = seqFloor;
  return out;
}

function cloneAnimal(raw: Partial<Animal>): Animal[] {
  const info = typeof raw.species === "string" ? speciesInfo(raw.species) : null;
  if (!info) return [];
  const g = (raw.genes ?? {}) as Partial<Genes>;
  const genes = {} as Genes;
  for (const key of GENE_KEYS) {
    const [min, max] = GENE_RANGE[key];
    genes[key] = clamp(num(g[key], (min + max) / 2), min, max);
  }
  const origin = (["circus", "rescue", "breeder", "wild", "born"] as OriginId[]).includes(raw.origin as OriginId) ? raw.origin as OriginId : "breeder";
  const optInt = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value | 0 : undefined);
  const animal: Animal = {
    id: num(raw.id) >>> 0,
    name: cleanAnimalName(raw.name) ?? "Namenlos",
    species: info.id,
    cell: Math.max(-1, num(raw.cell, -1) | 0),
    sex: raw.sex === "m" ? "m" : "w",
    born: num(raw.born) | 0,
    health: clamp(num(raw.health, 50), 0, 100),
    trust: clamp(num(raw.trust, 50), 0, 100),
    happy: clamp(num(raw.happy, 50), 0, 100),
    genes,
    origin,
    story: clamp(num(raw.story) | 0, 0, 9),
    gen: clamp(num(raw.gen) | 0, 0, 999),
  };
  const mother = optInt(raw.mother);
  const father = optInt(raw.father);
  if (mother !== undefined) animal.mother = mother;
  if (father !== undefined) animal.father = father;
  const family = typeof raw.family === "string" ? raw.family.slice(0, 2 * NAME_MAX + 3) : "";
  const lineage = typeof raw.lineage === "string" ? raw.lineage.slice(0, 2 * NAME_MAX + 3) : "";
  if (family) animal.family = family;
  if (lineage) animal.lineage = lineage;
  for (const key of ["pregnantUntil", "mate", "petAt", "vetAt"] as const) {
    const value = optInt(raw[key]);
    if (value !== undefined) animal[key] = value;
  }
  if (raw.nursed) animal.nursed = true;
  if (raw.react && typeof raw.react === "object" && ["pet", "play", "feed", "vet"].includes(raw.react.kind)) {
    animal.react = { tick: num(raw.react.tick) | 0, kind: raw.react.kind };
  }
  return [animal];
}

/** Interior position (0…1 across the habitat cell) → world offset from the cell centre. */
export function itemWorldOffset(x: number, y: number): { dx: number; dz: number } {
  const step = (CELL_SIZE * 0.78) / ITEM_GRID;
  return { dx: (x + 0.5) * step - CELL_SIZE * 0.39, dz: (y + 0.5) * step - CELL_SIZE * 0.39 };
}

export interface WildHabitatCheck {
  ok: boolean;
  habitatCell?: number;
  habitatName?: string;
  neededHabitat: string;
  reason?: string;
}

/** Check whether the city's Erlebnispark has a suitable free habitat for a captured wild animal. */
export function findHabitatForWildSpecies(city: CityState, speciesId: string): WildHabitatCheck {
  const info = speciesInfo(speciesId);
  if (!info) return { ok: false, neededHabitat: "Gehege", reason: "Unbekannte Tierart." };
  const neededHabitat = HABITAT_INFO[info.habitat].name;
  let hasPark = false;
  for (let i = 0; i < city.services.length; i += 1) {
    if (city.services[i] === TIERPARK_KIND) {
      hasPark = true;
      break;
    }
  }
  const zoo = city.progress && !city.progress.off ? city.progress.zoo : undefined;
  if (!hasPark || !zoo) {
    return { ok: false, neededHabitat, reason: `Erlebnispark mit ${neededHabitat} benötigt.` };
  }
  if (zoo.animals.length >= MAX_ANIMALS) {
    return { ok: false, neededHabitat, reason: "Der Zoo hat bereits die maximale Tierzahl erreicht." };
  }
  const matching = zoo.habitats.filter((h) => h.type === info.habitat);
  if (matching.length === 0) {
    return { ok: false, neededHabitat, reason: `Es fehlt noch ein ${neededHabitat} im Erlebnispark.` };
  }
  let sawClash = false;
  for (const h of matching) {
    if (clashWith(zoo, h.cell, info.id)) {
      sawClash = true;
      continue;
    }
    if (spaceUsed(zoo, h.cell) + info.space <= HABITAT_SPACE) {
      return { ok: true, habitatCell: h.cell, habitatName: neededHabitat, neededHabitat };
    }
  }
  return {
    ok: false,
    neededHabitat,
    reason: sawClash
      ? `${neededHabitat} belegt (Raubtier-Regel – eigenes Gehege nötig).`
      : `Kein freier Platz im ${neededHabitat}.`,
  };
}

/** Place a wild animal captured by Zoo-Rangers directly into its matching Zoo habitat. */
export function captureWildAnimalIntoZoo(
  city: CityState,
  speciesId: string,
  preferredCell?: number,
): { ok: boolean; animalName?: string; habitatCell?: number; habitatName?: string; reason?: string } {
  const info = speciesInfo(speciesId);
  if (!info) return { ok: false, reason: "unknown_species" };
  const zoo = ensureZoo(city);
  if (!zoo) return { ok: false, reason: "zoo_off" };
  syncPark(city, zoo);
  if (zoo.animals.length >= MAX_ANIMALS) return { ok: false, reason: "zoo_full" };

  let target = preferredCell !== undefined ? habitatAt(zoo, preferredCell) : null;
  if (
    !target ||
    target.type !== info.habitat ||
    clashWith(zoo, target.cell, info.id) ||
    spaceUsed(zoo, target.cell) + info.space > HABITAT_SPACE
  ) {
    const check = findHabitatForWildSpecies(city, speciesId);
    if (!check.ok || check.habitatCell === undefined) return { ok: false, reason: check.reason ?? "zoo_no_habitat" };
    target = habitatAt(zoo, check.habitatCell);
  }
  if (!target) return { ok: false, reason: "zoo_no_habitat" };

  const id = zoo.seq++;
  const origin = ORIGIN_INFO.wild;
  const roll = (n: number) => zooRand(city, id, n, 41);
  const genes = randomGenes(city, id * 17 + 5);
  const sameSpecies = animalsIn(zoo, target.cell).filter((entry) => entry.species === info.id);
  const sex: "m" | "w" =
    sameSpecies.length > 0
      ? sameSpecies.filter((entry) => entry.sex === "w").length <= sameSpecies.filter((entry) => entry.sex === "m").length
        ? "w"
        : "m"
      : roll(1) < 0.5
        ? "w"
        : "m";
  const name = randomName(city, id * 13, zoo.animals.map((entry) => entry.name), sex);
  zoo.animals.push({
    id,
    name,
    species: info.id,
    cell: target.cell,
    sex,
    born: city.tick - info.grow - Math.floor(roll(2) * 300),
    health: round1(clamp(origin.health + (roll(3) - 0.5) * 8, 25, 100)),
    trust: round1(clamp(origin.trust + (roll(4) - 0.5) * 10, 10, 100)),
    happy: origin.happy,
    genes,
    origin: "wild",
    story: Math.floor(roll(5) * 3),
    gen: 0,
  });
  zoo.bought += 1;
  return { ok: true, animalName: name, habitatCell: target.cell, habitatName: HABITAT_INFO[target.type].name };
}
