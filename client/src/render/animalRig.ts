/**
 * Gelenkiger Low-Poly-Baukasten für Vierbeiner: ein Datensatz je Art, daraus alle Posen
 * (Gehen 6, Stehen 3, Fressen 3, Schlafen 2). Blickrichtung +z, Füße auf y = 0.
 * Die Muster-Teile (`pattern`) werden in derselben Pose gebaut, damit sie am Körper bleiben.
 */
import type { Part } from "./models.ts";

export interface RigSpec {
  /** Halbachsen des Rumpfs (Breite, Höhe, Länge). */
  body: [number, number, number];
  leg: number;
  legR: number;
  foot: number;
  color: number;
  belly: number;
  legColor?: number;
  neck: { len: number; angle: number; r: number; color?: number };
  head: [number, number, number];
  headColor?: number;
  snout?: { len: number; r: number; color: number; nose?: number };
  ears: { kind: "round" | "point" | "big" | "long" | "none"; size: number; color: number; inner?: number };
  tail?: { len: number; r: number; angle: number; color?: number; tip?: number };
  /** Dunkle Augenflecken (Panda, Roter Panda). */
  mask?: number;
  trunk?: number;
  tusks?: boolean;
  horns?: "goat" | "rhino" | "antler" | "ossicones";
  humps?: number;
  shell?: number;
  mane?: boolean;
  pattern: "stripes" | "spots" | "saddle" | "mane";
}

export type RigPose = { kind: "walk" | "idle" | "eat" | "sleep"; i: number };

type V = [number, number, number];

export function limb(from: V, to: V, r1: number, r2: number, color: number): Part {
  const d: V = [from[0] - to[0], from[1] - to[1], from[2] - to[2]];
  const len = Math.hypot(...d) || 0.001;
  return {
    shape: "cyl",
    x: (from[0] + to[0]) / 2,
    y: (from[1] + to[1]) / 2,
    z: (from[2] + to[2]) / 2,
    sx: r1,
    sy: len,
    sz: r2,
    color,
    rx: Math.atan2(d[2], d[1]),
    rz: -Math.asin(Math.max(-1, Math.min(1, d[0] / len))),
  };
}

export const orb = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): Part => ({ shape: "sphere", x, y, z, sx, sy, sz, color });

