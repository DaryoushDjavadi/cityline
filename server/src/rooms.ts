import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { applyCommand, createCity, tierparkCells } from "../../shared/src/city.ts";
import { uniqueCells } from "../../shared/src/grid.ts";
import { createLevelCity, evaluateLevel, isLevelRoom, levelById, levelRoomCode, parseLevelRoom } from "../../shared/src/levels.ts";
import { CHAT_HISTORY, cleanChat, cleanClientId, cleanDoing, cleanFocus, cleanName, cleanRoom, commandCells, parseCommand, type ChatMessage, type LevelSync } from "../../shared/src/protocol.ts";
import { CHAT_HISTORY, cleanChat, cleanClientId, cleanName, cleanRideId, cleanRideSeat, cleanRoom, commandCells, parseCommand, type ChatMessage, type LevelSync } from "../../shared/src/protocol.ts";
import { buildMeta, refreshUtilities, stepSimulation } from "../../shared/src/sim.ts";
import { packCells, ServiceKind, writeCity, type CityState, type Command, type PublicPlayer } from "../../shared/src/types.ts";
import { deleteCity, loadCity, peekAuth, peekSave, readThumb, saveCity, savedRooms, type RoomListing } from "./persist.ts";

const MAX_PLAYERS = 2;
/** 2 ticks/s. CITYLINE_TICK_MS speeds the server up for automated coop tests only. */
const TICK_MS = Math.max(20, Number(process.env.CITYLINE_TICK_MS) || 500);
const LOCK_MS = 5000;
/** Keep an empty coop room in memory so a dropped host can rejoin without resetting the map. */
const EMPTY_ROOM_MS = 15 * 60 * 1000;

interface Player {
  id: string;
  clientId: string;
  name: string;
  socket: Socket;
  slot: number;
  lookX: number;
  lookZ: number;
  doing: string;
  focus: string;
  rideId: number;
  rideSeat: number;
}

interface Room {
  code: string;
  name: string;
  city: ReturnType<typeof createCity>;
  players: Player[];
  locks: Map<number, { playerId: string; at: number }>;
  level: LevelSync | null;
  chat: ChatMessage[];
  emptyAt: number | null;
  /** Lobby screenshot from a connected client. */
  thumb: string | null;
}

export interface ImportAuth {
  key?: string;
  rev?: string;
  thumb?: string;
}

