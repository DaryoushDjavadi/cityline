/** Friends across all cities: who is online, what they do, invitations and short messages from one to another. */
import { cleanChat } from "./protocol.ts";

/** What one can be invited to. "here" = simply over to me, "msg" = words only, "yes"/"no" = the answer. */
export const ASK_KINDS = ["here", "surf", "wake", "jetski", "snow", "skate", "pitbike", "bmx", "house", "billard", "mine", "seaworld", "msg", "yes", "no"] as const;
export type AskKind = (typeof ASK_KINDS)[number];

export interface FriendOnline {
  id: string;
  name: string;
  /** City they are in, and its code. */
  city: string;
  code: string;
  doing: string;
  players: number;
  /** In the same city as whoever asks. */
  here?: boolean;
  /** A level or a full city: nobody can come there. */
  shut?: boolean;
}

export interface Ask {
  kind: AskKind;
  text: string;
  /** What the answer is about. */
  about?: AskKind;
  x: number;
  z: number;
  cell: number;
}

export interface AskFrom extends Ask {
  id: string;
  name: string;
  code: string;
  city: string;
  here: boolean;
}

const number = (value: unknown, most: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.max(-most, Math.min(most, value)) : 0);
const isKind = (value: unknown): value is AskKind => ASK_KINDS.includes(value as AskKind);

export function cleanAsk(raw: unknown): Ask | null {
  const body = raw as Partial<Record<keyof Ask, unknown>> | null;
  if (!body || typeof body !== "object" || !isKind(body.kind)) return null;
  const text = cleanChat(body.text) ?? "";
  if (body.kind === "msg" && !text) return null;
  const cell = Number.isInteger(body.cell) && (body.cell as number) >= 0 && (body.cell as number) < 1e6 ? (body.cell as number) : -1;
  return { kind: body.kind, text, x: Math.round(number(body.x, 5000) * 10) / 10, z: Math.round(number(body.z, 5000) * 10) / 10, cell, ...(isKind(body.about) ? { about: body.about } : {}) };
}