export function quadruped(s: RigSpec, pose: RigPose): { body: Part[]; pattern: Part[] } {
  const body: Part[] = [];
  const pattern: Part[] = [];
  const [bx, by, bz] = s.body;
  const t = (pose.i / 6) * Math.PI * 2;
  const sleeping = pose.kind === "sleep";
  const eating = pose.kind === "eat";
  const walking = pose.kind === "walk";
  const breath = sleeping ? (pose.i ? 1.05 : 1) : pose.kind === "idle" && pose.i === 1 ? 1.025 : 1;
  // Höhe der Rumpfmitte: beim Schlafen liegt der Bauch am Boden.
  const cy = sleeping ? by * 0.92 : s.leg + by * 0.55 + (walking ? Math.abs(Math.sin(t)) * s.leg * 0.04 : 0);
  const legColor = s.legColor ?? s.color;

  // Beine: diagonale Paare, Knie beugt beim Vorschwingen
  const hipY = cy - by * 0.3;
  for (const [sx, sz, phase] of [[-1, -1, 0], [1, -1, Math.PI], [-1, 1, Math.PI], [1, 1, 0]] as const) {
    const x = sx * bx * 0.66;
    const z = sz * bz * 0.62;
    if (sleeping) {
      body.push(limb([x, s.legR, z - sz * 0.04], [x * 1.12, s.legR * 0.8, z + s.leg * 0.5], s.legR * 1.1, s.legR * 0.8, legColor));
      body.push(orb(x * 1.12, s.foot * 0.7, z + s.leg * 0.52, s.legR, s.foot * 0.7, s.legR * 1.2, legColor));
      continue;
    }
    const a = walking ? Math.sin(t + phase) * 0.42 : 0;
    const lift = walking ? Math.max(0, Math.cos(t + phase)) * s.leg * 0.22 : 0;
    const foot: V = [x, s.foot / 2 + lift, z + Math.sin(a) * hipY * 0.8];
    const knee: V = [x, (hipY + foot[1]) / 2 + lift * 0.35, (z + foot[2]) / 2 + sz * s.legR * 0.55];
    body.push(limb([x, hipY, z], knee, s.legR * 1.35, s.legR, legColor), orb(knee[0], knee[1], knee[2], s.legR, s.legR, s.legR, legColor));
    body.push(limb(knee, foot, s.legR * 0.95, s.legR * 0.8, legColor));
    body.push(orb(foot[0], foot[1], foot[2] + s.legR * 0.35, s.legR * 1.05, s.foot / 2 + 0.004, s.legR * 1.3, s.shell !== undefined ? s.color : legColor));
  }

  // Rumpf: Hinterhand, Mitte, Brust
  body.push(orb(0, cy, 0, bx * breath, by * breath, bz, s.color));
  body.push(orb(0, cy + by * 0.05, bz * 0.45, bx * 0.94, by * 0.98 * breath, bz * 0.56, s.color));
  body.push(orb(0, cy - by * 0.02, -bz * 0.5, bx * 0.92, by * 0.95, bz * 0.52, s.color));
  body.push(orb(0, cy - by * 0.34, bz * 0.05, bx * 0.8, by * 0.68 * breath, bz * 0.78, s.belly));
  if (s.shell !== undefined) {
    body.push(orb(0, cy + by * 0.35, 0, bx * 1.16, by * 1.05, bz * 1.06, s.shell));
    for (const z of [-0.5, 0, 0.5]) pattern.push(orb(0, cy + by * 1.25 - Math.abs(z) * by * 0.35, z * bz, bx * 0.5, by * 0.2, bz * 0.2, 0xffffff));
  }
  for (let k = 0; k < (s.humps ?? 0); k += 1) {
    const z = s.humps === 1 ? 0 : bz * (k === 0 ? 0.36 : -0.36);
    body.push(orb(0, cy + by * 0.95, z, bx * 0.55, by * 0.62, bz * 0.3, s.color));
  }

  // Hals und Kopf
  const [hx, hy, hz] = s.head;
  const start: V = [0, cy + by * 0.4, bz * 0.78];
  const reach = Math.acos(Math.max(-1, Math.min(1, (hy * 1.5 - start[1]) / Math.max(0.05, s.neck.len))));
  const angle = sleeping ? Math.max(1.75, reach * 0.95) : eating ? reach : s.neck.angle + (walking ? Math.sin(t * 2) * 0.05 : 0);
  const end: V = [0, Math.max(hy, start[1] + Math.cos(angle) * s.neck.len), start[2] + Math.sin(angle) * s.neck.len];
  const turn = pose.kind === "idle" && pose.i === 2 ? hx * 0.55 : 0;
  const chew = eating ? (pose.i - 1) * hy * 0.12 : 0;
  const head: V = [turn, sleeping ? Math.max(hy, end[1] - hy * 0.3) : end[1] + chew, end[2] + hz * 0.45];
  const headColor = s.headColor ?? s.color;
  body.push(limb([0, head[1], head[2] - hz * 0.4], start, s.neck.r, s.neck.r * 1.35, s.neck.color ?? s.color));
  body.push(orb(head[0], head[1], head[2], hx, hy, hz, headColor));

  let mouthZ = head[2] + hz * 0.9;
  let mouthY = head[1] - hy * 0.3;
  if (s.snout) {
    const tip: V = [turn * 1.3, head[1] - hy * 0.38, head[2] + hz * 0.7 + s.snout.len];
    body.push(limb([turn, head[1] - hy * 0.2, head[2] + hz * 0.35], tip, s.snout.r * 1.15, s.snout.r, s.snout.color));
    body.push(orb(tip[0], tip[1], tip[2], s.snout.r, s.snout.r * 0.85, s.snout.r * 0.85, s.snout.color));
    body.push(orb(tip[0], tip[1] + s.snout.r * 0.45, tip[2] + s.snout.r * 0.6, s.snout.r * 0.45, s.snout.r * 0.32, s.snout.r * 0.32, s.snout.nose ?? 0x2e2622));
    mouthZ = tip[2];
    mouthY = tip[1];
  }
  for (const side of [-1, 1]) {
    const ex = turn + side * hx * 0.56;
    const ey = head[1] + hy * 0.18;
    const ez = head[2] + hz * 0.8;
    if (s.mask !== undefined) body.push(orb(ex, ey - hy * 0.04, ez - hz * 0.06, hx * 0.26, hy * 0.3, hz * 0.16, s.mask));
    if (sleeping) body.push({ shape: "box", x: ex, y: ey, z: ez + hz * 0.1, sx: hx * 0.28, sy: hy * 0.07, sz: hz * 0.08, color: 0x1a1816 });
    else {
      const r = Math.min(hx, hy) * 0.17;
      body.push(orb(ex, ey, ez + hz * 0.06, r, r, r, 0x1a1816), orb(ex + r * 0.3, ey + r * 0.4, ez + hz * 0.06 + r * 0.85, r * 0.34, r * 0.34, r * 0.34, 0xfaf7f0));
    }
    // Ohren
    const e = s.ears;
    const flick = pose.kind === "idle" && pose.i === 1 && side === 1 ? 0.35 : 0;
    const top = head[1] + hy * 0.82;
    if (e.kind === "round") {
      body.push(orb(turn + side * hx * 0.7, top, head[2] - hz * 0.1, e.size, e.size, e.size * 0.6, e.color));
      body.push(orb(turn + side * hx * 0.7, top, head[2] - hz * 0.1 + e.size * 0.45, e.size * 0.55, e.size * 0.55, e.size * 0.3, e.inner ?? e.color));
    } else if (e.kind === "point") {
      body.push({ shape: "cone", x: turn + side * hx * 0.62, y: top + e.size * 0.6, z: head[2] - hz * 0.15, sx: e.size * 0.62, sy: e.size * 1.7, sz: e.size * 0.62, color: e.color, rz: -side * (0.2 + flick) });
    } else if (e.kind === "long") {
      body.push({ ...orb(turn + side * hx * 0.5, top + e.size * 0.8, head[2] - hz * 0.2, e.size * 0.32, e.size, e.size * 0.22, e.color), rz: -side * (0.18 + flick), rx: -0.2 });
    } else if (e.kind === "big") {
      const flap = walking ? Math.sin(t) * 0.16 : pose.i * 0.1;
      body.push({ ...orb(turn + side * (hx + e.size * 0.55), head[1] + hy * 0.1, head[2] - hz * 0.4, e.size * 0.18, e.size * 1.15, e.size, e.color), ry: side * (0.5 + flap) });
      body.push({ ...orb(turn + side * (hx + e.size * 0.55), head[1] + hy * 0.1, head[2] - hz * 0.34, e.size * 0.14, e.size * 0.88, e.size * 0.74, e.inner ?? e.color), ry: side * (0.5 + flap) });
    }
    // Hörner und Stoßzähne
    if (s.horns === "goat") body.push({ shape: "cone", x: turn + side * hx * 0.4, y: top + hy * 0.5, z: head[2] - hz * 0.3, sx: hx * 0.18, sy: hy * 1.3, sz: hx * 0.18, color: 0x867460, rx: -0.55, rz: -side * 0.18 });
    if (s.horns === "ossicones") body.push(limb([turn + side * hx * 0.45, top + hy * 0.9, head[2] - hz * 0.3], [turn + side * hx * 0.4, top - hy * 0.1, head[2] - hz * 0.3], 0.028, 0.028, 0xc29044), orb(turn + side * hx * 0.45, top + hy * 0.95, head[2] - hz * 0.3, 0.044, 0.044, 0.044, 0x3a2a20));
    if (s.horns === "antler") {
      const base: V = [turn + side * hx * 0.4, top, head[2] - hz * 0.25];
      const mid: V = [turn + side * hx * 1.3, top + hy * 1.5, head[2] - hz * 0.5];
      const up: V = [turn + side * hx * 1.5, top + hy * 2.5, head[2] - hz * 0.3];
      body.push(limb(mid, base, 0.022, 0.032, 0xd8c090), limb(up, mid, 0.012, 0.022, 0xd8c090));
      body.push(limb([mid[0] + side * 0.02, mid[1] + hy * 0.6, mid[2] + hz * 0.8], mid, 0.01, 0.018, 0xd8c090));
    }
    if (s.tusks) body.push({ shape: "cone", x: turn + side * hx * 0.42, y: mouthY - hy * 0.25, z: mouthZ + 0.04, sx: hx * 0.11, sy: hy * 0.95, sz: hx * 0.11, color: 0xf7f1df, rx: s.trunk !== undefined ? 2.0 : 2.7 });
  }
  if (s.horns === "rhino") {
    body.push({ shape: "cone", x: turn * 1.3, y: mouthY + hy * 0.55, z: mouthZ - 0.05, sx: 0.085, sy: 0.38, sz: 0.085, color: 0xd8d0bc, rx: 0.5 });
    body.push({ shape: "cone", x: turn, y: mouthY + hy * 0.72, z: mouthZ - 0.26, sx: 0.055, sy: 0.2, sz: 0.055, color: 0xd8d0bc, rx: 0.2 });
  }
  if (s.trunk !== undefined) {
    const swing = walking ? Math.sin(t) * 0.14 : (pose.i - 1) * 0.08;
    const tip: V = eating ? [turn, 0.09, mouthZ + 0.1] : sleeping ? [turn + 0.3, 0.1, mouthZ + 0.1] : [turn + swing * 0.4, Math.max(0.12, mouthY - s.trunk), mouthZ + 0.12 + swing];
    const mid: V = [(turn + tip[0]) / 2, (mouthY + tip[1]) / 2, mouthZ + 0.22 + swing * 0.5];
    body.push(limb([turn, mouthY, mouthZ - 0.1], mid, 0.15, 0.11, headColor), orb(mid[0], mid[1], mid[2], 0.11, 0.11, 0.11, headColor), limb(mid, tip, 0.11, 0.07, headColor));
  }
  if (s.mane) {
    const ring = (parts: Part[], color: number, grow: number) => {
      parts.push(orb(turn, head[1], head[2] - hz * 0.55, hx * 1.45 * grow, hy * 1.5 * grow, hz * 0.8 * grow, color));
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        parts.push(orb(turn + Math.cos(a) * hx * 1.2, head[1] + Math.sin(a) * hy * 1.25, head[2] - hz * 0.35, hx * 0.45 * grow, hy * 0.45 * grow, hz * 0.4 * grow, color));
      }
    };
    ring(pattern, 0xffffff, 1);
  }

  // Schwanz
  if (s.tail) {
    const sway = sleeping ? bx * 1.1 : walking ? Math.sin(t) * s.tail.len * 0.22 : (pose.i - 1) * s.tail.len * 0.2;
    const from: V = [0, cy + by * 0.3, -bz * 0.95];
    const to: V = sleeping
      ? [sway, s.tail.r, -bz * 0.55]
      : [sway, Math.max(s.tail.r, from[1] - Math.cos(s.tail.angle) * s.tail.len), from[2] - Math.sin(s.tail.angle) * s.tail.len];
    const color = s.tail.color ?? s.color;
    body.push(limb(from, to, s.tail.r, s.tail.r * 0.75, color));
    body.push(orb(to[0], to[1], to[2], s.tail.r * 1.1, s.tail.r * 1.1, s.tail.r * 1.3, s.tail.tip ?? color));
  }

  // Muster auf dem Rumpf
  if (s.pattern === "stripes") {
    for (let k = 0; k < 6; k += 1) {
      const z = bz * (-0.72 + k * 0.29);
      const f = Math.sqrt(Math.max(0.1, 1 - (z / bz) ** 2)) * 1.05;
      pattern.push(orb(0, cy + by * 0.04, z, bx * f * breath, by * f * breath, bz * 0.055, 0xffffff));
    }
  } else if (s.pattern === "spots") {
    for (let k = 0; k < 12; k += 1) {
      const side = k % 2 ? 1 : -1;
      const z = bz * (-0.7 + (k / 11) * 1.4);
      const up = (((k * 37) % 7) / 7 - 0.35) * 1.1;
      const f = Math.sqrt(Math.max(0.1, 1 - (z / bz) ** 2 - up * up * 0.6));
      pattern.push(orb(side * bx * f * 0.95 * breath, cy + by * up, z, bx * 0.14, by * 0.22, bz * 0.11, 0xffffff));
    }
  } else if (s.pattern === "saddle") {
    pattern.push(orb(0, cy + by * 0.5, -bz * 0.05, bx * 0.86, by * 0.56 * breath, bz * 0.6, 0xffffff));
  }
  return { body, pattern };
}

