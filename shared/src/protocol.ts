import { cleanLook, LOOK_CELLS_MAX } from "./looks.ts";
import { cleanStormDamageChanges } from "./stormDamage.ts";
import { isHuntingGearId, isHuntingSpeciesId } from "./hunting.ts";
import { cleanTag } from "./tags.ts";
import { MINE_PASSAGE_COUNT, isMineMaterial } from "./mine.ts";
import type { CellPatch } from "./cellDelta.ts";
import { buildingInfo, serviceInfo, tradeDeal } from "./catalog.ts";
import { isHouseUpgradeId, type HouseUpgradeId } from "./construction.ts";
import { cleanFunparkTune } from "./funparkTune.ts";
import { REEF_KINDS } from "./reefs.ts";
import { cleanSkateExt, cleanSkatePieces, cleanStreetPieces } from "./skatePieces.ts";
import { LIFT_MODELS } from "./ski.ts";
import { cleanRunPoints } from "./piste.ts";
import { cleanTrainLine } from "./monorail.ts";
import { cleanPlace } from "./places.ts";
import { OWNER, cleanHome } from "./home.ts";
import { cleanBond } from "./bonds.ts";
import { isPassOwner, isStamp } from "./passes.ts";
import { cleanRoadStyle, ROAD_STYLE_CELLS } from "./roadStyle.ts";
import { barterDay, DEALS_A_DAY } from "./barter.ts";
import { recipeById } from "./craft.ts";
import { baitById, fishSpeciesById } from "./fishing.ts";
import { cleanCouple } from "./couples.ts";
import { cleanRoute } from "./boatRoutes.ts";
import { cleanCustomRail } from "./customRails.ts";
import { FENCE_LINE, fenceValid } from "./fences.ts";
import { isFestKind } from "./festState.ts";
import { parseCallOp } from "./callState.ts";
import { cleanLiftName, cleanLiftNodes, MORE_RUNS } from "./progressState.ts";
import { FUNPARK_COLORS } from "./funparkTune.ts";
import { TERRAIN_BRUSH_MAX } from "./terraforming.ts";
import { parseZooOp } from "./zoo.ts";
import type { SeaOp } from "./sea.ts";
import { isArtId } from "./art.ts";
import { SEA_ANIMALS, type SeaAnimalKind } from "./seaAnimals.ts";
import { isSpread, SPREAD_MAX, Zone, type Command, type PublicPlayer, type ServiceId, type SimMeta, type ZoneId } from "./types.ts";

export interface JoinPayload {
  room: string;
  name: string;
  level?: number;
  clientId?: string;
  profileId?: string;
}

export type LevelOutcome = "playing" | "won" | "lost";

export interface LevelSync {
  id: number;
  startedTick: number;
  outcome: LevelOutcome;
}

export interface WelcomePayload {
  playerId: string;
  slot: number;
  room: string;
  players: PublicPlayer[];
  level: number | null;
  chat: ChatMessage[];
  /** Built cells in the room's city (0 = empty map). Lets a client compare with its own save. */
  substance?: number;
  /** The room's city is empty, so a client may seed it from its local save (`seed`). */
  seedable?: boolean;
}

export interface ChatMessage {
  id: string;
  playerId: string;
  name: string;
  text: string;
  at: number;
}

export const CHAT_MAX = 180;
export const CHAT_HISTORY = 40;

export interface StatePayload {
  meta: SimMeta;
  /** The whole map, or missing when `patch` carries the changes. */
  cells?: Uint8Array;
  /** Number of the map in `cells`. */
  seq?: number;
  patch?: CellPatch;
  level?: LevelSync | null;
  /** 0.137: room game speed and the shared animation clock (all players in sync). */
  clock?: SpeedClock;
}

/** 0.137: global game speed — Pause, 0,5×, 1×, 2×. */
export type GameSpeed = 0 | 0.5 | 1 | 2;
export const GAME_SPEEDS: readonly GameSpeed[] = [0, 0.5, 1, 2];

/**
 * Shared animation clock: game seconds = anchorGame + (wall seconds − anchorWall) × speed.
 * `serverNow` (ms) lets clients correct their own clock offset.
 */
export interface SpeedClock {
  speed: GameSpeed;
  anchorWall: number;
  anchorGame: number;
  serverNow: number;
  /** Name of the player who changed it last (for a short toast). */
  by?: string;
}

export function cleanSpeed(value: unknown): GameSpeed | null {
  const n = Number(value);
  return (GAME_SPEEDS as readonly number[]).includes(n) ? (n as GameSpeed) : null;
}

export interface ClientCommand {
  id: string;
  command: Command;
}

export interface CommandResult {
  id: string;
  ok: boolean;
  reason?: string;
  spent: number;
  rejected: number[];
}

export interface LockSnapshot {
  locks: { cell: number; playerId: string }[];
}

