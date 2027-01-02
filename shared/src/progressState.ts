/** Serializable progress state (no runtime imports, so types.ts can use it without cycles). */
import { isArtId } from "./art.ts";
import { cleanLooks, type BuildLook } from "./looks.ts";
import { cleanSeason, type SeasonPlan } from "./season.ts";
import { cleanTags, type WallTag } from "./tags.ts";
import type { CityState } from "./types.ts";
import { cleanTrainLines, type TrainLine } from "./monorail.ts";
import { cleanPlaces, type Place } from "./places.ts";
import { cleanHomes, type Home } from "./home.ts";
import { cleanBonds, type Bond } from "./bonds.ts";
import { cleanPasses, type Pass } from "./passes.ts";
import { cleanCouples, type Couple } from "./couples.ts";
import { cleanRoutes, type BoatRoute } from "./boatRoutes.ts";
import { cleanFests, type Fest } from "./festState.ts";
import { cleanCalls, type CallBoard } from "./callState.ts";
import { cleanRoadStyles } from "./roadStyle.ts";
import { cleanBarter, type BarterState } from "./barter.ts";
import { cleanCraft, type CraftState } from "./craft.ts";
import { cleanFishing, type FishingState } from "./fishing.ts";
import { cleanHunting, type HuntingSaveState } from "./hunting.ts";
import { cloneFunpark, FUNPARK_COLORS, type FunparkTune } from "./funparkTune.ts";
import { cleanReefs, type ReefPick } from "./reefs.ts";
import { cleanStreetPieces, cloneSkateparks, type SkatePiece, type SkateparkState } from "./skatePieces.ts";
import { cleanFences } from "./fences.ts";
import { cleanCustomRails, type CustomRail } from "./customRails.ts";
import { cloneZoo, type ZooState } from "./zoo.ts";
import { cloneSea, type SeaState } from "./sea.ts";
import { cloneLogistics, type LogisticsState } from "./logistics.ts";
import { cloneConstruction, type ConstructionState } from "./construction.ts";
import { clonePower, type PowerState } from "./powerState.ts";
import { cloneWildlife, type WildlifeState } from "./wildlife.ts";
import { cleanStormDamage, type DamagedBuilding } from "./stormDamage.ts";

export const FIRST_EVENT_DELAY = 360;
export type ChallengeKind = "homes" | "pop" | "jobs" | "parks" | "trade" | "happy" | "roads";
export const CHALLENGE_KINDS: ChallengeKind[] = ["homes", "pop", "jobs", "parks", "trade", "happy", "roads"];
export const EVENT_IDS = ["festival", "storm", "tornado", "tourists", "harborfest", "heat", "harvest", "concert", "investor"] as const;
const RANK_COUNT = 7;

export type EventId = (typeof EVENT_IDS)[number];

export interface CityEffect {
  id: string;
  until: number;
  mood: number;
  mult: number;
  flat: number;
}

export interface ProgressStats {
  trade: number;
  festivals: number;
  storms: number;
  events: number;
  challenges: number;
  /** Average home happiness 0–100 (last progress pass). */
  mood: number;
  /** Homes at "very happy" (smiley) level. */
  happy: number;
}

export interface DailyChallenge {
  day: number;
  kind: ChallengeKind;
  base: number;
  target: number;
  reward: number;
  done: boolean;
}

export type OrderGood = "food" | "goods" | "fish";
export const ORDER_GOODS: OrderGood[] = ["food", "goods", "fish"];
export const ORDER_SLOTS = 3;

export interface OrderLine {
  good: OrderGood;
  amount: number;
}

/** One card on the Auftragstafel (Hay-Day-style delivery order). */
export interface DeliveryOrder {
  id: number;
  /** Customer index into ORDER_CUSTOMERS. */
  who: number;
  lines: OrderLine[];
  reward: number;
  at: number;
  until: number;
  big: boolean;
}

