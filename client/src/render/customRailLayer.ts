/**
 * 3D renderer and water-contact provider for user-designed Custom Rails.
 * Supports all 7 profiles (square, round, thin, handrail, thick, ribbed, box),
 * adds float pontoons underneath posts on water, and clean steel base plates on land.
 * Only rebuilds when saved customRails or the active editor draft change (never per frame).
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  cellIndex,
  inBounds,
  isRoad,
  isWater,
  RAIL_PROFILE_INFO,
  sampleCustomRail,
  SKATE_PAINTS,
  worldToCell,
  type CityState,
  type CustomRail,
  type CustomRailPoint,
} from "../../../shared/src/index.ts";
import { streetGround } from "./roadTiles.ts";
import { STYLE } from "./modelStyle.ts";
import { WAKE_WATER_Y } from "../walk/wakeboardBoat.ts";
import { WAKE_REST } from "../walk/wakeTrail.ts";
import type { WakeContact, WakeObstacle } from "../walk/wakeCourse.ts";

const PAINT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.12, side: THREE.DoubleSide });
const ANCHOR_MAT = new THREE.MeshStandardMaterial({ color: STYLE.yellow, roughness: 0.4 });
const ANCHOR_ACTIVE_MAT = new THREE.MeshStandardMaterial({ color: STYLE.brick, roughness: 0.35, emissive: STYLE.brick, emissiveIntensity: 0.25 });
const STEM_MAT = new THREE.MeshStandardMaterial({ color: STYLE.cream, roughness: 0.5 });

function colorize(raw: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  geo.deleteAttribute("uv");
  const c = new THREE.Color(color);
  const n = geo.attributes.position!.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

const UP = new THREE.Vector3(0, 1, 0);
const TMP_DIR = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();
const TMP_MAT = new THREE.Matrix4();

function orientBetween(geo: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3): THREE.BufferGeometry {
  TMP_DIR.subVectors(b, a);
  const len = TMP_DIR.length();
  if (len < 1e-4) return geo;
  TMP_DIR.divideScalar(len);
  TMP_QUAT.setFromUnitVectors(UP, TMP_DIR);
  TMP_MAT.compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), TMP_QUAT, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(TMP_MAT);
  return geo;
}

export function isWaterPoint(city: CityState, x: number, z: number): boolean {
  const c = worldToCell(city, x, z);
  if (!c || !inBounds(city, c.x, c.y)) return false;
  const i = cellIndex(city, c.x, c.y);
  return isWater(city, i) && !isRoad(city, i);
}

export function railBaseY(city: CityState, x: number, z: number): { y: number; wet: boolean } {
  const wet = isWaterPoint(city, x, z);
  return { y: wet ? WAKE_WATER_Y + WAKE_REST : streetGround(city, x, z), wet };
}

/** Build a single merged geometry for one CustomRail (used both in-world and for card icons). */
export function buildCustomRailGeometry(
  rail: CustomRail,
  baseAt: (x: number, z: number) => { y: number; wet: boolean },
): THREE.BufferGeometry | null {
  const pts = sampleCustomRail(rail);
  if (pts.length < 2) return null;
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: number): void => { parts.push(colorize(g, color)); };
  const paint = SKATE_PAINTS[rail.color]?.hex ?? STYLE.brick;
  const prof = rail.profile;

  const worldPts = pts.map((p) => {
    const b = baseAt(p.x, p.z);
    return { pos: new THREE.Vector3(p.x, b.y + p.h, p.z), baseY: b.y, wet: b.wet, h: p.h };
  });

  // 1. Segments along the rail path according to profile
  for (let i = 0; i < worldPts.length - 1; i += 1) {
    const A = worldPts[i]!.pos;
    const B = worldPts[i + 1]!.pos;
    const len = A.distanceTo(B);
    if (len < 0.05) continue;

    if (prof === "square") {
      add(orientBetween(new THREE.BoxGeometry(0.16, len, 0.16), A, B), paint);
    } else if (prof === "round") {
      add(orientBetween(new THREE.CylinderGeometry(0.075, 0.075, len, 10), A, B), paint);
    } else if (prof === "thin") {
      add(orientBetween(new THREE.CylinderGeometry(0.042, 0.042, len, 8), A, B), paint);
    } else if (prof === "handrail") {
      // Upper grip bar + lower sub-bar + stanchions
      add(orientBetween(new THREE.CylinderGeometry(0.048, 0.048, len, 8), A, B), paint);
      const aLow = A.clone().setY(A.y - 0.24);
      const bLow = B.clone().setY(B.y - 0.24);
      add(orientBetween(new THREE.CylinderGeometry(0.032, 0.032, len, 7), aLow, bLow), STYLE.cream);
    } else if (prof === "thick") {
      add(orientBetween(new THREE.CylinderGeometry(0.145, 0.145, len, 12), A, B), paint);
    } else if (prof === "ribbed") {
      add(orientBetween(new THREE.CylinderGeometry(0.115, 0.115, len, 10), A, B), paint);
      const rings = Math.max(2, Math.floor(len / 0.45));
      for (let k = 1; k < rings; k += 1) {
        const t = k / rings;
        const p0 = new THREE.Vector3().lerpVectors(A, B, Math.max(0, t - 0.04));
        const p1 = new THREE.Vector3().lerpVectors(A, B, Math.min(1, t + 0.04));
        const rLen = Math.max(0.11, p0.distanceTo(p1));
        add(orientBetween(new THREE.CylinderGeometry(0.148, 0.148, rLen, 10), p0, p1), k % 2 === 0 ? STYLE.yellow : STYLE.cream);
      }
    } else if (prof === "box") {
      const w = RAIL_PROFILE_INFO.box.width;
      const boxH = 0.28;
      const aMid = A.clone().setY(A.y - boxH / 2);
      const bMid = B.clone().setY(B.y - boxH / 2);
      add(orientBetween(new THREE.BoxGeometry(w, len, boxH), aMid, bMid), paint);
      // Flat cream top sheet + steel coping along both top edges
      const aTop = A.clone().setY(A.y + 0.008);
      const bTop = B.clone().setY(B.y + 0.008);
      add(orientBetween(new THREE.BoxGeometry(w * 0.86, len, 0.02), aTop, bTop), STYLE.cream);
      const dx = B.x - A.x;
      const dz = B.z - A.z;
      const hLen = Math.hypot(dx, dz) || 1;
      const rx = (-dz / hLen) * (w * 0.48);
      const rz = (dx / hLen) * (w * 0.48);
      for (const s of [-1, 1]) {
        const cA = new THREE.Vector3(A.x + rx * s, A.y, A.z + rz * s);
        const cB = new THREE.Vector3(B.x + rx * s, B.y, B.z + rz * s);
        add(orientBetween(new THREE.CylinderGeometry(0.04, 0.04, cA.distanceTo(cB), 8), cA, cB), STYLE.plum);
      }
    }
  }

  // Smooth joints at bends for round/thick/thin/ribbed/handrail
  if (prof !== "box") {
    const jr = prof === "thick" ? 0.145 : prof === "ribbed" ? 0.12 : prof === "square" ? 0.095 : prof === "thin" ? 0.044 : prof === "handrail" ? 0.05 : 0.076;
    for (const wp of worldPts) {
      add(new THREE.SphereGeometry(jr, 8, 6).translate(wp.pos.x, wp.pos.y, wp.pos.z), paint);
    }
  }

  // 2. Support posts at anchor points & every ~4.5m along long spans
  const postSpots: { x: number; z: number; topY: number; baseY: number; wet: boolean; yaw: number }[] = [];
  for (let i = 0; i < worldPts.length - 1; i += 1) {
    const a = worldPts[i]!;
    const b = worldPts[i + 1]!;
    const span = Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    const yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
    const steps = Math.max(1, Math.round(span / 4.5));
    for (let s = 0; s <= (i === worldPts.length - 2 ? steps : steps - 1); s += 1) {
      const t = s / steps;
      const x = a.pos.x + (b.pos.x - a.pos.x) * t;
      const z = a.pos.z + (b.pos.z - a.pos.z) * t;
      const topY = a.pos.y + (b.pos.y - a.pos.y) * t;
      const base = baseAt(x, z);
      postSpots.push({ x, z, topY, baseY: base.y, wet: base.wet, yaw });
    }
  }

  for (const post of postSpots) {
    const floorY = post.wet ? post.baseY - 0.18 : post.baseY;
    const legTop = prof === "box" ? post.topY - 0.24 : post.topY - 0.04;
    const legH = Math.max(0.1, legTop - floorY);
    if (prof === "box") {
      // Twin legs under a grind box
      const rx = -Math.cos(post.yaw) * 0.34;
      const rz = Math.sin(post.yaw) * 0.34;
      for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.06, 0.07, legH, 6).translate(post.x + rx * s, floorY + legH / 2, post.z + rz * s), STYLE.cream);
      }
    } else {
      add(new THREE.CylinderGeometry(0.055, 0.065, legH, 6).translate(post.x, floorY + legH / 2, post.z), STYLE.cream);
    }

    if (post.wet) {
      // Float pontoons underneath posts standing on water!
      const apart = prof === "box" ? 0.78 : 0.65;
      for (const s of [-1, 1]) {
        const cap = new THREE.CapsuleGeometry(0.22, 1.5, 3, 8).rotateX(Math.PI / 2).translate(s * apart, 0.02, 0).rotateY(post.yaw).translate(post.x, post.baseY, post.z);
        add(cap, STYLE.plum);
        const band = new THREE.CylinderGeometry(0.235, 0.235, 0.32, 8).rotateX(Math.PI / 2).translate(s * apart, 0.02, 0).rotateY(post.yaw).translate(post.x, post.baseY, post.z);
        add(band, STYLE.yellow);
      }
      const cross = new THREE.BoxGeometry(apart * 2 + 0.1, 0.1, 0.24).translate(0, 0.02, 0).rotateY(post.yaw).translate(post.x, post.baseY, post.z);
      add(cross, STYLE.plum);
    } else {
      // Clean flat steel base plate resting flush on land (no float pontoons!)
      const plateW = prof === "box" ? 1.0 : 0.56;
      const plate = new THREE.BoxGeometry(plateW, 0.045, 0.34).translate(0, 0.022, 0).rotateY(post.yaw).translate(post.x, post.baseY, post.z);
      add(plate, STYLE.plum);
    }
  }

  if (!parts.length) return null;
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return merged;
}

