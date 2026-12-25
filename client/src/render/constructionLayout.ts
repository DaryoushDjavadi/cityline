/**
 * 0.199: Strict local-space layout for residential construction sites & animated workers.
 * Every lot is 10 × 10 (local x, z in [-5, +5]). All site props and workers stay inside
 * [-LOT_SAFE_LIMIT, +LOT_SAFE_LIMIT] and strictly clear of the house footprint.
 */
import type { HouseUpgradeId } from "../../../shared/src/index.ts";

export const LOT_HALF = 5.0;
export const LOT_MARGIN = 0.42;
export const LOT_SAFE_LIMIT = LOT_HALF - LOT_MARGIN; // 4.58

/** Compact construction site half-extents (2.60 × 1.76) so every prop stays cleanly inside. */
export const SITE_HALF_X = 1.30;
export const SITE_HALF_Z = 0.88;

/** Conservative house footprint box in local lot coordinates (cottage / apartments / tower). */
export const HOUSE_HALF_X = 2.55;
export const HOUSE_HALF_Z = 2.55;

export type BuilderRole = "hammer" | "saw" | "inspect" | "shovel";

export const BUILDER_ROLES: readonly BuilderRole[] = ["hammer", "saw", "inspect", "shovel"];

/** Hard-hat colours: safety yellow, foreman white, signal orange. */
export const HELMET_COLORS = [0xf5c828, 0xf6f3ea, 0xf06b22] as const;

export interface SitePlacement {
  lx: number;
  lz: number;
  /** Local rotation relative to the lot's rotY (0 or Math.PI / 2 for side garage sites). */
  localYaw: number;
  /** Half-extents in lot-local X and Z after localYaw. */
  halfX: number;
  halfZ: number;
}

export interface SiteWorkerSpec {
  lx: number;
  lz: number;
  /** Local yaw relative to lot rotY, facing toward the construction site. */
  localYaw: number;
  role: BuilderRole;
  /** Outfit index 0..3 (high-vis orange, neon yellow, work blue, foreman vest). */
  outfit: number;
  helmetColor: number;
  /** Unique animation phase in [0, 2π). */
  phase: number;
  workerIndex: number;
}