export interface OrderBoard {
  slots: (DeliveryOrder | null)[];
  /** Tick at which an empty slot gets a fresh order. */
  refill: number[];
  /** Board stock produced by industry (Waren) and harbors (Fisch). Food uses city.food. */
  goods: number;
  fish: number;
  seq: number;
  done: number;
  missed: number;
  earned: number;
  lastDone: { tick: number; id: number; slot: number; who: number; reward: number; express: boolean } | null;
}


/** 0.192: Per-mine underground exploration state (blasted passages & discovered veins/caches). */
export interface MineCellExplore {
  /** Bitmask of blasted rock walls (bits 0–7). */
  blasted: number;
  /** Bitmask of passages whose chamber has been entered & discovered (bits 0–7). */
  discovered: number;
}

export interface MineExplorationState {
  /** Keyed by cell index string (e.g. "412"). */
  cells: Record<string, MineCellExplore>;
}

export interface CityProgress {
  v: 1;
  seeded: boolean;
  /** Level rooms switch the whole layer off. */
  off?: boolean;
  rank: number;
  ach: number;
  event: { id: EventId; at: number; until: number } | null;
  nextEvent: number;
  effects: CityEffect[];
  /** Last resolved thing, so every coop client can toast it once. */
  last: { tick: number; kind: "event" | "rank" | "ach" | "challenge" | "order" | "zoo"; title: string; text: string; pay: number } | null;
  stats: ProgressStats;
  challenge: DailyChallenge | null;
  /** Auftragstafel. Missing on old saves (created on first step). */
  orders?: OrderBoard;
  /** Zoo: habitats' contents and animals. Missing on old saves (created on first step). */
  zoo?: ZooState;
  /** Electricity: batteries, sales, switched off quarters. Missing on old saves (created on first step). */
  power?: PowerState;
  /** 0.139: Forschungsboote, Fundstücke, Sammelbuch. Missing until the first boat. */
  sea?: SeaState;
  /** 0.146: Speditionen, Fahrer & fahrende LKWs. Missing on old saves. */
  logistics?: LogisticsState;
  /** 0.168: Baufirmen, Bauarbeiter & Haus-Upgrades (Baustellen & fertige Upgrades). */
  construction?: ConstructionState;
  /** 0.176: Wilde Tiere in der Stadt-Wildnis & Zoo-Ranger-Safari. Missing on old saves. */
  wildlife?: WildlifeState;
  /** 0.192: Begehbare Untergrund-Minen (aufgesprengte Gänge & entdeckte Adern). Missing on old saves. */
  mines?: MineExplorationState;
  /** 0.198: Explizite Ausrichtung von Stadt-Gebäuden (0=+z/Süd, 1=+x/Ost, 2=-z/Nord, 3=-x/West). */
  buildingRot?: Record<number, number>;
  /** Buildings the players gave a look of their own (looks.ts). */
  looks?: Record<number, BuildLook>;
  /** Picture on the flags of the city (art.ts). */
  flag?: string;
  /** Which season the city began with, or that it never changes (season.ts). */
  season?: SeasonPlan;
  /** Graffiti on the walls (tags.ts). */
  tags?: WallTag[];
  /** Fine-tuned snow park pieces: direction, tilt, height, length, paint (funpark.ts). */
  funpark?: Record<number, FunparkTune>;
  /** What stands in each skate park, keyed by its anchor cell (skatePieces.ts). */
  skateparks?: Record<number, SkateparkState>;
  /** Ramps and rails standing free in the city, in metres of the world (streetPieces.ts). */
  street?: SkatePiece[];
  /** Custom multi-anchor grind rails and boxes with selectable profiles (customRails.ts). */
  customRails?: CustomRail[];
  /** Fences and walls: piece -> kind (fences.ts). */
  fences?: Record<number, number>;
  /** Rebuilt surf reefs (reefs.ts). */
  reefs?: ReefPick[];
  /** Lines of the monorail (monorail.ts). */
  trains?: TrainLine[];
  /** Named places, districts and streets (places.ts). */
  places?: Place[];
  /** Homes of the players (home.ts). */
  homes?: Home[];
  /** Friends among the residents (bonds.ts). */
  bonds?: Bond[];
  /** Explorer's passports of the players (passes.ts). */
  passes?: Pass[];
  /** The first petrol station was a present (fuel.ts). */
  gasGift?: 1;
  /** Married (couples.ts). */
  couples?: Couple[];
  /** Rounds of the wakeboard boat with their obstacles (boatRoutes.ts). */
  routes?: BoatRoute[];
  /** Feasts and camp fires going on (fests.ts). */
  fests?: Fest[];
  /** Fires, injured people and thieves (calls.ts). */
  calls?: CallBoard;
  /** Building damage from storms and tornadoes, kept until the construction workers repaired it. Missing on old saves. */
  stormDamage?: DamagedBuilding[];
  /** Player fishing: unlocked baits and catch records (fishing.ts). Missing on old saves. */
  fishing?: FishingState;
  /** Look of single streets: cell -> packed style (roadStyle.ts). Missing on old saves. */
  roads?: Record<number, number>;
  /** Loot used up at the workbench and the stove (craft.ts). Missing on old saves. */
  craft?: CraftState;
  /** Swaps in the village across the water (barter.ts). Missing on old saves. */
  barter?: BarterState;
  /** Player hunting: unlocked gear, records/trophies and wildlife stock (hunting.ts). Missing on old saves. */
  hunting?: HuntingSaveState;
  /** 0.211: 2-point chairlift endpoints keyed by valley station cell index. Optional `nodes` holds [x, z, type, ...] (type 0 = pylon, 1 = mid station). */
  skiLifts?: Record<number, { summitCell: number; model?: number; light?: number; run?: number[]; more?: number[][]; name?: string; color?: number; nodes?: number[]; runNames?: (string | null)[]; /** Docked at the intermediate station of another lift (liftBranch.ts). */ branch?: boolean }>;
  /** Tourismuszentrum: trainees, reserve and job postings. Missing on old saves. */
  tourism?: {
    trainees: { home: number; slot: number; role?: "janitor" | "artist" | "mascot" | "ranger"; readyAt?: number }[];
    pool: { role: "janitor" | "artist" | "mascot" | "ranger"; name?: string; home?: number; slot?: number }[];
    hired: { role: "janitor" | "artist" | "mascot"; name: string; home?: number; slot?: number }[];
    postings: { role: "janitor" | "artist" | "mascot" | "ranger"; started: number; readyAt: number; status: "waiting" | "applied"; applicant?: { home: number; slot: number; name: string } }[];
  };
}