interface WaterSeg {
  railId: number;
  ax: number;
  az: number;
  ah: number;
  bx: number;
  bz: number;
  bh: number;
  len: number;
  halfW: number;
  obstacle: WakeObstacle;
}

export class CustomRailLayer {
  readonly group = new THREE.Group();
  private readonly railsGroup = new THREE.Group();
  private readonly handlesGroup = new THREE.Group();
  private city: CityState | null = null;
  private seen: unknown = null;
  private key = "";
  private draftRail: CustomRail | null = null;
  private draftHideId: number | null = null;
  private draftActiveIdx = -1;
  private waterSegs: WaterSeg[] = [];

  constructor() {
    this.group.add(this.railsGroup, this.handlesGroup);
  }

  show(city: CityState): void {
    const list = city.progress?.customRails ?? null;
    if (this.city === city && list === this.seen && !this.draftRail) return;
    this.city = city;
    this.seen = list;
    const key = JSON.stringify(list) + ":" + (city.gen?.seed ?? 0);
    if (key === this.key && !this.draftRail) return;
    this.key = key;
    this.rebuild();
  }

  /** Show a live draft rail + 3D anchor handles while editing. Pass null to clear draft. */
  draft(city: CityState, rail: CustomRail | null, hideId: number | null = null, activeIdx = -1): void {
    this.city = city;
    this.draftRail = rail;
    this.draftHideId = hideId;
    this.draftActiveIdx = activeIdx;
    this.rebuild();
  }

