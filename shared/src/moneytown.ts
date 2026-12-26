import {
  GRID_SIZE,
  ROAD_FLAG,
  cellIndex,
  inBounds,
  lineCells,
} from "./grid.ts";
import { applyCommand, canPlace, createCity, isRoad, isWater } from "./city.ts";
import { ensureProgress } from "./progress.ts";
import { refreshUtilities, stepSimulation } from "./sim.ts";
import { isBeach, isCoastalLand, oceanMask, rawHill, SCULPT_FLAT } from "./terrain.ts";
import { ServiceKind, Zone, type CityState, type ServiceId } from "./types.ts";

export const MONEYTOWN_ID = "moneytown";
export const MONEYTOWN_NAME = "Moneytown";
export const MONEYTOWN_SEED = 21107;
export const MONEYTOWN_START_FUNDS = 10_000_000;

function isFlatDryLand(city: CityState, x: number, y: number, maxHeight = 6.5): boolean {
  if (!inBounds(city, x, y)) return false;
  const idx = cellIndex(city, x, y);
  if (isWater(city, idx) || isBeach(city, idx)) return false;
  return rawHill(city, x, y) <= maxHeight;
}

/** Find a clean, flat lowland rectangle (w x h) for the Moneytown downtown core. */
function findDowntownOrigin(city: CityState, w: number, h: number): { x: number; y: number } {
  let best = { x: Math.floor(city.width * 0.42), y: Math.floor(city.height * 0.42), score: -Infinity };
  const ocean = oceanMask(city);

  for (let y = 10; y < city.height - h - 10; y += 2) {
    for (let x = 10; x < city.width - w - 10; x += 2) {
      let ok = true;
      let sumH = 0;
      let maxH = 0;
      for (let dy = 0; dy < h && ok; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
          const cx = x + dx;
          const cy = y + dy;
          if (!isFlatDryLand(city, cx, cy, 5.2)) {
            ok = false;
            break;
          }
          const hh = rawHill(city, cx, cy);
          sumH += hh;
          if (hh > maxH) maxH = hh;
        }
      }
      if (!ok) continue;

      // Prefer flat land that is reasonably close to open sea (for harbor access)
      let seaDist = 999;
      for (let sy = Math.max(2, y - 24); sy < Math.min(city.height - 2, y + h + 24); sy += 2) {
        for (let sx = Math.max(2, x - 24); sx < Math.min(city.width - 2, x + w + 24); sx += 2) {
          if (ocean[cellIndex(city, sx, sy)] === 1) {
            const d = Math.hypot(sx - (x + w / 2), sy - (y + h / 2));
            if (d < seaDist) seaDist = d;
          }
        }
      }
      const avgH = sumH / (w * h);
      const score = -avgH * 6 - maxH * 3 - Math.abs(seaDist - 16) * 1.2;
      if (score > best.score) best = { x, y, score };
    }
  }
  return { x: best.x, y: best.y };
}

/**
 * 0.211: Build the ready-to-play sandbox starter city "Moneytown":
 * - 10.000.000 €, 500 Stahl & 500 Holz
 * - Complete road grid, power, water, combined utility lines
 * - Populated Residential, Commercial & Industrial zones (Erlebnispark unlocked!)
 * - Core services (Fire, Police, Clinic, Park)
 * - Coastal Harbor (boats, wakeboarding, surfing ready!)
 * - Erlebnispark (Tierpark) placed & accessible
 * - Huge snow-capped mountain massif nearby ready for 2-point chairlifts & snowboarding
 */