export function freshProgress(tick: number): CityProgress {
  return {
    v: 1,
    seeded: false,
    rank: 0,
    ach: 0,
    event: null,
    nextEvent: tick + FIRST_EVENT_DELAY,
    effects: [],
    last: null,
    stats: { trade: 0, festivals: 0, storms: 0, events: 0, challenges: 0, mood: 0, happy: 0 },
    challenge: null,
  };
}

const num = (value: unknown, fallback = 0): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const str = (value: unknown, max = 160): string => (typeof value === "string" ? value.slice(0, max) : "");

export const LIFT_NAME_MAX = 20;

/** Max intermediate anchor nodes (pylons + mid stations) on one chairlift. */
export const LIFT_MAX_NODES = 400;

/** So many runs a lift may have besides its first. */
export const MORE_RUNS = 3;

/** Sanitize flat lift nodes [x, z, type, ...] (type 0 = pylon, 1 = mid station). Returns [] for empty, null if invalid. */
export function cleanLiftNodes(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length % 3 !== 0 || raw.length > LIFT_MAX_NODES * 3) return null;
  const out: number[] = [];
  for (let i = 0; i < raw.length; i += 3) {
    const [x, z, kind] = [raw[i], raw[i + 1], raw[i + 2]] as unknown[];
    if (typeof x !== "number" || typeof z !== "number" || !Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 2000 || Math.abs(z) > 2000) return null;
    if (kind !== 0 && kind !== 1) return null;
    out.push(Math.round(x * 10) / 10, Math.round(z * 10) / 10, kind);
  }
  return out;
}