/** 0.207: Real-time multiplayer snowboarder pose broadcast over the room socket. */
export interface SnowboardPosePayload {
  playerId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  trick: string;
  grinding: boolean;
  airborne: boolean;
  lookSeed: number;
  /** What the player is on, a snowboard if missing. */
  gear?: "cable" | "skate" | "walk" | "surf" | "pitbike" | "lift" | "angel" | "dive" | "air" | "jetski" | "dolphin" | "kite" | "sail" | "boat" | "car" | "bmx" | "sled" | "guest";
  /** Rides along: id of the player who drives. */
  host?: string;
  /** Design on the board or bike, index in BOARD_STYLES, 0 if missing. */
  board?: number;
  /** Index in SNOW_KITS, 0 if missing. */
  kit?: number;
  /** On the chairlift: which lift, metres from the valley, place on the bench. */
  lift?: { cell: number; along: number; seat: number };
  /** Snowboard on the rope of a snowmobile: of the friend `host`, or of a driver who is only there for this player. Surfboard: of the jetski of `host`. */
  tow?: { x: number; z: number; yaw: number; host?: string };
  active: boolean;
}

export function cleanRoom(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const room = value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24);
  return room.length >= 2 ? room : null;
}

export function cleanClientId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim().slice(0, 64);
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id) ? id : null;
}

/** Local profile id (`p-…`), never a display name. */
export function cleanProfileId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim().slice(0, 24);
  return /^p-[a-zA-Z0-9]{4,22}$/.test(id) ? id : null;
}

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "Spieler";
  const name = value.trim().replace(/\s+/g, " ").slice(0, 18);
  return name.length > 0 ? name : "Spieler";
}

export interface StreetNews {
  lots: [index: number, bays: (string | null)[]][];
  search: string[];
  misses: number;
  crashes: number[];
}

/** Checks what one player tells the others about parked cars and crashes. */
export function cleanStreetNews(value: unknown, cells: number): StreetNews | null {
  if (!value || typeof value !== "object") return null;
  const body = value as Record<string, unknown>;
  const cell = (entry: unknown): entry is number => Number.isInteger(entry) && (entry as number) >= 0 && (entry as number) < cells;
  const car = (entry: unknown): entry is string => typeof entry === "string" && entry.length > 0 && entry.length <= 48;
  if (!Array.isArray(body.lots) || body.lots.length > 60) return null;
  const lots: StreetNews["lots"] = [];
  for (const entry of body.lots) {
    if (!Array.isArray(entry) || !cell(entry[0]) || !Array.isArray(entry[1]) || entry[1].length > 12) return null;
    lots.push([entry[0], entry[1].map((id: unknown) => (car(id) ? id : null))]);
  }
  return {
    lots,
    search: Array.isArray(body.search) ? body.search.filter(car).slice(0, 14) : [],
    misses: Number.isInteger(body.misses) ? Math.max(0, Math.min(1e6, body.misses as number)) : 0,
    crashes: Array.isArray(body.crashes) ? body.crashes.filter(cell).slice(0, 6) : [],
  };
}

export function cleanChat(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
  return text.length > 0 ? text : null;
}

/** Visible coop activity line (ride menu, build tool, …). */
export function cleanDoing(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 42);
}

/** Coop focus key for shared highlights (`flat:3`, `coaster:1`, …). */
export function cleanFocus(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim().toLowerCase().replace(/[^a-z0-9:_-]/g, "").slice(0, 32);
}

/** Coaster id for coop Mitfahren (−1 = not riding). */
export function cleanRideId(value: unknown): number {
  const id = Math.floor(Number(value));
  if (!Number.isFinite(id) || id < 0 || id > 999) return -1;
  return id;
}

/** Seat index on a coaster (0…31); −1 when not riding. */
export function cleanRideSeat(value: unknown): number {
  const seat = Math.floor(Number(value));
  if (!Number.isFinite(seat) || seat < 0 || seat > 31) return -1;
  return seat;
}

export interface CursorPayload {
  playerId: string;
  name: string;
  x: number;
  z: number;
}

export function parseCursor(raw: unknown): CursorPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as { playerId?: unknown; name?: unknown; x?: unknown; z?: unknown };
  const playerId = typeof body.playerId === "string" ? body.playerId.slice(0, 64) : "";
  const x = Number(body.x);
  const z = Number(body.z);
  if (!playerId || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  return {
    playerId,
    name: cleanName(body.name),
    x: Math.max(-800, Math.min(800, x)),
    z: Math.max(-800, Math.min(800, z)),
  };
}

export function parseChatMessage(raw: unknown): ChatMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as { id?: unknown; playerId?: unknown; name?: unknown; text?: unknown; at?: unknown };
  const text = cleanChat(body.text);
  if (!text || typeof body.id !== "string" || body.id.length === 0) return null;
  if (typeof body.playerId !== "string" || body.playerId.length === 0) return null;
  const at = Number(body.at);
  return {
    id: body.id.slice(0, 64),
    playerId: body.playerId.slice(0, 64),
    name: cleanName(body.name),
    text,
    at: Number.isFinite(at) ? at : Date.now(),
  };
}

