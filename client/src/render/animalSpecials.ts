/**
 * Die Arten, die nicht auf den Vierbeiner-Baukasten passen: Pinguin, Affe, Känguru, Seehund,
 * Flamingo, Kaninchen. Blickrichtung +z, Füße auf y = 0. Fressen und Schlafen kommen aus `settle`.
 */
import type { Part } from "./models.ts";
import { limb, orb, type RigPose } from "./animalRig.ts";

export interface SpecialParts {
  body: Part[];
  pattern: Part[];
}

const EYE = 0x161412;

function eyePair(x: number, y: number, z: number, r: number, turn: number, closed: boolean): Part[] {
  return [-1, 1].flatMap((side) =>
    closed
      ? [{ shape: "box" as const, x: turn + side * x, y, z, sx: r * 1.9, sy: r * 0.45, sz: r * 0.6, color: EYE }]
      : [orb(turn + side * x, y, z, r, r, r, EYE), orb(turn + side * x + r * 0.35, y + r * 0.4, z + r * 0.85, r * 0.36, r * 0.36, r * 0.36, 0xfbf8f0)],
  );
}

const cone = (x: number, y: number, z: number, r: number, h: number, color: number, rx = 0, rz = 0): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color, rx, rz });
const slab = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0, rz = 0): Part => ({ shape: "box", x, y, z, sx, sy, sz, color, ry, rz });

function motion(pose: RigPose) {
  const t = (pose.i / 6) * Math.PI * 2;
  const walk = pose.kind === "walk";
  return {
    s: walk ? Math.sin(t) : 0,
    c: walk ? Math.cos(t) : 0,
    lift: walk ? Math.abs(Math.sin(t)) : 0,
    turn: pose.kind === "idle" && pose.i === 2 ? 1 : 0,
    twitch: pose.kind === "idle" && pose.i === 1 ? 1 : 0,
    closed: pose.kind === "sleep",
  };
}

function penguin(pose: RigPose): SpecialParts {
  const { s, lift, turn, twitch, closed } = motion(pose);
  const black = 0x252b36;
  const white = 0xf7f5f0;
  const orange = 0xf29a2a;
  const roll = s * 0.035;
  const flap = 0.22 + lift * 0.3 + twitch * 0.55;
  const tx = turn * 0.05;
  const body: Part[] = [
    orb(roll, 0.34, 0, 0.19, 0.29, 0.17, black),
    orb(roll, 0.48, 0, 0.15, 0.18, 0.14, black),
    orb(roll, 0.31, 0.065, 0.15, 0.25, 0.125, white),
    orb(roll * 1.4 + tx, 0.68, 0.02, 0.125, 0.12, 0.12, black),
    orb(roll * 1.4 + tx, 0.655, 0.085, 0.085, 0.06, 0.07, white),
    cone(roll * 1.4 + tx * 1.6, 0.66, 0.19, 0.038, 0.12, orange, Math.PI / 2),
    ...eyePair(0.055, 0.715, 0.125, 0.019, roll * 1.4 + tx, closed),
    cone(roll, 0.1, -0.17, 0.06, 0.14, black, -2.0),
  ];
  for (const side of [-1, 1]) {
    body.push({ ...orb(roll + side * (0.19 + flap * 0.06), 0.38 + flap * 0.04, 0, 0.032, 0.17, 0.075, black), rz: side * flap });
    const z = 0.07 + side * s * 0.08;
    const y = 0.022 + Math.max(0, side * s) * 0.05;
    body.push(orb(side * 0.08, y, z, 0.055, 0.022, 0.085, orange));
    for (const toe of [-1, 0, 1]) body.push(orb(side * 0.08 + toe * 0.032, y - 0.004, z + 0.075, 0.017, 0.015, 0.035, orange));
  }
  const pattern = [-1, 1].map((side) => orb(roll * 1.4 + tx + side * 0.095, 0.69, 0.045, 0.035, 0.05, 0.05, 0xffffff));
  return { body, pattern };
}

