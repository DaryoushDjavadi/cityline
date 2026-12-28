/** Snow park pieces the player can fine-tune: turn freely, tilt, lift, stretch, paint, and join rails end to end. */
import { cityBuildingRot, cityRotYaw } from "./city.ts";
import { cellCoords, cellToWorld } from "./grid.ts";
import { cellsWith } from "./cells.ts";
import { isFunparkService, isOnRun, pisteDownYaw, skiRuns } from "./ski.ts";
import { cleanFunparkTune, FUNPARK_MAX_LEN, FUNPARK_MIN_LEN, type FunparkTune } from "./funparkTune.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { ServiceKind, type CityState, type ServiceId } from "./types.ts";

/** Length as built, by kind. The same numbers as the models. */
export const FUNPARK_LENGTH: Record<number, number> = {
  [ServiceKind.FunparkRail]: 8.6,
  [ServiceKind.FunparkBox]: 7.7,
  [ServiceKind.FunparkKicker]: 7.2,
  [ServiceKind.FunparkPipe]: 9,
};
/** Kicker: distance from the middle to the lip, and lip height as built. */
const KICKER_LIP = 3.2;
const KICKER_HEIGHT = 1.9;

export interface FunparkPose {
  /** Middle of the piece on the snow (lift included). */
  x: number;
  y: number;
  z: number;
  /** Radians. */
  yaw: number;
  /** Rise per metre towards the front, and towards the left-hand side. */
  rise: number;
  across: number;
  len: number;
  /** Kickers only: 1 = lip as built. */
  scale: number;
}

export const isGrindKind = (kind: number): boolean => kind === ServiceKind.FunparkRail || kind === ServiceKind.FunparkBox;

export const funparkTune = (city: CityState, cell: number): FunparkTune => city.progress?.funpark?.[cell] ?? {};

/** Where the piece really lies. `tune` and `kind` stand in for one that is still being placed or edited. */
export function funparkPose(city: CityState, cell: number, tune: FunparkTune = funparkTune(city, cell), kind: number = city.services[cell] ?? 0): FunparkPose {
  const at = cellCoords(city, cell);
  const mid = cellToWorld(city, at.x, at.y);
  const x = mid.x + (tune.dx ?? 0);
  const z = mid.z + (tune.dz ?? 0);
  const yaw = tune.yaw !== undefined ? (tune.yaw * Math.PI) / 180 : cityRotYaw(cityBuildingRot(city, cell) ?? 0);
  const grind = isGrindKind(kind);
  const len = grind ? tune.len ?? FUNPARK_LENGTH[kind]! : FUNPARK_LENGTH[kind] ?? 8.6;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const ground = (along: number, side = 0): number => sampleLiveTerrainHeight(city, x + sin * along + cos * side, z + cos * along - sin * side);
  const half = len / 2;
  const back = ground(-half);
  const front = ground(half);
  const wide = grind ? 1.4 : 3.5;
  const across = (ground(0, wide) - ground(0, -wide)) / (wide * 2);
  // On a knoll the middle is higher than the ends: nothing may sink into the hill
  const knoll = Math.max(0, ground(0) - (back + front) / 2);
  const upBack = kind === ServiceKind.FunparkKicker ? 0 : tune.back ?? 0;
  const upFront = kind === ServiceKind.FunparkKicker ? 0 : tune.front ?? 0;
  return {
    x,
    y: (back + front + upBack + upFront) / 2 + knoll,
    z,
    yaw,
    rise: (front + upFront - back - upBack) / len,
    // Bars and boxes stay nearly level sideways, so nobody slides off
    across: grind ? Math.max(-0.12, Math.min(0.12, across)) : across,
    len,
    scale: kind === ServiceKind.FunparkKicker ? (KICKER_HEIGHT + Math.max(-1.1, Math.min(1.4, tune.front ?? 0))) / KICKER_HEIGHT : 1,
  };
}

