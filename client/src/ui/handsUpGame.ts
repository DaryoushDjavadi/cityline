/**
 * "Hände hoch!" – the ride mini-game, pure logic (no DOM, no server state, no physics).
 * It only reads where the rider seat is on the track and when the player presses. Windows open at
 * drops and loops; a press inside gives Gut or Perfekt, a window that closes unused is verpasst.
 */

export type EventKind = "drop" | "loop";
export interface GameEvent {
  kind: EventKind;
  /** Arc span of the piece (track units). */
  s0: number;
  s1: number;
}

export const POINTS = { perfect: 100, good: 50 } as const;
/** Window length in seconds and the Perfekt part (fractions of the window). */
export const WINDOW = {
  drop: { seconds: 1.8, perfect: [0.25, 0.6] },
  loop: { seconds: 2.2, perfect: [0.3, 0.65] },
} as const;

type State = "wait" | "open" | "hit" | "missed" | "skipped";
interface Slot extends GameEvent {
  state: State;
  /** Seconds since the window opened. */
  t: number;
}

export interface OpenWindow {
  kind: EventKind;
  /** 0..1 through the window. */
  t: number;
  perfect: readonly [number, number];
  seconds: number;
}

export type Outcome =
  | { type: "open"; kind: EventKind }
  | { type: "miss"; kind: EventKind }
  | { type: "lap"; score: number; max: number; valid: boolean; hits: number };

export type Press = { type: "perfect" | "good"; points: number; kind: EventKind } | { type: "none"; points: 0 };

/** The pieces that make a window: every drop and every loop of a coaster, in track order. */
export function eventKinds(pieces: readonly string[]): (EventKind | null)[] {
  return pieces.map((piece) => (piece === "down" || piece === "plunge" || piece === "fall" ? "drop" : piece === "loop" ? "loop" : null));
}

export class HandsGame {
  private readonly slots: Slot[];
  private prev = -1;
  score = 0;
  hits = 0;
  private valid = true;

  constructor(events: GameEvent[], readonly length: number) {
    this.slots = events.map((event) => ({ ...event, state: "wait", t: 0 }));
  }

  get count(): number {
    return this.slots.length;
  }
  /** Points possible in one lap. */
  get max(): number {
    return this.slots.length * POINTS.perfect;
  }
  get open(): OpenWindow | null {
    const slot = this.slots.find((entry) => entry.state === "open");
    if (!slot) return null;
    const rule = WINDOW[slot.kind];
    return { kind: slot.kind, t: Math.min(1, slot.t / rule.seconds), perfect: rule.perfect, seconds: rule.seconds };
  }
  get lapValid(): boolean {
    return this.valid;
  }
  /** Next window that has not opened yet (for the idle hint). */
  get next(): EventKind | null {
    return this.slots.find((entry) => entry.state === "wait")?.kind ?? null;
  }

  /** Advance by `dt` seconds with the rider seat at arc position `s`. `active` = the mini-game is on screen. */
  step(dt: number, s: number, active: boolean): Outcome[] {
    const out: Outcome[] = [];
    if (this.prev < 0) {
      // Boarding: events already behind us cannot be played this lap.
      this.prev = s;
      for (const slot of this.slots) if (slot.s1 < s) { slot.state = "skipped"; this.valid = false; }
    }
    if (s < this.prev - this.length / 2) {
      out.push({ type: "lap", score: this.score, max: this.max, valid: this.valid && this.count > 0, hits: this.hits });
      for (const slot of this.slots) { slot.state = "wait"; slot.t = 0; }
      this.score = 0;
      this.hits = 0;
      this.valid = true;
    }
    this.prev = s;
    for (const slot of this.slots) {
      if (slot.state === "wait" && s >= slot.s0) {
        if (!active || s > slot.s1 + 4) {
          slot.state = "skipped";
          this.valid = false;
        } else {
          slot.state = "open";
          slot.t = 0;
          out.push({ type: "open", kind: slot.kind });
        }
      } else if (slot.state === "open") {
        if (!active) {
          slot.state = "skipped";
          this.valid = false;
          continue;
        }
        slot.t += dt;
        if (slot.t >= WINDOW[slot.kind].seconds) {
          slot.state = "missed";
          out.push({ type: "miss", kind: slot.kind });
        }
      }
    }
    return out;
  }

  /** The player raised their hands. Only counts while a window is open. */
  press(): Press {
    const slot = this.slots.find((entry) => entry.state === "open");
    if (!slot) return { type: "none", points: 0 };
    const rule = WINDOW[slot.kind];
    const t = slot.t / rule.seconds;
    const perfect = t >= rule.perfect[0] && t <= rule.perfect[1];
    slot.state = "hit";
    const points = perfect ? POINTS.perfect : POINTS.good;
    this.score += points;
    this.hits += 1;
    return { type: perfect ? "perfect" : "good", points, kind: slot.kind };
  }
}

// ---------------------------------------------------------------- leaderboard (per coaster, local)

export interface Entry {
  score: number;
  /** Epoch ms. */
  at: number;
}
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const BOARD_KEY = "cityline.handsup.v1";
export const BOARD_SIZE = 5;

function readAll(store: Store | null): Record<string, Entry[]> {
  if (!store) return {};
  try {
    const raw = JSON.parse(store.getItem(BOARD_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, Entry[]> = {};
    for (const [key, list] of Object.entries(raw as Record<string, unknown>).slice(0, 200)) {
      if (!Array.isArray(list)) continue;
      out[key] = list
        .filter((entry): entry is Entry => !!entry && typeof (entry as Entry).score === "number" && Number.isFinite((entry as Entry).score) && (entry as Entry).score >= 0)
        .map((entry) => ({ score: Math.min(100_000, Math.round(entry.score)), at: Number.isFinite(entry.at) ? entry.at : 0 }))
        .sort((a, b) => b.score - a.score || a.at - b.at)
        .slice(0, BOARD_SIZE);
    }
    return out;
  } catch {
    return {};
  }
}

export function loadBoard(store: Store | null, key: string): Entry[] {
  return readAll(store)[key] ?? [];
}

/** Adds a lap result; returns the new top list and the rank (1-based) when it made the list, else 0. */
export function addScore(store: Store | null, key: string, score: number, at: number): { board: Entry[]; rank: number } {
  const all = readAll(store);
  const list = all[key] ?? [];
  const entry = { score: Math.round(score), at };
  const next = [...list, entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, BOARD_SIZE);
  const rank = next.indexOf(entry) + 1;
  all[key] = next;
  try {
    store?.setItem(BOARD_KEY, JSON.stringify(all));
  } catch {
    // Private mode / full storage: the board just does not persist.
  }
  return { board: next, rank };
}
