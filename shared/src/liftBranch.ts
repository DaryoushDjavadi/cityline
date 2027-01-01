/**
 * Lifts that branch off at an intermediate station. A branch is a lift of its own whose lower (or upper) station is
 * docked right beside the intermediate station of another lift. Only a mark is saved with it; who it belongs to follows
 * from where it stands, so it simply becomes a normal lift when the other one is torn down.
 */
import { cellCoords, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { distanceToLiftLine, isSkiLiftStationFree, LIFT_DRAG, LIFT_TRAM, skiSpanRoute } from "./ski.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { type CityState, ServiceKind } from "./types.ts";

/** At most this many lifts branch off at one intermediate station. */
export const LIFT_BRANCHES = 2;
/** A docked station stands at most this far from the intermediate station (middle to middle). */
export const LIFT_DOCK_REACH = 24;

export interface LiftMid {
  /** Valley cell of the lift it belongs to. */
  lift: number;
  cell: number;
  x: number;
  z: number;
}

export interface LiftJoint {
  branch: number;
  mid: LiftMid;
  /** Which end of the branch is docked, and where. */
  end: "valley" | "summit";
  x: number;
  z: number;
}

const spotOf = (city: CityState, cell: number): { x: number; z: number } => {
  const { x, y } = cellCoords(city, cell);
  return cellToWorld(city, x, y);
};

/** All intermediate stations of one lift, or of every lift. */
export function liftMids(city: CityState, only = -1): LiftMid[] {
  const out: LiftMid[] = [];
  const lifts = city.progress?.skiLifts;
  for (const key in lifts) {
    const lift = Number(key);
    const nodes = lifts[lift]!.nodes;
    if (!nodes || (only >= 0 && lift !== only) || city.services[lift] !== ServiceKind.SkiLift) continue;
    for (let i = 0; i + 2 < nodes.length; i += 3) {
      if (nodes[i + 2] !== 1) continue;
      const at = worldToCell(city, nodes[i]!, nodes[i + 1]!);
      if (at) out.push({ lift, cell: cellIndex(city, at.x, at.y), x: nodes[i]!, z: nodes[i + 1]! });
    }
  }
  return out;
}

/** Nearest intermediate station to a field, within `reach` metres. */
export function midStationNear(city: CityState, cell: number, reach = LIFT_DOCK_REACH, ignoreLift = -1): LiftMid | null {
  const at = spotOf(city, cell);
  let best: LiftMid | null = null;
  let bestD = reach;
  for (const mid of liftMids(city)) {
    const d = Math.hypot(mid.x - at.x, mid.z - at.z);
    if (mid.lift === ignoreLift || d > bestD) continue;
    best = mid;
    bestD = d;
  }
  return best;
}

/** Where a branch is docked right now, or null for a normal lift (also once the other lift is gone). */
export function liftJoint(city: CityState, branch: number): LiftJoint | null {
  const span = city.progress?.skiLifts?.[branch];
  if (!span?.branch || city.services[branch] !== ServiceKind.SkiLift) return null;
  for (const [end, cell] of [["valley", branch], ["summit", span.summitCell]] as const) {
    const mid = midStationNear(city, cell, LIFT_DOCK_REACH, branch);
    if (mid) return { branch, mid, end, ...spotOf(city, cell) };
  }
  return null;
}

/** All branches docked at the intermediate stations of a lift; with `cell` only at that station. */
export function liftBranches(city: CityState, lift: number, cell = -1): LiftJoint[] {
  const out: LiftJoint[] = [];
  const lifts = city.progress?.skiLifts;
  for (const key in lifts) {
    if (!lifts[Number(key)]!.branch) continue;
    const joint = liftJoint(city, Number(key));
    if (joint && joint.mid.lift === lift && (cell < 0 || joint.mid.cell === cell)) out.push(joint);
  }
  return out;
}

/** Half the width of a station across the rope, and the room its chairs need beside it. */
const stationHalf = (model: number): number => (model === LIFT_TRAM ? 7.6 : model === LIFT_DRAG ? 5.4 : 3.9);
const laneHalf = (model: number): number => (model === LIFT_TRAM ? 5.4 : 3.1);

/**
 * Best free field for the docked station of a branch towards `target` (-1 = not chosen yet): beside the intermediate
 * station, clear of the chairs that pass it, and on the side the new lift leaves to.
 */
export function branchDock(city: CityState, mid: LiftMid, target: number, model = 0, allowed: (cell: number) => boolean = () => true): number | null {
  const docked = liftBranches(city, mid.lift, mid.cell);
  const main = city.progress?.skiLifts?.[mid.lift];
  if (!main || docked.length >= LIFT_BRANCHES) return null;
  const line = skiSpanRoute(city, mid.lift, main.summitCell);
  const others = docked.map((joint) => skiSpanRoute(city, joint.branch, city.progress!.skiLifts![joint.branch]!.summitCell));
  const goal = target >= 0 ? spotOf(city, target) : null;
  const midY = sampleLiveTerrainHeight(city, mid.x, mid.z);
  const half = stationHalf(model);
  const centre = cellCoords(city, mid.cell);
  let best: number | null = null;
  let bestScore = -Infinity;
  for (let y = centre.y - 2; y <= centre.y + 2; y += 1) {
    for (let x = centre.x - 2; x <= centre.x + 2; x += 1) {
      if (!inBounds(city, x, y)) continue;
      const cell = cellIndex(city, x, y);
      if (cell === target || !isSkiLiftStationFree(city, cell) || !allowed(cell)) continue;
      const at = cellToWorld(city, x, y);
      const away = Math.hypot(at.x - mid.x, at.z - mid.z);
      if (away > LIFT_DOCK_REACH || away < 3.9 + half) continue;
      if (distanceToLiftLine(line, at.x, at.z) < laneHalf(main.model ?? 0) + half) continue;
      if (others.some((route) => distanceToLiftLine(route, at.x, at.z) < 4 + half)) continue;
      const climb = Math.abs(sampleLiveTerrainHeight(city, at.x, at.z) - midY);
      // Steeper than stairs: nobody walks across there
      if (climb > away * 0.6) continue;
      let score = -away - climb * 2;
      if (goal) {
        // The new rope leaves the station and does not swing back through it
        const rope = { valley: { ...at, y: 0 }, summit: { ...goal, y: 0 } };
        if (distanceToLiftLine(rope, mid.x, mid.z) < 3.9 + laneHalf(model)) continue;
        const far = Math.hypot(goal.x - at.x, goal.z - at.z) || 1;
        score += (((goal.x - at.x) * (at.x - mid.x) + (goal.z - at.z) * (at.z - mid.z)) / (far * away)) * 8;
      }
      if (score > bestScore) {
        best = cell;
        bestScore = score;
      }
    }
  }
  return best;
}

export interface LiftTransfer {
  lift: number;
  /** Set when one boards at the intermediate station of that lift instead of its valley station. */
  at?: { x: number; z: number };
}

/** Lifts a passenger of `lift` can change to around (x, z): branches at its intermediate station, or the lift it branches from. */
export function liftTransfers(city: CityState, lift: number, x: number, z: number, reach = 30): LiftTransfer[] {
  const out: LiftTransfer[] = [];
  for (const joint of liftBranches(city, lift)) {
    // A branch that ends here comes up from below: nothing to board at this end
    if (joint.end === "valley" && Math.hypot(joint.mid.x - x, joint.mid.z - z) <= reach) out.push({ lift: joint.branch });
  }
  const own = liftJoint(city, lift);
  if (own && Math.hypot(own.x - x, own.z - z) <= reach) {
    out.push({ lift: own.mid.lift, at: { x: own.mid.x, z: own.mid.z } });
    for (const joint of liftBranches(city, own.mid.lift, own.mid.cell)) if (joint.branch !== lift && joint.end === "valley") out.push({ lift: joint.branch });
  }
  return out;
}
