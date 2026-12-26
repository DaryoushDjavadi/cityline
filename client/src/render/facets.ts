/**
 * Kantige Low-Poly-Grundformen für Baumkronen, Felsen und Tannen.
 * Liefert nicht-indizierte Dreiecke (Position x,y,z), damit jede Fläche flach schattiert wird.
 */

function noise(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

const T = (1 + Math.sqrt(5)) / 2;
const ICO_VERTS: readonly (readonly [number, number, number])[] = [
  [-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0],
  [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T],
  [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1],
];
const ICO_FACES: readonly (readonly [number, number, number])[] = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];

type V = [number, number, number];

/** Unregelmäßiger Klumpen (80 Dreiecke) mit Halbachsen rx/ry/rz um den Ursprung. */
export function blobPositions(rx: number, ry: number, rz: number, seed: number, rough = 0.28): Float32Array {
  const unit = (v: readonly [number, number, number]): V => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  // Verschiebung hängt nur vom Eckpunkt ab, damit die Flächen dicht bleiben.
  const push = (v: V): V => {
    const k = 1 + (noise(Math.round(v[0] * 50) + seed, Math.round(v[1] * 50) * 7 + Math.round(v[2] * 50)) - 0.5) * 2 * rough;
    return [v[0] * rx * k, v[1] * ry * k, v[2] * rz * k];
  };
  const out: number[] = [];
  for (const face of ICO_FACES) {
    const [a, b, c] = face.map((i) => unit(ICO_VERTS[i]!)) as [V, V, V];
    const mid = (p: V, q: V): V => unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    for (const tri of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) {
      for (const p of tri) out.push(...push(p));
    }
  }
  return new Float32Array(out);
}

/** Gezackte Nadelbaum-Etage: Spitze bei +height/2, hängende Astspitzen bei -height/2. */
export function tierPositions(radius: number, height: number, seed: number, points = 8): Float32Array {
  const ring: V[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const angle = (i / (points * 2)) * Math.PI * 2;
    const tip = i % 2 === 0;
    const r = radius * (tip ? 0.95 + noise(seed, i) * 0.2 : 0.66);
    const y = -height / 2 + (tip ? -noise(i, seed) * height * 0.1 : height * 0.14);
    ring.push([Math.cos(angle) * r, y, Math.sin(angle) * r]);
  }
  const out: number[] = [];
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    out.push(0, height / 2, 0, ...b, ...a);
    out.push(0, -height / 2 + height * 0.2, 0, ...a, ...b);
  }
  return new Float32Array(out);
}

/** Helligkeit je Dreieck für den leichten Pixel-Look. */
export function facetShade(triangle: number, seed: number): number {
  return 0.9 + Math.floor(noise(triangle, seed) * 4) * 0.065;
}