function parseSeaOp(raw: unknown): SeaOp | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const int = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 0x7fffffff;
  const num = (value: unknown) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 100000;
  const who = typeof r.who === "string" ? r.who.slice(0, 24) : "";
  switch (r.op) {
    case "build": return int(r.harbor) ? { op: "build", harbor: r.harbor as number, who } : null;
    case "move": return int(r.boat) && num(r.x) && num(r.z) ? { op: "move", boat: r.boat as number, x: r.x as number, z: r.z as number } : null;
    case "home": return int(r.boat) ? { op: "home", boat: r.boat as number } : null;
    case "dive": return int(r.boat) ? { op: "dive", boat: r.boat as number, who, on: r.on === true } : null;
    case "catch": return int(r.boat) && typeof r.species === "string" ? { op: "catch", boat: r.boat as number, species: r.species.slice(0, 16), ...(int(r.into) ? { into: r.into as number } : {}) } : null;
    case "find": return int(r.boat) && typeof r.id === "string" ? { op: "find", boat: r.boat as number, id: r.id.slice(0, 8), ...(int(r.into) ? { into: r.into as number } : {}) } : null;
    case "bounty": return int(r.boat) ? { op: "bounty", boat: r.boat as number } : null;
    case "sell": return int(r.boat) ? { op: "sell", boat: r.boat as number } : null;
    case "keep": return int(r.boat) && Array.isArray(r.species) && r.species.length <= 12 && r.species.every((id) => typeof id === "string") ? { op: "keep", boat: r.boat as number, species: r.species.map((id: string) => id.slice(0, 16)), who } : null;
    case "untank": return int(r.fish) ? { op: "untank", fish: r.fish as number } : null;
    case "photo": return SEA_ANIMALS.includes(r.kind as SeaAnimalKind) ? { op: "photo", kind: r.kind as SeaAnimalKind } : null;
    case "scrap": return int(r.boat) ? { op: "scrap", boat: r.boat as number } : null;
    default: return null;
  }
}

