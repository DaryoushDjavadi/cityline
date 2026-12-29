/** Dolphin, humpback whale and manatee: smooth bodies out of rings, painted by corner. All look along +z, middle at the origin. */
import * as THREE from "three";
import { mergeShapes } from "./figureShapes.ts";

/** z, half width, half height, height of the middle. */
type Ring = readonly [z: number, w: number, h: number, y: number];
type Paint = (color: THREE.Color, z: number, up: number) => void;

function body(rings: readonly Ring[], paint: Paint, seg = 14, steps = 26): THREE.BufferGeometry {
  const curve = (pick: 1 | 2 | 3) => new THREE.CatmullRomCurve3(rings.map((r) => new THREE.Vector3(r[0], r[pick], 0)), false, "centripetal");
  const [cw, ch, cy] = [curve(1), curve(2), curve(3)];
  const at = new THREE.Vector3();
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const w = Math.max(0.0005, cw.getPoint(t, at).y);
    const z = at.x;
    const h = Math.max(0.0005, ch.getPoint(t, at).y);
    const y = cy.getPoint(t, at).y;
    for (let k = 0; k <= seg; k += 1) {
      const a = (k / seg) * Math.PI * 2;
      const up = Math.cos(a);
      position.push(Math.sin(a) * w, y + up * h, z);
      paint(c, z, up);
      colors.push(c.r, c.g, c.b);
      if (i === steps || k === seg) continue;
      const p = i * (seg + 1) + k;
      index.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  if (new THREE.Vector3().fromBufferAttribute(geo.getAttribute("normal"), seg + 1 + ((steps / 2) | 0) * (seg + 1)).y < 0) {
    index.reverse();
    geo.setIndex(index);
    geo.computeVertexNormals();
  }
  return geo;
}

/** A flat fin between a front and a back edge; `thick` at the root, thin at the tip. */
function fin(front: readonly THREE.Vector3[], back: readonly THREE.Vector3[], thick: number, side: THREE.Vector3, color: number, under = color): THREE.BufferGeometry {
  const a = new THREE.CatmullRomCurve3([...front]);
  const b = new THREE.CatmullRomCurve3([...back]);
  const n = 8;
  const position: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const top = new THREE.Color(color);
  const low = new THREE.Color(under);
  for (let i = 0; i <= n; i += 1) {
    const f = a.getPoint(i / n);
    const r = b.getPoint(i / n);
    const m = f.clone().lerp(r, 0.4);
    const t = thick * (1 - (i / n) * 0.85);
    for (const [p, col] of [[f, top], [m.clone().addScaledVector(side, t), top], [r, top], [m.clone().addScaledVector(side, -t), low]] as const) {
      position.push(p.x, p.y, p.z);
      colors.push(col.r, col.g, col.b);
    }
    if (i === n) continue;
    for (let k = 0; k < 4; k += 1) {
      const p = i * 4 + k;
      const q = i * 4 + ((k + 1) % 4);
      index.push(p, q, p + 4, q, q + 4, p + 4);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);
const SIDE = v(1, 0, 0);

function pair(make: (s: 1 | -1) => THREE.BufferGeometry): THREE.BufferGeometry[] {
  return [make(1), make(-1)];
}

function eyes(x: number, y: number, z: number, r: number): THREE.BufferGeometry[] {
  return pair((s) => {
    const geo = new THREE.SphereGeometry(r, 8, 6).translate(x * s, y, z);
    const colors = new Float32Array(geo.getAttribute("position").count * 3).fill(0.05);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geo;
  });
}

const mix = (() => {
  const other = new THREE.Color();
  return (c: THREE.Color, hex: number, k: number): THREE.Color => c.lerp(other.set(hex), Math.max(0, Math.min(1, k)));
})();
const soft = (a: number, b: number, x: number): number => (a < b ? THREE.MathUtils.smoothstep(x, a, b) : 1 - THREE.MathUtils.smoothstep(x, b, a));

/** 3.2 m */
export function dolphinModel(): THREE.BufferGeometry {
  const grey = 0x5d7387;
  const paint: Paint = (c, z, up) => {
    c.set(grey);
    mix(c, 0x47586b, soft(0.4, 0.95, up));
    mix(c, 0x9fb0bb, soft(0.25, -0.15, up) * soft(-1.3, -0.5, z));
    mix(c, 0xf1ece2, soft(-0.25, -0.65, up) * soft(-1.2, -0.6, z));
  };
  const back = 0x4c5e71;
  return mergeShapes([
    body([[-1.62, 0.035, 0.05, 0], [-1.35, 0.07, 0.11, 0.01], [-0.8, 0.19, 0.25, 0.02], [-0.1, 0.32, 0.37, 0.01], [0.5, 0.32, 0.35, 0], [0.95, 0.235, 0.255, 0.01], [1.17, 0.13, 0.14, -0.02], [1.24, 0.07, 0.06, -0.075], [1.5, 0.052, 0.042, -0.09], [1.58, 0.012, 0.012, -0.09]], paint, 14, 30),
    fin([v(0, 0.32, 0.18), v(0, 0.55, -0.08), v(0, 0.7, -0.36)], [v(0, 0.3, -0.34), v(0, 0.46, -0.3), v(0, 0.7, -0.4)], 0.035, SIDE, back),
    ...pair((s) => fin([v(0.02 * s, 0, -1.36), v(0.26 * s, 0, -1.5), v(0.5 * s, 0, -1.82)], [v(0.01 * s, 0, -1.66), v(0.2 * s, 0, -1.68), v(0.5 * s, 0, -1.86)], 0.025, UP, back)),
    ...pair((s) => fin([v(0.24 * s, -0.16, 0.62), v(0.46 * s, -0.3, 0.44), v(0.62 * s, -0.42, 0.14)], [v(0.24 * s, -0.18, 0.34), v(0.42 * s, -0.3, 0.2), v(0.62 * s, -0.42, 0.1)], 0.03, UP, back)),
    ...eyes(0.212, 0.03, 0.96, 0.028),
  ]);
}

/** 15 m humpback */
export function whaleModel(): THREE.BufferGeometry {
  const dark = 0x33424f;
  const paint: Paint = (c, z, up) => {
    c.set(dark);
    mix(c, 0x465867, soft(0.55, 1, up));
    // Pale throat with grooves
    const throat = soft(-0.12, -0.45, up) * soft(-1.5, 1.5, z);
    mix(c, 0xd8d5cc, throat);
    mix(c, 0x6f7c85, throat * (Math.abs(up * 9 - Math.round(up * 9)) < 0.22 ? 0.7 : 0));
  };
  const nubs = pair((s) => mergeShapes([0, 1, 2, 3].map((i) => {
    const geo = new THREE.SphereGeometry(0.1, 7, 5).translate((0.42 + (i % 2) * 0.2) * s, 0.55 - i * 0.05, 5.6 + i * 0.42);
    const count = geo.getAttribute("position").count;
    const col = new THREE.Color(0x55646f);
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Array.from({ length: count * 3 }, (_, k) => col.toArray()[k % 3]!)), 3));
    return geo;
  })));
  return mergeShapes([
    body([[-7.2, 0.12, 0.2, 0.05], [-6, 0.28, 0.42, 0.1], [-3.6, 0.85, 1.05, 0.1], [-0.6, 1.55, 1.62, 0], [2.4, 1.72, 1.6, -0.1], [4.6, 1.42, 1.22, -0.12], [6.2, 0.92, 0.72, -0.1], [7.2, 0.4, 0.3, -0.08], [7.6, 0.05, 0.05, -0.08]], paint, 20, 34),
    fin([v(0, 1.3, -2.2), v(0, 1.62, -2.7), v(0, 1.72, -3.2)], [v(0, 1.1, -3.6), v(0, 1.4, -3.4), v(0, 1.72, -3.3)], 0.13, SIDE, dark),
    ...pair((s) => fin([v(0.1 * s, 0.05, -6.4), v(1.3 * s, 0.05, -6.7), v(2.5 * s, 0.1, -7.9)], [v(0.05 * s, 0.05, -7.6), v(1.1 * s, 0.05, -7.8), v(2.5 * s, 0.1, -8.05)], 0.1, UP, dark, 0xe6e3da)),
    ...pair((s) => fin([v(1.3 * s, -0.65, 3.9), v(2.9 * s, -1.05, 2.9), v(4.3 * s, -1.5, 1.2)], [v(1.3 * s, -0.7, 2.7), v(2.7 * s, -1.05, 1.9), v(4.3 * s, -1.5, 0.95)], 0.13, UP, 0x4a5a67, 0xe6e3da)),
    ...nubs,
    ...eyes(1.23, -0.05, 4.9, 0.09),
  ]);
}