function monkey(pose: RigPose): SpecialParts {
  const { s, c, lift, turn, twitch, closed } = motion(pose);
  const fur = 0x7a5436;
  const face = 0xecd0aa;
  const by = 0.46 + lift * 0.04;
  const tx = turn * 0.06;
  const body: Part[] = [
    orb(0, by, 0, 0.17, 0.22, 0.17, fur),
    orb(0, by + 0.14, 0.03, 0.19, 0.16, 0.16, fur),
    orb(0, by - 0.01, 0.11, 0.11, 0.17, 0.09, face),
    orb(tx, by + 0.4, 0.04, 0.16, 0.155, 0.15, fur),
    orb(tx, by + 0.38, 0.14, 0.115, 0.11, 0.075, face),
    orb(tx, by + 0.33, 0.2, 0.07, 0.048, 0.055, face),
    slab(tx, by + 0.315, 0.252, 0.06, 0.012, 0.01, 0x6a4030),
    orb(tx, by + 0.35, 0.252, 0.018, 0.012, 0.012, 0x3a2418),
    ...eyePair(0.048, by + 0.41, 0.207, 0.022, tx, closed),
  ];
  for (const side of [-1, 1]) {
    body.push(orb(tx + side * 0.17, by + 0.42, 0.02, 0.028, 0.065, 0.062, face));
    const swing = side * s;
    body.push(limb([side * 0.17, by + 0.18, 0.04], [side * 0.27, by - 0.02, 0.08 + swing * 0.08], 0.052, 0.042, fur));
    const hand: [number, number, number] = [side * 0.25, 0.14 + Math.max(0, side * c) * 0.09 + twitch * (side > 0 ? 0.34 : 0), 0.15 + swing * 0.18];
    body.push(limb([side * 0.27, by - 0.02, 0.08 + swing * 0.08], hand, 0.042, 0.032, fur), orb(hand[0], hand[1], hand[2], 0.042, 0.032, 0.05, face));
    const foot: [number, number, number] = [side * 0.13, 0.03 + Math.max(0, -side * c) * 0.07, 0.02 - swing * 0.17];
    body.push(limb([side * 0.1, by - 0.14, -0.02], [side * 0.18, 0.22, 0.08 - swing * 0.08], 0.062, 0.045, fur));
    body.push(limb([side * 0.18, 0.22, 0.08 - swing * 0.08], foot, 0.045, 0.034, fur), orb(foot[0], foot[1], foot[2] + 0.035, 0.045, 0.028, 0.075, face));
  }
  // Ringelschwanz aus Gliedern
  let last: [number, number, number] = [0, by - 0.1, -0.14];
  for (let k = 1; k <= 6; k += 1) {
    const a = -0.5 + k * 0.62;
    const next: [number, number, number] = [s * 0.02 * k + twitch * 0.012 * k, by - 0.1 + (1 - Math.cos(a)) * 0.2, -0.14 - Math.sin(Math.min(a, 2.6)) * 0.22];
    body.push(limb(last, next, 0.03, 0.028, fur), orb(next[0], next[1], next[2], 0.028, 0.028, 0.028, fur));
    last = next;
  }
  return { body, pattern: [orb(0, by + 0.53, 0.02, 0.07, 0.05, 0.08, 0xffffff)] };
}