export function parseCommand(raw: unknown): Command | null {
  if (!raw || typeof raw !== "object") return null;
  const command = raw as { type?: unknown; cells?: unknown; zone?: unknown; index?: unknown; kind?: unknown; value?: unknown; workplace?: unknown; home?: unknown; from?: unknown; to?: unknown; slot?: unknown; deal?: unknown; action?: unknown; layer?: unknown; event?: unknown; option?: unknown; id?: unknown; on?: unknown; mode?: unknown; passage?: unknown; material?: unknown; full?: unknown };
  if (command.type === "road" || command.type === "dirt" || command.type === "avenue" || command.type === "bridge" || command.type === "fill" || command.type === "bulldoze" || command.type === "line" || command.type === "pipe") {
    if (!Array.isArray(command.cells)) return null;
    return { type: command.type, cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[] };
  }
  if (command.type === "strip") {
    if (!Array.isArray(command.cells) || (command.layer !== "line" && command.layer !== "pipe")) return null;
    return {
      type: "strip",
      layer: command.layer,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
    };
  }
  if (command.type === "train") {
    const raw_ = (raw as { line?: unknown }).line;
    const line = raw_ === null ? null : cleanTrainLine(raw_);
    if (!Number.isInteger(command.id) || (raw_ !== null && (!line || line.id !== command.id))) return null;
    return { type: "train", id: command.id as number, line };
  }
  if (command.type === "place") {
    const raw_ = (raw as { place?: unknown }).place;
    const place = raw_ === null ? null : cleanPlace(raw_);
    if (!Number.isInteger(command.id) || (raw_ !== null && (!place || place.id !== command.id))) return null;
    return { type: "place", id: command.id as number, place };
  }
  if (command.type === "home") {
    const { owner, home: raw_, place, rot } = raw as { owner?: unknown; home?: unknown; place?: unknown; rot?: unknown };
    const home = cleanHome(raw_);
    if (typeof owner !== "string" || !OWNER.test(owner) || home?.owner !== owner) return null;
    return { type: "home", owner, home, ...(place === true ? { place: true as const } : {}), ...(Number.isInteger(rot) ? { rot: (((rot as number) % 4) + 4) % 4 } : {}) };
  }
  if (command.type === "wed") {
    const { pair, x, z } = raw as { pair?: unknown; x?: unknown; z?: unknown };
    const couple = cleanCouple(pair);
    return couple && typeof x === "number" && typeof z === "number" && Math.abs(x) <= 1500 && Math.abs(z) <= 1500 ? { type: "wed", pair: couple, x, z } : null;
  }
  if (command.type === "part") {
    const { who } = raw as { who?: unknown };
    return typeof who === "string" && OWNER.test(who) ? { type: "part", who } : null;
  }
  if (command.type === "bond") {
    const bond = cleanBond((raw as { bond?: unknown }).bond);
    return bond ? { type: "bond", bond } : null;
  }
  if (command.type === "stormDamage") {
    const changes = cleanStormDamageChanges((raw as { changes?: unknown }).changes);
    return changes ? { type: "stormDamage", changes } : null;
  }
  if (command.type === "hunting") {
    const { op, gear, kind, kg, cm, points, stock } = raw as {
      op?: unknown; gear?: unknown; kind?: unknown; kg?: unknown; cm?: unknown; points?: unknown; stock?: unknown;
    };
    if ((op === "buy" || op === "equip") && isHuntingGearId(gear)) {
      return { type: "hunting", op, gear };
    }
    if (
      op === "catch" &&
      isHuntingSpeciesId(kind) &&
      typeof kg === "number" && Number.isFinite(kg) && kg > 0 && kg <= 1000 &&
      typeof cm === "number" && Number.isFinite(cm) && cm > 0 && cm <= 500 &&
      typeof points === "number" && Number.isFinite(points) && points >= 0 && points <= 100_000 &&
      typeof stock === "number" && Number.isFinite(stock) && stock >= 0 && stock <= 1
    ) {
      return { type: "hunting", op: "catch", kind, kg, cm, points: Math.round(points), stock };
    }
    return null;
  }
  if (command.type === "roadStyle") {
    const { cells, style } = raw as { cells?: unknown; style?: unknown };
    const clean = cleanRoadStyle(style);
    if (clean === null || !Array.isArray(cells) || cells.length < 1 || cells.length > ROAD_STYLE_CELLS || !cells.every((cell) => Number.isInteger(cell) && cell >= 0)) return null;
    return { type: "roadStyle", cells: cells as number[], style: clean };
  }
  if (command.type === "craft") {
    const recipe = recipeById((raw as { id?: unknown }).id);
    return recipe ? { type: "craft", id: recipe.id } : null;
  }
  if (command.type === "barter") {
    const { day, deal } = raw as { day?: unknown; deal?: unknown };
    const today = barterDay(Date.now());
    return Number.isInteger(day) && Math.abs((day as number) - today) <= 1 && Number.isInteger(deal) && (deal as number) >= 0 && (deal as number) < DEALS_A_DAY ? { type: "barter", day: day as number, deal: deal as number } : null;
  }
  if (command.type === "fishing") {
    const { op, bait, species, cm, kg } = raw as { op?: unknown; bait?: unknown; species?: unknown; cm?: unknown; kg?: unknown };
    if (op === "buy" && baitById(bait)) return { type: "fishing", op: "buy", bait: bait as string };
    if (
      op === "catch" &&
      fishSpeciesById(species) &&
      baitById(bait) &&
      typeof cm === "number" && Number.isFinite(cm) && cm > 0 && cm <= 500 &&
      typeof kg === "number" && Number.isFinite(kg) && kg > 0 && kg <= 500
    ) {
      return { type: "fishing", op: "catch", species: species as string, cm, kg, bait: bait as string };
    }
    return null;
  }
  if (command.type === "stamp") {
    const { who, id } = raw as { who?: unknown; id?: unknown };
    return isPassOwner(who) && isStamp(id) ? { type: "stamp", who, id } : null;
  }
  if (command.type === "fuel") {
    const { act, cell, litres } = raw as { act?: unknown; cell?: unknown; litres?: unknown };
    if ((act !== "pump" && act !== "tow" && act !== "gift") || !Number.isInteger(cell) || typeof litres !== "number" || !(litres >= 0 && litres <= 60)) return null;
    return { type: "fuel", act, cell: cell as number, litres };
  }
  if (command.type === "flag") {
    const { art } = raw as { art?: unknown };
    return art === null || isArtId(art) ? { type: "flag", art } : null;
  }
  if (command.type === "tag") {
    const { tag: raw_, drop } = raw as { tag?: unknown; drop?: unknown };
    if (Number.isInteger(drop)) return { type: "tag", drop: drop as number };
    const tag = cleanTag(raw_);
    return tag ? { type: "tag", tag } : null;
  }
  if (command.type === "look") {
    const { cells, look: raw_ } = raw as { cells?: unknown; look?: unknown };
    const look = cleanLook(raw_);
    if (!Array.isArray(cells) || cells.length === 0 || cells.length > LOOK_CELLS_MAX || !cells.every((cell) => Number.isInteger(cell) && cell >= 0) || (raw_ !== null && !look)) return null;
    return { type: "look", cells: cells as number[], look };
  }
  if (command.type === "route") {
    const raw_ = (raw as { route?: unknown }).route;
    const route = raw_ === null ? null : cleanRoute(raw_);
    if (!Number.isInteger(command.id) || (raw_ !== null && (!route || route.id !== command.id))) return null;
    return { type: "route", id: command.id as number, route };
  }
  if (command.type === "terraform") {
    const rawTf = raw as { tx?: unknown; tz?: unknown; radius?: unknown; mode?: unknown; strength?: unknown; targetY?: unknown; material?: unknown };
    const mode = rawTf.mode;
    if (mode !== "raise" && mode !== "lower" && mode !== "flatten" && mode !== "waterpit" && mode !== "paint" && mode !== "peak" && mode !== "ridge" && mode !== "terrace" && mode !== "smooth" && mode !== "clear" && mode !== "grow") return null;
    if (typeof rawTf.tx !== "number" || !Number.isFinite(rawTf.tx)) return null;
    if (typeof rawTf.tz !== "number" || !Number.isFinite(rawTf.tz)) return null;
    if (typeof rawTf.radius !== "number" || !Number.isFinite(rawTf.radius)) return null;
    const strength = typeof rawTf.strength === "number" && Number.isFinite(rawTf.strength) ? Math.max(0.1, Math.min(3, rawTf.strength)) : undefined;
    const targetY = typeof rawTf.targetY === "number" && Number.isFinite(rawTf.targetY) ? Math.max(-2, Math.min(240, rawTf.targetY)) : undefined;
    const mat = rawTf.material;
    const material = mat === 1 || mat === 2 || mat === 3 || mat === 4 ? mat : undefined;
    return {
      type: "terraform",
      tx: rawTf.tx,
      tz: rawTf.tz,
      radius: Math.max(0.45, Math.min(TERRAIN_BRUSH_MAX, rawTf.radius)),
      mode,
      ...(strength !== undefined ? { strength } : {}),
      ...(targetY !== undefined ? { targetY } : {}),
      ...(material !== undefined ? { material } : {}),
    };
  }
  if (command.type === "sculpt") {
    if (!Array.isArray(command.cells)) return null;
    const mode = (raw as { mode?: unknown }).mode;
    if (mode !== "flat" && mode !== "raise") return null;
    return {
      type: "sculpt",
      mode,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
    };
  }
  if (command.type === "build") {
    if (!Array.isArray(command.cells) || typeof command.kind !== "string" || !buildingInfo(command.kind)) return null;
    const rot = (raw as { rot?: unknown }).rot;
    if (rot !== undefined && (!Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3)) return null;
    return {
      type: "build",
      kind: command.kind,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
      ...(typeof rot === "number" ? { rot } : {}),
    };
  }
  if (command.type === "zone") {
    if (!Array.isArray(command.cells)) return null;
    const zone = command.zone;
    if (zone !== Zone.Residential && zone !== Zone.Commercial && zone !== Zone.Industrial) return null;
    return {
      type: "zone",
      zone: zone as ZoneId,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
    };
  }
  if (command.type === "service") {
    if (!Number.isInteger(command.index)) return null;
    if (typeof command.kind !== "number" || !serviceInfo(command.kind)) return null;
    const rot = (raw as { rot?: unknown }).rot;
    if (rot !== undefined && (!Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3)) return null;
    const summitCell = (raw as { summitCell?: unknown }).summitCell;
    if (summitCell !== undefined && (!Number.isInteger(summitCell) || (summitCell as number) < 0)) return null;
    const liftModel = (raw as { liftModel?: unknown }).liftModel;
    if (liftModel !== undefined && (!Number.isInteger(liftModel) || !LIFT_MODELS[liftModel as number])) return null;
    const tune = cleanFunparkTune((raw as { tune?: unknown }).tune);
    return {
      type: "service",
      index: command.index as number,
      kind: command.kind as ServiceId,
      ...(typeof rot === "number" ? { rot } : {}),
      ...(typeof summitCell === "number" ? { summitCell } : {}),
      ...(typeof liftModel === "number" ? { liftModel } : {}),
      ...((raw as { branch?: unknown }).branch === true ? { branch: true } : {}),
      ...(tune ? { tune } : {}),
      ...(isSpread(command.kind as number) && Array.isArray((raw as { cells?: unknown }).cells) ? { cells: ((raw as { cells: unknown[] }).cells).filter((cell): cell is number => Number.isInteger(cell) && (cell as number) >= 0).slice(0, SPREAD_MAX) } : {}),
    };
  }
  if (command.type === "budget") {
    if (!Number.isInteger(command.index) || !Number.isInteger(command.value)) return null;
    return { type: "budget", index: command.index as number, value: command.value as number };
  }
  if (command.type === "move") {
    const from = Number(command.from);
    const to = Number(command.to);
    if (!Number.isInteger(from) || !Number.isInteger(to)) return null;
    return { type: "move", from, to };
  }
  if (command.type === "power") {
    const { action, on, order, stars } = raw as { action?: unknown; on?: unknown; order?: unknown; stars?: unknown };
    if (action === "sell" && typeof on === "boolean") return { type: "power", action, on };
    if (action === "order" && Number.isInteger(order) && (order as number) >= 0 && (order as number) < 9) return { type: "power", action, order: order as number };
    if (action === "boost" && Number.isInteger(stars) && (stars as number) >= 1 && (stars as number) <= 3) return { type: "power", action, stars: stars as number };
    return null;
  }
  if (command.type === "liftLight") return Number.isInteger(command.index) ? { type: "liftLight", index: command.index as number } : null;
  if (command.type === "liftStyle") {
    const { name, color, runIndex, runName } = raw as { name?: unknown; color?: unknown; runIndex?: unknown; runName?: unknown };
    const painted = Number.isInteger(color) && (color as number) >= 0 && (color as number) < FUNPARK_COLORS.length;
    const hasRunRename = Number.isInteger(runIndex) && (runIndex as number) >= 0 && (runIndex as number) <= MORE_RUNS && typeof runName === "string";
    if (!Number.isInteger(command.index) || (typeof name !== "string" && !painted && !hasRunRename)) return null;
    return {
      type: "liftStyle",
      index: command.index as number,
      ...(typeof name === "string" ? { name: cleanLiftName(name) } : {}),
      ...(painted ? { color: color as number } : {}),
      ...(hasRunRename ? { runIndex: runIndex as number, runName: cleanLiftName(runName as string) } : {}),
    };
  }
  if (command.type === "liftEdit") {
    if (!Number.isInteger(command.index) || (command.index as number) < 0) return null;
    const summitCell = (raw as { summitCell?: unknown }).summitCell;
    if (!Number.isInteger(summitCell) || (summitCell as number) < 0) return null;
    const rawNodes = (raw as { nodes?: unknown }).nodes;
    const rawValley = (raw as { valleyCell?: unknown }).valleyCell;
    let valleyCell: number | undefined;
    if (rawValley !== undefined) {
      if (!Number.isInteger(rawValley) || (rawValley as number) < 0) return null;
      valleyCell = rawValley as number;
    }
    const valleyPart = valleyCell === undefined ? {} : { valleyCell };
    if (rawNodes === undefined || rawNodes === null) {
      return { type: "liftEdit", index: command.index as number, summitCell: summitCell as number, ...(rawNodes === null ? { nodes: null } : {}), ...valleyPart };
    }
    const nodes = cleanLiftNodes(rawNodes);
    if (!nodes) return null;
    return { type: "liftEdit", index: command.index as number, summitCell: summitCell as number, nodes, ...valleyPart };
  }
  if (command.type === "piste") {
    const raws = (raw as { points?: unknown }).points;
    const points = raws === null ? null : cleanRunPoints(raws);
    const { run } = raw as { run?: unknown };
    if (run !== undefined && (!Number.isInteger(run) || (run as number) < 0 || (run as number) > MORE_RUNS)) return null;
    return Number.isInteger(command.index) && (points || raws === null) ? { type: "piste", index: command.index as number, points, ...(run ? { run: run as number } : {}) } : null;
  }
  if (command.type === "funpark") {
    if (!Number.isInteger(command.index)) return null;
    return { type: "funpark", index: command.index as number, tune: cleanFunparkTune((raw as { tune?: unknown }).tune) };
  }
  if (command.type === "skatepark") {
    const pieces = (raw as { pieces?: unknown }).pieces;
    if (!Number.isInteger(command.index) || !Array.isArray(pieces)) return null;
    const { ext: rawExt, base } = raw as { ext?: unknown; base?: { pieces?: unknown; ext?: unknown } | null };
    const ext = cleanSkateExt(rawExt);
    const from = cleanSkateExt(base?.ext);
    return { type: "skatepark", index: command.index as number, pieces: cleanSkatePieces(pieces, ext), ext, ...(base && Array.isArray(base.pieces) ? { base: { pieces: cleanSkatePieces(base.pieces, from), ext: from } } : {}) };
  }
  if (command.type === "reef") {
    const { x, z, kind } = command as { x?: unknown; z?: unknown; kind?: unknown };
    if (typeof x !== "number" || typeof z !== "number" || !(Math.abs(x) <= 4000) || !(Math.abs(z) <= 4000) || !Number.isInteger(kind) || (kind as number) < -1 || (kind as number) >= REEF_KINDS) return null;
    return { type: "reef", x, z, kind: kind as number };
  }
  if (command.type === "street") {
    const { gone, fresh } = raw as { gone?: unknown; fresh?: unknown };
    if (!Array.isArray(gone) || !Array.isArray(fresh)) return null;
    return { type: "street", gone: cleanStreetPieces(gone), fresh: cleanStreetPieces(fresh) };
  }
  if (command.type === "fence") {
    const set = (raw as { set?: unknown }).set;
    if (!Array.isArray(set) || set.length < 2 || set.length % 2 !== 0 || set.length > FENCE_LINE * 2) return null;
    if (!set.every((n, i) => Number.isInteger(n) && (i % 2 === 0 ? n >= 0 && n <= 4_000_000 : n === -1 || fenceValid(n)))) return null;
    return { type: "fence", set: set as number[] };
  }
  if (command.type === "customRail") {
    const rawRail = (raw as { rail?: unknown }).rail;
    const rail = rawRail === null ? null : cleanCustomRail(rawRail);
    if (!Number.isInteger(command.id) || (rawRail !== null && (!rail || rail.id !== command.id))) return null;
    return { type: "customRail", id: command.id as number, rail };
  }
  if (command.type === "rotate") {
    if (!Number.isInteger(command.index)) return null;
    const rot = (raw as { rot?: unknown }).rot;
    if (rot !== undefined && (!Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3)) return null;
    return { type: "rotate", index: command.index as number, ...(typeof rot === "number" ? { rot } : {}) };
  }
  if (command.type === "gift") {
    if (!Number.isInteger(command.index)) return null;
    return { type: "gift", index: command.index as number };
  }
  if (command.type === "hire") {
    if (!Number.isInteger(command.workplace) || !Number.isInteger(command.home) || !Number.isInteger(command.slot)) return null;
    if ((command.slot as number) < 0 || (command.slot as number) > 7) return null;
    return { type: "hire", workplace: command.workplace as number, home: command.home as number, slot: command.slot as number };
  }
  if (command.type === "staff") {
    if (!Number.isInteger(command.workplace) || (command.workplace as number) < -1) return null;
    return { type: "staff", workplace: command.workplace as number };
  }
  if (command.type === "trade") {
    if (!Number.isInteger(command.index) || typeof command.deal !== "string" || !tradeDeal(command.deal)) return null;
    return { type: "trade", index: command.index as number, deal: command.deal };
  }
  if (command.type === "choose") {
    if (typeof command.event !== "string" || command.event.length > 24 || !Number.isInteger(command.option)) return null;
    if ((command.option as number) < 0 || (command.option as number) > 3) return null;
    return { type: "choose", event: command.event, option: command.option as number };
  }
  if (command.type === "fest") {
    const { kind, x, z } = command as { kind?: unknown; x?: unknown; z?: unknown };
    return isFestKind(kind) && typeof x === "number" && typeof z === "number" && Math.abs(x) <= 1500 && Math.abs(z) <= 1500 ? { type: "fest", kind, x, z } : null;
  }
  if (command.type === "festEnd") return Number.isInteger(command.id) ? { type: "festEnd", id: command.id as number } : null;
  if (command.type === "call") {
    const op = parseCallOp((raw as { call?: unknown }).call);
    return op ? { type: "call", call: op } : null;
  }
  if (command.type === "relaxed") {
    if (typeof command.on !== "boolean") return null;
    return { type: "relaxed", on: command.on };
  }
  if (command.type === "zoo") {
    const op = parseZooOp((raw as { zoo?: unknown }).zoo);
    return op ? { type: "zoo", zoo: op } : null;
  }
  if (command.type === "order") {
    if (!Number.isInteger(command.slot) || !Number.isInteger(command.id)) return null;
    if ((command.slot as number) < 0 || (command.slot as number) > 2 || (command.id as number) < 0) return null;
    if (command.action !== "deliver" && command.action !== "skip") return null;
    return { type: "order", slot: command.slot as number, id: command.id as number, action: command.action };
  }
  if (command.type === "farm") {
    if (!Number.isInteger(command.index) || typeof command.action !== "string") return null;
    if (command.action !== "livestock" && command.action !== "wheat" && command.action !== "irrigation" && command.action !== "silo") return null;
    return { type: "farm", index: command.index as number, action: command.action };
  }
  if (command.type === "mine") {
    if (!Number.isInteger(command.index) || typeof command.action !== "string") return null;
    if (command.action === "blast" || command.action === "discover") {
      if (!Number.isInteger(command.passage) || (command.passage as number) < 0 || (command.passage as number) >= MINE_PASSAGE_COUNT) return null;
      return { type: "mine", index: command.index as number, action: command.action, passage: command.passage as number };
    }
    if (command.action === "toggleMat" || command.action === "harvest") {
      if (!isMineMaterial(command.material)) return null;
      return { type: "mine", index: command.index as number, action: command.action, material: command.material, ...(command.action === "harvest" && command.full === true ? { full: true } : {}) };
    }
    if (command.action !== "shaft" && command.action !== "furnace" && command.action !== "foundry" && command.action !== "smelt") return null;
    return { type: "mine", index: command.index as number, action: command.action };
  }
  if (command.type === "lumber") {
    if (!Number.isInteger(command.index) || typeof command.action !== "string") return null;
    if (command.action !== "sawmill" && command.action !== "nursery" && command.action !== "timberyard" && command.action !== "sell") return null;
    return { type: "lumber", index: command.index as number, action: command.action };
  }
  if (command.type === "logistics") {
    if (!Number.isInteger(command.index) || typeof command.action !== "string") return null;
    if (command.action !== "hire" && command.action !== "fire") return null;
    return { type: "logistics", index: command.index as number, action: command.action };
  }
  if (command.type === "construction") {
    if (!Number.isInteger(command.index) || typeof command.action !== "string") return null;
    if (command.action !== "hire" && command.action !== "fire") return null;
    return { type: "construction", index: command.index as number, action: command.action };
  }
  if (command.type === "houseUpgrade") {
    const upg = (raw as { upgrade?: unknown }).upgrade;
    if (!Number.isInteger(command.index) || !isHouseUpgradeId(upg)) return null;
    return { type: "houseUpgrade", index: command.index as number, upgrade: upg as HouseUpgradeId };
  }
  if (command.type === "sea") {
    const op = parseSeaOp((raw as { sea?: unknown }).sea);
    return op ? { type: "sea", sea: op } : null;
  }
  if (command.type === "tourism") {
    const role = (raw as { role?: unknown }).role;
    if (role !== "janitor" && role !== "artist" && role !== "mascot" && role !== "ranger") return null;
    if (command.action === "post" || command.action === "postcancel") {
      return { type: "tourism", action: command.action, role };
    }
    if (command.action !== "track") return null;
    if (!Number.isInteger(command.home) || !Number.isInteger(command.slot)) return null;
    if ((command.slot as number) < 0 || (command.slot as number) > 7) return null;
    return { type: "tourism", action: "track", home: command.home as number, slot: command.slot as number, role };
  }
  if (command.type === "wildlife") {
    const id = (raw as { id?: unknown }).id;
    const action = (raw as { action?: unknown }).action;
    if (typeof id !== "number" || !Number.isInteger(id) || id < 1) return null;
    if (action !== "chase" && action !== "capture") return null;
    return { type: "wildlife", id, action };
  }
  return null;
}

