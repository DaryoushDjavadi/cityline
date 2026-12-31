import { cleanName } from "../../../shared/src/protocol.ts";
import type { PublicPlayer } from "../../../shared/src/types.ts";

/** Individual signs of life are needed: everybody's own heartbeat rebroadcasts the whole player list. */
export const PEER_STALE_MS = 60_000;
export const PEER_HEARTBEAT_MS = 10_000;

export interface LocalPresence {
  playerId: string;
  clientId: string;
  name: string;
}

function normalized(name: string | undefined): string {
  return typeof name === "string" && name.trim() ? cleanName(name).toLocaleLowerCase("de-DE") : "";
}

/** Sessions are per tab, profiles and their names survive reopening the game. */
export function isOwnPresence(player: { id: string; name?: string }, self: LocalPresence): boolean {
  if (player.id && (player.id === self.playerId || player.id === self.clientId)) return true;
  const own = normalized(self.name);
  return own !== "" && normalized(player.name) === own;
}

function signature(player: PublicPlayer): string {
  return JSON.stringify([player.name, player.lookX, player.lookZ, player.doing ?? "", player.focus ?? "", player.rideId ?? -1, player.rideSeat ?? -1, player.avatar ?? null]);
}

interface Entry {
  player: PublicPlayer;
  signature: string;
  seen: number;
  expired: boolean;
}

export class PeerPresence {
  private readonly entries = new Map<string, Entry>();

  get snapshot(): PublicPlayer[] {
    return [...this.entries.values()].map((entry) => entry.player);
  }

  get(id: string): PublicPlayer | undefined {
    return this.entries.get(id)?.player;
  }

  clear(): void {
    this.entries.clear();
  }

  update(players: readonly PublicPlayer[], now: number): void {
    const next = new Set(players.map((player) => player.id));
    for (const id of [...this.entries.keys()]) if (!next.has(id)) this.entries.delete(id);
    for (const player of players) {
      const previous = this.entries.get(player.id);
      const sig = signature(player);
      if (!previous) {
        this.entries.set(player.id, { player, signature: sig, seen: now, expired: false });
      } else {
        // A repeated snapshot caused by another player does not make this one alive again.
        if (previous.signature !== sig) {
          previous.seen = now;
          previous.expired = false;
        }
        previous.player = player;
        previous.signature = sig;
      }
    }
  }

  /** Returns true when an expired player becomes visible again. */
  touch(id: string, now: number): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    entry.seen = now;
    const revived = entry.expired;
    entry.expired = false;
    return revived;
  }

  remove(id: string): void {
    this.entries.delete(id);
  }

  hidden(id: string): boolean {
    return this.entries.get(id)?.expired ?? false;
  }

  expire(now: number): string[] {
    const expired: string[] = [];
    for (const [id, entry] of this.entries) {
      if (!entry.expired && now - entry.seen > PEER_STALE_MS) {
        entry.expired = true;
        expired.push(id);
      }
    }
    return expired;
  }

  /** After this tab itself was suspended, give the other players time to send again. */
  resume(now: number): void {
    for (const entry of this.entries.values()) if (!entry.expired) entry.seen = now;
  }
}