export function createMoneytownCity(): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, {
    seed: MONEYTOWN_SEED,
    biome: "temperate",
    water: 30,
    lakes: 14,
    forest: 55,
    rivers: 14,
  });

  city.funds = MONEYTOWN_START_FUNDS;
  city.steel = 500;
  city.wood = 500;

  const W = 17;
  const H = 13;
  const origin = findDowntownOrigin(city, W, H);
  const ox = origin.x;
  const oy = origin.y;

  // Flatten downtown footprint softly so roads & buildings sit level
  for (let dy = -1; dy <= H; dy += 1) {
    for (let dx = -1; dx <= W; dx += 1) {
      const x = ox + dx;
      const y = oy + dy;
      if (!inBounds(city, x, y)) continue;
      const idx = cellIndex(city, x, y);
      if (!isWater(city, idx) && !isBeach(city, idx)) {
        city.sculpt[idx] |= SCULPT_FLAT;
      }
    }
  }

  // 1. Road grid: horizontal avenues at dy = 0, 4, 8, 12; vertical streets at dx = 0, 4, 8, 12, 16
  const roadCells: number[] = [];
  for (const dy of [0, 4, 8, 12]) {
    for (let dx = 0; dx < W; dx += 1) roadCells.push(cellIndex(city, ox + dx, oy + dy));
  }
  for (const dx of [0, 4, 8, 12, 16]) {
    for (let dy = 0; dy < H; dy += 1) roadCells.push(cellIndex(city, ox + dx, oy + dy));
  }
  applyCommand(city, { type: "road", cells: roadCells });

  // 2. Combined utility line (Strom + Wasser) running along the central avenues & cross-streets
  const lineCellList: number[] = [];
  for (const dy of [0, 4, 8, 12]) {
    for (let dx = 0; dx < W; dx += 1) lineCellList.push(cellIndex(city, ox + dx, oy + dy));
  }
  for (const dx of [0, 4, 8, 12, 16]) {
    for (let dy = 0; dy < H; dy += 1) lineCellList.push(cellIndex(city, ox + dx, oy + dy));
  }
  applyCommand(city, { type: "line", cells: lineCellList });

  // Helper to place a 1x1 service safely
  const putService = (dx: number, dy: number, kind: ServiceId): boolean => {
    const idx = cellIndex(city, ox + dx, oy + dy);
    if (!canPlace(city, idx, "service", { kind })) return false;
    return applyCommand(city, { type: "service", index: idx, kind }).ok;
  };

  // 3. Core infrastructure & services
  putService(1, 1, ServiceKind.Power);
  putService(2, 1, ServiceKind.Water);
  putService(5, 1, ServiceKind.Fire);
  putService(6, 1, ServiceKind.Police);
  putService(9, 1, ServiceKind.Clinic);
  putService(10, 1, ServiceKind.Park);
  putService(13, 1, ServiceKind.School);

  // 4. Populate Residential, Commercial & Industrial zones
  const resCells: number[] = [];
  const comCells: number[] = [];
  const indCells: number[] = [];

  // Residential blocks (2 blocks = 18 lots)
  for (const bx of [1, 5]) {
    for (let dy = 5; dy <= 7; dy += 1) {
      for (let dx = bx; dx <= bx + 2; dx += 1) {
        const idx = cellIndex(city, ox + dx, oy + dy);
        if (!isRoad(city, idx) && city.services[idx] === ServiceKind.None) resCells.push(idx);
      }
    }
  }
  for (let dy = 9; dy <= 11; dy += 1) {
    for (let dx = 1; dx <= 3; dx += 1) {
      const idx = cellIndex(city, ox + dx, oy + dy);
      if (!isRoad(city, idx) && city.services[idx] === ServiceKind.None) resCells.push(idx);
    }
  }

  // Commercial block
  for (let dy = 5; dy <= 7; dy += 1) {
    for (let dx = 9; dx <= 11; dx += 1) {
      const idx = cellIndex(city, ox + dx, oy + dy);
      if (!isRoad(city, idx) && city.services[idx] === ServiceKind.None) comCells.push(idx);
    }
  }

  // Industrial block
  for (let dy = 9; dy <= 11; dy += 1) {
    for (let dx = 5; dx <= 7; dx += 1) {
      const idx = cellIndex(city, ox + dx, oy + dy);
      if (!isRoad(city, idx) && city.services[idx] === ServiceKind.None) indCells.push(idx);
    }
  }

  applyCommand(city, { type: "zone", zone: Zone.Residential, cells: resCells });
  applyCommand(city, { type: "zone", zone: Zone.Commercial, cells: comCells });
  applyCommand(city, { type: "zone", zone: Zone.Industrial, cells: indCells });

  // Pre-grow buildings so Moneytown starts lively with real residents & jobs immediately
  for (let i = 0; i < resCells.length; i += 1) {
    const idx = resCells[i]!;
    if (city.zones[idx] === Zone.Residential) {
      city.levels[idx] = i % 3 === 0 ? 3 : 2;
    }
  }
  for (let i = 0; i < comCells.length; i += 1) {
    const idx = comCells[i]!;
    if (city.zones[idx] === Zone.Commercial) {
      city.levels[idx] = i % 2 === 0 ? 2 : 1;
    }
  }
  for (let i = 0; i < indCells.length; i += 1) {
    const idx = indCells[i]!;
    if (city.zones[idx] === Zone.Industrial) {
      city.levels[idx] = i % 2 === 0 ? 2 : 1;
    }
  }

  // Refresh utilities & step once so population updates and unlocks Erlebnispark (Tierpark)
  refreshUtilities(city);
  stepSimulation(city);
  ensureProgress(city);

  // 5. Place Erlebnispark (Tierpark) in the dedicated east block (dx = 13..15, dy = 5..7)
  // Tierpark is a 3x3 lot anchored at top-left (ox + 13, oy + 5) adjacent to road at dx = 12 & dy = 4
  const parkAnchor = cellIndex(city, ox + 13, oy + 5);
  if (canPlace(city, parkAnchor, "service", { kind: ServiceKind.Tierpark })) {
    applyCommand(city, { type: "service", index: parkAnchor, kind: ServiceKind.Tierpark });
  } else {
    // Fallback: search nearby for a valid Tierpark spot
    outerPark: for (let dy = -6; dy <= H + 4; dy += 1) {
      for (let dx = -6; dx <= W + 4; dx += 1) {
        const px = ox + dx;
        const py = oy + dy;
        if (!inBounds(city, px, py)) continue;
        const idx = cellIndex(city, px, py);
        if (canPlace(city, idx, "service", { kind: ServiceKind.Tierpark })) {
          applyCommand(city, { type: "service", index: idx, kind: ServiceKind.Tierpark });
          break outerPark;
        }
      }
    }
  }

  // 6. Place a working Coastal Harbor on the nearest valid coastal land cell & connect road + utility line
  const ocean = oceanMask(city);
  const roadAnchor = { x: ox + 8, y: oy + 12 };
  let bestHarbor: { x: number; y: number; dist: number } | null = null;
  for (let y = 3; y < city.height - 3; y += 1) {
    for (let x = 3; x < city.width - 3; x += 1) {
      const idx = cellIndex(city, x, y);
      if (!isCoastalLand(city, idx, ocean)) continue;
      if (isWater(city, idx) || isRoad(city, idx) || city.services[idx] !== ServiceKind.None) continue;
      const d = Math.hypot(x - roadAnchor.x, y - roadAnchor.y);
      if (!bestHarbor || d < bestHarbor.dist) bestHarbor = { x, y, dist: d };
    }
  }
  if (bestHarbor) {
    const hIdx = cellIndex(city, bestHarbor.x, bestHarbor.y);
    // Find an orthogonal land neighbor to run the road to
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
    let approach: { x: number; y: number } | null = null;
    for (const [ddx, ddy] of dirs) {
      const nx = bestHarbor.x + ddx;
      const ny = bestHarbor.y + ddy;
      if (inBounds(city, nx, ny) && !isWater(city, cellIndex(city, nx, ny))) {
        approach = { x: nx, y: ny };
        break;
      }
    }
    if (approach) {
      const pathCells = lineCells(city, roadAnchor.x, roadAnchor.y, approach.x, approach.y).filter(
        (c) => !isWater(city, c) && city.services[c] === ServiceKind.None,
      );
      // Connect road & utility line cleanly
      for (const c of pathCells) {
        if ((city.roads[c] & ROAD_FLAG) === 0 && city.zones[c] === Zone.None) {
          applyCommand(city, { type: "road", cells: [c] });
        }
      }
      applyCommand(city, { type: "line", cells: pathCells });
    }
    if (canPlace(city, hIdx, "service", { kind: ServiceKind.Harbor })) {
      applyCommand(city, { type: "service", index: hIdx, kind: ServiceKind.Harbor });
    }
  }

  // Final utility refresh & simulation settle, then restore exact 10.000.000 € sandbox budget!
  refreshUtilities(city);
  stepSimulation(city);
  stepSimulation(city);
  city.funds = MONEYTOWN_START_FUNDS;
  city.steel = 500;
  city.wood = 500;
  city.revision += 1;
  return city;
}