export function commandCells(command: Command): number[] {
  if (command.type === "terraform" || command.type === "flag" || command.type === "tag" || command.type === "reef" || command.type === "street" || command.type === "customRail" || command.type === "fence" || command.type === "train" || command.type === "place" || command.type === "home" || command.type === "bond" || command.type === "stamp" || command.type === "fuel" || command.type === "wed" || command.type === "part" || command.type === "route" || command.type === "fest" || command.type === "festEnd" || command.type === "call" || command.type === "fishing" || command.type === "stormDamage" || command.type === "hunting" || command.type === "craft" || command.type === "barter") return [];
  if (command.type === "choose" || command.type === "relaxed" || command.type === "order" || command.type === "zoo" || command.type === "sea" || command.type === "power" || command.type === "tourism" || command.type === "wildlife") return command.type === "tourism" && command.action === "track" ? [command.home] : [];
  if (command.type === "service" && command.cells?.length) return command.cells;
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm" || command.type === "mine" || command.type === "lumber" || command.type === "logistics" || command.type === "construction" || command.type === "houseUpgrade" || command.type === "rotate" || command.type === "piste" || command.type === "funpark" || command.type === "skatepark" || command.type === "liftLight" || command.type === "liftStyle") return [command.index];
  if (command.type === "liftEdit") return [command.index, command.summitCell, ...(command.valleyCell !== undefined ? [command.valleyCell] : [])];
  if (command.type === "hire") return [command.workplace, command.home];
  if (command.type === "staff") return command.workplace >= 0 ? [command.workplace] : [];
  if (command.type === "move") return [command.from, command.to];
  return command.cells;
}