/** Best direction for a new piece in degrees: along the run it lies on, otherwise straight down the slope. */
export function funparkYaw(city: CityState, cell: number): number {
  const at = cellCoords(city, cell);
  const { x, z } = cellToWorld(city, at.x, at.y);
  let yaw: number | null = null;
  for (const route of skiRuns(city)) {
    if (!isOnRun(city, [route], cell)) continue;
    const along = (x - route.valley.x) * Math.sin(route.upYaw) + (z - route.valley.z) * Math.cos(route.upYaw);
    yaw = pisteDownYaw(route, Math.max(0, Math.min(route.length, along)));
    break;
  }
  if (yaw === null) {
    const step = 5;
    const gx = sampleLiveTerrainHeight(city, x + step, z) - sampleLiveTerrainHeight(city, x - step, z);
    const gz = sampleLiveTerrainHeight(city, x, z + step) - sampleLiveTerrainHeight(city, x, z - step);
    yaw = Math.hypot(gx, gz) < 0.2 ? 0 : Math.atan2(-gx, -gz);
  }
  return Math.round((((yaw * 180) / Math.PI + 360) % 360) / 5) * 5 % 360;
}

interface End { x: number; y: number; z: number; ox: number; oz: number; cell: number }

function ends(pose: FunparkPose, cell: number): [End, End] {
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  const h = pose.len / 2;
  const end = (dir: 1 | -1): End => ({ x: pose.x + sin * h * dir, y: pose.y + pose.rise * h * dir, z: pose.z + cos * h * dir, ox: sin * dir, oz: cos * dir, cell });
  return [end(-1), end(1)];
}

/** Ends closer than this count as joined: the rider slides across. */
export const JOIN_GAP = 1;
const SNAP_REACH = 7;

function otherEnds(city: CityState, cell: number): { free: End[]; all: End[] } {
  const all: End[] = [];
  for (const kind of [ServiceKind.FunparkRail, ServiceKind.FunparkBox]) {
    for (const other of cellsWith(city.services, kind)) if (other !== cell) all.push(...ends(funparkPose(city, other), other));
  }
  const free = all.filter((a) => !all.some((b) => b.cell !== a.cell && Math.hypot(a.x - b.x, a.z - b.z) < JOIN_GAP));
  return { free, all };
}

/** How many ends of this rail or box touch another one. */
export function funparkJoins(city: CityState, cell: number, pose: FunparkPose = funparkPose(city, cell)): number {
  const { all } = otherEnds(city, cell);
  return ends(pose, cell).filter((a) => all.some((b) => Math.hypot(a.x - b.x, a.z - b.z) < JOIN_GAP && Math.abs(a.y - b.y) < 0.6)).length;
}

/**
 * Joins the piece to the nearest free end of another rail or box. Rails and boxes bridge the gap and keep their far end,
 * a kicker moves in line with its lip in front of the end. Null when nothing is within reach.
 */
