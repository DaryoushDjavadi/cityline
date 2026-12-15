/**
 * 0.137: global game speed (Pause, 0,5×, 1×, 2×) and a shared animation clock.
 * Solo: local. Koop: the server owns it; every state tick carries the room clock so all players stay in sync.
 */
import type { GameSpeed, SpeedClock } from "../../../shared/src/protocol.ts";

let speed: GameSpeed = 1;
let anchorWall = Date.now() / 1000;
let anchorGame = anchorWall;
/** Server clock minus local clock, in seconds. */
let skew = 0;
let requester: ((speed: GameSpeed) => void) | null = null;
/** 0.138.1: first room clock after joining is applied quietly; later changes are always announced. */
let synced = false;
const listeners = new Set<(speed: GameSpeed, by?: string) => void>();

/** Current game speed (0 = paused). */
export function gameSpeed(): GameSpeed {
  return speed;
}

/** Shared game seconds (wall clock scaled by the speed; identical for co-op players). */
export function gameClock(): number {
  const now = Date.now() / 1000 + skew;
  return anchorGame + (now - anchorWall) * speed;
}

function emit(by?: string): void {
  for (const listener of listeners) listener(speed, by);
}

/** Solo / local change: re-anchor so the clock continues without a jump. */
export function setLocalSpeed(next: GameSpeed): void {
  if (next === speed) return;
  const now = Date.now() / 1000 + skew;
  anchorGame = anchorGame + (now - anchorWall) * speed;
  anchorWall = now;
  speed = next;
  emit();
}

/** Room clock from the server (state ticks and "speed" events). */
export function applyRoomClock(clock: SpeedClock | undefined | null, announce = false): void {
  if (!clock) return;
  const changed = clock.speed !== speed;
  // A state tick can carry the new speed before the "speed" event arrives: announce it either way.
  const tell = announce || (synced && changed);
  synced = true;
  skew = clock.serverNow / 1000 - Date.now() / 1000;
  anchorWall = clock.anchorWall;
  anchorGame = clock.anchorGame;
  speed = clock.speed;
  if (changed || announce) emit(tell ? clock.by : undefined);
}

/** Back to 1× when leaving a room. */
export function resetSpeed(): void {
  skew = 0;
  synced = false;
  setLocalSpeed(1);
}

export function onSpeedChange(listener: (speed: GameSpeed, by?: string) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Game decides how a speed request goes out (socket in Koop, worker in solo). */
export function setSpeedRequester(fn: (speed: GameSpeed) => void): void {
  requester = fn;
}

export function requestSpeed(next: GameSpeed): void {
  if (requester) requester(next);
  else setLocalSpeed(next);
}

export function speedLabel(value: GameSpeed): string {
  return value === 0 ? "Pause" : value === 0.5 ? "0,5×" : value === 2 ? "2×" : "1×";
}
