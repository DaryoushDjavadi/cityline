/**
 * Spatial helpers for player fishing: finding a valid standing spot on a pier, harbour,
 * beach, riverbank or lakeshore within FISH_MAX_CAST_M (150 m) of the pressed water spot.
 */
import { isWater } from "./city.ts";
import { CELL_SIZE, cellIndex, cellToWorld, inBounds, worldToCell } from "./grid.ts";
import { pierDeckY, pierGroups, pierPieceDeckY, PIER_END_SIZE, PIER_SEG_LEN, PIER_SEG_WIDTH } from "./pier.ts";
import { sampleLiveTerrainHeight } from "./terraforming.ts";
import { ServiceKind, type CityState } from "./types.ts";
import { FISH_MAX_CAST_M, FISH_MIN_CAST_M, type FishHabitat } from "./fishing.ts";

export interface FishingOrigin {
  ok: true;
  /** Standing position of the angler in world coordinates. */
  x: number;
  y: number;
  z: number;
  /** Facing angle from angler toward target (atan2(dx, dz)). */
  yaw: number;
  /** Horizontal cast distance in metres. */
  dist: number;
  /** Where the angler stands. */
  from: "pier" | "harbor" | "shore";
  /** Label for the UI. */
  fromLabel: string;
}

export interface FishingOriginFail {
  ok: false;
  dist: number;
  reason: string;
}

export type FishingOriginResult = FishingOrigin | FishingOriginFail;

/** Determine whether a water spot is fresh (river/lake/inland), coast (beach/pier/harbor), or deep sea. */
export function waterHabitatAt(city: CityState, x: number, z: number, depth = 3): Exclude<FishHabitat, "any"> {
  if (depth >= 10) return "deep";
  const cell = worldToCell(city, x, z);
  if (!cell) return "coast";
  // Check if surrounded by open ocean or enclosed river/lake by sampling 4 directions at 5 cells (~60 m)
  let landDirs = 0;
  for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5]] as const) {
    const nx = cell.x + dx;
    const ny = cell.y + dy;
    if (inBounds(city, nx, ny) && !isWater(city, cellIndex(city, nx, ny))) landDirs += 1;
  }
  if (landDirs >= 3 && depth < 6) return "fresh";
  return "coast";
}

/**
 * Find the nearest valid standing spot (pier deck, harbour, beach, riverbank or shore)
 * to cast to (targetX, targetZ). Enforces FISH_MAX_CAST_M (150 m).
 */
export function pickFishingOrigin(city: CityState, targetX: number, targetZ: number): FishingOriginResult {
  const targetCell = worldToCell(city, targetX, targetZ);
  let bestDist = Infinity;
  let best: { x: number; y: number; z: number; from: "pier" | "harbor" | "shore" } | null = null;

  // 1. Check pier decks (player can fish right off the pier railing!)
  const groups = pierGroups(city);
  for (const grp of groups) {
    for (const seg of grp.segs) {
      const dist = Math.hypot(seg.x - targetX, seg.z - targetZ);
      if (dist > FISH_MAX_CAST_M + PIER_SEG_LEN) continue;
      // Project target onto segment's edge (railing side facing the target)
      const yaw = (seg.r * Math.PI) / 4;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const rx = fz;
      const rz = -fx;
      const dx = targetX - seg.x;
      const dz = targetZ - seg.z;
      const along = Math.max(-PIER_SEG_LEN * 0.42, Math.min(PIER_SEG_LEN * 0.42, dx * fx + dz * fz));
      const sideRaw = dx * rx + dz * rz;
      const side = Math.max(-(PIER_SEG_WIDTH * 0.36), Math.min(PIER_SEG_WIDTH * 0.36, sideRaw));
      const px = seg.x + fx * along + rx * side;
      const pz = seg.z + fz * along + rz * side;
      const d = Math.hypot(targetX - px, targetZ - pz);
      if (d >= FISH_MIN_CAST_M && d < bestDist) {
        bestDist = d;
        best = { x: px, y: pierDeckY(city, px, pz) ?? pierPieceDeckY(seg), z: pz, from: "pier" };
      }
    }
    if (grp.end) {
      const end = grp.end;
      const dx = targetX - end.x;
      const dz = targetZ - end.z;
      const len = Math.hypot(dx, dz) || 1;
      const r = Math.min(len, PIER_END_SIZE * 0.4);
      const px = end.x + (dx / len) * r;
      const pz = end.z + (dz / len) * r;
      const d = Math.hypot(targetX - px, targetZ - pz);
      if (d >= FISH_MIN_CAST_M && d < bestDist) {
        bestDist = d;
        best = { x: px, y: pierDeckY(city, px, pz) ?? pierPieceDeckY(grp.end), z: pz, from: "pier" };
      }
    }
  }

  // 2. Check nearby land / beach / harbor cells within search radius (up to FISH_MAX_CAST_M + 1 cell)
  const cx = targetCell ? targetCell.x : Math.floor(targetX / CELL_SIZE + city.width / 2);
  const cy = targetCell ? targetCell.y : Math.floor(targetZ / CELL_SIZE + city.height / 2);
  const maxCellRadius = Math.ceil((FISH_MAX_CAST_M + CELL_SIZE) / CELL_SIZE);
  // Search outward in rings so we stop as soon as we pass bestDist
  for (let rad = 1; rad <= maxCellRadius; rad += 1) {
    if ((rad - 1) * CELL_SIZE > bestDist + CELL_SIZE) break;
    for (let dy = -rad; dy <= rad; dy += 1) {
      for (let dx = -rad; dx <= rad; dx += 1) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(city, nx, ny)) continue;
        const idx = cellIndex(city, nx, ny);
        if (isWater(city, idx)) continue;
        const w = cellToWorld(city, nx, ny);
        // Step slightly toward the water edge of the cell so the angler stands right at the shore
        const vx = targetX - w.x;
        const vz = targetZ - w.z;
        const vLen = Math.hypot(vx, vz) || 1;
        const edgeShift = Math.min(CELL_SIZE * 0.36, Math.max(0, vLen - FISH_MIN_CAST_M));
        const sx = w.x + (vx / vLen) * edgeShift;
        const sz = w.z + (vz / vLen) * edgeShift;
        const d = Math.hypot(targetX - sx, targetZ - sz);
        if (d < FISH_MIN_CAST_M || d >= bestDist) continue;
        const y = Math.max(0.25, sampleLiveTerrainHeight(city, sx, sz));
        const from = city.services[idx] === ServiceKind.Harbor ? "harbor" : "shore";
        bestDist = d;
        best = { x: sx, y, z: sz, from };
      }
    }
  }

  if (!best || bestDist > FISH_MAX_CAST_M) {
    return {
      ok: false,
      dist: Math.round(bestDist),
      reason: `Zu weit vom Ufer entfernt (max. ${FISH_MAX_CAST_M} m Wurfweite).`,
    };
  }

  const yaw = Math.atan2(targetX - best.x, targetZ - best.z);
  const fromLabel = best.from === "pier" ? "vom Pier" : best.from === "harbor" ? "vom Hafen" : "vom Ufer";
  return {
    ok: true,
    x: best.x,
    y: best.y,
    z: best.z,
    yaw,
    dist: Math.round(bestDist),
    from: best.from,
    fromLabel,
  };
}