export function snapFunpark(city: CityState, cell: number, tune: FunparkTune = funparkTune(city, cell), kind: number = city.services[cell] ?? 0): FunparkTune | null {
  const at = cellCoords(city, cell);
  const mid = cellToWorld(city, at.x, at.y);
  const pose = funparkPose(city, cell, tune, kind);
  const { free } = otherEnds(city, cell);
  if (kind === ServiceKind.FunparkKicker) {
    let best: FunparkTune | null = null;
    let away = 9;
    for (const e of free) {
      const room = 1.6 + KICKER_LIP;
      const x = e.x + e.ox * room;
      const z = e.z + e.oz * room;
      const d = Math.hypot(x - mid.x, z - mid.z);
      // The jump goes on to the rail, so it has to point at it, roughly the way it already faces
      if (d >= away || -(e.ox * Math.sin(pose.yaw) + e.oz * Math.cos(pose.yaw)) < 0.2) continue;
      away = d;
      best = cleanFunparkTune({ ...tune, yaw: (Math.atan2(-e.ox, -e.oz) * 180) / Math.PI, dx: x - mid.x, dz: z - mid.z });
    }
    return best;
  }
  if (!isGrindKind(kind)) return null;
  const mine = ends(pose, cell);
  let best: { from: End; to: End | null; toBack: boolean; score: number } | null = null;
  for (let own = 0; own < 2; own += 1) {
    const far = mine[1 - own]!;
    for (const e of free) {
      const gap = Math.hypot(e.x - mine[own]!.x, e.z - mine[own]!.z);
      if (gap > SNAP_REACH) continue;
      const span = Math.hypot(far.x - e.x, far.z - e.z);
      // Going straight on is better than a bend
      const straight = span > 0.01 ? ((far.x - e.x) * e.ox + (far.z - e.z) * e.oz) / span : 0;
      const keeps = span >= FUNPARK_MIN_LEN && span <= FUNPARK_MAX_LEN && straight > 0.6;
      const score = gap + (keeps ? (1 - straight) * 6 : 5);
      if (best && score >= best.score) continue;
      best = { from: e, to: keeps ? far : null, toBack: own === 0, score };
    }
  }
  if (!best) return null;
  const { from, toBack } = best;
  let fx = best.to?.x ?? from.x + from.ox * pose.len;
  let fz = best.to?.z ?? from.z + from.oz * pose.len;
  // A second neighbour right behind the far end: close the row
  let second: End | null = null;
  for (const e of free) {
    const span = Math.hypot(e.x - from.x, e.z - from.z);
    if (e.cell === from.cell || Math.hypot(e.x - fx, e.z - fz) > 4 || span < FUNPARK_MIN_LEN || span > FUNPARK_MAX_LEN) continue;
    if (((from.x - e.x) * e.ox + (from.z - e.z) * e.oz) / span < 0.6) continue;
    second = e;
  }
  if (second) { fx = second.x; fz = second.z; }
  const [bx, bz, tx, tz] = toBack ? [from.x, from.z, fx, fz] : [fx, fz, from.x, from.z];
  const raw: FunparkTune = {
    ...tune,
    yaw: (Math.atan2(tx - bx, tz - bz) * 180) / Math.PI,
    len: Math.hypot(tx - bx, tz - bz),
    dx: (bx + tx) / 2 - mid.x,
    dz: (bz + tz) / 2 - mid.z,
  };
  if (Math.abs(raw.dx!) > 8 || Math.abs(raw.dz!) > 8) return null;
  // Same height where they meet
  const flat = ends(funparkPose(city, cell, { ...raw, back: 0, front: 0 }, kind), cell);
  const near = toBack ? 0 : 1;
  const lift = [tune.back ?? 0, tune.front ?? 0];
  lift[near] = from.y - flat[near]!.y;
  if (second) lift[1 - near] = second.y - flat[1 - near]!.y;
  return cleanFunparkTune({ ...raw, back: lift[0], front: lift[1] });
}

/** The end the rider slides on to when a rail or box is over: another one in nearly the same direction. */
export function nextGrind(all: readonly FunparkObstacle[], from: FunparkObstacle, dir: 1 | -1): { obstacle: FunparkObstacle; dir: 1 | -1 } | null {
  const end = ends(from, from.cell)[dir === 1 ? 1 : 0];
  for (const o of all) {
    if (o.cell === from.cell || !isGrindKind(o.kind)) continue;
    const [a, b] = ends(o, o.cell);
    for (const [e, way] of [[a, 1], [b, -1]] as const) {
      if (Math.hypot(e.x - end.x, e.z - end.z) > 1.8 || Math.abs(e.y - end.y) > 1.2) continue;
      if (-(e.ox * end.ox + e.oz * end.oz) > 0.45) return { obstacle: o, dir: way };
    }
  }
  return null;
}

export interface FunparkObstacle extends FunparkPose {
  cell: number;
  kind: ServiceId;
}

/** All placed pieces (kicker, rail, box, pipe) as they lie on the snow. */
export function collectFunparkObstacles(city: CityState): FunparkObstacle[] {
  const out: FunparkObstacle[] = [];
  for (let i = 0; i < city.services.length; i += 1) {
    const kind = city.services[i] as ServiceId;
    if (isFunparkService(kind)) out.push({ cell: i, kind, ...funparkPose(city, i) });
  }
  return out;
}
