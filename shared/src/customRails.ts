/**
 * Custom Rails: user-designed multi-anchor grind rails and boxes with adjustable heights and selectable profiles.
 * Works on both land and water (float pontoons are added automatically when standing on water).
 * No runtime imports from city.ts so progressState.ts can import it without cycles.
 */
import type { SkateLine } from "./skatePieces.ts";

export const RAIL_PROFILES = ["square", "round", "thin", "handrail", "thick", "ribbed", "box"] as const;
export type RailProfile = (typeof RAIL_PROFILES)[number];

export interface RailProfileInfo {
  id: RailProfile;
  name: string;
  short: string;
  width: number;
  material: "metal" | "wood" | "stone";
}

export const RAIL_PROFILE_INFO: Record<RailProfile, RailProfileInfo> = {
  square: { id: "square", name: "Vierkantrohr", short: "Vierkant", width: 0.16, material: "metal" },
  round: { id: "round", name: "Rundrohr", short: "Rund", width: 0.15, material: "metal" },
  thin: { id: "thin", name: "Schmales Rail", short: "Schmal", width: 0.085, material: "metal" },
  handrail: { id: "handrail", name: "Handrail", short: "Handrail", width: 0.1, material: "metal" },
  thick: { id: "thick", name: "Dicke Tube", short: "Dicke Tube", width: 0.29, material: "metal" },
  ribbed: { id: "ribbed", name: "Riffeltube", short: "Riffeltube", width: 0.26, material: "metal" },
  box: { id: "box", name: "Grind-Box", short: "Box", width: 0.96, material: "wood" },
};

export interface CustomRailPoint {
  x: number;
  z: number;
  /** Height above ground or water surface in metres (0.2..5.5). */
  h: number;
}

export interface CustomRail {
  id: number;
  profile: RailProfile;
  /** Paint index into SKATE_PAINTS (0..7). */
  color: number;
  /** Optional smooth Catmull-Rom curve interpolation between anchors. */
  smooth?: boolean;
  /** 2..20 anchor points defining the rail path. */
  points: CustomRailPoint[];
}

export const CUSTOM_RAILS_MAX = 24;
export const CUSTOM_RAIL_MIN_POINTS = 2;
export const CUSTOM_RAIL_MAX_POINTS = 20;
export const CUSTOM_RAIL_MIN_H = 0.2;
export const CUSTOM_RAIL_MAX_H = 5.5;

const MAX_COORD = 1500;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const isProfile = (v: unknown): v is RailProfile => typeof v === "string" && (RAIL_PROFILES as readonly string[]).includes(v);

export function cleanCustomRail(raw: unknown): CustomRail | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = r.id;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > 99999) return null;
  const profile: RailProfile = isProfile(r.profile) ? r.profile : "square";
  const color = typeof r.color === "number" && Number.isInteger(r.color) && r.color >= 0 && r.color < 8 ? r.color : 0;
  const smooth = r.smooth === true;
  if (!Array.isArray(r.points) || r.points.length < CUSTOM_RAIL_MIN_POINTS || r.points.length > CUSTOM_RAIL_MAX_POINTS) return null;
  const points: CustomRailPoint[] = [];
  for (const pt of r.points) {
    if (!pt || typeof pt !== "object") return null;
    const { x, z, h } = pt as Record<string, unknown>;
    if (typeof x !== "number" || typeof z !== "number" || typeof h !== "number") return null;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(h)) return null;
    if (Math.abs(x) > MAX_COORD || Math.abs(z) > MAX_COORD) return null;
    const clampedH = Math.max(CUSTOM_RAIL_MIN_H, Math.min(CUSTOM_RAIL_MAX_H, h));
    points.push({ x: round2(x), z: round2(z), h: round2(clampedH) });
  }
  // Reject degenerate zero-length rails
  let totalLen = 0;
  for (let i = 1; i < points.length; i += 1) {
    totalLen += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.z - points[i - 1]!.z);
  }
  if (totalLen < 1.0) return null;
  return { id, profile, color, ...(smooth ? { smooth: true } : {}), points };
}