/** Name of a lift as the player typed it, without line breaks and the like. */
export function cleanLiftName(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, LIFT_NAME_MAX).trimEnd() : "";
}

/** Defensive copy for meta/save transport (also sanitizes untrusted input). */
function cloneSkiLifts(raw: CityProgress["skiLifts"]): CityProgress["skiLifts"] {
  if (!raw || typeof raw !== "object") return undefined;
  const out: NonNullable<CityProgress["skiLifts"]> = {};
  let any = false;
  for (const [k, v] of Object.entries(raw)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || !v || typeof v !== "object") continue;
    const sc = Number((v as { summitCell?: unknown }).summitCell);
    if (!Number.isInteger(sc) || sc < 0) continue;
    const model = Number((v as { model?: unknown }).model);
    const light = Number((v as { light?: unknown }).light);
    const name = cleanLiftName((v as { name?: unknown }).name);
    const color = Number((v as { color?: unknown }).color);
    const rawRun = (v as { run?: unknown }).run;
    const isRun = (it: unknown): it is number[] => Array.isArray(it) && it.length >= 6 && it.length <= 72 && it.length % 3 === 0 && it.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2000);
    const run = isRun(rawRun) ? [...rawRun] : null;
    const rawMore = (v as { more?: unknown }).more;
    const more = Array.isArray(rawMore) ? rawMore.filter(isRun).slice(0, MORE_RUNS).map((it) => [...it]) : [];
    const nodes = cleanLiftNodes((v as { nodes?: unknown }).nodes);
    out[idx] = { summitCell: sc, ...(run ? { run } : {}), ...(more.length > 0 ? { more } : {}), ...(nodes && nodes.length > 0 ? { nodes } : {}), ...(Array.isArray((v as { runNames?: unknown }).runNames) && ((v as { runNames: unknown[] }).runNames).some((n) => typeof n === "string" && n.trim().length > 0) ? { runNames: ((v as { runNames: unknown[] }).runNames).slice(0, MORE_RUNS + 1).map((n) => (typeof n === "string" && n.trim() ? n.trim().slice(0, 28) : null)) } : {}), ...(Number.isInteger(model) && model > 0 && model < 16 ? { model } : {}), ...(Number.isInteger(light) && light > 0 && light <= 3 ? { light } : {}), ...(name ? { name } : {}), ...((v as { branch?: unknown }).branch === true ? { branch: true } : {}), ...(Number.isInteger(color) && color > 0 && color < FUNPARK_COLORS.length ? { color } : {}) };
    any = true;
  }
  return any ? out : undefined;
}

/** What came later: only there when it is used. */
function newer(p: Partial<CityProgress>): Pick<CityProgress, "roads" | "craft" | "barter"> {
  const out: Pick<CityProgress, "roads" | "craft" | "barter"> = {};
  const roads = cleanRoadStyles(p.roads);
  const craft = cleanCraft(p.craft);
  if (roads) out.roads = roads;
  if (craft) out.craft = craft;
  const barter = cleanBarter(p.barter);
  if (barter) out.barter = barter;
  return out;
}