  private clearGroup(g: THREE.Group, disposeGeo = true): void {
    while (g.children.length) {
      const child = g.children[g.children.length - 1]!;
      g.remove(child);
      if (disposeGeo && child instanceof THREE.Mesh) child.geometry.dispose();
    }
  }

  private rebuild(): void {
    this.clearGroup(this.railsGroup, true);
    this.clearGroup(this.handlesGroup, true);
    this.waterSegs = [];
    const city = this.city;
    if (!city) return;
    const baseAt = (x: number, z: number) => railBaseY(city, x, z);
    const saved = (city.progress?.customRails ?? []).filter((r) => r.id !== this.draftHideId);
    const all = this.draftRail ? [...saved, this.draftRail] : saved;

    for (const rail of all) {
      const geo = buildCustomRailGeometry(rail, baseAt);
      if (geo) {
        const mesh = new THREE.Mesh(geo, PAINT);
        mesh.castShadow = mesh.receiveShadow = true;
        this.railsGroup.add(mesh);
      }
      // Build continuous contact segments for Kite & Wakeboard (including water -> land -> water!)
      const pts = sampleCustomRail(rail);
      const halfW = Math.max(0.85, RAIL_PROFILE_INFO[rail.profile].width * 0.7);
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i]!;
        const b = pts[i + 1]!;
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len < 0.2) continue;
        const baseA = baseAt(a.x, a.z);
        const baseB = baseAt(b.x, b.z);
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        this.waterSegs.push({
          railId: rail.id,
          ax: a.x,
          az: a.z,
          ah: baseA.y + a.h - WAKE_WATER_Y,
          bx: b.x,
          bz: b.z,
          bh: baseB.y + b.h - WAKE_WATER_Y,
          len,
          halfW,
          obstacle: { kind: "rail", x: mx, z: mz, yaw, side: 1 },
        });
      }
    }

    // 3D anchor handles + vertical stems while editing
    if (this.draftRail) {
      this.draftRail.points.forEach((pt: CustomRailPoint, idx: number) => {
        const base = baseAt(pt.x, pt.z);
        const topY = base.y + pt.h;
        const active = idx === this.draftActiveIdx;
        const r = active ? 0.42 : 0.3;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), active ? ANCHOR_ACTIVE_MAT : ANCHOR_MAT);
        orb.position.set(pt.x, topY + r * 0.65, pt.z);
        orb.renderOrder = 20;
        this.handlesGroup.add(orb);
        const stemH = Math.max(0.1, pt.h);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, stemH, 6), STEM_MAT);
        stem.position.set(pt.x, base.y + stemH / 2, pt.z);
        this.handlesGroup.add(stem);
      });
    }
  }

  /** Water obstacle contact for Kitesurf & Wakeboard grinding on Custom Rails placed over water. */
  waterContact(x: number, z: number): WakeContact | null {
    for (const seg of this.waterSegs) {
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      const len2 = dx * dx + dz * dz;
      const t = ((x - seg.ax) * dx + (z - seg.az) * dz) / len2;
      if (t < -0.02 || t > 1.02) continue;
      const ct = Math.max(0, Math.min(1, t));
      const px = seg.ax + dx * ct;
      const pz = seg.az + dz * ct;
      const fx = dx / seg.len;
      const fz = dz / seg.len;
      const beside = -(x - px) * fz + (z - pz) * fx;
      if (Math.abs(beside) > seg.halfW) continue;
      const height = seg.ah + (seg.bh - seg.ah) * ct + WAKE_REST;
      return { obstacle: seg.obstacle, height, along: ct, beside };
    }
    return null;
  }

  /** Pick an existing Custom Rail under a tap/click (to edit it). */
  pick(camera: THREE.Camera, clientX: number, clientY: number, rect: DOMRect, reach = 28): CustomRail | null {
    const city = this.city;
    if (!city) return null;
    const spot = new THREE.Vector3();
    let best: CustomRail | null = null;
    let bestDist = reach;
    for (const rail of city.progress?.customRails ?? []) {
      const pts = sampleCustomRail(rail);
      const basePts = pts.length >= 2 ? pts : rail.points;
      const samples: { x: number; z: number; h: number }[] = [];
      for (let i = 0; i < basePts.length; i += 1) {
        const a = basePts[i]!;
        samples.push(a);
        const b = basePts[i + 1];
        if (!b) continue;
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.6));
        for (let k = 1; k < n; k += 1) {
          const t = k / n;
          samples.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t });
        }
      }
      for (const pt of samples) {
        const base = railBaseY(city, pt.x, pt.z);
        spot.set(pt.x, base.y + pt.h, pt.z).project(camera);
        if (spot.z > 1) continue;
        const sx = rect.left + (spot.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (0.5 - spot.y * 0.5) * rect.height;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < bestDist) {
          bestDist = d;
          best = rail;
        }
      }
    }
    return best;
  }
}