export function cleanCustomRails(raw: unknown): CustomRail[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: CustomRail[] = [];
  for (const entry of raw) {
    const rail = cleanCustomRail(entry);
    if (!rail || seen.has(rail.id)) continue;
    seen.add(rail.id);
    out.push(rail);
    if (out.length >= CUSTOM_RAILS_MAX) break;
  }
  return out;
}

export function changeCustomRails(list: readonly CustomRail[], id: number, rail: CustomRail | null): CustomRail[] | null {
  if (!Number.isInteger(id) || id < 1 || id > 99999) return null;
  if (rail === null) {
    const next = list.filter((r) => r.id !== id);
    return next.length === list.length ? null : next;
  }
  const clean = cleanCustomRail(rail);
  if (!clean || clean.id !== id) return null;
  const idx = list.findIndex((r) => r.id === id);
  if (idx >= 0) {
    const next = [...list];
    next[idx] = clean;
    return next;
  }
  if (list.length >= CUSTOM_RAILS_MAX) return null;
  return [...list, clean];
}

export function nextCustomRailId(list: readonly CustomRail[]): number {
  let max = 0;
  for (const r of list) if (r.id > max) max = r.id;
  return max + 1;
}

/** Sample a CustomRail into polyline points (either crisp kinked anchors or smooth Catmull-Rom curve). */
export function sampleCustomRail(rail: Pick<CustomRail, "points" | "smooth">): CustomRailPoint[] {
  const pts = rail.points;
  if (pts.length < 2) return pts.map((p) => ({ ...p }));
  if (!rail.smooth || pts.length < 3) return pts.map((p) => ({ ...p }));
  const out: CustomRailPoint[] = [];
  const steps = 4;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const cr = (a: number, b: number, c: number, d: number): number =>
        0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({
        x: cr(p0.x, p1.x, p2.x, p3.x),
        z: cr(p0.z, p1.z, p2.z, p3.z),
        h: Math.max(CUSTOM_RAIL_MIN_H, cr(p0.h, p1.h, p2.h, p3.h)),
      });
    }
  }
  out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Convert a CustomRail into SkateLine segments for Skateboard & BMX grinding. */
export function customRailSkateLines(rail: CustomRail, ground: (x: number, z: number) => number): SkateLine[] {
  const pts = sampleCustomRail(rail);
  const info = RAIL_PROFILE_INFO[rail.profile];
  const out: SkateLine[] = [];
  const offsets = rail.profile === "box" ? [0, -info.width * 0.44, info.width * 0.44] : [0];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.15) continue;
    const rx = -dz / len;
    const rz = dx / len;
    for (const off of offsets) {
      const ax = a.x + rx * off;
      const az = a.z + rz * off;
      const bx = b.x + rx * off;
      const bz = b.z + rz * off;
      out.push({
        ax,
        ay: ground(ax, az) + a.h,
        az,
        bx,
        by: ground(bx, bz) + b.h,
        bz,
        ...(info.material !== "metal" ? { m: info.material } : {}),
      });
    }
  }
  return out;
}

/** Height above ground for a CustomRail with profile === "box" (0 outside or for pipe profiles). */
export function customRailBoxHeight(rails: readonly CustomRail[], x: number, z: number): number {
  let top = 0;
  for (const rail of rails) {
    if (rail.profile !== "box") continue;
    const halfW = RAIL_PROFILE_INFO.box.width * 0.52;
    const pts = sampleCustomRail(rail);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len2 = dx * dx + dz * dz;
      if (len2 < 0.04) continue;
      const t = ((x - a.x) * dx + (z - a.z) * dz) / len2;
      if (t < -0.02 || t > 1.02) continue;
      const ct = Math.max(0, Math.min(1, t));
      const px = a.x + dx * ct;
      const pz = a.z + dz * ct;
      if (Math.hypot(x - px, z - pz) <= halfW) {
        top = Math.max(top, a.h + (b.h - a.h) * ct);
      }
    }
  }
  return top;
}