export function cloneProgress(raw: unknown): CityProgress | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const p = raw as Partial<CityProgress>;
  const stats = (p.stats ?? {}) as Partial<ProgressStats>;
  const event = p.event && typeof p.event === "object" && EVENT_IDS.includes(p.event.id as EventId)
    ? { id: p.event.id as EventId, at: num(p.event.at) | 0, until: num(p.event.until) | 0 }
    : null;
  const challenge = p.challenge && typeof p.challenge === "object" && CHALLENGE_KINDS.includes(p.challenge.kind as ChallengeKind)
    ? {
      day: num(p.challenge.day) | 0,
      kind: p.challenge.kind as ChallengeKind,
      base: num(p.challenge.base),
      target: Math.max(1, num(p.challenge.target, 1)),
      reward: Math.max(0, num(p.challenge.reward)),
      done: !!p.challenge.done,
    }
    : null;
  const last = p.last && typeof p.last === "object"
    ? {
      tick: num(p.last.tick) | 0,
      kind: (["event", "rank", "ach", "challenge", "order", "zoo"].includes(p.last.kind as string) ? p.last.kind : "event") as "event",
      title: str(p.last.title, 60),
      text: str(p.last.text),
      pay: num(p.last.pay),
    }
    : null;
  return {
    v: 1,
    seeded: !!p.seeded,
    ...(p.off ? { off: true } : {}),
    rank: Math.max(0, Math.min(RANK_COUNT - 1, num(p.rank) | 0)),
    ach: num(p.ach) >>> 0,
    event,
    nextEvent: num(p.nextEvent) | 0,
    effects: Array.isArray(p.effects)
      ? p.effects.slice(0, 12).map((entry) => ({
        id: str(entry?.id, 24),
        until: num(entry?.until) | 0,
        mood: Math.max(-0.3, Math.min(0.3, num(entry?.mood))),
        mult: Math.max(0.5, Math.min(1.5, num(entry?.mult, 1))),
        flat: Math.max(0, Math.min(1000, num(entry?.flat))),
      }))
      : [],
    last,
    stats: {
      trade: Math.max(0, num(stats.trade)),
      festivals: Math.max(0, num(stats.festivals) | 0),
      storms: Math.max(0, num(stats.storms) | 0),
      events: Math.max(0, num(stats.events) | 0),
      challenges: Math.max(0, num(stats.challenges) | 0),
      mood: Math.max(0, Math.min(100, num(stats.mood))),
      happy: Math.max(0, num(stats.happy) | 0),
    },
    challenge,
    ...(p.orders ? { orders: cloneOrders(p.orders) } : {}),
    ...(p.zoo ? { zoo: cloneZoo(p.zoo) } : {}),
    ...(p.power ? (() => { const power = clonePower(p.power); return power ? { power } : {}; })() : {}),
    ...(p.sea ? (() => { const sea = cloneSea(p.sea); return sea ? { sea } : {}; })() : {}),
    ...(p.logistics ? (() => { const logistics = cloneLogistics(p.logistics); return logistics ? { logistics } : {}; })() : {}),
    ...(p.construction ? (() => { const construction = cloneConstruction(p.construction); return construction ? { construction } : {}; })() : {}),
    ...(p.wildlife ? (() => { const wildlife = cloneWildlife(p.wildlife); return wildlife ? { wildlife } : {}; })() : {}),
    ...(p.mines ? (() => { const mines = cloneMineExploration(p.mines); return mines ? { mines } : {}; })() : {}),
    ...(p.buildingRot ? (() => { const buildingRot = cloneBuildingRot(p.buildingRot); return buildingRot ? { buildingRot } : {}; })() : {}),
    ...(cleanSeason(p.season) ? { season: cleanSeason(p.season)! } : {}),
    ...(isArtId(p.flag) ? { flag: p.flag } : {}),
    ...(p.tags?.length ? { tags: cleanTags(p.tags) } : {}),
    ...(p.looks ? (() => { const looks = cleanLooks(p.looks); return looks ? { looks } : {}; })() : {}),
    ...(p.funpark ? (() => { const funpark = cloneFunpark(p.funpark); return funpark ? { funpark } : {}; })() : {}),
    ...(p.skateparks ? (() => { const skateparks = cloneSkateparks(p.skateparks); return skateparks ? { skateparks } : {}; })() : {}),
    ...(p.street?.length ? { street: cleanStreetPieces(p.street) } : {}),
    ...(p.customRails?.length ? { customRails: cleanCustomRails(p.customRails) } : {}),
    ...(p.fences ? (() => { const fences = cleanFences(p.fences); return fences ? { fences } : {}; })() : {}),
    ...(p.reefs?.length ? { reefs: cleanReefs(p.reefs) } : {}),
    ...(p.trains?.length ? { trains: cleanTrainLines(p.trains) } : {}),
    ...(p.places?.length ? { places: cleanPlaces(p.places) } : {}),
    ...(p.homes?.length ? { homes: cleanHomes(p.homes) } : {}),
    ...(p.bonds?.length ? { bonds: cleanBonds(p.bonds) } : {}),
    ...(p.passes?.length ? { passes: cleanPasses(p.passes) } : {}),
    ...(p.gasGift ? { gasGift: 1 as const } : {}),
    ...(p.couples?.length ? { couples: cleanCouples(p.couples) } : {}),
    ...(p.routes?.length ? { routes: cleanRoutes(p.routes) } : {}),
    ...(p.customRails?.length ? { customRails: cleanCustomRails(p.customRails) } : {}),
    ...(p.fests?.length ? { fests: cleanFests(p.fests) } : {}),
    ...(p.calls ? { calls: cleanCalls(p.calls)! } : {}),
    ...(p.stormDamage !== undefined ? (() => { const stormDamage = cleanStormDamage(p.stormDamage); return stormDamage ? { stormDamage } : {}; })() : {}),
    ...newer(p),
    ...(p.fishing ? (() => { const fishing = cleanFishing(p.fishing); return fishing ? { fishing } : {}; })() : {}),
    ...(p.hunting ? (() => { const hunting = cleanHunting(p.hunting); return hunting ? { hunting } : {}; })() : {}),
    ...(p.skiLifts ? (() => { const skiLifts = cloneSkiLifts(p.skiLifts); return skiLifts ? { skiLifts } : {}; })() : {}),
    ...(p.tourism ? { tourism: copyTourism(p.tourism) } : {}),
  };
}

