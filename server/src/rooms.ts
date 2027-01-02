import { guestMay } from "../../shared/src/guest.ts";
import { cleanHuntingCoopMessage } from "../../shared/src/hunting.ts";
import { cleanWakePose, emptyWakeSeats, leaveWakeSeat, swapWakeSeats, takeWakeSeat, type WakeSeats } from "../../shared/src/wakeCoop.ts";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { OPEN_PROFILES } from "../../shared/src/cloudCode.ts";
import { createIsle, createShowTown, readyTown } from "../../shared/src/showTowns.ts";
import { barterDay, cleanMarketMove, playMarket } from "../../shared/src/barter.ts";
import { ensureProgress } from "../../shared/src/progressState.ts";
import { applyCommand, createCity, tierparkCells } from "../../shared/src/city.ts";
import { cleanDiveMessage } from "../../shared/src/diveCoop.ts";
import { cleanMineMessage } from "../../shared/src/mine.ts";
import { cleanLiftSeat, cleanTow } from "../../shared/src/ski.ts";
import { isleOutline, type IsleOutline } from "../../shared/src/farIsle.ts";
import { uniqueCells } from "../../shared/src/grid.ts";
import { createLevelCity, evaluateLevel, isLevelRoom, levelById, levelRoomCode, parseLevelRoom } from "../../shared/src/levels.ts";
import { cleanSpeed, parseBrawlAction, parseBrawlJoin, ROOM_MAX_PLAYERS, type GameSpeed, type SpeedClock } from "../../shared/src/protocol.ts";
import { applyBrawlAction, createBrawlMatch, forfeitBrawlFighter, joinBrawlFighterB, snapshotBrawl, stepBrawlMatch, type BrawlMatchState } from "../../shared/src/brawl.ts";
import { cleanStreetNews, CHAT_HISTORY, cleanChat, cleanClientId, cleanDoing, cleanFocus, cleanName, cleanProfileId, cleanRideId, cleanRideSeat, cleanRoom, commandCells, parseCommand, type ChatMessage, type LevelSync } from "../../shared/src/protocol.ts";
import { cleanDevTune, isPlainTune, type DevTune } from "../../shared/src/devTune.ts";
import { STREET_CELL, cleanSkateDraft } from "../../shared/src/skatePieces.ts";
import { cleanAsk, type AskFrom, type FriendOnline } from "../../shared/src/friends.ts";
import { isleName, parseIsle } from "../../shared/src/npcTowns.ts";
import { cleanWoo } from "../../shared/src/couples.ts";
import { HOME_ACTS, cleanHomeBall, cleanHomeGame, cleanHomeRoom } from "../../shared/src/homeRoom.ts";
import { buildMeta, refreshUtilities, stepSimulation } from "../../shared/src/sim.ts";
import { diffCells } from "../../shared/src/cellDelta.ts";
import { packCells, ServiceKind, writeCity, type CityState, type Command, type PublicPlayer } from "../../shared/src/types.ts";
import { EMPTY_SUBSTANCE, citySubstance, saveSubstance } from "../../shared/src/saveGuard.ts";
import { saveToCity } from "../../shared/src/save.ts";
import { homeStands } from "../../shared/src/city.ts";
import { gave, heartsOf, toggleHeart } from "../../shared/src/houseStar.ts";
import { createMarket, type MarketDesk } from "./market.ts";
import { createHearts, type HeartDesk } from "./hearts.ts";
import { readThumb, thumbUrl, cityWasDeleted, deleteCity, loadCityDetailed, peekAuth, peekSave, saveCity, savedRooms, type OnlinePlayerListing, type RoomListing } from "./persist.ts";

const MAX_PLAYERS = ROOM_MAX_PLAYERS;
/** 2 ticks/s. CITYLINE_TICK_MS speeds the server up for automated coop tests only. */
const TICK_MS = Math.max(20, Number(process.env.CITYLINE_TICK_MS) || 500);
const LOCK_MS = 5000;
/** The button is on screen for 6.2 s; the rest is for a slow line. */
const UNDO_MS = 10_000;
/** Keep an empty coop room in memory so a dropped host can rejoin without resetting the map. */
const EMPTY_ROOM_MS = 15 * 60 * 1000;
/** Clients ping every 20 s, also from background tabs. Any incoming message counts as life. */
const PRESENCE_TIMEOUT_MS = 90_000;

interface Connection {
  lastSeen: number;
  retired: boolean;
  /** Adapter pings (Cloudflare) and engine heartbeats (Node) never reach the room handlers themselves. */
  adapter?: Socket & { lastSeen?: number };
  end: () => void;
}

interface Player {
  id: string;
  clientId: string;
  /** Cloud / local profile id; same person on two devices. Never a display name. */
  profileId?: string;
  name: string;
  socket: Socket;
  slot: number;
  lookX: number;
  lookZ: number;
  doing: string;
  focus: string;
  rideId: number;
  rideSeat: number;
  /** Visiting by boat: looks and plays, builds only after somebody here said so. */
  guest?: boolean;
  /** Came over by boat and was allowed to build along. */
  helper?: boolean;
  askedAt?: number;
  avatar?: Record<string, string | number>;
  /** This client understands map changes (`patch`); older tabs always get the whole map. */
  patches: boolean;
  /** Number of the last map sent to this player, -1 = none yet. */
  cellSeq: number;
  /** The last thing this player built, for "Rückgängig" with the full price. */
  /** Loads out of a mine this player may still bring up; fills again with time. */
  mineLoads?: { left: number; at: number };
  lastBuild?: { cells: Set<number>; spent: number; at: number; park?: boolean };
}

interface Room {
  /** Last map that was sent, and its number: the next one travels as the difference to it. */
  sentCells?: Uint8Array;
  sentSeq?: number;
  code: string;
  name: string;
  city: ReturnType<typeof createCity>;
  players: Player[];
  locks: Map<number, { playerId: string; at: number }>;
  level: LevelSync | null;
  chat: ChatMessage[];
  /** Coop wakeboard: who drives, who rides. Not saved. */
  wake?: WakeSeats;
  /** Dev menu: waves, time of day and weather as the players set them. Never saved. */
  dev?: DevTune;
  emptyAt: number | null;
  /** Guests who were allowed to build, as long as the room is open. */
  helpers?: Set<string>;
  /** Photo for the main menu, taken by whoever played here last. */
  thumb?: string;
  /**
   * No readable save existed when the room was made, and nobody has built or seeded anything
   * since. A pristine room is never written to disk: a fresh empty map must not become the
   * "saved city" (that is what hid a player's real city after a server restart).
   */
  pristine: boolean;
}

export interface ImportAuth {
  key?: string;
  rev?: string;
  thumb?: string;
  /** Offered by a device by itself, nobody pressed anything. */
  shared?: boolean;
}

export type ImportResult =
  | { ok: true; rev: string; key?: string }
  | { ok: false; reason: "in_use" | "forbidden" | "stale" | "bad_city" | "deleted" };

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** 0.137: per-room game speed (Pause / 0,5× / 1× / 2×) and the shared animation clock. */
interface RoomClock {
  speed: GameSpeed;
  credit: number;
  anchorWall: number;
  anchorGame: number;
  by?: string;
}
const roomClocks = new WeakMap<object, RoomClock>();

function clockOf(room: object): RoomClock {
  let clock = roomClocks.get(room);
  if (!clock) {
    const now = Date.now() / 1000;
    clock = { speed: 1, credit: 0, anchorWall: now, anchorGame: now };
    roomClocks.set(room, clock);
  }
  return clock;
}

function setRoomSpeed(room: object, speed: GameSpeed, by?: string): void {
  const clock = clockOf(room);
  const now = Date.now() / 1000;
  clock.anchorGame = clock.anchorGame + (now - clock.anchorWall) * clock.speed;
  clock.anchorWall = now;
  clock.speed = speed;
  clock.by = by;
  if (speed === 0) clock.credit = 0;
}

function clockPayload(room: object): SpeedClock {
  const clock = clockOf(room);
  return { speed: clock.speed, anchorWall: clock.anchorWall, anchorGame: clock.anchorGame, serverNow: Date.now(), ...(clock.by ? { by: clock.by } : {}) };
}

/** 0.177: per-room authoritative Park-Prügelei 1v1 PvP / AI brawl state. */
interface RoomBrawl {
  match: BrawlMatchState;
  timer: ReturnType<typeof setInterval> | null;
  lastTick: number;
  finishedAt: number | null;
}
const roomBrawls = new WeakMap<Room, RoomBrawl>();

