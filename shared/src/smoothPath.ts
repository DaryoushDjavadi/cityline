/** A smooth curve through points on the map (x, z, x, z, …), evenly sampled. */
export interface SmoothPath {
  length: number;
  /** Distance between two samples in metres. */
  step: number;
  loop: boolean;
  x: Float64Array;
  z: Float64Array;
  /** Heading in driving direction for rotation.y (0 = +z). */
  yaw: Float64Array;
  /** Where along the way each of the points lies. */
  marks: number[];
}

export interface PathPoint { x: number; z: number; yaw: number }

export function smoothPath(points: readonly number[], loop = false, wish = 2): SmoothPath {
  const n = points.length / 2;
  const at = (i: number, k: 0 | 1): number => points[(loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))) * 2 + k]!;
  const gap = (i: number): number => Math.sqrt(Math.max(1, Math.hypot(at(i + 1, 0) - at(i, 0), at(i + 1, 1) - at(i, 1))));
  const fine: number[][] = [[at(0, 0), at(0, 1), 0]];
  const marks = [0];
  const legs = n < 2 ? 0 : loop ? n : n - 1;
  for (let i = 0; i < legs; i += 1) {
    const [d0, d1, d2] = [gap(i - 1), gap(i), gap(i + 1)];
    const first = !loop && i === 0;
    const last = !loop && i === legs - 1;
    const bend = (k: 0 | 1, t: number): number => {
      const [a, b, c, d] = [at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k)];
      // Centripetal Catmull-Rom: no loops, however uneven the points are
      let m1 = first ? c - b : d1 * ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1);
      let m2 = last ? c - b : d1 * ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2);
      if (first) m1 = (3 * (c - b) - m2) / 2;
      if (last) m2 = (3 * (c - b) - m1) / 2;
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m2;
    };
    const parts = Math.max(6, Math.ceil((d1 * d1) / 1.5));
    for (let p = 1; p <= parts; p += 1) {
      const x = bend(0, p / parts);
      const z = bend(1, p / parts);
      const before = fine[fine.length - 1]!;
      fine.push([x, z, before[2]! + Math.hypot(x - before[0]!, z - before[1]!)]);
    }
    if (!last || !loop) marks.push(fine[fine.length - 1]![2]!);
  }
  if (loop) marks.length = n;
  const length = fine[fine.length - 1]![2]!;
  const steps = Math.max(1, Math.round(length / wish));
  const count = loop ? steps : steps + 1;
  const step = length / steps;
  const path: SmoothPath = { length, step, loop, x: new Float64Array(count), z: new Float64Array(count), yaw: new Float64Array(count), marks };
  for (let i = 0, k = 1; i < count; i += 1) {
    const s = Math.min(length, i * step);
    while (k < fine.length - 1 && fine[k]![2]! < s) k += 1;
    const a = fine[k - 1] ?? fine[0]!;
    const b = fine[k] ?? a;
    const t = (s - a[2]!) / Math.max(1e-6, b[2]! - a[2]!);
    path.x[i] = a[0]! + (b[0]! - a[0]!) * t;
    path.z[i] = a[1]! + (b[1]! - a[1]!) * t;
  }
  for (let i = 0; i < count; i += 1) {
    const a = loop ? (i + count - 1) % count : Math.max(0, i - 1);
    const b = loop ? (i + 1) % count : Math.min(count - 1, i + 1);
    path.yaw[i] = Math.atan2(path.x[b]! - path.x[a]!, path.z[b]! - path.z[a]!);
  }
  return path;
}

/** Sample before `s`, the one after it and how far between them. */
export function pathSpot(path: SmoothPath, s: number): { a: number; b: number; t: number } {
  const count = path.x.length;
  const at = (path.loop ? ((s % path.length) + path.length) % path.length : Math.max(0, Math.min(path.length, s))) / path.step;
  const a = Math.min(count - 1, Math.floor(at));
  return { a, b: path.loop ? (a + 1) % count : Math.min(count - 1, a + 1), t: at - a };
}

/** Place and heading at `s` metres. Past the ends of an open line it goes straight on. */
export function pathPoint(path: SmoothPath, s: number): PathPoint {
  const { a, b, t } = pathSpot(path, s);
  const turn = path.yaw[b]! - path.yaw[a]!;
  const yaw = path.yaw[a]! + Math.atan2(Math.sin(turn), Math.cos(turn)) * t;
  const past = path.loop ? 0 : s < 0 ? s : Math.max(0, s - path.length);
  return { x: path.x[a]! + (path.x[b]! - path.x[a]!) * t + Math.sin(yaw) * past, z: path.z[a]! + (path.z[b]! - path.z[a]!) * t + Math.cos(yaw) * past, yaw };
}

/** Nearest place on the line. */
export function pathNear(path: SmoothPath, x: number, z: number): { s: number; dist: number } {
  let best = Infinity;
  let at = 0;
  for (let i = 0; i < path.x.length; i += 1) {
    const d = (path.x[i]! - x) ** 2 + (path.z[i]! - z) ** 2;
    if (d < best) [best, at] = [d, i];
  }
  return { s: at * path.step, dist: Math.sqrt(best) };
}
