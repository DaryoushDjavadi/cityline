/** Coop wakeboarding: one player at the helm, one on the rope. A missing player is replaced by the computer. */

import { WAKE_KINDS, type WakeKind } from "./boatRoutes.ts";

export type WakeRole = "driver" | "rider";

export interface WakeSeat {
  id: string;
  name: string;
}

export interface WakeSeats {
  driver: WakeSeat | null;
  rider: WakeSeat | null;
  /** Player who asked to swap roles, if any. */
  swapAsk: string | null;
}

export interface WakeBoatPose {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  turnRate: number;
  /** No boat: the jetski of this player pulls. */
  jet?: string;
}

export interface WakeRiderPose {
  ropeAngle: number;
  y: number;
  vy: number;
  edge: number;
  carveYaw: number;
  /** Board turned by spins, stance included. */
  turned: number;
  spinRate: number;
  pitch: number;
  flip: number;
  trick: string;
  airborne: boolean;
  crashed: boolean;
  switchStance: boolean;
  points: number;
  /** Design on the board, index in BOARD_STYLES. */
  board?: number;
}

/** A floating obstacle: place, direction, side of the boat. */
export interface WakeCoursePiece {
  kind: WakeKind;
  x: number;
  z: number;
  yaw: number;
  side: 1 | -1;
}

export interface WakePosePayload {
  boat?: WakeBoatPose;
  rider?: WakeRiderPose;
  /** Obstacles on the water, sent about once a second by the one who laid them, so everybody sees the same. */
  course?: WakeCoursePiece[];
  /** Route of the city that is ridden, 0 = a free round. */
  route?: number;
}

export function emptyWakeSeats(): WakeSeats {
  return { driver: null, rider: null, swapAsk: null };
}

export function wakeRoleOf(seats: WakeSeats, id: string): WakeRole | null {
  return seats.driver?.id === id ? "driver" : seats.rider?.id === id ? "rider" : null;
}

/** Take the wanted seat, or the other one when it is taken. Returns the role, or null when both are taken. */
export function takeWakeSeat(seats: WakeSeats, player: WakeSeat, wanted: WakeRole): WakeRole | null {
  const other: WakeRole = wanted === "driver" ? "rider" : "driver";
  const free = (role: WakeRole): boolean => !seats[role] || seats[role]!.id === player.id;
  const role = free(wanted) ? wanted : free(other) ? other : null;
  if (!role) return null;
  leaveWakeSeat(seats, player.id);
  seats[role] = { id: player.id, name: player.name };
  return role;
}

export function leaveWakeSeat(seats: WakeSeats, id: string): boolean {
  let changed = false;
  for (const role of ["driver", "rider"] as const) {
    if (seats[role]?.id === id) {
      seats[role] = null;
      changed = true;
    }
  }
  if (changed) seats.swapAsk = null;
  return changed;
}

/** Alone: change role at once. Together: the partner has to agree with the same button. */
export function swapWakeSeats(seats: WakeSeats, id: string): boolean {
  if (!wakeRoleOf(seats, id)) return false;
  if (seats.driver && seats.rider && (seats.swapAsk === null || seats.swapAsk === id)) {
    seats.swapAsk = seats.swapAsk === id ? null : id;
    return true;
  }
  const driver = seats.driver;
  seats.driver = seats.rider;
  seats.rider = driver;
  seats.swapAsk = null;
  return true;
}

function num(value: unknown, min: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : 0;
}

/** Clean a pose from the network. Only parts that the sender may control get through. */
export function cleanWakePose(payload: unknown, seats: WakeSeats, id: string): WakePosePayload | null {
  const role = wakeRoleOf(seats, id);
  if (!role || !payload || typeof payload !== "object") return null;
  const body = payload as { boat?: Record<string, unknown>; rider?: Record<string, unknown>; course?: unknown; route?: unknown };
  const out: WakePosePayload = {};
  if (body.boat && typeof body.boat === "object" && (role === "driver" || !seats.driver)) {
    const b = body.boat;
    out.boat = {
      x: num(b.x, -800, 800),
      z: num(b.z, -800, 800),
      yaw: num(b.yaw, -1e4, 1e4),
      speed: num(b.speed, -20, 60),
      turnRate: num(b.turnRate, -6, 6),
      ...(typeof b.jet === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(b.jet) ? { jet: b.jet } : {}),
    };
  }
  if (body.rider && typeof body.rider === "object" && (role === "rider" || !seats.rider)) {
    const r = body.rider;
    out.rider = {
      ropeAngle: num(r.ropeAngle, -2, 2),
      y: num(r.y, -5, 60),
      vy: num(r.vy, -60, 60),
      edge: num(r.edge, -2, 2),
      carveYaw: num(r.carveYaw, -2, 2),
      turned: num(r.turned, -1e4, 1e4),
      spinRate: num(r.spinRate, -12, 12),
      pitch: num(r.pitch, -8, 8),
      flip: num(r.flip, 0, 1),
      trick: typeof r.trick === "string" ? r.trick.slice(0, 16) : "",
      airborne: r.airborne === true,
      crashed: r.crashed === true,
      switchStance: r.switchStance === true,
      points: Math.round(num(r.points, 0, 1e7)),
      board: Math.round(num(r.board, 0, 15)),
    };
  }
  if (Array.isArray(body.course)) {
    out.course = body.course.slice(0, 12).filter((piece) => piece && typeof piece === "object").map((piece: Record<string, unknown>) => ({
      kind: WAKE_KINDS.find((kind) => kind === piece.kind) ?? "kicker",
      x: num(piece.x, -800, 800),
      z: num(piece.z, -800, 800),
      yaw: num(piece.yaw, -10, 10),
      side: piece.side === -1 ? -1 as const : 1 as const,
    }));
  }
  if (Number.isInteger(body.route)) out.route = num(body.route, 0, 9999);
  return out.boat || out.rider || out.course ? out : null;
}