export const RIGS: Record<string, RigSpec> = {
  lion: { body: [0.3, 0.3, 0.6], leg: 0.46, legR: 0.095, foot: 0.11, color: 0xcfa058, belly: 0xedd29e, neck: { len: 0.34, angle: 0.75, r: 0.17 }, head: [0.23, 0.22, 0.21], snout: { len: 0.11, r: 0.1, color: 0xf0d8a8 }, ears: { kind: "round", size: 0.075, color: 0xb88a48, inner: 0xe8b88a }, tail: { len: 0.62, r: 0.034, angle: 0.55, tip: 0x5c381c }, mane: true, pattern: "mane" },
  elephant: { body: [0.66, 0.62, 0.9], leg: 0.95, legR: 0.2, foot: 0.14, color: 0x96958f, belly: 0x8a8984, neck: { len: 0.3, angle: 0.85, r: 0.34 }, head: [0.42, 0.44, 0.38], ears: { kind: "big", size: 0.36, color: 0x86857f, inner: 0xc0a09c }, tail: { len: 0.6, r: 0.04, angle: 0.3, tip: 0x4e4c4a }, trunk: 0.95, tusks: true, pattern: "saddle" },
  giraffe: { body: [0.32, 0.34, 0.55], leg: 1.28, legR: 0.078, foot: 0.12, color: 0xe8bc68, belly: 0xf6e0ae, neck: { len: 1.55, angle: 0.42, r: 0.11 }, head: [0.14, 0.15, 0.19], snout: { len: 0.15, r: 0.085, color: 0xf4d8a8 }, ears: { kind: "point", size: 0.07, color: 0xdca858 }, tail: { len: 0.68, r: 0.028, angle: 0.3, tip: 0x4c3018 }, horns: "ossicones", pattern: "spots" },
  zebra: { body: [0.28, 0.3, 0.56], leg: 0.66, legR: 0.075, foot: 0.11, color: 0xf2eee6, belly: 0xf8f5ee, neck: { len: 0.56, angle: 0.6, r: 0.11 }, head: [0.14, 0.16, 0.19], snout: { len: 0.17, r: 0.085, color: 0x2e2e32, nose: 0x17171a }, ears: { kind: "point", size: 0.075, color: 0xf2eee6 }, tail: { len: 0.55, r: 0.03, angle: 0.35, tip: 0x1a1a1e }, pattern: "stripes" },
  bear: { body: [0.45, 0.45, 0.66], leg: 0.42, legR: 0.145, foot: 0.13, color: 0x6c4a30, belly: 0x765238, neck: { len: 0.26, angle: 0.95, r: 0.24 }, head: [0.28, 0.26, 0.25], snout: { len: 0.13, r: 0.12, color: 0xb08a66 }, ears: { kind: "round", size: 0.095, color: 0x5c3e28, inner: 0xa88464 }, tail: { len: 0.12, r: 0.07, angle: 1.2 }, pattern: "saddle" },
  polarbear: { body: [0.48, 0.47, 0.72], leg: 0.46, legR: 0.165, foot: 0.13, color: 0xf4f2ea, belly: 0xece8dc, neck: { len: 0.44, angle: 1.05, r: 0.2 }, head: [0.23, 0.22, 0.25], snout: { len: 0.16, r: 0.11, color: 0xece8dc, nose: 0x1a1816 }, ears: { kind: "round", size: 0.075, color: 0xe6e2d6 }, tail: { len: 0.12, r: 0.07, angle: 1.2 }, pattern: "saddle" },
  redpanda: { body: [0.16, 0.15, 0.27], leg: 0.17, legR: 0.052, foot: 0.06, color: 0xc6562e, belly: 0x4a2c20, legColor: 0x2a1d17, neck: { len: 0.11, angle: 0.8, r: 0.09 }, head: [0.14, 0.125, 0.12], headColor: 0xd06036, snout: { len: 0.045, r: 0.05, color: 0xf8f2e4 }, ears: { kind: "point", size: 0.06, color: 0xf8f2e4 }, mask: 0xf8f2e4, tail: { len: 0.44, r: 0.072, angle: 1.45, tip: 0x5c2414 }, pattern: "stripes" },
  wolf: { body: [0.21, 0.22, 0.45], leg: 0.46, legR: 0.058, foot: 0.08, color: 0x8a8680, belly: 0xc4beb6, neck: { len: 0.28, angle: 0.75, r: 0.11 }, head: [0.15, 0.145, 0.15], snout: { len: 0.14, r: 0.06, color: 0xb4afa8 }, ears: { kind: "point", size: 0.07, color: 0x6e6a64 }, tail: { len: 0.46, r: 0.07, angle: 0.8, tip: 0xc4beb6 }, pattern: "saddle" },
  otter: { body: [0.11, 0.1, 0.27], leg: 0.08, legR: 0.038, foot: 0.04, color: 0x6e4f36, belly: 0xd8c4a8, neck: { len: 0.1, angle: 0.7, r: 0.065 }, head: [0.09, 0.082, 0.09], snout: { len: 0.03, r: 0.042, color: 0xd8c4a8 }, ears: { kind: "round", size: 0.028, color: 0x5c402a }, tail: { len: 0.32, r: 0.05, angle: 1.55 }, pattern: "saddle" },
  goat: { body: [0.19, 0.19, 0.35], leg: 0.4, legR: 0.047, foot: 0.08, color: 0xf2eada, belly: 0xe6decf, neck: { len: 0.27, angle: 0.65, r: 0.085 }, head: [0.11, 0.12, 0.13], snout: { len: 0.1, r: 0.062, color: 0xe6decf }, ears: { kind: "long", size: 0.08, color: 0xd8d0c0 }, tail: { len: 0.14, r: 0.034, angle: 2.4 }, horns: "goat", pattern: "spots" },
  alpaca: { body: [0.26, 0.26, 0.42], leg: 0.56, legR: 0.058, foot: 0.08, color: 0xf6e6c8, belly: 0xecdbb8, neck: { len: 0.68, angle: 0.18, r: 0.11 }, head: [0.13, 0.14, 0.15], snout: { len: 0.07, r: 0.065, color: 0xecdbb8 }, ears: { kind: "long", size: 0.085, color: 0xecdbb8 }, tail: { len: 0.14, r: 0.07, angle: 0.8 }, pattern: "saddle" },
  tiger: { body: [0.29, 0.29, 0.62], leg: 0.44, legR: 0.1, foot: 0.11, color: 0xe8842c, belly: 0xf8ecd4, neck: { len: 0.3, angle: 0.8, r: 0.16 }, head: [0.24, 0.22, 0.2], snout: { len: 0.09, r: 0.11, color: 0xf8ecd4, nose: 0xd8707c }, ears: { kind: "round", size: 0.08, color: 0x2a1c14, inner: 0xf8ecd4 }, tail: { len: 0.7, r: 0.045, angle: 0.75, tip: 0x2a1c14 }, pattern: "stripes" },
  panda: { body: [0.43, 0.42, 0.56], leg: 0.34, legR: 0.14, foot: 0.12, color: 0xf6f4ee, belly: 0xeeece4, legColor: 0x222024, neck: { len: 0.18, angle: 0.7, r: 0.23 }, head: [0.29, 0.27, 0.24], snout: { len: 0.07, r: 0.1, color: 0xf6f4ee, nose: 0x1a1816 }, ears: { kind: "round", size: 0.11, color: 0x222024 }, mask: 0x222024, tail: { len: 0.1, r: 0.07, angle: 1.2 }, pattern: "saddle" },
  hippo: { body: [0.56, 0.5, 0.82], leg: 0.34, legR: 0.17, foot: 0.12, color: 0x8c7a86, belly: 0xc49aa0, neck: { len: 0.2, angle: 1.1, r: 0.33 }, head: [0.33, 0.27, 0.3], snout: { len: 0.24, r: 0.24, color: 0xa88c96, nose: 0x5c4450 }, ears: { kind: "round", size: 0.065, color: 0x8c7a86, inner: 0xc49aa0 }, tail: { len: 0.2, r: 0.045, angle: 0.5 }, pattern: "saddle" },
  rhino: { body: [0.52, 0.5, 0.84], leg: 0.52, legR: 0.16, foot: 0.12, color: 0x8e8e88, belly: 0x80807a, neck: { len: 0.34, angle: 1.35, r: 0.27 }, head: [0.25, 0.26, 0.3], snout: { len: 0.24, r: 0.15, color: 0x84847e, nose: 0x3c3c38 }, ears: { kind: "point", size: 0.09, color: 0x8e8e88 }, tail: { len: 0.46, r: 0.032, angle: 0.3, tip: 0x3c3c38 }, horns: "rhino", pattern: "saddle" },
  camel: { body: [0.34, 0.36, 0.6], leg: 0.92, legR: 0.085, foot: 0.1, color: 0xcfa468, belly: 0xbc9258, neck: { len: 0.74, angle: 0.55, r: 0.11 }, head: [0.14, 0.14, 0.18], snout: { len: 0.16, r: 0.09, color: 0xbc9258 }, ears: { kind: "point", size: 0.055, color: 0xbc9258 }, tail: { len: 0.5, r: 0.032, angle: 0.3, tip: 0x6b4a2c }, humps: 2, pattern: "saddle" },
  arcticfox: { body: [0.14, 0.15, 0.3], leg: 0.24, legR: 0.038, foot: 0.05, color: 0xf2f4f6, belly: 0xffffff, neck: { len: 0.14, angle: 0.75, r: 0.085 }, head: [0.125, 0.115, 0.115], snout: { len: 0.08, r: 0.042, color: 0xf2f4f6, nose: 0x1a1816 }, ears: { kind: "point", size: 0.055, color: 0xdce2e8 }, tail: { len: 0.38, r: 0.085, angle: 1.3, tip: 0xffffff }, pattern: "saddle" },
  deer: { body: [0.2, 0.23, 0.42], leg: 0.62, legR: 0.048, foot: 0.08, color: 0xa86c3c, belly: 0xe8d4ac, neck: { len: 0.42, angle: 0.45, r: 0.085 }, head: [0.11, 0.12, 0.14], snout: { len: 0.11, r: 0.06, color: 0xc49060 }, ears: { kind: "long", size: 0.09, color: 0xa86c3c }, tail: { len: 0.14, r: 0.05, angle: 2.3, tip: 0xfaf5e8 }, horns: "antler", pattern: "spots" },
  tortoise: { body: [0.3, 0.19, 0.37], leg: 0.11, legR: 0.075, foot: 0.06, color: 0x8a9a54, belly: 0xc8b878, neck: { len: 0.24, angle: 1.0, r: 0.065 }, head: [0.1, 0.095, 0.12], ears: { kind: "none", size: 0, color: 0 }, tail: { len: 0.1, r: 0.035, angle: 1.4 }, shell: 0x6b4e2a, pattern: "saddle" },
};