function kangaroo(pose: RigPose): SpecialParts {
  const { lift, c, turn, twitch, closed } = motion(pose);
  const fur = 0xb9804f;
  const belly = 0xedd4ac;
  const up = lift * 0.3;
  const tx = turn * 0.08;
  const body: Part[] = [
    orb(0, 0.58 + up, -0.04, 0.25, 0.3, 0.27, fur),
    orb(0, 0.82 + up, 0.05, 0.2, 0.27, 0.19, fur),
    orb(0, 0.66 + up, 0.15, 0.16, 0.27, 0.11, belly),
    limb([tx, 1.24 + up, 0.16], [0, 0.96 + up, 0.07], 0.085, 0.14, fur),
    orb(tx, 1.29 + up, 0.19, 0.13, 0.13, 0.14, fur),
    limb([tx, 1.27 + up, 0.24], [tx, 1.23 + up, 0.39], 0.085, 0.05, fur),
    orb(tx, 1.215 + up, 0.39, 0.055, 0.048, 0.05, belly),
    orb(tx, 1.245 + up, 0.432, 0.028, 0.02, 0.018, 0x2e2018),
    ...eyePair(0.085, 1.33 + up, 0.29, 0.024, tx, closed),
  ];
  for (const side of [-1, 1]) {
    const flick = side > 0 ? twitch * 0.35 : 0;
    body.push({ ...orb(tx + side * 0.085, 1.5 + up, 0.13, 0.04, 0.15, 0.028, fur), rz: -side * (0.22 + flick) });
    body.push({ ...orb(tx + side * 0.085, 1.49 + up, 0.152, 0.02, 0.11, 0.014, 0xe0a890), rz: -side * (0.22 + flick) });
    body.push(limb([side * 0.17, 0.92 + up, 0.12], [side * 0.17, 0.76 + up, 0.26], 0.052, 0.036, fur), limb([side * 0.17, 0.76 + up, 0.26], [side * 0.09, 0.7 + up, 0.36], 0.036, 0.028, fur), orb(side * 0.09, 0.69 + up, 0.37, 0.033, 0.03, 0.04, 0x6e4428));
    // Sprungbeine: dicker Oberschenkel, langer Fuß
    const reach = c * 0.14;
    body.push(orb(side * 0.21, 0.45 + up * 0.8, -0.05, 0.11, 0.2, 0.19, fur));
    const heel: [number, number, number] = [side * 0.19, 0.08 + up * 0.75, -0.14 - reach];
    body.push(limb([side * 0.21, 0.36 + up * 0.8, 0.06], heel, 0.075, 0.048, fur), limb(heel, [side * 0.19, 0.035 + up * 0.55, 0.3 - reach], 0.048, 0.04, fur));
    body.push(orb(side * 0.19, 0.035 + up * 0.55, 0.3 - reach, 0.055, 0.035, 0.08, 0x8a5a38));
  }
  const tail: [number, number, number] = [0, 0.14 + up * 0.7, -0.55];
  body.push(limb([0, 0.45 + up, -0.22], tail, 0.13, 0.075, fur), limb(tail, [turn * 0.1, 0.06 + up, -0.95 + lift * 0.1], 0.075, 0.035, fur));
  return { body, pattern: [orb(tx, 1.39 + up, 0.17, 0.07, 0.05, 0.08, 0xffffff)] };
}

