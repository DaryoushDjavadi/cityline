import { buildingInfo, serviceInfo, tradeDeal } from "./catalog.ts";
import { parseZooOp } from "./zoo.ts";
import { Zone, type Command, type PublicPlayer, type ServiceId, type SimMeta, type ZoneId } from "./types.ts";

export interface JoinPayload {
  room: string;
  name: string;
  level?: number;
  clientId?: string;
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
  cells: Uint8Array;
  level?: LevelSync | null;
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

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "Spieler";
  const name = value.trim().replace(/\s+/g, " ").slice(0, 18);
  return name.length > 0 ? name : "Spieler";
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
  const focus = value.trim().toLowerCase().replace(/[^a-z0-9:_-]/g, "").slice(0, 32);
  return focus;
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

export function parseCommand(raw: unknown): Command | null {
  if (!raw || typeof raw !== "object") return null;
  const command = raw as { type?: unknown; cells?: unknown; zone?: unknown; index?: unknown; kind?: unknown; value?: unknown; workplace?: unknown; home?: unknown; slot?: unknown; deal?: unknown; action?: unknown; layer?: unknown; event?: unknown; option?: unknown; id?: unknown };
  if (command.type === "road" || command.type === "bridge" || command.type === "fill" || command.type === "bulldoze" || command.type === "line" || command.type === "pipe") {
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
  if (command.type === "build") {
    if (!Array.isArray(command.cells) || typeof command.kind !== "string" || !buildingInfo(command.kind)) return null;
    return {
      type: "build",
      kind: command.kind,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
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
    return { type: "service", index: command.index as number, kind: command.kind as ServiceId };
  }
  if (command.type === "budget") {
    if (!Number.isInteger(command.index) || !Number.isInteger(command.value)) return null;
    return { type: "budget", index: command.index as number, value: command.value as number };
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
  if (command.type === "trade") {
    if (!Number.isInteger(command.index) || typeof command.deal !== "string" || !tradeDeal(command.deal)) return null;
    return { type: "trade", index: command.index as number, deal: command.deal };
  }
  if (command.type === "choose") {
    if (typeof command.event !== "string" || command.event.length > 24 || !Number.isInteger(command.option)) return null;
    if ((command.option as number) < 0 || (command.option as number) > 3) return null;
    return { type: "choose", event: command.event, option: command.option as number };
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
    if (command.action !== "shaft" && command.action !== "furnace" && command.action !== "foundry" && command.action !== "smelt") return null;
    return { type: "mine", index: command.index as number, action: command.action };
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
  return null;
}

export function commandCells(command: Command): number[] {
  if (command.type === "choose" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return command.type === "tourism" && command.action === "track" ? [command.home] : [];
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm" || command.type === "mine") return [command.index];
  if (command.type === "hire") return [command.workplace, command.home];
  return command.cells;
}
import { buildingInfo, serviceInfo, tradeDeal } from "./catalog.ts";
import { parseZooOp } from "./zoo.ts";
import { Zone, type Command, type PublicPlayer, type ServiceId, type SimMeta, type ZoneId } from "./types.ts";

export interface JoinPayload {
  room: string;
  name: string;
  level?: number;
  clientId?: string;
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
  cells: Uint8Array;
  level?: LevelSync | null;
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

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "Spieler";
  const name = value.trim().replace(/\s+/g, " ").slice(0, 18);
  return name.length > 0 ? name : "Spieler";
}

export function cleanChat(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
  return text.length > 0 ? text : null;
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

export function parseCommand(raw: unknown): Command | null {
  if (!raw || typeof raw !== "object") return null;
  const command = raw as { type?: unknown; cells?: unknown; zone?: unknown; index?: unknown; kind?: unknown; value?: unknown; workplace?: unknown; home?: unknown; slot?: unknown; deal?: unknown; action?: unknown; layer?: unknown; event?: unknown; option?: unknown; id?: unknown };
  if (command.type === "road" || command.type === "bridge" || command.type === "fill" || command.type === "bulldoze" || command.type === "line" || command.type === "pipe") {
    if (!Array.isArray(command.cells)) return null;
    return { type: command.type, cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[] };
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
  if (command.type === "strip") {
    if (!Array.isArray(command.cells) || (command.layer !== "line" && command.layer !== "pipe")) return null;
    return {
      type: "strip",
      layer: command.layer,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
    };
  }
  if (command.type === "build") {
    if (!Array.isArray(command.cells) || typeof command.kind !== "string" || !buildingInfo(command.kind)) return null;
    return {
      type: "build",
      kind: command.kind,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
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
    return { type: "service", index: command.index as number, kind: command.kind as ServiceId };
  }
  if (command.type === "budget") {
    if (!Number.isInteger(command.index) || !Number.isInteger(command.value)) return null;
    return { type: "budget", index: command.index as number, value: command.value as number };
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
  if (command.type === "trade") {
    if (!Number.isInteger(command.index) || typeof command.deal !== "string" || !tradeDeal(command.deal)) return null;
    return { type: "trade", index: command.index as number, deal: command.deal };
  }
  if (command.type === "choose") {
    if (typeof command.event !== "string" || command.event.length > 24 || !Number.isInteger(command.option)) return null;
    if ((command.option as number) < 0 || (command.option as number) > 3) return null;
    return { type: "choose", event: command.event, option: command.option as number };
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
  return null;
}

export function commandCells(command: Command): number[] {
  if (command.type === "choose" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return command.type === "tourism" && command.action === "track" ? [command.home] : [];
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm") return [command.index];
  if (command.type === "hire") return [command.workplace, command.home];
  return command.cells;
}
import { buildingInfo, serviceInfo, tradeDeal } from "./catalog.ts";
import { parseZooOp } from "./zoo.ts";
import { Zone, type Command, type PublicPlayer, type ServiceId, type SimMeta, type ZoneId } from "./types.ts";

export interface JoinPayload {
  room: string;
  name: string;
  level?: number;
  clientId?: string;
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
  cells: Uint8Array;
  level?: LevelSync | null;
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

export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "Spieler";
  const name = value.trim().replace(/\s+/g, " ").slice(0, 18);
  return name.length > 0 ? name : "Spieler";
}

export function cleanChat(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, CHAT_MAX);
  return text.length > 0 ? text : null;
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

export function parseCommand(raw: unknown): Command | null {
  if (!raw || typeof raw !== "object") return null;
  const command = raw as { type?: unknown; cells?: unknown; zone?: unknown; index?: unknown; kind?: unknown; value?: unknown; workplace?: unknown; home?: unknown; slot?: unknown; deal?: unknown; action?: unknown; layer?: unknown; event?: unknown; option?: unknown; id?: unknown; on?: unknown };
  if (command.type === "road" || command.type === "bridge" || command.type === "fill" || command.type === "bulldoze" || command.type === "line" || command.type === "pipe") {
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
  if (command.type === "build") {
    if (!Array.isArray(command.cells) || typeof command.kind !== "string" || !buildingInfo(command.kind)) return null;
    return {
      type: "build",
      kind: command.kind,
      cells: command.cells.filter((cell) => Number.isInteger(cell)) as number[],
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
    return { type: "service", index: command.index as number, kind: command.kind as ServiceId };
  }
  if (command.type === "budget") {
    if (!Number.isInteger(command.index) || !Number.isInteger(command.value)) return null;
    return { type: "budget", index: command.index as number, value: command.value as number };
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
  if (command.type === "trade") {
    if (!Number.isInteger(command.index) || typeof command.deal !== "string" || !tradeDeal(command.deal)) return null;
    return { type: "trade", index: command.index as number, deal: command.deal };
  }
  if (command.type === "choose") {
    if (typeof command.event !== "string" || command.event.length > 24 || !Number.isInteger(command.option)) return null;
    if ((command.option as number) < 0 || (command.option as number) > 3) return null;
    return { type: "choose", event: command.event, option: command.option as number };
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
  return null;
}

export function commandCells(command: Command): number[] {
  if (command.type === "choose" || command.type === "relaxed" || command.type === "order" || command.type === "zoo" || command.type === "tourism") return command.type === "tourism" && command.action === "track" ? [command.home] : [];
  if (command.type === "service" || command.type === "budget" || command.type === "gift" || command.type === "trade" || command.type === "farm") return [command.index];
  if (command.type === "hire") return [command.workplace, command.home];
  return command.cells;
}