const MAX_STOCK = 9999;

export function cloneOrders(raw: unknown): OrderBoard | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const b = raw as Partial<OrderBoard>;
  const slots: (DeliveryOrder | null)[] = [];
  const refill: number[] = [];
  for (let slot = 0; slot < ORDER_SLOTS; slot += 1) {
    const entry = Array.isArray(b.slots) ? b.slots[slot] : null;
    slots.push(entry && typeof entry === "object" ? cloneOrder(entry) : null);
    refill.push(Array.isArray(b.refill) ? num(b.refill[slot]) | 0 : 0);
  }
  const last = b.lastDone && typeof b.lastDone === "object"
    ? {
      tick: num(b.lastDone.tick) | 0,
      id: num(b.lastDone.id) >>> 0,
      slot: Math.max(0, Math.min(ORDER_SLOTS - 1, num(b.lastDone.slot) | 0)),
      who: Math.max(0, Math.min(63, num(b.lastDone.who) | 0)),
      reward: Math.max(0, Math.min(1_000_000, num(b.lastDone.reward))),
      express: !!b.lastDone.express,
    }
    : null;
  return {
    slots,
    refill,
    goods: Math.max(0, Math.min(MAX_STOCK, num(b.goods))),
    fish: Math.max(0, Math.min(MAX_STOCK, num(b.fish))),
    seq: num(b.seq) >>> 0,
    done: num(b.done) >>> 0,
    missed: num(b.missed) >>> 0,
    earned: Math.max(0, num(b.earned)),
    lastDone: last,
  };
}

function cloneOrder(raw: Partial<DeliveryOrder>): DeliveryOrder | null {
  const lines = Array.isArray(raw.lines)
    ? raw.lines
      .filter((line) => line && ORDER_GOODS.includes(line.good as OrderGood))
      .slice(0, 3)
      .map((line) => ({ good: line.good as OrderGood, amount: Math.max(1, Math.min(MAX_STOCK, num(line.amount, 1) | 0)) }))
    : [];
  if (lines.length === 0) return null;
  return {
    id: num(raw.id) >>> 0,
    who: Math.max(0, Math.min(63, num(raw.who) | 0)),
    lines,
    reward: Math.max(0, Math.min(1_000_000, num(raw.reward) | 0)),
    at: num(raw.at) | 0,
    until: num(raw.until) | 0,
    big: !!raw.big,
  };
}