/** 0.138: players per room (was 2). */
export const ROOM_MAX_PLAYERS = 4;

// 0.177: Park-Prügelei PvP protocol parsers
import type { BrawlAction, BrawlSnapshot } from "./brawl.ts";

const BRAWL_ACTIONS = new Set<BrawlAction>(["jabL", "jabR", "heavy", "dodgeL", "dodgeR", "blockStart", "blockEnd"]);

export interface BrawlJoinPayload {
  brawlId: number;
  x: number;
  z: number;
}

export function parseBrawlJoin(raw: unknown): BrawlJoinPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const body = raw as { brawlId?: unknown; x?: unknown; z?: unknown };
  const brawlId = Math.floor(Number(body.brawlId));
  const x = Number(body.x);
  const z = Number(body.z);
  if (!Number.isFinite(brawlId) || brawlId < 0 || brawlId > 1_000_000) return null;
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 500 || Math.abs(z) > 500) return null;
  return { brawlId, x, z };
}

export function parseBrawlAction(raw: unknown): BrawlAction | null {
  if (!raw || typeof raw !== "object") return null;
  const action = (raw as { action?: unknown }).action;
  if (typeof action !== "string") return null;
  return BRAWL_ACTIONS.has(action as BrawlAction) ? (action as BrawlAction) : null;
}

export function parseBrawlSnapshot(raw: unknown): BrawlSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Partial<BrawlSnapshot>;
  if (typeof s.brawlId !== "number" || !Number.isFinite(s.brawlId)) return null;
  if (typeof s.x !== "number" || typeof s.z !== "number") return null;
  if (s.phase !== "countdown" && s.phase !== "fighting" && s.phase !== "finished") return null;
  if (!s.fighters || !s.fighters.A || !s.fighters.B) return null;
  if (typeof s.fighters.A.hp !== "number" || typeof s.fighters.B.hp !== "number") return null;
  return s as BrawlSnapshot;
}