function seal(pose: RigPose): SpecialParts {
  const { s, lift, turn, twitch, closed } = motion(pose);
  const coat = 0x767f8a;
  const light = 0xaab2ba;
  const fin = 0x5e6670;
  const tx = turn * 0.09;
  const head = 0.5 + lift * 0.05 + twitch * 0.07;
  const body: Part[] = [
    orb(0, 0.24, 0.02, 0.27, 0.23, 0.42, coat),
    orb(0, 0.27, 0.27, 0.23, 0.22, 0.24, coat),
    orb(s * 0.03, 0.18, -0.33, 0.17, 0.15, 0.27, coat),
    orb(s * 0.08, 0.12, -0.58, 0.085, 0.085, 0.17, coat),
    orb(0, 0.15, 0.08, 0.22, 0.14, 0.4, light),
    limb([tx, head, 0.5], [0, 0.3, 0.34], 0.14, 0.2, coat),
    orb(tx, head + 0.02, 0.53, 0.165, 0.155, 0.17, coat),
    orb(tx, head - 0.03, 0.67, 0.105, 0.075, 0.075, light),
    orb(tx, head + 0.005, 0.74, 0.033, 0.026, 0.022, 0x22201e),
    ...eyePair(0.082, head + 0.065, 0.66, 0.034, tx, closed),
  ];
  for (const side of [-1, 1]) {
    for (const k of [-1, 0, 1]) body.push(slab(tx + side * 0.13, head - 0.03 + k * 0.022, 0.7, 0.13, 0.006, 0.006, 0xe8e8e4, side * -0.35, side * k * 0.22));
    body.push({ ...orb(side * 0.29, 0.1 + Math.max(0, side * s) * 0.09, 0.2 + side * s * 0.1, 0.17, 0.028, 0.09, fin), ry: side * (0.55 - s * side * 0.3), rz: -side * 0.22 });
    body.push({ ...orb(s * 0.1 + side * 0.11, 0.09, -0.75, 0.07, 0.025, 0.15, fin), ry: -side * 0.5 });
  }
  const pattern = [[-0.14, 0.43, 0.05], [0.15, 0.42, 0.2], [0.02, 0.47, -0.08], [-0.18, 0.37, 0.26], [0.19, 0.36, -0.06], [0.1, 0.3, -0.34], [-0.09, 0.31, -0.3]].map(([x, y, z]) => orb(x!, y!, z!, 0.045, 0.022, 0.055, 0xffffff));
  return { body, pattern };
}

function flamingo(pose: RigPose): SpecialParts {
  const { s, c, turn, twitch, closed } = motion(pose);
  const pink = 0xf589a2;
  const leg = 0xe06c88;
  const eat = pose.kind === "eat";
  const sleeping = pose.kind === "sleep";
  const body: Part[] = [
    orb(0, 0.88, -0.02, 0.18, 0.165, 0.28, pink),
    orb(0, 0.9, 0.1, 0.145, 0.14, 0.17, 0xfa9cb2),
    cone(0, 0.9, -0.34, 0.11, 0.24, 0x2c2428, -1.75),
  ];
  for (const side of [-1, 1]) {
    body.push({ ...orb(side * 0.155, 0.9, -0.03, 0.045, 0.11, 0.23, 0xe76f8c), rz: side * (twitch * 0.4) });
    // Beim Stehen zieht er manchmal ein Bein an.
    const tucked = side > 0 && pose.kind === "idle" && pose.i > 0;
    const swing = side * s;
    const up = Math.max(0, side * c) * 0.14;
    const knee: [number, number, number] = tucked ? [side * 0.07, 0.56, -0.17] : [side * 0.065, 0.45 + up, swing * 0.08 - 0.05];
    const foot: [number, number, number] = tucked ? [side * 0.07, 0.74, 0.03] : [side * 0.065, 0.02 + up, swing * 0.2];
    body.push(limb([side * 0.065, 0.76, 0], knee, 0.022, 0.017, leg), limb(knee, foot, 0.017, 0.016, leg), orb(knee[0], knee[1], knee[2], 0.028, 0.028, 0.028, leg));
    body.push(orb(foot[0], foot[1], foot[2] + 0.045, 0.045, 0.012, 0.065, leg));
  }
  // S-förmiger Hals in vier Gliedern
  const neck: [number, number, number][] = eat
    ? [[0, 0.94, 0.22], [0, 0.96, 0.44], [0, 0.66, 0.55], [0, 0.34, 0.54], [0, 0.17 + (pose.i - 1) * 0.04, 0.47]]
    : sleeping
      ? [[0, 0.96, 0.2], [0, 1.13, 0.22], [0.08, 1.15, 0.04], [0.15, 1.04, -0.03], [0.14, 0.99, -0.14]]
      : [[0, 0.94, 0.22], [0, 1.12, 0.36], [0, 1.28, 0.24], [turn * 0.05, 1.42, 0.18], [turn * 0.1, 1.5 + s * 0.02, 0.26]];
  for (let k = 0; k < neck.length - 1; k += 1) {
    body.push(limb(neck[k]!, neck[k + 1]!, 0.034, 0.04, pink), orb(neck[k + 1]![0], neck[k + 1]![1], neck[k + 1]![2], 0.036, 0.036, 0.036, pink));
  }
  const [hx, hy, hz] = neck[neck.length - 1]!;
  const dir = sleeping ? -1 : 1;
  body.push(orb(hx, hy, hz, 0.068, 0.065, 0.078, 0xf99bb0));
  body.push(limb([hx, hy - 0.01, hz + dir * 0.05], [hx, hy - 0.05, hz + dir * 0.13], 0.032, 0.022, 0xf8e8e0), cone(hx, hy - 0.095, hz + dir * 0.15, 0.022, 0.1, 0x2c2428, Math.PI - dir * 0.35));
  body.push(...eyePair(0.052, hy + 0.018, hz + dir * 0.04, 0.015, hx, closed));
  return { body, pattern: [orb(0, 1.02, -0.06, 0.11, 0.04, 0.17, 0xffffff)] };
}