/** Structural copy so progressState does not import tourism.ts at runtime (cycle via catalog/types). */
function copyTourism(raw: unknown): NonNullable<CityProgress["tourism"]> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const t = raw as NonNullable<CityProgress["tourism"]>;
  const roleOk = (value: unknown) => value === "janitor" || value === "artist" || value === "mascot" || value === "ranger";
  const parkRole = (value: unknown) => value === "janitor" || value === "artist" || value === "mascot";
  const num = (value: unknown) => typeof value === "number" && Number.isFinite(value);
  const trainees = Array.isArray(t.trainees)
    ? t.trainees.slice(0, 64).flatMap((row) => {
      if (!row || !num(row.home) || !num(row.slot) || row.slot < 0 || row.slot > 7) return [];
      const entry: NonNullable<CityProgress["tourism"]>["trainees"][number] = { home: row.home | 0, slot: row.slot | 0 };
      if (roleOk(row.role)) entry.role = row.role;
      if (num(row.readyAt)) entry.readyAt = (row.readyAt as number) | 0;
      return [entry];
    })
    : [];
  const pool = Array.isArray(t.pool)
    ? t.pool.slice(0, 64).flatMap((row) => {
      if (!row || !roleOk(row.role)) return [];
      const entry: NonNullable<CityProgress["tourism"]>["pool"][number] = { role: row.role };
      if (typeof row.name === "string" && row.name) entry.name = row.name.slice(0, 24);
      if (num(row.home)) entry.home = (row.home as number) | 0;
      if (num(row.slot) && (row.slot as number) >= 0 && (row.slot as number) <= 7) entry.slot = (row.slot as number) | 0;
      return [entry];
    })
    : [];
  const hired = Array.isArray(t.hired)
    ? t.hired.slice(0, 64).flatMap((row) => {
      if (!row || !parkRole(row.role) || typeof row.name !== "string" || !row.name) return [];
      const entry: NonNullable<CityProgress["tourism"]>["hired"][number] = { role: row.role, name: row.name.slice(0, 24) };
      if (num(row.home)) entry.home = (row.home as number) | 0;
      if (num(row.slot) && (row.slot as number) >= 0 && (row.slot as number) <= 7) entry.slot = (row.slot as number) | 0;
      return [entry];
    })
    : [];
  const postings = Array.isArray(t.postings)
    ? t.postings.slice(0, 8).flatMap((row) => {
      if (!row || !roleOk(row.role) || !num(row.started) || !num(row.readyAt)) return [];
      const out: NonNullable<CityProgress["tourism"]>["postings"][number] = { role: row.role, started: row.started | 0, readyAt: row.readyAt | 0, status: row.status === "applied" ? "applied" : "waiting" };
      const a = row.applicant;
      if (a && num(a.home) && num(a.slot) && typeof a.name === "string" && a.name) out.applicant = { home: a.home | 0, slot: a.slot | 0, name: a.name.slice(0, 24) };
      return [out];
    })
    : [];
  return { trainees, pool, hired, postings };
}

export function ensureProgress(city: CityState): CityProgress {
  if (!city.progress) city.progress = freshProgress(city.tick);
  return city.progress;
}

export function cloneMineExploration(raw: unknown): MineExplorationState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const src = (raw as Partial<MineExplorationState>).cells;
  if (!src || typeof src !== "object") return undefined;
  const cells: Record<string, MineCellExplore> = {};
  let count = 0;
  for (const [k, v] of Object.entries(src)) {
    if (count >= 64) break;
    if (!/^[0-9]{1,6}$/.test(k) || !v || typeof v !== "object") continue;
    const entry = v as Partial<MineCellExplore>;
    const blasted = (num(entry.blasted) | 0) & 0xff;
    const discovered = ((num(entry.discovered) | 0) & 0xff) & blasted;
    if (blasted === 0 && discovered === 0) continue;
    cells[k] = { blasted, discovered };
    count += 1;
  }
  return count > 0 ? { cells } : undefined;
}

function cloneBuildingRot(raw: unknown): Record<number, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cell = Number(key);
    if (!Number.isInteger(cell) || cell < 0 || cell >= 65536) continue;
    if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3) {
      out[cell] = value;
      count += 1;
    }
  }
  return count > 0 ? out : undefined;
}