function hash32(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

export function clampLocal(v: number, halfExtent = 0): number {
  const limit = LOT_SAFE_LIMIT - halfExtent;
  return Math.max(-limit, Math.min(limit, v));
}

export function isWithinLotBounds(lx: number, lz: number, halfX = 0, halfZ = 0): boolean {
  return (
    Math.abs(lx) + halfX <= LOT_SAFE_LIMIT + 1e-6 &&
    Math.abs(lz) + halfZ <= LOT_SAFE_LIMIT + 1e-6
  );
}

export function isOutsideHouseWall(lx: number, lz: number, pad = 0.16): boolean {
  return Math.abs(lx) >= HOUSE_HALF_X + pad || Math.abs(lz) >= HOUSE_HALF_Z + pad;
}

/**
 * Compute safe lot-local placement for a house upgrade construction site.
 * Garage sites sit on the right side rotated 90° so their narrower depth (1.76) fits
 * cleanly between the house wall (+2.55) and lot boundary (+4.58) with zero clipping.
 */
export function computeSitePlacement(upgrade: HouseUpgradeId): SitePlacement {
  if (upgrade === "garage") {
    const halfX = SITE_HALF_Z; // 0.88
    const halfZ = SITE_HALF_X; // 1.30
    return {
      lx: clampLocal(3.62, halfX), // 3.62 -> [2.74, 4.50], clear of house (2.55) and border (4.58)
      lz: clampLocal(0.85, halfZ),
      localYaw: Math.PI / 2,
      halfX,
      halfZ,
    };
  }
  if (upgrade === "greenhouse") {
    return {
      lx: clampLocal(-3.12, SITE_HALF_X),
      lz: clampLocal(-3.66, SITE_HALF_Z),
      localYaw: 0,
      halfX: SITE_HALF_X,
      halfZ: SITE_HALF_Z,
    };
  }
  if (upgrade === "pavilion") {
    return {
      lx: clampLocal(3.12, SITE_HALF_X),
      lz: clampLocal(-3.66, SITE_HALF_Z),
      localYaw: 0,
      halfX: SITE_HALF_X,
      halfZ: SITE_HALF_Z,
    };
  }
  if (upgrade === "solar") {
    return {
      lx: clampLocal(-2.35, SITE_HALF_X),
      lz: clampLocal(3.66, SITE_HALF_Z),
      localYaw: 0,
      halfX: SITE_HALF_X,
      halfZ: SITE_HALF_Z,
    };
  }
  return {
    lx: clampLocal(-0.15, SITE_HALF_X),
    lz: clampLocal(-3.66, SITE_HALF_Z),
    localYaw: 0,
    halfX: SITE_HALF_X,
    halfZ: SITE_HALF_Z,
  };
}

/**
 * Compute 2 distinct construction workers standing safely around the site,
 * facing inward toward the structure, with guaranteed distinct roles, outfits & phases.
 */
export function computeSiteWorkers(cell: number, upgrade: HouseUpgradeId): SiteWorkerSpec[] {
  const site = computeSitePlacement(upgrade);
  const seed = hash32(cell * 73 + upgrade.length * 19 + 7);
  const workerRadius = 0.34;

  const rawOffsets: [number, number][] =
    upgrade === "garage"
      ? [
          [0.0, 1.56],
          [-0.08, -1.56],
        ]
      : upgrade === "solar"
        ? [
            [1.56, -0.15],
            [-0.45, -0.92],
          ]
        : upgrade === "greenhouse"
          ? [
              [1.52, 0.08],
              [-0.18, 0.88],
            ]
          : upgrade === "pavilion"
            ? [
                [-1.52, 0.08],
                [0.18, 0.88],
              ]
            : [
                [-1.56, 0.12],
                [1.56, -0.12],
              ];

  const baseRole = seed % BUILDER_ROLES.length;
  const secondRoleOffset = 1 + ((seed >>> 4) % (BUILDER_ROLES.length - 1));
  const roles: [BuilderRole, BuilderRole] = [
    BUILDER_ROLES[baseRole]!,
    BUILDER_ROLES[(baseRole + secondRoleOffset) % BUILDER_ROLES.length]!,
  ];

  const basePhase = ((seed % 1000) / 1000) * Math.PI * 2;
  const phase2 = (basePhase + 1.85 + (((seed >>> 10) % 100) / 100) * 1.9) % (Math.PI * 2);
  const phases: [number, number] = [basePhase, phase2];

  const baseOutfit = (seed >>> 6) % 4;
  const outfits: [number, number] = [baseOutfit, (baseOutfit + 1 + ((seed >>> 8) % 3)) % 4];

  return rawOffsets.map(([dx, dz], idx) => {
    let lx = clampLocal(site.lx + dx, workerRadius);
    let lz = clampLocal(site.lz + dz, workerRadius);
    if (!isOutsideHouseWall(lx, lz, workerRadius)) {
      if (Math.abs(site.lx) > Math.abs(site.lz)) {
        lx = Math.sign(site.lx || 1) * Math.max(Math.abs(lx), HOUSE_HALF_X + workerRadius + 0.05);
        lx = clampLocal(lx, workerRadius);
      } else {
        lz = Math.sign(site.lz || -1) * Math.max(Math.abs(lz), HOUSE_HALF_Z + workerRadius + 0.05);
        lz = clampLocal(lz, workerRadius);
      }
    }
    const toX = site.lx - lx;
    const toZ = site.lz - lz;
    const localYaw = Math.atan2(toX, toZ);
    const role = roles[idx]!;
    const helmetColor =
      role === "inspect"
        ? HELMET_COLORS[1]
        : HELMET_COLORS[(seed + idx * 2) % HELMET_COLORS.length]!;
    return {
      lx,
      lz,
      localYaw,
      role,
      outfit: outfits[idx]!,
      helmetColor,
      phase: phases[idx]!,
      workerIndex: idx,
    };
  });
}