export type ImportResult =
  | { ok: true; rev: string; key?: string }
  | { ok: false; reason: "in_use" | "forbidden" | "stale" | "bad_city" };

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function sameHash(key: string | undefined, owner: string): boolean {
  if (!key) return false;
  const left = Buffer.from(hashKey(key), "hex");
  const right = Buffer.from(owner, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function attachCityServer(io: Server): {
  listRooms: () => RoomListing[];
  importCity: (code: string, city: CityState, name?: string, auth?: ImportAuth) => ImportResult;
  removeCity: (code: string) => "ok" | "missing" | "in_use";
} {
  const rooms = new Map<string, Room>();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.players.length === 0) {
        if (room.emptyAt !== null && now - room.emptyAt > EMPTY_ROOM_MS) {
          if (!room.level) saveCity(room.code, room.city, room.name, { keepRev: true });
          rooms.delete(code);
        }
        continue;
      }
      const frozen = room.level !== null && room.level.outcome !== "playing";
      if (!frozen) {
        stepSimulation(room.city);
        if (room.level) syncLevel(room);
        else if (room.city.tick % 8 === 0) saveCity(room.code, room.city, room.name);
      }
      emitState(room);
    }
  }, TICK_MS);
  timer.unref?.();

  io.on("connection", (socket) => {
    let joined: { room: Room; player: Player } | null = null;

    socket.on("join", (payload: unknown) => {
      if (joined) return;
      const body = payload as { room?: unknown; name?: unknown; level?: unknown; clientId?: unknown };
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
      const seated = seatPlayer(room, socket, cleanName(body?.name), clientId);
      if (!seated) {
        socket.emit("joinError", { reason: "room_full" });
        return;
      }
      rooms.set(code, room);
      room.emptyAt = null;
      joined = { room, player: seated };
      socket.emit("welcome", {
        playerId: seated.id,
        slot: seated.slot,
        room: room.code,
        players: publicPlayers(room),
        level: room.level?.id ?? null,
        chat: room.chat,
      });
      emitState(room);
      broadcastPlayers(room);
    });

    socket.on("roomThumb", (payload: unknown) => {
      if (!joined || joined.room.level) return;
      const thumb = readThumb((payload as { thumb?: unknown })?.thumb);
      if (!thumb) return;
      joined.room.thumb = thumb;
      // Keep the lobby shot on disk without bumping the content revision.
      saveCity(joined.room.code, joined.room.city, joined.room.name, { keepRev: true, thumb });
    });

    socket.on("chat", (payload: unknown) => {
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

    socket.on("lock", (payload: unknown) => {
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

    socket.on("unlock", () => {
      if (!joined) return;
      releaseLocks(joined.room, joined.player.id);
      broadcastLocks(joined.room);
    });

    socket.on("look", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { x?: unknown; z?: unknown; doing?: unknown; focus?: unknown };
      const body = payload as { x?: unknown; z?: unknown; rideId?: unknown; rideSeat?: unknown };
      const x = Number(body?.x);
      const z = Number(body?.z);
      let changed = false;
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
      if ("focus" in body) {
        const focus = cleanFocus(body.focus);
        if (focus !== joined.player.focus) {
          joined.player.focus = focus;
          changed = true;
        }
      }
      // Always refresh peers when look arrives with coords (camera follow), or when activity changed.
      if ("rideId" in body || "rideSeat" in body) {
        const rideId = cleanRideId(body.rideId);
        const rideSeat = rideId < 0 ? -1 : cleanRideSeat(body.rideSeat);
        if (rideId !== joined.player.rideId || rideSeat !== joined.player.rideSeat) {
          joined.player.rideId = rideId;
          joined.player.rideSeat = rideSeat;
          changed = true;
        }
      }
      if (changed || (Number.isFinite(x) && Number.isFinite(z))) broadcastPlayers(joined.room);
    });

    socket.on("cursor", (payload: unknown) => {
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

    socket.on("levelReset", () => {
      if (!joined?.room.level) return;
      resetLevel(joined.room);
      emitState(joined.room);
      broadcastLocks(joined.room);
    });

    socket.on("command", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { id?: unknown; command?: unknown };
      const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
      const command = parseCommand(body?.command);
      if (!id || !command) {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      if (joined.room.level && joined.room.level.outcome !== "playing") {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      const owned = filterLocked(joined.room, joined.player.id, command);
      const result = applyCommand(joined.room.city, owned.command);
      if (result.applied.length > 0) refreshUtilities(joined.room.city);
      if (owned.blocked.length > 0) {
        result.rejected.push(...owned.blocked);
        if (!result.ok) result.reason = "locked";
      }
      releaseLocks(joined.room, joined.player.id);
      socket.emit("commandResult", { id, ...result });
      emitState(joined.room);
      broadcastLocks(joined.room);
      if (result.applied.length > 0) {
        if (joined.room.level) syncLevel(joined.room);
        else saveCity(joined.room.code, joined.room.city, joined.room.name);
      }
    });

    socket.on("disconnect", () => {
      if (!joined) return;
      const { room, player } = joined;
      joined = null;
      // Replaced by a later socket of the same client — leave the living seat alone.
      if (player.socket !== socket) return;
      releaseLocks(room, player.id);
      for (const other of room.players) {
        if (other.id === player.id) continue;
        other.socket.emit("cursorGone", { playerId: player.id });
      }
      room.players = room.players.filter((entry) => entry.socket !== socket);
      room.players.forEach((entry, index) => {
        entry.slot = index;
      });
      broadcastLocks(room);
      broadcastPlayers(room);
      if (room.players.length === 0) {
        if (!room.level) saveCity(room.code, room.city, room.name);
        room.emptyAt = Date.now();
      }
    });
  });

  return {
    removeCity(code) {
      const live = rooms.get(code);
      if (live && live.players.length > 0) return "in_use";
      if (live) rooms.delete(code);
      return deleteCity(code) ? "ok" : "missing";
    },
    importCity(code, next, name, auth = {}) {
      if (isLevelRoom(code)) return { ok: false, reason: "bad_city" };
      const live = rooms.get(code);
      if (live?.level) return { ok: false, reason: "bad_city" };
      // Never replace a city while someone is playing in it; coop edits go through the socket.
      if (live && live.players.length > 0) return { ok: false, reason: "in_use" };
      const stored = peekAuth(code);
      const label = name?.trim() || live?.name || peekSave(code)?.name || code;
      let issued: string | undefined;
      let owner: string | undefined;
      if (!stored) {
        // Only an idle in-memory room without a file (should not happen) blocks a create.
        if (live) return { ok: false, reason: "forbidden" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else if (stored.legacy) {
        // Migration: saves from before this fix have no owner. The first non-older upload claims it.
        if (next.tick < stored.tick) return { ok: false, reason: "stale" };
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
    listRooms() {
      const listed: RoomListing[] = savedRooms().filter((entry) => !isLevelRoom(entry.code));
      for (const room of rooms.values()) {
        if (room.level) continue;
        const existing = listed.find((entry) => entry.code === room.code);
        const live = room.players.length > 0;
        const thumb = live ? room.thumb ?? readThumb(peekSave(room.code)?.thumb) : undefined;
        const summary: RoomListing = {
          code: room.code,
          name: room.name,
          savedAt: new Date().toISOString(),
          population: room.city.levels.reduce((sum, level, index) => sum + (room.city.zones[index] === 1 ? level * 12 : 0), 0),
          funds: room.city.funds,
          players: room.players.length,
          level: null,
          ...(live && thumb ? { thumb } : {}),
          ...(live ? { hosts: room.players.map((player) => player.name) } : {}),
        };
        if (existing) Object.assign(existing, summary);
        else listed.push(summary);
      }
      return listed.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    },
  };
}

function createRoom(code: string): Room {
  const parsed = parseLevelRoom(code);
  if (parsed) {
    const def = levelById(parsed.level);
    if (!def) {
      return { code, name: code, city: createCity(), players: [], locks: new Map(), level: null, chat: [], emptyAt: null, thumb: null };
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
      thumb: null,
    };
  }
  const saved = peekSave(code);
  return {
    code,
    name: saved?.name || code,
    city: loadCity(code) ?? createCity(),
    players: [],
    locks: new Map(),
    level: null,
    chat: [],
    emptyAt: null,
    thumb: readThumb(saved?.thumb) ?? null,
  };
}

/** Place or replace a seat. Same clientId reclaims the old socket so a refresh is not room_full. */
function seatPlayer(room: Room, socket: Socket, name: string, clientId: string): Player | null {
  const previous = room.players.find((entry) => entry.clientId === clientId);
  if (previous) {
    const oldSocket = previous.socket;
    previous.socket = socket;
    previous.name = name;
    previous.id = clientId;
    if (oldSocket !== socket) {
      oldSocket.emit("replaced");
      oldSocket.disconnect(true);
    }
    return previous;
  }
  if (room.players.length >= MAX_PLAYERS) return null;
  const player: Player = {
    id: clientId,
    clientId,
    name,
    socket,
    slot: room.players.length,
    lookX: 0,
    lookZ: 0,
    doing: "",
    focus: "city",
    rideId: -1,
    rideSeat: -1,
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
  }));
}

function emitState(room: Room): void {
  const payload = { meta: buildMeta(room.city), cells: packCells(room.city), level: room.level };
  for (const player of room.players) player.socket.emit("state", payload);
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
  if (command.type === "hire") {
    return {
      command: blocked.length > 0 ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "choose" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return { command, blocked: [] };
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm" || command.type === "mine") {
    // The Erlebnispark covers 3×3 cells: a lock on any of them blocks placing it.
    if (command.type === "service" && command.kind === ServiceKind.Tierpark) {
      for (const cell of tierparkCells(room.city, command.index) ?? []) {
        const lock = freshLock(room, cell, now);
        if (lock && lock.playerId !== playerId && !blocked.includes(cell)) blocked.push(cell);
      }
      if (blocked.length > 0) return { command: { type: "road", cells: [] }, blocked };
    }
    return {
      command: blocked.includes(command.index) ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "zone") return { command: { ...command, cells: allowed }, blocked };
  return { command: { ...command, cells: allowed }, blocked };
}
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { applyCommand, createCity, tierparkCells } from "../../shared/src/city.ts";
import { uniqueCells } from "../../shared/src/grid.ts";
import { createLevelCity, evaluateLevel, isLevelRoom, levelById, levelRoomCode, parseLevelRoom } from "../../shared/src/levels.ts";
import { CHAT_HISTORY, cleanChat, cleanClientId, cleanName, cleanRoom, commandCells, parseCommand, type ChatMessage, type LevelSync } from "../../shared/src/protocol.ts";
import { buildMeta, refreshUtilities, stepSimulation } from "../../shared/src/sim.ts";
import { packCells, ServiceKind, writeCity, type CityState, type Command, type PublicPlayer } from "../../shared/src/types.ts";
import { deleteCity, loadCity, peekAuth, peekSave, saveCity, savedRooms, type OnlinePlayerListing, type RoomListing } from "./persist.ts";

const MAX_PLAYERS = 2;
/** 2 ticks/s. CITYLINE_TICK_MS speeds the server up for automated coop tests only. */
const TICK_MS = Math.max(20, Number(process.env.CITYLINE_TICK_MS) || 500);
const LOCK_MS = 5000;
/** Keep an empty coop room in memory so a dropped host can rejoin without resetting the map. */
const EMPTY_ROOM_MS = 15 * 60 * 1000;

interface Player {
  id: string;
  clientId: string;
  name: string;
  socket: Socket;
  slot: number;
  lookX: number;
  lookZ: number;
}

interface Room {
  code: string;
  name: string;
  city: ReturnType<typeof createCity>;
  players: Player[];
  locks: Map<number, { playerId: string; at: number }>;
  level: LevelSync | null;
  chat: ChatMessage[];
  emptyAt: number | null;
}

export interface ImportAuth {
  key?: string;
  rev?: string;
}

export type ImportResult =
  | { ok: true; rev: string; key?: string }
  | { ok: false; reason: "in_use" | "forbidden" | "stale" | "bad_city" };

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function sameHash(key: string | undefined, owner: string): boolean {
  if (!key) return false;
  const left = Buffer.from(hashKey(key), "hex");
  const right = Buffer.from(owner, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function attachCityServer(io: Server): {
  listRooms: () => RoomListing[];
  listPlayers: () => OnlinePlayerListing[];
  importCity: (code: string, city: CityState, name?: string, auth?: ImportAuth) => ImportResult;
  removeCity: (code: string) => "ok" | "missing" | "in_use";
} {
  const rooms = new Map<string, Room>();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.players.length === 0) {
        if (room.emptyAt !== null && now - room.emptyAt > EMPTY_ROOM_MS) {
          if (!room.level) saveCity(room.code, room.city, room.name, { keepRev: true });
          rooms.delete(code);
        }
        continue;
      }
      const frozen = room.level !== null && room.level.outcome !== "playing";
      if (!frozen) {
        stepSimulation(room.city);
        if (room.level) syncLevel(room);
        else if (room.city.tick % 8 === 0) saveCity(room.code, room.city, room.name);
      }
      emitState(room);
    }
  }, TICK_MS);
  timer.unref?.();

  io.on("connection", (socket) => {
    let joined: { room: Room; player: Player } | null = null;

    socket.on("join", (payload: unknown) => {
      if (joined) return;
      const body = payload as { room?: unknown; name?: unknown; level?: unknown; clientId?: unknown };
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
      const seated = seatPlayer(room, socket, cleanName(body?.name), clientId);
      if (!seated) {
        socket.emit("joinError", { reason: "room_full" });
        return;
      }
      rooms.set(code, room);
      room.emptyAt = null;
      joined = { room, player: seated };
      socket.emit("welcome", {
        playerId: seated.id,
        slot: seated.slot,
        room: room.code,
        players: publicPlayers(room),
        level: room.level?.id ?? null,
        chat: room.chat,
      });
      emitState(room);
      broadcastPlayers(room);
    });

    socket.on("chat", (payload: unknown) => {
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

    socket.on("lock", (payload: unknown) => {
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

    socket.on("unlock", () => {
      if (!joined) return;
      releaseLocks(joined.room, joined.player.id);
      broadcastLocks(joined.room);
    });

    socket.on("look", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { x?: unknown; z?: unknown };
      const x = Number(body?.x);
      const z = Number(body?.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      joined.player.lookX = Math.max(-400, Math.min(400, x));
      joined.player.lookZ = Math.max(-400, Math.min(400, z));
      broadcastPlayers(joined.room);
    });

    socket.on("cursor", (payload: unknown) => {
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

    socket.on("levelReset", () => {
      if (!joined?.room.level) return;
      resetLevel(joined.room);
      emitState(joined.room);
      broadcastLocks(joined.room);
    });

    socket.on("command", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { id?: unknown; command?: unknown };
      const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
      const command = parseCommand(body?.command);
      if (!id || !command) {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      if (joined.room.level && joined.room.level.outcome !== "playing") {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      const owned = filterLocked(joined.room, joined.player.id, command);
      const result = applyCommand(joined.room.city, owned.command);
      if (result.applied.length > 0) refreshUtilities(joined.room.city);
      if (owned.blocked.length > 0) {
        result.rejected.push(...owned.blocked);
        if (!result.ok) result.reason = "locked";
      }
      releaseLocks(joined.room, joined.player.id);
      socket.emit("commandResult", { id, ...result });
      emitState(joined.room);
      broadcastLocks(joined.room);
      if (result.applied.length > 0) {
        if (joined.room.level) syncLevel(joined.room);
        else saveCity(joined.room.code, joined.room.city, joined.room.name);
      }
    });

    socket.on("disconnect", () => {
      if (!joined) return;
      const { room, player } = joined;
      joined = null;
      // Replaced by a later socket of the same client — leave the living seat alone.
      if (player.socket !== socket) return;
      releaseLocks(room, player.id);
      for (const other of room.players) {
        if (other.id === player.id) continue;
        other.socket.emit("cursorGone", { playerId: player.id });
      }
      room.players = room.players.filter((entry) => entry.socket !== socket);
      room.players.forEach((entry, index) => {
        entry.slot = index;
      });
      broadcastLocks(room);
      broadcastPlayers(room);
      if (room.players.length === 0) {
        if (!room.level) saveCity(room.code, room.city, room.name);
        room.emptyAt = Date.now();
      }
    });
  });

  return {
    removeCity(code) {
      const live = rooms.get(code);
      if (live && live.players.length > 0) return "in_use";
      if (live) rooms.delete(code);
      return deleteCity(code) ? "ok" : "missing";
    },
    importCity(code, next, name, auth = {}) {
      if (isLevelRoom(code)) return { ok: false, reason: "bad_city" };
      const live = rooms.get(code);
      if (live?.level) return { ok: false, reason: "bad_city" };
      // Never replace a city while someone is playing in it; coop edits go through the socket.
      if (live && live.players.length > 0) return { ok: false, reason: "in_use" };
      const stored = peekAuth(code);
      const label = name?.trim() || live?.name || peekSave(code)?.name || code;
      let issued: string | undefined;
      let owner: string | undefined;
      if (!stored) {
        // Only an idle in-memory room without a file (should not happen) blocks a create.
        if (live) return { ok: false, reason: "forbidden" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else if (stored.legacy) {
        // Migration: saves from before this fix have no owner. The first non-older upload claims it.
        if (next.tick < stored.tick) return { ok: false, reason: "stale" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else {
        // Rooms born from a coop join have no owner: they change only through the socket.
        if (!stored.owner || !sameHash(auth.key, stored.owner)) return { ok: false, reason: "forbidden" };
        // Optimistic concurrency: the uploader must have seen the current server revision.
        if (!auth.rev || auth.rev !== stored.rev) return { ok: false, reason: "stale" };
      }
      if (live) {
        writeCity(live.city, packCells(next), buildMeta(next));
        refreshUtilities(live.city);
        live.name = label;
      } else {
        refreshUtilities(next);
      }
      const rev = saveCity(code, live?.city ?? next, label, owner ? { owner } : {});
      if (!rev) return { ok: false, reason: "bad_city" };
      return issued ? { ok: true, rev, key: issued } : { ok: true, rev };
    },
    listRooms() {
      const listed: RoomListing[] = savedRooms().filter((entry) => !isLevelRoom(entry.code));
      for (const room of rooms.values()) {
        const existing = listed.find((entry) => entry.code === room.code);
        const live = room.players.length > 0;
        const summary: RoomListing = {
          code: room.code,
          name: room.name,
          savedAt: new Date().toISOString(),
          population: room.city.levels.reduce((sum, level, index) => sum + (room.city.zones[index] === 1 ? level * 12 : 0), 0),
          funds: room.city.funds,
          players: room.players.length,
          level: room.level?.id ?? null,
          ...(live ? { hosts: room.players.map((player) => player.name) } : {}),
        };
        if (existing) Object.assign(existing, summary);
        else listed.push(summary);
      }
      return listed.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    },
    listPlayers() {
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
      return { code, name: code, city: createCity(), players: [], locks: new Map(), level: null, chat: [], emptyAt: null };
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
    };
  }
  const saved = peekSave(code);
  return {
    code,
    name: saved?.name || code,
    city: loadCity(code) ?? createCity(),
    players: [],
    locks: new Map(),
    level: null,
    chat: [],
    emptyAt: null,
  };
}

/** Place or replace a seat. Same clientId reclaims the old socket so a refresh is not room_full. */
function seatPlayer(room: Room, socket: Socket, name: string, clientId: string): Player | null {
  const previous = room.players.find((entry) => entry.clientId === clientId);
  if (previous) {
    const oldSocket = previous.socket;
    previous.socket = socket;
    previous.name = name;
    previous.id = clientId;
    if (oldSocket !== socket) {
      oldSocket.emit("replaced");
      oldSocket.disconnect(true);
    }
    return previous;
  }
  if (room.players.length >= MAX_PLAYERS) return null;
  const player: Player = {
    id: clientId,
    clientId,
    name,
    socket,
    slot: room.players.length,
    lookX: 0,
    lookZ: 0,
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

function publicPlayers(room: Room): PublicPlayer[] {
  return room.players.map((player) => ({
    id: player.id,
    name: player.name,
    slot: player.slot,
    lookX: player.lookX,
    lookZ: player.lookZ,
  }));
}

function emitState(room: Room): void {
  const payload = { meta: buildMeta(room.city), cells: packCells(room.city), level: room.level };
  for (const player of room.players) player.socket.emit("state", payload);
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
  if (command.type === "hire") {
    return {
      command: blocked.length > 0 ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "choose" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return { command, blocked: [] };
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm") {
    // The Erlebnispark covers 3×3 cells: a lock on any of them blocks placing it.
    if (command.type === "service" && command.kind === ServiceKind.Tierpark) {
      for (const cell of tierparkCells(room.city, command.index) ?? []) {
        const lock = freshLock(room, cell, now);
        if (lock && lock.playerId !== playerId && !blocked.includes(cell)) blocked.push(cell);
      }
      if (blocked.length > 0) return { command: { type: "road", cells: [] }, blocked };
    }
    return {
      command: blocked.includes(command.index) ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "zone") return { command: { ...command, cells: allowed }, blocked };
  return { command: { ...command, cells: allowed }, blocked };
}
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Server, Socket } from "socket.io";
import { applyCommand, createCity, tierparkCells } from "../../shared/src/city.ts";
import { uniqueCells } from "../../shared/src/grid.ts";
import { createLevelCity, evaluateLevel, isLevelRoom, levelById, levelRoomCode, parseLevelRoom } from "../../shared/src/levels.ts";
import { CHAT_HISTORY, cleanChat, cleanClientId, cleanName, cleanRoom, commandCells, parseCommand, type ChatMessage, type LevelSync } from "../../shared/src/protocol.ts";
import { buildMeta, refreshUtilities, stepSimulation } from "../../shared/src/sim.ts";
import { packCells, ServiceKind, writeCity, type CityState, type Command, type PublicPlayer } from "../../shared/src/types.ts";
import { deleteCity, loadCity, peekAuth, peekSave, saveCity, savedRooms, type RoomListing } from "./persist.ts";

const MAX_PLAYERS = 2;
/** 2 ticks/s. CITYLINE_TICK_MS speeds the server up for automated coop tests only. */
const TICK_MS = Math.max(20, Number(process.env.CITYLINE_TICK_MS) || 500);
const LOCK_MS = 5000;
/** Keep an empty coop room in memory so a dropped host can rejoin without resetting the map. */
const EMPTY_ROOM_MS = 15 * 60 * 1000;

interface Player {
  id: string;
  clientId: string;
  name: string;
  socket: Socket;
  slot: number;
  lookX: number;
  lookZ: number;
}

interface Room {
  code: string;
  name: string;
  city: ReturnType<typeof createCity>;
  players: Player[];
  locks: Map<number, { playerId: string; at: number }>;
  level: LevelSync | null;
  chat: ChatMessage[];
  emptyAt: number | null;
}

export interface ImportAuth {
  key?: string;
  rev?: string;
}

export type ImportResult =
  | { ok: true; rev: string; key?: string }
  | { ok: false; reason: "in_use" | "forbidden" | "stale" | "bad_city" };

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

function sameHash(key: string | undefined, owner: string): boolean {
  if (!key) return false;
  const left = Buffer.from(hashKey(key), "hex");
  const right = Buffer.from(owner, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function attachCityServer(io: Server): {
  listRooms: () => RoomListing[];
  importCity: (code: string, city: CityState, name?: string, auth?: ImportAuth) => ImportResult;
  removeCity: (code: string) => "ok" | "missing" | "in_use";
} {
  const rooms = new Map<string, Room>();

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      if (room.players.length === 0) {
        if (room.emptyAt !== null && now - room.emptyAt > EMPTY_ROOM_MS) {
          if (!room.level) saveCity(room.code, room.city, room.name, { keepRev: true });
          rooms.delete(code);
        }
        continue;
      }
      const frozen = room.level !== null && room.level.outcome !== "playing";
      if (!frozen) {
        stepSimulation(room.city);
        if (room.level) syncLevel(room);
        else if (room.city.tick % 8 === 0) saveCity(room.code, room.city, room.name);
      }
      emitState(room);
    }
  }, TICK_MS);
  timer.unref?.();

  io.on("connection", (socket) => {
    let joined: { room: Room; player: Player } | null = null;

    socket.on("join", (payload: unknown) => {
      if (joined) return;
      const body = payload as { room?: unknown; name?: unknown; level?: unknown; clientId?: unknown };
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
      const seated = seatPlayer(room, socket, cleanName(body?.name), clientId);
      if (!seated) {
        socket.emit("joinError", { reason: "room_full" });
        return;
      }
      rooms.set(code, room);
      room.emptyAt = null;
      joined = { room, player: seated };
      socket.emit("welcome", {
        playerId: seated.id,
        slot: seated.slot,
        room: room.code,
        players: publicPlayers(room),
        level: room.level?.id ?? null,
        chat: room.chat,
      });
      emitState(room);
      broadcastPlayers(room);
    });

    socket.on("chat", (payload: unknown) => {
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

    socket.on("lock", (payload: unknown) => {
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

    socket.on("unlock", () => {
      if (!joined) return;
      releaseLocks(joined.room, joined.player.id);
      broadcastLocks(joined.room);
    });

    socket.on("look", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { x?: unknown; z?: unknown };
      const x = Number(body?.x);
      const z = Number(body?.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      joined.player.lookX = Math.max(-400, Math.min(400, x));
      joined.player.lookZ = Math.max(-400, Math.min(400, z));
      broadcastPlayers(joined.room);
    });

    socket.on("cursor", (payload: unknown) => {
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

    socket.on("levelReset", () => {
      if (!joined?.room.level) return;
      resetLevel(joined.room);
      emitState(joined.room);
      broadcastLocks(joined.room);
    });

    socket.on("command", (payload: unknown) => {
      if (!joined) return;
      const body = payload as { id?: unknown; command?: unknown };
      const id = typeof body?.id === "string" ? body.id.slice(0, 64) : "";
      const command = parseCommand(body?.command);
      if (!id || !command) {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      if (joined.room.level && joined.room.level.outcome !== "playing") {
        socket.emit("commandResult", { id, ok: false, reason: "rejected", spent: 0, rejected: [] });
        return;
      }
      const owned = filterLocked(joined.room, joined.player.id, command);
      const result = applyCommand(joined.room.city, owned.command);
      if (result.applied.length > 0) refreshUtilities(joined.room.city);
      if (owned.blocked.length > 0) {
        result.rejected.push(...owned.blocked);
        if (!result.ok) result.reason = "locked";
      }
      releaseLocks(joined.room, joined.player.id);
      socket.emit("commandResult", { id, ...result });
      emitState(joined.room);
      broadcastLocks(joined.room);
      if (result.applied.length > 0) {
        if (joined.room.level) syncLevel(joined.room);
        else saveCity(joined.room.code, joined.room.city, joined.room.name);
      }
    });

    socket.on("disconnect", () => {
      if (!joined) return;
      const { room, player } = joined;
      joined = null;
      // Replaced by a later socket of the same client — leave the living seat alone.
      if (player.socket !== socket) return;
      releaseLocks(room, player.id);
      for (const other of room.players) {
        if (other.id === player.id) continue;
        other.socket.emit("cursorGone", { playerId: player.id });
      }
      room.players = room.players.filter((entry) => entry.socket !== socket);
      room.players.forEach((entry, index) => {
        entry.slot = index;
      });
      broadcastLocks(room);
      broadcastPlayers(room);
      if (room.players.length === 0) {
        if (!room.level) saveCity(room.code, room.city, room.name);
        room.emptyAt = Date.now();
      }
    });
  });

  return {
    removeCity(code) {
      const live = rooms.get(code);
      if (live && live.players.length > 0) return "in_use";
      if (live) rooms.delete(code);
      return deleteCity(code) ? "ok" : "missing";
    },
    importCity(code, next, name, auth = {}) {
      if (isLevelRoom(code)) return { ok: false, reason: "bad_city" };
      const live = rooms.get(code);
      if (live?.level) return { ok: false, reason: "bad_city" };
      // Never replace a city while someone is playing in it; coop edits go through the socket.
      if (live && live.players.length > 0) return { ok: false, reason: "in_use" };
      const stored = peekAuth(code);
      const label = name?.trim() || live?.name || peekSave(code)?.name || code;
      let issued: string | undefined;
      let owner: string | undefined;
      if (!stored) {
        // Only an idle in-memory room without a file (should not happen) blocks a create.
        if (live) return { ok: false, reason: "forbidden" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else if (stored.legacy) {
        // Migration: saves from before this fix have no owner. The first non-older upload claims it.
        if (next.tick < stored.tick) return { ok: false, reason: "stale" };
        issued = randomBytes(24).toString("base64url");
        owner = hashKey(issued);
      } else {
        // Rooms born from a coop join have no owner: they change only through the socket.
        if (!stored.owner || !sameHash(auth.key, stored.owner)) return { ok: false, reason: "forbidden" };
        // Optimistic concurrency: the uploader must have seen the current server revision.
        if (!auth.rev || auth.rev !== stored.rev) return { ok: false, reason: "stale" };
      }
      if (live) {
        writeCity(live.city, packCells(next), buildMeta(next));
        refreshUtilities(live.city);
        live.name = label;
      } else {
        refreshUtilities(next);
      }
      const rev = saveCity(code, live?.city ?? next, label, owner ? { owner } : {});
      if (!rev) return { ok: false, reason: "bad_city" };
      return issued ? { ok: true, rev, key: issued } : { ok: true, rev };
    },
    listRooms() {
      const listed: RoomListing[] = savedRooms().filter((entry) => !isLevelRoom(entry.code));
      for (const room of rooms.values()) {
        const existing = listed.find((entry) => entry.code === room.code);
        const summary = {
          code: room.code,
          name: room.name,
          savedAt: new Date().toISOString(),
          population: room.city.levels.reduce((sum, level, index) => sum + (room.city.zones[index] === 1 ? level * 12 : 0), 0),
          funds: room.city.funds,
          players: room.players.length,
          level: room.level?.id ?? null,
        };
        if (existing) Object.assign(existing, summary);
        else listed.push(summary);
      }
      return listed.sort((a, b) => b.players - a.players || a.code.localeCompare(b.code));
    },
  };
}

function createRoom(code: string): Room {
  const parsed = parseLevelRoom(code);
  if (parsed) {
    const def = levelById(parsed.level);
    if (!def) {
      return { code, name: code, city: createCity(), players: [], locks: new Map(), level: null, chat: [], emptyAt: null };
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
    };
  }
  const saved = peekSave(code);
  return {
    code,
    name: saved?.name || code,
    city: loadCity(code) ?? createCity(),
    players: [],
    locks: new Map(),
    level: null,
    chat: [],
    emptyAt: null,
  };
}

/** Place or replace a seat. Same clientId reclaims the old socket so a refresh is not room_full. */
function seatPlayer(room: Room, socket: Socket, name: string, clientId: string): Player | null {
  const previous = room.players.find((entry) => entry.clientId === clientId);
  if (previous) {
    const oldSocket = previous.socket;
    previous.socket = socket;
    previous.name = name;
    previous.id = clientId;
    if (oldSocket !== socket) {
      oldSocket.emit("replaced");
      oldSocket.disconnect(true);
    }
    return previous;
  }
  if (room.players.length >= MAX_PLAYERS) return null;
  const player: Player = {
    id: clientId,
    clientId,
    name,
    socket,
    slot: room.players.length,
    lookX: 0,
    lookZ: 0,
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

function publicPlayers(room: Room): PublicPlayer[] {
  return room.players.map((player) => ({
    id: player.id,
    name: player.name,
    slot: player.slot,
    lookX: player.lookX,
    lookZ: player.lookZ,
  }));
}

function emitState(room: Room): void {
  const payload = { meta: buildMeta(room.city), cells: packCells(room.city), level: room.level };
  for (const player of room.players) player.socket.emit("state", payload);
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
  if (command.type === "hire") {
    return {
      command: blocked.length > 0 ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "choose" || command.type === "relaxed" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return { command, blocked: [] };
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm") {
    // The Erlebnispark covers 3×3 cells: a lock on any of them blocks placing it.
    if (command.type === "service" && command.kind === ServiceKind.Tierpark) {
      for (const cell of tierparkCells(room.city, command.index) ?? []) {
        const lock = freshLock(room, cell, now);
        if (lock && lock.playerId !== playerId && !blocked.includes(cell)) blocked.push(cell);
      }
      if (blocked.length > 0) return { command: { type: "road", cells: [] }, blocked };
    }
    return {
      command: blocked.includes(command.index) ? { type: "road", cells: [] } : command,
      blocked,
    };
  }
  if (command.type === "zone") return { command: { ...command, cells: allowed }, blocked };
  return { command: { ...command, cells: allowed }, blocked };
}