function broadcastBrawl(room: Room): void {
  const entry = roomBrawls.get(room);
  const payload = entry ? snapshotBrawl(entry.match) : null;
  for (const player of room.players) player.socket.emit("brawlState", payload);
}

function clearRoomBrawl(room: Room): void {
  const entry = roomBrawls.get(room);
  if (!entry) return;
  if (entry.timer) clearInterval(entry.timer);
  roomBrawls.delete(room);
  broadcastBrawl(room);
}

function startRoomBrawlLoop(room: Room, entry: RoomBrawl): void {
  if (entry.timer) clearInterval(entry.timer);
  entry.lastTick = Date.now();
  entry.timer = setInterval(() => {
    const cur = roomBrawls.get(room);
    if (!cur || cur !== entry || room.players.length === 0) {
      if (entry.timer) clearInterval(entry.timer);
      entry.timer = null;
      return;
    }
    const now = Date.now();
    const dt = Math.min(0.1, Math.max(0.01, (now - entry.lastTick) / 1000));
    entry.lastTick = now;
    if (entry.match.phase !== "finished") {
      stepBrawlMatch(entry.match, dt);
      broadcastBrawl(room);
      if ((entry.match.phase as BrawlMatchState["phase"]) === "finished") entry.finishedAt = now;
    } else if (entry.finishedAt && now - entry.finishedAt > 4500) {
      clearRoomBrawl(room);
    }
  }, 50);
}

function leaveRoomBrawl(room: Room, playerId: string): void {
  const entry = roomBrawls.get(room);
  if (!entry) return;
  const side =
    entry.match.fighters.A.playerId === playerId ? "A"
    : entry.match.fighters.B.playerId === playerId ? "B"
    : null;
  if (!side) return;
  const otherHuman = side === "A" ? entry.match.fighters.B.playerId : entry.match.fighters.A.playerId;
  if (otherHuman && entry.match.phase !== "finished") {
    forfeitBrawlFighter(entry.match, side);
    entry.finishedAt = Date.now();
    broadcastBrawl(room);
  } else {
    clearRoomBrawl(room);
  }
}