/** 3.4 m */
export function manateeModel(): THREE.BufferGeometry {
  const paint: Paint = (c, z, up) => {
    c.set(0x8d8478);
    mix(c, 0xa59a89, soft(0.3, 1, up));
    mix(c, 0x7c8a68, soft(0.72, 1, up) * soft(0.9, 0.2, z) * 0.6);
    mix(c, 0xb5a99b, soft(1.25, 1.65, z));
  };
  return mergeShapes([
    body([[-1.55, 0.2, 0.07, 0], [-1.1, 0.28, 0.2, 0.01], [-0.5, 0.52, 0.47, 0.02], [0.2, 0.62, 0.56, 0.02], [0.75, 0.48, 0.45, 0], [1.05, 0.31, 0.31, 0], [1.35, 0.29, 0.27, 0], [1.6, 0.24, 0.2, -0.05], [1.74, 0.1, 0.1, -0.08], [1.77, 0.01, 0.01, -0.08]], paint, 16, 26),
    // One round paddle for a tail
    ...pair((s) => fin([v(0, 0, -1.25), v(0.36 * s, 0, -1.45), v(0.47 * s, 0, -1.85), v(0.24 * s, 0, -2.2)], [v(0, 0, -1.6), v(0, 0, -1.85), v(0, 0, -2.08), v(0, 0, -2.24)], 0.05, UP, 0x8d8478)),
    ...pair((s) => fin([v(0.36 * s, -0.18, 0.86), v(0.62 * s, -0.36, 0.78), v(0.74 * s, -0.55, 0.56)], [v(0.36 * s, -0.22, 0.6), v(0.56 * s, -0.4, 0.52), v(0.72 * s, -0.56, 0.44)], 0.05, UP, 0x857b6e)),
    ...eyes(0.265, 0.09, 1.42, 0.024),
  ]);
}