/**
 * When long-pressing a land/pier spot near water, find a good water spot to cast into.
 * Returns null if no water is within `maxDist` metres.
 */
export function pickNearestWaterForLand(
  city: CityState,
  fromX: number,
  fromZ: number,
  maxDist = 42,
): { targetX: number; targetZ: number; origin: FishingOrigin } | null {
  const pierY = pierDeckY(city, fromX, fromZ);
  const fromCell = worldToCell(city, fromX, fromZ);
  if (!fromCell && pierY === null) return null;
  const cx = fromCell ? fromCell.x : Math.floor(fromX / CELL_SIZE + city.width / 2);
  const cy = fromCell ? fromCell.y : Math.floor(fromZ / CELL_SIZE + city.height / 2);
  const maxRad = Math.ceil(maxDist / CELL_SIZE);

  let foundWater = false;
  let bestWaterX = 0;
  let bestWaterZ = 0;
  let bestWaterDist = 0;
  let bestWaterScore = Infinity;
  for (let rad = 1; rad <= maxRad; rad += 1) {
    for (let dy = -rad; dy <= rad; dy += 1) {
      for (let dx = -rad; dx <= rad; dx += 1) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(city, nx, ny)) continue;
        const idx = cellIndex(city, nx, ny);
        if (!isWater(city, idx)) continue;
        const w = cellToWorld(city, nx, ny);
        const d = Math.hypot(w.x - fromX, w.z - fromZ);
        if (d < 5 || d > maxDist) continue;
        // Prefer a spot ~14-24m out so the cast looks natural
        const score = Math.abs(d - 18);
        if (score < bestWaterScore) {
          bestWaterScore = score;
          bestWaterX = w.x;
          bestWaterZ = w.z;
          bestWaterDist = d;
          foundWater = true;
        }
      }
    }
    if (foundWater && bestWaterDist <= 24) break;
  }
  if (!foundWater) return null;

  const y = pierY !== null ? pierY : Math.max(0.25, sampleLiveTerrainHeight(city, fromX, fromZ));
  const from: "pier" | "harbor" | "shore" = pierY !== null
    ? "pier"
    : fromCell && city.services[cellIndex(city, fromCell.x, fromCell.y)] === ServiceKind.Harbor
      ? "harbor"
      : "shore";
  const fromLabel = from === "pier" ? "vom Pier" : from === "harbor" ? "vom Hafen" : "vom Ufer";
  const yaw = Math.atan2(bestWaterX - fromX, bestWaterZ - fromZ);
  return {
    targetX: bestWaterX,
    targetZ: bestWaterZ,
    origin: {
      ok: true,
      x: fromX,
      y,
      z: fromZ,
      yaw,
      dist: Math.round(bestWaterDist),
      from,
      fromLabel,
    },
  };
}