function sameHash(key: string | undefined, owner: string): boolean {
  if (!key) return false;
  const left = Buffer.from(hashKey(key), "hex");
  const right = Buffer.from(owner, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function attachCityServer(io: Server): {
  market: MarketDesk;
  hearts: HeartDesk;
  listRooms: () => RoomListing[];
  /** The photo of a city as a data URL. */
  thumbOf: (code: string) => string | null;
  /** The coarse shape of a listed city, to be seen from other islands. */
  outlineOf: (code: string) => IsleOutline | null;
  donate: (code: string, euros: number) => boolean;
  listPlayers: () => OnlinePlayerListing[];
  /** Tells everybody, and whoever joins meanwhile, that this version is being installed. Returns how many heard it. */
  announce: (version: string, ms: number) => number;
  importCity: (code: string, city: CityState, name?: string, auth?: ImportAuth) => ImportResult;
  removeCity: (code: string, ownerKey?: string) => "ok" | "missing" | "in_use" | "forbidden";
  saveAll: () => number;
} {
  const market = createMarket();
  const hearts = createHearts();
  const outlines = new Map<string, { at: number; outline: IsleOutline }>();
  const rooms = new Map<string, Room>();
  const connections = new Map<Socket, Connection>();

  const pruneStale = (): void => {
    const now = Date.now();
    for (const [socket, connection] of connections) {
      const seen = Math.max(connection.lastSeen, connection.adapter?.lastSeen ?? 0);
      if (now - seen <= PRESENCE_TIMEOUT_MS) continue;
      connection.retired = true;
      connections.delete(socket);
      connection.end();
      socket.disconnect(true);
    }
  };

  const removeConnection = (socket: Socket, replaced: boolean): void => {
    const connection = connections.get(socket);
    if (replaced) socket.emit("replaced");
    if (connection) {
      connection.retired = true;
      connections.delete(socket);
      connection.end();
    }
    socket.disconnect(true);
  };

  let coming: { version: string; until: number } | null = null;

  const timer = setInterval(() => {
    pruneStale();
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.players.length === 0) {
        if (room.emptyAt !== null && now - room.emptyAt > EMPTY_ROOM_MS) {
          if (!room.level && !room.pristine) saveCity(room.code, room.city, room.name, { keepRev: true, thumb: room.thumb });
          rooms.delete(code);
        }
        continue;
      }
      const frozen = room.level !== null && room.level.outcome !== "playing";
      if (!frozen) {
        // 0.137: game speed — 2× runs two steps per tick, 0,5× every other tick, Pause none.
        const clock = clockOf(room);
        clock.credit = Math.min(4, clock.credit + clock.speed);
        while (clock.credit >= 1) {
          clock.credit -= 1;
          stepSimulation(room.city);
          if (room.level) syncLevel(room);
          else if (room.city.tick % 8 === 0 && !room.pristine) saveCity(room.code, room.city, room.name, { thumb: room.thumb });
        }
      }
      emitState(room);
    }
  }, TICK_MS);
  timer.unref?.();

  io.on("connection", (socket) => {
    let joined: { room: Room; player: Player } | null = null;
    let disconnect: () => void = () => undefined;
    const adapter = socket as Socket & { lastSeen?: number; conn?: { on?: (event: string, handler: () => void) => unknown } };
    const connection: Connection = {
      lastSeen: Date.now(),
      retired: false,
      adapter,
      end: () => disconnect(),
    };
    adapter.conn?.on?.("heartbeat", () => {
      if (!connection.retired) connection.lastSeen = Date.now();
    });

    /** Ignores everything from a connection that was replaced or expired. */
    function on(event: string, handler: (payload: any) => void): void {
      (socket.on as (event: string, handler: (payload: any) => void) => unknown).call(socket, event, (payload: unknown) => {
        if (connection.retired) return;
        if (joined && (joined.player.socket !== socket || !joined.room.players.includes(joined.player))) return;
        connection.lastSeen = Date.now();
        handler(payload);
      });
    }

    on("join", (payload: unknown) => {
      if (joined) return;
      const body = payload as { room?: unknown; name?: unknown; level?: unknown; clientId?: unknown; profileId?: unknown; patches?: unknown };
      const wanted = Number(body?.level);
      const tagged = cleanRoom(body?.room);
      const fromLevel = Number.isInteger(wanted) ? levelRoomCode(wanted, tagged ?? "") : null;
      const code = fromLevel ?? tagged;
      if (!code) {
        socket.emit("joinError", { reason: "bad_room" });
        return;
      }
      const parsed = parseLevelRoom(code);
      const existing = rooms.get(code);
      if (existing && parsed && existing.level?.id !== parsed.level) {
        socket.emit("joinError", { reason: "level_mismatch" });
        return;
      }
      if (existing && !parsed && existing.level) {
        socket.emit("joinError", { reason: "level_mismatch" });
        return;
      }
      const room = existing ?? createRoom(code);
      const clientId = cleanClientId(body?.clientId) ?? socket.id;
      const name = cleanName(body?.name);
      const profileId = cleanProfileId(body?.profileId);
      const same = (entry: Player): boolean => entry.clientId === clientId || (!!profileId && entry.profileId === profileId);
      pruneStale();
      if (!room.players.some(same) && room.players.length >= MAX_PLAYERS) {
        socket.emit("joinError", { reason: "room_full" });
        return;
      }
      // Same clientId or same profile id replaces the old seat — never the display name alone.
      for (const other of rooms.values()) {
        for (const entry of [...other.players]) {
          if (other === room) {
            if (entry.clientId !== clientId && same(entry)) removeConnection(entry.socket, true);
          } else if (same(entry)) {
            removeConnection(entry.socket, true);
          }
        }
      }
      const seated = seatPlayer(room, socket, name, clientId, profileId, (oldSocket) => {
        const old = connections.get(oldSocket);
        if (old) {
          old.retired = true;
          connections.delete(oldSocket);
        }
      });
      if (!seated) {
        socket.emit("joinError", { reason: "room_full" });
        return;
      }
      rooms.set(code, room);
      // Settings of the dev menu survive a short gap in the connection, not the next visit
      if (room.emptyAt !== null && Date.now() - room.emptyAt > 300_000) room.dev = undefined;
      room.emptyAt = null;
      seated.patches = body?.patches === true;
      seated.cellSeq = -1;
      seated.avatar = cleanAvatar((body as { avatar?: unknown })?.avatar) ?? seated.avatar;
      // Nobody builds on an island of the computer people
      seated.guest = parseIsle(room.code) || ((body as { guest?: unknown })?.guest === true && !room.level && !room.helpers?.has(profileId ?? clientId)) ? true : undefined;
      // Came over by boat and was allowed to build along: whoever belongs here can take that back
      seated.helper = !room.level && !seated.guest && ((body as { helper?: unknown })?.helper === true || room.helpers?.has(profileId ?? clientId) === true) ? true : undefined;
      joined = { room, player: seated };
      connection.lastSeen = Date.now();
      connections.set(socket, connection);
      const { player } = joined;
      // The client missed a map: send all of it again with the next state
      on("resync", () => {
        if (player.socket === socket) player.cellSeq = -1;
      });
      socket.emit("welcome", {
        playerId: seated.id,
        slot: seated.slot,
        room: room.code,
        players: publicPlayers(room),
        level: room.level?.id ?? null,
        chat: room.chat,
        ...(room.level ? {} : seedInfo(room)),
      });
      emitState(room);
      broadcastPlayers(room);
      if (room.wake) sendWakeSeats(room);
      if (room.dev) socket.emit("peer", { k: "d", tune: room.dev });
      if (coming && coming.until > Date.now()) socket.emit("update", { version: coming.version, ms: coming.until - Date.now() });
    });

    // A client whose local save is bigger than this (empty) room hands it over. Only an empty
    // room accepts it, so nobody's live progress can be replaced this way.
    on("seed", (payload: unknown) => {
      if (!joined || joined.room.level || joined.player.guest) return;
      const { room } = joined;
      if (citySubstance(room.city) >= EMPTY_SUBSTANCE) {
        socket.emit("seedResult", { ok: false, reason: "not_empty" });
        return;
      }
      const next = saveToCity((payload as { save?: unknown } | null)?.save);
      if (!next || citySubstance(next) < EMPTY_SUBSTANCE) {
        socket.emit("seedResult", { ok: false, reason: "bad_city" });
        return;
      }
      writeCity(room.city, packCells(next), buildMeta(next));
      refreshUtilities(room.city);
      room.pristine = false;
      saveCity(room.code, room.city, room.name, { thumb: room.thumb });
      socket.emit("seedResult", { ok: true });
      emitState(room);
    });

    // 0.137: any player in the room may change the game speed; everyone gets it at once.
    let thumbAt = 0;
    on("roomThumb", (payload: unknown) => {
      if (!joined || joined.room.level || Date.now() - thumbAt < 5000) return;
      const shot = readThumb((payload as { thumb?: unknown } | null)?.thumb);
      if (!shot) return;
      thumbAt = Date.now();
      // Goes to the disk with the next save of the city
      joined.room.thumb = shot;
    });
    on("speed", (payload: unknown) => {
      if (!joined || joined.player.guest) return;
      const speed = cleanSpeed((payload as { speed?: unknown })?.speed);
      if (speed === null) return;
      setRoomSpeed(joined.room, speed, joined.player.name);
      const clock = clockPayload(joined.room);
      for (const player of joined.room.players) player.socket.emit("speed", clock);
    });

    on("chat", (payload: unknown) => {
      if (!joined) return;
      const text = cleanChat((payload as { text?: unknown })?.text);
      if (!text) return;
      const message: ChatMessage = {
        id: randomUUID(),
        playerId: joined.player.id,
        name: joined.player.name,
        text,
        at: Date.now(),
      };
      joined.room.chat.push(message);
      if (joined.room.chat.length > CHAT_HISTORY) {
        joined.room.chat.splice(0, joined.room.chat.length - CHAT_HISTORY);
      }
      for (const player of joined.room.players) player.socket.emit("chat", message);
    });

    // Everybody online, whatever city they are in
    let listedAt = 0;
    on("friends", () => {
      if (!joined || Date.now() - listedAt < 700) return;
      listedAt = Date.now();
      const { room: own, player: self } = joined;
      const list: FriendOnline[] = [];
      for (const room of rooms.values()) for (const player of room.players) {
        if (player === self || list.length >= 60) continue;
        list.push({
          id: player.id, name: player.name, city: room.level ? "Im Level" : room.name || room.code, code: room.level ? "" : room.code, doing: player.doing, players: room.players.length,
          ...(room === own ? { here: true } : room.level || room.players.length >= MAX_PLAYERS ? { shut: true } : {}),
        });
      }
      socket.emit("friends", { list });
    });
    /** Words and invitations to one person: a handful at once, then one every two seconds. */
    let asks = { left: 6, at: Date.now() };
    on("ask", (payload: unknown) => {
      if (!joined) return;
      const ask = cleanAsk(payload);
      const to = (payload as { to?: unknown } | null)?.to;
      if (!ask || typeof to !== "string") return;
      asks = { left: Math.min(6, asks.left + (Date.now() - asks.at) / 2000), at: Date.now() };
      if (asks.left < 1) return void socket.emit("askDone", { ok: false, why: "fast" });
      asks.left -= 1;
      const { room, player } = joined;
      for (const other of rooms.values()) {
        const friend = other.players.find((entry) => entry.id === to);
        if (!friend || friend === player) continue;
        friend.socket.emit("ask", { ...ask, id: player.id, name: player.name, code: room.level ? "" : room.code, city: room.name || room.code, here: other === room } satisfies AskFrom);
        return void socket.emit("askDone", { ok: true });
      }
      socket.emit("askDone", { ok: false, why: "gone" });
    });

    on("lock", (payload: unknown) => {
      if (!joined) return;
      const cells = uniqueCells(readCells(payload));
      const now = Date.now();
      releaseLocks(joined.room, joined.player.id);
      const denied: number[] = [];
      for (const cell of cells) {
        const lock = freshLock(joined.room, cell, now);
        if (lock && lock.playerId !== joined.player.id) {
          denied.push(cell);
          continue;
        }
        joined.room.locks.set(cell, { playerId: joined.player.id, at: now });
      }
      socket.emit("lockResult", { denied });
      broadcastLocks(joined.room);
    });

    on("unlock", () => {
      if (!joined) return;
      releaseLocks(joined.room, joined.player.id);
      broadcastLocks(joined.room);
    });

    on("look", (payload: unknown) => {
      if (!joined || !payload || typeof payload !== "object") return;
      const body = payload as { x?: unknown; z?: unknown; doing?: unknown; focus?: unknown; rideId?: unknown; rideSeat?: unknown; avatar?: unknown };
      let changed = false;
      const x = Number(body.x);
      const z = Number(body.z);
      if (Number.isFinite(x) && Number.isFinite(z)) {
        const lookX = Math.max(-400, Math.min(400, x));
        const lookZ = Math.max(-400, Math.min(400, z));
        if (lookX !== joined.player.lookX || lookZ !== joined.player.lookZ) {
          joined.player.lookX = lookX;
          joined.player.lookZ = lookZ;
          changed = true;
        }
      }
      if ("doing" in body) {
        const doing = cleanDoing(body.doing);
        if (doing !== joined.player.doing) {
          joined.player.doing = doing;
          changed = true;
        }
      }
      // New clothes while playing: friends see them at once
      const avatar = "avatar" in body ? cleanAvatar(body.avatar) : undefined;
      if (avatar) {
        joined.player.avatar = avatar;
        changed = true;
      }
      if ("focus" in body) {
        const focus = cleanFocus(body.focus);
        if (focus !== joined.player.focus) {
          joined.player.focus = focus;
          changed = true;
        }
      }
      if ("rideId" in body || "rideSeat" in body) {
        const rideId = cleanRideId(body.rideId);
        const rideSeat = rideId < 0 ? -1 : cleanRideSeat(body.rideSeat);
        if (rideId !== joined.player.rideId || rideSeat !== joined.player.rideSeat) {
          joined.player.rideId = rideId;
          joined.player.rideSeat = rideSeat;
          changed = true;
        }
      }
      // Always refresh peers when look arrives with coords (camera follow), or when activity changed.
      if (changed || (Number.isFinite(x) && Number.isFinite(z))) broadcastPlayers(joined.room);
    });

    on("cursor", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { x?: unknown; z?: unknown };
      const x = Number(body?.x);
      const z = Number(body?.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const cursor = {
        playerId: joined.player.id,
        name: joined.player.name,
        x: Math.max(-800, Math.min(800, x)),
        z: Math.max(-800, Math.min(800, z)),
      };
      for (const player of joined.room.players) {
        if (player.id === joined.player.id) continue;
        player.socket.emit("cursor", cursor);
      }
    });

    // Coop wakeboard: seats (helm / rope), role swap and pose relay
    on("wakeSeat", (payload: unknown) => {
      if (!joined) return;
      const { room, player } = joined;
      const want = (payload as { role?: unknown } | null)?.role;
      const seats = (room.wake ??= emptyWakeSeats());
      if (want !== "driver" && want !== "rider") {
        if (leaveWakeSeat(seats, player.id)) sendWakeSeats(room);
        return;
      }
      takeWakeSeat(seats, { id: player.id, name: player.name }, want);
      sendWakeSeats(room);
    });
    on("wakeSwap", () => {
      if (!joined?.room.wake) return;
      if (swapWakeSeats(joined.room.wake, joined.player.id)) sendWakeSeats(joined.room);
    });
    let lastWakeAt = 0;
    on("wakePose", (payload: unknown) => {
      if (!joined?.room.wake) return;
      const now = Date.now();
      if (now - lastWakeAt < 35) return;
      const pose = cleanWakePose(payload, joined.room.wake, joined.player.id);
      if (!pose) return;
      lastWakeAt = now;
      for (const player of joined.room.players) {
        if (player.id !== joined.player.id) player.socket.emit("wakePose", pose);
      }
    });

    // 0.207: Live multiplayer snowboarder pose relay (~20 Hz)
    let lastSnowboardAt = 0;
    on("snowboard", (payload: unknown) => {
      if (!joined || !payload || typeof payload !== "object") return;
      const body = payload as Record<string, unknown>;
      const active = body.active !== false;
      const now = Date.now();
      if (active && now - lastSnowboardAt < 45) return;
      lastSnowboardAt = now;
      if (!active) {
        for (const player of joined.room.players) {
          if (player.id === joined.player.id) continue;
          player.socket.emit("snowboardGone", { playerId: joined.player.id });
        }
        return;
      }
      const x = Number(body.x);
      const y = Number(body.y);
      const z = Number(body.z);
      const yaw = Number(body.yaw);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(yaw)) return;
      const pose = {
        playerId: joined.player.id,
        name: joined.player.name,
        x: Math.max(-800, Math.min(800, x)),
        y: Math.max(-10, Math.min(600, y)),
        z: Math.max(-800, Math.min(800, z)),
        yaw,
        pitch: Number.isFinite(Number(body.pitch)) ? Math.max(-4, Math.min(4, Number(body.pitch))) : 0,
        roll: Number.isFinite(Number(body.roll)) ? Math.max(-4, Math.min(4, Number(body.roll))) : 0,
        speed: Number.isFinite(Number(body.speed)) ? Math.max(0, Math.min(80, Number(body.speed))) : 0,
        trick: typeof body.trick === "string" ? body.trick.slice(0, 24) : "",
        grinding: body.grinding === true,
        airborne: body.airborne === true,
        lookSeed: Number.isInteger(Number(body.lookSeed)) ? (Number(body.lookSeed) >>> 0) : 1,
        ...(body.gear === "cable" || body.gear === "skate" || body.gear === "walk" || body.gear === "surf" || body.gear === "pitbike" || body.gear === "angel" || body.gear === "dive" || body.gear === "air" || body.gear === "jetski" || body.gear === "dolphin" || body.gear === "kite" || body.gear === "sail" || body.gear === "boat" || body.gear === "car" || body.gear === "bmx" || body.gear === "sled" ? { gear: body.gear } : {}),
        ...(body.gear === "guest" && cleanClientId(body.host) ? { gear: "guest", host: cleanClientId(body.host) } : {}),
        ...(body.gear === "lift" && cleanLiftSeat(body.lift) ? { gear: "lift", lift: cleanLiftSeat(body.lift) } : {}),
        ...((!body.gear || (body.gear === "surf" && cleanTow(body.tow)?.host)) && cleanTow(body.tow) ? { tow: cleanTow(body.tow) } : {}),
        ...(Number.isInteger(body.board) && (body.board as number) > 0 && (body.board as number) < 16 ? { board: body.board as number } : {}),
        ...(Number.isInteger(body.kit) && (body.kit as number) > 0 && (body.kit as number) < 16 ? { kit: body.kit as number } : {}),
        active: true,
      };
      for (const player of joined.room.players) {
        if (player.id === joined.player.id) continue;
        player.socket.emit("snowboard", pose);
      }
    });

    // 0.140: Koop-Extras — build ghosts, reactions, milestone notes. Relayed only, rate-limited here.
    let peerGhostAt = 0;
    let peerReactAt = 0;
    let peerMileAt = 0;
    const peerBellAt: Record<string, number> = {};
    let gameCredit = 20;
    let peerWaveAt = 0;
    let peerStreetAt = 0;
    let peerCopAt = 0;
    let peerHuntAt = 0;
    let peerSkateAt = 0;
    let peerDevAt = 0;
    let peerSignalAt = 0;
    let peerTrainAt = 0;
    const peerRaceAt: Record<string, number> = {};
    on("peer", (payload: unknown) => {
      if (!joined || !payload || typeof payload !== "object") return;
      const body = payload as { k?: unknown; cells?: unknown; id?: unknown; text?: unknown };
      const now = Date.now();
      let out: Record<string, unknown> | null = null;
      if (body.k === "g") {
        if (now - peerGhostAt < 120) return;
        peerGhostAt = now;
        const size = joined.room.city.width * joined.room.city.height;
        out = { k: "g", cells: uniqueCells(readCells(body)).filter((cell) => cell >= 0 && cell < size).slice(0, 48) };
      } else if (body.k === "r") {
        const id = Number(body.id);
        if (!Number.isInteger(id) || id < 0 || id > 5 || now - peerReactAt < 1200) return;
        peerReactAt = now;
        out = { k: "r", id };
      } else if (body.k === "i") {
        // "Come here": a firework at a place on the map
        const { x, z } = body as { x?: unknown; z?: unknown };
        const wide = joined.room.city.width * 4;
        if (typeof x !== "number" || typeof z !== "number" || !(Math.abs(x) <= wide) || !(Math.abs(z) <= wide) || now - peerSignalAt < 2500) return;
        peerSignalAt = now;
        out = { k: "i", x, z };
      } else if (body.k === "h") {
        // At the door of a home: ringing, and being let in
        const { act, cell } = body as { act?: unknown; cell?: unknown };
        if (typeof act !== "string" || !HOME_ACTS.has(act) || !Number.isInteger(cell) || (cell as number) < 0 || now - (peerBellAt[act] ?? 0) < HOME_ACTS.get(act)!) return;
        if (act === "game") {
          // Messages arrive in bunches and none may be missing: a bucket instead of a gap
          gameCredit = Math.min(20, gameCredit + (now - (peerBellAt[act] ?? 0)) / 30);
          if (gameCredit < 1) return;
          gameCredit -= 1;
        }
        peerBellAt[act] = now;
        const more = act === "room" ? cleanHomeRoom(body) : act === "ball" ? cleanHomeBall(body) : act === "game" ? cleanHomeGame(body) : act === "woo" || act === "yes" ? cleanWoo(body) : {};
        if (!more) return;
        out = { k: "h", act, cell, ...more };
      } else if (body.k === "m") {
        const text = cleanChat(body.text)?.slice(0, 60);
        if (!text || now - peerMileAt < 15_000) return;
        peerMileAt = now;
        out = { k: "m", text };
      } else if (body.k === "w") {
        // Friends surf the same waves: numbers of one break
        const waves = (body as { waves?: unknown }).waves;
        const spot = Number(body.id);
        if (now - peerWaveAt < 700 || !Array.isArray(waves) || waves.length > 80 || !waves.every((v) => typeof v === "number" && Number.isFinite(v)) || !Number.isInteger(spot) || spot < 0 || spot > 15) return;
        peerWaveAt = now;
        out = { k: "w", id: spot, waves };
      } else if (body.k === "s") {
        // Building in a skate park: the others see it before it is saved
        const cell = Number((body as { cell?: unknown }).cell);
        if (now - peerSkateAt < 90 || !Number.isInteger(cell) || (cell < 0 && cell !== STREET_CELL)) return;
        peerSkateAt = now;
        out = { k: "s", cell, draft: cleanSkateDraft((body as { draft?: unknown }).draft, cell === STREET_CELL) };
      } else if (body.k === "x") {
        // Races: come along, something new, somebody arrived, second place
        const { act, race, duel, wait } = body as Record<string, unknown>;
        if ((act !== "go" && act !== "new" && act !== "end" && act !== "second") || now - (peerRaceAt[act] ?? 0) < 150) return;
        peerRaceAt[act] = now;
        const id = (value: unknown): string => (typeof value === "string" && /^[a-z0-9]{1,16}$/.test(value) ? value : "");
        out = { k: "x", act, race: id(race), duel: id(duel), ...(typeof wait === "number" && wait > 0 && wait <= 30 ? { wait } : {}) };
      } else if (body.k === "t") {
        // Somebody drives a train by hand
        const { line, s, dir, speed, stop, off } = body as Record<string, unknown>;
        if (!Number.isInteger(line) || (line as number) < 1 || (line as number) > 99) return;
        if (off === true) out = { k: "t", line, off: true };
        else {
          if (now - peerTrainAt < 90 || typeof s !== "number" || typeof speed !== "number" || !Number.isFinite(s + speed) || !Number.isInteger(stop)) return;
          peerTrainAt = now;
          out = { k: "t", line, s: Math.round(s * 100) / 100, dir: dir === -1 ? -1 : 1, speed: Math.max(0, Math.min(40, speed)), stop: Math.max(-1, Math.min(39, stop as number)) };
        }
      } else if (body.k === "d") {
        // Dev menu: open to everybody for now
        const { tune, money, go } = body as { tune?: unknown; money?: unknown; go?: unknown };
        if (now - peerDevAt < 90) return;
        peerDevAt = now;
        const next = cleanDevTune(tune);
        joined.room.dev = isPlainTune(next) ? undefined : next;
        const gift = money === true && !joined.room.level;
        if (gift) {
          joined.room.city.funds = Math.min(50_000_000, joined.room.city.funds + 50_000);
          joined.room.pristine = false;
          emitState(joined.room);
        }
        out = { k: "d", tune: next, ...(gift ? { money: true } : {}), ...(Number.isInteger(go) && (go as number) >= 0 && (go as number) < 16 ? { go } : {}) };
      } else if (body.k === "c") {
        // The policeman who is after somebody: the others see him too
        const { x, z, yaw, act } = body as Record<string, unknown>;
        if (now - peerCopAt < 140 && act !== "off") return;
        if (act === "off") out = { k: "c", act };
        else {
          if ((act !== "walk" && act !== "run" && act !== "stand") || ![x, z, yaw].every((value) => typeof value === "number" && Math.abs(value) < 5000)) return;
          peerCopAt = now;
          out = { k: "c", act, x: Math.round((x as number) * 100) / 100, z: Math.round((z as number) * 100) / 100, yaw: Math.round((yaw as number) * 100) / 100 };
        }
      } else if (body.k === "v") {
        // A chase by car: the others see the thief and the patrol cars
        const { cars } = body as { cars?: unknown };
        if (!Array.isArray(cars) || cars.length > 5 || (cars.length > 0 && now - peerHuntAt < 90)) return;
        if (!cars.every((car) => Array.isArray(car) && car.length === 4 && car.every((value) => typeof value === "number" && Math.abs(value) < 5000))) return;
        peerHuntAt = now;
        out = { k: "v", cars: (cars as number[][]).map((car) => car.map((value) => Math.round(value * 100) / 100)) };
      } else if (body.k === "p") {
        // Who parks where and where it crashed: one player tells, the others show the same
        if (now - peerStreetAt < 900) return;
        const news = cleanStreetNews(body, joined.room.city.width * joined.room.city.height);
        if (!news) return;
        peerStreetAt = now;
        out = { k: "p", ...news };
      }
      if (!out) return;
      const message = { ...out, playerId: joined.player.id, name: joined.player.name, slot: joined.player.slot };
      for (const player of joined.room.players) {
        if (player.id !== joined.player.id) player.socket.emit("peer", message);
      }
    });

    // Friends underground: figures, fuses and blows. What it does to the city goes through commands.
    let mineSecond = 0;
    let mineCount = 0;
    on("mine", (payload: unknown) => {
      if (!joined) return;
      const message = cleanMineMessage(payload);
      if (!message) return;
      const second = Math.floor(Date.now() / 1000);
      if (second !== mineSecond) mineCount = 0;
      mineSecond = second;
      if (++mineCount > 30) return;
      for (const player of joined.room.players) {
        if (player.id !== joined.player.id) player.socket.emit("mine", { ...message, playerId: joined.player.id, name: joined.player.name });
      }
    });

    // Divers see each other, the same monster and each other's catch
    let diveSecond = 0;
    let diveCount = 0;
    on("dive", (payload: unknown) => {
      if (!joined) return;
      const message = cleanDiveMessage(payload);
      if (!message) return;
      const second = Math.floor(Date.now() / 1000);
      if (second !== diveSecond) diveCount = 0;
      diveSecond = second;
      if (++diveCount > 30) return;
      for (const player of joined.room.players) {
        if (player.id !== joined.player.id) player.socket.emit("dive", { ...message, playerId: joined.player.id, name: joined.player.name });
      }
    });

    // Coop hunting: relay discrete animal kill/spook/lure events (never full sim per frame)
    let huntSecond = 0;
    let huntCount = 0;
    on("hunt", (payload: unknown) => {
      if (!joined) return;
      const message = cleanHuntingCoopMessage(payload);
      if (!message) return;
      const second = Math.floor(Date.now() / 1000);
      if (second !== huntSecond) huntCount = 0;
      huntSecond = second;
      if (++huntCount > 10) return;
      for (const player of joined.room.players) {
        if (player.id !== joined.player.id) player.socket.emit("hunt", { ...message, playerId: joined.player.id, name: joined.player.name });
      }
    });

    // 0.177: Park-Prügelei 1v1 PvP & AI room sync
    on("brawlJoin", (payload: unknown) => {
      if (!joined) return;
      const req = parseBrawlJoin(payload);
      if (!req) return;
      const { room, player } = joined;
      const existing = roomBrawls.get(room);
      if (existing && existing.match.phase !== "finished") {
        if (existing.match.fighters.A.playerId === player.id || existing.match.fighters.B.playerId === player.id) {
          socket.emit("brawlState", snapshotBrawl(existing.match));
          return;
        }
        if (existing.match.fighters.B.playerId === null) {
          joinBrawlFighterB(existing.match, player.id, player.name);
          broadcastBrawl(room);
          return;
        }
        socket.emit("brawlState", snapshotBrawl(existing.match));
        return;
      }
      if (existing?.timer) clearInterval(existing.timer);
      const match = createBrawlMatch({
        brawlId: req.brawlId,
        x: req.x,
        z: req.z,
        playerAId: player.id,
        playerAName: player.name,
      });
      const entry: RoomBrawl = { match, timer: null, lastTick: Date.now(), finishedAt: null };
      roomBrawls.set(room, entry);
      startRoomBrawlLoop(room, entry);
      broadcastBrawl(room);
    });

    on("brawlAction", (payload: unknown) => {
      if (!joined) return;
      const action = parseBrawlAction(payload);
      if (!action) return;
      const entry = roomBrawls.get(joined.room);
      if (!entry || entry.match.phase === "finished") return;
      const side =
        entry.match.fighters.A.playerId === joined.player.id ? "A"
        : entry.match.fighters.B.playerId === joined.player.id ? "B"
        : null;
      if (!side) return;
      if (applyBrawlAction(entry.match, side, action)) {
        broadcastBrawl(joined.room);
      }
    });

    on("brawlLeave", () => {
      if (!joined) return;
      leaveRoomBrawl(joined.room, joined.player.id);
    });

    on("levelReset", () => {
      if (!joined?.room.level) return;
      resetLevel(joined.room);
      emitState(joined.room);
      broadcastLocks(joined.room);
    });

    // A guest asks; whoever belongs here can allow it
    on("askBuild", () => {
      if (!joined?.player.guest || Date.now() - (joined.player.askedAt ?? 0) < 8000) return;
      const { player, room } = joined;
      player.askedAt = Date.now();
      for (const other of room.players) if (!other.guest) other.socket.emit("guestAsks", { id: player.id, name: player.name });
    });
    on("letBuild", (payload: unknown) => {
      if (!joined || joined.player.guest || joined.player.helper) return;
      const { room } = joined;
      if ((payload as { on?: unknown } | null)?.on === false) {
        const helper = room.players.find((player) => player.helper && player.id === (payload as { id?: unknown }).id);
        if (!helper) return;
        helper.helper = undefined;
        helper.guest = true;
        helper.askedAt = undefined;
        room.helpers?.delete(helper.profileId ?? helper.clientId);
        broadcastPlayers(room);
        return;
      }
      const guest = room.players.find((player) => player.guest && player.id === (payload as { id?: unknown } | null)?.id);
      if (!guest) return;
      guest.guest = undefined;
      guest.helper = true;
      (room.helpers ??= new Set()).add(guest.profileId ?? guest.clientId);
      broadcastPlayers(room);
    });

    // Offers between the islands: only the own city changes here, the other side fetches its price later
    on("market", (payload: unknown) => {
      if (!joined) return;
      const { room, player } = joined;
      const move = cleanMarketMove(payload);
      const fail = (why: string): void => void socket.emit("market", { ok: false, why });
      if (!move || room.level || readyTown(room.code)) return fail("Das geht hier nicht.");
      if (player.guest) return fail("Als Gast kannst du hier nicht handeln.");
      ensureProgress(room.city);
      const out = playMarket(market.list(), room.city, { code: room.code, town: room.name || room.code }, move, randomUUID().slice(0, 12), Date.now());
      if ("why" in out) return fail(out.why);
      market.save(out.list);
      room.city.revision += 1;
      room.pristine = false;
      emitState(room);
      saveCity(room.code, room.city, room.name, { thumb: room.thumb });
      socket.emit("market", { ok: true });
      const taken = move.op === "take" ? out.list.find((offer) => offer.id === move.id) : undefined;
      if (taken) for (const other of rooms.get(taken.code)?.players ?? []) other.socket.emit("market", { sold: taken.sold, id: taken.id });
    });

    // A heart for somebody else's home, guests may give one too. `ask` only wants to know
    on("heart", (payload: unknown) => {
      if (!joined) return;
      const { room, player } = joined;
      const { cell, ask } = (payload ?? {}) as { cell?: unknown; ask?: unknown };
      const home = room.city.progress?.homes?.find((entry) => entry.cell === cell && homeStands(room.city, entry));
      if (!home || room.level || readyTown(room.code)) return;
      const day = barterDay(Date.now());
      const by = hashKey(player.profileId ?? player.clientId);
      const house = { code: room.code, cell: home.cell };
      if (ask !== true && home.owner !== player.profileId) {
        const next = toggleHeart(hearts.list(), { ...house, town: room.name || room.code, name: home.name, kind: home.kind, by, day });
        if (!next) return void socket.emit("heart", { cell: home.cell, full: true });
        hearts.save(next);
        if (gave(next, house, by, day)) for (const other of room.players) if (other.profileId === home.owner) other.socket.emit("heart", { cell: home.cell, n: heartsOf(next, house, day), on: false, from: player.name });
      }
      socket.emit("heart", { cell: home.cell, n: heartsOf(hearts.list(), house, day), on: gave(hearts.list(), house, by, day) });
    });

    on("command", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { id?: unknown; command?: unknown };
      const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
      const command = parseCommand(body?.command);
      if (!id || !command) {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      if (joined.player.guest && !guestMay(command)) {
        socket.emit("commandResult", { id, ok: false, reason: "guest", spent: 0, rejected: [] });
        return;
      }
      if (joined.room.level && joined.room.level.outcome !== "playing") {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      // 0.139: the server says who built a boat or dives (never trust the client's name).
      if (command.type === "sea" && "who" in command.sea) command.sea.who = joined.player.name;
      // Whoever has left the room (or was saved under water) does not hold the boat
      if (command.type === "sea") {
        const here = new Set(joined.room.players.map((player) => player.name));
        for (const boat of joined.room.city.progress?.sea?.boats ?? []) if (boat.divers.some((name) => !here.has(name))) boat.divers = boat.divers.filter((name) => here.has(name));
      }
      // Steering, selling and scrapping stay with the boat's owner while they are in the room (diving is open to everyone).
      if (command.type === "sea" && (command.sea.op === "move" || command.sea.op === "home" || command.sea.op === "sell" || command.sea.op === "scrap")) {
        const boatId = command.sea.boat;
        const boat = joined.room.city.progress?.sea?.boats.find((entry) => entry.id === boatId);
        const me = joined.player.name;
        if (boat && boat.owner !== me && joined.room.players.some((player) => player.name === boat.owner)) {
          socket.emit("commandResult", { id, ok: false, reason: "sea_owner", spent: 0, applied: [], rejected: [] });
          return;
        }
      }
      if (command.type === "mine" && command.action === "harvest") {
        const now = Date.now();
        const had = joined.player.mineLoads ?? { left: 10, at: now };
        const left = Math.min(10, had.left + ((now - had.at) / 1000) * 3);
        joined.player.mineLoads = { left: Math.max(0, left - 1), at: now };
        if (left < 1) {
          socket.emit("commandResult", { id, ok: true, spent: 0, applied: [], rejected: [] });
          return;
        }
      }
      const owned = filterLocked(joined.room, joined.player.id, command);
      const fundsBefore = joined.room.city.funds;
      const result = applyCommand(joined.room.city, owned.command);
      // "Rückgängig" right after building gives the whole price back, as in a city of one's own
      const last = joined.player.lastBuild;
      // Background storm damage sync must not take away the player's undo.
      if (command.type !== "stormDamage") joined.player.lastBuild = undefined;
      const zoo = command.type === "zoo" && result.ok ? command.zoo : null;
      const undo = (body as { undo?: unknown }).undo === true;
      if (zoo && undo) {
        if (last?.park && zoo.op === "pclear" && Date.now() - last.at < UNDO_MS && zoo.cells.length === last.cells.size && zoo.cells.every((cell) => last.cells.has(cell))) joined.room.city.funds += Math.max(0, last.spent - Math.max(0, joined.room.city.funds - fundsBefore));
      } else if (zoo && (zoo.op === "pbuild" || zoo.op === "fplace") && result.spent > 0) {
        joined.player.lastBuild = { cells: new Set(zoo.op === "pbuild" ? zoo.cells : [zoo.tile]), spent: result.spent, at: Date.now(), park: true };
      } else if (undo) {
        if (last && !last.park && Date.now() - last.at < UNDO_MS && result.applied.length > 0 && result.applied.every((cell) => last.cells.has(cell))) {
          const share = result.applied.length / last.cells.size;
          joined.room.city.funds += Math.max(0, last.spent * share - Math.max(0, joined.room.city.funds - fundsBefore));
        }
      } else if (result.applied.length > 0 && (result.spent ?? 0) > 0) {
        joined.player.lastBuild = { cells: new Set(result.applied), spent: result.spent, at: Date.now() };
      }
      if (result.applied.length > 0) refreshUtilities(joined.room.city);
      if (owned.blocked.length > 0) {
        result.rejected.push(...owned.blocked);
        if (!result.ok) result.reason = "locked";
      }
      releaseLocks(joined.room, joined.player.id);
      socket.emit("commandResult", { id, ...result });
      emitState(joined.room);
      broadcastLocks(joined.room);
      const seaSave = command.type === "sea" && result.ok && command.sea.op !== "move" && command.sea.op !== "home" && command.sea.op !== "dive";
      // Rails, ramps and routes may lie on open water: no cell is touched, but the change has to stay
      const freeSave = result.ok && (command.type === "customRail" || command.type === "fence" || command.type === "street" || command.type === "route" || command.type === "craft" || command.type === "barter");
      if (result.applied.length > 0 || seaSave || freeSave) {
        if (joined.room.level) syncLevel(joined.room);
        else {
          joined.room.pristine = false;
          saveCity(joined.room.code, joined.room.city, joined.room.name, { thumb: joined.room.thumb });
        }
      }
    });

    disconnect = () => {
      connections.delete(socket);
      connection.retired = true;
      if (!joined) return;
      const { room, player } = joined;
      joined = null;
      // Replaced by a later socket of the same client — leave the living seat alone.
      if (player.socket !== socket) return;
      releaseLocks(room, player.id);
      leaveRoomBrawl(room, player.id);
      if (room.wake && leaveWakeSeat(room.wake, player.id)) sendWakeSeats(room);
      for (const other of room.players) {
        if (other.id === player.id) continue;
        other.socket.emit("cursorGone", { playerId: player.id });
        other.socket.emit("snowboardGone", { playerId: player.id });
      }
      room.players = room.players.filter((entry) => entry.socket !== socket);
      room.players.forEach((entry, index) => {
        entry.slot = index;
      });
      // 0.179: release research-boat dive lock if the disconnecting player was diving.
      const seaBoats = room.city.progress?.sea?.boats;
      if (seaBoats && !room.players.some((entry) => entry.name === player.name)) {
        let diverReleased = false;
        for (const boat of seaBoats) {
          if (boat.divers.includes(player.name)) {
            boat.divers = boat.divers.filter((name) => name !== player.name);
            diverReleased = true;
          }
        }
        if (diverReleased) emitState(room);
      }
      broadcastLocks(room);
      broadcastPlayers(room);
      if (room.players.length === 0) {
        if (!room.level && !room.pristine) saveCity(room.code, room.city, room.name, { thumb: room.thumb });
        room.emptyAt = Date.now();
      }
    };
    socket.on("disconnect", () => disconnect());
  });

  return {
    market,
    hearts,
    removeCity(code, ownerKey) {
      const live = rooms.get(code);
      if (live && live.players.length > 0) return "in_use";
      const stored = peekAuth(code);
      // Ready-made towns belong to everybody and are built anew on the next visit
      if (!OPEN_PROFILES && !readyTown(code) && stored && !stored.legacy && stored.owner && !sameHash(ownerKey, stored.owner)) {
        return "forbidden";
      }
      if (live) rooms.delete(code);
      return deleteCity(code) ? "ok" : "missing";
    },
    saveAll() {
      let saved = 0;
      for (const room of rooms.values()) {
        if (!room.level && !room.pristine) {
          saveCity(room.code, room.city, room.name, { keepRev: true, thumb: room.thumb });
          saved += 1;
        }
      }
      return saved;
    },
    importCity(code, next, name, auth = {}) {
      if (isLevelRoom(code)) return { ok: false, reason: "bad_city" };
      const live = rooms.get(code);
      if (live?.level) return { ok: false, reason: "bad_city" };
      if (auth.shared && !live && !peekAuth(code) && cityWasDeleted(code)) return { ok: false, reason: "deleted" };
      // Never replace a city while someone is playing in it; coop edits go through the socket.
      if (live && live.players.length > 0) return { ok: false, reason: "in_use" };
      const stored = peekAuth(code);
      // An empty map on the server (fresh room, restart) may be claimed by a client that has a
      // real city; otherwise nobody could re-seed it and the empty map would "win".
      const nextBuilt = citySubstance(next) >= EMPTY_SUBSTANCE;
      const storedEmpty = Boolean(stored) && saveSubstance(peekSave(code)) < EMPTY_SUBSTANCE;
      const liveEmpty = !live || citySubstance(live.city) < EMPTY_SUBSTANCE;
      const claimEmpty = nextBuilt && liveEmpty && (!stored || storedEmpty);
      const label = name?.trim() || live?.name || peekSave(code)?.name || code;
      let issued: string | undefined;
      let owner: string | undefined;
      if (!stored) {
        // An idle in-memory room without a file blocks a create, unless it is empty.
        if (live && !claimEmpty) return { ok: false, reason: "forbidden" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else if (stored.legacy || claimEmpty) {
        // Migration: saves from before this fix have no owner. The first non-older upload claims it.
        if (!claimEmpty && next.tick < stored.tick) return { ok: false, reason: "stale" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else {
        // Rooms born from a coop join have no owner: they change only through the socket.
        if (!stored.owner || !sameHash(auth.key, stored.owner)) return { ok: false, reason: "forbidden" };
        // Optimistic concurrency: the uploader must have seen the current server revision.
        if (!auth.rev || auth.rev !== stored.rev) return { ok: false, reason: "stale" };
      }
      const shot = readThumb(auth.thumb);
      if (live) {
        writeCity(live.city, packCells(next), buildMeta(next));
        refreshUtilities(live.city);
        live.pristine = false;
        live.name = label;
        if (shot) live.thumb = shot;
      } else {
        refreshUtilities(next);
      }
      const rev = saveCity(code, live?.city ?? next, label, {
        ...(owner ? { owner } : {}),
        ...(shot ? { thumb: shot } : {}),
      });
      if (!rev) return { ok: false, reason: "bad_city" };
      return issued ? { ok: true, rev, key: issued } : { ok: true, rev };
    },
    /** A player's own money for a city that is being played right now. */
    donate(code, euros) {
      const room = rooms.get(code);
      if (!room || room.level || room.players.length === 0 || !(euros > 0)) return false;
      room.city.funds += euros;
      room.pristine = false;
      emitState(room);
      saveCity(room.code, room.city, room.name, { thumb: room.thumb });
      return true;
    },
    outlineOf(code) {
      // From afar the picture may be ten minutes old
      const known = outlines.get(code);
      if (known && Date.now() - known.at < 600_000) return known.outline;
      const save = rooms.has(code) ? null : peekSave(code);
      const city = rooms.get(code)?.city ?? (save ? saveToCity(save) : null);
      if (!city) return null;
      const outline = isleOutline(city);
      if (outlines.size > 60) outlines.clear();
      outlines.set(code, { at: Date.now(), outline });
      return outline;
    },
    thumbOf: (code) => rooms.get(code)?.thumb ?? readThumb(peekSave(code)?.thumb) ?? null,
    listRooms() {
      const listed: RoomListing[] = savedRooms().filter((entry) => !isLevelRoom(entry.code));
      for (const room of rooms.values()) {
        if ((room.pristine && room.players.length === 0) || parseIsle(room.code)) continue;
        const existing = listed.find((entry) => entry.code === room.code);
        const summary = {
          code: room.code,
          name: room.name,
          savedAt: new Date().toISOString(),
          population: room.city.levels.reduce((sum, level, index) => sum + (room.city.zones[index] === 1 ? level * 12 : 0), 0),
          funds: room.city.funds,
          players: room.players.length,
          level: room.level?.id ?? null,
          ...(room.thumb ? { thumb: thumbUrl(room.code, room.thumb) } : {}),
        };
        if (existing) Object.assign(existing, summary);
        else listed.push(summary);
      }
      return listed.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    },
    announce(version, ms) {
      coming = { version, until: Date.now() + ms };
      let heard = 0;
      for (const room of rooms.values()) {
        for (const player of room.players) {
          player.socket.emit("update", { version, ms });
          heard += 1;
        }
        if (room.players.length > 0 && !room.level && !room.pristine) saveCity(room.code, room.city, room.name, { keepRev: true, thumb: room.thumb });
      }
      return heard;
    },
    listPlayers() {
      pruneStale();
      const byName = new Map<string, OnlinePlayerListing>();
      for (const room of rooms.values()) {
        if (room.players.length === 0) continue;
        const city = room.name || room.code;
        for (const player of room.players) {
          const key = player.name.toLocaleLowerCase("de-DE");
          if (byName.has(key)) continue;
          byName.set(key, {
            name: player.name,
            city,
            code: room.code,
            players: room.players.length,
          });
        }
      }
      return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
    },
  };
}

function createRoom(code: string): Room {
  const parsed = parseLevelRoom(code);
  if (parsed) {
    const def = levelById(parsed.level);
    if (!def) {
      return { code, name: code, city: createCity(), players: [], locks: new Map(), level: null, chat: [], emptyAt: null, pristine: false };
    }
    const city = createLevelCity(def);
    return {
      code,
      name: code,
      city,
      players: [],
      locks: new Map(),
      level: { id: def.id, startedTick: city.tick, outcome: "playing" },
      chat: [],
      emptyAt: null,
      pristine: false,
    };
  }
  const isle = parseIsle(code);
  if (isle) return { code, name: isleName(isle), city: createIsle(isle), players: [], locks: new Map(), level: null, chat: [], emptyAt: null, pristine: false };
  const saved = peekSave(code);
  const loaded = loadCityDetailed(code);
  // Nobody may ever land on an empty island when they open a ready-made town
  const town = readyTown(code);
  const built = town && (!loaded.city || citySubstance(loaded.city) < EMPTY_SUBSTANCE) ? createShowTown(town.id) : null;
  return {
    code,
    name: built ? town!.name : saved?.name || code,
    city: built ?? loaded.city ?? createCity(),
    players: [],
    locks: new Map(),
    level: null,
    chat: [],
    emptyAt: null,
    // Unreadable or missing: show an empty map, but never write it over anything.
    pristine: loaded.city === null && !built,
  };
}

function seedInfo(room: Room): { substance: number; seedable: boolean } {
  const substance = citySubstance(room.city);
  return { substance, seedable: substance < EMPTY_SUBSTANCE };
}

/** Place or replace a seat. Same clientId reclaims the old socket so a refresh is not room_full. */
function seatPlayer(room: Room, socket: Socket, name: string, clientId: string, profileId: string | null, onReplaced: (oldSocket: Socket) => void): Player | null {
  const previous = room.players.find((entry) => entry.clientId === clientId || (!!profileId && entry.profileId === profileId));
  if (previous) {
    const oldSocket = previous.socket;
    previous.socket = socket;
    previous.name = name;
    previous.clientId = clientId;
    previous.id = clientId;
    if (profileId) previous.profileId = profileId;
    if (oldSocket !== socket) {
      oldSocket.emit("replaced");
      onReplaced(oldSocket);
      oldSocket.disconnect(true);
    }
    return previous;
  }
  if (room.players.length >= MAX_PLAYERS) return null;
  const player: Player = {
    id: clientId,
    clientId,
    ...(profileId ? { profileId } : {}),
    name,
    socket,
    slot: [0, 1, 2, 3, 4, 5, 6, 7].find((slot) => room.players.every((entry) => entry.slot !== slot)) ?? room.players.length,
    lookX: 0,
    lookZ: 0,
    doing: "",
    focus: "",
    rideId: -1,
    rideSeat: -1,
    patches: false,
    cellSeq: -1,
  };
  room.players.push(player);
  return player;
}

function resetLevel(room: Room): void {
  if (!room.level) return;
  const def = levelById(room.level.id);
  if (!def) return;
  const city = createLevelCity(def);
  writeCity(room.city, packCells(city), buildMeta(city));
  refreshUtilities(room.city);
  room.locks.clear();
  room.level = { id: def.id, startedTick: room.city.tick, outcome: "playing" };
}

function syncLevel(room: Room): void {
  if (!room.level || room.level.outcome !== "playing") return;
  const def = levelById(room.level.id);
  if (!def) return;
  const status = evaluateLevel(def, room.city, room.level.startedTick);
  if (status.won) room.level.outcome = "won";
  else if (status.failed) room.level.outcome = "lost";
}

function sendWakeSeats(room: Room): void {
  for (const player of room.players) player.socket.emit("wakeSeats", room.wake ?? emptyWakeSeats());
}

function publicPlayers(room: Room): PublicPlayer[] {
  return room.players.map((player) => ({
    id: player.id,
    name: player.name,
    slot: player.slot,
    lookX: player.lookX,
    lookZ: player.lookZ,
    doing: player.doing,
    focus: player.focus,
    rideId: player.rideId,
    rideSeat: player.rideSeat,
    ...(player.guest ? { guest: true } : {}),
    ...(player.helper ? { helper: true } : {}),
    ...(player.avatar ? { avatar: player.avatar } : {}),
  }));
}

/** Only short words and numbers get through; the client checks every choice against its own lists. */
function cleanAvatar(value: unknown): Record<string, string | number> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, string | number> = {};
  for (const [key, entry] of Object.entries(value).slice(0, 24)) {
    if (!/^[a-zA-Z]{1,24}$/.test(key)) continue;
    if (typeof entry === "number" && Number.isFinite(entry)) out[key] = entry;
    else if (typeof entry === "string" && /^[a-zA-Z0-9_-]{1,24}$/.test(entry)) out[key] = entry;
  }
  return out;
}

function emitState(room: Room): void {
  if (room.players.length === 0) return;
  const cells = packCells(room.city);
  const base = room.sentSeq ?? 0;
  const seq = base + 1;
  const bytes = room.sentCells && room.players.some((player) => player.patches && player.cellSeq === base) ? diffCells(room.sentCells, cells) : null;
  room.sentCells = cells;
  room.sentSeq = seq;
  const head = { meta: buildMeta(room.city), level: room.level, clock: clockPayload(room) };
  for (const player of room.players) {
    const patch = bytes && player.patches && player.cellSeq === base;
    player.socket.emit("state", patch ? { ...head, patch: { seq, base, bytes } } : { ...head, cells, seq });
    player.cellSeq = seq;
  }
}

function broadcastPlayers(room: Room): void {
  const players = publicPlayers(room);
  for (const player of room.players) player.socket.emit("players", { players });
}

function broadcastLocks(room: Room): void {
  const now = Date.now();
  const locks = [...room.locks.entries()]
    .filter(([, lock]) => now - lock.at <= LOCK_MS)
    .map(([cell, lock]) => ({ cell, playerId: lock.playerId }));
  for (const player of room.players) player.socket.emit("locks", { locks });
}

function releaseLocks(room: Room, playerId: string): void {
  for (const [cell, lock] of room.locks) {
    if (lock.playerId === playerId) room.locks.delete(cell);
  }
}

function freshLock(room: Room, cell: number, now: number): { playerId: string; at: number } | undefined {
  const lock = room.locks.get(cell);
  if (!lock) return undefined;
  if (now - lock.at > LOCK_MS) {
    room.locks.delete(cell);
    return undefined;
  }
  return lock;
}

function readCells(payload: unknown): number[] {
  const cells = (payload as { cells?: unknown })?.cells;
  return Array.isArray(cells) ? cells.filter((cell) => Number.isInteger(cell)) : [];
}

function filterLocked(room: Room, playerId: string, command: Command): { command: Command; blocked: number[] } {
  const now = Date.now();
  const blocked: number[] = [];
  const allowed: number[] = [];
  for (const cell of commandCells(command)) {
    const lock = freshLock(room, cell, now);
    if (lock && lock.playerId !== playerId) blocked.push(cell);
    else allowed.push(cell);
  }
  if (command.type === "hire" || command.type === "staff" || command.type === "move") {
    return {
      command: blocked.length > 0 ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  // Changes to a skate park are merged, so two may build at once
  if (command.type === "terraform" || command.type === "flag" || command.type === "tag" || command.type === "skatepark" || command.type === "reef" || command.type === "street" || command.type === "customRail" || command.type === "fence" || command.type === "train" || command.type === "place" || command.type === "home" || command.type === "bond" || command.type === "stamp" || command.type === "fuel" || command.type === "wed" || command.type === "part" || command.type === "route" || command.type === "fest" || command.type === "festEnd" || command.type === "call") return { command, blocked: [] };
  if (command.type === "service" && command.cells?.length) return { command: allowed.length > 0 ? { ...command, index: allowed[0]!, cells: allowed } : { type: "road", cells: [] }, blocked };
  if (command.type === "choose" || command.type === "relaxed" || command.type === "order" || command.type === "zoo" || command.type === "sea" || command.type === "power" || command.type === "tourism" || command.type === "wildlife" || command.type === "fishing" || command.type === "stormDamage" || command.type === "hunting" || command.type === "craft" || command.type === "barter") return { command, blocked: [] };
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm" || command.type === "mine" || command.type === "lumber" || command.type === "logistics" || command.type === "construction" || command.type === "houseUpgrade" || command.type === "rotate" || command.type === "piste" || command.type === "funpark" || command.type === "liftLight" || command.type === "liftStyle" || command.type === "liftEdit") {
    // Erlebnispark and Meereswelt cover 3×3 cells: a lock on any of them blocks placing them.
    if (command.type === "service" && (command.kind === ServiceKind.Tierpark || command.kind === ServiceKind.Seaworld)) {
      for (const cell of tierparkCells(room.city, command.index) ?? []) {
        const lock = freshLock(room, cell, now);
        if (lock && lock.playerId !== playerId && !blocked.includes(cell)) blocked.push(cell);
      }
      if (blocked.length > 0) return { command: { type: "road", cells: [] }, blocked };
    }
    if (command.type === "liftEdit" && blocked.length > 0) return { command: { type: "road", cells: [] }, blocked };
    return {
      command: blocked.includes(command.index) ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "zone") return { command: { ...command, cells: allowed }, blocked };
  return { command: { ...command, cells: allowed }, blocked };
}