function rabbit(pose: RigPose): SpecialParts {
  const { lift, s, turn, twitch, closed } = motion(pose);
  const fur = 0xdcc6a8;
  const up = lift * 0.11;
  const tx = turn * 0.035;
  const body: Part[] = [
    orb(0, 0.17 + up, -0.03, 0.135, 0.14, 0.17, fur),
    orb(0, 0.19 + up, 0.07, 0.11, 0.12, 0.12, fur),
    orb(0, 0.14 + up, 0.09, 0.08, 0.09, 0.09, 0xf6eee0),
    orb(tx, 0.32 + up, 0.15, 0.1, 0.095, 0.095, fur),
    orb(tx, 0.29 + up, 0.23, 0.062, 0.046, 0.04, 0xf6eee0),
    orb(tx, 0.31 + up, 0.268, 0.018, 0.013, 0.012, 0xd4808c),
    orb(0, 0.2 + up, -0.21, 0.062, 0.062, 0.062, 0xffffff),
    ...eyePair(0.062, 0.34 + up, 0.215, 0.019, tx, closed),
  ];
  for (const side of [-1, 1]) {
    const back = pose.kind === "sleep" ? 1.2 : lift * 0.55;
    const lean = -side * (0.16 + (side > 0 ? twitch * 0.5 : 0));
    const ear = { x: tx + side * 0.052, y: 0.47 + up - back * 0.06, z: 0.11 - back * 0.07 };
    body.push({ ...orb(ear.x, ear.y, ear.z, 0.032, 0.125, 0.022, fur), rx: -0.18 - back, rz: lean });
    body.push({ ...orb(ear.x, ear.y, ear.z + 0.018, 0.017, 0.09, 0.012, 0xeeb4b8), rx: -0.18 - back, rz: lean });
    body.push(orb(side * 0.09, 0.1 + up, -0.07, 0.055, 0.085, 0.09, fur), orb(side * 0.09, 0.028 + up * 0.5, -0.04 - s * 0.09, 0.038, 0.028, 0.095, fur));
    body.push(limb([side * 0.055, 0.17 + up, 0.12], [side * 0.055, 0.025 + up * 0.7, 0.16 + s * 0.08], 0.028, 0.022, fur), orb(side * 0.055, 0.025 + up * 0.7, 0.175 + s * 0.08, 0.027, 0.024, 0.038, 0xf6eee0));
  }
  return { body, pattern: [orb(0, 0.29 + up, -0.04, 0.09, 0.04, 0.11, 0xffffff), orb(tx, 0.4 + up, 0.15, 0.04, 0.025, 0.045, 0xffffff)] };
}

export const SPECIALS: Record<string, (pose: RigPose) => SpecialParts> = { penguin, monkey, kangaroo, seal, flamingo, rabbit };
