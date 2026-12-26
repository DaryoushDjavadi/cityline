import * as THREE from "three";
import { blobPositions, facetShade, tierPositions } from "./facets.ts";
import { farmModelKey, lumberModelKey, mineModelKey, ServiceKind, Zone } from "../../../shared/src/index.ts";
import { buildingVariants, variantKey } from "./buildingVariants.ts";

export interface BuiltModel {
  key: string;
  height: number;
  geometry: THREE.BufferGeometry;
}

type Shape = "box" | "cyl" | "cone" | "sphere" | "gable" | "blob" | "tier";

export interface Part {
  shape: Shape;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  color: number;
  rx?: number;
  ry?: number;
  rz?: number;
  /** Explicit night-window marker (sets vertex attribute aWindow = 1.0). */
  window?: boolean;
}

export const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({
  shape: "box",
  x,
  y,
  z,
  sx,
  sy,
  sz,
  color,
  ...rot,
});

function partGeometry(part: Part, detail = 1): THREE.BufferGeometry {
  let geometry: THREE.BufferGeometry;
  const seg = (n: number) => Math.round(n * detail);
  if (part.shape === "cyl") geometry = new THREE.CylinderGeometry(part.sx, part.sz, part.sy, seg(Math.max(part.sx, part.sz) < 0.15 ? 6 : 12));
  else if (part.shape === "cone") geometry = new THREE.ConeGeometry(part.sx, part.sy, seg(6));
  else if (part.shape === "sphere") {
    // Tiny spheres (eyes, hair tufts) don't need full tessellation: people are instanced by the hundred.
    const tiny = part.sx < 0.12;
    const small = part.sx < 0.3;
    geometry = new THREE.SphereGeometry(part.sx, seg(tiny ? 5 : small ? 8 : 10), seg(tiny ? 3 : small ? 6 : 7));
    if (part.sy !== part.sx || part.sz !== part.sx) geometry.scale(1, part.sy / part.sx, part.sz / part.sx);
  } else if (part.shape === "gable") {
    const hw = part.sx / 2;
    const h = part.sy;
    const hd = part.sz / 2;
    // Triangular prism extruded along X (base y=0, apex y=h at z=0, width along Z = sz)
    const pos = new Float32Array([
      // +X triangle end
      hw, 0, -hd,  hw, h, 0,  hw, 0, hd,
      // -X triangle end
      -hw, 0, hd,  -hw, h, 0,  -hw, 0, -hd,
      // +Z sloped face
      -hw, 0, hd,  hw, 0, hd,  hw, h, 0,
      -hw, 0, hd,  hw, h, 0,  -hw, h, 0,
      // -Z sloped face
      hw, 0, -hd,  -hw, 0, -hd,  -hw, h, 0,
      hw, 0, -hd,  -hw, h, 0,  hw, h, 0,
      // bottom
      -hw, 0, -hd,  hw, 0, -hd,  hw, 0, hd,
      -hw, 0, -hd,  hw, 0, hd,  -hw, 0, hd,
    ]);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.computeVertexNormals();
  } else if (part.shape === "blob" || part.shape === "tier") {
    const seed = Math.round((part.x * 13 + part.y * 29 + part.z * 47 + part.sx * 5) * 10);
    const positions = part.shape === "blob" ? blobPositions(part.sx, part.sy, part.sz, seed) : tierPositions(part.sx, part.sy, seed);
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
  } else geometry = new THREE.BoxGeometry(part.sx, part.sy, part.sz);
  if (part.rx || part.ry || part.rz) {
    geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(part.rx ?? 0, part.ry ?? 0, part.rz ?? 0)));
  }
  geometry.translate(part.x, part.y, part.z);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color(part.color);
  const faceted = part.shape === "blob" || part.shape === "tier";
  const shaded = new THREE.Color();
  for (let index = 0; index < count; index += 1) {
    if (faceted) shaded.copy(color).multiplyScalar(facetShade(Math.floor(index / 3), Math.round(part.x * 31 + part.y * 17))).toArray(colors, index * 3);
    else color.toArray(colors, index * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** Merge parts into one vertex-colored geometry; `detail` > 1 tessellates round parts finer (close-ups). */
export function compose(parts: Part[], detail = 1): THREE.BufferGeometry {
  const pieces = parts.map((part) => partGeometry(part, detail));
  let vertices = 0;
  let indices = 0;
  for (const piece of pieces) {
    vertices += piece.getAttribute("position").count;
    const index = piece.getIndex();
    indices += index ? index.count : piece.getAttribute("position").count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const color = new Float32Array(vertices * 3);
  const aWindow = new Float32Array(vertices);
  const index = new Uint32Array(indices);
  let vertex = 0;
  let cursor = 0;
  for (let pi = 0; pi < pieces.length; pi += 1) {
    const piece = pieces[pi]!;
    const part = parts[pi]!;
    const winVal = part.window === true || part.color === WIN ? 1 : 0;
    const positions = piece.getAttribute("position");
    const normals = piece.getAttribute("normal");
    const colors = piece.getAttribute("color");
    const base = vertex;
    for (let slot = 0; slot < positions.count; slot += 1) {
      position.set([positions.getX(slot), positions.getY(slot), positions.getZ(slot)], (vertex + slot) * 3);
      normal.set([normals.getX(slot), normals.getY(slot), normals.getZ(slot)], (vertex + slot) * 3);
      color.set([colors.getX(slot), colors.getY(slot), colors.getZ(slot)], (vertex + slot) * 3);
      aWindow[vertex + slot] = winVal;
    }
    vertex += positions.count;
    const pieceIndex = piece.getIndex();
    if (pieceIndex) {
      for (let slot = 0; slot < pieceIndex.count; slot += 1) index[cursor++] = pieceIndex.getX(slot) + base;
    } else {
      for (let slot = 0; slot < positions.count; slot += 1) index[cursor++] = base + slot;
    }
    piece.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aWindow", new THREE.BufferAttribute(aWindow, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

/**
 * Gable roof: two panels resting on the wall top (wallTop at ±half depth) with an eave overhang,
 * meeting exactly at the ridge (z = 0), plus a ridge cap that covers the seam.
 */
function pitch(color: number, opts: { width?: number; half?: number; wallTop?: number; eave?: number; angle?: number; x?: number; z?: number; ridgeColor?: number; gableColor?: number; gableWidth?: number } = {}): Part[] {
  const { width = 6.3, half = 2.35, wallTop = 3.05, eave = 0.45, angle = 0.55, x = 0, z = 0, ridgeColor = color, gableColor, gableWidth } = opts;
  const t = 0.26;
  const run = half + eave;
  const tan = Math.tan(angle);
  const cos = Math.cos(angle);
  // Extend each panel past the ridge by the thickness so the top edges meet without a gap.
  const len = run / cos + t * tan;
  const zc = run / 2 - (t * tan * cos) / 2;
  const yAt = (z: number) => wallTop + t / (2 * cos) + (half - z) * tan;
  const yc = yAt(zc);
  const ridge = yAt(0) + t / (2 * cos);
  const gw = gableWidth ?? Math.max(0.4, width - 0.56);
  const gh = half * tan + t / (2 * cos);
  const parts: Part[] = [
    box(x, yc, z - zc, width, t, len, color, { rx: -angle }),
    box(x, yc, z + zc, width, t, len, color, { rx: angle }),
    box(x, ridge, z, width + 0.05, 0.16, 0.36, ridgeColor),
  ];
  if (gableColor !== undefined) {
    parts.push({ shape: "gable", x, y: wallTop - 0.04, z, sx: gw, sy: gh + 0.04, sz: half * 2 - 0.04, color: gableColor });
  }
  return parts;
}

const WIN = 0x8ec8ea;

// ---------------------------------------------------------------- zoo habitats
// Footprint ±4.7 (cell 10). Inner safari track at ±3.9, animals wander inside ±3.2.

const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...rot });
const ball = (x: number, y: number, z: number, r: number, color: number, sy = r): Part => ({ shape: "sphere", x, y, z, sx: r, sy, sz: r, color });

/** Posts every `step` around the square edge at ±half plus `rails` horizontal rails. */
function fence(half: number, post: Part["shape"], postR: number, height: number, postColor: number, railColor: number, rails: number[], step = 1.55): Part[] {
  const parts: Part[] = [];
  const n = Math.round((half * 2) / step);
  for (let i = 0; i <= n; i += 1) {
    const t = -half + (i * half * 2) / n;
    for (const [x, z] of [[t, -half], [t, half], [-half, t], [half, t]] as const) {
      if (i === 0 && (z === half || x === half)) continue;
      if (post === "cyl") parts.push(cyl(x, height / 2, z, postR, height, postColor));
      else parts.push(box(x, height / 2, z, postR * 2, height, postR * 2, postColor));
    }
  }
  for (const y of rails) {
    parts.push(box(0, y, -half, half * 2, 0.12, 0.1, railColor), box(0, y, half, half * 2, 0.12, 0.1, railColor));
    parts.push(box(-half, y, 0, 0.1, 0.12, half * 2, railColor), box(half, y, 0, 0.1, 0.12, half * 2, railColor));
  }
  return parts;
}

function acacia(x: number, z: number, s: number): Part[] {
  return [
    cyl(x, 1.2 * s, z, 0.14 * s, 2.4 * s, 0x6e5238, { rz: 0.12 }),
    cyl(x + 0.25 * s, 2.5 * s, z, 1.35 * s, 0.32 * s, 0x86a24e),
    cyl(x + 0.1 * s, 2.75 * s, z + 0.1 * s, 0.95 * s, 0.24 * s, 0x95b058),
  ];
}

function conifer(x: number, z: number, s: number, color = 0x4f7e46): Part[] {
  return [
    cyl(x, 0.5 * s, z, 0.16 * s, 1 * s, 0x6a4a30),
    { shape: "cone", x, y: 1.6 * s, z, sx: 0.95 * s, sy: 1.7 * s, sz: 0.95 * s, color },
    { shape: "cone", x, y: 2.5 * s, z, sx: 0.7 * s, sy: 1.3 * s, sz: 0.7 * s, color: color + 0x060a06 },
  ];
}

/** Felsgruppe: drei unterschiedlich große, gedrehte Brocken. */
function rockPile(x: number, z: number, s: number, color: number, top = color): Part[] {
  return [
    box(x, 0.24 + 0.34 * s, z, 1.1 * s, 0.7 * s, 0.95 * s, color, { ry: 0.5, rz: 0.08 }),
    box(x + 0.6 * s, 0.24 + 0.2 * s, z + 0.35 * s, 0.7 * s, 0.4 * s, 0.6 * s, color, { ry: -0.6 }),
    box(x - 0.1 * s, 0.24 + 0.78 * s, z - 0.05 * s, 0.6 * s, 0.34 * s, 0.55 * s, top, { ry: 1.1, rz: -0.1 }),
  ];
}

/** Teich mit Uferrand, tiefer Mitte und Glanzstreifen. */
function pond(x: number, z: number, r: number, rim: number, water: number, deep: number): Part[] {
  const parts: Part[] = [cyl(x, 0.255, z, r + 0.22, 0.05, rim), cyl(x, 0.285, z, r, 0.04, water), cyl(x + r * 0.12, 0.308, z - r * 0.1, r * 0.58, 0.02, deep)];
  parts.push(box(x - r * 0.35, 0.325, z + r * 0.3, r * 0.55, 0.012, 0.09, 0xd8f0f8, { ry: 0.35 }), box(x + r * 0.3, 0.325, z + r * 0.05, r * 0.3, 0.012, 0.07, 0xd8f0f8, { ry: 0.35 }));
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    parts.push(ball(x + Math.cos(a) * (r + 0.14), 0.3, z + Math.sin(a) * (r + 0.14), 0.14 + (i % 3) * 0.05, i % 2 ? 0xa8a296 : 0x948e84, 0.1 + (i % 3) * 0.03));
  }
  return parts;
}

/** Grasbüschel, fest verteilt statt zufällig. */
function tufts(color: number, spots: readonly (readonly [number, number])[]): Part[] {
  return spots.flatMap(([x, z], i) => [-1, 0, 1].map((k) => box(x + k * 0.11, 0.38 + (k === 0 ? 0.07 : 0), z + ((i + k) % 2) * 0.07, 0.06, k === 0 ? 0.42 : 0.28, 0.06, color, { rz: -k * 0.3 })));
}

/** Offener Unterstand mit schrägem Dach und Heu. */
function shelter(x: number, z: number, post: number, roof: number): Part[] {
  return [
    ...[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([dx, dz]) => cyl(x + dx!, 0.9, z + dz!, 0.09, 1.35, post)),
    box(x, 1.68, z, 2.5, 0.16, 1.95, roof, { rx: 0.16 }),
    box(x, 1.8, z - 0.2, 2.2, 0.1, 0.5, roof, { rx: 0.16 }),
    box(x, 0.8, z - 0.75, 2.0, 0.9, 0.1, post),
    box(x - 0.3, 0.34, z - 0.25, 1.0, 0.18, 0.6, 0xe2c25e),
  ];
}

/** Infotafel vorn am Zaun. */
function infoSign(x: number, color: number): Part[] {
  return [
    cyl(x - 0.4, 0.55, 4.85, 0.05, 1.1, 0x6a4a30), cyl(x + 0.4, 0.55, 4.85, 0.05, 1.1, 0x6a4a30),
    box(x, 1.15, 4.87, 1.15, 0.7, 0.08, 0x6a4a30), box(x, 1.15, 4.92, 1.0, 0.56, 0.03, 0xf4ecd8),
    box(x - 0.22, 1.18, 4.945, 0.34, 0.3, 0.02, color), box(x + 0.2, 1.26, 4.945, 0.36, 0.05, 0.02, 0x4a4038), box(x + 0.2, 1.14, 4.945, 0.36, 0.05, 0.02, 0x4a4038), box(x + 0.14, 1.02, 4.945, 0.24, 0.05, 0.02, 0x4a4038),
  ];
}

function habitatParts(type: "savanne" | "wald" | "wasser" | "polar" | "wiese"): Part[] {
  if (type === "savanne") {
    return [
      box(0, 0.12, 0, 9.4, 0.24, 9.4, 0xd9bc72),
      cyl(-1.2, 0.245, 1.4, 2.1, 0.02, 0xc9a45e), cyl(1.8, 0.25, -1.0, 1.5, 0.02, 0xbfae5a), cyl(-2.0, 0.255, -0.6, 1.1, 0.02, 0xe4cc88),
      ...acacia(-2.9, -2.8, 1.15),
      ...acacia(3.0, 2.6, 0.85),
      ...rockPile(2.7, -2.9, 1.3, 0xb09878, 0xc2aa88),
      ...pond(0.4, -1.9, 1.0, 0xa8884c, 0x6aa4c4, 0x52889e),
      ...shelter(-2.9, 2.9, 0x8a6a44, 0xc8a450),
      cyl(1.0, 0.42, 2.4, 0.19, 1.8, 0x8a6a48, { rz: Math.PI / 2, ry: -0.4 }),
      ...tufts(0xcab254, [[-0.4, 0.3], [2.2, 0.8], [-3.6, 0.4], [3.6, -0.6], [0.8, 3.7], [-1.6, -3.6], [1.5, -3.6], [3.7, 1.0]]),
      ...fence(4.6, "cyl", 0.1, 1.2, 0x8a6a44, 0xa07c50, [0.55, 1.0]),
      ...infoSign(1.8, 0xd89a3a),
    ];
  }
  if (type === "wald") {
    return [
      box(0, 0.12, 0, 9.4, 0.24, 9.4, 0x5f8c4c),
      cyl(0.6, 0.245, 0.8, 2.3, 0.02, 0x6e9a56), cyl(-1.6, 0.25, -0.8, 1.2, 0.02, 0x7a6440),
      ...conifer(-3.2, -3.0, 1.2),
      ...conifer(-1.7, -3.5, 0.8, 0x3f6c3c),
      ...conifer(3.1, -2.9, 1.0, 0x587f44),
      ...conifer(-3.2, 2.9, 0.9, 0x4a7640),
      ...rockPile(2.6, -0.9, 1.0, 0x8a8a80, 0x6a9a50),
      ...pond(2.2, 2.4, 0.95, 0x6a5a3c, 0x4a94a8, 0x367688),
      // Liegender Stamm, Kletterstamm und Baumstumpf
      cyl(-0.8, 0.46, -0.4, 0.24, 2.2, 0x7a5638, { rz: Math.PI / 2, ry: 0.5 }),
      cyl(-2.4, 0.95, 0.6, 0.16, 1.6, 0x6a4a30, { rz: 0.5 }), cyl(-1.75, 1.6, 0.6, 0.12, 1.3, 0x7a5638, { rz: Math.PI / 2 }),
      cyl(0.6, 0.45, -2.6, 0.34, 0.45, 0x6a4a30), cyl(0.6, 0.69, -2.6, 0.3, 0.04, 0xc8a878),
      ...[[-1.2, 2.2], [-1.0, 2.4], [1.3, -3.4]].flatMap(([mx, mz]) => [cyl(mx!, 0.34, mz!, 0.04, 0.2, 0xf4ecd8), ball(mx!, 0.46, mz!, 0.11, 0xc84a3a, 0.07)]),
      ...tufts(0x4a7a3a, [[-3.6, -0.6], [3.6, 0.6], [0.2, 3.6], [-0.6, 1.4], [1.6, -1.8], [-3.4, 1.4], [3.5, -1.9]]),
      ...fence(4.6, "cyl", 0.17, 2.1, 0x6a4a30, 0x5a3e28, [1.0, 1.8], 0.75),
      ...infoSign(1.8, 0x4a7640),
    ];
  }
  if (type === "wasser") {
    return [
      box(0, 0.12, 0, 9.4, 0.24, 9.4, 0x86ae68),
      box(0.1, 0.25, 0.1, 7.2, 0.04, 6.6, 0xe4d2a0, { ry: 0.06 }),
      ...pond(0.2, 0.1, 2.7, 0xcfb884, 0x4aa8cc, 0x2f88b4),
      ...rockPile(-2.9, -2.8, 1.25, 0x9a968c, 0xbab6aa),
      box(-1.7, 0.56, -2.0, 0.6, 0.06, 1.5, 0x8aa0a8, { rx: 0.3, ry: 0.7 }),
      // Holzsteg, Seerosen, Schilf
      box(2.9, 0.4, -1.4, 1.9, 0.1, 0.9, 0x9a7650), box(2.2, 0.3, -1.4, 0.12, 0.25, 0.8, 0x7a5638), box(3.6, 0.3, -1.4, 0.12, 0.25, 0.8, 0x7a5638),
      ...[[-1.1, 1.3], [-0.6, 1.8], [1.5, -0.7]].flatMap(([lx, lz]) => [cyl(lx!, 0.34, lz!, 0.24, 0.02, 0x5c9a48), ball(lx! + 0.06, 0.38, lz!, 0.07, 0xf4a8c0, 0.05)]),
      ...tufts(0x6e9a40, [[2.8, 2.3], [3.1, 2.0], [2.5, 2.7], [-3.1, 1.9], [-3.3, 1.5], [1.0, -3.2], [1.4, -3.1]]),
      ...[[2.95, 2.15], [2.65, 2.55], [-3.2, 1.7]].flatMap(([rx, rz]) => [cyl(rx!, 0.75, rz!, 0.03, 1.0, 0x7aa84a), cyl(rx!, 1.25, rz!, 0.07, 0.28, 0x6a4a30)]),
      ...fence(4.6, "box", 0.09, 1.1, 0xd8d2c6, 0x9fd0e2, [0.35, 0.6, 0.85], 2.3),
      ...infoSign(1.8, 0x3a9ad0),
    ];
  }
  if (type === "polar") {
    return [
      box(0, 0.12, 0, 9.4, 0.24, 9.4, 0xe8eff4),
      cyl(1.6, 0.245, 1.6, 1.7, 0.02, 0xf8fcff), cyl(-2.4, 0.25, 0.2, 1.2, 0.02, 0xdce8f0),
      ...pond(-0.6, 0.8, 2.0, 0xc8e0ee, 0x3d8cba, 0x2a6c96),
      box(-0.3, 0.34, 0.4, 1.3, 0.14, 1.0, 0xf6fbff, { ry: 0.4 }), box(-1.4, 0.33, 1.6, 0.6, 0.12, 0.5, 0xe8f4fc, { ry: -0.5 }),
      // Eisberg in Stufen und Höhle
      box(2.4, 0.8, -2.4, 2.4, 1.15, 2.0, 0xd4e8f4, { ry: 0.3 }),
      box(2.7, 1.6, -2.6, 1.5, 0.55, 1.2, 0xe6f2fa, { ry: 0.55 }),
      box(2.85, 2.1, -2.7, 0.7, 0.5, 0.6, 0xffffff, { ry: 0.9, rz: 0.2 }),
      box(1.95, 0.62, -1.35, 0.85, 0.75, 0.1, 0x4a6c84, { ry: 0.3 }),
      box(-2.8, 0.65, -2.8, 1.8, 0.85, 1.4, 0xcfe4f0, { ry: -0.4 }), box(-2.9, 1.25, -2.9, 1.0, 0.4, 0.8, 0xf2faff, { ry: -0.2 }),
      ...rockPile(2.5, 2.7, 0.8, 0x8a949c, 0xf6fbff),
      ...[[-3.4, 2.6, 1.3], [-3.0, 3.1, 0.85], [0.6, -3.6, 1.0]].map(([ix, iz, ih]) => ({ shape: "cone" as const, x: ix!, y: 0.24 + ih! / 2, z: iz!, sx: 0.3, sy: ih!, sz: 0.3, color: 0xbfe0f4 })),
      ...fence(4.6, "box", 0.11, 1.3, 0xbcc4cc, 0x5c9ac4, [1.2]),
      box(0, 0.45, -4.6, 9.2, 0.5, 0.14, 0xc8ced4),
      box(0, 0.45, 4.6, 9.2, 0.5, 0.14, 0xc8ced4),
      box(-4.6, 0.45, 0, 0.14, 0.5, 9.2, 0xc8ced4),
      box(4.6, 0.45, 0, 0.14, 0.5, 9.2, 0xc8ced4),
      ...infoSign(1.8, 0x5c9ac4),
    ];
  }
  const flowers: Part[] = [];
  const tones = [0xf4d04a, 0xf28aa8, 0xffffff, 0xb59ae4];
  for (let i = 0; i < 22; i += 1) flowers.push(ball(-3.6 + ((i * 2.7) % 7.2), 0.3, -3.4 + ((i * 1.9) % 6.8), 0.1, tones[i % 4], 0.07));
  return [
    box(0, 0.12, 0, 9.4, 0.24, 9.4, 0x8cc26a),
    cyl(0.8, 0.245, 0.4, 2.2, 0.02, 0x9cce74), box(0, 0.26, 3.2, 1.4, 0.04, 2.6, 0xd8c09a),
    ...flowers,
    // Scheune
    box(-2.6, 1.0, -2.6, 2.6, 1.6, 2.0, 0xc84a3a),
    box(-2.6, 0.95, -1.58, 0.9, 1.3, 0.06, 0xf4efe4), box(-2.6, 0.95, -1.54, 0.08, 1.5, 0.04, 0xc84a3a, { rz: 0.6 }), box(-2.6, 0.95, -1.54, 0.08, 1.5, 0.04, 0xc84a3a, { rz: -0.6 }),
    ...pitch(0x7a4632, { x: -2.6, z: -2.6, width: 2.9, half: 1.0, wallTop: 1.8, eave: 0.22, angle: 0.6, gableColor: 0xc84a3a, gableWidth: 2.58 }),
    ...acacia(3.0, 2.8, 0.75),
    cyl(2.3, 0.75, -2.8, 0.55, 0.65, 0xe2c25e, { rz: Math.PI / 2 }),
    cyl(3.0, 0.72, -2.0, 0.5, 0.6, 0xd8b852, { rz: Math.PI / 2 }),
    // Futtertrog, Tränke, Holzrampe zum Klettern
    box(1.8, 0.45, 1.6, 1.6, 0.4, 0.5, 0x9a7650), box(1.8, 0.68, 1.6, 1.4, 0.08, 0.36, 0x7aa84a),
    box(-2.9, 0.42, 1.4, 0.7, 0.36, 1.3, 0x8a8e94), box(-2.9, 0.61, 1.4, 0.56, 0.04, 1.15, 0x6cc0dc),
    box(0.4, 0.7, -2.7, 1.2, 0.12, 1.0, 0xa07c50), box(1.45, 0.48, -2.7, 1.1, 0.1, 0.6, 0xb08c5c, { rz: -0.42 }),
    cyl(0.0, 0.45, -3.0, 0.08, 0.45, 0x7a5638), cyl(0.8, 0.45, -3.0, 0.08, 0.45, 0x7a5638), cyl(0.0, 0.45, -2.4, 0.08, 0.45, 0x7a5638), cyl(0.8, 0.45, -2.4, 0.08, 0.45, 0x7a5638),
    ...tufts(0x6aa850, [[-3.6, -0.4], [3.6, 0.2], [-1.2, 3.6], [1.6, 3.7], [-0.6, -1.2]]),
    ...fence(4.6, "box", 0.07, 0.8, 0xf6f2e8, 0xf6f2e8, [0.35, 0.62], 0.75),
    ...infoSign(1.8, 0x8cc26a),
  ];
}

const SIGN_FONT: Record<string, string[]> = {
  E: ["11111", "1....", "1111.", "1....", "11111"],
  R: ["1111.", "1...1", "1111.", "1..1.", "1...1"],
  L: ["1....", "1....", "1....", "1....", "11111"],
  B: ["1111.", "1...1", "1111.", "1...1", "1111."],
  N: ["1...1", "11..1", "1.1.1", "1..11", "1...1"],
  I: ["11111", "..1..", "..1..", "..1..", "11111"],
  S: [".1111", "1....", ".111.", "....1", "1111."],
  P: ["1111.", "1...1", "1111.", "1....", "1...."],
  A: [".111.", "1...1", "11111", "1...1", "1...1"],
  K: ["1..1.", "1.1..", "11...", "1.1..", "1..1."],
};

/** Blocky sign letters on the +z face (centered at x = cx, top row at y = top). */
function signText(text: string, cx: number, top: number, z: number, cell: number, color: number): Part[] {
  const out: Part[] = [];
  const width = text.length * 6 - 1;
  let x0 = cx - (width * cell) / 2;
  for (const letter of text) {
    const rows = SIGN_FONT[letter];
    if (rows) {
      rows.forEach((row, ry) => {
        let start = -1;
        for (let k = 0; k <= row.length; k += 1) {
          const on = k < row.length && row[k] === "1";
          if (on && start < 0) start = k;
          if (!on && start >= 0) {
            out.push(box(x0 + ((start + k) / 2) * cell, top - (ry + 0.5) * cell, z, (k - start) * cell, cell * 0.94, 0.22, color));
            start = -1;
          }
        }
      });
    }
    x0 += 6 * cell;
  }
  return out;
}

/** Warm "bulb" colour: the night shader turns window-blue parts into glowing lamps (no real lights). */
const LAMP = 0x8ec8ea;
const PALETTE = [0xe24a32, 0xf0b43c, 0x3a9ad0, 0x58b84a, 0xd05aa8, 0xf08a2a];

/** Ferris wheel in the xy plane at (cx, cz): double rim, spokes, gondolas, rim bulbs and A-frame legs. */
function bigWheel(cx: number, cz: number, r: number, hubY: number): Part[] {
  const parts: Part[] = [];
  const segs = 24;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const len = 2 * r * Math.sin(Math.PI / segs) + 0.12;
    for (const dz of [-0.85, 0.85]) parts.push(box(cx + Math.cos(a) * r, hubY + Math.sin(a) * r, cz + dz, len, 0.2, 0.16, 0xf4f0e6, { rz: a + Math.PI / 2 }));
    parts.push(box(cx + Math.cos(a) * r, hubY + Math.sin(a) * r, cz, 0.14, 0.14, 1.7, 0xdcd4c4));
    parts.push(ball(cx + Math.cos(a) * (r + 0.28), hubY + Math.sin(a) * (r + 0.28), cz + 0.9, 0.17, LAMP));
    parts.push(ball(cx + Math.cos(a) * (r + 0.28), hubY + Math.sin(a) * (r + 0.28), cz - 0.9, 0.17, LAMP));
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI;
    for (const dz of [-0.55, 0.55]) parts.push(box(cx, hubY, cz + dz, r * 2, 0.11, 0.1, 0xe4dccc, { rz: a }));
  }
  parts.push(cyl(cx, hubY, cz, 0.55, 2.2, 0xe0a040, { rx: Math.PI / 2 }), ball(cx, hubY, cz + 1.2, 0.5, 0xf4efe4));
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    const gx = cx + Math.cos(a) * r;
    const gy = hubY + Math.sin(a) * r;
    const color = PALETTE[i % PALETTE.length];
    parts.push(box(gx, gy - 0.95, cz, 1.25, 0.12, 1.4, 0xf4efe4), box(gx, gy - 1.5, cz, 1.2, 0.85, 1.3, color), box(gx, gy - 1.05, cz + 0.68, 1.0, 0.34, 0.05, LAMP), box(gx, gy - 0.5, cz, 0.08, 0.9, 0.08, 0x5a4030));
  }
  const legLen = Math.hypot(r * 0.55, hubY);
  for (const dz of [-1.3, 1.3]) {
    for (const sx of [-1, 1]) {
      parts.push(box(cx + (sx * r * 0.55) / 2, hubY / 2, cz + dz, 0.34, legLen, 0.34, 0xb0443a, { rz: Math.atan2(r * 0.55, hubY) * -sx }));
    }
    parts.push(box(cx, 0.55, cz + dz, r * 1.2, 0.34, 0.34, 0xb0443a));
  }
  parts.push(box(cx, 0.35, cz + 3.3, r * 1.0, 0.1, 2.2, 0xe4d2a8), box(cx + r * 0.62, 1.0, cz + 3.4, 1.9, 1.9, 1.7, 0xf2e6cc), box(cx + r * 0.62, 2.1, cz + 3.4, 2.3, 0.3, 2.1, 0xe24a32), box(cx + r * 0.62, 1.2, cz + 4.27, 1.0, 0.7, 0.05, LAMP));
  return parts;
}

/** Roller coaster along x at depth z: lift hill with a train, a drop, a run-out and a loop. */
function bigCoaster(z: number, x0: number, x1: number): Part[] {
  const parts: Part[] = [];
  const blue = 0x2e6fd0;
  const peakX = x0 + 4.5;
  const dropX = peakX + 3.6;
  const hill = (x: number): number => {
    if (x < peakX) return 1.2 + ((x - x0) / (peakX - x0)) ** 1.5 * 10.6;
    if (x < dropX) return 11.8 - ((x - peakX) / (dropX - peakX)) ** 0.75 * 10.6;
    return 1.2;
  };
  const loopR = 3.1;
  const loopX = x1 - loopR - 0.2;
  const step = 0.7;
  for (let x = x0; x < loopX - loopR; x += step) {
    const y0 = hill(x);
    const y1 = hill(Math.min(x + step, loopX - loopR));
    const len = Math.hypot(step, y1 - y0) + 0.05;
    const ang = Math.atan2(y1 - y0, step);
    const mx = x + step / 2;
    const my = (y0 + y1) / 2;
    for (const dz of [-0.55, 0.55]) parts.push(box(mx, my + 0.22, z + dz, len, 0.17, 0.14, blue, { rz: ang }));
    parts.push(box(mx, my, z, len, 0.14, 1.1, 0xe8e0d0, { rz: ang }));
  }
  for (let x = x0 + 0.8; x < loopX - loopR; x += 1.9) {
    const y = hill(x);
    if (y > 1.8) parts.push(box(x, y / 2, z, 0.28, y, 0.28, 0xdcd0b4), box(x, y * 0.55, z, 0.18, 0.18, 1.3, 0xdcd0b4));
  }
  const ly = loopR + 1.0;
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * Math.PI * 2 - Math.PI / 2;
    const len = 2 * loopR * Math.sin(Math.PI / 28) + 0.08;
    const px = loopX + Math.cos(a) * loopR;
    const py = ly + Math.sin(a) * loopR;
    // the loop is slightly offset in depth so entry and exit pass each other
    const dzo = (i / 28 - 0.5) * 0.9;
    for (const dz of [-0.55, 0.55]) parts.push(box(px, py, z + dz + dzo, len, 0.17, 0.14, blue, { rz: a + Math.PI / 2 }));
    parts.push(box(px, py, z + dzo, len, 0.14, 1.1, 0xe8e0d0, { rz: a + Math.PI / 2 }));
    if (i % 5 === 0) parts.push(ball(px, py + 0.35, z + dzo, 0.2, LAMP));
  }
  parts.push(box(loopX - loopR * 0.45, 0.6, z, 0.3, 1.2, 0.3, 0xdcd0b4), box(loopX + loopR * 0.45, 0.6, z, 0.3, 1.2, 0.3, 0xdcd0b4), box(loopX, 0.9, z, 0.5, 1.8, 0.5, 0xdcd0b4));
  // train near the top of the lift and a second one in the run-out
  for (let k = 0; k < 4; k += 1) {
    const x = peakX - 0.9 - k * 1.05;
    parts.push(box(x, hill(x) + 0.75, z, 0.95, 0.55, 1.15, k === 0 ? 0xe24a32 : PALETTE[k], { rz: Math.atan2(hill(x + 0.1) - hill(x), 0.1) }));
  }
  for (let k = 0; k < 3; k += 1) {
    const x = dropX - 1.2 - k * 1.05;
    parts.push(box(x, hill(x) + 0.75, z, 0.95, 0.55, 1.15, k === 0 ? 0xf0b43c : 0x3a9ad0, { rz: Math.atan2(hill(x + 0.1) - hill(x), 0.1) }));
  }
  // station with a striped roof at the foot of the lift
  parts.push(box(x0 - 2.0, 1.1, z, 3.6, 2.2, 3.0, 0xf2e6cc), box(x0 - 2.0, 2.45, z, 4.0, 0.4, 3.4, 0xe24a32), box(x0 - 2.0, 1.2, z + 1.52, 1.8, 0.8, 0.06, LAMP));
  return parts;
}

/** Striped circus tent with ribbed roof, pennant and glowing entrance. */
function bigTent(x: number, z: number, r: number, a: number, b: number, face = 0): Part[] {
  const wall = r * 0.95;
  const parts: Part[] = [cyl(x, wall * 0.55, z, r, wall * 1.1, a)];
  const ribs = 10;
  for (let i = 0; i < ribs; i += 1) {
    const ang = (i / ribs) * Math.PI * 2;
    parts.push(box(x + Math.cos(ang) * r * 0.99, wall * 0.55, z + Math.sin(ang) * r * 0.99, 0.1, wall * 1.1, r * 0.34, i % 2 === 0 ? b : a, { ry: -ang }));
  }
  const roofH = r * 1.45;
  const roofBase = wall * 1.1;
  parts.push({ shape: "cone", x, y: roofBase + roofH * 0.5, z, sx: r * 1.12, sy: roofH, sz: r * 1.12, color: a });
  const slope = Math.atan2(roofH, r * 1.05);
  const slant = Math.hypot(roofH, r * 1.05);
  for (let i = 0; i < ribs; i += 2) {
    const ang = ((i + 0.5) / ribs) * Math.PI * 2;
    parts.push(box(x + Math.cos(ang) * r * 0.52, roofBase + roofH * 0.5 + 0.05, z + Math.sin(ang) * r * 0.52, slant * 0.97, 0.1, r * 0.3, b, { ry: -ang, rz: -slope }));
  }
  parts.push(cyl(x, roofBase + roofH + 0.7, z, 0.07, 1.8, 0x5a4030), box(x + 0.5, roofBase + roofH + 1.35, z, 1.0, 0.5, 0.06, 0xe24a32), ball(x, roofBase + roofH + 0.1, z, 0.3, LAMP));
  const fx = Math.sin(face);
  const fz = Math.cos(face);
  parts.push(box(x + fx * (r + 0.02), wall * 0.45, z + fz * (r + 0.02), r * 0.55, wall * 0.9, 0.12, LAMP, { ry: face }));
  return parts;
}

function person(x: number, z: number, shirt: number): Part[] {
  return [cyl(x, 0.55, z, 0.26, 0.9, shirt), ball(x, 1.22, z, 0.23, 0xf0cfa8, 0.23), cyl(x, 0.17, z, 0.2, 0.34, 0x4a4a58)];
}

function lampPost(x: number, z: number): Part[] {
  const iron = 0x273b32;
  return [
    // Stepped cast-iron plinth & fluted post
    cyl(x, 0.22, z, 0.2, 0.44, iron),
    cyl(x, 0.52, z, 0.14, 0.22, iron),
    cyl(x, 1.75, z, 0.085, 2.35, iron),
    // Ornamental cross-bar & lantern collar
    box(x, 2.86, z, 0.48, 0.07, 0.07, 0x3a4d44),
    cyl(x, 2.94, z, 0.18, 0.1, iron),
    // Warm glowing glass lantern globe
    ball(x, 3.22, z, 0.29, LAMP),
    // Tapered Parkschild lantern hood & brass finial
    { shape: "cone", x, y: 3.56, z, sx: 0.38, sy: 0.28, sz: 0.38, color: iron },
    ball(x, 3.74, z, 0.07, 0xe2b15a),
  ];
}

/** Unit-height Parkschild street lantern post for CityRenderer's instanced street lamps (scaled by height ~4.2). */
export function buildStreetLampPoleGeometry(): THREE.BufferGeometry {
  const iron = 0x273b32;
  return compose([
    // Stepped cast-iron base (y from -0.5 to +0.5 in local unit space, centered at 0)
    { shape: "cyl", x: 0, y: -0.44, z: 0, sx: 0.24, sy: 0.12, sz: 0.28, color: iron },
    { shape: "cyl", x: 0, y: -0.34, z: 0, sx: 0.17, sy: 0.1, sz: 0.22, color: iron },
    // Slender tapered post
    { shape: "cyl", x: 0, y: 0.06, z: 0, sx: 0.095, sy: 0.78, sz: 0.13, color: iron },
    // Decorative cross-bar near top
    box(0, 0.4, 0, 0.62, 0.025, 0.08, 0x3d5247),
    // Lantern cradle & finial cap (sits just above the glowing bulb placed at crest + 4.35)
    { shape: "cyl", x: 0, y: 0.47, z: 0, sx: 0.24, sy: 0.04, sz: 0.16, color: iron },
    { shape: "cone", x: 0, y: 0.6, z: 0, sx: 0.44, sy: 0.09, sz: 0.44, color: iron },
    { shape: "sphere", x: 0, y: 0.655, z: 0, sx: 0.09, sy: 0.03, sz: 0.09, color: 0xe2b15a },
  ]);
}

function round(x: number, z: number, s: number, color = 0x5c9a48): Part[] {
  return [cyl(x, 0.9 * s, z, 0.2 * s, 1.8 * s, 0x6a4a30), ball(x, 2.5 * s, z, 1.35 * s, color, 1.3 * s), ball(x + 0.5 * s, 3.1 * s, z - 0.3 * s, 0.9 * s, color + 0x0a120a, 0.9 * s)];
}

/** Erlebnispark in the city: a 3×3-cell lot (front, the +z side, faces the road). */
function tierparkParts(): Part[] {
  const path = 0xdcc49a;
  const half = 14.4;
  const parts: Part[] = [
    box(0, 0.15, 0, 29.4, 0.3, 29.4, 0x86b45e),
    // entrance lane, plaza, side paths
    box(0, 0.33, 8.4, 4.6, 0.06, 12.4, path),
    box(0, 0.33, -1.4, 17, 0.06, 7.2, path),
    box(-9.2, 0.33, 2.4, 3.0, 0.06, 7.0, path),
    box(9.2, 0.33, 2.4, 3.0, 0.06, 7.0, path),
    box(-8.2, 0.33, -7.4, 3.0, 0.06, 6.0, path),
    box(3.4, 0.33, -8.0, 14, 0.06, 2.6, path),
    cyl(0, 0.38, -1.4, 4.6, 0.1, 0xe8d6b0),
    // fountain on the plaza
    cyl(0, 0.6, -1.4, 1.9, 0.5, 0xb8b0a0), cyl(0, 0.78, -1.4, 1.55, 0.3, 0x5ab4e0), cyl(0, 1.5, -1.4, 0.22, 1.5, 0xd8d0c0), ball(0, 2.4, -1.4, 0.45, LAMP),
    // entrance forecourt mosaic compass rose & stone curb border
    cyl(0, 0.37, 11.4, 2.3, 0.08, 0xe9d8b4),
    cyl(0, 0.39, 11.4, 1.45, 0.08, 0x265446),
    cyl(0, 0.41, 11.4, 0.65, 0.08, 0xdca542),
    // flower beds beside the lane with warm stone curbs
    box(-3.6, 0.46, 9.4, 2.0, 0.34, 7.6, 0xb6a892), box(3.6, 0.46, 9.4, 2.0, 0.34, 7.6, 0xb6a892),
    box(-3.6, 0.56, 9.4, 1.72, 0.32, 7.2, 0x6a8a46), box(3.6, 0.56, 9.4, 1.72, 0.32, 7.2, 0x6a8a46),
    // manicured topiary accents & wooden benches along the entrance promenade
    cyl(-3.6, 1.05, 5.9, 0.44, 0.85, 0x3b6e3c), ball(-3.6, 1.65, 5.9, 0.48, 0x4b8449, 0.3),
    cyl(3.6, 1.05, 5.9, 0.44, 0.85, 0x3b6e3c), ball(3.6, 1.65, 5.9, 0.48, 0x4b8449, 0.3),
    box(-2.45, 0.58, 7.6, 0.55, 0.24, 1.5, 0x8a5a34), box(-2.65, 0.82, 7.6, 0.14, 0.44, 1.5, 0x764a28),
    box(2.45, 0.58, 7.6, 0.55, 0.24, 1.5, 0x8a5a34), box(2.65, 0.82, 7.6, 0.14, 0.44, 1.5, 0x764a28),
  ];
  for (let k = 0; k < 8; k += 1) {
    parts.push(ball(-3.6, 0.9, 6.4 + k * 0.9, 0.34, PALETTE[k % 6], 0.3), ball(3.6, 0.9, 6.6 + k * 0.9, 0.34, PALETTE[(k + 3) % 6], 0.3));
  }
  parts.push(
    ...coasterBack(),
    ...bigWheel(-7.4, -4.2, 6.2, 7.6),
    ...bigTent(9.8, 3.6, 2.9, 0xe24a32, 0xf6f0e0, -0.5),
    ...bigTent(-10.6, 5.6, 2.4, 0xf0b43c, 0x58a8d8, 0.55),
    ...bigTent(6.2, -4.2, 2.2, 0x58b84a, 0xf6f0e0, -0.3),
  );
  // snack kiosks on the plaza
  for (const [kx, kz, c] of [[-6.4, -0.6, 0xe24a32], [6.2, 1.1, 0x3a9ad0]] as const) {
    parts.push(box(kx, 0.9, kz, 2.4, 1.6, 1.8, 0xf2e6cc), box(kx, 2.0, kz, 2.9, 0.3, 2.3, c), box(kx, 1.2, kz + 0.93, 1.5, 0.7, 0.05, LAMP), ball(kx + 1.0, 2.5, kz, 0.28, PALETTE[(kz | 0) & 3]));
  }
  // gate: Studio Parkschild grand archway with stone plinths, curved arch rib, warm bulbs, pennants & ticket booths
  parts.push(
    // stepped stone & brick pillar plinths with brass collars
    box(-5.7, 0.45, 13.6, 2.1, 0.9, 2.1, 0x9a8c7a), box(5.7, 0.45, 13.6, 2.1, 0.9, 2.1, 0x9a8c7a),
    box(-5.7, 1.05, 13.6, 1.75, 0.35, 1.75, 0xb8664a), box(5.7, 1.05, 13.6, 1.75, 0.35, 1.75, 0xb8664a),
    cyl(-5.7, 4.9, 13.6, 0.62, 8.2, 0x7a4e2e), cyl(5.7, 4.9, 13.6, 0.62, 8.2, 0x7a4e2e),
    cyl(-5.7, 1.35, 13.6, 0.72, 0.22, 0xdca542), cyl(5.7, 1.35, 13.6, 0.72, 0.22, 0xdca542),
    cyl(-5.7, 8.15, 13.6, 0.74, 0.24, 0xdca542), cyl(5.7, 8.15, 13.6, 0.74, 0.24, 0xdca542),
    // sculpted arch ribs & golden keystone under the main beam
    box(-4.3, 7.6, 13.6, 2.1, 0.55, 0.68, 0x6b4226, { rz: 0.36 }),
    box(4.3, 7.6, 13.6, 2.1, 0.55, 0.68, 0x6b4226, { rz: -0.36 }),
    box(-2.4, 8.15, 13.6, 2.2, 0.5, 0.68, 0x6b4226, { rz: 0.14 }),
    box(2.4, 8.15, 13.6, 2.2, 0.5, 0.68, 0x6b4226, { rz: -0.14 }),
    box(0, 8.35, 13.6, 1.35, 0.72, 0.86, 0xdca542),
    // main beam & double-framed Parkschild sign board
    box(0, 8.65, 13.6, 12.9, 0.7, 0.96, 0x6a4024),
    box(0, 10.95, 13.7, 12.5, 4.05, 0.4, 0xdca542),
    box(0, 10.95, 13.84, 12.0, 3.68, 0.24, 0xf6ebd0),
    box(0, 10.95, 13.98, 11.4, 3.25, 0.14, 0x225444),
    ...signText("ERLEBNIS", 0, 12.35, 14.12, 0.235, 0xfff4d0),
    ...signText("PARK", 0, 10.75, 14.12, 0.235, 0xf4bc48),
    // stepped terracotta pavilion roof & twin flagpoles with pennants
    box(0, 13.1, 13.6, 13.3, 0.42, 2.05, 0xc0503a),
    box(0, 13.48, 13.6, 9.2, 0.36, 1.5, 0xd86240),
    box(0, 13.8, 13.6, 4.6, 0.28, 1.0, 0xdca542),
    cyl(-5.7, 14.4, 13.6, 0.1, 2.8, 0x5a4030), box(-4.85, 15.1, 13.6, 1.7, 0.92, 0.06, 0xe24a32),
    cyl(5.7, 14.4, 13.6, 0.1, 2.8, 0x5a4030), box(6.55, 15.1, 13.6, 1.7, 0.92, 0.06, 0xf0b43c),
    cyl(0, 14.7, 13.6, 0.1, 2.0, 0x5a4030), box(0.8, 15.25, 13.6, 1.5, 0.8, 0.06, 0x225444),
    // brass-gold pillar finials & warm hanging arch lanterns
    ball(-5.7, 9.52, 13.6, 0.52, 0xe8b44c), ball(5.7, 9.52, 13.6, 0.52, 0xe8b44c),
    box(-3.5, 7.65, 13.6, 0.58, 0.88, 0.58, LAMP),
    box(0, 7.55, 13.6, 0.68, 0.96, 0.68, LAMP),
    box(3.5, 7.65, 13.6, 0.58, 0.88, 0.58, LAMP),
    // warm ivory-gold marquee arch bulbs along the sign top & bottom trim
    ...[-5.0, -3.3, -1.65, 0, 1.65, 3.3, 5.0].flatMap((bx) => [
      ball(bx, 9.0, 14.08, 0.17, 0xfff0be),
      ball(bx, 12.88, 14.08, 0.17, 0xfff0be),
    ]),
    // welcome stanchions flanking the entrance lane
    cyl(-2.6, 0.78, 13.6, 0.1, 0.95, 0xdca542), cyl(2.6, 0.78, 13.6, 0.1, 0.95, 0xdca542),
    ball(-2.6, 1.32, 13.6, 0.16, 0xdca542), ball(2.6, 1.32, 13.6, 0.16, 0xdca542),
    // ticket booths with Parkschild striped awnings & warm illuminated counters
    box(-9.6, 1.5, 12.2, 3.6, 3.0, 2.6, 0xf2e6cc), box(-9.6, 1.6, 13.55, 2.1, 1.15, 0.08, LAMP),
    box(-9.6, 2.42, 13.82, 2.7, 0.14, 0.82, 0xc0503a, { rx: 0.28 }), box(-9.6, 2.45, 13.85, 0.9, 0.14, 0.84, 0xf6ebd0, { rx: 0.28 }),
    box(-9.6, 1.0, 13.68, 2.3, 0.14, 0.36, 0x8a5a34),
    ...pitch(0xc0503a, { x: -9.6, z: 12.2, width: 4.2, half: 1.6, wallTop: 3.0, eave: 0.3, angle: 0.5, gableColor: 0xf2e6cc, gableWidth: 3.58 }),
    box(9.6, 1.5, 12.2, 3.6, 3.0, 2.6, 0xf2e6cc), box(9.6, 1.6, 13.55, 2.1, 1.15, 0.08, LAMP),
    box(9.6, 2.42, 13.82, 2.7, 0.14, 0.82, 0x225444, { rx: 0.28 }), box(9.6, 2.45, 13.85, 0.9, 0.14, 0.84, 0xf6ebd0, { rx: 0.28 }),
    box(9.6, 1.0, 13.68, 2.3, 0.14, 0.36, 0x8a5a34),
    ...pitch(0xc0503a, { x: 9.6, z: 12.2, width: 4.2, half: 1.6, wallTop: 3.0, eave: 0.3, angle: 0.5, gableColor: 0xf2e6cc, gableWidth: 3.58 }),
    // balloons at the booths
    cyl(-7.3, 1.6, 12.8, 0.03, 3.2, 0xeeeeee), ball(-7.3, 3.7, 12.8, 0.5, 0xe24a32, 0.55), ball(-6.8, 4.1, 12.6, 0.45, 0xf0b43c, 0.5), ball(-7.7, 4.0, 12.5, 0.45, 0x3a9ad0, 0.5),
    cyl(7.3, 1.6, 12.8, 0.03, 3.2, 0xeeeeee), ball(7.3, 3.7, 12.8, 0.5, 0xd05aa8, 0.55), ball(7.8, 4.1, 12.6, 0.45, 0x58b84a, 0.5), ball(6.9, 4.0, 12.5, 0.45, 0xf0b43c, 0.5),
  );
  // lamp posts along the lane and the plaza
  for (const z of [11.5, 8, 4.6]) parts.push(...lampPost(-2.9, z), ...lampPost(2.9, z));
  for (const [lx, lz] of [[-6, -5], [6, -6.2], [-8.8, 3], [8.8, -1.2]] as const) parts.push(...lampPost(lx, lz));
  // bunting with bulbs over the lane
  for (const bz of [9.6, 6.2]) {
    for (let i = 0; i < 11; i += 1) {
      const t = i / 10;
      const bx = -2.9 + t * 5.8;
      const by = 3.3 - Math.sin(t * Math.PI) * 0.7;
      parts.push(box(bx, by, bz, 0.42, 0.55, 0.05, PALETTE[(i + (bz | 0)) % 6]), ball(bx, by + 0.45, bz, 0.16, LAMP));
    }
  }
  // visitors on the lane, plaza and at the attractions
  const shirts = [0xe24a32, 0x3a9ad0, 0xf0b43c, 0x58b84a, 0xd05aa8, 0xf6f0e0, 0x7a58c0];
  const folks: [number, number][] = [[0.6, 11.4], [-0.9, 10.4], [1.1, 8.6], [-0.4, 6.8], [1.2, 3.8], [-1.6, 3.0], [3.4, -1.6], [-3.6, -0.4], [-1.4, -4.8], [2.8, -3.2], [-5.6, 0.8], [5.4, 3.4], [-10.2, 2.2], [8.2, 6.4], [-7.2, 9.2], [-4.2, -7.2], [8.8, -6.2], [0.4, -2.8]];
  folks.forEach(([fx, fz], k) => parts.push(...person(fx, fz, shirts[k % shirts.length])));
  // trees along the fence and in the corners
  const trees: [number, number, number][] = [[-12.8, 12.2, 1.1], [12.8, 12.0, 1.0], [-12.9, -1.8, 1.1], [13.0, -1.4, 1.0], [-13, -12.6, 1.2], [13, -13.2, 1.1], [-3.8, -13, 1.0], [-12.4, 8.6, 0.9], [12.6, 7.8, 0.9], [1.4, -13.2, 0.9]];
  trees.forEach(([tx, tz, ts], k) => parts.push(...(k % 3 === 1 ? conifer(tx, tz, ts * 1.6, 0x4f7e46) : round(tx, tz, ts, k % 2 ? 0x5c9a48 : 0x6aa854))));
  // wooden fence around the edge, open at the gate
  const posts = 18;
  for (let i = 0; i <= posts; i += 1) {
    const t = -half + (i * half * 2) / posts;
    for (const [x, z] of [[t, -half], [-half, t], [half, t], [t, half]] as const) {
      if (z === half && Math.abs(x) < 8.2) continue;
      parts.push(cyl(x, 0.9, z, 0.17, 1.8, 0x8a6a44));
    }
  }
  for (const y of [0.8, 1.45]) {
    parts.push(box(0, y, -half, half * 2, 0.16, 0.14, 0xa07c50), box(-half, y, 0, 0.14, 0.16, half * 2, 0xa07c50), box(half, y, 0, 0.14, 0.16, half * 2, 0xa07c50));
    parts.push(box(-(half + 8.2) / 2, y, half, half - 8.2, 0.16, 0.14, 0xa07c50), box((half + 8.2) / 2, y, half, half - 8.2, 0.16, 0.14, 0xa07c50));
  }
  return parts;
}

function coasterBack(): Part[] {
  return bigCoaster(-11.4, -0.8, 13.9);
}

/** Habitat geometry for the park level (same model as the 0.47 city habitats). */
export function habitatGeometry(type: "savanne" | "wald" | "wasser" | "polar" | "wiese", detail = 1): THREE.BufferGeometry {
  return compose(habitatParts(type), detail);
}

export { acacia, ball as ballPart, conifer, cyl as cylPart, pitch };


/**
 * Concept-art facade dressing for a body box: window rows with frames and sills on the sides and the back (the front keeps its
 * hand-placed windows), optional extra front windows, a door with a canopy and a roof overhang. The same model, so the
 * isometric camera and the walking camera see the same house from every direction.
 */
function dress(parts: Part[], o: { frontWin?: number[]; door?: { x: number; z: number; y?: number }; eave?: boolean; floors?: number; sides?: boolean } = {}): Part[] {
  let body: Part | null = null;
  let best = 0;
  for (const p of parts) {
    if (p.shape !== "box" || p.sy < 2.5 || p.color === WIN) continue;
    const v = p.sx * p.sy * p.sz;
    if (v > best) { best = v; body = p; }
  }
  if (!body) return parts;
  const out = [...parts];
  const bottom = body.y - body.sy / 2;
  const top = body.y + body.sy / 2;
  const floors = o.floors ?? Math.max(1, Math.round(body.sy / 3.1));
  const frame = 0xf6eedd;
  const sill = 0xd9ccb4;
  const win = (cx: number, cy: number, cz: number, alongX: boolean, side: number, w: number, h: number): void => {
    const t = (d: number) => (alongX ? { sx: w, sz: d } : { sx: d, sz: w });
    const at = (off: number) => ({ x: cx + (alongX ? 0 : side * off), z: cz + (alongX ? side * off : 0) });
    const f = at(0.04), g = at(0.07), k = at(0.12);
    out.push(
      { shape: "box", x: f.x, y: cy, z: f.z, sy: h + 0.34, color: frame, ...t(0.08) },
      { shape: "box", x: g.x, y: cy, z: g.z, sy: h, color: WIN, ...t(0.12) },
      { shape: "box", x: k.x, y: cy - h / 2 - 0.12, z: k.z, sy: 0.12, color: sill, ...(alongX ? { sx: w + 0.5, sz: 0.3 } : { sx: 0.3, sz: w + 0.5 }) },
    );
  };
  const rowY = (r: number) => bottom + (body!.sy * (r + 0.5)) / floors;
  const wh = Math.min(1.15, (body.sy / floors) * 0.44);
  const ww = 0.9;
  if (o.sides !== false) {
    // back (−z) runs along x; the two sides (±x) run along z
    for (const [alongX, side, len] of [[true, -1, body.sx], [false, 1, body.sz], [false, -1, body.sz]] as const) {
      const cols = Math.max(1, Math.floor((len - 0.8) / 2.3));
      for (let c = 0; c < cols; c += 1) {
        const off = -len / 2 + (len * (c + 0.5)) / cols;
        for (let r = 0; r < floors; r += 1) {
          if (alongX) win(body.x + off, rowY(r), body.z + side * (body.sz / 2), true, side, ww, wh);
          else win(body.x + side * (body.sx / 2), rowY(r), body.z + off, false, side, ww, wh);
        }
      }
    }
  }
  for (const dx of o.frontWin ?? []) win(body.x + dx, rowY(floors > 1 ? 1 : 0), body.z + body.sz / 2, true, 1, ww, wh);
  if (o.door) {
    const { x, z, y = 1.15 } = o.door;
    out.push(
      box(x, y, z + 0.06, 1.25, 2.1, 0.14, 0x6a4532),
      box(x, y + 1.18, z + 0.05, 1.7, 0.16, 0.2, frame),
      box(x, y + 1.38, z + 0.38, 1.9, 0.14, 0.78, 0x9a5a42),
      box(x + 0.4, y - 0.1, z + 0.12, 0.12, 0.12, 0.1, 0xe2b15a),
    );
  }
  if (o.eave) out.push(box(body.x, top + 0.1, body.z, body.sx + 0.8, 0.22, body.sz + 0.8, 0xa8967c), box(body.x, top - 0.08, body.z, body.sx + 0.55, 0.14, body.sz + 0.55, 0xe9dfca));
  return out;
}

const CATALOG: Record<string, { height: number; parts: Part[] }> = {
  tierpark: { height: 15.5, parts: tierparkParts() },
  logistics: { height: 5.4, parts: logisticsDepotParts() },
  construction: { height: 6.4, parts: constructionCompanyParts() },
  supermarket: { height: 4.4, parts: supermarketParts() },
  gasStation: { height: 4.2, parts: gasStationParts() },
  skiLift: { height: 6.2, parts: skiLiftParts() },
  skiLodge: { height: 5.8, parts: skiLodgeParts() },
  skiRental: { height: 4.5, parts: skiRentalParts() },
  snowCannon: { height: 3.4, parts: snowCannonParts() },
  fpKicker: { height: 2.8, parts: fpKickerParts() },
  fpRail: { height: 2.2, parts: fpRailParts() },
  fpBox: { height: 2.4, parts: fpBoxParts() },
  fpPipe: { height: 4.2, parts: fpPipeParts() },
  tierparkSmall: { height: 5.2, parts: tierparkParts() },
  cottage: {
    height: 5.8,
    parts: dress([
      box(0, 0.2, 0, 6.9, 0.4, 6.0, 0xa88f6e),
      // Front stone steps, garden hedges & flowering shrubs
      box(0, 0.18, 3.15, 1.9, 0.26, 0.7, 0xc4b8a4),
      box(-2.15, 0.34, 3.05, 1.85, 0.42, 0.62, 0x5c8b44),
      box(2.15, 0.34, 3.05, 1.85, 0.42, 0.62, 0x5c8b44),
      { shape: "sphere", x: -2.6, y: 0.62, z: 3.08, sx: 0.22, sy: 0.2, sz: 0.22, color: 0xe66858 },
      { shape: "sphere", x: 2.55, y: 0.62, z: 3.08, sx: 0.22, sy: 0.2, sz: 0.22, color: 0xf0be4a },
      // Warm plaster body + stone plinth + timber corner beams
      box(0, 0.56, 0, 5.74, 0.36, 4.94, 0x9b9082),
      box(0, 1.82, 0, 5.6, 2.75, 4.8, 0xffe8c8),
      box(-2.78, 1.82, 2.38, 0.2, 2.75, 0.2, 0x7c5838),
      box(2.78, 1.82, 2.38, 0.2, 2.75, 0.2, 0x7c5838),
      box(-2.78, 1.82, -2.38, 0.2, 2.75, 0.2, 0x7c5838),
      box(2.78, 1.82, -2.38, 0.2, 2.75, 0.2, 0x7c5838),
      ...pitch(0xd64d36, { width: 6.2, half: 2.58, wallTop: 3.22, eave: 0.38, angle: 0.56, ridgeColor: 0x963020, gableColor: 0xffe8c8, gableWidth: 5.56 }),
      // Cozy roof dormer with pitched hood & glowing attic window
      box(0, 4.0, 1.48, 1.62, 0.98, 1.28, 0xf8e4c2),
      box(0, 4.54, 1.52, 1.94, 0.22, 1.52, 0x963020),
      box(0, 4.02, 2.13, 1.04, 0.64, 0.08, 0xf6efe2),
      box(0, 4.02, 2.17, 0.86, 0.52, 0.08, WIN),
      // Wooden door with porch canopy, timber posts & warm lantern
      box(0, 1.22, 2.44, 1.18, 1.92, 0.16, 0x633e28),
      box(0, 2.34, 2.74, 1.92, 0.18, 0.78, 0x963020, { rx: 0.18 }),
      box(-0.78, 1.32, 2.98, 0.12, 1.85, 0.12, 0x7c5838),
      box(0.78, 1.32, 2.98, 0.12, 1.85, 0.12, 0x7c5838),
      box(0.68, 1.88, 2.54, 0.18, 0.24, 0.18, WIN),
      // Framed front windows + forest-green wooden shutters + blooming flower boxes
      box(-1.62, 2.08, 2.43, 1.08, 0.98, 0.1, 0xf6efe2),
      box(-1.62, 2.08, 2.47, 0.86, 0.78, 0.08, WIN),
      box(-2.26, 2.08, 2.46, 0.28, 0.96, 0.08, 0x3b6e52),
      box(-0.98, 2.08, 2.46, 0.28, 0.96, 0.08, 0x3b6e52),
      box(-1.62, 1.5, 2.56, 1.16, 0.22, 0.28, 0x7c5838),
      box(-1.62, 1.66, 2.58, 0.98, 0.18, 0.22, 0x4e8242),
      box(-1.82, 1.74, 2.6, 0.24, 0.16, 0.18, 0xe25848),
      box(-1.42, 1.74, 2.6, 0.24, 0.16, 0.18, 0xf2be4a),
      box(1.62, 2.08, 2.43, 1.08, 0.98, 0.1, 0xf6efe2),
      box(1.62, 2.08, 2.47, 0.86, 0.78, 0.08, WIN),
      box(0.98, 2.08, 2.46, 0.28, 0.96, 0.08, 0x3b6e52),
      box(2.26, 2.08, 2.46, 0.28, 0.96, 0.08, 0x3b6e52),
      box(1.62, 1.5, 2.56, 1.16, 0.22, 0.28, 0x7c5838),
      box(1.62, 1.66, 2.58, 0.98, 0.18, 0.22, 0x4e8242),
      box(1.42, 1.74, 2.6, 0.24, 0.16, 0.18, 0xf2be4a),
      box(1.82, 1.74, 2.6, 0.24, 0.16, 0.18, 0xe25848),
      // Brick chimney with corbelled stone cap
      box(1.78, 4.68, 0.42, 0.58, 1.6, 0.58, 0x8e5242),
      box(1.78, 5.52, 0.42, 0.76, 0.18, 0.76, 0x5c4c42),
    ], { floors: 1 }),
  },
  apartments: {
    height: 10.6,
    parts: dress([
      // Rusticated stone plinth & sidewalk border
      box(0, 0.22, 0, 7.9, 0.44, 6.7, 0x7d7468),
      box(0, 1.32, 0, 7.45, 1.8, 6.12, 0xcbc0ae),
      // Warm European Stadthaus plaster body
      box(0, 5.15, 0, 7.25, 6.0, 5.9, 0xf4dab6),
      // Molded floor belt courses (all around)
      box(0, 2.28, 0, 7.52, 0.2, 6.18, 0xb6a892),
      box(0, 4.55, 0, 7.44, 0.18, 6.08, 0xc4b7a2),
      box(0, 6.75, 0, 7.44, 0.18, 6.08, 0xc4b7a2),
      // Ground-floor arched entry canopy & flanking shop/parlor windows
      box(-2.25, 1.38, 3.08, 1.35, 1.15, 0.1, 0xf5ede0),
      box(-2.25, 1.38, 3.12, 1.1, 0.92, 0.08, WIN),
      box(2.25, 1.38, 3.08, 1.35, 1.15, 0.1, 0xf5ede0),
      box(2.25, 1.38, 3.12, 1.1, 0.92, 0.08, WIN),
      // Upper-story framed windows with shutters on 3 bays
      ...[-2.15, 0, 2.15].flatMap((wx) => [
        // 2nd floor
        box(wx, 3.45, 2.98, 1.24, 1.36, 0.1, 0xf6efe2),
        box(wx, 3.45, 3.02, 0.98, 1.12, 0.08, WIN),
        box(wx - 0.72, 3.45, 3.0, 0.22, 1.32, 0.07, 0x45637a),
        box(wx + 0.72, 3.45, 3.0, 0.22, 1.32, 0.07, 0x45637a),
        // 3rd floor
        box(wx, 5.65, 2.98, 1.24, 1.36, 0.1, 0xf6efe2),
        box(wx, 5.65, 3.02, 0.98, 1.12, 0.08, WIN),
        box(wx - 0.72, 5.65, 3.0, 0.22, 1.32, 0.07, 0x45637a),
        box(wx + 0.72, 5.65, 3.0, 0.22, 1.32, 0.07, 0x45637a),
      ]),
      // French balconies with dark wrought-iron railings & terracotta flower boxes
      box(-2.15, 4.52, 3.36, 1.88, 0.16, 0.78, 0xd8ccb8),
      box(-2.15, 4.98, 3.7, 1.84, 0.68, 0.08, 0x354048),
      box(-2.15, 5.18, 3.76, 1.05, 0.22, 0.22, 0xc46b48),
      box(-2.15, 5.34, 3.76, 0.92, 0.16, 0.18, 0x5c8b44),
      box(2.15, 6.72, 3.36, 1.88, 0.16, 0.78, 0xd8ccb8),
      box(2.15, 7.18, 3.7, 1.84, 0.68, 0.08, 0x354048),
      box(2.15, 7.38, 3.76, 1.05, 0.22, 0.22, 0xc46b48),
      box(2.15, 7.54, 3.76, 0.92, 0.16, 0.18, 0xe86452),
      // Classic slate-blue mansard roof + cornice + two attic dormers + brick chimney
      box(0, 8.22, 0, 7.72, 0.34, 6.38, 0xd4c6b0),
      ...pitch(0x4a5d70, { width: 7.45, half: 3.05, wallTop: 8.38, eave: 0.28, angle: 0.54, ridgeColor: 0x364656, gableColor: 0xf4e0c0, gableWidth: 7.1 }),
      // Left & right attic dormers
      box(-1.65, 9.28, 1.85, 1.48, 0.95, 1.25, 0xf4e0c0),
      box(-1.65, 9.82, 1.88, 1.72, 0.22, 1.44, 0x364656),
      box(-1.65, 9.28, 2.5, 0.88, 0.62, 0.08, WIN),
      box(1.65, 9.28, 1.85, 1.48, 0.95, 1.25, 0xf4e0c0),
      box(1.65, 9.82, 1.88, 1.72, 0.22, 1.44, 0x364656),
      box(1.65, 9.28, 2.5, 0.88, 0.62, 0.08, WIN),
      box(2.45, 9.95, -1.1, 0.62, 1.25, 0.62, 0x8e5242),
      box(2.45, 10.62, -1.1, 0.78, 0.16, 0.78, 0x5c4c42),
    ], { door: { x: 0, z: 3.06 }, floors: 3 }),
  },
  tower: {
    height: 20.5,
    parts: dress([
      // Granite plinth + warm limestone lobby podium with emerald awning
      box(0, 0.26, 0, 6.4, 0.52, 6.4, 0x5e6870),
      box(0, 1.65, 0, 5.9, 2.25, 5.9, 0xdcd0bc),
      box(0, 1.45, 2.98, 3.6, 1.65, 0.12, WIN),
      box(0, 2.52, 3.35, 3.8, 0.22, 0.95, 0x2a5c46, { rx: 0.18 }),
      box(0, 2.86, 0, 6.22, 0.28, 6.22, 0x9c8e7a),
      // Main sandstone residential tower shaft with terracotta corner pilasters
      box(0, 9.45, 0, 5.05, 13.0, 5.05, 0xebd0a8),
      box(-2.48, 9.45, 2.48, 0.34, 13.0, 0.34, 0xc88a68),
      box(2.48, 9.45, 2.48, 0.34, 13.0, 0.34, 0xc88a68),
      box(-2.48, 9.45, -2.48, 0.34, 13.0, 0.34, 0xc88a68),
      box(2.48, 9.45, -2.48, 0.34, 13.0, 0.34, 0xc88a68),
      // Rhythmic stone floor cornices & recessed glowing window bays (front + all sides via dress)
      ...[5.2, 8.2, 11.2, 14.2].map((fy) => box(0, fy, 0, 5.36, 0.22, 5.36, 0xbca98e)),
      ...[-1.35, 0, 1.35].map((wx) => box(wx, 9.45, 2.56, 0.88, 11.8, 0.08, WIN)),
      // Small mid-rise Juliette balconies
      box(0, 8.24, 2.86, 1.75, 0.16, 0.56, 0xd8ccb8),
      box(0, 8.64, 3.12, 1.7, 0.56, 0.08, 0x354048),
      box(0, 14.24, 2.86, 1.75, 0.16, 0.56, 0xd8ccb8),
      box(0, 14.64, 3.12, 1.7, 0.56, 0.08, 0x354048),
      // Stepped Art-Deco penthouse with lush rooftop terrace planters & copper-slate crown
      box(0, 16.25, 0, 5.55, 0.56, 5.55, 0x4c5a64),
      box(0, 17.55, 0, 3.65, 2.1, 3.65, 0xf2dfc0),
      box(0, 17.55, 1.85, 2.4, 1.25, 0.08, WIN),
      box(0, 17.55, -1.85, 2.4, 1.25, 0.08, WIN),
      box(1.85, 17.55, 0, 0.08, 1.25, 2.4, WIN),
      box(-1.85, 17.55, 0, 0.08, 1.25, 2.4, WIN),
      // Penthouse terrace greenery planters
      box(-2.1, 16.72, 2.1, 0.85, 0.36, 0.85, 0xc26e4c),
      { shape: "sphere", x: -2.1, y: 17.15, z: 2.1, sx: 0.42, sy: 0.38, sz: 0.42, color: 0x568846 },
      box(2.1, 16.72, 2.1, 0.85, 0.36, 0.85, 0xc26e4c),
      { shape: "sphere", x: 2.1, y: 17.15, z: 2.1, sx: 0.42, sy: 0.38, sz: 0.42, color: 0x568846 },
      // Copper-patina roof cap & slender Art-Deco finial
      box(0, 18.78, 0, 4.05, 0.36, 4.05, 0x4c5a64),
      { shape: "cone", x: 0, y: 19.35, z: 0, sx: 1.55, sy: 0.95, sz: 1.55, color: 0x588a7a },
      { shape: "cyl", x: 0, y: 20.1, z: 0, sx: 0.1, sy: 1.35, sz: 0.1, color: 0xe2b15a },
    ], { door: { x: 0, z: 2.98 }, floors: 5 }),
  },
  shop: {
    height: 6.2,
    parts: dress([
      box(0, 0.18, 0, 8.0, 0.36, 6.2, 0x8a8174),
      box(0, 1.98, -0.1, 7.3, 3.25, 5.1, 0xfff0dc),
      // Timber storefront surround + large glowing display window
      box(-1.05, 1.68, 2.48, 4.25, 2.02, 0.14, 0x523424),
      box(-1.05, 1.68, 2.54, 3.82, 1.68, 0.08, WIN),
      // Window display sill with warm baked goods / wares
      box(-1.05, 0.72, 2.66, 4.1, 0.22, 0.32, 0x8c6040),
      // Striped red-and-cream café/boutique awning
      box(-2.45, 2.94, 2.96, 1.18, 0.22, 1.24, 0xc84532, { rx: 0.28 }),
      box(-1.27, 2.94, 2.96, 1.18, 0.22, 1.24, 0xf8eedb, { rx: 0.28 }),
      box(-0.09, 2.94, 2.96, 1.18, 0.22, 1.24, 0xc84532, { rx: 0.28 }),
      box(1.09, 2.94, 2.96, 1.18, 0.22, 1.24, 0xf8eedb, { rx: 0.28 }),
      box(2.27, 2.94, 2.96, 1.18, 0.22, 1.24, 0xc84532, { rx: 0.28 }),
      // Pitched terracotta roof + dormer + Parkschild dark-green & gold roof signboard
      ...pitch(0xcf563a, { z: -0.1, width: 7.75, half: 2.75, wallTop: 3.62, eave: 0.34, angle: 0.48, ridgeColor: 0x923622, gableColor: 0xf6e6c8, gableWidth: 7.15 }),
      box(0, 4.15, 2.15, 4.5, 0.88, 0.26, 0x265842),
      box(0, 4.15, 2.29, 4.12, 0.58, 0.08, 0xe2b15a),
      // Recessed boutique door with glazed upper half
      box(2.15, 1.22, 2.48, 1.32, 2.02, 0.14, 0x523424),
      box(2.15, 1.56, 2.55, 0.82, 0.88, 0.06, WIN),
      // Sidewalk planter + cozy outdoor bistro table & parasol
      box(3.22, 0.58, 2.86, 0.68, 0.5, 0.58, 0xa06a42),
      { shape: "sphere", x: 3.22, y: 1.06, z: 2.86, sx: 0.42, sy: 0.44, sz: 0.42, color: 0x5c8c48 },
      { shape: "cyl", x: -2.45, y: 0.72, z: 3.22, sx: 0.52, sy: 0.1, sz: 0.52, color: 0xf4ead8 },
      { shape: "cyl", x: -2.45, y: 1.18, z: 3.22, sx: 0.06, sy: 1.65, sz: 0.06, color: 0x6b4b34 },
      { shape: "cone", x: -2.45, y: 2.08, z: 3.22, sx: 0.92, sy: 0.42, sz: 0.92, color: 0x2e6f56 },
    ], { floors: 1 }),
  },
  office: {
    height: 13.8,
    parts: dress([
      // Stone plinth + ground-floor retail arcade with glowing shopfronts & emerald/cream awnings
      box(0, 0.28, 0, 7.6, 0.56, 7.4, 0x6a7278),
      box(0, 1.68, 0, 7.1, 2.25, 6.8, 0xdcd5c8),
      box(-1.85, 1.48, 3.44, 2.15, 1.45, 0.1, WIN),
      box(1.85, 1.48, 3.44, 2.15, 1.45, 0.1, WIN),
      // Striped retail awnings over ground-floor shopfronts
      box(-2.35, 2.48, 3.82, 1.15, 0.18, 0.92, 0x2c644c, { rx: 0.26 }),
      box(-1.25, 2.48, 3.82, 1.15, 0.18, 0.92, 0xf4ead6, { rx: 0.26 }),
      box(1.25, 2.48, 3.82, 1.15, 0.18, 0.92, 0xf4ead6, { rx: 0.26 }),
      box(2.35, 2.48, 3.82, 1.15, 0.18, 0.92, 0x2c644c, { rx: 0.26 }),
      // Upper sandstone business townhouse body with pilasters & floor cornices
      box(0, 7.35, 0, 5.8, 9.1, 5.6, 0xebd1ac),
      box(-2.88, 7.35, 2.78, 0.28, 9.1, 0.28, 0xcabca6),
      box(2.88, 7.35, 2.78, 0.28, 9.1, 0.28, 0xcabca6),
      ...[4.6, 7.0, 9.4, 11.8].map((fy) => box(0, fy, 0, 6.12, 0.22, 5.92, 0x9f907c)),
      ...[-1.65, 0, 1.65].map((wx) => box(wx, 7.45, 2.84, 1.12, 8.2, 0.08, WIN)),
      // Projecting Parkschild gold & emerald hanging corner emblem
      box(3.25, 3.6, 3.1, 0.72, 0.72, 0.14, 0x265842),
      box(3.25, 3.6, 3.18, 0.5, 0.5, 0.06, 0xe2b15a),
      // Slate mansard roof + twin dormers + rooftop skylight & greenery
      ...pitch(0x475a6c, { width: 6.15, half: 2.95, wallTop: 11.92, eave: 0.26, angle: 0.52, ridgeColor: 0x334352, gableColor: 0xf2dfc0, gableWidth: 5.75 }),
      box(-1.25, 12.68, 1.75, 1.25, 0.85, 1.1, 0xf2dfc0),
      box(-1.25, 12.68, 2.32, 0.78, 0.55, 0.08, WIN),
      box(1.25, 12.68, 1.75, 1.25, 0.85, 1.1, 0xf2dfc0),
      box(1.25, 12.68, 2.32, 0.78, 0.55, 0.08, WIN),
    ], { door: { x: 0, z: 3.44, y: 1.38 }, floors: 4 }),
  },
  mall: {
    height: 8.6,
    parts: dress([
      // Grand European Markthalle / Kaufhaus (Grand Emporium)
      box(0, 0.22, 0, 9.2, 0.44, 7.8, 0x8a8074),
      box(0, 2.72, 0, 8.6, 4.6, 7.0, 0xf5e8df),
      // Classical corner pilasters & cornice band
      box(-4.26, 2.72, 3.46, 0.34, 4.6, 0.34, 0xd8c8b8),
      box(4.26, 2.72, 3.46, 0.34, 4.6, 0.34, 0xd8c8b8),
      box(-4.26, 2.72, -3.46, 0.34, 4.6, 0.34, 0xd8c8b8),
      box(4.26, 2.72, -3.46, 0.34, 4.6, 0.34, 0xd8c8b8),
      box(0, 5.14, 0, 9.08, 0.44, 7.46, 0xcab8c8),
      // Flanking glowing boutique display windows + burgundy/cream striped awnings
      box(-2.95, 1.62, 3.54, 1.95, 1.75, 0.12, WIN),
      box(2.95, 1.62, 3.54, 1.95, 1.75, 0.12, WIN),
      box(-3.45, 2.72, 3.92, 1.05, 0.2, 0.96, 0x9e3842, { rx: 0.26 }),
      box(-2.45, 2.72, 3.92, 1.05, 0.2, 0.96, 0xf7eee0, { rx: 0.26 }),
      box(2.45, 2.72, 3.92, 1.05, 0.2, 0.96, 0xf7eee0, { rx: 0.26 }),
      box(3.45, 2.72, 3.92, 1.05, 0.2, 0.96, 0x9e3842, { rx: 0.26 }),
      // Grand double-height glass atrium entrance + Parkschild marquee canopy
      box(0, 2.38, 3.54, 3.2, 3.15, 0.16, WIN),
      box(0, 4.02, 4.05, 4.2, 0.28, 1.25, 0x265842),
      box(0, 4.68, 3.58, 4.0, 0.68, 0.22, 0x265842),
      box(0, 4.68, 3.7, 3.65, 0.44, 0.08, 0xe2b15a),
      // Entrance planters
      box(-1.95, 0.62, 3.9, 0.62, 0.48, 0.62, 0x9c6a42),
      { shape: "sphere", x: -1.95, y: 1.08, z: 3.9, sx: 0.4, sy: 0.42, sz: 0.4, color: 0x568846 },
      box(1.95, 0.62, 3.9, 0.62, 0.48, 0.62, 0x9c6a42),
      { shape: "sphere", x: 1.95, y: 1.08, z: 3.9, sx: 0.4, sy: 0.42, sz: 0.4, color: 0x568846 },
      // Barrel-vaulted glass skylight roof with dark iron ribs + rooftop terrace planters
      { shape: "cyl", x: 0, y: 5.75, z: 0, sx: 1.55, sy: 6.2, sz: 1.35, color: WIN, rz: Math.PI / 2 },
      ...[-2.4, -0.8, 0.8, 2.4].map((rx) => ({ shape: "cyl" as const, x: rx, y: 5.75, z: 0, sx: 1.62, sy: 0.14, sz: 1.42, color: 0x3b4852, rz: Math.PI / 2 })),
      box(-3.3, 5.55, 2.55, 1.3, 0.36, 0.72, 0xb86e4c),
      box(-3.3, 5.86, 2.55, 1.14, 0.28, 0.56, 0x5c8b44),
      box(3.3, 5.55, 2.55, 1.3, 0.36, 0.72, 0xb86e4c),
      box(3.3, 5.86, 2.55, 1.14, 0.28, 0.56, 0x5c8b44),
    ], { floors: 2 }),
  },
  workshop: {
    height: 7.2,
    parts: dress([
      box(0, 0.18, 0, 8.2, 0.36, 7.0, 0x6d655c),
      box(-0.5, 0.9, -0.25, 6.5, 1.05, 5.2, 0x8e563c),
      box(-0.5, 2.45, -0.25, 6.3, 2.25, 5.0, 0xc88d5e),
      box(-3.68, 2.0, 2.22, 0.24, 3.2, 0.24, 0x49535a),
      box(2.68, 2.0, 2.22, 0.24, 3.2, 0.24, 0x49535a),
      box(-0.5, 3.62, -0.25, 6.65, 0.24, 5.35, 0x4b555c),
      ...pitch(0x5b666e, { x: -0.5, z: -0.25, width: 6.7, half: 2.6, wallTop: 3.74, eave: 0.26, angle: 0.34, ridgeColor: 0x3e474e, gableColor: 0x69747c, gableWidth: 6.35 }),
      box(-0.5, 4.78, -0.25, 3.6, 0.62, 1.35, 0x4a535a),
      box(-0.5, 4.82, 0.44, 3.2, 0.42, 0.08, WIN),
      box(-0.5, 4.82, -0.94, 3.2, 0.42, 0.08, WIN),
      box(-0.15, 1.48, 2.28, 2.55, 2.15, 0.16, 0x383c40),
      box(-0.15, 1.92, 2.38, 2.32, 0.12, 0.06, 0x5c646c),
      box(-0.15, 1.38, 2.38, 2.32, 0.12, 0.06, 0x5c646c),
      box(-0.15, 0.52, 2.75, 2.95, 0.32, 0.95, 0x8a8278),
      box(-0.15, 2.72, 2.86, 3.1, 0.16, 1.05, 0x4e5c64),
      box(-2.45, 2.22, 2.29, 1.35, 1.25, 0.09, WIN),
      box(-2.45, 2.22, 2.34, 1.4, 0.08, 0.06, 0x3e454a),
      box(-2.45, 2.22, 2.34, 0.08, 1.28, 0.06, 0x3e454a),
      box(-3.68, 2.22, -0.25, 0.1, 1.25, 2.8, WIN),
      { shape: "cyl", x: 3.15, y: 2.05, z: -1.45, sx: 0.72, sy: 3.3, sz: 0.72, color: 0x9aa6ae },
      { shape: "cone", x: 3.15, y: 3.92, z: -1.45, sx: 0.76, sy: 0.52, sz: 0.76, color: 0x525d66 },
      box(2.75, 2.85, -1.45, 0.9, 0.22, 0.22, 0x626e76),
      box(3.15, 0.68, 0.95, 1.05, 0.64, 1.55, 0xc89a5c),
      box(3.15, 1.24, 0.95, 0.88, 0.48, 1.38, 0xb58448),
      { shape: "cyl", x: 1.9, y: 5.0, z: -1.75, sx: 0.36, sy: 3.4, sz: 0.36, color: 0x8d4c36 },
      { shape: "cyl", x: 1.9, y: 6.72, z: -1.75, sx: 0.42, sy: 0.18, sz: 0.42, color: 0x45494d },
    ], { floors: 1 }),
  },
  factory: {
    height: 10.6,
    parts: dress([
      box(0, 0.2, 0, 9.0, 0.4, 7.8, 0x665e56),
      box(-0.55, 0.82, -0.1, 7.1, 0.88, 6.1, 0x59544e),
      box(-0.55, 2.85, -0.1, 6.95, 3.3, 5.95, 0xb04e36),
      box(-3.98, 2.6, 2.85, 0.28, 4.2, 0.28, 0x8e3c28),
      box(-1.75, 2.6, 2.85, 0.24, 4.2, 0.24, 0x8e3c28),
      box(0.65, 2.6, 2.85, 0.24, 4.2, 0.24, 0x8e3c28),
      box(2.88, 2.6, 2.85, 0.28, 4.2, 0.28, 0x8e3c28),
      // 3-bay iconic Sawtooth Shed Roof (Sheddach) with glowing WIN glass skylights
      box(-0.55, 5.05, -2.05, 7.15, 0.2, 1.95, 0x4c5860, { rx: 0.42 }),
      box(-0.55, 5.08, -1.12, 6.9, 0.92, 0.1, WIN),
      box(-0.55, 5.05, -0.05, 7.15, 0.2, 1.95, 0x4c5860, { rx: 0.42 }),
      box(-0.55, 5.08, 0.88, 6.9, 0.92, 0.1, WIN),
      box(-0.55, 5.05, 1.95, 7.15, 0.2, 1.95, 0x4c5860, { rx: 0.42 }),
      box(-0.55, 5.08, 2.88, 6.9, 0.92, 0.1, WIN),
      // Multi-pane industrial loft windows with dark steel mullions & stone sills
      box(-2.85, 2.85, 2.9, 1.65, 1.65, 0.1, WIN),
      box(-2.85, 2.85, 2.96, 1.72, 0.08, 0.06, 0x3b4248),
      box(-2.85, 2.85, 2.96, 0.08, 1.7, 0.06, 0x3b4248),
      box(-2.85, 1.98, 2.98, 1.82, 0.14, 0.18, 0x8b8378),
      box(1.75, 2.85, 2.9, 1.65, 1.65, 0.1, WIN),
      box(1.75, 2.85, 2.96, 1.72, 0.08, 0.06, 0x3b4248),
      box(1.75, 2.85, 2.96, 0.08, 1.7, 0.06, 0x3b4248),
      box(1.75, 1.98, 2.98, 1.82, 0.14, 0.18, 0x8b8378),
      box(-4.06, 2.85, -0.1, 0.1, 1.65, 4.4, WIN),
      box(-4.11, 2.85, -0.1, 0.06, 0.08, 4.48, 0x3b4248),
      box(-4.11, 2.85, -1.5, 0.06, 1.7, 0.08, 0x3b4248),
      box(-4.11, 2.85, 1.3, 0.06, 1.7, 0.08, 0x3b4248),
      // Vertical steel mullions across front sawtooth skylight
      box(-2.4, 5.08, 2.94, 0.08, 0.94, 0.06, 0x3b4248),
      box(-0.55, 5.08, 2.94, 0.08, 0.94, 0.06, 0x3b4248),
      box(1.3, 5.08, 2.94, 0.08, 0.94, 0.06, 0x3b4248),
      { shape: "cyl", x: 3.55, y: 2.65, z: -1.35, sx: 0.98, sy: 4.5, sz: 0.98, color: 0xb5c0c6 },
      { shape: "cone", x: 3.55, y: 5.18, z: -1.35, sx: 1.04, sy: 0.65, sz: 1.04, color: 0x56626a },
      box(3.55, 1.75, -1.35, 2.02, 0.12, 2.02, 0x6c7780),
      box(3.55, 3.45, -1.35, 2.02, 0.12, 2.02, 0x6c7780),
      box(2.75, 3.95, -1.35, 1.65, 0.26, 0.26, 0x5d6870),
      box(2.75, 2.65, -1.35, 1.65, 0.2, 0.2, 0x7a858e),
      box(-0.55, 1.48, 2.92, 2.35, 2.08, 0.16, 0x33373b),
      box(-0.55, 0.56, 3.38, 3.1, 0.36, 0.95, 0x867e75),
      box(-0.55, 2.74, 3.48, 2.9, 0.18, 1.05, 0x4b575f),
      box(-1.82, 0.95, 3.0, 0.16, 0.8, 0.16, 0xe2b15a),
      box(0.72, 0.95, 3.0, 0.16, 0.8, 0.16, 0xe2b15a),
      box(3.45, 0.72, 1.95, 1.25, 0.65, 1.35, 0xc7995b),
      box(3.45, 1.26, 1.95, 1.05, 0.45, 1.15, 0x768590),
      { shape: "cyl", x: -2.9, y: 6.45, z: -2.35, sx: 0.46, sy: 4.1, sz: 0.46, color: 0x7c4634 },
      ...stripedStack(2.25, -2.35, 7.6, 0.56, 5.6),
    ], { floors: 1 }),
  },
  plant: {
    height: 13.2,
    parts: dress([
      box(0, 0.25, 0.2, 9.2, 0.5, 8.2, 0x5c5750),
      box(-1.05, 2.85, 0.35, 5.5, 4.7, 6.2, 0xab4c35),
      box(-1.05, 0.95, 0.35, 5.65, 0.95, 6.35, 0x4e5256),
      box(-1.05, 5.75, -1.55, 5.7, 0.22, 2.05, 0x455058, { rx: 0.4 }),
      box(-1.05, 5.78, -0.58, 5.4, 0.92, 0.1, WIN),
      box(-1.05, 5.75, 0.45, 5.7, 0.22, 2.05, 0x455058, { rx: 0.4 }),
      box(-1.05, 5.78, 1.42, 5.4, 0.92, 0.1, WIN),
      box(-1.05, 5.75, 2.45, 5.7, 0.22, 2.05, 0x455058, { rx: 0.4 }),
      box(-1.05, 5.78, 3.42, 5.4, 0.92, 0.1, WIN),
      // Multi-pane turbine hall windows with dark steel mullions & stone sills
      box(-3.84, 3.1, 0.35, 0.1, 2.1, 4.6, WIN),
      box(-3.89, 3.1, 0.35, 0.06, 0.08, 4.68, 0x3b4248),
      box(-3.89, 3.1, -1.1, 0.06, 2.15, 0.08, 0x3b4248),
      box(-3.89, 3.1, 1.8, 0.06, 2.15, 0.08, 0x3b4248),
      box(-2.65, 3.55, 3.48, 1.35, 1.45, 0.1, WIN),
      box(-2.65, 3.55, 3.54, 1.4, 0.08, 0.06, 0x3b4248),
      box(-2.65, 3.55, 3.54, 0.08, 1.5, 0.06, 0x3b4248),
      box(-2.65, 2.78, 3.56, 1.5, 0.14, 0.16, 0x8a8278),
      box(0.55, 3.55, 3.48, 1.35, 1.45, 0.1, WIN),
      box(0.55, 3.55, 3.54, 1.4, 0.08, 0.06, 0x3b4248),
      box(0.55, 3.55, 3.54, 0.08, 1.5, 0.06, 0x3b4248),
      box(0.55, 2.78, 3.56, 1.5, 0.14, 0.16, 0x8a8278),
      { shape: "cyl", x: 2.85, y: 2.9, z: -1.85, sx: 1.18, sy: 5.0, sz: 1.18, color: 0xbcc7cc },
      { shape: "cone", x: 2.85, y: 5.75, z: -1.85, sx: 1.24, sy: 0.72, sz: 1.24, color: 0x525d66 },
      { shape: "cyl", x: 2.85, y: 2.45, z: 1.25, sx: 0.96, sy: 4.1, sz: 0.96, color: 0xa1aeb5 },
      { shape: "cone", x: 2.85, y: 4.78, z: 1.25, sx: 1.02, sy: 0.6, sz: 1.02, color: 0x525d66 },
      box(1.1, 4.35, -1.85, 3.3, 0.34, 0.38, 0x626e76),
      box(1.1, 3.85, 1.25, 3.3, 0.28, 0.32, 0x626e76),
      box(2.85, 4.65, -0.3, 0.75, 0.16, 2.6, 0x4b545c),
      { shape: "cyl", x: 2.75, y: 1.2, z: 3.15, sx: 0.56, sy: 2.15, sz: 0.56, rz: Math.PI / 2, color: 0xd9d2c0 },
      box(2.15, 0.68, 3.15, 0.18, 0.65, 0.85, 0x4a5258),
      box(3.35, 0.68, 3.15, 0.18, 0.65, 0.85, 0x4a5258),
      box(-1.05, 1.52, 3.48, 2.65, 2.15, 0.16, 0x33373b),
      box(-1.05, 0.62, 3.86, 3.35, 0.36, 0.85, 0x7f786f),
      box(-1.05, 2.82, 3.9, 3.25, 0.16, 0.92, 0x4b5860),
      box(-2.5, 0.98, 3.58, 0.16, 0.8, 0.16, 0xe2b15a),
      box(0.4, 0.98, 3.58, 0.16, 0.8, 0.16, 0xe2b15a),
      ...stripedStack(-3.1, -1.8, 7.6, 0.72, 8.8),
      { shape: "cyl", x: -1.65, y: 7.1, z: -2.35, sx: 0.42, sy: 4.2, sz: 0.42, color: 0x5c646c },
    ], { floors: 1 }),
  },
  power: {
    height: 14.5,
    parts: dress([
      // Industrial concrete slab & curb
      box(0, 0.22, 0, 8.6, 0.44, 7.8, 0x68635c),
      // Brick-and-cream main turbine hall + pitched clerestory roof
      box(-1.5, 2.2, 0.45, 4.7, 3.55, 5.4, 0xcab99c),
      box(-1.5, 0.85, 0.45, 4.82, 0.9, 5.52, 0x9c5a44),
      ...pitch(0x4c5864, { x: -1.5, z: 0.45, width: 4.95, half: 2.8, wallTop: 3.98, eave: 0.22, angle: 0.34, ridgeColor: 0x38424c, gableColor: 0xcab99c, gableWidth: 4.66 }),
      // Roof clerestory monitor with warm glowing skylights
      box(-1.5, 4.62, 0.45, 3.6, 0.56, 1.25, 0x424d58),
      box(-1.5, 4.62, 1.09, 3.1, 0.34, 0.06, 0xffe29a),
      // Warm control-room bay on front facade
      box(-2.45, 1.75, 3.22, 2.2, 1.9, 0.55, 0xb8a88d),
      box(-2.45, 1.92, 3.52, 1.75, 0.92, 0.08, 0xffe3a0),
      box(-2.45, 2.75, 3.28, 2.38, 0.16, 0.72, 0x3e4852),
      // High industrial turbine hall windows
      box(-0.35, 2.35, 3.18, 1.15, 1.65, 0.08, WIN),
      box(-3.88, 2.3, 0.45, 0.08, 1.5, 3.4, WIN),
      // Ribbed hyperbolic-style cooling tower (steam rises in BuildingAnimLayer!)
      { shape: "cyl", x: 2.35, y: 1.5, z: -1.35, sx: 1.78, sy: 2.2, sz: 1.78, color: 0xc2c8ce },
      { shape: "cyl", x: 2.35, y: 3.65, z: -1.35, sx: 1.48, sy: 2.4, sz: 1.48, color: 0xd0d6dc },
      { shape: "cyl", x: 2.35, y: 5.95, z: -1.35, sx: 1.62, sy: 2.3, sz: 1.62, color: 0xd8dee4 },
      { shape: "cyl", x: 2.35, y: 7.15, z: -1.35, sx: 1.68, sy: 0.22, sz: 1.68, color: 0x5c6670 },
      // Vertical cooling tower ribs
      box(2.35, 3.8, 0.22, 0.14, 6.2, 0.14, 0x9aa4ae),
      box(3.92, 3.8, -1.35, 0.14, 6.2, 0.14, 0x9aa4ae),
      box(0.78, 3.8, -1.35, 0.14, 6.2, 0.14, 0x9aa4ae),
      // Red-and-white striped main smokestack
      { shape: "cyl", x: 0.65, y: 6.3, z: -2.2, sx: 0.86, sy: 10.6, sz: 0.86, color: 0xd8dde2 },
      ...stripedStack(0.65, -2.2, 11.2, 0.9, 2.4),
      // Transformer yard with ceramic insulators & copper busbars
      box(2.3, 1.32, 2.1, 2.35, 1.75, 1.85, 0x5c6670),
      box(2.3, 2.26, 2.1, 2.48, 0.16, 1.98, 0x424a52),
      { shape: "cyl", x: 1.55, y: 2.72, z: 2.1, sx: 0.16, sy: 0.8, sz: 0.16, color: 0xc86a42 },
      { shape: "cyl", x: 2.3, y: 2.72, z: 2.1, sx: 0.16, sy: 0.8, sz: 0.16, color: 0xc86a42 },
      { shape: "cyl", x: 3.05, y: 2.72, z: 2.1, sx: 0.16, sy: 0.8, sz: 0.16, color: 0xc86a42 },
      box(2.3, 3.12, 2.1, 1.85, 0.08, 0.08, 0xd8a84a),
    ], { floors: 1 }),
  },
  waterworks: {
    height: 8.6,
    parts: dress([
      // Concrete utility apron
      box(0, 0.2, 0, 8.6, 0.4, 7.6, 0x72828c),
      // Turquoise filtration / settling basin with stone coping
      box(-1.85, 0.72, -1.7, 3.85, 0.72, 2.95, 0x9aa6ae),
      box(-1.85, 0.96, -1.7, 3.35, 0.34, 2.45, 0x42a8cc),
      box(-1.85, 1.15, -1.7, 3.4, 0.06, 0.16, 0xc2ccd2),
      // Brick-and-cream pumping station + terracotta pitched roof
      box(-1.85, 1.85, 1.45, 3.8, 2.8, 3.25, 0xe4edf2),
      box(-1.85, 0.78, 1.45, 3.9, 0.7, 3.35, 0x5d7a8c),
      ...pitch(0xb8583e, { x: -1.85, z: 1.45, width: 4.1, half: 1.72, wallTop: 3.26, eave: 0.2, angle: 0.46, ridgeColor: 0x863b28, gableColor: 0xe4edf2, gableWidth: 3.76 }),
      box(-2.6, 2.0, 3.1, 1.1, 1.25, 0.08, WIN),
      box(-1.05, 1.48, 3.1, 0.95, 1.65, 0.1, 0x4a6474),
      // Elevated steel-truss blue water tower
      box(1.15, 2.15, -1.15, 0.22, 3.7, 0.22, 0x3b505e, { rz: -0.14, rx: 0.14 }),
      box(2.95, 2.15, -1.15, 0.22, 3.7, 0.22, 0x3b505e, { rz: 0.14, rx: 0.14 }),
      box(1.15, 2.15, 0.65, 0.22, 3.7, 0.22, 0x3b505e, { rz: -0.14, rx: -0.14 }),
      box(2.95, 2.15, 0.65, 0.22, 3.7, 0.22, 0x3b505e, { rz: 0.14, rx: -0.14 }),
      box(2.05, 2.1, -0.25, 2.0, 0.14, 2.0, 0x4c6676),
      // Central riser pipe
      { shape: "cyl", x: 2.05, y: 2.15, z: -0.25, sx: 0.42, sy: 3.7, sz: 0.42, color: 0x2c6e98 },
      // Riveted blue cylindrical water tank + walkway gallery + conical roof + finial
      { shape: "cyl", x: 2.05, y: 5.35, z: -0.25, sx: 1.72, sy: 2.75, sz: 1.72, color: 0x3b88b8 },
      { shape: "cyl", x: 2.05, y: 4.08, z: -0.25, sx: 1.96, sy: 0.16, sz: 1.96, color: 0x2a5c7a },
      { shape: "cyl", x: 2.05, y: 5.35, z: -0.25, sx: 1.78, sy: 0.12, sz: 1.78, color: 0x285f82 },
      { shape: "cone", x: 2.05, y: 7.45, z: -0.25, sx: 1.92, sy: 1.5, sz: 1.92, color: 0x265472 },
      { shape: "cyl", x: 2.05, y: 8.38, z: -0.25, sx: 0.08, sy: 0.55, sz: 0.08, color: 0xe2b15a },
      // Vertical water-level gauge on front of tank
      box(2.05, 5.35, 1.52, 0.28, 2.1, 0.08, 0xf6f4ee),
      box(2.05, 5.05, 1.57, 0.14, 1.45, 0.05, 0x3ac2e8),
      // External blue & copper pipelines with red valve wheels
      { shape: "cyl", x: 0.35, y: 1.25, z: 1.05, sx: 0.2, sy: 2.6, sz: 0.2, color: 0x3b88b8, rz: Math.PI / 2 },
      { shape: "cyl", x: 0.35, y: 1.25, z: -0.95, sx: 0.2, sy: 2.6, sz: 0.2, color: 0xc27a4a, rz: Math.PI / 2 },
      { shape: "cyl", x: 0.45, y: 1.62, z: 1.05, sx: 0.22, sy: 0.08, sz: 0.22, color: 0xd94332 },
    ], { floors: 1 }),
  },
  school: {
    height: 7.6,
    parts: dress([
      // Stone plinth & front entrance steps
      box(0, 0.2, 0, 8.8, 0.4, 6.6, 0x8c7c68),
      box(0, 0.16, 3.52, 2.8, 0.24, 0.72, 0xbab09e),
      box(0, 0.34, 3.32, 2.3, 0.2, 0.45, 0xc8bfae),
      // Main cream schoolhouse body + slightly projecting center entrance wing
      box(0, 2.15, 0, 8.2, 3.5, 5.7, 0xf4e6d2),
      box(0, 2.3, 2.95, 2.6, 3.7, 0.48, 0xf8eedf),
      // Terracotta pitched roof + warm ridge
      ...pitch(0xc46042, { width: 8.65, half: 2.95, wallTop: 3.9, eave: 0.38, angle: 0.52, ridgeColor: 0x8e3c26, gableColor: 0xf8eedf, gableWidth: 8.05 }),
      // Entrance gable pediment
      box(0, 4.35, 3.18, 2.9, 0.28, 0.55, 0x8e3c26),
      // Two cozy roof dormers
      box(-2.35, 4.55, 1.55, 1.25, 0.82, 1.1, 0xf4e6d2),
      box(-2.35, 5.02, 1.58, 1.48, 0.2, 1.28, 0x8e3c26),
      box(-2.35, 4.55, 2.12, 0.76, 0.48, 0.08, WIN),
      box(2.35, 4.55, 1.55, 1.25, 0.82, 1.1, 0xf4e6d2),
      box(2.35, 5.02, 1.58, 1.48, 0.2, 1.28, 0x8e3c26),
      box(2.35, 4.55, 2.12, 0.76, 0.48, 0.08, WIN),
      // Central Clock & Bell Tower
      box(0, 5.55, 0.15, 1.55, 1.7, 1.55, 0xf4e6d2),
      box(0, 6.42, 0.15, 1.78, 0.18, 1.78, 0x8c7c68),
      // White clock face & dark hands on front and back
      { shape: "cyl", x: 0, y: 5.72, z: 0.96, sx: 0.46, sy: 0.08, sz: 0.46, color: 0xfbf8f1, rx: Math.PI / 2 },
      box(0, 5.84, 1.01, 0.07, 0.28, 0.05, 0x26282c),
      box(0.11, 5.72, 1.01, 0.22, 0.06, 0.05, 0x26282c),
      // Open belfry with golden school bell & steep spire
      box(-0.56, 6.85, -0.42, 0.14, 0.78, 0.14, 0xf4e6d2),
      box(0.56, 6.85, -0.42, 0.14, 0.78, 0.14, 0xf4e6d2),
      box(-0.56, 6.85, 0.72, 0.14, 0.78, 0.14, 0xf4e6d2),
      box(0.56, 6.85, 0.72, 0.14, 0.78, 0.14, 0xf4e6d2),
      { shape: "cone", x: 0, y: 6.78, z: 0.15, sx: 0.24, sy: 0.36, sz: 0.24, color: 0xe2b15a },
      { shape: "cone", x: 0, y: 7.72, z: 0.15, sx: 1.02, sy: 1.15, sz: 1.02, color: 0x3a5b4a },
      // Double oak school door + portico canopy
      box(0, 1.32, 3.22, 1.56, 2.05, 0.14, 0x5c3a24),
      box(0, 2.48, 3.45, 2.05, 0.18, 0.65, 0x8e3c26),
      // Framed classroom windows with sills
      box(-2.65, 2.3, 2.88, 1.55, 1.35, 0.1, 0xfbf7ee),
      box(-2.65, 2.3, 2.92, 1.32, 1.12, 0.08, WIN),
      box(-2.65, 1.56, 2.96, 1.68, 0.14, 0.2, 0xbab09e),
      box(2.65, 2.3, 2.88, 1.55, 1.35, 0.1, 0xfbf7ee),
      box(2.65, 2.3, 2.92, 1.32, 1.12, 0.08, WIN),
      box(2.65, 1.56, 2.96, 1.68, 0.14, 0.2, 0xbab09e),
      // Schoolyard bench & flagpole (animated flag in BuildingAnimLayer!)
      box(-3.2, 0.62, 3.45, 1.35, 0.14, 0.42, 0x8f5f38),
      box(-3.2, 0.48, 3.45, 1.15, 0.28, 0.14, 0x4b5358),
      { shape: "cyl", x: 3.55, y: 2.85, z: 3.25, sx: 0.07, sy: 5.3, sz: 0.07, color: 0xe6e0d4 },
      { shape: "sphere", x: 3.55, y: 5.54, z: 3.25, sx: 0.13, sy: 0.13, sz: 0.13, color: 0xe2b15a },
    ], { floors: 1 }),
  },
  clinic: {
    height: 7.8,
    parts: dress([
      // Clean medical plinth & ambulance driveway apron
      box(0, 0.2, 0, 8.2, 0.4, 6.8, 0xb4bfc5),
      box(0, 0.12, 3.65, 4.2, 0.18, 1.2, 0x9aa4aa),
      // Main bright cream-white hospital building + recessed mint-grey facade bands
      box(0, 2.85, -0.25, 7.6, 4.9, 5.8, 0xf8f9f7),
      box(0, 2.85, 2.68, 7.72, 0.22, 0.12, 0xc7d6d2),
      box(0, 4.85, 2.68, 7.72, 0.22, 0.12, 0xc7d6d2),
      // Emergency entrance canopy + support pillars + turquoise header
      box(0, 2.55, 3.35, 3.4, 0.26, 1.55, 0xe8eff0),
      box(0, 2.74, 4.08, 3.2, 0.28, 0.14, 0x2c8c78),
      box(-1.45, 1.4, 3.92, 0.22, 2.15, 0.22, 0xd8e0e2),
      box(1.45, 1.4, 3.92, 0.22, 2.15, 0.22, 0xd8e0e2),
      // Automatic glass sliding entrance doors
      box(0, 1.45, 2.7, 2.1, 2.1, 0.14, 0x456b7e),
      box(0, 1.45, 2.74, 1.85, 1.85, 0.08, WIN),
      // Patient ward window rows
      box(-2.5, 1.75, 2.7, 1.45, 1.1, 0.08, WIN),
      box(2.5, 1.75, 2.7, 1.45, 1.1, 0.08, WIN),
      box(-2.5, 3.85, 2.7, 1.45, 1.15, 0.08, WIN),
      box(0, 4.18, 2.72, 1.58, 1.42, 0.08, 0xffffff),
      box(2.5, 3.85, 2.7, 1.45, 1.15, 0.08, WIN),
      // Crisp Red Cross emblem on front facade & rooftop beacon sign
      box(0, 4.18, 2.78, 0.34, 1.08, 0.12, 0xd23a2c),
      box(0, 4.18, 2.78, 1.08, 0.34, 0.12, 0xd23a2c),
      // Roof parapet, HVAC units & circular Helipad with white "H"
      box(0, 5.45, -0.25, 8.0, 0.38, 6.2, 0xd4dcdf),
      box(-2.6, 5.82, -1.8, 1.35, 0.55, 1.1, 0xa8b3b8),
      { shape: "cyl", x: 1.35, y: 5.68, z: -0.3, sx: 1.65, sy: 0.12, sz: 1.65, color: 0x5c676e },
      { shape: "cyl", x: 1.35, y: 5.74, z: -0.3, sx: 1.42, sy: 0.06, sz: 1.42, color: 0xe6c15a },
      { shape: "cyl", x: 1.35, y: 5.76, z: -0.3, sx: 1.24, sy: 0.06, sz: 1.24, color: 0x5c676e },
      // Helipad "H"
      box(0.95, 5.8, -0.3, 0.22, 0.06, 1.25, 0xf8f9f7),
      box(1.75, 5.8, -0.3, 0.22, 0.06, 1.25, 0xf8f9f7),
      box(1.35, 5.8, -0.3, 0.78, 0.06, 0.22, 0xf8f9f7),
      // Elevated Red Cross rooftop sign
      box(-2.1, 6.52, 1.7, 1.75, 1.45, 0.22, 0xf8f9f7),
      box(-2.1, 6.52, 1.82, 0.36, 1.05, 0.1, 0xd23a2c),
      box(-2.1, 6.52, 1.82, 1.05, 0.36, 0.1, 0xd23a2c),
      // ---- 0.178 detail pass ----
      // Ward window frames, mullions & sills
      ...[[-2.5, 1.75], [2.5, 1.75], [-2.5, 3.85], [2.5, 3.85]].flatMap(([wx, wy]): Part[] => [
        box(wx, wy, 2.69, 1.62, 1.26, 0.05, 0xe4ecea),
        box(wx, wy, 2.72, wx < 0 ? 1.45 : 1.45, 1.1, 0.05, WIN),
        box(wx, wy, 2.75, 0.05, 1.1, 0.03, 0xe4ecea),
        box(wx, wy - 0.66, 2.76, 1.74, 0.08, 0.16, 0xc7d6d2),
      ]),
      // Entrance: glass door mullion, handles, canopy edge stripe & sliding-door sign
      box(0, 1.45, 2.79, 0.06, 1.85, 0.03, 0xdfe8e6),
      box(-0.14, 1.4, 2.8, 0.04, 0.4, 0.03, 0xd8dde2),
      box(0.14, 1.4, 2.8, 0.04, 0.4, 0.03, 0xd8dde2),
      box(0, 2.74, 4.16, 3.2, 0.1, 0.04, 0xd23a2c),
      box(0, 2.42, 3.35, 3.44, 0.06, 1.58, 0xc7d6d2),
      // Roof parapet rim & HVAC louvers
      box(0, 5.7, 2.8, 8.0, 0.16, 0.12, 0xe4ecea),
      box(0, 5.7, -3.3, 8.0, 0.16, 0.12, 0xe4ecea),
      box(-3.95, 5.7, -0.25, 0.12, 0.16, 6.2, 0xe4ecea),
      box(3.95, 5.7, -0.25, 0.12, 0.16, 6.2, 0xe4ecea),
      box(-2.6, 5.82, -1.24, 1.2, 0.36, 0.04, 0x7d888e),
      ...[5.72, 5.82, 5.92].map((ly): Part => box(-2.6, ly, -1.21, 1.1, 0.03, 0.02, 0x5c676e)),
      // Rooftop sign posts
      box(-2.75, 5.95, 1.7, 0.08, 0.7, 0.08, 0x8a949a),
      box(-1.45, 5.95, 1.7, 0.08, 0.7, 0.08, 0x8a949a),
      // Rettungseinfahrt: red lane markings, bollards & ambulance bay sign
      box(-1.9, 0.22, 3.7, 0.1, 0.02, 1.0, 0xd23a2c),
      box(1.9, 0.22, 3.7, 0.1, 0.02, 1.0, 0xd23a2c),
      ...[-1.9, 1.9].flatMap((bx): Part[] => [
        { shape: "cyl", x: bx, y: 0.55, z: 4.05, sx: 0.09, sy: 0.7, sz: 0.09, color: 0xd8dde2 },
        { shape: "cyl", x: bx, y: 0.78, z: 4.05, sx: 0.095, sy: 0.12, sz: 0.095, color: 0xd23a2c },
      ]),
      // Side wing: entrance ramp handrail & planter boxes
      box(-3.3, 0.5, 3.35, 0.9, 0.36, 0.5, 0x9aa4aa),
      box(-3.3, 0.78, 3.35, 0.8, 0.22, 0.4, 0x4e8242),
      box(3.3, 0.5, 3.35, 0.9, 0.36, 0.5, 0x9aa4aa),
      box(3.3, 0.78, 3.35, 0.8, 0.22, 0.4, 0x4e8242),
      ball(-3.3, 0.98, 3.35, 0.12, 0xe66858),
      ball(3.3, 0.98, 3.35, 0.12, 0xf0be4a),
    ], { floors: 2 }),
  },
  police: {
    height: 8.6,
    parts: dress([
      // Granite base & civic steps
      box(0, 0.24, 0, 8.2, 0.48, 6.6, 0x3b4858),
      box(0, 0.18, 3.55, 3.1, 0.24, 0.76, 0x9aa4ae),
      box(0, 0.38, 3.35, 2.6, 0.2, 0.48, 0xb0bac2),
      // Main slate-blue civic precinct + sandstone trim
      box(-0.65, 2.55, 0, 6.2, 4.2, 5.7, 0x335c84),
      box(-0.65, 4.78, 0, 6.6, 0.34, 6.1, 0xd8d0be),
      box(-0.65, 5.08, 0, 6.0, 0.32, 5.5, 0x2a4868),
      box(-0.65, 5.34, -0.3, 2.4, 0.28, 1.8, 0x7ab4d4),
      // Classic 4-column sandstone portico + triangular pediment
      box(-2.05, 2.25, 3.12, 0.32, 3.4, 0.32, 0xe8e0cf),
      box(-1.15, 2.25, 3.12, 0.32, 3.4, 0.32, 0xe8e0cf),
      box(-0.15, 2.25, 3.12, 0.32, 3.4, 0.32, 0xe8e0cf),
      box(0.75, 2.25, 3.12, 0.32, 3.4, 0.32, 0xe8e0cf),
      box(-0.65, 4.12, 3.14, 3.35, 0.34, 0.78, 0xe8e0cf),
      box(-0.65, 4.52, 3.14, 2.4, 0.44, 0.66, 0x264666),
      // Gold-and-blue Police badge emblem over portico
      box(-0.65, 4.52, 3.5, 0.72, 0.72, 0.1, 0xe2b15a),
      box(-0.65, 4.52, 3.56, 0.46, 0.48, 0.08, 0x1e3f64),
      // Recessed civic doorway & framed windows
      box(-0.65, 1.48, 2.88, 1.45, 2.15, 0.14, 0x1b2d42),
      box(-2.8, 2.65, 2.9, 1.05, 1.35, 0.08, WIN),
      box(1.45, 2.65, 2.9, 1.05, 1.35, 0.08, WIN),
      // Side watchtower / dispatch wing with cornice & roof beacon bar
      box(2.75, 3.75, -0.2, 2.35, 6.6, 2.8, 0x27496c),
      box(2.75, 7.22, -0.2, 2.75, 0.38, 3.2, 0xe2b15a),
      box(2.75, 5.75, 1.24, 1.35, 1.15, 0.1, WIN),
      box(2.75, 7.52, -0.2, 1.35, 0.22, 0.44, 0x2a3440),
      // Flagpole (animated flag in BuildingAnimLayer!)
      { shape: "cyl", x: -3.45, y: 2.85, z: 3.15, sx: 0.07, sy: 5.2, sz: 0.07, color: 0xe6e0d4 },
      { shape: "sphere", x: -3.45, y: 5.5, z: 3.15, sx: 0.13, sy: 0.13, sz: 0.13, color: 0xe2b15a },
      // ---- 0.178 detail pass ----
      // Framed front windows with mullions & sills
      ...[-2.8, 1.45].flatMap((wx): Part[] => [
        box(wx, 2.65, 2.89, 1.22, 1.52, 0.05, 0xe8e0cf),
        box(wx, 2.65, 2.92, 1.05, 1.35, 0.05, WIN),
        box(wx, 2.65, 2.95, 0.05, 1.35, 0.03, 0xe8e0cf),
        box(wx, 2.65, 2.95, 1.05, 0.05, 0.03, 0xe8e0cf),
        box(wx, 1.9, 2.96, 1.34, 0.1, 0.16, 0xd8d0be),
      ]),
      // Upper floor window row
      ...[-2.8, -1.75, 0.45, 1.5].flatMap((wx): Part[] => [
        box(wx, 3.95, 2.88, 0.78, 0.9, 0.05, 0xe8e0cf),
        box(wx, 3.95, 2.91, 0.62, 0.74, 0.05, WIN),
      ]),
      // Door frame, transom & wall lanterns beside the entrance
      box(-0.65, 1.48, 2.9, 1.62, 2.3, 0.06, 0xe8e0cf),
      box(-0.65, 1.48, 2.93, 1.45, 2.15, 0.05, 0x1b2d42),
      box(-0.65, 2.2, 2.96, 1.3, 0.4, 0.03, WIN),
      ball(-1.75, 2.2, 3.0, 0.12, LAMP),
      ball(0.45, 2.2, 3.0, 0.12, LAMP),
      // Portico pediment cornice lines & column bases
      box(-0.65, 4.78, 3.14, 3.0, 0.1, 0.7, 0xe8e0cf),
      ...[-2.05, -1.15, -0.15, 0.75].map((cx): Part => box(cx, 0.62, 3.12, 0.44, 0.2, 0.44, 0xd8d0be)),
      // Watchtower: string courses, framed window, corner trim
      box(2.75, 4.9, -0.2, 2.42, 0.12, 2.86, 0xd8d0be),
      box(2.75, 2.4, -0.2, 2.42, 0.12, 2.86, 0xd8d0be),
      box(2.75, 5.75, 1.22, 1.52, 1.32, 0.05, 0xe8e0cf),
      box(2.75, 5.75, 1.26, 1.35, 1.15, 0.05, WIN),
      box(2.75, 5.75, 1.29, 0.05, 1.15, 0.03, 0xe8e0cf),
      box(1.6, 3.75, 1.18, 0.12, 6.6, 0.1, 0xd8d0be),
      box(3.9, 3.75, 1.18, 0.12, 6.6, 0.1, 0xd8d0be),
      // Blue light bar housing rim on tower roof
      box(2.75, 7.44, -0.2, 1.5, 0.08, 0.56, 0x1e3f64),
      // Entrance steps side walls & front sign plate
      box(-1.75, 0.36, 3.45, 0.24, 0.4, 0.7, 0x8a949e),
      box(0.45, 0.36, 3.45, 0.24, 0.4, 0.7, 0x8a949e),
      box(-3.45, 1.2, 3.3, 0.7, 0.5, 0.08, 0x1e3f64),
      box(-3.45, 1.2, 3.35, 0.56, 0.36, 0.03, 0xe2b15a),
    ], { floors: 1 }),
  },
  fire: {
    height: 8.6,
    parts: dress([
      // Concrete apron & stone plinth
      box(0, 0.2, 0, 8.6, 0.4, 6.8, 0x6b5148),
      box(0, 0.1, 3.65, 7.6, 0.16, 1.15, 0x8e9398),
      // Brick-red main firehouse + cream stone cornice
      box(-0.55, 2.45, 0, 7.0, 4.1, 5.9, 0xc44330),
      box(-0.55, 4.66, 0, 7.45, 0.36, 6.35, 0xf2e4cc),
      // Two wide glazed roller-shutter bay doors with red/white warning posts
      box(-2.15, 1.55, 2.98, 2.15, 2.35, 0.14, 0xd9e0e5),
      box(-2.15, 2.15, 3.05, 1.82, 0.62, 0.06, WIN),
      box(-2.15, 1.35, 3.04, 1.98, 0.08, 0.06, 0xa8b2b8),
      box(-2.15, 0.9, 3.04, 1.98, 0.08, 0.06, 0xa8b2b8),
      box(0.85, 1.55, 2.98, 2.15, 2.35, 0.14, 0xd9e0e5),
      box(0.85, 2.15, 3.05, 1.82, 0.62, 0.06, WIN),
      box(0.85, 1.35, 3.04, 1.98, 0.08, 0.06, 0xa8b2b8),
      box(0.85, 0.9, 3.04, 1.98, 0.08, 0.06, 0xa8b2b8),
      // Red/white bay surround posts + canopy
      box(-3.36, 1.55, 3.02, 0.22, 2.4, 0.22, 0xf6efe2),
      box(-0.65, 1.55, 3.02, 0.28, 2.4, 0.22, 0xf6efe2),
      box(2.06, 1.55, 3.02, 0.22, 2.4, 0.22, 0xf6efe2),
      box(-0.65, 2.95, 3.32, 5.9, 0.22, 0.88, 0x8f2c1f),
      // Upper dorm windows
      box(-2.15, 3.78, 2.98, 1.45, 0.88, 0.08, WIN),
      box(0.85, 3.78, 2.98, 1.45, 0.88, 0.08, WIN),
      // Classic tall hose-drying tower with vertical slits, lookout & hipped crown
      box(3.15, 3.95, -0.55, 1.78, 7.1, 1.78, 0x9c3222),
      box(3.15, 4.1, 0.36, 0.22, 2.6, 0.08, 0x3b221c),
      box(3.15, 6.25, 0.36, 1.05, 0.95, 0.08, WIN),
      box(3.15, 7.62, -0.55, 2.2, 0.36, 2.2, 0xf2e4cc),
      { shape: "cone", x: 3.15, y: 8.22, z: -0.55, sx: 1.38, sy: 0.9, sz: 1.38, color: 0x5d281f },
      // Roof beacon bar mount (pulsing blue lights in BuildingAnimLayer!)
      box(-0.55, 4.96, 1.65, 1.45, 0.22, 0.44, 0x2b323a),
      // ---- 0.178 detail pass ----
      // Flat roof parapet, stairwell housing & ventilation
      box(-0.55, 4.98, -2.88, 7.1, 0.34, 0.18, 0xf2e4cc),
      box(-3.98, 4.98, 0, 0.18, 0.34, 5.95, 0xf2e4cc),
      box(2.88, 4.98, 0, 0.18, 0.34, 5.95, 0xf2e4cc),
      box(-2.9, 5.05, -1.6, 1.5, 0.9, 1.4, 0xb03a2a),
      box(-2.9, 5.54, -1.6, 1.66, 0.1, 1.56, 0x6e2a20),
      box(-2.9, 5.1, -0.88, 0.6, 0.6, 0.05, 0x5c3c2a),
      box(0.9, 4.98, -1.5, 1.1, 0.42, 0.9, 0x9aa3a8),
      { shape: "cyl", x: 0.9, y: 5.26, z: -1.5, sx: 0.34, sy: 0.16, sz: 0.34, color: 0x6d777d },
      // Bay door frames, panel grid & lintel sign band
      ...[-2.15, 0.85].flatMap((dx): Part[] => [
        box(dx - 1.1, 1.55, 3.0, 0.1, 2.45, 0.16, 0xf6efe2),
        box(dx + 1.1, 1.55, 3.0, 0.1, 2.45, 0.16, 0xf6efe2),
        box(dx, 2.78, 3.0, 2.3, 0.12, 0.16, 0xf6efe2),
        box(dx, 1.75, 3.07, 0.05, 1.6, 0.03, 0xa8b2b8),
        box(dx - 0.6, 1.75, 3.07, 0.05, 1.6, 0.03, 0xa8b2b8),
        box(dx + 0.6, 1.75, 3.07, 0.05, 1.6, 0.03, 0xa8b2b8),
      ]),
      box(-0.65, 3.22, 3.1, 5.6, 0.34, 0.08, 0xf6efe2),
      box(-0.65, 3.22, 3.15, 3.2, 0.16, 0.03, 0x9c3222),
      // Upper windows: frames & sills
      ...[-2.15, 0.85].flatMap((dx): Part[] => [
        box(dx, 3.78, 2.97, 1.62, 1.04, 0.05, 0xf6efe2),
        box(dx, 3.78, 3.0, 1.45, 0.88, 0.05, WIN),
        box(dx, 3.78, 3.03, 0.05, 0.88, 0.03, 0xf6efe2),
        box(dx, 3.2, 3.04, 1.74, 0.1, 0.16, 0xf2e4cc),
      ]),
      // Hose tower: corner pilasters, slit frames, gallery railing
      box(2.28, 3.95, 0.32, 0.12, 7.1, 0.1, 0xf2e4cc),
      box(4.02, 3.95, 0.32, 0.12, 7.1, 0.1, 0xf2e4cc),
      box(4.06, 3.95, -0.55, 0.08, 7.1, 1.78, 0x8e2e20),
      box(3.15, 7.86, -0.55, 2.24, 0.08, 2.24, 0x5d281f),
      box(3.15, 7.98, 0.52, 2.1, 0.22, 0.06, 0xf2e4cc),
      // Side personnel door & wall lantern
      box(-3.7, 1.3, 2.97, 0.7, 1.8, 0.08, 0x5c3c2a),
      box(-3.7, 2.28, 3.0, 0.86, 0.1, 0.1, 0xf6efe2),
      ball(-3.7, 2.62, 3.08, 0.12, LAMP),
      // Apron bay guide lines, hydrant & hose reel
      box(-2.15, 0.19, 3.75, 0.1, 0.02, 0.9, 0xf2ead8),
      box(0.85, 0.19, 3.75, 0.1, 0.02, 0.9, 0xf2ead8),
      { shape: "cyl", x: 3.75, y: 0.52, z: 3.55, sx: 0.16, sy: 0.66, sz: 0.16, color: 0xc8352a },
      { shape: "cyl", x: 3.75, y: 0.88, z: 3.55, sx: 0.2, sy: 0.1, sz: 0.2, color: 0xa82a20 },
      box(3.75, 0.62, 3.55, 0.56, 0.12, 0.12, 0xc8352a),
      { shape: "cyl", x: -4.0, y: 0.62, z: 3.3, sx: 0.34, sy: 0.22, sz: 0.34, color: 0xd8d2c4, rz: Math.PI / 2 },
      { shape: "cyl", x: -4.0, y: 0.62, z: 3.3, sx: 0.22, sy: 0.26, sz: 0.22, color: 0xc8352a, rz: Math.PI / 2 },
    ], { floors: 1 }),
  },
  park: {
    height: 4.4,
    parts: [
      // Lush park lawn base & cobblestone cross-paths + central sandstone fountain plaza
      box(0, 0.12, 0, 8.8, 0.24, 8.6, 0x62964f),
      box(0, 0.25, 0, 8.7, 0.08, 1.35, 0xd8cdb8),
      box(0, 0.25, 0, 1.35, 0.08, 8.5, 0xd8cdb8),
      { shape: "cyl", x: 0, y: 0.26, z: 0, sx: 2.55, sy: 0.1, sz: 2.55, color: 0xd8cdb8 },
      // Ornate stone-rimmed tiered fountain basin with clearly visible turquoise water pool!
      { shape: "cyl", x: 0, y: 0.5, z: 0, sx: 1.58, sy: 0.48, sz: 1.58, color: 0xbcb3a2 },
      { shape: "cyl", x: 0, y: 0.76, z: 0, sx: 1.64, sy: 0.08, sz: 1.64, color: 0xd6cebd },
      { shape: "cyl", x: 0, y: 0.82, z: 0, sx: 1.36, sy: 0.08, sz: 1.36, color: 0x3eb8dc },
      { shape: "cyl", x: 0, y: 0.865, z: 0, sx: 1.18, sy: 0.03, sz: 1.18, color: 0x6cd2ee },
      { shape: "cyl", x: 0, y: 1.08, z: 0, sx: 0.36, sy: 0.48, sz: 0.36, color: 0xa8a092 },
      { shape: "cyl", x: 0, y: 1.34, z: 0, sx: 0.62, sy: 0.12, sz: 0.62, color: 0xc8bfb0 },
      { shape: "cyl", x: 0, y: 1.42, z: 0, sx: 0.5, sy: 0.05, sz: 0.5, color: 0x5cc8e8 },
      { shape: "cyl", x: 0, y: 1.56, z: 0, sx: 0.16, sy: 0.28, sz: 0.16, color: 0x688086 },
      // Four manicured hedges & colorful flower beds in the park quadrants
      ...([
        [-2.35, -2.25, 0xe86b64],
        [2.35, -2.25, 0xf2c858],
        [-2.35, 2.25, 0xb878d8],
        [2.35, 2.25, 0xf08c54],
      ] as const).flatMap(([hx, hz, flower]) => [
        box(hx, 0.52, hz, 2.4, 0.55, 0.48, 0x497d3e),
        box(hx, 0.42, hz + (hz > 0 ? -0.42 : 0.42), 2.1, 0.26, 0.45, 0x6e4e34),
        { shape: "sphere", x: hx - 0.65, y: 0.62, z: hz + (hz > 0 ? -0.42 : 0.42), sx: 0.22, sy: 0.18, sz: 0.22, color: flower } as Part,
        { shape: "sphere", x: hx, y: 0.64, z: hz + (hz > 0 ? -0.42 : 0.42), sx: 0.24, sy: 0.18, sz: 0.24, color: 0xfff0b0 } as Part,
        { shape: "sphere", x: hx + 0.65, y: 0.62, z: hz + (hz > 0 ? -0.42 : 0.42), sx: 0.22, sy: 0.18, sz: 0.22, color: flower } as Part,
      ]),
      // Four warm-timber park benches facing the central fountain
      box(-1.85, 0.52, 1.35, 1.1, 0.12, 0.34, 0x9c6a3c, { ry: 0.78 }),
      box(1.85, 0.52, 1.35, 1.1, 0.12, 0.34, 0x9c6a3c, { ry: -0.78 }),
      box(-1.85, 0.52, -1.35, 1.1, 0.12, 0.34, 0x9c6a3c, { ry: -0.78 }),
      box(1.85, 0.52, -1.35, 1.1, 0.12, 0.34, 0x9c6a3c, { ry: 0.78 }),
      // Four layered shade trees in the outer corners
      { shape: "cyl", x: -3.35, y: 1.05, z: -3.15, sx: 0.22, sy: 1.65, sz: 0.22, color: 0x6f4a2c },
      { shape: "sphere", x: -3.35, y: 2.35, z: -3.15, sx: 1.15, sy: 1.05, sz: 1.15, color: 0x5c9648 },
      { shape: "sphere", x: -2.95, y: 2.85, z: -2.95, sx: 0.72, sy: 0.68, sz: 0.72, color: 0x72ad58 },
      { shape: "cyl", x: 3.35, y: 0.95, z: 3.15, sx: 0.2, sy: 1.45, sz: 0.2, color: 0x6f4a2c },
      { shape: "sphere", x: 3.35, y: 2.1, z: 3.15, sx: 1.02, sy: 0.96, sz: 1.02, color: 0x6a9f52 },
      { shape: "cyl", x: 3.35, y: 1.0, z: -3.15, sx: 0.2, sy: 1.5, sz: 0.2, color: 0x6f4a2c },
      { shape: "sphere", x: 3.35, y: 2.2, z: -3.15, sx: 0.95, sy: 0.92, sz: 0.95, color: 0x528842 },
      { shape: "cyl", x: -3.35, y: 0.95, z: 3.15, sx: 0.18, sy: 1.4, sz: 0.18, color: 0x6f4a2c },
      { shape: "sphere", x: -3.35, y: 2.05, z: 3.15, sx: 0.92, sy: 0.88, sz: 0.92, color: 0x7ab25c },
    ],
  },
  university: {
    height: 9.8,
    parts: dress([
      // Grand stone plinth & ceremonial entrance staircase
      box(0, 0.28, 0, 9.0, 0.56, 7.8, 0x867c72),
      box(0, 0.18, 4.05, 4.4, 0.22, 0.72, 0xbab0a0),
      box(0, 0.38, 3.82, 3.8, 0.22, 0.5, 0xc8bfb0),
      // Classical cream-limestone main hall + symmetrical side wings
      box(0, 2.55, -0.1, 8.4, 4.0, 6.4, 0xede4d4),
      box(-3.2, 2.6, 0.15, 2.2, 4.15, 6.75, 0xf2eadb),
      box(3.2, 2.6, 0.15, 2.2, 4.15, 6.75, 0xf2eadb),
      // Cornice band & slate mansard roof trim
      box(0, 4.72, 0, 8.8, 0.34, 7.1, 0xd8cebc),
      box(0, 5.18, 0, 8.3, 0.62, 6.5, 0x564c6c),
      // Six fluted Corinthian-style portico columns
      ...([-2.7, -1.62, -0.54, 0.54, 1.62, 2.7] as const).flatMap((cx) => [
        { shape: "cyl", x: cx, y: 2.45, z: 3.35, sx: 0.21, sy: 3.6, sz: 0.21, color: 0xf7f2e8 } as Part,
        box(cx, 0.68, 3.35, 0.52, 0.22, 0.52, 0xd8cebc),
        box(cx, 4.32, 3.35, 0.52, 0.22, 0.52, 0xd8cebc),
      ]),
      // Classical triangular portico pediment with golden seal
      box(0, 4.72, 3.38, 6.2, 0.42, 0.62, 0xf2eadb),
      box(0, 5.15, 3.38, 4.4, 0.42, 0.56, 0xf2eadb),
      box(0, 5.52, 3.38, 2.4, 0.34, 0.5, 0xf2eadb),
      { shape: "cyl", x: 0, y: 5.05, z: 3.72, sx: 0.32, sy: 0.08, sz: 0.32, color: 0xe2b15a, rx: Math.PI / 2 },
      // Arched wing windows & oak main portal
      box(-3.3, 2.9, 3.55, 1.1, 1.4, 0.08, WIN),
      box(3.3, 2.9, 3.55, 1.1, 1.4, 0.08, WIN),
      box(-3.3, 1.4, 3.55, 1.1, 1.0, 0.08, WIN),
      box(3.3, 1.4, 3.55, 1.1, 1.0, 0.08, WIN),
      box(0, 1.65, 3.12, 1.55, 2.15, 0.14, 0x5c3c24),
      // Octagonal drum + ribbed copper-patina central dome + lantern cupola + golden finial
      { shape: "cyl", x: 0, y: 5.95, z: 0, sx: 2.05, sy: 1.05, sz: 2.05, color: 0xede4d4 },
      { shape: "cyl", x: 0, y: 6.52, z: 0, sx: 2.15, sy: 0.16, sz: 2.15, color: 0xd8cebc },
      { shape: "sphere", x: 0, y: 7.05, z: 0, sx: 1.92, sy: 1.55, sz: 1.92, color: 0x5d8d7c },
      { shape: "cyl", x: 0, y: 8.65, z: 0, sx: 0.42, sy: 0.72, sz: 0.42, color: 0xf4eee2 },
      { shape: "cone", x: 0, y: 9.22, z: 0, sx: 0.5, sy: 0.45, sz: 0.5, color: 0x487264 },
      { shape: "cyl", x: 0, y: 9.75, z: 0, sx: 0.06, sy: 0.75, sz: 0.06, color: 0xe2b15a },
      // Campus flagpole on front-right plaza (animated pennant in BuildingAnimLayer!)
      { shape: "cyl", x: 3.7, y: 2.4, z: 3.85, sx: 0.06, sy: 4.1, sz: 0.06, color: 0xd8dde2 },
    ], { floors: 1 }),
  },
  zooSavanne: { height: 3.2, parts: habitatParts("savanne") },
  zooWald: { height: 4.6, parts: habitatParts("wald") },
  zooWasser: { height: 1.6, parts: habitatParts("wasser") },
  zooPolar: { height: 2.4, parts: habitatParts("polar") },
  zooWiese: { height: 2.9, parts: habitatParts("wiese") },
  farm: { height: 7.2, parts: farmWheatParts() },
  farmWet: { height: 7.2, parts: [...farmWheatParts(), ...farmIrrigationParts()] },
  farmSilo: { height: 8.6, parts: [...farmWheatParts(), ...farmSiloParts()] },
  farmWetSilo: { height: 8.6, parts: [...farmWheatParts(), ...farmIrrigationParts(), ...farmSiloParts()] },
  farmHerd: { height: 7.2, parts: farmHerdParts() },
  farmHerdWet: { height: 7.2, parts: [...farmHerdParts(), ...farmIrrigationParts()] },
  farmHerdSilo: { height: 8.6, parts: [...farmHerdParts(), ...farmSiloParts()] },
  farmHerdWetSilo: { height: 8.6, parts: [...farmHerdParts(), ...farmIrrigationParts(), ...farmSiloParts()] },
  mine: { height: 8.2, parts: mineBaseParts() },
  mineShaft: { height: 9.4, parts: [...mineBaseParts(), ...mineShaftParts()] },
  mineFurnace: { height: 9.6, parts: [...mineBaseParts(), ...mineFurnaceParts()] },
  mineFurnaceShaft: { height: 10.2, parts: [...mineBaseParts(), ...mineShaftParts(), ...mineFurnaceParts()] },
  mineFoundry: { height: 10.4, parts: [...mineBaseParts(), ...mineFurnaceParts(), ...mineFoundryParts()] },
  mineFull: { height: 11.0, parts: [...mineBaseParts(), ...mineShaftParts(), ...mineFurnaceParts(), ...mineFoundryParts()] },
  lumber: { height: 6.4, parts: lumberBaseParts() },
  lumberSawmill: { height: 7.4, parts: [...lumberBaseParts(), ...lumberSawmillParts()] },
  lumberNursery: { height: 6.4, parts: [...lumberBaseParts(), ...lumberNurseryParts()] },
  lumberSawmillNursery: { height: 7.4, parts: [...lumberBaseParts(), ...lumberSawmillParts(), ...lumberNurseryParts()] },
  lumberTimberyard: { height: 7.8, parts: [...lumberBaseParts(), ...lumberSawmillParts(), ...lumberTimberyardParts()] },
  lumberFull: { height: 7.8, parts: [...lumberBaseParts(), ...lumberSawmillParts(), ...lumberNurseryParts(), ...lumberTimberyardParts()] },
  harbor: {
    height: 8.6,
    parts: harborParts(),
  },
  airport: {
    height: 10.4,
    parts: airportParts(),
  },
  airportSmall: {
    height: 6.4,
    parts: airportSmallParts(),
  },
  wheel: { height: 15.5, parts: wheelBaseParts() },
  cityhall: { height: 13.5, parts: cityHallParts() },
  tvtower: { height: 34, parts: tvTowerParts() },
};

function stripedStack(x: number, z: number, y: number, radius: number, height: number): Part[] {
  const bands: Part[] = [];
  const steps = 5;
  for (let i = 0; i < steps; i += 1) {
    const h = height / steps;
    bands.push({
      shape: "cyl",
      x,
      y: y - height / 2 + h * (i + 0.5),
      z,
      sx: radius,
      sy: h * 0.92,
      sz: radius,
      color: i % 2 === 0 ? 0xc44732 : 0xf4efe4,
    });
  }
  return bands;
}

export function buildTreeModels(): BuiltModel[] {
  // 0.156: Handcrafted Studio Diorama Trees (tree0..tree2 broadleaf, tree3..tree5 conifers)
  // Rooted at y = 0, height ~3.2..3.7, harmonized with the warm Parkschild studio buildings & wind sway.
  const oak = (leafDark: number, leafMid: number, leafTop: number, bark = 0x765335): Part[] => [
    // Flared root buttresses & sturdy warm-bark trunk
    // 0.163: slim root flare in trunk colour instead of a chunky dark socket.
    { shape: "cyl", x: 0, y: 0.07, z: 0, sx: 0.25, sy: 0.14, sz: 0.25, color: bark },
    { shape: "cyl", x: 0, y: 0.64, z: 0, sx: 0.2, sy: 1.05, sz: 0.2, color: bark },
    // Forked timber boughs
    { shape: "cyl", x: 0.22, y: 1.18, z: 0.06, sx: 0.095, sy: 0.52, sz: 0.095, color: bark, rz: -0.58 },
    { shape: "cyl", x: -0.2, y: 1.14, z: -0.08, sx: 0.09, sy: 0.48, sz: 0.09, color: bark, rz: 0.52 },
    // Layered studio foliage crown (shaded underside -> rich mid -> sunlit top)
    { shape: "blob", x: 0, y: 1.62, z: 0, sx: 1.16, sy: 0.88, sz: 1.12, color: leafDark },
    { shape: "blob", x: 0.56, y: 1.88, z: 0.22, sx: 0.78, sy: 0.68, sz: 0.76, color: leafMid },
    { shape: "blob", x: -0.52, y: 1.82, z: -0.26, sx: 0.76, sy: 0.66, sz: 0.74, color: leafDark },
    { shape: "blob", x: -0.18, y: 2.02, z: 0.46, sx: 0.72, sy: 0.62, sz: 0.72, color: leafMid },
    { shape: "blob", x: 0.24, y: 2.28, z: -0.24, sx: 0.7, sy: 0.6, sz: 0.68, color: leafMid },
    { shape: "blob", x: 0.04, y: 2.58, z: 0.04, sx: 0.74, sy: 0.58, sz: 0.72, color: leafTop },
  ];
  const birch = (leaf: number, leafHi: number, leafTop: number): Part[] => [
    // Slender silver-white birch trunk with characteristic dark bark bands
    { shape: "cyl", x: 0, y: 0.06, z: 0, sx: 0.16, sy: 0.12, sz: 0.16, color: 0xbdb5a6 },
    { shape: "cyl", x: 0, y: 0.76, z: 0, sx: 0.135, sy: 1.32, sz: 0.135, color: 0xe6dfd0 },
    { shape: "cyl", x: 0, y: 0.48, z: 0, sx: 0.145, sy: 0.09, sz: 0.145, color: 0x3b3530 },
    { shape: "cyl", x: 0, y: 0.88, z: 0, sx: 0.14, sy: 0.08, sz: 0.14, color: 0x3b3530 },
    { shape: "cyl", x: 0, y: 1.24, z: 0, sx: 0.132, sy: 0.07, sz: 0.132, color: 0x453e38 },
    // Airy branching birch canopy clusters
    { shape: "blob", x: 0, y: 1.66, z: 0, sx: 0.94, sy: 0.82, sz: 0.94, color: leaf },
    { shape: "blob", x: 0.42, y: 1.98, z: -0.22, sx: 0.68, sy: 0.62, sz: 0.68, color: leafHi },
    { shape: "blob", x: -0.4, y: 2.08, z: 0.24, sx: 0.66, sy: 0.6, sz: 0.66, color: leafHi },
    { shape: "blob", x: 0.14, y: 2.46, z: 0.12, sx: 0.64, sy: 0.56, sz: 0.64, color: leafTop },
    { shape: "blob", x: -0.14, y: 2.74, z: -0.06, sx: 0.48, sy: 0.44, sz: 0.48, color: leafTop },
  ];
  const linden = (leafDark: number, leafMid: number, leafTop: number): Part[] => [
    // Cozy European park linden / maple with warm sunlit crown
    { shape: "cyl", x: 0, y: 0.07, z: 0, sx: 0.22, sy: 0.14, sz: 0.22, color: 0x7d5938 },
    { shape: "cyl", x: 0, y: 0.66, z: 0, sx: 0.18, sy: 1.06, sz: 0.18, color: 0x7d5938 },
    { shape: "blob", x: 0, y: 1.56, z: 0, sx: 1.06, sy: 0.86, sz: 1.04, color: leafDark },
    { shape: "blob", x: 0.48, y: 1.96, z: 0.14, sx: 0.74, sy: 0.68, sz: 0.74, color: leafMid },
    { shape: "blob", x: -0.46, y: 1.92, z: -0.18, sx: 0.72, sy: 0.66, sz: 0.72, color: leafMid },
    { shape: "blob", x: 0, y: 2.34, z: 0.34, sx: 0.64, sy: 0.58, sz: 0.64, color: leafTop },
    { shape: "blob", x: 0.06, y: 2.66, z: -0.08, sx: 0.66, sy: 0.56, sz: 0.66, color: leafTop },
  ];
  const spruce = (tier1: number, tier2: number, tier3: number, tip: number, hScale = 1): Part[] => [
    // Sturdy tapered timber trunk + 4 overlapping evergreen conifer tiers
    { shape: "cyl", x: 0, y: 0.06, z: 0, sx: 0.2, sy: 0.12, sz: 0.2, color: 0x734e30 },
    { shape: "cyl", x: 0, y: 0.52 * hScale, z: 0, sx: 0.17, sy: 0.96 * hScale, sz: 0.17, color: 0x734e30 },
    { shape: "tier", x: 0, y: 1.18 * hScale, z: 0, sx: 1.18, sy: 1.12 * hScale, sz: 1.18, color: tier1 },
    { shape: "tier", x: 0, y: 1.78 * hScale, z: 0, sx: 0.96, sy: 1.06 * hScale, sz: 0.96, color: tier2, ry: 0.4 },
    { shape: "tier", x: 0, y: 2.36 * hScale, z: 0, sx: 0.72, sy: 0.96 * hScale, sz: 0.72, color: tier3, ry: 0.8 },
    { shape: "tier", x: 0, y: 2.9 * hScale, z: 0, sx: 0.46, sy: 0.82 * hScale, sz: 0.46, color: tip, ry: 1.2 },
  ];
  const fir = (tier1: number, tier2: number, tier3: number, tip: number): Part[] => [
    // Tall slender alpine Douglas fir with 5 stepped bough layers
    { shape: "cyl", x: 0, y: 0.46, z: 0, sx: 0.16, sy: 0.92, sz: 0.16, color: 0x6b472c },
    { shape: "tier", x: 0, y: 1.05, z: 0, sx: 1.02, sy: 0.92, sz: 1.02, color: tier1 },
    { shape: "tier", x: 0, y: 1.56, z: 0, sx: 0.88, sy: 0.88, sz: 0.88, color: tier2, ry: 0.5 },
    { shape: "tier", x: 0, y: 2.06, z: 0, sx: 0.72, sy: 0.84, sz: 0.72, color: tier2, ry: 1.0 },
    { shape: "tier", x: 0, y: 2.54, z: 0, sx: 0.54, sy: 0.78, sz: 0.54, color: tier3, ry: 1.5 },
    { shape: "tier", x: 0, y: 2.98, z: 0, sx: 0.34, sy: 0.68, sz: 0.34, color: tip },
  ];
  // 0.180: Picturesque umbrella / Scots pine with warm reddish-brown bark & layered flat-topped canopy
  const umbrellaPine = (leafDark: number, leafMid: number, leafTop: number): Part[] => [
    { shape: "cyl", x: 0, y: 0.08, z: 0, sx: 0.22, sy: 0.16, sz: 0.22, color: 0x784a2e },
    { shape: "cyl", x: 0.04, y: 0.86, z: 0, sx: 0.17, sy: 1.5, sz: 0.17, color: 0x8d5836, rz: -0.05 },
    { shape: "cyl", x: 0.12, y: 1.66, z: 0.04, sx: 0.12, sy: 0.65, sz: 0.12, color: 0x96603c, rz: -0.22 },
    { shape: "cyl", x: -0.14, y: 1.6, z: -0.08, sx: 0.1, sy: 0.56, sz: 0.1, color: 0x8a5434, rz: 0.34 },
    { shape: "blob", x: 0.06, y: 2.02, z: 0.02, sx: 1.32, sy: 0.56, sz: 1.24, color: leafDark },
    { shape: "blob", x: -0.46, y: 2.16, z: -0.24, sx: 0.88, sy: 0.44, sz: 0.84, color: leafMid },
    { shape: "blob", x: 0.52, y: 2.24, z: 0.22, sx: 0.84, sy: 0.42, sz: 0.82, color: leafMid },
    { shape: "blob", x: 0.04, y: 2.48, z: -0.04, sx: 0.96, sy: 0.44, sz: 0.92, color: leafTop },
  ];
  // 0.180: Curved coastal / oasis palm with ringed trunk, coconuts & radiating arched palm fronds
  const palm = (frondDark: number, frondMid: number, frondTop: number): Part[] => {
    const parts: Part[] = [
      // Graceful curved ringed palm trunk
      { shape: "cyl", x: 0, y: 0.28, z: 0, sx: 0.24, sy: 0.56, sz: 0.24, color: 0x866544, rz: -0.08 },
      { shape: "cyl", x: 0.06, y: 0.82, z: 0.02, sx: 0.21, sy: 0.58, sz: 0.21, color: 0x93704c, rz: -0.15 },
      { shape: "cyl", x: 0.16, y: 1.36, z: 0.04, sx: 0.18, sy: 0.58, sz: 0.18, color: 0x866544, rz: -0.2 },
      { shape: "cyl", x: 0.29, y: 1.88, z: 0.06, sx: 0.155, sy: 0.56, sz: 0.155, color: 0x9a7752, rz: -0.16 },
      { shape: "cyl", x: 0.38, y: 2.34, z: 0.07, sx: 0.135, sy: 0.44, sz: 0.135, color: 0x8e6b48, rz: -0.08 },
      // Small coconut cluster tucked under the crown
      { shape: "sphere", x: 0.34, y: 2.48, z: 0.17, sx: 0.15, sy: 0.15, sz: 0.15, color: 0x6b4628 },
      { shape: "sphere", x: 0.48, y: 2.46, z: 0.03, sx: 0.14, sy: 0.14, sz: 0.14, color: 0x764f2e },
      { shape: "sphere", x: 0.32, y: 2.46, z: -0.04, sx: 0.14, sy: 0.14, sz: 0.14, color: 0x634024 },
      // Central sunlit frond rosette
      { shape: "sphere", x: 0.4, y: 2.64, z: 0.07, sx: 0.44, sy: 0.26, sz: 0.44, color: frondTop },
    ];
    // 7 radiating arched palm fronds (inner lift + drooping outer tip)
    const cx = 0.4;
    const cy = 2.6;
    const cz = 0.07;
    for (let i = 0; i < 7; i += 1) {
      const ang = (i / 7) * Math.PI * 2 + 0.25;
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      const colInner = i % 2 === 0 ? frondTop : frondMid;
      const colOuter = i % 2 === 0 ? frondMid : frondDark;
      parts.push(
        { shape: "box", x: cx + dx * 0.48, y: cy + 0.14, z: cz + dz * 0.48, sx: 0.72, sy: 0.08, sz: 0.28, color: colInner, ry: -ang, rz: 0.16 },
        { shape: "box", x: cx + dx * 1.02, y: cy - 0.08, z: cz + dz * 1.02, sx: 0.68, sy: 0.07, sz: 0.22, color: colOuter, ry: -ang, rz: -0.52 },
      );
    }
    return parts;
  };
  // 0.180: Slender Mediterranean cypress spire with warm layered foliage
  const cypress = (leafDark: number, leafMid: number, leafTop: number): Part[] => [
    { shape: "cyl", x: 0, y: 0.26, z: 0, sx: 0.14, sy: 0.52, sz: 0.14, color: 0x6e4d32 },
    { shape: "blob", x: 0, y: 0.88, z: 0, sx: 0.56, sy: 0.74, sz: 0.56, color: leafDark },
    { shape: "blob", x: 0.03, y: 1.48, z: -0.02, sx: 0.52, sy: 0.82, sz: 0.52, color: leafMid },
    { shape: "blob", x: -0.02, y: 2.08, z: 0.02, sx: 0.44, sy: 0.78, sz: 0.44, color: leafMid },
    { shape: "tier", x: 0, y: 2.78, z: 0, sx: 0.36, sy: 0.96, sz: 0.36, color: leafTop },
  ];
  return [
    { key: "tree0", height: 3.3, geometry: compose(oak(0x5c8e42, 0x74a452, 0x8eba62)) },
    { key: "tree1", height: 3.25, geometry: compose(birch(0x78a854, 0x90be64, 0xa8cf72)) },
    { key: "tree2", height: 3.35, geometry: compose(linden(0x689648, 0x82ae58, 0x9ac268)) },
    { key: "tree3", height: 3.65, geometry: compose(spruce(0x3f6e40, 0x4d7e4a, 0x5c8e54, 0x6fa062, 1.06)) },
    { key: "tree4", height: 3.55, geometry: compose(fir(0x37643b, 0x457446, 0x548452, 0x679660)) },
    { key: "tree5", height: 3.35, geometry: compose(umbrellaPine(0x467442, 0x598a4e, 0x71a05d)) },
    { key: "tree6", height: 3.45, geometry: compose(palm(0x488838, 0x5fa444, 0x7cc052)) },
    { key: "tree7", height: 3.45, geometry: compose(cypress(0x385e38, 0x477242, 0x5b884e)) },
  ];
}

/** Kantige Felsen mit Moos (rock0…rock9). */
export function buildRockModels(): BuiltModel[] {
  const blob = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): Part => ({ shape: "blob", x, y, z, sx, sy, sz, color });
  const mossyBoulder = (stone: number, stoneDark: number, moss: number, h: number): Part[] => [
    blob(0, h * 0.34, 0, 0.72, h * 0.48, 0.62, stone),
    blob(0.5, h * 0.2, 0.22, 0.38, h * 0.28, 0.34, stoneDark),
    blob(-0.46, h * 0.15, -0.26, 0.3, h * 0.22, 0.28, stoneDark),
    blob(-0.08, h * 0.7, -0.02, 0.46, h * 0.14, 0.4, moss),
  ];
  const outcrop = (stone: number, stoneHi: number, moss: number, h: number): Part[] => [
    blob(0, h * 0.36, 0, 0.6, h * 0.46, 0.52, stone),
    blob(-0.2, h * 0.64, -0.08, 0.4, h * 0.34, 0.38, stoneHi),
    blob(0.42, h * 0.22, 0.24, 0.36, h * 0.3, 0.34, stone),
    blob(-0.2, h * 0.93, -0.08, 0.3, h * 0.08, 0.28, moss),
  ];
  const rubble = (stone: number, stoneHi: number, tuft: number): Part[] => [
    blob(0, 0.14, 0, 0.44, 0.24, 0.38, stone),
    blob(0.42, 0.09, -0.16, 0.22, 0.15, 0.2, stoneHi),
    blob(-0.34, 0.08, 0.22, 0.18, 0.12, 0.17, stone),
    { shape: "cone", x: 0.18, y: 0.14, z: 0.34, sx: 0.07, sy: 0.3, sz: 0.07, color: tuft },
    { shape: "cone", x: 0.28, y: 0.11, z: 0.3, sx: 0.06, sy: 0.22, sz: 0.06, color: tuft },
  ];
  return [
    { key: "rock0", height: 1.35, geometry: compose(mossyBoulder(0x968f82, 0x7e786c, 0x629248, 1.35)) },
    { key: "rock1", height: 1.15, geometry: compose(mossyBoulder(0xa29b8e, 0x888175, 0x6c9c50, 1.15)) },
    { key: "rock2", height: 1.05, geometry: compose(mossyBoulder(0x888276, 0x706a60, 0x588642, 1.05)) },
    { key: "rock3", height: 2.05, geometry: compose(outcrop(0x847e72, 0x9c9588, 0x5e8e48, 2.05)) },
    { key: "rock4", height: 1.7, geometry: compose(outcrop(0x928b7e, 0xaaa294, 0x68984e, 1.7)) },
    { key: "rock5", height: 1.85, geometry: compose(outcrop(0x7c766a, 0x948d80, 0x568440, 1.85)) },
    { key: "rock6", height: 0.55, geometry: compose(rubble(0x9a9488, 0xb0a99c, 0x6e9e52)) },
    { key: "rock7", height: 0.48, geometry: compose(rubble(0x8c867a, 0xa29b8e, 0x629248)) },
    { key: "rock8", height: 0.62, geometry: compose(rubble(0xab9c80, 0xbfb094, 0x7ca658)) },
    { key: "rock9", height: 0.35, geometry: compose(rubble(0x8a8478, 0xa0998c, 0x68964e)) },
  ];
}

export function buildModels(): BuiltModel[] {
  return Object.entries({ ...CATALOG, ...buildingVariants({ box, pitch, win: WIN }) }).map(([key, entry]) => ({
    key,
    height: entry.height,
    geometry: compose(entry.parts),
  }));
}

/** `seed` (Feldindex) wählt den Entwurf; ohne Angabe kommt das Grundmodell. */
export function modelForZone(zone: number, level: number, seed?: number): { key: string; height: number } | null {
  const base = baseModelForZone(zone, level);
  if (!base || seed === undefined) return base;
  const key = variantKey(base.key, seed);
  if (key === base.key) return base;
  variantHeights ??= new Map(Object.entries(buildingVariants({ box, pitch, win: WIN })).map(([k, v]) => [k, v.height]));
  return { key, height: variantHeights.get(key) ?? base.height };
}

let variantHeights: Map<string, number> | null = null;

function baseModelForZone(zone: number, level: number): { key: string; height: number } | null {
  if (level <= 0) return null;
  if (zone === Zone.Residential && level <= 2) return { key: "cottage", height: CATALOG.cottage.height };
  if (zone === Zone.Residential && level <= 4) return { key: "apartments", height: CATALOG.apartments.height };
  if (zone === Zone.Residential) return { key: "tower", height: CATALOG.tower.height };
  if (zone === Zone.Commercial && level <= 2) return { key: "shop", height: CATALOG.shop.height };
  if (zone === Zone.Commercial && level <= 4) return { key: "office", height: CATALOG.office.height };
  if (zone === Zone.Commercial) return { key: "mall", height: CATALOG.mall.height };
  if (zone === Zone.Industrial && level <= 2) return { key: "workshop", height: CATALOG.workshop.height };
  if (zone === Zone.Industrial && level <= 4) return { key: "factory", height: CATALOG.factory.height };
  if (zone === Zone.Industrial) return { key: "plant", height: CATALOG.plant.height };
  if (zone === Zone.Farm) return modelForFarm(0);
  if (zone === Zone.Mine) return modelForMine(0);
  if (zone === Zone.Lumber) return modelForLumber(0);
  return null;
}

export function modelForFarm(skills: number): { key: string; height: number } {
  const key = farmModelKey(skills);
  const entry = CATALOG[key] ?? CATALOG.farm;
  return { key: CATALOG[key] ? key : "farm", height: entry.height };
}

export function modelForMine(skills: number): { key: string; height: number } {
  const key = mineModelKey(skills);
  const entry = CATALOG[key] ?? CATALOG.mine;
  return { key: CATALOG[key] ? key : "mine", height: entry.height };
}

export function modelForLumber(skills: number): { key: string; height: number } {
  const key = lumberModelKey(skills);
  const entry = CATALOG[key] ?? CATALOG.lumber;
  return { key: CATALOG[key] ? key : "lumber", height: entry.height };
}

function lumberBaseParts(): Part[] {
  const cutEnd = 0xebd1a0;
  return [
    box(0, 0.12, 0, 8.8, 0.24, 8.4, 0x7b6a52),
    box(-1.75, 0.36, -1.0, 4.4, 0.28, 3.9, 0x5a4a3a),
    box(-1.75, 1.62, -1.0, 4.1, 2.25, 3.5, 0x94613b),
    box(-1.75, 0.92, -1.0, 4.24, 0.16, 3.62, 0x76492a),
    box(-1.75, 1.56, -1.0, 4.24, 0.16, 3.62, 0x76492a),
    box(-1.75, 2.2, -1.0, 4.24, 0.16, 3.62, 0x76492a),
    box(-3.82, 1.62, 0.76, 0.22, 2.35, 0.22, 0x4e321d),
    box(0.32, 1.62, 0.76, 0.22, 2.35, 0.22, 0x4e321d),
    box(-3.82, 1.62, -2.76, 0.22, 2.35, 0.22, 0x4e321d),
    box(0.32, 1.62, -2.76, 0.22, 2.35, 0.22, 0x4e321d),
    ...pitch(0x3a5240, { x: -1.75, z: -1.0, width: 4.7, half: 1.98, wallTop: 2.75, eave: 0.38, angle: 0.46, ridgeColor: 0x2b3d30, gableColor: 0x8a5a36, gableWidth: 4.02 }),
    box(-1.55, 1.26, 0.78, 0.92, 1.58, 0.12, 0x4d311d),
    box(-1.55, 2.1, 0.82, 1.12, 0.14, 0.16, 0x3b2415),
    box(-2.95, 1.65, 0.78, 0.82, 0.82, 0.12, WIN),
    box(-3.84, 1.65, -1.0, 0.12, 0.82, 1.15, WIN),
    box(-3.25, 3.65, -1.95, 0.62, 1.95, 0.62, 0x736c64),
    box(-3.25, 4.65, -1.95, 0.74, 0.16, 0.74, 0x524d47),
    // Open-sided sawmill roof & circular saw table (spinning blade in BuildingAnimLayer)
    box(2.2, 0.3, -0.9, 3.65, 0.22, 4.25, 0x6b5d4c),
    box(0.65, 1.55, -2.75, 0.22, 2.35, 0.22, 0x5a3b22),
    box(3.75, 1.55, -2.75, 0.22, 2.35, 0.22, 0x5a3b22),
    box(0.65, 1.55, 0.95, 0.22, 2.35, 0.22, 0x5a3b22),
    box(3.75, 1.55, 0.95, 0.22, 2.35, 0.22, 0x5a3b22),
    box(2.2, 2.88, -0.9, 4.05, 0.18, 4.55, 0x9b462e, { rz: -0.14 }),
    box(2.2, 0.88, -0.9, 1.38, 0.82, 2.9, 0x524942),
    box(2.2, 1.34, -0.9, 1.48, 0.1, 2.98, 0x73695f),
    box(2.2, 1.5, -0.9, 0.56, 0.26, 2.68, 0xddb979),
    // Golden sawdust mounds next to saw bench
    { shape: "cone", x: 3.45, y: 0.62, z: -0.45, sx: 0.82, sy: 0.78, sz: 0.82, color: 0xe6c88a },
    { shape: "cone", x: 3.1, y: 0.48, z: 0.25, sx: 0.58, sy: 0.52, sz: 0.58, color: 0xd9b672 },
    // Stacked raw logs on timber skids with bright cut end-grain discs
    box(-3.2, 0.3, 2.65, 0.18, 0.16, 1.45, 0x4d3420),
    box(-1.8, 0.3, 2.65, 0.18, 0.16, 1.45, 0x4d3420),
    { shape: "cyl", x: -2.5, y: 0.56, z: 2.32, sx: 0.27, sy: 2.35, sz: 0.27, rz: Math.PI / 2, color: 0x6f4a2b },
    { shape: "cyl", x: -2.5, y: 0.56, z: 2.32, sx: 0.22, sy: 2.39, sz: 0.22, rz: Math.PI / 2, color: cutEnd },
    { shape: "cyl", x: -2.5, y: 0.56, z: 2.92, sx: 0.27, sy: 2.35, sz: 0.27, rz: Math.PI / 2, color: 0x7e5533 },
    { shape: "cyl", x: -2.5, y: 0.56, z: 2.92, sx: 0.22, sy: 2.39, sz: 0.22, rz: Math.PI / 2, color: cutEnd },
    { shape: "cyl", x: -2.5, y: 0.99, z: 2.62, sx: 0.26, sy: 2.28, sz: 0.26, rz: Math.PI / 2, color: 0x8b5f39 },
    { shape: "cyl", x: -2.5, y: 0.99, z: 2.62, sx: 0.21, sy: 2.32, sz: 0.21, rz: Math.PI / 2, color: cutEnd },
    // Small wooden loading ramp + neat cut-plank bundle
    box(2.2, 0.36, 2.65, 2.35, 0.26, 1.65, 0x8a653f),
    box(2.2, 0.26, 3.65, 2.2, 0.14, 0.55, 0x7b5835, { rx: 0.24 }),
    box(2.2, 0.72, 2.55, 1.65, 0.48, 1.05, 0xdfb97a),
    // Chopping block & firewood rack
    { shape: "cyl", x: 0.45, y: 0.56, z: 2.25, sx: 0.36, sy: 0.68, sz: 0.36, color: 0x6a472a },
    { shape: "cyl", x: 0.45, y: 0.91, z: 2.25, sx: 0.32, sy: 0.04, sz: 0.32, color: cutEnd },
    box(-0.35, 0.62, 2.85, 1.05, 0.74, 0.48, 0xc9a36a),
    // ---- 0.178 detail pass: Blockhaus ----
    // Stone plinth, log-end corners (Blockbau-Vorstöße) & framed windows with shutters
    box(-1.75, 0.3, -1.0, 4.3, 0.18, 3.7, 0x7d766b),
    ...[0.92, 1.56, 2.2].flatMap((ly): Part[] => [
      box(-3.86, ly, 0.82, 0.3, 0.14, 0.3, 0xc9a36a),
      box(0.36, ly, 0.82, 0.3, 0.14, 0.3, 0xc9a36a),
      box(-3.86, ly, -2.82, 0.3, 0.14, 0.3, 0xc9a36a),
      box(0.36, ly, -2.82, 0.3, 0.14, 0.3, 0xc9a36a),
    ]),
    box(-2.95, 1.65, 0.8, 1.02, 1.0, 0.06, 0xe8dcc2),
    box(-2.95, 1.65, 0.83, 0.82, 0.82, 0.05, WIN),
    box(-2.95, 1.65, 0.86, 0.05, 0.82, 0.03, 0xe8dcc2),
    box(-2.95, 1.65, 0.86, 0.82, 0.05, 0.03, 0xe8dcc2),
    box(-3.56, 1.65, 0.84, 0.2, 0.9, 0.05, 0x3f5a46),
    box(-2.34, 1.65, 0.84, 0.2, 0.9, 0.05, 0x3f5a46),
    box(-2.95, 1.1, 0.88, 1.1, 0.1, 0.16, 0x5a3b22),
    box(-3.86, 1.65, -1.0, 0.06, 1.0, 1.34, 0xe8dcc2),
    box(-3.9, 1.65, -1.0, 0.05, 0.82, 1.15, WIN),
    // Door frame, threshold step & small porch canopy
    box(-1.55, 1.26, 0.8, 1.12, 1.7, 0.06, 0x3b2415),
    box(-1.55, 1.26, 0.83, 0.92, 1.58, 0.05, 0x5a3a22),
    box(-1.55, 1.5, 0.86, 0.06, 1.1, 0.03, 0x3b2415),
    box(-1.2, 1.2, 0.87, 0.08, 0.08, 0.04, 0x2a2a28),
    box(-1.55, 0.32, 1.05, 1.3, 0.14, 0.5, 0x8d8478),
    box(-1.55, 2.32, 1.12, 1.5, 0.1, 0.7, 0x3a5240, { rx: 0.25 }),
    // Gable window & ridge finial, chimney cap bands
    box(-1.75, 3.25, 0.98, 0.62, 0.5, 0.06, 0xe8dcc2),
    box(-1.75, 3.25, 1.01, 0.46, 0.36, 0.04, WIN),
    box(-3.25, 4.2, -1.95, 0.7, 0.1, 0.7, 0x5e5852),
    // Firewood stack in the rack + axe in the chopping block
    ...[-0.7, -0.4, -0.1, 0.2].flatMap((lx): Part[] => [
      { shape: "cyl", x: lx, y: 0.48, z: 2.86, sx: 0.13, sy: 0.5, sz: 0.13, color: 0x7a5230, rx: Math.PI / 2 },
      { shape: "cyl", x: lx, y: 0.48, z: 3.1, sx: 0.1, sy: 0.03, sz: 0.1, color: 0xebd1a0, rx: Math.PI / 2 },
      { shape: "cyl", x: lx + 0.15, y: 0.72, z: 2.86, sx: 0.12, sy: 0.5, sz: 0.12, color: 0x86593a, rx: Math.PI / 2 },
    ]),
    box(0.45, 1.12, 2.25, 0.06, 0.42, 0.06, 0xa87a48, { rz: 0.35 }),
    box(0.36, 1.3, 2.25, 0.22, 0.14, 0.05, 0x8d959a),
    // Saw shed: rafters under the mono roof, braces, saw guard & log infeed rollers
    box(0.65, 2.62, -0.9, 0.12, 0.12, 3.9, 0x6b4728),
    box(3.75, 2.62, -0.9, 0.12, 0.12, 3.9, 0x6b4728),
    box(2.2, 2.7, -2.75, 3.2, 0.1, 0.12, 0x6b4728),
    box(2.2, 2.7, 0.95, 3.2, 0.1, 0.12, 0x6b4728),
    box(0.65, 2.3, -2.5, 0.08, 0.6, 0.08, 0x5a3b22, { rx: 0.7 }),
    box(3.75, 2.3, -2.5, 0.08, 0.6, 0.08, 0x5a3b22, { rx: 0.7 }),
    box(2.2, 1.78, -0.9, 0.08, 0.5, 0.08, 0xd23a2c),
    box(2.2, 2.02, -0.9, 0.5, 0.08, 0.3, 0xe2b15a),
    ...[-2.3, -2.75, 0.5, 0.95].map((rz): Part => ({ shape: "cyl", x: 2.2, y: 1.46, z: rz, sx: 0.09, sy: 1.3, sz: 0.09, color: 0x8d959a, rz: Math.PI / 2 })),
    // Extra log pile end-on at the right edge + bark chips
    { shape: "cyl", x: 3.75, y: 0.52, z: 2.2, sx: 0.24, sy: 1.6, sz: 0.24, color: 0x6f4a2b, rx: Math.PI / 2 },
    { shape: "cyl", x: 3.75, y: 0.52, z: 3.01, sx: 0.19, sy: 0.03, sz: 0.19, color: 0xebd1a0, rx: Math.PI / 2 },
    { shape: "cyl", x: 4.15, y: 0.5, z: 2.6, sx: 0.22, sy: 1.5, sz: 0.22, color: 0x7e5533, rx: Math.PI / 2 },
  ];
}

function lumberSawmillParts(): Part[] {
  return [
    box(2.2, 3.22, -0.9, 3.4, 0.42, 3.6, 0x6e4328),
    box(2.2, 3.55, -0.9, 4.15, 0.18, 4.55, 0xa8472e, { rz: -0.14 }),
    box(2.2, 1.2, 2.55, 1.48, 0.44, 0.94, 0xd4ad6a),
    box(2.2, 1.56, 2.55, 1.25, 0.28, 0.82, 0xe5c485),
    { shape: "cyl", x: 3.6, y: 4.25, z: -2.5, sx: 0.36, sy: 3.2, sz: 0.36, color: 0x8d4a35 },
    { shape: "cyl", x: 3.6, y: 5.88, z: -2.5, sx: 0.42, sy: 0.16, sz: 0.42, color: 0x45494d },
    // 0.178: Spänesilo with hopper cone, legs, ladder & bands + ridge vent on the saw hall
    { shape: "cyl", x: 4.0, y: 3.3, z: 1.25, sx: 0.62, sy: 2.2, sz: 0.62, color: 0xa9a196 },
    { shape: "cyl", x: 4.0, y: 3.6, z: 1.25, sx: 0.66, sy: 0.1, sz: 0.66, color: 0x6e675e },
    { shape: "cone", x: 4.0, y: 1.75, z: 1.25, sx: 0.62, sy: 0.9, sz: 0.62, color: 0x8d867c, rx: Math.PI },
    { shape: "cone", x: 4.0, y: 4.62, z: 1.25, sx: 0.68, sy: 0.46, sz: 0.68, color: 0x5d564e },
    box(3.5, 1.1, 0.8, 0.1, 1.7, 0.1, 0x4b555c),
    box(4.5, 1.1, 0.8, 0.1, 1.7, 0.1, 0x4b555c),
    box(3.5, 1.1, 1.7, 0.1, 1.7, 0.1, 0x4b555c),
    box(4.5, 1.1, 1.7, 0.1, 1.7, 0.1, 0x4b555c),
    box(4.0, 2.9, 1.9, 0.26, 3.0, 0.05, 0x5c5852),
    ...[1.9, 2.5, 3.1, 3.7].map((ly): Part => box(4.0, ly, 1.93, 0.3, 0.04, 0.04, 0x5c5852)),
    box(1.2, 3.95, -0.9, 0.7, 0.36, 0.7, 0x5e6a60),
    box(1.2, 4.16, -0.9, 0.84, 0.08, 0.84, 0x3f4a44),
  ];
}

function lumberNurseryParts(): Part[] {
  return [
    // Sapling beds behind the cabin
    box(-1.6, 0.3, -3.4, 3.8, 0.22, 1.15, 0x594734),
    { shape: "cone", x: -2.8, y: 0.82, z: -3.4, sx: 0.35, sy: 0.78, sz: 0.35, color: 0x5e9a4c },
    { shape: "cone", x: -2.0, y: 0.88, z: -3.4, sx: 0.38, sy: 0.88, sz: 0.38, color: 0x6aaa54 },
    { shape: "cone", x: -1.2, y: 0.8, z: -3.4, sx: 0.34, sy: 0.74, sz: 0.34, color: 0x568e44 },
    { shape: "cone", x: -0.4, y: 0.86, z: -3.4, sx: 0.36, sy: 0.84, sz: 0.36, color: 0x66a450 },
  ];
}

function lumberTimberyardParts(): Part[] {
  return [
    // Timber gantry & elevated beam rack
    box(2.4, 2.3, 3.35, 0.2, 2.6, 0.2, 0x4b555c),
    box(3.8, 2.3, 3.35, 0.2, 2.6, 0.2, 0x4b555c),
    box(3.1, 3.65, 3.35, 1.9, 0.24, 0.28, 0xc78930),
    // Extra bundled golden beams ready for delivery
    box(3.1, 1.72, 2.3, 1.35, 0.42, 0.95, 0xe4c486),
    // 0.178: stacked board bundles with sticker strips on the rack
    box(3.1, 2.2, 2.3, 1.3, 0.3, 0.9, 0xd9b676),
    box(3.1, 2.4, 2.3, 1.34, 0.06, 0.94, 0x8a653f),
    box(3.1, 2.62, 2.3, 1.2, 0.3, 0.86, 0xe8c98a),
    box(2.4, 3.3, 3.35, 0.08, 0.5, 0.08, 0x4b555c, { rz: 0.6 }),
    box(3.8, 3.3, 3.35, 0.08, 0.5, 0.08, 0x4b555c, { rz: -0.6 }),
  ];
}

function mineBaseParts(): Part[] {
  const stone = 0x6c655c;
  const darkRock = 0x4e4841;
  const timber = 0x6f4a2b;
  const steel = 0x525b63;
  const parts: Part[] = [
    // Rocky quarry yard pad
    box(0, 0.12, 0, 9.2, 0.24, 8.6, 0x5c554c),
    // Stepped quarry rock hillside (rear-left)
    box(-1.6, 1.5, -1.7, 5.2, 2.8, 3.8, stone),
    box(-2.1, 3.2, -2.0, 3.9, 1.6, 2.9, darkRock),
    box(-0.1, 1.2, -2.5, 2.4, 2.2, 2.2, 0x625b52),
    // Timber-reinforced mine adit / Stolleneingang facing +Z (at x = 1.9, z = -1.2)
    box(1.9, 1.15, -1.3, 2.1, 2.1, 1.2, 0x26211d),
    box(0.85, 1.15, -0.72, 0.26, 2.15, 0.28, timber),
    box(2.95, 1.15, -0.72, 0.26, 2.15, 0.28, timber),
    box(1.9, 2.28, -0.72, 2.48, 0.28, 0.34, timber),
    box(1.9, 2.52, -1.25, 2.5, 0.35, 1.35, darkRock),
    // Warm miner's lantern hanging at portal arch
    ball(1.9, 2.02, -0.58, 0.16, LAMP),
    // Steel mine rails & wooden sleepers running from portal (z = -0.6 to z = 3.5) for animated Erz-Lore
    box(1.48, 0.28, 1.45, 0.08, 0.08, 4.3, steel),
    box(2.32, 0.28, 1.45, 0.08, 0.08, 4.3, steel),
    // Timber sorting hall with pitched corrugated roof & warm lit windows (left-front)
    box(-2.35, 1.35, 1.75, 3.6, 2.3, 3.0, 0x8a7965),
    box(-2.35, 0.42, 1.75, 3.72, 0.55, 3.12, 0x5c554c),
    ...pitch(0x4a5258, { x: -2.35, z: 1.75, width: 3.9, half: 1.62, wallTop: 2.52, eave: 0.22, angle: 0.46, ridgeColor: 0x363d42, gableColor: 0x8a7965, gableWidth: 3.5 }),
    box(-2.35, 1.45, 3.27, 1.3, 0.65, 0.08, WIN),
    box(-0.53, 1.45, 1.75, 0.08, 0.65, 1.1, WIN),
    // Iron & coal ore mounds in the yard
    { shape: "cone", x: -0.1, y: 0.72, z: 2.6, sx: 1.05, sy: 1.0, sz: 1.05, color: 0x3b3835 },
    { shape: "cone", x: 0.7, y: 0.58, z: 3.0, sx: 0.72, sy: 0.72, sz: 0.72, color: 0x7a5c46 },
    // Steel truss A-frame Förderturm (headframe) above shaft at (2.6, *, -2.4) — winding wheel animated in BuildingAnimLayer!
    box(2.6, 0.35, -2.4, 2.6, 0.46, 2.6, 0x36312c),
    box(1.75, 2.85, -1.75, 0.22, 5.2, 0.22, steel, { rz: -0.14, rx: 0.14 }),
    box(3.45, 2.85, -1.75, 0.22, 5.2, 0.22, steel, { rz: 0.14, rx: 0.14 }),
    box(1.75, 2.85, -3.05, 0.22, 5.2, 0.22, steel, { rz: -0.14, rx: -0.14 }),
    box(3.45, 2.85, -3.05, 0.22, 5.2, 0.22, steel, { rz: 0.14, rx: -0.14 }),
    // Cross-bracing & top sheave deck
    box(2.6, 2.6, -2.4, 1.85, 0.16, 1.35, 0x6b747c),
    box(2.6, 5.25, -2.4, 1.65, 0.26, 1.45, 0x454d54),
    // Angled hoist cable back to winding house
    box(0.8, 3.9, -2.4, 3.6, 0.08, 0.08, 0x2c3034, { rz: 0.56 }),
  ];
  // Wooden rail sleepers
  for (let i = 0; i < 8; i += 1) {
    parts.push(box(1.9, 0.24, -0.4 + i * 0.54, 1.18, 0.06, 0.14, timber));
  }
  // ---- 0.178 detail pass ----
  // Sorting hall: framed window with mullions, plank door, corner posts & roof vent
  parts.push(
    box(-2.35, 1.45, 3.28, 1.5, 0.84, 0.05, 0xe6dcc8),
    box(-2.35, 1.45, 3.31, 1.3, 0.65, 0.04, WIN),
    box(-2.35, 1.45, 3.34, 0.06, 0.65, 0.03, 0xe6dcc8),
    box(-2.35, 1.45, 3.34, 1.3, 0.06, 0.03, 0xe6dcc8),
    box(-2.35, 1.06, 3.34, 1.6, 0.08, 0.14, 0x6b5d4c),
    box(-0.55, 1.45, 1.75, 0.05, 0.84, 1.3, 0xe6dcc8),
    box(-4.1, 1.35, 3.2, 0.16, 2.3, 0.16, timber),
    box(-0.6, 1.35, 3.2, 0.16, 2.3, 0.16, timber),
    box(-3.75, 1.2, 3.27, 0.7, 1.5, 0.06, 0x4e3420),
    box(-3.75, 1.2, 3.3, 0.05, 1.5, 0.03, 0x36241a),
    box(-2.35, 3.5, 1.75, 0.6, 0.3, 0.6, 0x5d666c),
    // Mine portal: plank lining & warning plate
    box(1.9, 1.1, -0.68, 1.85, 1.9, 0.04, 0x1a1613),
    box(1.9, 2.3, -0.52, 0.5, 0.3, 0.04, 0xe2b15a),
    // Headframe: diagonal cross braces & ladder
    box(2.6, 3.9, -1.72, 1.6, 0.1, 0.1, steel, { rz: 0.75 }),
    box(2.6, 3.9, -1.72, 1.6, 0.1, 0.1, steel, { rz: -0.75 }),
    box(2.6, 1.5, -1.74, 1.8, 0.1, 0.1, steel, { rz: 0.7 }),
    box(2.6, 1.5, -1.74, 1.8, 0.1, 0.1, steel, { rz: -0.7 }),
    box(3.5, 2.8, -2.4, 0.05, 5.0, 0.3, 0x6b747c),
    // Rock debris & timber props by the quarry face
    box(-0.2, 0.42, -3.6, 1.2, 0.4, 0.5, 0x6f675d),
    box(0.6, 0.36, -3.8, 0.6, 0.28, 0.4, 0x5e564d),
    { shape: "cyl", x: -3.55, y: 0.42, z: -3.3, sx: 0.14, sy: 1.7, sz: 0.14, color: timber, rz: Math.PI / 2 },
    { shape: "cyl", x: -3.55, y: 0.68, z: -3.05, sx: 0.13, sy: 1.7, sz: 0.13, color: 0x7d5533, rz: Math.PI / 2 },
  );
  return parts;
}

function mineShaftParts(): Part[] {
  return [
    // Deep shaft reinforcement gantry & crane beam
    box(2.6, 5.95, -2.4, 2.2, 0.24, 0.34, 0xc97b3b),
    box(2.6, 4.1, -2.4, 1.5, 0.14, 1.3, 0x7b848c),
    // Extra ore hopper beside rails
    box(3.45, 1.25, 1.6, 1.3, 1.8, 1.6, 0x5c646c),
    box(3.45, 2.25, 1.6, 1.5, 0.22, 1.8, 0x3f464d),
    // 0.178: Förderband from hopper toward the sorting hall + legs
    box(1.2, 1.25, 3.75, 3.6, 0.1, 0.5, 0x2f3338, { rz: 0.18 }),
    box(1.2, 1.34, 3.52, 3.6, 0.16, 0.06, 0xc9a24a, { rz: 0.18 }),
    box(1.2, 1.34, 3.98, 3.6, 0.16, 0.06, 0xc9a24a, { rz: 0.18 }),
    box(-0.3, 0.62, 3.75, 0.1, 0.8, 0.1, 0x525b63),
    box(2.6, 0.95, 3.75, 0.1, 1.4, 0.1, 0x525b63),
    box(3.45, 1.0, 2.45, 0.5, 0.4, 0.3, 0x3f464d),
  ];
}

function mineFurnaceParts(): Part[] {
  return [
    // Brick smelting blast furnace + tall tapering chimney (smoke animated in BuildingAnimLayer!)
    box(-3.1, 1.9, -0.9, 2.3, 3.4, 2.3, 0x7c4536),
    box(-3.1, 3.75, -0.9, 2.5, 0.26, 2.5, 0x4a3028),
    { shape: "cyl", x: -3.1, y: 5.3, z: -0.9, sx: 0.42, sy: 3.0, sz: 0.58, color: 0x5a382e },
    { shape: "cyl", x: -3.1, y: 6.85, z: -0.9, sx: 0.5, sy: 0.22, sz: 0.5, color: 0x36241f },
    // Glowing molten furnace hearth
    box(-3.1, 0.95, 0.3, 1.15, 0.95, 0.24, 0xf28735),
    // 0.178: iron bands, tuyere pipes, tapping spout & glowing slag runner
    box(-3.1, 1.6, -0.9, 2.36, 0.12, 2.36, 0x3a3d40),
    box(-3.1, 2.8, -0.9, 2.36, 0.12, 2.36, 0x3a3d40),
    { shape: "cyl", x: -3.1, y: 4.0, z: -0.9, sx: 0.62, sy: 0.3, sz: 0.62, color: 0x4a3028 },
    { shape: "cyl", x: -1.85, y: 1.3, z: -0.9, sx: 0.12, sy: 1.4, sz: 0.12, color: 0x5c646c, rz: Math.PI / 2 },
    { shape: "cyl", x: -1.2, y: 2.3, z: -0.9, sx: 0.12, sy: 2.2, sz: 0.12, color: 0x5c646c },
    { shape: "cyl", x: -1.2, y: 3.35, z: -0.2, sx: 0.12, sy: 1.5, sz: 0.12, color: 0x5c646c, rx: Math.PI / 2 },
    box(-3.1, 0.5, 0.62, 0.5, 0.16, 0.6, 0x3a3028),
    box(-3.1, 0.42, 1.2, 0.36, 0.08, 0.8, 0xff9a3c),
    box(-3.1, 0.36, 1.75, 0.7, 0.2, 0.5, 0x4a4038),
    box(-3.1, 0.46, 1.75, 0.5, 0.06, 0.36, 0xe8702a),
    // Charging ramp to the furnace top
    box(-3.1, 2.0, -2.45, 0.9, 0.12, 1.6, 0x525b63, { rx: -0.62 }),
    box(-3.62, 1.9, -2.45, 0.08, 0.3, 1.6, 0xc9a24a, { rx: -0.62 }),
    box(-2.58, 1.9, -2.45, 0.08, 0.3, 1.6, 0xc9a24a, { rx: -0.62 }),
  ];
}

function mineFoundryParts(): Part[] {
  return [
    box(-2.8, 1.55, 2.2, 2.9, 2.6, 2.2, 0x4c5863),
    ...pitch(0x36404a, { x: -2.8, z: 2.2, width: 3.1, half: 1.2, wallTop: 2.85, eave: 0.18, angle: 0.42, ridgeColor: 0x283038, gableColor: 0x4c5863, gableWidth: 2.8 }),
    box(-3.6, 2.2, 3.32, 0.55, 0.8, 0.1, WIN),
    box(-2.0, 2.2, 3.32, 0.55, 0.8, 0.1, WIN),
    // 0.178: foundry plinth, pilasters, framed windows, sliding door, roof monitor & ingot stack
    box(-2.8, 0.4, 2.2, 3.0, 0.32, 2.3, 0x6e655c),
    box(-4.2, 1.55, 3.26, 0.16, 2.6, 0.16, 0x39434c),
    box(-1.4, 1.55, 3.26, 0.16, 2.6, 0.16, 0x39434c),
    box(-3.6, 2.2, 3.34, 0.7, 0.96, 0.05, 0xd8d2c4),
    box(-2.0, 2.2, 3.34, 0.7, 0.96, 0.05, 0xd8d2c4),
    box(-3.6, 2.2, 3.38, 0.05, 0.8, 0.03, 0xd8d2c4),
    box(-2.0, 2.2, 3.38, 0.05, 0.8, 0.03, 0xd8d2c4),
    box(-2.8, 1.2, 3.32, 0.95, 1.7, 0.08, 0x2f373e),
    box(-2.8, 1.2, 3.37, 0.06, 1.7, 0.03, 0x6b747c),
    box(-2.8, 3.55, 2.2, 1.6, 0.5, 0.9, 0x424d56),
    box(-2.8, 3.58, 2.67, 1.4, 0.3, 0.05, WIN),
    box(-0.95, 0.42, 3.5, 0.7, 0.18, 0.3, 0x8a9096),
    box(-0.95, 0.6, 3.5, 0.66, 0.18, 0.28, 0x9aa0a6),
    box(-0.95, 0.78, 3.5, 0.62, 0.18, 0.26, 0x8a9096),
  ];
}

function barnAndSiloParts(): Part[] {
  const barnRed = 0xb54b38;
  const trim = 0xf2e8cf;
  const roof = 0x5c463c;
  const wood = 0x7d5330;
  return [
    // Classic red timber-framed barn (rear-left)
    box(-2.05, 1.55, -2.0, 4.4, 2.7, 3.4, barnRed),
    // Stone foundation plinth
    box(-2.05, 0.32, -2.0, 4.56, 0.36, 3.56, 0x7d766b),
    // Cream corner & eaves trim posts
    box(-4.22, 1.55, -0.32, 0.16, 2.7, 0.16, trim),
    box(0.12, 1.55, -0.32, 0.16, 2.7, 0.16, trim),
    box(-4.22, 1.55, -3.68, 0.16, 2.7, 0.16, trim),
    box(0.12, 1.55, -3.68, 0.16, 2.7, 0.16, trim),
    // Proper two-sided pitched gable roof + cupola
    ...pitch(roof, { x: -2.05, z: -2.0, width: 4.75, half: 1.85, wallTop: 2.9, eave: 0.25, angle: 0.56, ridgeColor: 0x46342c, gableColor: barnRed, gableWidth: 4.3 }),
    box(-2.05, 4.18, -2.0, 0.82, 0.55, 0.82, trim),
    { shape: "cone", x: -2.05, y: 4.72, z: -2.0, sx: 0.68, sy: 0.58, sz: 0.68, color: 0x265441 },
    // Cross-braced wooden barn double doors facing +Z
    box(-2.05, 1.05, -0.27, 1.65, 1.7, 0.1, wood),
    box(-2.05, 1.05, -0.21, 1.72, 0.12, 0.08, trim),
    box(-2.05, 1.88, -0.21, 1.72, 0.12, 0.08, trim),
    box(-2.05, 1.05, -0.21, 0.1, 1.72, 0.08, trim),
    // Warm lit loft hay window & side windows (glow at night!)
    box(-2.05, 2.42, -0.27, 0.82, 0.62, 0.1, WIN),
    box(-4.27, 1.65, -2.0, 0.08, 0.65, 1.2, WIN),
    // Grain silo with concrete base, cream bands, domed cap & ladder
    { shape: "cyl", x: 1.45, y: 0.35, z: -2.2, sx: 1.05, sy: 0.45, sz: 1.05, color: 0x868077 },
    { shape: "cyl", x: 1.45, y: 2.2, z: -2.2, sx: 0.92, sy: 3.4, sz: 0.92, color: 0xe6dac2 },
    { shape: "cyl", x: 1.45, y: 1.6, z: -2.2, sx: 0.96, sy: 0.1, sz: 0.96, color: 0x7c7468 },
    { shape: "cyl", x: 1.45, y: 2.8, z: -2.2, sx: 0.96, sy: 0.1, sz: 0.96, color: 0x7c7468 },
    { shape: "sphere", x: 1.45, y: 3.9, z: -2.2, sx: 0.96, sy: 0.68, sz: 0.96, color: 0x4c6e5d },
    box(1.45, 2.15, -1.24, 0.24, 3.2, 0.08, 0x5c5852),
    // Timber farm windmill tower at (3.35, *, -2.15) — rotating 4-blade rotor animated in BuildingAnimLayer!
    box(3.35, 0.28, -2.15, 1.25, 0.32, 1.25, 0x7d766b),
    box(2.98, 2.25, -1.8, 0.14, 3.9, 0.14, wood, { rz: -0.09, rx: 0.09 }),
    box(3.72, 2.25, -1.8, 0.14, 3.9, 0.14, wood, { rz: 0.09, rx: 0.09 }),
    box(2.98, 2.25, -2.5, 0.14, 3.9, 0.14, wood, { rz: -0.09, rx: -0.09 }),
    box(3.72, 2.25, -2.5, 0.14, 3.9, 0.14, wood, { rz: 0.09, rx: -0.09 }),
    box(3.35, 2.2, -2.15, 0.92, 0.12, 0.92, 0x6b4728),
    box(3.35, 4.18, -2.15, 0.62, 0.56, 0.68, 0xf2e8cf),
    // Tail vane on rear of windmill
    box(3.35, 4.22, -2.85, 0.08, 0.55, 0.9, barnRed),
    // ---- 0.178 detail pass: Fachwerk barn ----
    // Timber framing on the front (+z) and both gable sides, diagonal braces
    box(-2.05, 2.78, -0.28, 4.3, 0.14, 0.08, trim),
    box(-2.05, 1.95, -0.28, 4.3, 0.1, 0.07, trim),
    box(-3.15, 1.55, -0.28, 0.12, 2.6, 0.07, trim),
    box(-0.95, 1.55, -0.28, 0.12, 2.6, 0.07, trim),
    box(-3.68, 1.2, -0.27, 0.9, 0.09, 0.06, trim, { rz: 0.75 }),
    box(-0.42, 1.2, -0.27, 0.9, 0.09, 0.06, trim, { rz: -0.75 }),
    box(-4.27, 2.78, -2.0, 0.08, 0.12, 3.3, trim),
    box(0.17, 2.78, -2.0, 0.08, 0.12, 3.3, trim),
    box(-4.27, 1.55, -3.1, 0.07, 2.6, 0.1, trim),
    box(0.17, 1.55, -0.95, 0.07, 2.6, 0.1, trim),
    // Front gable: loft hatch with hoist beam & pulley, hay peeking out
    box(-2.05, 3.32, -0.2, 0.9, 0.72, 0.08, wood),
    box(-2.05, 3.32, -0.15, 0.7, 0.54, 0.04, 0x3b2a1c),
    box(-2.05, 3.78, 0.1, 0.16, 0.14, 0.7, wood),
    { shape: "cyl", x: -2.05, y: 3.62, z: 0.4, sx: 0.08, sy: 0.06, sz: 0.08, color: 0x3b4046, rz: Math.PI / 2 },
    box(-2.05, 3.2, -0.13, 0.5, 0.22, 0.04, 0xe2c060),
    // Barn door diagonal braces & hinges
    box(-2.42, 1.05, -0.2, 0.08, 1.5, 0.04, trim, { rz: 0.42 }),
    box(-1.68, 1.05, -0.2, 0.08, 1.5, 0.04, trim, { rz: -0.42 }),
    box(-2.8, 1.55, -0.19, 0.18, 0.08, 0.04, 0x2e2a26),
    box(-1.3, 1.55, -0.19, 0.18, 0.08, 0.04, 0x2e2a26),
    box(-2.05, 0.26, 0.05, 1.9, 0.1, 0.5, 0x8d8478),
    // Silo: ladder rungs, roof ribs & fill pipe
    ...[0.9, 1.4, 1.9, 2.4, 2.9, 3.4].map((ly): Part => box(1.45, ly, -1.2, 0.3, 0.05, 0.05, 0x6e6a64)),
    box(1.31, 2.15, -1.2, 0.05, 3.2, 0.05, 0x5c5852),
    box(1.59, 2.15, -1.2, 0.05, 3.2, 0.05, 0x5c5852),
    { shape: "cyl", x: 1.45, y: 4.62, z: -2.2, sx: 0.1, sy: 0.3, sz: 0.1, color: 0x5c5852 },
    { shape: "cyl", x: 2.3, y: 2.0, z: -2.9, sx: 0.1, sy: 3.4, sz: 0.1, color: 0x7c848a },
    { shape: "cyl", x: 1.95, y: 3.75, z: -2.9, sx: 0.1, sy: 0.8, sz: 0.1, color: 0x7c848a, rz: Math.PI / 2 },
    // Windmill: cross bracing between legs
    box(3.35, 1.5, -1.78, 0.8, 0.07, 0.07, wood, { rz: 0.7 }),
    box(3.35, 1.5, -2.52, 0.8, 0.07, 0.07, wood, { rz: -0.7 }),
  ];
}

function farmWheatParts(): Part[] {
  const parts: Part[] = [
    // Rich meadow base
    box(0, 0.1, 0, 9.2, 0.2, 8.6, 0x6d8f3c),
    // Two neatly plowed golden wheat plots with soil borders
    box(-2.2, 0.16, 2.0, 4.1, 0.12, 4.1, 0x7d5e3b),
    box(2.3, 0.16, 2.0, 3.8, 0.12, 4.1, 0x7d5e3b),
    ...barnAndSiloParts(),
    // Rolled cylindrical hay bales
    { shape: "cyl", x: 1.35, y: 0.48, z: 0.55, sx: 0.34, sy: 0.72, sz: 0.34, color: 0xe2c060, rz: Math.PI / 2 },
    { shape: "cyl", x: 2.25, y: 0.48, z: 0.65, sx: 0.34, sy: 0.72, sz: 0.34, color: 0xd9b350, rz: Math.PI / 2 },
    { shape: "cyl", x: 1.8, y: 0.98, z: 0.6, sx: 0.32, sy: 0.7, sz: 0.32, color: 0xebd076, rz: Math.PI / 2 },
    // Wooden post-and-rail roadside fence
    box(0, 0.48, 4.12, 8.6, 0.08, 0.08, 0x8f663e),
    box(0, 0.72, 4.12, 8.6, 0.08, 0.08, 0x8f663e),
  ];
  // Ordered golden wheat crop rows
  for (let i = 0; i < 5; i += 1) {
    const z = 0.45 + i * 0.78;
    parts.push(box(-2.2, 0.34, z, 3.7, 0.34, 0.46, i % 2 === 0 ? 0xdec05a : 0xd2b14c));
  }
  for (let i = 0; i < 4; i += 1) {
    const z = 1.25 + i * 0.78;
    parts.push(box(2.3, 0.32, z, 3.3, 0.3, 0.44, i % 2 === 0 ? 0xc8bf52 : 0xd9c85e));
  }
  // Fence posts
  for (let x = -4.2; x <= 4.21; x += 1.4) {
    parts.push(box(x, 0.5, 4.12, 0.12, 0.76, 0.12, 0x734e2e));
  }
  // 0.178: green tractor parked by the barn + square straw bales
  parts.push(
    box(0.55, 0.62, -0.05, 1.25, 0.5, 0.72, 0x3f7a3a),
    box(0.15, 0.98, -0.05, 0.5, 0.3, 0.62, 0x356a32),
    box(1.0, 1.12, -0.05, 0.62, 0.62, 0.66, 0x3f7a3a),
    box(1.0, 1.2, 0.29, 0.5, 0.42, 0.04, WIN),
    box(1.0, 1.2, -0.39, 0.5, 0.42, 0.04, WIN),
    box(1.0, 1.48, -0.05, 0.76, 0.08, 0.8, 0x2d5528),
    { shape: "cyl", x: 0.78, y: 1.25, z: 0.2, sx: 0.05, sy: 0.5, sz: 0.05, color: 0x3a3d40 },
    { shape: "cyl", x: 0.05, y: 0.42, z: 0.36, sx: 0.22, sy: 0.14, sz: 0.22, color: 0x26282a, rx: Math.PI / 2 },
    { shape: "cyl", x: 0.05, y: 0.42, z: -0.46, sx: 0.22, sy: 0.14, sz: 0.22, color: 0x26282a, rx: Math.PI / 2 },
    { shape: "cyl", x: 1.05, y: 0.58, z: 0.4, sx: 0.4, sy: 0.2, sz: 0.4, color: 0x26282a, rx: Math.PI / 2 },
    { shape: "cyl", x: 1.05, y: 0.58, z: -0.5, sx: 0.4, sy: 0.2, sz: 0.4, color: 0x26282a, rx: Math.PI / 2 },
    { shape: "cyl", x: 1.05, y: 0.58, z: 0.51, sx: 0.18, sy: 0.03, sz: 0.18, color: 0xd8c26a, rx: Math.PI / 2 },
    { shape: "cyl", x: 1.05, y: 0.58, z: -0.61, sx: 0.18, sy: 0.03, sz: 0.18, color: 0xd8c26a, rx: Math.PI / 2 },
    box(3.3, 0.46, 3.55, 0.8, 0.5, 0.55, 0xd9b350),
    box(3.3, 0.46, 3.55, 0.82, 0.08, 0.57, 0xb8923c),
    box(2.45, 0.46, 3.6, 0.8, 0.5, 0.55, 0xe2c060),
    box(2.9, 0.94, 3.57, 0.8, 0.46, 0.55, 0xd2ad4c),
  );
  return parts;
}

function farmHerdParts(): Part[] {
  const parts: Part[] = [
    box(0, 0.1, 0, 9.2, 0.2, 8.6, 0x5f8a45),
    box(-2.0, 0.16, 1.9, 4.2, 0.12, 4.2, 0x6fa05a),
    box(2.3, 0.16, 1.8, 3.6, 0.12, 3.9, 0x78a862),
    // Wooden paddock rails
    box(-4.0, 0.52, 1.9, 0.12, 0.72, 4.1, 0x8a643d),
    box(0.05, 0.52, 1.9, 0.12, 0.72, 4.1, 0x8a643d),
    box(-2.0, 0.52, -0.15, 4.1, 0.72, 0.12, 0x8a643d),
    box(-2.0, 0.52, 3.95, 4.1, 0.72, 0.12, 0x8a643d),
    // Water trough
    box(-0.7, 0.38, 0.65, 1.2, 0.38, 0.55, 0x785535),
    box(-0.7, 0.54, 0.65, 1.04, 0.08, 0.4, 0x4ca2d8),
    // Grazing cows & sheep
    box(-2.6, 0.56, 2.2, 0.52, 0.5, 0.95, 0xf0eae0),
    box(-2.6, 0.62, 2.75, 0.36, 0.36, 0.34, 0x3b3530),
    box(-1.3, 0.52, 1.5, 0.48, 0.46, 0.88, 0x9c6d44),
    box(-1.3, 0.58, 1.98, 0.34, 0.34, 0.32, 0x6b4628),
    { shape: "sphere", x: 2.1, y: 0.44, z: 2.1, sx: 0.36, sy: 0.34, sz: 0.44, color: 0xf5f0e6 },
    { shape: "sphere", x: 2.9, y: 0.42, z: 1.4, sx: 0.32, sy: 0.3, sz: 0.4, color: 0xebe5d8 },
    { shape: "sphere", x: 2.6, y: 0.42, z: 2.8, sx: 0.33, sy: 0.31, sz: 0.42, color: 0xf2ede2 },
    ...barnAndSiloParts(),
  ];
  // 0.178: paddock posts, second rail & hay feeder
  for (const [px, pz] of [[-4.0, -0.15], [-4.0, 1.9], [-4.0, 3.95], [0.05, -0.15], [0.05, 1.9], [0.05, 3.95], [-2.0, -0.15], [-2.0, 3.95]] as const) {
    parts.push(box(px, 0.56, pz, 0.16, 0.9, 0.16, 0x6e4c2c));
  }
  parts.push(
    box(-4.0, 0.82, 1.9, 0.08, 0.08, 4.1, 0x9a7044),
    box(0.05, 0.82, 1.9, 0.08, 0.08, 4.1, 0x9a7044),
    box(-2.0, 0.82, -0.15, 4.1, 0.08, 0.08, 0x9a7044),
    box(-2.0, 0.82, 3.95, 4.1, 0.08, 0.08, 0x9a7044),
    box(-3.3, 0.42, 0.6, 0.9, 0.42, 0.6, 0x7d5a36),
    box(-3.3, 0.66, 0.6, 0.76, 0.16, 0.48, 0xe2c060),
  );
  return parts;
}

function farmIrrigationParts(): Part[] {
  return [
    box(-2.2, 0.22, 0.2, 3.6, 0.08, 0.28, 0x3d88c8),
    box(2.4, 0.22, 0.4, 3.0, 0.08, 0.28, 0x3d88c8),
    box(0.1, 0.22, 1.8, 0.28, 0.08, 3.6, 0x4a9ad4),
    { shape: "cyl", x: -3.2, y: 0.7, z: 1.8, sx: 0.12, sy: 1.0, sz: 0.12, color: 0x6e7c86 },
    { shape: "cyl", x: 3.2, y: 0.7, z: 1.5, sx: 0.12, sy: 1.0, sz: 0.12, color: 0x6e7c86 },
  ];
}

function farmSiloParts(): Part[] {
  return [
    { shape: "cyl", x: 3.55, y: 2.7, z: 0.1, sx: 1.08, sy: 4.8, sz: 1.08, color: 0xdfd1b2 },
    { shape: "sphere", x: 3.55, y: 5.1, z: 0.1, sx: 1.12, sy: 0.76, sz: 1.12, color: 0x4c6e5d },
    box(3.55, 0.35, 0.1, 1.45, 0.35, 1.45, 0x6e6258),
    // 0.178: ladder, bands & cap vent
    box(3.42, 2.7, 1.2, 0.05, 4.6, 0.05, 0x5c5852),
    box(3.68, 2.7, 1.2, 0.05, 4.6, 0.05, 0x5c5852),
    ...[1.0, 1.7, 2.4, 3.1, 3.8, 4.5].map((ly): Part => box(3.55, ly, 1.22, 0.3, 0.05, 0.04, 0x6e6a64)),
    { shape: "cyl", x: 3.55, y: 1.6, z: 0.1, sx: 1.11, sy: 0.08, sz: 1.11, color: 0x8a7e68 },
    { shape: "cyl", x: 3.55, y: 3.6, z: 0.1, sx: 1.11, sy: 0.08, sz: 1.11, color: 0x8a7e68 },
    { shape: "cyl", x: 3.55, y: 5.9, z: 0.1, sx: 0.12, sy: 0.26, sz: 0.12, color: 0x3d584a },
  ];
}

export function modelForService(kind: number): { key: string; height: number } | null {
  if (kind === ServiceKind.Power) return { key: "power", height: CATALOG.power.height };
  if (kind === ServiceKind.Water) return { key: "waterworks", height: CATALOG.waterworks.height };
  if (kind === ServiceKind.School) return { key: "school", height: CATALOG.school.height };
  if (kind === ServiceKind.Clinic) return { key: "clinic", height: CATALOG.clinic.height };
  if (kind === ServiceKind.Police) return { key: "police", height: CATALOG.police.height };
  if (kind === ServiceKind.Fire) return { key: "fire", height: CATALOG.fire.height };
  if (kind === ServiceKind.Park) return { key: "park", height: CATALOG.park.height };
  if (kind === ServiceKind.University) return { key: "university", height: CATALOG.university.height };
  if (kind === ServiceKind.Airport) return { key: "airport", height: CATALOG.airport.height };
  if (kind === ServiceKind.Harbor) return { key: "harbor", height: CATALOG.harbor.height };
  if (kind === ServiceKind.Wheel) return { key: "wheel", height: CATALOG.wheel.height };
  if (kind === ServiceKind.CityHall) return { key: "cityhall", height: CATALOG.cityhall.height };
  if (kind === ServiceKind.Tower) return { key: "tvtower", height: CATALOG.tvtower.height };
  if (kind === ServiceKind.ZooSavanna) return { key: "zooSavanne", height: CATALOG.zooSavanne.height };
  if (kind === ServiceKind.ZooForest) return { key: "zooWald", height: CATALOG.zooWald.height };
  if (kind === ServiceKind.ZooWater) return { key: "zooWasser", height: CATALOG.zooWasser.height };
  if (kind === ServiceKind.ZooPolar) return { key: "zooPolar", height: CATALOG.zooPolar.height };
  if (kind === ServiceKind.ZooMeadow) return { key: "zooWiese", height: CATALOG.zooWiese.height };
  if (kind === ServiceKind.Tierpark) return { key: "tierpark", height: CATALOG.tierpark.height };
  if (kind === ServiceKind.Logistics) return { key: "logistics", height: CATALOG.logistics.height };
  if (kind === ServiceKind.Construction) return { key: "construction", height: CATALOG.construction.height };
  if (kind === ServiceKind.Supermarket) return { key: "supermarket", height: CATALOG.supermarket.height };
  if (kind === ServiceKind.GasStation) return { key: "gasStation", height: CATALOG.gasStation.height };
  if (kind === ServiceKind.SkiLift) return { key: "skiLift", height: CATALOG.skiLift.height };
  if (kind === ServiceKind.SkiLodge) return { key: "skiLodge", height: CATALOG.skiLodge.height };
  if (kind === ServiceKind.SkiRental) return { key: "skiRental", height: CATALOG.skiRental.height };
  if (kind === ServiceKind.SnowCannon) return { key: "snowCannon", height: CATALOG.snowCannon.height };
  if (kind === ServiceKind.FunparkKicker) return { key: "fpKicker", height: CATALOG.fpKicker.height };
  if (kind === ServiceKind.FunparkRail) return { key: "fpRail", height: CATALOG.fpRail.height };
  if (kind === ServiceKind.FunparkBox) return { key: "fpBox", height: CATALOG.fpBox.height };
  if (kind === ServiceKind.FunparkPipe) return { key: "fpPipe", height: CATALOG.fpPipe.height };
  return null;
}


/** 0.207: Sessellift-Talstation — Holz-/Stahl-Station mit Antriebsrad, Kassenhäuschen & Schneehaube. */
function skiLiftParts(): Part[] {
  const timber = 0x7b4e2d;
  const timberDark = 0x4f301a;
  const steel = 0x5c6670;
  const red = 0xd9452c;
  const green = 0x213f33;
  const snow = 0xf2f6fa;
  const gold = 0xf2b33d;
  return [
    // Concrete & wooden deck base
    box(0, 0.16, 0, 8.6, 0.32, 8.2, 0x8d9398),
    box(0, 0.34, 1.4, 7.2, 0.08, 3.8, timber),
    // Operator ticket booth (left)
    box(-2.5, 1.65, -0.6, 2.6, 2.6, 3.4, timber),
    box(-2.5, 1.85, 1.12, 1.7, 1.1, 0.08, 0x9bd2e8),
    box(-2.5, 3.12, -0.6, 3.1, 0.28, 3.9, timberDark),
    box(-2.5, 3.3, -0.6, 2.95, 0.18, 3.75, snow),
    // Steel lift portal frame & bullwheel housing
    box(1.1, 2.6, -1.6, 0.42, 4.9, 0.42, steel),
    box(1.1, 2.6, 1.2, 0.42, 4.9, 0.42, steel),
    box(1.1, 4.85, -0.2, 3.8, 0.46, 3.8, green),
    box(1.1, 5.18, -0.2, 3.5, 0.24, 3.5, snow),
    // Red bullwheel (Umlenkscheibe)
    { shape: "cyl", x: 1.1, y: 4.35, z: -0.2, sx: 2.9, sy: 0.22, sz: 2.9, color: red },
    { shape: "cyl", x: 1.1, y: 4.35, z: -0.2, sx: 0.84, sy: 0.55, sz: 0.84, color: steel },
    // Parkschild sign board
    box(-2.5, 2.72, 1.16, 2.2, 0.42, 0.08, green),
    box(-2.5, 2.72, 1.21, 1.8, 0.18, 0.05, gold),
    // Safety barrier posts
    box(-0.6, 0.85, 2.8, 0.12, 1.0, 0.12, red),
    box(2.8, 0.85, 2.8, 0.12, 1.0, 0.12, red),
    box(1.1, 1.15, 2.8, 3.4, 0.08, 0.08, gold),
  ];
}

/** 0.207: Berghütte / Après-Ski — alpines Holz-/Stein-Chalet mit leuchtenden Fenstern, Terrasse & Schneedach. */
function skiLodgeParts(): Part[] {
  const stone = 0x7a7d80;
  const timber = 0x8a5832;
  const timberDark = 0x4d2e19;
  const roof = 0x3b2820;
  const snow = 0xf4f8fc;
  const warmGlow = 0xffcf70;
  const green = 0x213f33;
  const red = 0xd9452c;
  return [
    // Stone alpine foundation & sunny timber terrace
    box(0, 0.42, -0.8, 7.8, 0.84, 5.6, stone),
    box(0, 0.28, 2.9, 8.2, 0.36, 2.4, timber),
    // Terrace wooden railing
    box(-3.9, 0.9, 3.9, 0.14, 0.95, 0.14, timberDark),
    box(0, 0.9, 3.9, 0.14, 0.95, 0.14, timberDark),
    box(3.9, 0.9, 3.9, 0.14, 0.95, 0.14, timberDark),
    box(0, 1.25, 3.9, 7.9, 0.12, 0.12, timberDark),
    // Main chalet timber body
    box(0, 2.25, -0.8, 7.4, 2.85, 5.2, timber),
    // Warm glowing alpine windows
    box(-2.1, 2.15, 1.82, 1.45, 1.15, 0.1, warmGlow),
    box(2.1, 2.15, 1.82, 1.45, 1.15, 0.1, warmGlow),
    box(0, 1.8, 1.82, 1.2, 1.85, 0.12, timberDark),
    box(-3.72, 2.15, -0.8, 0.1, 1.15, 1.5, warmGlow),
    box(3.72, 2.15, -0.8, 0.1, 1.15, 1.5, warmGlow),
    // Pitched chalet roof with thick snow blanket
    { shape: "box", x: -2.15, y: 4.35, z: -0.8, sx: 4.6, sy: 0.24, sz: 6.2, color: roof, rz: 0.42 },
    { shape: "box", x: 2.15, y: 4.35, z: -0.8, sx: 4.6, sy: 0.24, sz: 6.2, color: roof, rz: -0.42 },
    { shape: "box", x: -2.1, y: 4.55, z: -0.8, sx: 4.45, sy: 0.26, sz: 6.1, color: snow, rz: 0.42 },
    { shape: "box", x: 2.1, y: 4.55, z: -0.8, sx: 4.45, sy: 0.26, sz: 6.1, color: snow, rz: -0.42 },
    // Stone chimney with snow cap
    box(2.3, 4.9, -2.2, 0.95, 2.2, 0.95, stone),
    box(2.3, 6.05, -2.2, 1.05, 0.18, 1.05, snow),
    // Après-ski terrace umbrella & picnic bench
    box(-2.2, 0.78, 2.9, 1.7, 0.12, 0.85, timberDark),
    { shape: "cyl", x: -2.2, y: 1.75, z: 2.9, sx: 0.12, sy: 2.1, sz: 0.12, color: timberDark },
    { shape: "cone", x: -2.2, y: 2.85, z: 2.9, sx: 1.55, sy: 0.55, sz: 1.55, color: red },
    // Signboard
    box(0, 3.25, 1.88, 3.2, 0.48, 0.1, green),
    box(0, 3.25, 1.94, 2.6, 0.2, 0.05, 0xf2b33d),
  ];
}

/** 0.207: Equipment-Verleih — alpiner Snowboard- & Ski-Shop mit Board-Racks draußen. */
function skiRentalParts(): Part[] {
  const cream = 0xf3e9d2;
  const timber = 0x7c502f;
  const green = 0x213f33;
  const red = 0xd9452c;
  const gold = 0xf2b33d;
  const snow = 0xf2f6fa;
  return [
    box(0, 0.14, 0, 8.2, 0.28, 7.6, 0x91969a),
    box(0, 1.65, -0.7, 6.8, 2.75, 4.4, cream),
    box(0, 0.55, -0.7, 6.95, 0.6, 4.55, timber),
    // Storefront glass & awning
    box(-1.5, 1.65, 1.52, 2.2, 1.55, 0.08, 0x9ad1e6),
    box(1.5, 1.45, 1.52, 1.35, 1.95, 0.1, green),
    box(0, 2.72, 1.95, 6.9, 0.16, 1.1, red),
    // Sloped snow-covered roof
    box(0, 3.18, -0.7, 7.4, 0.34, 5.1, green),
    box(0, 3.45, -0.7, 7.2, 0.26, 4.9, snow),
    // Sign
    box(0, 3.82, 1.45, 3.6, 0.58, 0.16, green),
    box(0, 3.82, 1.55, 3.1, 0.22, 0.05, gold),
    // Outdoor snowboard rack with colorful boards
    box(-2.4, 0.85, 2.7, 2.6, 0.12, 0.7, timber),
    box(-3.2, 1.18, 2.7, 0.28, 1.55, 0.08, red),
    box(-2.6, 1.2, 2.7, 0.28, 1.58, 0.08, gold),
    box(-2.0, 1.16, 2.7, 0.28, 1.52, 0.08, 0x2e86c1),
    box(-1.4, 1.2, 2.7, 0.28, 1.58, 0.08, green),
  ];
}

/** 0.207: Schneekanone — alpine Propellermaschine auf Stützgestell mit Turbinenrohr & Statusleuchte. */
function snowCannonParts(): Part[] {
  const yellow = 0xeab630;
  const green = 0x213f33;
  const steel = 0x5c6670;
  const dark = 0x2c3338;
  return [
    // Heavy sled base & tripod legs
    box(0, 0.14, 0, 2.8, 0.22, 2.8, dark),
    box(-1.1, 0.24, 0, 0.26, 0.16, 3.1, steel),
    box(1.1, 0.24, 0, 0.26, 0.16, 3.1, steel),
    { shape: "cyl", x: 0, y: 0.95, z: 0, sx: 0.56, sy: 1.5, sz: 0.56, color: green },
    // Control cabinet
    box(-0.95, 1.05, -0.45, 0.7, 1.1, 0.65, green),
    box(-0.95, 1.65, -0.45, 0.22, 0.22, 0.22, yellow),
    // Tilted fan-gun turbine barrel
    { shape: "cyl", x: 0, y: 2.05, z: 0.35, sx: 0.66, sy: 2.15, sz: 0.66, color: yellow, rx: 1.18 },
    { shape: "cyl", x: 0, y: 2.48, z: 1.25, sx: 0.74, sy: 0.28, sz: 0.74, color: steel, rx: 1.18 },
    { shape: "cyl", x: 0, y: 1.65, z: -0.55, sx: 0.56, sy: 0.4, sz: 0.56, color: dark, rx: 1.18 },
  ];
}

/** 0.207: Funpark-Kicker — geformte Schneerampe mit Absprungkante & Parkschild-Bannern. */
function fpKickerParts(): Part[] {
  const snow = 0xf4f8fc;
  const snowShade = 0xdce7f2;
  const red = 0xd9452c;
  const gold = 0xf2b33d;
  const green = 0x213f33;
  return [
    // Sculpted snow kicker ramp (sloped takeoff toward +Z)
    box(0, 0.22, -2.1, 5.2, 0.44, 2.6, snowShade),
    box(0, 0.58, -0.5, 5.2, 1.15, 2.4, snow),
    { shape: "box", x: 0, y: 1.08, z: 0.4, sx: 5.1, sy: 0.36, sz: 5.8, color: snow, rx: -0.32 },
    box(0, 1.05, 1.85, 5.2, 2.05, 2.1, snowShade),
    // Side safety banners (Parkschild colors)
    box(-2.72, 1.25, 0.6, 0.14, 0.75, 4.4, green),
    box(-2.78, 1.25, 0.6, 0.05, 0.35, 3.6, red),
    box(2.72, 1.25, 0.6, 0.14, 0.75, 4.4, green),
    box(2.78, 1.25, 0.6, 0.05, 0.35, 3.6, gold),
    // Lip markers
    box(-2.6, 2.35, 2.75, 0.12, 1.1, 0.12, red),
    box(2.6, 2.35, 2.75, 0.12, 1.1, 0.12, red),
  ];
}

/** 0.207: Funpark-Rail — Stahl-Grind-Rail auf Schneesockel mit Signal-Endkappen. */
function fpRailParts(): Part[] {
  const snow = 0xf0f5fa;
  const steel = 0xd6dde4;
  const red = 0xd9452c;
  const gold = 0xf2b33d;
  const dark = 0x2b333a;
  return [
    // Compact snow deck & entry ramp
    box(0, 0.18, 0, 2.8, 0.36, 8.8, snow),
    // Steel support legs
    box(0, 0.75, -3.4, 0.22, 1.1, 0.22, dark),
    box(0, 0.75, 0, 0.22, 1.1, 0.22, dark),
    box(0, 0.75, 3.4, 0.22, 1.1, 0.22, dark),
    // Main round/square grind rail bar
    box(0, 1.32, 0, 0.22, 0.18, 8.2, steel),
    box(0, 1.36, -3.95, 0.26, 0.22, 0.36, red),
    box(0, 1.36, 3.95, 0.26, 0.22, 0.36, gold),
  ];
}

/** 0.207: Funpark-Funbox — breite Snowpark-Box für 50-50 & Boardslide Grinds. */
function fpBoxParts(): Part[] {
  const snow = 0xf0f5fa;
  const topPoly = 0x213f33;
  const stripe = 0xf2b33d;
  const red = 0xd9452c;
  const steel = 0xcfd7df;
  return [
    box(0, 0.18, 0, 4.0, 0.36, 8.8, snow),
    // Box body
    box(0, 0.78, 0, 2.2, 1.0, 7.6, topPoly),
    box(0, 0.78, 0, 2.28, 0.24, 7.2, stripe),
    // Smooth steel/poly top slide plate with metal coping edges
    box(0, 1.32, 0, 2.26, 0.12, 7.7, steel),
    box(-1.12, 1.35, 0, 0.08, 0.14, 7.75, red),
    box(1.12, 1.35, 0, 0.08, 0.14, 7.75, red),
    // Entry & exit snow lips
    { shape: "box", x: 0, y: 0.65, z: -4.2, sx: 2.3, sy: 0.24, sz: 1.4, color: snow, rx: -0.45 },
    { shape: "box", x: 0, y: 0.65, z: 4.2, sx: 2.3, sy: 0.24, sz: 1.4, color: snow, rx: 0.45 },
  ];
}

/** 0.207: Funpark-Halfpipe / Quarterpipe — geschwungene Schneewand mit roter Coping-Rail. */
function fpPipeParts(): Part[] {
  const snow = 0xf4f8fc;
  const snowShade = 0xdbe6f1;
  const red = 0xd9452c;
  const green = 0x213f33;
  const gold = 0xf2b33d;
  return [
    // Flat bottom deck
    box(0, 0.18, 0, 8.4, 0.36, 8.4, snowShade),
    // Left curved snow wall
    box(-3.5, 1.55, 0, 1.6, 2.9, 8.2, snow),
    { shape: "box", x: -2.55, y: 1.25, z: 0, sx: 1.4, sy: 2.4, sz: 8.1, color: snow, rz: -0.46 },
    // Right curved snow wall
    box(3.5, 1.55, 0, 1.6, 2.9, 8.2, snow),
    { shape: "box", x: 2.55, y: 1.25, z: 0, sx: 1.4, sy: 2.4, sz: 8.1, color: snow, rz: 0.46 },
    // Red coping rails on both top edges
    box(-2.85, 3.02, 0, 0.16, 0.16, 8.2, red),
    box(2.85, 3.02, 0, 0.16, 0.16, 8.2, red),
    // Parkschild side trim
    box(-4.32, 1.75, 0, 0.1, 0.8, 6.8, green),
    box(-4.38, 1.75, 0, 0.04, 0.28, 5.8, gold),
    box(4.32, 1.75, 0, 0.1, 0.8, 6.8, green),
    box(4.38, 1.75, 0, 0.04, 0.28, 5.8, gold),
  ];
}

/** 0.204: Supermarkt — moderner Nahversorger mit gestreifter Markise, Einkaufswagen-Box, Parkstreifen & Dachschild. */
function supermarketParts(): Part[] {
  const cream = 0xf3e9d2;
  const darkGreen = 0x213f33;
  const red = 0xd9452c;
  const glass = 0x8cc2d8;
  const asphalt = 0x4b5154;
  const parts: Part[] = [
    // Concrete & parking apron
    box(0, 0.11, 0, 9.4, 0.22, 9.2, 0x9b9589),
    box(0, 0.23, 2.55, 8.6, 0.04, 3.6, asphalt),
    // Parking bay white stripes
    box(-3.2, 0.26, 2.8, 0.1, 0.02, 2.5, 0xeee8d8),
    box(-1.6, 0.26, 2.8, 0.1, 0.02, 2.5, 0xeee8d8),
    box(0.0, 0.26, 2.8, 0.1, 0.02, 2.5, 0xeee8d8),
    box(1.6, 0.26, 2.8, 0.1, 0.02, 2.5, 0xeee8d8),
    // Main market hall (rear)
    box(-0.3, 1.75, -1.55, 7.6, 3.0, 4.4, cream),
    // Dark green base plinth & roofline fascia
    box(-0.3, 0.4, -1.55, 7.72, 0.34, 4.52, darkGreen),
    box(-0.3, 3.32, -1.55, 7.82, 0.36, 4.62, darkGreen),
    box(-0.3, 3.56, -1.55, 7.5, 0.14, 4.3, 0x6f7572),
    // Large storefront glass windows & sliding entrance
    box(-2.45, 1.55, 0.67, 2.1, 1.8, 0.08, glass),
    box(1.85, 1.55, 0.67, 2.1, 1.8, 0.08, glass),
    box(-0.3, 1.35, 0.68, 1.6, 2.0, 0.1, 0x6ca9c4),
    box(-0.3, 1.35, 0.72, 0.08, 2.0, 0.06, darkGreen),
    // Striped red & cream awning (Markise)
    ...Array.from({ length: 8 }, (_, i): Part =>
      box(-3.1 + i * 0.8, 2.68, 1.15, 0.78, 0.14, 1.05, i % 2 === 0 ? red : cream),
    ),
    // Roofline sign board (MARKT)
    box(-0.3, 3.92, 0.52, 4.4, 0.76, 0.24, darkGreen),
    box(-0.3, 3.92, 0.65, 4.0, 0.52, 0.06, red),
    box(-0.3, 3.92, 0.69, 3.2, 0.22, 0.05, 0xf2b33d),
    // Shopping cart corral (Einkaufswagen-Box) on right front
    box(3.35, 0.75, 2.25, 1.55, 0.08, 1.9, 0x8fa7b3),
    box(2.62, 0.72, 1.35, 0.08, 1.0, 0.08, 0x5c686e),
    box(4.08, 0.72, 1.35, 0.08, 1.0, 0.08, 0x5c686e),
    box(2.62, 0.72, 3.15, 0.08, 1.0, 0.08, 0x5c686e),
    box(4.08, 0.72, 3.15, 0.08, 1.0, 0.08, 0x5c686e),
    box(3.35, 1.24, 2.25, 1.62, 0.1, 1.98, 0x3b6c88),
    // Mini shopping carts inside corral
    box(3.1, 0.56, 2.0, 0.36, 0.38, 0.62, 0xcbd4d8),
    box(3.6, 0.56, 2.3, 0.36, 0.38, 0.62, 0xcbd4d8),
    // Side planters / bushes
    box(-4.1, 0.48, 0.9, 0.7, 0.44, 0.7, 0x6f5946),
    { shape: "sphere", x: -4.1, y: 0.92, z: 0.9, sx: 0.52, sy: 0.46, sz: 0.52, color: 0x457d4b },
    // Rooftop AC unit
    box(-2.4, 3.8, -2.2, 1.1, 0.46, 0.95, 0xb8b2a5),
  ];
  return parts;
}

/** 0.204: Tankstelle — Überdachung, zwei Zapfsäulen-Inseln, Preistafel-Totem & kleiner Shop. */
function gasStationParts(): Part[] {
  const asphalt = 0x3e4447;
  const cream = 0xf1e7d2;
  const red = 0xe2452b;
  const gold = 0xf2b33d;
  const dark = 0x1e2e28;
  const glass = 0x8cc2d8;
  const parts: Part[] = [
    // Asphalt forecourt pad
    box(0, 0.11, 0, 9.4, 0.22, 9.2, 0x7b7870),
    box(0, 0.23, 0.3, 8.8, 0.05, 8.2, asphalt),
    // Yellow drive-through guide stripes
    box(-3.6, 0.26, 0.6, 0.14, 0.02, 5.2, gold),
    box(3.6, 0.26, 0.6, 0.14, 0.02, 5.2, gold),
    // Small convenience shop (rear)
    box(-0.6, 1.45, -2.75, 5.8, 2.4, 2.6, cream),
    box(-0.6, 2.74, -2.75, 6.0, 0.28, 2.8, dark),
    box(-0.6, 2.9, -2.75, 6.05, 0.12, 2.84, red),
    box(-1.6, 1.35, -1.43, 2.4, 1.45, 0.08, glass),
    box(0.85, 1.2, -1.43, 1.0, 1.75, 0.08, 0x5c9ab5),
    // Cantilevered canopy (Überdachung) over fuel islands
    box(-0.4, 3.45, 1.15, 6.8, 0.34, 4.3, cream),
    box(-0.4, 3.66, 1.15, 6.92, 0.16, 4.42, red),
    box(-0.4, 3.32, 1.15, 6.88, 0.1, 4.36, gold),
    // Steel support pillars
    box(-2.1, 1.82, 1.15, 0.34, 3.15, 0.34, dark),
    box(1.3, 1.82, 1.15, 0.34, 3.15, 0.34, dark),
    // Pump island 1 (left)
    box(-2.1, 0.36, 1.15, 0.95, 0.24, 2.5, 0xb5afa3),
    box(-2.1, 1.05, 0.45, 0.56, 1.18, 0.44, red),
    box(-2.1, 1.22, 0.45, 0.44, 0.36, 0.47, cream),
    box(-2.1, 1.05, 1.85, 0.56, 1.18, 0.44, red),
    box(-2.1, 1.22, 1.85, 0.44, 0.36, 0.47, cream),
    // Pump island 2 (right)
    box(1.3, 0.36, 1.15, 0.95, 0.24, 2.5, 0xb5afa3),
    box(1.3, 1.05, 0.45, 0.56, 1.18, 0.44, red),
    box(1.3, 1.22, 0.45, 0.44, 0.36, 0.47, cream),
    box(1.3, 1.05, 1.85, 0.56, 1.18, 0.44, red),
    box(1.3, 1.22, 1.85, 0.44, 0.36, 0.47, cream),
    // Roadside price totem (Preistafel) on front-right
    box(3.85, 2.25, 3.3, 1.05, 4.1, 0.34, dark),
    box(3.85, 3.85, 3.49, 0.92, 0.65, 0.05, red),
    box(3.85, 3.05, 3.49, 0.86, 0.42, 0.05, gold),
    box(3.85, 2.45, 3.49, 0.86, 0.42, 0.05, 0xf3e9d2),
    box(3.85, 1.85, 3.49, 0.86, 0.42, 0.05, 0x5cbf6e),
  ];
  return parts;
}

/** 0.178: Baufirma — Büro-/Werkstattgebäude mit Satteldach, überdachtes Materiallager, Baukran, Bauzaun, Mulde & Bagger. */
function constructionCompanyParts(): Part[] {
  const yellow = 0xe6b02e;
  const black = 0x2b2b2a;
  const cream = 0xf1e6cf;
  const green = 0x2c5542;
  const timber = 0x7a5430;
  const parts: Part[] = [
    // Gravel & concrete construction yard pad with compacted drive lane
    box(0, 0.12, 0, 9.2, 0.24, 9.0, 0x827b70),
    box(0, 0.25, 0, 8.6, 0.04, 8.4, 0x938c7f),
    box(0.2, 0.27, 2.4, 3.2, 0.02, 3.6, 0x8a8376),

    // ---- Büro & Werkstatt (rear-left) with closed gable roof ----
    box(-2.05, 0.4, -2.25, 4.35, 0.32, 3.15, 0x8c857a),
    box(-2.05, 1.62, -2.25, 4.15, 2.2, 2.95, cream),
    // Timber corner posts
    box(-4.1, 1.62, -0.8, 0.14, 2.2, 0.14, timber),
    box(0.0, 1.62, -0.8, 0.14, 2.2, 0.14, timber),
    box(-4.1, 1.62, -3.7, 0.14, 2.2, 0.14, timber),
    box(0.0, 1.62, -3.7, 0.14, 2.2, 0.14, timber),
    ...pitch(0x3b5246, { x: -2.05, z: -2.25, width: 4.6, half: 1.62, wallTop: 2.72, eave: 0.34, angle: 0.52, ridgeColor: 0x283a30, gableColor: cream, gableWidth: 4.05 }),
    // Black-yellow warning band along the front wall under the eaves
    box(-2.05, 2.5, -0.75, 4.17, 0.26, 0.06, yellow),
  ];
  for (let i = 0; i < 7; i += 1) {
    parts.push(box(-3.85 + i * 0.6, 2.5, -0.71, 0.28, 0.26, 0.04, black));
  }
  parts.push(
    // Framed windows with mullions, sills & shutters (front)
    box(-3.15, 1.55, -0.76, 1.2, 0.98, 0.08, 0xf7f1e4),
    box(-3.15, 1.55, -0.72, 1.0, 0.8, 0.06, WIN),
    box(-3.15, 1.55, -0.68, 0.06, 0.8, 0.04, 0xf7f1e4),
    box(-3.15, 1.55, -0.68, 1.0, 0.06, 0.04, 0xf7f1e4),
    box(-3.15, 1.0, -0.68, 1.32, 0.1, 0.18, 0xd8ccb4),
    box(-3.85, 1.55, -0.73, 0.2, 0.96, 0.06, green),
    box(-2.45, 1.55, -0.73, 0.2, 0.96, 0.06, green),
    // Side window (left gable side)
    box(-4.15, 1.6, -2.25, 0.08, 0.9, 1.1, 0xf7f1e4),
    box(-4.19, 1.6, -2.25, 0.06, 0.72, 0.92, WIN),
    // Entrance door with frame, step, canopy & lantern
    box(-0.95, 1.25, -0.76, 1.0, 1.9, 0.1, 0x5a3d2a),
    box(-0.95, 2.26, -0.74, 1.2, 0.12, 0.12, 0xf7f1e4),
    box(-1.5, 2.26, -0.74, 0.12, 1.95, 0.12, 0xf7f1e4),
    box(-0.4, 2.26, -0.74, 0.12, 1.95, 0.12, 0xf7f1e4),
    box(-0.95, 1.62, -0.7, 0.62, 0.62, 0.05, WIN),
    box(-0.62, 1.2, -0.68, 0.08, 0.08, 0.06, 0xe2b15a),
    box(-0.95, 0.34, -0.5, 1.3, 0.16, 0.5, 0xb8afa0),
    box(-0.95, 2.5, -0.42, 1.45, 0.1, 0.62, green, { rx: 0.2 }),
    ball(-0.95, 2.3, -0.62, 0.09, LAMP),
    // Firmentafel on the front gable + small roof vent
    box(-2.05, 3.12, -0.66, 2.3, 0.62, 0.08, green),
    box(-2.05, 3.12, -0.61, 2.05, 0.4, 0.04, yellow),
    box(-2.75, 3.12, -0.58, 0.42, 0.22, 0.03, black),
    box(-2.15, 3.12, -0.58, 0.5, 0.22, 0.03, black),
    box(-1.45, 3.12, -0.58, 0.55, 0.22, 0.03, black),
    box(-3.2, 3.75, -2.9, 0.5, 0.7, 0.5, 0x6d675f),
    box(-3.2, 4.12, -2.9, 0.62, 0.1, 0.62, 0x4a4640),

    // ---- Überdachtes Materiallager (rear-right) ----
    box(2.45, 0.3, -2.75, 3.9, 0.12, 2.9, 0x8f887c),
    box(0.75, 1.45, -3.95, 0.18, 2.3, 0.18, timber),
    box(4.15, 1.45, -3.95, 0.18, 2.3, 0.18, timber),
    box(0.75, 1.35, -1.55, 0.18, 2.1, 0.18, timber),
    box(4.15, 1.35, -1.55, 0.18, 2.1, 0.18, timber),
    // Back wall of planks
    box(2.45, 1.4, -4.08, 3.6, 2.1, 0.1, 0x9a6a3e),
    box(2.45, 0.95, -4.02, 3.6, 0.1, 0.06, 0x7a5230),
    box(2.45, 1.55, -4.02, 3.6, 0.1, 0.06, 0x7a5230),
    // Mono-pitch corrugated roof with fascia
    box(2.45, 2.72, -2.75, 4.05, 0.14, 3.05, 0x5d6a62, { rx: -0.12 }),
    box(2.45, 2.5, -1.25, 4.1, 0.22, 0.1, 0x3f4a44),
    // Knee braces
    box(0.75, 2.25, -1.8, 0.1, 0.7, 0.1, timber, { rx: 0.7 }),
    box(4.15, 2.25, -1.8, 0.1, 0.7, 0.1, timber, { rx: 0.7 }),

    // Holzstapel on bearers
    box(1.35, 0.4, -2.9, 0.12, 0.1, 1.9, timber),
    box(2.25, 0.4, -2.9, 0.12, 0.1, 1.9, timber),
    box(1.8, 0.52, -2.9, 1.25, 0.16, 1.9, 0xc49a5c),
    box(1.8, 0.68, -2.9, 1.2, 0.14, 1.85, 0xd2aa6a),
    box(1.8, 0.83, -2.9, 1.22, 0.14, 1.8, 0xc9a060),
    box(1.8, 0.98, -2.9, 1.1, 0.14, 1.75, 0xd8b476),
    // Ziegelpaletten
    box(3.25, 0.42, -3.2, 1.2, 0.12, 1.0, timber),
    box(3.25, 0.72, -3.2, 1.1, 0.48, 0.92, 0xb4543a),
    box(3.25, 0.98, -3.2, 1.1, 0.05, 0.92, 0x8e3e2a),
    box(3.25, 1.2, -3.2, 1.02, 0.4, 0.86, 0xc0603f),
    // Grey block pallet beside bricks
    box(3.3, 0.42, -2.05, 1.1, 0.12, 0.9, timber),
    box(3.3, 0.68, -2.05, 1.0, 0.4, 0.82, 0xa39d92),

    // Betonrohre stacked outside the shelter (right edge)
    { shape: "cyl", x: 3.35, y: 0.62, z: -0.55, sx: 0.34, sy: 1.7, sz: 0.34, color: 0x9aa1a6, rz: Math.PI / 2 },
    { shape: "cyl", x: 3.35, y: 0.62, z: -0.55, sx: 0.24, sy: 1.74, sz: 0.24, color: 0x5e656a, rz: Math.PI / 2 },
    { shape: "cyl", x: 3.35, y: 0.62, z: 0.2, sx: 0.34, sy: 1.7, sz: 0.34, color: 0x8e969b, rz: Math.PI / 2 },
    { shape: "cyl", x: 3.35, y: 0.62, z: 0.2, sx: 0.24, sy: 1.74, sz: 0.24, color: 0x565d62, rz: Math.PI / 2 },
    { shape: "cyl", x: 3.35, y: 1.2, z: -0.18, sx: 0.34, sy: 1.7, sz: 0.34, color: 0xa4aaae, rz: Math.PI / 2 },
    { shape: "cyl", x: 3.35, y: 1.2, z: -0.18, sx: 0.24, sy: 1.74, sz: 0.24, color: 0x5e656a, rz: Math.PI / 2 },

    // Kabeltrommel (upright wooden cable reel)
    { shape: "cyl", x: -0.55, y: 0.78, z: 1.05, sx: 0.52, sy: 0.1, sz: 0.52, color: 0xb98a52, rz: Math.PI / 2 },
    { shape: "cyl", x: -0.05, y: 0.78, z: 1.05, sx: 0.52, sy: 0.1, sz: 0.52, color: 0xb98a52, rz: Math.PI / 2 },
    { shape: "cyl", x: -0.3, y: 0.78, z: 1.05, sx: 0.32, sy: 0.42, sz: 0.32, color: 0x3a3f45, rz: Math.PI / 2 },
    { shape: "cyl", x: -0.59, y: 0.78, z: 1.05, sx: 0.16, sy: 0.04, sz: 0.16, color: 0x6e5236, rz: Math.PI / 2 },

    // ---- Kleiner Baukran (left-front yard) ----
    box(-3.55, 0.36, 1.35, 1.3, 0.24, 1.3, 0x9a948a),
    box(-3.55, 0.52, 1.35, 0.9, 0.12, 0.9, 0x6e6a62),
    // Lattice mast chords
    box(-3.72, 2.75, 1.18, 0.1, 4.4, 0.1, yellow),
    box(-3.38, 2.75, 1.18, 0.1, 4.4, 0.1, yellow),
    box(-3.72, 2.75, 1.52, 0.1, 4.4, 0.1, yellow),
    box(-3.38, 2.75, 1.52, 0.1, 4.4, 0.1, yellow),
    box(-3.55, 4.95, 1.35, 0.5, 0.3, 0.5, 0xd29a1e),
    // Slewing head + counter-jib with ballast
    box(-3.55, 5.25, 1.35, 0.62, 0.42, 0.62, yellow),
    box(-3.55, 5.62, 1.35, 0.12, 0.5, 0.12, yellow),
    box(-3.55, 5.5, 0.35, 0.22, 0.16, 1.5, yellow),
    box(-3.55, 5.36, -0.25, 0.5, 0.36, 0.42, 0x6b6f74),
    // Long jib toward the yard centre with tie bars
    box(-1.55, 5.52, 1.35, 3.6, 0.16, 0.26, yellow),
    box(-2.6, 5.78, 1.35, 0.06, 0.5, 0.06, 0xd29a1e),
    box(-1.5, 5.8, 1.35, 0.06, 0.55, 0.06, 0xd29a1e),
    box(-2.05, 6.02, 1.35, 2.4, 0.04, 0.04, 0x4a4a48),
    box(-3.55, 5.95, 1.35, 0.06, 0.7, 0.06, 0xd29a1e),
    // Trolley, hoist cable & hook block
    box(-0.75, 5.38, 1.35, 0.3, 0.14, 0.34, 0x3b4046),
    box(-0.75, 4.35, 1.35, 0.04, 1.95, 0.04, 0x2c3034),
    box(-0.75, 3.3, 1.35, 0.22, 0.26, 0.18, 0xd23a2c),

    // ---- Gelber Mini-Bagger (center) ----
    box(1.55, 0.42, 0.55, 1.15, 0.34, 2.05, 0x2f3338),
    box(0.82, 0.42, 0.55, 0.26, 0.38, 2.1, 0x24282c),
    box(2.28, 0.42, 0.55, 0.26, 0.38, 2.1, 0x24282c),
    box(1.55, 0.9, 0.45, 1.5, 0.64, 1.6, yellow),
    box(1.55, 0.72, -0.42, 1.3, 0.4, 0.22, 0x3b4046),
    // Cab with roof, glass & beacon
    box(1.2, 1.58, 0.3, 0.95, 0.9, 1.1, yellow),
    box(1.2, 1.62, 0.87, 0.78, 0.66, 0.06, 0x6ba2be),
    box(1.2, 1.62, -0.27, 0.72, 0.6, 0.06, 0x6ba2be),
    box(0.71, 1.62, 0.3, 0.06, 0.62, 0.86, 0x6ba2be),
    box(1.2, 2.08, 0.3, 1.1, 0.1, 1.25, 0xd29a1e),
    { shape: "cyl", x: 1.2, y: 2.2, z: 0.05, sx: 0.08, sy: 0.14, sz: 0.08, color: 0xf08a2a },
    // Boom, dipper, bucket & hydraulic ram
    box(2.05, 1.55, 1.35, 0.26, 0.3, 1.7, yellow, { rx: -0.7 }),
    box(2.05, 1.55, 2.25, 0.22, 1.35, 0.24, 0xd99b18, { rx: 0.42 }),
    box(2.05, 0.78, 2.62, 0.58, 0.42, 0.5, 0x3b4046),
    box(2.05, 0.6, 2.8, 0.6, 0.08, 0.16, 0x555b62),
    box(2.05, 1.2, 0.95, 0.1, 0.1, 0.9, 0xb8bec4, { rx: -0.5 }),

    // ---- Schuttmulde / Absetzcontainer (front-left) ----
    box(-2.55, 0.62, 3.05, 2.3, 0.72, 1.25, 0x3f6f8f),
    box(-2.55, 0.98, 3.05, 2.1, 0.08, 1.05, 0x345d78),
    box(-2.55, 0.86, 3.68, 2.32, 0.16, 0.05, yellow),
    box(-2.55, 0.86, 2.42, 2.32, 0.16, 0.05, yellow),
    { shape: "cone", x: -2.9, y: 1.12, z: 3.05, sx: 0.55, sy: 0.42, sz: 0.5, color: 0x9a8f80 },
    { shape: "cone", x: -2.15, y: 1.08, z: 3.0, sx: 0.45, sy: 0.34, sz: 0.42, color: 0x8a7f72 },
    box(-3.3, 0.5, 3.05, 0.12, 0.5, 0.12, 0x2f3338),
    box(-1.8, 0.5, 3.05, 0.12, 0.5, 0.12, 0x2f3338),

    // Sand pile & cement bags near office front
    { shape: "cone", x: -3.75, y: 0.62, z: 0.05, sx: 0.62, sy: 0.7, sz: 0.62, color: 0xd8c08a },
    box(-1.0, 0.38, 0.05, 0.9, 0.2, 0.55, 0xd9d2c2),
    box(-1.0, 0.56, 0.05, 0.86, 0.18, 0.5, 0xcfc7b6),
    box(-0.95, 0.72, 0.08, 0.8, 0.16, 0.48, 0xe2dbcb),
  );
  // Mast bracing rungs
  for (let i = 0; i < 6; i += 1) {
    const y = 0.9 + i * 0.72;
    parts.push(box(-3.55, y, 1.18, 0.4, 0.06, 0.06, 0xd29a1e), box(-3.55, y, 1.52, 0.4, 0.06, 0.06, 0xd29a1e));
  }
  // ---- Bauzaun sections (left & right edges) ----
  for (const side of [-1, 1]) {
    const fx = side * 4.42;
    for (const fz of [-2.8, -1.2, 0.4]) {
      parts.push(
        box(fx, 0.95, fz - 0.85, 0.08, 1.35, 1.5, 0xb9c0c4),
        box(fx, 0.95, fz - 0.85, 0.1, 0.08, 1.56, 0x8d959a),
        box(fx, 1.62, fz - 0.85, 0.1, 0.08, 1.56, 0x8d959a),
        box(fx, 0.3, fz - 1.57, 0.5, 0.1, 0.16, 0x6e7478),
      );
    }
    parts.push(box(fx, 0.95, -3.68, 0.1, 1.4, 0.1, 0x7d858a), box(fx, 0.95, 0.42, 0.1, 1.4, 0.1, 0x7d858a));
  }
  // Front Bauzaun with a gate gap for the drive lane
  for (const fx of [-3.9, -2.3]) {
    parts.push(
      box(fx, 0.95, 4.25, 1.5, 1.3, 0.08, 0xb9c0c4),
      box(fx, 1.6, 4.25, 1.56, 0.08, 0.1, 0x8d959a),
      box(fx - 0.75, 0.95, 4.25, 0.1, 1.4, 0.1, 0x7d858a),
    );
  }
  parts.push(
    box(-1.55, 0.95, 4.25, 0.1, 1.4, 0.1, 0x7d858a),
    // Warning sign on the fence
    box(-3.1, 1.25, 4.31, 0.62, 0.46, 0.04, yellow),
    box(-3.1, 1.25, 4.34, 0.3, 0.26, 0.02, black),
    // Orange traffic cones with white bands & bases
    ...[-0.6, 1.0, 2.3].flatMap((cx): Part[] => [
      box(cx, 0.29, 3.95, 0.42, 0.05, 0.42, 0xd85a1c),
      { shape: "cone", x: cx, y: 0.56, z: 3.95, sx: 0.17, sy: 0.52, sz: 0.17, color: 0xf06b22 },
      { shape: "cyl", x: cx, y: 0.58, z: 3.95, sx: 0.12, sy: 0.08, sz: 0.12, color: 0xf6f2e8 },
    ]),
    // Red-white Absperrbake at the right front corner
    box(3.55, 0.78, 4.1, 1.4, 0.22, 0.08, 0xd8382c),
    box(3.55, 0.78, 4.12, 0.46, 0.22, 0.06, 0xf6f2e8),
    box(3.0, 0.5, 4.1, 0.1, 0.62, 0.1, 0x3b4046),
    box(4.1, 0.5, 4.1, 0.1, 0.62, 0.1, 0x3b4046),
    box(3.0, 1.02, 4.12, 0.16, 0.2, 0.1, 0xf0b43c),
  );
  return parts;
}

/** 0.146: Spedition — Lagerhalle mit Laderampen, Rolltoren, Vordach, Frachtkisten, Büro-Anbau & Nachtlicht. */
function logisticsDepotParts(): Part[] {
  return [
    // Asphalt & concrete logistics yard pad
    box(0, 0.12, 0, 9.2, 0.24, 9.0, 0x6f6c66),
    // Yellow/ochre yard lane markings
    box(-1.6, 0.26, 3.2, 0.18, 0.04, 2.2, 0xe2b15a),
    box(1.4, 0.26, 3.2, 0.18, 0.04, 2.2, 0xe2b15a),
    // Main warehouse hall (rear-left)
    box(-1.1, 1.85, -1.35, 6.2, 3.2, 4.4, 0xe8dfd0),
    // Forest-green trim fascia
    box(-1.1, 3.45, -1.35, 6.45, 0.36, 4.65, 0x265441),
    // Slate roof
    box(-1.1, 3.82, -1.35, 6.55, 0.38, 4.75, 0x4b555a),
    // Concrete loading dock apron
    box(-1.1, 0.56, 1.25, 5.8, 0.68, 1.15, 0x9b968c),
    // Two roll-up loading bay doors
    box(-2.45, 1.72, 0.88, 1.85, 1.88, 0.12, 0x5c686e),
    box(0.25, 1.72, 0.88, 1.85, 1.88, 0.12, 0x5c686e),
    // Dock bumpers
    box(-3.45, 0.82, 1.84, 0.22, 0.36, 0.12, 0xe2b15a),
    box(-1.45, 0.82, 1.84, 0.22, 0.36, 0.12, 0xe2b15a),
    box(-0.75, 0.82, 1.84, 0.22, 0.36, 0.12, 0xe2b15a),
    box(1.25, 0.82, 1.84, 0.22, 0.36, 0.12, 0xe2b15a),
    // Overhanging metal canopy above loading bays
    box(-1.1, 2.86, 1.65, 6.1, 0.16, 1.6, 0xc9683b),
    // Two-story dispatch office annex (right side)
    box(3.05, 1.65, -1.65, 2.35, 2.9, 3.6, 0xf2e8cf),
    box(3.05, 3.18, -1.65, 2.55, 0.26, 3.8, 0x265441),
    // Warm lit office windows (glow at night via WIN)
    box(3.05, 2.15, 0.18, 1.55, 0.72, 0.1, WIN),
    box(3.05, 1.15, 0.18, 0.95, 0.65, 0.1, WIN),
    box(4.24, 2.15, -1.65, 0.1, 0.72, 1.65, WIN),
    // Freight crates & pallets on dock and yard
    box(-3.55, 0.65, 2.75, 1.1, 0.82, 0.95, 0xb88248),
    box(-3.55, 1.32, 2.75, 0.78, 0.56, 0.72, 0xc99658),
    box(2.95, 0.62, 1.55, 1.15, 0.72, 1.05, 0x8f6239),
    box(3.15, 0.58, 2.85, 1.05, 0.62, 0.85, 0x627a92),
    // Parkschild company roof sign above warehouse fascia
    box(-1.1, 4.32, 0.92, 3.8, 0.72, 0.18, 0x265441),
    box(-1.1, 4.32, 1.02, 3.4, 0.42, 0.06, 0xf2e8cf),
    box(-1.1, 4.72, 0.92, 3.95, 0.1, 0.24, 0xe2b15a),
    // Wooden pallet stacks & strapped freight boxes
    box(-3.55, 0.29, 2.75, 1.24, 0.12, 1.1, 0x7a5430),
    box(2.95, 0.29, 1.55, 1.28, 0.12, 1.18, 0x7a5430),
    // Driveway barrier gate housing post at (2.15, *, 3.7) — animated striped barrier arm in BuildingAnimLayer!
    // 0.178: post moved under the animated barrier arm pivot (3.9, 1.05, 3.15)
    box(3.9, 0.66, 3.15, 0.38, 1.12, 0.38, 0xe2b15a),
    box(3.9, 1.24, 3.15, 0.44, 0.12, 0.44, 0x265441),
    box(3.9, 0.3, 3.15, 0.56, 0.12, 0.56, 0x8a857c),
    // Ornate Parkschild yard lantern with warm night glow
    ...lampPost(3.85, 3.65),
    // ---- 0.178 detail pass ----
    // Warehouse plinth, corner pilasters & clerestory strip under the fascia
    box(-1.1, 0.42, -1.35, 6.32, 0.36, 4.52, 0x9a948a),
    box(-4.16, 1.9, 0.86, 0.22, 3.1, 0.22, 0x265441),
    box(1.96, 1.9, 0.86, 0.22, 3.1, 0.22, 0x265441),
    box(-4.16, 1.9, -3.56, 0.22, 3.1, 0.22, 0x265441),
    box(1.96, 1.9, -3.56, 0.22, 3.1, 0.22, 0x265441),
    box(-1.1, 3.12, 0.87, 5.6, 0.42, 0.06, 0x3b4a52),
    ...[-3.6, -2.6, -1.6, -0.6, 0.4, 1.4].map((mx): Part => box(mx, 3.12, 0.9, 0.07, 0.42, 0.05, 0xd8d2c4)),
    // Rolltor-Lamellen on both loading bay doors + door frames
    ...[-2.45, 0.25].flatMap((dx): Part[] => [
      box(dx, 1.72, 0.95, 2.05, 2.06, 0.06, 0x3f4a50),
      box(dx, 1.72, 0.97, 1.85, 1.88, 0.06, 0x6b777e),
      ...[1.05, 1.38, 1.71, 2.04, 2.37].map((ly): Part => box(dx, ly, 1.01, 1.85, 0.05, 0.03, 0x4b565c)),
      box(dx, 0.86, 1.02, 1.9, 0.12, 0.05, 0xe2b15a),
    ]),
    // Canopy brackets & fascia edge
    box(-3.6, 2.62, 1.2, 0.1, 0.5, 0.1, 0x8a4a2a, { rx: -0.7 }),
    box(1.4, 2.62, 1.2, 0.1, 0.5, 0.1, 0x8a4a2a, { rx: -0.7 }),
    box(-1.1, 2.8, 2.44, 6.14, 0.2, 0.06, 0xa8542e),
    // Roof: parapet rim, skylights & ventilation units
    box(-1.1, 4.06, -3.66, 6.6, 0.22, 0.14, 0x3d464b),
    box(-1.1, 4.06, 0.96, 6.6, 0.22, 0.14, 0x3d464b),
    box(-4.32, 4.06, -1.35, 0.14, 0.22, 4.75, 0x3d464b),
    box(2.12, 4.06, -1.35, 0.14, 0.22, 4.75, 0x3d464b),
    box(-2.6, 4.08, -1.9, 1.5, 0.14, 1.1, 0x8fb6c8),
    box(-0.6, 4.08, -1.9, 1.5, 0.14, 1.1, 0x8fb6c8),
    box(0.9, 4.2, -2.6, 1.1, 0.42, 0.9, 0x9aa3a8),
    { shape: "cyl", x: 0.9, y: 4.5, z: -2.6, sx: 0.36, sy: 0.2, sz: 0.36, color: 0x6d777d },
    box(-3.3, 4.18, -0.4, 0.9, 0.36, 0.8, 0x9aa3a8),
    // Dispatch office: plinth, framed windows with mullions, door, roof parapet
    box(3.05, 0.36, -1.65, 2.45, 0.28, 3.7, 0x9a948a),
    box(3.05, 2.15, 0.2, 1.75, 0.9, 0.06, 0xf7f1e4),
    box(3.05, 2.15, 0.23, 1.55, 0.72, 0.06, WIN),
    box(3.05, 2.15, 0.27, 0.06, 0.72, 0.03, 0xf7f1e4),
    box(3.05, 1.66, 0.24, 1.85, 0.08, 0.14, 0xd8ccb4),
    box(4.26, 2.15, -1.65, 0.06, 0.9, 1.85, 0xf7f1e4),
    box(4.29, 2.15, -1.65, 0.05, 0.72, 1.65, WIN),
    box(4.29, 2.15, -1.65, 0.03, 0.72, 0.06, 0xf7f1e4),
    box(3.05, 0.95, 0.17, 0.8, 1.3, 0.08, 0x3d4a40),
    box(3.05, 1.25, 0.22, 0.56, 0.5, 0.04, WIN),
    box(3.05, 3.4, -1.65, 2.62, 0.18, 3.86, 0x1d4233),
    // Office side: string course between floors
    box(4.24, 1.62, -1.65, 0.06, 0.1, 3.6, 0x265441),
    // Shipping container on the yard (corrugated ribs + end frame)
    box(-3.5, 0.86, -3.75, 2.3, 1.12, 1.05, 0xb5563a),
    box(-3.5, 0.86, -3.75, 2.36, 1.18, 0.08, 0x8c3f2a),
    ...[-4.3, -3.9, -3.5, -3.1, -2.7].map((rx): Part => box(rx, 0.86, -3.21, 0.06, 1.0, 0.04, 0x9a4630)),
    box(-2.33, 0.86, -3.75, 0.06, 1.14, 1.08, 0x8c3f2a),
    // Pallet jack & stacked pallets near the dock
    box(1.55, 0.36, 2.7, 0.5, 0.12, 1.1, 0xd8a030),
    box(1.55, 0.62, 3.2, 0.42, 0.5, 0.12, 0xd8a030),
    { shape: "cyl", x: 1.55, y: 0.34, z: 2.25, sx: 0.08, sy: 0.08, sz: 0.08, color: 0x2a2d30, rz: Math.PI / 2 },
    box(0.2, 0.34, 3.55, 1.1, 0.1, 0.9, 0x9a7448),
    box(0.2, 0.46, 3.55, 1.1, 0.1, 0.9, 0xa8824f),
    box(0.2, 0.58, 3.55, 1.1, 0.1, 0.9, 0x9a7448),
    // Truck bay guide lines & wheel stops
    box(-2.45, 0.27, 3.0, 0.1, 0.02, 2.4, 0xf2ead8),
    box(0.25, 0.27, 3.0, 0.1, 0.02, 2.4, 0xf2ead8),
    box(-2.45, 0.34, 2.0, 1.4, 0.12, 0.16, 0x3a3d40),
    box(0.25, 0.34, 2.0, 1.4, 0.12, 0.16, 0x3a3d40),
    // Dock stairs with handrail
    box(1.75, 0.42, 1.5, 0.6, 0.36, 0.4, 0x8f8a80),
    box(1.75, 0.32, 1.85, 0.6, 0.18, 0.32, 0x9b968c),
    box(2.08, 0.95, 1.6, 0.05, 0.05, 0.8, 0xe2b15a, { rx: 0.5 }),
  ];
}

/** Ferris wheel: plaza, A-frame legs, booth. The rotating rim is a separate mesh. */
function wheelBaseParts(): Part[] {
  const legs: Part[] = [];
  for (const side of [-1, 1]) {
    legs.push(box(-2.1, 3.6, side * 1.15, 0.34, 7.6, 0.34, 0xede6d8, { rz: -0.3 }));
    legs.push(box(2.1, 3.6, side * 1.15, 0.34, 7.6, 0.34, 0xede6d8, { rz: 0.3 }));
    // Concrete footings + horizontal A-frame cross-bracing
    legs.push(box(-3.2, 0.45, side * 1.15, 0.85, 0.65, 0.85, 0xc8bfb0));
    legs.push(box(3.2, 0.45, side * 1.15, 0.85, 0.65, 0.85, 0xc8bfb0));
    legs.push(box(0, 3.2, side * 1.15, 3.85, 0.22, 0.22, 0xd8d0c2));
    legs.push(box(0, 5.1, side * 1.15, 2.35, 0.18, 0.18, 0xd8d0c2));
  }
  return [
    box(0, 0.12, 0, 9.4, 0.24, 8.6, 0xd6cab2),
    box(0, 0.26, 2.9, 8.6, 0.08, 1.8, 0xe8a47c),
    // Boarding deck platform & gold railing
    box(0, 0.42, 0, 4.6, 0.32, 3.4, 0xc29e74),
    box(-2.2, 0.85, 1.65, 0.12, 0.6, 0.12, 0xe2b15a),
    box(2.2, 0.85, 1.65, 0.12, 0.6, 0.12, 0xe2b15a),
    box(0, 1.08, 1.65, 4.5, 0.08, 0.08, 0xe2b15a),
    ...legs,
    // Central hub axle & brass end-caps
    { shape: "cyl", x: 0, y: 7.4, z: 0, sx: 0.42, sy: 2.8, sz: 0.42, color: 0x3b444c, rx: Math.PI / 2 },
    { shape: "cyl", x: 0, y: 7.4, z: 1.42, sx: 0.62, sy: 0.16, sz: 0.62, color: 0xe2b15a, rx: Math.PI / 2 },
    { shape: "cyl", x: 0, y: 7.4, z: -1.42, sx: 0.62, sy: 0.16, sz: 0.62, color: 0xe2b15a, rx: Math.PI / 2 },
    // Parkschild entrance arch in front
    box(-1.35, 1.3, 3.55, 0.22, 2.2, 0.22, 0x2f5d47),
    box(1.35, 1.3, 3.55, 0.22, 2.2, 0.22, 0x2f5d47),
    box(0, 2.45, 3.55, 3.1, 0.52, 0.26, 0x2f5d47),
    box(0, 2.45, 3.7, 2.6, 0.3, 0.06, 0xe2b15a),
    // Striped ticket kiosk
    box(3.3, 0.95, 3.0, 1.95, 1.55, 1.45, 0xf6f0e2),
    box(3.3, 1.88, 3.0, 2.35, 0.36, 1.85, 0xd84336),
    box(3.3, 2.12, 3.0, 1.75, 0.16, 1.35, 0xf6f0e2),
    box(3.3, 1.04, 3.75, 1.05, 0.62, 0.08, WIN),
    box(3.3, 0.68, 3.8, 1.25, 0.1, 0.22, 0xc99c62),
    // Planters & ornamental trees
    box(-3.5, 0.42, 3.0, 1.25, 0.55, 1.25, 0xb88c62),
    { shape: "sphere", x: -3.5, y: 1.02, z: 3.0, sx: 0.68, sy: 0.62, sz: 0.68, color: 0x6ea054 },
    { shape: "sphere", x: -3.5, y: 1.35, z: 2.95, sx: 0.36, sy: 0.32, sz: 0.36, color: 0xe68ca0 },
    { shape: "sphere", x: -3.5, y: 1.25, z: -3.0, sx: 1.0, sy: 0.95, sz: 1.0, color: 0x7da85e },
    { shape: "sphere", x: 3.55, y: 1.15, z: -3.1, sx: 0.9, sy: 0.88, sz: 0.9, color: 0x6a9652 },
  ];
}

/** Rim, spokes and gondolas around the local origin (hub). Rotated each frame about Z. */
export function buildWheelRimGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const radius = 5.6;
  const innerRadius = 3.85;
  const ring = 24;
  const colors = [0xe24236, 0xf0b43c, 0x3a88c8, 0x3d8a4a, 0xb45c92, 0xf4efe4];
  // Outer and inner decorative steel rims
  for (let i = 0; i < ring; i += 1) {
    const a = (i / ring) * Math.PI * 2;
    const seg = (2 * Math.PI * radius) / ring + 0.06;
    const innerSeg = (2 * Math.PI * innerRadius) / ring + 0.05;
    for (const z of [-0.88, 0.88]) {
      parts.push(box(Math.cos(a) * radius, Math.sin(a) * radius, z, 0.24, seg, 0.18, 0xf6f2e8, { rz: a }));
      parts.push(box(Math.cos(a) * innerRadius, Math.sin(a) * innerRadius, z, 0.14, innerSeg, 0.12, 0xe2b15a, { rz: a }));
    }
  }
  // Hub sunburst medallion
  parts.push({ shape: "cyl", x: 0, y: 0, z: 0, sx: 1.05, sy: 1.85, sz: 1.05, color: 0x2f5d47, rx: Math.PI / 2 });
  parts.push({ shape: "cyl", x: 0, y: 0, z: 0, sx: 0.62, sy: 1.96, sz: 0.62, color: 0xe2b15a, rx: Math.PI / 2 });
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    for (const z of [-0.88, 0.88]) {
      parts.push(box(Math.cos(a) * radius * 0.5, Math.sin(a) * radius * 0.5, z, 0.11, radius, 0.11, 0xdcd6c8, { rz: a - Math.PI / 2 }));
    }
    const gx = Math.cos(a) * radius;
    const gy = Math.sin(a) * radius;
    // Cross-bar + gondola cabin with panoramic window band & canopy roof
    parts.push({ shape: "cyl", x: gx, y: gy, z: 0, sx: 0.08, sy: 1.8, sz: 0.08, color: 0x525a62, rx: Math.PI / 2 });
    parts.push(box(gx, gy - 0.68, 0, 0.94, 0.5, 1.12, colors[i % colors.length]));
    parts.push(box(gx, gy - 0.34, 0, 0.86, 0.24, 1.02, WIN));
    parts.push(box(gx, gy - 0.12, 0, 1.08, 0.14, 1.26, 0xf8f4ec));
  }
  return compose(parts);
}

function cityHallParts(): Part[] {
  const columns: Part[] = [];
  for (let i = 0; i < 6; i += 1) {
    const cx = -2.5 + i;
    columns.push({ shape: "cyl", x: cx, y: 1.85, z: 2.75, sx: 0.2, sy: 2.7, sz: 0.2, color: 0xf8f3e8 });
    columns.push(box(cx, 0.52, 2.75, 0.46, 0.22, 0.46, 0xe5dac4));
    columns.push(box(cx, 3.24, 2.75, 0.48, 0.18, 0.48, 0xe5dac4));
  }
  const windows: Part[] = [];
  for (const x of [-3.35, -2.25, 2.25, 3.35]) {
    windows.push(box(x, 1.75, 2.18, 0.64, 1.05, 0.08, WIN));
    windows.push(box(x, 1.18, 2.24, 0.78, 0.1, 0.14, 0xe2d6be));
    windows.push(box(x, 3.65, 2.18, 0.64, 0.95, 0.08, WIN));
    windows.push(box(x, 3.12, 2.24, 0.78, 0.1, 0.14, 0xe2d6be));
    // Rear windows
    windows.push(box(x, 1.75, -2.18, 0.64, 1.05, 0.08, WIN));
    windows.push(box(x, 3.65, -2.18, 0.64, 0.95, 0.08, WIN));
  }
  // 4-sided clock faces on the tower
  const clocks: Part[] = [
    { shape: "cyl", x: 0, y: 8.45, z: 1.15, sx: 0.78, sy: 0.1, sz: 0.78, color: 0xe2b15a, rx: Math.PI / 2 },
    { shape: "cyl", x: 0, y: 8.45, z: 1.19, sx: 0.66, sy: 0.06, sz: 0.66, color: 0xfbf8f0, rx: Math.PI / 2 },
    box(0, 8.58, 1.24, 0.07, 0.44, 0.04, 0x262626),
    box(0.16, 8.46, 1.24, 0.34, 0.06, 0.04, 0x262626),
    { shape: "cyl", x: 0, y: 8.45, z: -1.15, sx: 0.76, sy: 0.1, sz: 0.76, color: 0xe2b15a, rx: Math.PI / 2 },
    { shape: "cyl", x: 0, y: 8.45, z: -1.19, sx: 0.64, sy: 0.06, sz: 0.64, color: 0xfbf8f0, rx: Math.PI / 2 },
    { shape: "cyl", x: 1.15, y: 8.45, z: 0, sx: 0.76, sy: 0.1, sz: 0.76, color: 0xe2b15a, rz: Math.PI / 2 },
    { shape: "cyl", x: 1.19, y: 8.45, z: 0, sx: 0.64, sy: 0.06, sz: 0.64, color: 0xfbf8f0, rz: Math.PI / 2 },
    { shape: "cyl", x: -1.15, y: 8.45, z: 0, sx: 0.76, sy: 0.1, sz: 0.76, color: 0xe2b15a, rz: Math.PI / 2 },
    { shape: "cyl", x: -1.19, y: 8.45, z: 0, sx: 0.64, sy: 0.06, sz: 0.64, color: 0xfbf8f0, rz: Math.PI / 2 },
  ];
  return [
    // Grand stepped stone plaza
    box(0, 0.14, 0, 9.5, 0.28, 8.8, 0xd2c7b2),
    box(0, 0.34, 3.45, 4.8, 0.14, 1.55, 0xe4dac6),
    box(0, 0.46, 3.25, 4.2, 0.12, 1.1, 0xeee5d4),
    // Main neoclassical hall + cornice
    box(0, 2.55, 0, 8.6, 4.5, 4.25, 0xf0e4ca),
    box(0, 0.55, 0, 8.8, 0.5, 4.45, 0xdcd0b8),
    box(0, 4.88, 0, 9.0, 0.34, 4.7, 0xd8c49a),
    ...pitch(0xb34f38, { width: 9.2, half: 2.35, wallTop: 5.04, eave: 0.42, angle: 0.5, ridgeColor: 0x8a3a28, gableColor: 0xf0e4ca, gableWidth: 8.5 }),
    // Roof dormers on left & right wings
    box(-2.8, 5.45, 1.45, 1.05, 0.85, 0.85, 0xf0e4ca),
    box(-2.8, 5.48, 1.9, 0.55, 0.55, 0.06, WIN),
    box(-2.8, 5.95, 1.45, 1.25, 0.18, 1.0, 0x3b8668),
    box(2.8, 5.45, 1.45, 1.05, 0.85, 0.85, 0xf0e4ca),
    box(2.8, 5.48, 1.9, 0.55, 0.55, 0.06, WIN),
    box(2.8, 5.95, 1.45, 1.25, 0.18, 1.0, 0x3b8668),
    // Classical portico entablature & triangular pediment
    box(0, 3.52, 2.65, 6.45, 0.38, 1.15, 0xe8ddc6),
    box(0, 3.92, 2.85, 5.2, 0.42, 0.6, 0xefe4cc),
    box(0, 4.26, 2.85, 3.4, 0.36, 0.55, 0xefe4cc),
    box(0, 4.54, 2.85, 1.6, 0.28, 0.5, 0xefe4cc),
    box(0, 3.96, 3.18, 1.1, 0.42, 0.08, 0xe2b15a),
    ...columns,
    ...windows,
    // Arched oak entrance & brass wall lanterns
    box(0, 1.38, 2.18, 1.35, 2.05, 0.12, 0x5c3c2a),
    box(0, 2.45, 2.18, 1.1, 0.28, 0.12, 0x8ec8ea),
    { shape: "sphere", x: -0.95, y: 1.95, z: 2.35, sx: 0.14, sy: 0.18, sz: 0.14, color: 0xffdf8e },
    { shape: "sphere", x: 0.95, y: 1.95, z: 2.35, sx: 0.14, sy: 0.18, sz: 0.14, color: 0xffdf8e },
    // Clock tower, belfry gallery & verdigris copper dome spire
    box(0, 7.45, 0, 2.28, 5.1, 2.28, 0xf3e7ce),
    box(0, 9.75, 0, 2.58, 0.24, 2.58, 0xd8c49a),
    ...clocks,
    { shape: "cyl", x: 0, y: 10.35, z: 0, sx: 1.05, sy: 1.0, sz: 1.05, color: 0xe8ddc6 },
    { shape: "cone", x: 0, y: 11.45, z: 0, sx: 1.55, sy: 1.75, sz: 1.55, color: 0x3b8a6a },
    { shape: "sphere", x: 0, y: 12.35, z: 0, sx: 0.24, sy: 0.24, sz: 0.24, color: 0xe2b15a },
    // Flag mast (waving animated flag sits at y: 12.92 in buildingAnimLayer)
    { shape: "cyl", x: 0, y: 12.75, z: 0, sx: 0.05, sy: 1.1, sz: 0.05, color: 0x6d6458 },
    // Plaza hedges & flower planters
    box(-3.65, 0.55, 3.55, 1.45, 0.55, 0.95, 0x5c8e48),
    box(3.65, 0.55, 3.55, 1.45, 0.55, 0.95, 0x5c8e48),
    { shape: "sphere", x: -3.65, y: 0.92, z: 3.55, sx: 0.48, sy: 0.35, sz: 0.45, color: 0xe86e5a },
    { shape: "sphere", x: 3.65, y: 0.92, z: 3.55, sx: 0.48, sy: 0.35, sz: 0.45, color: 0xf0be48 },
  ];
}

function tvTowerParts(): Part[] {
  const rings: Part[] = [];
  for (const ry of [6.2, 11.4, 16.6]) {
    rings.push({ shape: "cyl", x: 0, y: ry, z: 0, sx: 1.06 - (ry / 40), sy: 0.26, sz: 1.06 - (ry / 40), color: 0xd8d2c6 });
  }
  return [
    // Landscaped circular terrace plaza
    box(0, 0.14, 0, 8.8, 0.28, 8.8, 0xd0c6b2),
    { shape: "cyl", x: 0, y: 0.38, z: 0, sx: 3.7, sy: 0.24, sz: 3.7, color: 0xe2dacb },
    // Modern glass entrance pavilion
    { shape: "cyl", x: 0, y: 1.25, z: 0, sx: 2.65, sy: 1.55, sz: 2.65, color: 0xeae4d8 },
    { shape: "cyl", x: 0, y: 1.18, z: 0, sx: 2.72, sy: 0.78, sz: 2.72, color: WIN },
    { shape: "cyl", x: 0, y: 2.12, z: 0, sx: 2.95, sy: 0.24, sz: 2.95, color: 0xd6d0c4 },
    // Tapered reinforced concrete shaft + structural collars
    { shape: "cyl", x: 0, y: 11.6, z: 0, sx: 0.72, sy: 19.6, sz: 1.12, color: 0xf2efe8 },
    ...rings,
    { shape: "cyl", x: 0, y: 19.2, z: 0, sx: 0.92, sy: 0.42, sz: 0.92, color: 0xd84336 },
    // Multi-tier panoramic observation & restaurant pod
    { shape: "cyl", x: 0, y: 21.1, z: 0, sx: 1.55, sy: 1.1, sz: 1.55, color: 0xd8dde2 },
    { shape: "sphere", x: 0, y: 23.2, z: 0, sx: 2.95, sy: 2.65, sz: 2.95, color: 0xe4e8ec },
    { shape: "cyl", x: 0, y: 23.15, z: 0, sx: 3.04, sy: 0.88, sz: 3.04, color: WIN },
    { shape: "cyl", x: 0, y: 22.66, z: 0, sx: 3.08, sy: 0.14, sz: 3.08, color: 0xe2b15a },
    { shape: "cyl", x: 0, y: 23.66, z: 0, sx: 3.08, sy: 0.14, sz: 3.08, color: 0xe2b15a },
    // Upper open-air viewing gallery + safety rail
    { shape: "cyl", x: 0, y: 25.4, z: 0, sx: 1.85, sy: 0.32, sz: 1.85, color: 0xd8dde2 },
    { shape: "cyl", x: 0, y: 25.85, z: 0, sx: 1.82, sy: 0.48, sz: 1.82, color: WIN },
    // Technical antenna deck + microwave dishes
    { shape: "cyl", x: 0, y: 27.1, z: 0, sx: 0.62, sy: 2.3, sz: 0.72, color: 0xf2efe8 },
    box(0.85, 26.8, 0, 0.55, 0.42, 0.42, 0xcfd6dc),
    box(-0.85, 26.8, 0, 0.55, 0.42, 0.42, 0xcfd6dc),
    // Red-and-white striped broadcast mast (pulsing aviation beacon sits at y: 34.15)
    { shape: "cyl", x: 0, y: 29.5, z: 0, sx: 0.18, sy: 3.0, sz: 0.22, color: 0xd84336 },
    { shape: "cyl", x: 0, y: 31.3, z: 0, sx: 0.15, sy: 1.1, sz: 0.16, color: 0xf7f4ee },
    { shape: "cyl", x: 0, y: 32.9, z: 0, sx: 0.09, sy: 2.3, sz: 0.11, color: 0xd84336 },
    // Plaza greenery & service annex
    box(2.9, 0.65, 2.8, 1.7, 1.0, 1.6, 0x9aa1a8),
    { shape: "sphere", x: -3.1, y: 0.85, z: 3.0, sx: 0.75, sy: 0.7, sz: 0.75, color: 0x6ea054 },
    { shape: "sphere", x: -3.1, y: 0.82, z: -3.0, sx: 0.68, sy: 0.65, sz: 0.68, color: 0x7aa85e },
    { shape: "sphere", x: 3.1, y: 0.82, z: -3.0, sx: 0.72, sy: 0.68, sz: 0.72, color: 0x689850 },
  ];
}

function harborParts(): Part[] {
  const stone = 0xc5c8cb;
  const stoneMid = 0xa2a8ae;
  const stoneWet = 0x5d666b;
  const wood = 0xcf9f66;
  const woodDark = 0x7d5833;
  const steel = 0x384652;
  const fender = 0x262c32;
  const lampPost = 0x2a333c;
  const lampGlow = 0xffe49c;
  const parts: Part[] = [
    // Deep masonry & concrete quay wall reaching down to y = -2.2 (zero floating / zero dark gaps)
    box(0, -0.95, -0.25, 9.5, 2.5, 4.6, stoneMid),
    box(0, -0.28, -0.25, 9.58, 0.34, 4.68, stoneWet), // Wet waterline algae/tide band
    box(0, 0.34, -0.25, 9.65, 0.24, 4.72, stone),     // Concrete quay coping slab
    box(0, 0.48, 1.98, 9.55, 0.08, 0.2, 0xe2b15a),    // Yellow waterfront safety edge
    box(0, 0.49, 1.78, 9.4, 0.06, 0.12, 0x3a434c),    // Dark edge curb trim
    // Side stone retaining wing-walls into the coast
    box(-4.68, -0.65, -0.35, 0.32, 2.2, 4.5, stoneMid),
    box(4.68, -0.65, -0.35, 0.32, 2.2, 4.5, stoneMid),
    // Quay front stone buttress pilasters + heavy rubber fenders
    ...[-3.8, -1.9, 1.9, 3.8].flatMap((fx): Part[] => [
      box(fx, -0.65, 2.08, 0.55, 1.9, 0.22, stone),
      box(fx, -0.05, 2.2, 0.28, 0.88, 0.18, fender),
    ]),
    // Warehouse & Harbormaster office on land side with deep stone plinth
    box(-2.4, -0.55, -0.65, 4.5, 2.1, 3.55, stoneMid),
    box(-2.4, 1.88, -0.65, 4.35, 2.75, 3.35, 0xf2e8d8),
    box(-2.4, 0.68, -0.65, 4.42, 0.42, 3.42, 0xa89b86), // Brick/stone wainscot
    ...pitch(0xb94a36, { width: 4.8, half: 1.76, wallTop: 3.25, eave: 0.36, angle: 0.5, x: -2.4, z: -0.65, ridgeColor: 0x7f2d20, gableColor: 0xf2e8d8, gableWidth: 4.26 }),
    // Roof dormer overlooking the harbor basin + brick chimney
    box(-1.25, 3.72, 0.45, 1.25, 0.88, 1.05, 0xf2e8d8),
    box(-1.25, 3.74, 0.99, 0.86, 0.55, 0.08, WIN),
    box(-1.25, 4.22, 0.45, 1.45, 0.16, 1.22, 0x7f2d20),
    box(-3.65, 4.1, -1.2, 0.48, 1.15, 0.48, 0x8e4234),
    // Warehouse waterfront facade: corrugated shutter, steel rain canopy, harbormaster bay window, door & lifebuoy
    box(-3.2, 1.44, 1.05, 1.65, 1.88, 0.12, 0xcad2d8),
    box(-3.2, 2.48, 1.26, 1.95, 0.12, 0.52, steel),
    box(-1.18, 2.02, 1.12, 1.52, 1.08, 0.22, 0x3b4956), // Harbormaster projecting bay frame
    box(-1.18, 2.02, 1.22, 1.38, 0.94, 0.08, WIN),      // Warm-lit office glass
    box(-1.18, 1.06, 1.06, 0.78, 1.24, 0.1, 0x5c3a24),  // Timber office door
    box(-2.4, 0.56, 1.42, 4.35, 0.22, 0.78, 0xa89b86),  // Loading apron
    { shape: "cyl", x: -0.38, y: 1.55, z: 1.08, sx: 0.28, sy: 0.1, sz: 0.28, color: 0xd84030, rx: Math.PI / 2 },
    // Land-facing (-z) warehouse facade details for clean 360° look
    box(-3.2, 1.48, -2.35, 1.45, 1.76, 0.1, 0x5c3a24),
    box(-3.2, 2.48, -2.54, 1.75, 0.14, 0.52, 0x7f2d20),
    box(-1.35, 1.88, -2.35, 1.25, 0.95, 0.08, WIN),
    box(-2.4, 1.88, -2.34, 4.4, 0.16, 0.1, 0xd8cbb4),
    // Red-and-white harbor lighthouse with stone base, gallery railing & glazed lantern room
    { shape: "cyl", x: 3.45, y: 0.72, z: -0.55, sx: 0.78, sy: 0.65, sz: 0.78, color: stoneMid },
    { shape: "cyl", x: 3.45, y: 2.75, z: -0.55, sx: 0.56, sy: 4.5, sz: 0.56, color: 0xf7f4ee },
    { shape: "cyl", x: 3.45, y: 1.55, z: -0.55, sx: 0.62, sy: 0.45, sz: 0.62, color: 0xd23a2c },
    { shape: "cyl", x: 3.45, y: 2.68, z: -0.55, sx: 0.6, sy: 0.45, sz: 0.6, color: 0xd23a2c },
    { shape: "cyl", x: 3.45, y: 3.82, z: -0.55, sx: 0.58, sy: 0.45, sz: 0.58, color: 0xd23a2c },
    { shape: "cyl", x: 3.45, y: 4.88, z: -0.55, sx: 0.78, sy: 0.16, sz: 0.78, color: steel }, // Gallery deck
    { shape: "cyl", x: 3.45, y: 5.34, z: -0.55, sx: 0.48, sy: 0.72, sz: 0.48, color: lampGlow },
    { shape: "cyl", x: 3.45, y: 5.34, z: -0.55, sx: 0.52, sy: 0.12, sz: 0.52, color: steel },
    { shape: "cone", x: 3.45, y: 6.02, z: -0.55, sx: 0.68, sy: 0.7, sz: 0.68, color: 0xd23a2c },
    // Long timber pier extending into +z (sea) with side stringers & cross-beams
    box(0, 0.28, 6.6, 5.3, 0.26, 12.6, wood),
    box(0, 0.12, 6.6, 4.9, 0.2, 12.2, woodDark),
    box(0, 0.2, 12.2, 5.7, 0.22, 1.8, woodDark),
    box(-2.55, 0.52, 6.3, 0.18, 0.36, 11.8, woodDark),
    box(2.55, 0.52, 6.3, 0.18, 0.36, 11.8, woodDark),
    // Sturdy steel crane portal pedestal at (-1.65, y=0..3.53, z=3.2) — animated slewing crane sits on top!
    box(-2.45, 1.75, 2.45, 0.34, 3.05, 0.34, steel),
    box(-0.85, 1.75, 2.45, 0.34, 3.05, 0.34, steel),
    box(-2.45, 1.75, 3.95, 0.34, 3.05, 0.34, steel),
    box(-0.85, 1.75, 3.95, 0.34, 3.05, 0.34, steel),
    // Yellow safety footing pads + diagonal cross-braces on crane portal
    box(-2.45, 0.55, 2.45, 0.44, 0.38, 0.44, 0xe2b15a),
    box(-0.85, 0.55, 2.45, 0.44, 0.38, 0.44, 0xe2b15a),
    box(-2.45, 0.55, 3.95, 0.44, 0.38, 0.44, 0xe2b15a),
    box(-0.85, 0.55, 3.95, 0.44, 0.38, 0.44, 0xe2b15a),
    box(-1.65, 2.35, 2.45, 1.65, 0.14, 0.14, steel, { rz: 0.52 }),
    box(-1.65, 2.35, 3.95, 1.65, 0.14, 0.14, steel, { rz: -0.52 }),
    box(-1.65, 3.16, 3.2, 2.15, 0.36, 2.05, 0x4c5d6b),
    { shape: "cyl", x: -1.65, y: 3.42, z: 3.2, sx: 0.72, sy: 0.26, sz: 0.72, color: 0x2f3b45 },
    // Corrugated-look container stacks with end-frame ribs + wooden cargo pallets
    ...[
      { x: 1.55, y: 0.96, z: 3.2, c: 0xc84a36, trim: 0x9c3626 },
      { x: 1.55, y: 2.06, z: 3.2, c: 0x346894, trim: 0x244c6e },
      { x: 1.55, y: 0.96, z: 6.4, c: 0xdfac3e, trim: 0xb68828 },
      { x: 1.55, y: 2.06, z: 6.4, c: 0x387a52, trim: 0x285a3b },
      { x: -1.55, y: 0.92, z: 6.6, c: 0xc84a36, trim: 0x9c3626 },
      { x: -1.55, y: 1.98, z: 6.6, c: 0x4e5e6c, trim: 0x37434d },
    ].flatMap((ct): Part[] => [
      box(ct.x, ct.y, ct.z, 1.65, 1.06, 2.45, ct.c),
      box(ct.x, ct.y, ct.z - 1.18, 1.7, 1.1, 0.12, ct.trim),
      box(ct.x, ct.y, ct.z + 1.18, 1.7, 1.1, 0.12, ct.trim),
      box(ct.x, ct.y + 0.54, ct.z, 1.55, 0.05, 2.25, ct.trim),
    ]),
    // Wooden cargo crates, pallets & oil drums near pier head
    box(-1.45, 0.72, 9.2, 1.12, 0.68, 1.12, 0xb8864c),
    box(-0.35, 0.66, 9.5, 0.86, 0.56, 0.86, 0xc99a5e),
    { shape: "cyl", x: 1.35, y: 0.68, z: 9.3, sx: 0.28, sy: 0.62, sz: 0.28, color: 0x346894 },
    { shape: "cyl", x: 1.82, y: 0.68, z: 9.55, sx: 0.28, sy: 0.62, sz: 0.28, color: 0xd24632 },
    // Red/white channel beacon buoy off the pier tip
    { shape: "cyl", x: 0.15, y: -0.1, z: 13.4, sx: 0.34, sy: 0.82, sz: 0.34, color: 0xd23a2c },
    { shape: "cyl", x: 0.15, y: 0.48, z: 13.4, sx: 0.46, sy: 0.2, sz: 0.46, color: 0xf7f4ee },
    { shape: "cyl", x: 0.15, y: 1.02, z: 13.4, sx: 0.06, sy: 0.88, sz: 0.06, color: 0xf7f4ee },
    { shape: "sphere", x: 0.15, y: 1.48, z: 13.4, sx: 0.14, sy: 0.14, sz: 0.14, color: lampGlow },
  ];
  // Deep timber pier pilings + under-deck cross-beams + rubber fenders + T-head bollards
  for (const pz of [2.6, 5.4, 8.2, 11.0, 12.6]) {
    parts.push(
      { shape: "cyl", x: -2.25, y: -0.95, z: pz, sx: 0.22, sy: 2.65, sz: 0.22, color: 0x5c422a },
      { shape: "cyl", x: 2.25, y: -0.95, z: pz, sx: 0.22, sy: 2.65, sz: 0.22, color: 0x5c422a },
      box(0, -0.05, pz, 4.6, 0.22, 0.24, woodDark), // Under-deck cross-beam
      // Heavy rubber fenders along pier sides
      box(-2.68, -0.02, pz, 0.18, 0.82, 0.32, fender),
      box(2.68, -0.02, pz, 0.18, 0.82, 0.32, fender),
      // Cast-iron T-head mooring bollards
      { shape: "cyl", x: -2.28, y: 0.62, z: pz + 0.35, sx: 0.13, sy: 0.38, sz: 0.13, color: fender },
      { shape: "cyl", x: -2.28, y: 0.82, z: pz + 0.35, sx: 0.2, sy: 0.1, sz: 0.2, color: fender },
      { shape: "cyl", x: 2.28, y: 0.62, z: pz + 0.35, sx: 0.13, sy: 0.38, sz: 0.13, color: fender },
      { shape: "cyl", x: 2.28, y: 0.82, z: pz + 0.35, sx: 0.2, sy: 0.1, sz: 0.2, color: fender },
    );
  }
  // Quay mooring bollards along waterfront
  for (const bx of [-4.0, -0.6, 2.2, 4.2]) {
    parts.push(
      { shape: "cyl", x: bx, y: 0.64, z: 1.72, sx: 0.14, sy: 0.36, sz: 0.14, color: fender },
      { shape: "cyl", x: bx, y: 0.84, z: 1.72, sx: 0.22, sy: 0.1, sz: 0.22, color: fender },
    );
  }
  // Warm harbor lantern posts along quay & pier (lit warmly at night via CityRenderer nightGlows)
  for (const [lx, lz] of [[-4.2, 1.45], [4.2, 1.45], [-2.35, 8.6], [2.35, 11.4]] as const) {
    parts.push(
      { shape: "cyl", x: lx, y: 1.65, z: lz, sx: 0.08, sy: 2.45, sz: 0.08, color: lampPost },
      { shape: "sphere", x: lx, y: 2.95, z: lz, sx: 0.22, sy: 0.26, sz: 0.22, color: lampGlow },
      { shape: "cone", x: lx, y: 3.16, z: lz, sx: 0.28, sy: 0.16, sz: 0.28, color: lampPost },
    );
  }
  return parts;
}

/**
 * 0.191: Overhauled 3×2 Airport airfield (30 × 20 world units).
 * Every vertex is strictly inside x ∈ [-14.5, +14.5], z ∈ [-9.5, +9.5] so nothing clips into adjacent roads.
 */
function airportParts(): Part[] {
  const asphalt = 0x434a54;
  const apron = 0xa7aeb6;
  const taxi = 0x8f97a0;
  const white = 0xf5f2ea;
  const yellow = 0xe8bc42;
  const steel = 0x435464;
  const marks: Part[] = [];
  const rz = -5.4; // Runway centerline Z

  // Threshold piano-key zebra bars at BOTH runway ends (west & east)
  for (let i = 0; i < 6; i += 1) {
    const mz = rz - 2.0 + i * 0.8;
    marks.push(box(-12.55, 0.29, mz, 1.35, 0.04, 0.32, white));
    marks.push(box(12.55, 0.29, mz, 1.35, 0.04, 0.32, white));
  }
  // Touchdown aiming-point blocks + subtle rubber skid marks
  for (const sx of [-9.4, 9.4]) {
    marks.push(box(sx, 0.29, rz - 1.35, 1.75, 0.04, 0.46, white));
    marks.push(box(sx, 0.29, rz + 1.35, 1.75, 0.04, 0.46, white));
    marks.push(box(sx + (sx < 0 ? 1.6 : -1.6), 0.285, rz, 2.6, 0.02, 1.8, 0x333940));
  }
  // Dashed runway centerline (11 crisp dashes)
  for (let i = 0; i < 11; i += 1) {
    marks.push(box(-10.0 + i * 2.0, 0.29, rz, 1.15, 0.04, 0.2, white));
  }
  // Runway edge marker lights along both sides (7 pairs)
  for (let i = 0; i < 7; i += 1) {
    const rx = -11.4 + i * 3.8;
    marks.push({ shape: "cyl", x: rx, y: 0.36, z: rz - 3.02, sx: 0.1, sy: 0.22, sz: 0.1, color: 0xffe08a });
    marks.push({ shape: "cyl", x: rx, y: 0.36, z: rz + 3.02, sx: 0.1, sy: 0.22, sz: 0.1, color: 0xffe08a });
  }
  // Green threshold lights (west) & red end lights (east)
  for (const tz of [-1.8, -0.6, 0.6, 1.8]) {
    marks.push({ shape: "cyl", x: -13.85, y: 0.36, z: rz + tz, sx: 0.1, sy: 0.22, sz: 0.1, color: 0x3ee878 });
    marks.push({ shape: "cyl", x: 13.85, y: 0.36, z: rz + tz, sx: 0.1, sy: 0.22, sz: 0.1, color: 0xf04838 });
  }
  // West approach light crossbar (ALSF, strictly inside x >= -14.35)
  marks.push(box(-14.22, 0.24, rz, 0.14, 0.24, 2.8, steel));
  for (const az of [-1.2, 0, 1.2]) {
    marks.push({ shape: "sphere", x: -14.22, y: 0.42, z: rz + az, sx: 0.12, sy: 0.12, sz: 0.12, color: 0xfff0c2 });
  }
  // Painted aircraft parking stand markings on the apron (Gate 1 & Gate 2)
  for (const gx of [-5.2, 2.6]) {
    marks.push(box(gx, 0.29, 2.0, 4.4, 0.03, 0.14, yellow));
    marks.push(box(gx + 2.2, 0.29, 2.0, 0.14, 0.03, 1.2, yellow));
    marks.push(box(gx - 2.3, 0.29, 0.35, 4.8, 0.025, 0.1, white));
    marks.push(box(gx - 2.3, 0.29, 3.65, 4.8, 0.025, 0.1, white));
  }

  return [
    // Grounded airfield grass pad & concrete skirt down to y = -0.6 (29.0 × 19.0 inside 30 × 20 lot)
    box(0, -0.22, 0, 29.0, 0.72, 19.0, 0x6ea04c),
    // Subtle perimeter curb border
    box(0, 0.16, -9.38, 28.8, 0.1, 0.18, 0xc9c4b8),
    box(0, 0.16, 9.38, 28.8, 0.1, 0.18, 0xc9c4b8),
    // Generous dark asphalt runway + solid white side stripes
    box(0, 0.2, rz, 27.2, 0.18, 5.6, asphalt),
    box(0, 0.29, rz - 2.6, 26.8, 0.04, 0.16, white),
    box(0, 0.29, rz + 2.6, 26.8, 0.04, 0.16, white),
    ...marks,
    // Parallel Taxiway + two runway connectors with yellow centerlines
    box(0, 0.2, -1.1, 23.0, 0.18, 2.0, taxi),
    box(-9.8, 0.2, -2.3, 2.4, 0.18, 1.4, taxi),
    box(9.8, 0.2, -2.3, 2.4, 0.18, 1.4, taxi),
    box(0, 0.29, -1.1, 20.6, 0.03, 0.18, yellow),
    box(-9.8, 0.29, -2.1, 0.18, 0.03, 2.2, yellow),
    box(9.8, 0.29, -2.1, 0.18, 0.03, 2.2, yellow),
    // Wide concrete Apron (Vorfeld) between taxiway and terminal/hangar
    box(-0.6, 0.2, 2.2, 22.8, 0.18, 4.6, apron),
    // Modern panoramic glass-front Terminal (South-West, strictly inside z <= 9.0)
    box(-5.4, 1.82, 7.0, 7.4, 3.05, 3.2, 0xf3eee4),
    box(-5.4, 1.98, 8.62, 6.8, 2.25, 0.1, WIN),   // Curbside glass front
    box(-5.4, 1.98, 5.38, 6.6, 2.05, 0.1, WIN),   // Airside panoramic glass overlooking apron & runway
    ...[-7.8, -6.2, -4.6, -3.0].flatMap((mx): Part[] => [
      box(mx, 1.98, 8.66, 0.1, 2.35, 0.14, steel),
      box(mx, 1.98, 5.34, 0.1, 2.15, 0.14, steel),
    ]),
    // Cantilevered wing canopy + roof skylights
    box(-5.4, 3.52, 7.0, 8.2, 0.26, 4.0, 0xd8c6a0),
    box(-5.4, 3.74, 7.0, 7.6, 0.2, 3.3, steel),
    box(-7.0, 3.9, 7.0, 1.6, 0.18, 1.3, WIN),
    box(-3.8, 3.9, 7.0, 1.6, 0.18, 1.3, WIN),
    // Curbside entrance canopy
    box(-5.4, 1.18, 8.68, 1.8, 1.75, 0.12, 0x3b4856),
    box(-5.4, 2.38, 8.95, 3.0, 0.16, 0.65, 0xe2b15a),
    // Articulated boarding Jetway (Fluggastbrücke) from terminal north to Gate 1
    { shape: "cyl", x: -7.8, y: 1.75, z: 5.2, sx: 0.62, sy: 2.6, sz: 0.62, color: 0xdfe4e8 },
    box(-7.8, 1.95, 4.0, 0.92, 0.96, 2.5, 0xe8ecee),
    box(-7.8, 2.02, 4.0, 0.96, 0.42, 2.0, WIN),
    { shape: "cyl", x: -7.8, y: 0.9, z: 3.0, sx: 0.18, sy: 1.4, sz: 0.18, color: steel },
    box(-7.8, 0.28, 3.0, 0.68, 0.26, 0.52, 0x262c32),
    box(-7.8, 1.95, 2.6, 1.15, 1.08, 0.58, 0x42505e),
    // Architectural ATC Control Tower (radar sits at 2.0, 7.82, 7.0!)
    { shape: "cyl", x: 2.0, y: 0.72, z: 7.0, sx: 1.28, sy: 0.9, sz: 1.28, color: 0xc8c2b6 },
    { shape: "cyl", x: 2.0, y: 3.15, z: 7.0, sx: 0.86, sy: 4.9, sz: 0.86, color: 0xf4efe6 },
    { shape: "cyl", x: 2.0, y: 5.52, z: 7.0, sx: 1.56, sy: 0.34, sz: 1.56, color: 0xbcb3a2 },
    { shape: "cyl", x: 2.0, y: 5.95, z: 7.0, sx: 1.32, sy: 0.52, sz: 1.32, color: WIN },
    { shape: "cyl", x: 2.0, y: 6.45, z: 7.0, sx: 1.54, sy: 0.58, sz: 1.54, color: WIN },
    ...[0, 1, 2, 3].map((k): Part => {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      return box(2.0 + Math.cos(a) * 1.4, 6.22, 7.0 + Math.sin(a) * 1.4, 0.12, 1.08, 0.12, steel);
    }),
    { shape: "cyl", x: 2.0, y: 6.92, z: 7.0, sx: 1.76, sy: 0.28, sz: 1.76, color: 0xe2b15a },
    { shape: "cyl", x: 2.0, y: 7.36, z: 7.0, sx: 0.44, sy: 0.62, sz: 0.44, color: 0xd84638 },
    // Spacious Curved Aircraft Hangar (South-East, open toward apron)
    box(9.2, 1.45, 6.6, 5.4, 2.35, 3.8, 0xdfe4e8),
    { shape: "cyl", x: 9.2, y: 2.62, z: 6.6, sx: 1.9, sy: 5.44, sz: 1.9, color: 0x566a7a, rz: Math.PI / 2 },
    box(9.2, 1.25, 4.68, 4.1, 1.95, 0.08, 0x323d47),
    // Windsock mast (animated windsock pivots at -12.8, 2.48, -0.8)
    { shape: "cyl", x: -12.8, y: 1.4, z: -0.8, sx: 0.07, sy: 2.5, sz: 0.07, color: 0xe8ecee },
    // Apron service vehicles: yellow baggage tug + cart + fuel truck
    box(-1.6, 0.56, 3.85, 1.15, 0.52, 0.66, yellow),
    box(-1.85, 0.88, 3.85, 0.52, 0.36, 0.58, WIN),
    box(-0.35, 0.48, 3.85, 0.95, 0.26, 0.58, 0x6a7682),
    box(-0.52, 0.72, 3.85, 0.32, 0.26, 0.42, 0xc84a36),
    box(-0.14, 0.7, 3.85, 0.32, 0.22, 0.42, 0x356894),
    box(5.6, 0.64, 3.4, 0.72, 0.68, 0.78, white),
    box(5.6, 0.78, 3.4, 0.75, 0.28, 0.64, WIN),
    { shape: "cyl", x: 4.8, y: 0.72, z: 3.4, sx: 0.42, sy: 1.45, sz: 0.42, color: 0xe6e2d8, rz: Math.PI / 2 },
    { shape: "cyl", x: 4.8, y: 0.72, z: 3.4, sx: 0.44, sy: 0.32, sz: 0.44, color: 0xd84638, rz: Math.PI / 2 },
  ];
}

/**
 * 0.191: Compact 1×1 Airport fallback for legacy saves (strictly inside x,z ∈ [-4.65, +4.65]).
 * Guarantees zero clipping into neighboring roads even on pre-0.191 saves.
 */
function airportSmallParts(): Part[] {
  const asphalt = 0x434a54;
  const apron = 0xa7aeb6;
  const white = 0xf5f2ea;
  const yellow = 0xe8bc42;
  const rz = -2.2;
  const marks: Part[] = [];
  for (let i = 0; i < 4; i += 1) {
    const mz = rz - 0.75 + i * 0.5;
    marks.push(box(-3.8, 0.29, mz, 0.55, 0.04, 0.18, white));
    marks.push(box(3.8, 0.29, mz, 0.55, 0.04, 0.18, white));
  }
  for (let i = 0; i < 5; i += 1) {
    marks.push(box(-2.6 + i * 1.3, 0.29, rz, 0.7, 0.04, 0.14, white));
  }
  return [
    box(0, -0.22, 0, 9.2, 0.72, 9.2, 0x6ea04c),
    box(0, 0.2, rz, 8.6, 0.18, 2.5, asphalt),
    box(0, 0.29, rz - 1.12, 8.4, 0.04, 0.1, white),
    box(0, 0.29, rz + 1.12, 8.4, 0.04, 0.1, white),
    ...marks,
    box(0, 0.2, 0.45, 7.6, 0.18, 2.2, apron),
    box(0, 0.29, 0.1, 6.2, 0.03, 0.12, yellow),
    // Compact Terminal
    box(-1.6, 1.3, 3.0, 4.0, 2.1, 2.2, 0xf3eee4),
    box(-1.6, 1.4, 4.12, 3.4, 1.4, 0.1, WIN),
    box(-1.6, 1.4, 1.88, 3.4, 1.3, 0.1, WIN),
    box(-1.6, 2.48, 3.0, 4.5, 0.22, 2.7, 0xd8c6a0),
    // Compact ATC Tower (radar at 2.4, 5.2, 3.0)
    { shape: "cyl", x: 2.4, y: 1.9, z: 3.0, sx: 0.62, sy: 3.4, sz: 0.62, color: 0xf4efe6 },
    { shape: "cyl", x: 2.4, y: 3.85, z: 3.0, sx: 1.05, sy: 0.75, sz: 1.05, color: WIN },
    { shape: "cyl", x: 2.4, y: 4.38, z: 3.0, sx: 1.25, sy: 0.22, sz: 1.25, color: 0xe2b15a },
    { shape: "cyl", x: 2.4, y: 4.75, z: 3.0, sx: 0.32, sy: 0.45, sz: 0.32, color: 0xd84638 },
    // Windsock mast
    { shape: "cyl", x: -3.8, y: 1.2, z: 0.4, sx: 0.06, sy: 2.1, sz: 0.06, color: 0xe8ecee },
  ];
}

export function buildCraneGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.12, 0, 0.5, 0.2, 4.2, 0xf5a318),
    box(1.85, -0.55, 0, 0.14, 1.6, 0.14, 0xf0b43c),
    box(1.85, -1.35, 0, 0.95, 0.55, 0.95, 0xe23b32),
  ]);
}

export function buildWakeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    // Port outer V-wave
    0.1, 0.03, 0.4, 0.95, 0.03, -3.4, 1.55, 0.03, -8.2,
    0.1, 0.03, 0.4, 1.55, 0.03, -8.2, 0.62, 0.03, -7.8,
    // Starboard outer V-wave
    -0.1, 0.03, 0.4, -0.95, 0.03, -3.4, -1.55, 0.03, -8.2,
    -0.1, 0.03, 0.4, -1.55, 0.03, -8.2, -0.62, 0.03, -7.8,
    // Center prop wash ribbon
    0.26, 0.035, -0.5, 0.42, 0.035, -5.6, -0.42, 0.035, -5.6,
    0.26, 0.035, -0.5, -0.42, 0.035, -5.6, -0.26, 0.035, -0.5,
  ]);
  const normals = new Float32Array(18 * 3);
  for (let i = 0; i < 18; i += 1) normals.set([0, 1, 0], i * 3);
  const colors = new Float32Array([
    1, 1, 1, 0.92, 0.97, 1, 0.48, 0.74, 0.84,
    1, 1, 1, 0.48, 0.74, 0.84, 0.85, 0.94, 1,
    1, 1, 1, 0.92, 0.97, 1, 0.48, 0.74, 0.84,
    1, 1, 1, 0.48, 0.74, 0.84, 0.85, 0.94, 1,
    0.96, 0.99, 1, 0.56, 0.8, 0.9, 0.56, 0.8, 0.9,
    0.96, 0.99, 1, 0.56, 0.8, 0.9, 0.96, 0.99, 1,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

/** Smooth coastal cobble cluster for sandy beaches and shorelines. */
export function buildBeachStoneGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "sphere", x: 0, y: 0.08, z: 0, sx: 0.48, sy: 0.22, sz: 0.36, color: 0xb5ab9a },
    { shape: "sphere", x: 0.34, y: 0.05, z: 0.14, sx: 0.32, sy: 0.16, sz: 0.26, color: 0xa0988a },
    { shape: "sphere", x: -0.26, y: 0.04, z: -0.16, sx: 0.24, sy: 0.13, sz: 0.22, color: 0xc5baa6 },
  ]);
}

/** Warm olive-gold dune grass fan for coastal beach edges. */
export function buildBeachGrassGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cone", x: 0, y: 0.32, z: 0, sx: 0.1, sy: 0.68, sz: 0.1, color: 0x9aa95c },
    { shape: "cone", x: 0.12, y: 0.26, z: 0.06, sx: 0.085, sy: 0.56, sz: 0.085, color: 0xb4b868, rz: -0.28, rx: 0.14 },
    { shape: "cone", x: -0.11, y: 0.27, z: -0.05, sx: 0.085, sy: 0.58, sz: 0.085, color: 0x879950, rz: 0.26, rx: -0.12 },
    { shape: "cone", x: 0.04, y: 0.23, z: -0.11, sx: 0.08, sy: 0.5, sz: 0.08, color: 0xc4be74, rx: -0.28 },
    { shape: "cone", x: -0.05, y: 0.24, z: 0.11, sx: 0.08, sy: 0.52, sz: 0.08, color: 0x94a458, rx: 0.26 },
  ]);
}

/** Weathered wooden shoreline mooring pilings with dark wet base and rope collar. */
export function buildBeachPilingGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: -0.22, y: 0.48, z: 0, sx: 0.14, sy: 1.05, sz: 0.14, color: 0x8a6d4b },
    { shape: "cyl", x: -0.22, y: 0.14, z: 0, sx: 0.15, sy: 0.32, sz: 0.15, color: 0x544432 },
    { shape: "cyl", x: -0.22, y: 0.72, z: 0, sx: 0.165, sy: 0.11, sz: 0.165, color: 0xcbb382 },
    { shape: "cyl", x: 0.26, y: 0.36, z: 0.16, sx: 0.13, sy: 0.82, sz: 0.13, color: 0x7e6243, rz: 0.06 },
    { shape: "cyl", x: 0.26, y: 0.12, z: 0.16, sx: 0.14, sy: 0.28, sz: 0.14, color: 0x4f4030, rz: 0.06 },
    box(0.02, 0.56, 0.08, 0.52, 0.06, 0.06, 0xc4ab7a, { ry: -0.32 }),
  ]);
}

/** Handcrafted Parkschild-palette striped beach parasol with woven towel underneath. */
export function buildBeachParasolGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Woven beach towel grounded on sand
    box(0.18, 0.035, 0.12, 1.05, 0.05, 1.65, 0xf2e8d2, { ry: 0.18 }),
    box(0.18, 0.045, 0.12, 0.82, 0.05, 0.32, 0x3b768f, { ry: 0.18 }),
    // Wooden pole slightly tilted for handcrafted charm
    { shape: "cyl", x: 0, y: 0.92, z: 0, sx: 0.05, sy: 1.88, sz: 0.05, color: 0xb68d58, rz: 0.08 },
  ];
  // Alternating cream and white (tinted via instanceColor) canopy panels
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const col = i % 2 === 0 ? 0xf6f0e2 : 0xffffff;
    parts.push(box(Math.sin(a) * 0.52 - 0.06, 1.78, Math.cos(a) * 0.52, 0.68, 0.09, 0.98, col, { ry: a, rx: 0.4 }));
  }
  parts.push({ shape: "cone", x: -0.07, y: 1.98, z: 0, sx: 0.2, sy: 0.2, sz: 0.2, color: 0xf6f0e2 });
  return compose(parts);
}

/** 0.159: Parkschild bus-stop sign ("H" plaque on dark park-green post with brass cap). */
export function buildBusStopSignGeometry(): THREE.BufferGeometry {
  return compose([
    // Stone curb base + dark green metal post
    { shape: "cyl", x: 0, y: 0.08, z: 0, sx: 0.16, sy: 0.16, sz: 0.16, color: 0xb9b09c },
    { shape: "cyl", x: 0, y: 1.15, z: 0, sx: 0.055, sy: 2.15, sz: 0.055, color: 0x1b3d34 },
    // Brass finial cap
    { shape: "sphere", x: 0, y: 2.28, z: 0, sx: 0.09, sy: 0.09, sz: 0.09, color: 0xe2b14a },
    // Small cream timetable box on the post
    box(0, 1.25, 0.075, 0.24, 0.34, 0.07, 0xf3e9d2),
    box(0, 1.25, 0.115, 0.19, 0.26, 0.02, 0x264b40),
    // Parkschild sign board: gold rim, dark park-green badge, cream H-bars
    box(0, 1.96, 0, 0.56, 0.56, 0.08, 0xf2b33d),
    box(0, 1.96, 0, 0.44, 0.44, 0.095, 0x1c453a),
    box(-0.085, 1.96, 0, 0.06, 0.26, 0.11, 0xf5ecd6),
    box(0.085, 1.96, 0, 0.06, 0.26, 0.11, 0xf5ecd6),
    box(0, 1.96, 0, 0.19, 0.055, 0.11, 0xf5ecd6),
  ]);
}

/** 0.159: Charming signal-red street postbox on dark green plinth with cream mail-slot plaque. */
export function buildPostboxGeometry(): THREE.BufferGeometry {
  return compose([
    // Dark green base plinth
    box(0, 0.12, 0, 0.46, 0.24, 0.42, 0x1b3b32),
    // Signal-red postbox body
    box(0, 0.66, 0, 0.4, 0.86, 0.36, 0xc83a2b),
    // Gently overhanging roof cap
    box(0, 1.13, 0, 0.46, 0.1, 0.42, 0xb23022),
    { shape: "cyl", x: 0, y: 1.21, z: 0, sx: 0.16, sy: 0.08, sz: 0.16, color: 0xc83a2b },
    // Cream schedule plaque & dark mail slot on front
    box(0, 0.94, 0.185, 0.26, 0.06, 0.03, 0x1b2421),
    box(0, 0.68, 0.185, 0.22, 0.26, 0.025, 0xf3e9d2),
    box(0, 0.72, 0.198, 0.16, 0.04, 0.015, 0xf2b33d),
  ]);
}

/** 0.159: Corner street planter with stone/terracotta rim, lush hedge shrub & warm blossoms. */
export function buildStreetPlanterGeometry(): THREE.BufferGeometry {
  return compose([
    // Terracotta planter box with cream stone lip
    box(0, 0.22, 0, 0.72, 0.44, 0.72, 0xc66b4c),
    box(0, 0.46, 0, 0.78, 0.08, 0.78, 0xdfd3bc),
    // Lush layered greenery
    { shape: "sphere", x: 0, y: 0.68, z: 0, sx: 0.36, sy: 0.3, sz: 0.36, color: 0x3f713c },
    { shape: "sphere", x: 0.14, y: 0.66, z: 0.12, sx: 0.24, sy: 0.22, sz: 0.24, color: 0x568a48 },
    { shape: "sphere", x: -0.15, y: 0.64, z: -0.1, sx: 0.22, sy: 0.2, sz: 0.22, color: 0x4b7d42 },
    // Warm Parkschild blossoms (gold, cream, signal red)
    { shape: "sphere", x: 0.16, y: 0.84, z: 0.08, sx: 0.09, sy: 0.09, sz: 0.09, color: 0xf2b33d },
    { shape: "sphere", x: -0.14, y: 0.82, z: 0.14, sx: 0.085, sy: 0.085, sz: 0.085, color: 0xf5ecd6 },
    { shape: "sphere", x: 0.02, y: 0.86, z: -0.15, sx: 0.085, sy: 0.085, sz: 0.085, color: 0xd84434 },
  ]);
}

/** 0.161: Low trimmed Parkschild boxwood garden hedge with stone curb & subtle blossoms. */
export function buildYardHedgeGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.06, 0, 2.18, 0.12, 0.56, 0xd4c8b2),
    box(0, 0.34, 0, 2.08, 0.44, 0.44, 0x3f713b),
    { shape: "sphere", x: -0.68, y: 0.52, z: 0.02, sx: 0.34, sy: 0.22, sz: 0.26, color: 0x4f8446 },
    { shape: "sphere", x: 0.0, y: 0.55, z: -0.02, sx: 0.38, sy: 0.24, sz: 0.28, color: 0x568c4a },
    { shape: "sphere", x: 0.68, y: 0.52, z: 0.02, sx: 0.34, sy: 0.22, sz: 0.26, color: 0x487d41 },
    { shape: "sphere", x: -0.52, y: 0.64, z: 0.14, sx: 0.075, sy: 0.075, sz: 0.075, color: 0xf2b33d },
    { shape: "sphere", x: 0.24, y: 0.66, z: 0.12, sx: 0.07, sy: 0.07, sz: 0.07, color: 0xf5ecd6 },
    { shape: "sphere", x: 0.72, y: 0.62, z: -0.1, sx: 0.07, sy: 0.07, sz: 0.07, color: 0xd84b3a },
  ]);
}

/** 0.161: Charming warm-cream residential picket fence segment with timber corner posts. */
export function buildYardFenceGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    box(-1.02, 0.32, 0, 0.14, 0.64, 0.14, 0x8b6946),
    box(1.02, 0.32, 0, 0.14, 0.64, 0.14, 0x8b6946),
    box(0, 0.19, 0, 2.04, 0.07, 0.07, 0xeae0cb),
    box(0, 0.44, 0, 2.04, 0.07, 0.07, 0xeae0cb),
  ];
  for (let i = -3; i <= 3; i += 1) {
    const px = i * 0.28;
    parts.push(box(px, 0.3, 0.02, 0.11, 0.52, 0.055, 0xf6eedc));
    parts.push({ shape: "cone", x: px, y: 0.6, z: 0.02, sx: 0.075, sy: 0.1, sz: 0.055, color: 0xf6eedc });
  }
  return compose(parts);
}

/** 0.161: Low stone-edged residential/shop flowerbed with lush foliage and warm blossoms. */
export function buildYardFlowerbedGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.11, 0, 1.72, 0.22, 0.62, 0xcabfa8),
    box(0, 0.18, 0, 1.54, 0.14, 0.46, 0x5c4632),
    { shape: "sphere", x: -0.48, y: 0.3, z: 0.02, sx: 0.28, sy: 0.18, sz: 0.22, color: 0x45793e },
    { shape: "sphere", x: 0.0, y: 0.33, z: -0.02, sx: 0.32, sy: 0.2, sz: 0.24, color: 0x568d4a },
    { shape: "sphere", x: 0.48, y: 0.3, z: 0.03, sx: 0.28, sy: 0.18, sz: 0.22, color: 0x4c8243 },
    { shape: "sphere", x: -0.52, y: 0.43, z: 0.05, sx: 0.09, sy: 0.09, sz: 0.09, color: 0xd84b3a },
    { shape: "sphere", x: -0.16, y: 0.46, z: 0.06, sx: 0.09, sy: 0.09, sz: 0.09, color: 0xf2b33d },
    { shape: "sphere", x: 0.18, y: 0.45, z: -0.06, sx: 0.085, sy: 0.085, sz: 0.085, color: 0xf6eedb },
    { shape: "sphere", x: 0.5, y: 0.43, z: 0.04, sx: 0.09, sy: 0.09, sz: 0.09, color: 0xf2b33d },
  ]);
}

/** 0.166: Warm timber-deck / flagstone residential backyard patio with stepping stone. */
export function buildBackyardPatioGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Low stone border frame
    box(0, 0.045, 0, 2.38, 0.09, 1.18, 0xb8ad98),
    // Timber deck planks
    box(0, 0.095, -0.34, 2.22, 0.045, 0.28, 0xa8825a),
    box(0, 0.095, 0.0, 2.22, 0.045, 0.28, 0x9b7650),
    box(0, 0.095, 0.34, 2.22, 0.045, 0.28, 0xa8825a),
    // Stepping stone toward back door (+Z)
    box(0, 0.04, 0.78, 0.68, 0.07, 0.34, 0xc9beaa),
  ];
  return compose(parts);
}

/** 0.166: Cozy backyard table, two garden stools & warm sun-umbrella. */
export function buildBackyardUmbrellaTableGeometry(): THREE.BufferGeometry {
  return compose([
    // Table base & round timber tabletop
    { shape: "cyl", x: 0, y: 0.32, z: 0, sx: 0.1, sy: 0.62, sz: 0.1, color: 0x6f5236 },
    { shape: "cyl", x: 0, y: 0.64, z: 0, sx: 0.76, sy: 0.08, sz: 0.76, color: 0xd9c7a8 },
    // Two little garden chairs flanking the table
    box(-0.56, 0.26, 0.06, 0.32, 0.42, 0.32, 0x8e6b48),
    box(-0.68, 0.52, 0.06, 0.08, 0.34, 0.32, 0x8e6b48),
    box(0.56, 0.26, -0.06, 0.32, 0.42, 0.32, 0x8e6b48),
    box(0.68, 0.52, -0.06, 0.08, 0.34, 0.32, 0x8e6b48),
    // Sun umbrella pole & bright warm canopy
    { shape: "cyl", x: 0, y: 1.08, z: 0, sx: 0.065, sy: 1.24, sz: 0.065, color: 0x5c442c },
    { shape: "cone", x: 0, y: 1.64, z: 0, sx: 1.26, sy: 0.42, sz: 1.26, color: 0xd9563c },
    { shape: "cone", x: 0, y: 1.72, z: 0, sx: 0.54, sy: 0.2, sz: 0.54, color: 0xf6ebd4 },
  ]);
}

/** 0.166: Timber-framed vegetable & herb raised bed with leafy rows and tiny ripe produce. */
export function buildBackyardRaisedBedGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.2, 0, 1.56, 0.4, 0.86, 0x8a6440),
    box(0, 0.34, 0, 1.4, 0.18, 0.7, 0x4f3b28),
    // Two leafy vegetable rows
    { shape: "sphere", x: -0.44, y: 0.48, z: -0.14, sx: 0.24, sy: 0.17, sz: 0.2, color: 0x4a823f },
    { shape: "sphere", x: 0.0, y: 0.5, z: -0.14, sx: 0.26, sy: 0.18, sz: 0.22, color: 0x5d9949 },
    { shape: "sphere", x: 0.44, y: 0.48, z: -0.14, sx: 0.24, sy: 0.17, sz: 0.2, color: 0x4c8741 },
    { shape: "sphere", x: -0.38, y: 0.47, z: 0.16, sx: 0.22, sy: 0.16, sz: 0.19, color: 0x629e4c },
    { shape: "sphere", x: 0.06, y: 0.49, z: 0.16, sx: 0.24, sy: 0.17, sz: 0.2, color: 0x487d3d },
    { shape: "sphere", x: 0.46, y: 0.47, z: 0.16, sx: 0.22, sy: 0.16, sz: 0.19, color: 0x589445 },
    // Tiny tomatoes & marigolds
    { shape: "sphere", x: -0.42, y: 0.6, z: -0.1, sx: 0.075, sy: 0.075, sz: 0.075, color: 0xe24b3a },
    { shape: "sphere", x: 0.04, y: 0.62, z: -0.12, sx: 0.075, sy: 0.075, sz: 0.075, color: 0xf0b83a },
    { shape: "sphere", x: 0.42, y: 0.59, z: 0.18, sx: 0.075, sy: 0.075, sz: 0.075, color: 0xe24b3a },
  ]);
}

/** 0.166: Compact backyard fruit tree with slim trunk, sunlit crown & tiny golden-red fruit. */
export function buildBackyardTreeGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.48, z: 0, sx: 0.16, sy: 0.96, sz: 0.16, color: 0x6f4f34 },
    { shape: "sphere", x: 0, y: 1.24, z: 0, sx: 0.68, sy: 0.56, sz: 0.68, color: 0x467a3e },
    { shape: "sphere", x: -0.26, y: 1.44, z: 0.16, sx: 0.48, sy: 0.42, sz: 0.46, color: 0x5a944a },
    { shape: "sphere", x: 0.24, y: 1.5, z: -0.14, sx: 0.46, sy: 0.4, sz: 0.44, color: 0x6ca452 },
    { shape: "sphere", x: 0.02, y: 1.72, z: 0.04, sx: 0.36, sy: 0.32, sz: 0.36, color: 0x7cb25a },
    // Small fruit accents
    { shape: "sphere", x: -0.44, y: 1.38, z: 0.28, sx: 0.08, sy: 0.08, sz: 0.08, color: 0xe5533e },
    { shape: "sphere", x: 0.42, y: 1.44, z: 0.14, sx: 0.08, sy: 0.08, sz: 0.08, color: 0xf4be44 },
    { shape: "sphere", x: 0.06, y: 1.56, z: -0.42, sx: 0.08, sy: 0.08, sz: 0.08, color: 0xe5533e },
  ]);
}

/** 0.166: Miniature timber garden shed with pitched shingle roof, plank door & small window. */
export function buildBackyardShedGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.06, 0, 1.38, 0.12, 1.12, 0xa89d8a),
    box(0, 0.68, 0, 1.24, 1.12, 0.98, 0x9b744c),
    // Door on +Z side (facing the house/yard)
    box(-0.22, 0.56, 0.5, 0.42, 0.88, 0.06, 0x6c4c30),
    // Small cream-framed garden window
    box(0.32, 0.78, 0.5, 0.34, 0.34, 0.06, 0xf2e8d4),
    box(0.32, 0.78, 0.52, 0.24, 0.24, 0.04, 0x6f9ab8),
    // Pitched shingle roof
    box(0, 1.32, -0.24, 1.42, 0.14, 0.68, 0x5d4a3d, { rx: -0.36 }),
    box(0, 1.32, 0.24, 1.42, 0.14, 0.68, 0x5d4a3d, { rx: 0.36 }),
    box(0, 1.46, 0, 1.44, 0.1, 0.12, 0x4b3b30),
  ]);
}

/** 0.166: Backyard kettle barbecue grill + cozy wooden garden bench. */
export function buildBackyardGrillBenchGeometry(): THREE.BufferGeometry {
  return compose([
    // Wooden bench on the left
    box(-0.34, 0.26, 0, 0.88, 0.08, 0.36, 0xa57c52),
    box(-0.34, 0.48, -0.15, 0.88, 0.32, 0.07, 0x966e46),
    box(-0.68, 0.14, 0, 0.08, 0.28, 0.32, 0x464a4f),
    box(0.0, 0.14, 0, 0.08, 0.28, 0.32, 0x464a4f),
    // Kettle barbecue grill on the right
    { shape: "cyl", x: 0.48, y: 0.28, z: 0, sx: 0.06, sy: 0.56, sz: 0.06, color: 0x3a3e44 },
    { shape: "sphere", x: 0.48, y: 0.62, z: 0, sx: 0.28, sy: 0.24, sz: 0.28, color: 0x2b2f35 },
    { shape: "sphere", x: 0.48, y: 0.72, z: 0, sx: 0.26, sy: 0.14, sz: 0.26, color: 0xc24032 },
  ]);
}

/** 0.161: Gentle lakeside & sheltered-cove cattail reed cluster. */
export function buildShoreReedGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cone", x: 0, y: 0.62, z: 0, sx: 0.07, sy: 1.28, sz: 0.07, color: 0x6a8b46 },
    { shape: "cyl", x: 0, y: 0.96, z: 0, sx: 0.085, sy: 0.26, sz: 0.085, color: 0x5c3c24 },
    { shape: "cone", x: 0.16, y: 0.52, z: 0.1, sx: 0.065, sy: 1.08, sz: 0.065, color: 0x7b9c52, rz: -0.18, rx: 0.12 },
    { shape: "cyl", x: 0.24, y: 0.82, z: 0.16, sx: 0.08, sy: 0.24, sz: 0.08, color: 0x533520, rz: -0.18, rx: 0.12 },
    { shape: "cone", x: -0.15, y: 0.56, z: -0.08, sx: 0.065, sy: 1.16, sz: 0.065, color: 0x5c7d3c, rz: 0.16, rx: -0.1 },
    { shape: "cyl", x: -0.22, y: 0.88, z: -0.12, sx: 0.08, sy: 0.24, sz: 0.08, color: 0x614026, rz: 0.16, rx: -0.1 },
    { shape: "cone", x: 0.06, y: 0.42, z: -0.16, sx: 0.06, sy: 0.88, sz: 0.06, color: 0x86a45c, rx: -0.24 },
    { shape: "cone", x: -0.1, y: 0.44, z: 0.16, sx: 0.06, sy: 0.92, sz: 0.06, color: 0x6e8f48, rx: 0.22, rz: 0.1 },
  ]);
}

/** 0.180: Calm-water floating lily pad cluster with a delicate blossom for inland lakes & streams. */
export function buildWaterLilyGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.025, z: 0, sx: 0.62, sy: 0.04, sz: 0.58, color: 0x4d8e42 },
    { shape: "cyl", x: 0.48, y: 0.02, z: 0.24, sx: 0.44, sy: 0.036, sz: 0.42, color: 0x5ca04c },
    { shape: "cyl", x: -0.38, y: 0.02, z: 0.36, sx: 0.36, sy: 0.034, sz: 0.34, color: 0x44823a },
    { shape: "sphere", x: 0.06, y: 0.09, z: -0.02, sx: 0.18, sy: 0.12, sz: 0.18, color: 0xffd8e4 },
    { shape: "sphere", x: 0.06, y: 0.13, z: -0.02, sx: 0.08, sy: 0.07, sz: 0.08, color: 0xffe484 },
  ]);
}

/** 0.175: Generously proportioned lakeside/coastal wooden pier extending along +Z with bollards, lantern post & moored rowboat. */
export function buildShorePierGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Heavy longitudinal timber stringers under the deck
    box(-1.32, -0.06, 2.35, 0.24, 0.2, 8.2, 0x674e32),
    box(0, -0.06, 2.35, 0.2, 0.18, 8.1, 0x5f472e),
    box(1.32, -0.06, 2.35, 0.24, 0.2, 8.2, 0x674e32),
    // Timber crossbeams bracing the pilings
    box(0, -0.26, -0.6, 3.1, 0.16, 0.22, 0x5b442b),
    box(0, -0.26, 2.2, 3.1, 0.16, 0.22, 0x5b442b),
    box(0, -0.26, 5.2, 3.1, 0.16, 0.22, 0x5b442b),
    // Eight sturdy timber pilings reaching deep into the waterbed
    { shape: "cyl", x: -1.44, y: -0.95, z: -0.8, sx: 0.26, sy: 2.1, sz: 0.26, color: 0x543f2a },
    { shape: "cyl", x: 1.44, y: -0.95, z: -0.8, sx: 0.26, sy: 2.1, sz: 0.26, color: 0x543f2a },
    { shape: "cyl", x: -1.44, y: -0.95, z: 1.4, sx: 0.26, sy: 2.1, sz: 0.26, color: 0x4f3b27 },
    { shape: "cyl", x: 1.44, y: -0.95, z: 1.4, sx: 0.26, sy: 2.1, sz: 0.26, color: 0x4f3b27 },
    { shape: "cyl", x: -1.44, y: -0.95, z: 3.6, sx: 0.27, sy: 2.1, sz: 0.27, color: 0x4b3825 },
    { shape: "cyl", x: 1.44, y: -0.95, z: 3.6, sx: 0.27, sy: 2.1, sz: 0.27, color: 0x4b3825 },
    { shape: "cyl", x: -1.44, y: -0.95, z: 5.85, sx: 0.3, sy: 2.1, sz: 0.3, color: 0x473523 },
    { shape: "cyl", x: 1.44, y: -0.95, z: 5.85, sx: 0.3, sy: 2.1, sz: 0.3, color: 0x473523 },
    // Four rope-wrapped mooring bollards along the pier
    { shape: "cyl", x: -1.44, y: 0.44, z: 1.4, sx: 0.26, sy: 0.78, sz: 0.26, color: 0x826443 },
    { shape: "cyl", x: -1.44, y: 0.6, z: 1.4, sx: 0.3, sy: 0.14, sz: 0.3, color: 0xd0b886 },
    { shape: "cyl", x: 1.44, y: 0.44, z: 1.4, sx: 0.26, sy: 0.78, sz: 0.26, color: 0x7b5e3f },
    { shape: "cyl", x: 1.44, y: 0.6, z: 1.4, sx: 0.3, sy: 0.14, sz: 0.3, color: 0xd0b886 },
    { shape: "cyl", x: -1.44, y: 0.48, z: 5.85, sx: 0.29, sy: 0.86, sz: 0.29, color: 0x826443 },
    { shape: "cyl", x: -1.44, y: 0.66, z: 5.85, sx: 0.33, sy: 0.16, sz: 0.33, color: 0xd4bc8a },
    { shape: "cyl", x: 1.44, y: 0.48, z: 5.85, sx: 0.29, sy: 0.86, sz: 0.29, color: 0x7b5e3f },
    { shape: "cyl", x: 1.44, y: 0.66, z: 5.85, sx: 0.33, sy: 0.16, sz: 0.33, color: 0xd4bc8a },
    // Wooden dock lantern post at the far right corner
    { shape: "cyl", x: 1.38, y: 1.25, z: 5.45, sx: 0.14, sy: 2.3, sz: 0.14, color: 0x4a3826 },
    box(1.18, 2.26, 5.45, 0.5, 0.1, 0.1, 0x3b3026),
    box(0.98, 2.04, 5.45, 0.26, 0.32, 0.26, 0xffe49a),
    box(0.98, 2.22, 5.45, 0.34, 0.08, 0.34, 0x2e353b),
    // Small wooden fisherman's crate & bench near the shore end
    box(-1.05, 0.36, 0.35, 0.66, 0.48, 0.58, 0xb28754),
    box(-1.05, 0.61, 0.35, 0.7, 0.06, 0.62, 0x987043),
    // Moored wooden rowboat resting beside the pier on the water
    box(2.45, -0.34, 3.65, 1.18, 0.34, 2.65, 0x8f5634),
    box(2.45, -0.22, 3.65, 0.96, 0.18, 2.25, 0x6c4228),
    box(2.45, -0.14, 3.65, 0.98, 0.07, 0.34, 0xbe9460),
    box(2.45, -0.14, 4.55, 0.76, 0.07, 0.36, 0xbe9460),
    box(2.45, -0.14, 2.72, 0.76, 0.07, 0.36, 0xbe9460),
    // Side edge guard timbers along the pier deck
    box(-1.62, 0.2, 2.35, 0.14, 0.14, 8.2, 0x765a3a),
    box(1.62, 0.2, 2.35, 0.14, 0.14, 8.2, 0x765a3a),
  ];
  // 14 weathered timber deck planks across the 3.4m wide pier
  for (let i = 0; i < 14; i += 1) {
    const pz = -1.45 + i * 0.58;
    const col = i % 3 === 0 ? 0xa5835c : i % 3 === 1 ? 0x967550 : 0x8b6b47;
    parts.push(box(0, 0.1, pz, 3.36, 0.13, 0.5, col));
  }
  return compose(parts);
}

/** 0.175: Charming rustic arched wooden footbridge spanning 1 water cell (10.6 units along Z, 3.2 units wide). */
export function buildRusticWoodBridgeGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Heavy log stringers spanning between banks
    box(-1.26, 0.08, 0, 0.26, 0.26, 10.6, 0x62492f),
    box(0, 0.1, 0, 0.22, 0.22, 10.5, 0x5a432b),
    box(1.26, 0.08, 0, 0.26, 0.26, 10.6, 0x62492f),
    // Stone abutments anchoring both ends into the banks
    box(0, -0.18, -5.15, 3.55, 0.7, 0.9, 0x958f84),
    box(0, -0.18, 5.15, 3.55, 0.7, 0.9, 0x958f84),
    // Four sturdy submerged timber pilings
    { shape: "cyl", x: -1.32, y: -0.9, z: -2.6, sx: 0.28, sy: 2.2, sz: 0.28, color: 0x4e3a26 },
    { shape: "cyl", x: 1.32, y: -0.9, z: -2.6, sx: 0.28, sy: 2.2, sz: 0.28, color: 0x4e3a26 },
    { shape: "cyl", x: -1.32, y: -0.9, z: 2.6, sx: 0.28, sy: 2.2, sz: 0.28, color: 0x4e3a26 },
    { shape: "cyl", x: 1.32, y: -0.9, z: 2.6, sx: 0.28, sy: 2.2, sz: 0.28, color: 0x4e3a26 },
    // Cross-braces between pilings
    box(0, -0.22, -2.6, 2.9, 0.18, 0.22, 0x5c452d),
    box(0, -0.22, 2.6, 2.9, 0.18, 0.22, 0x5c452d),
    // Continuous rustic wooden handrails (top + mid rail on both sides)
    box(-1.5, 1.18, 0, 0.16, 0.14, 10.2, 0x8d6c47),
    box(1.5, 1.18, 0, 0.16, 0.14, 10.2, 0x8d6c47),
    box(-1.5, 0.72, 0, 0.11, 0.1, 10.0, 0x7a5c3c),
    box(1.5, 0.72, 0, 0.11, 0.1, 10.0, 0x7a5c3c),
  ];
  // Gentle arched timber deck planks
  for (let i = 0; i < 18; i += 1) {
    const t = i / 17;
    const pz = -4.95 + t * 9.9;
    const arch = Math.sin(t * Math.PI) * 0.26;
    const col = i % 3 === 0 ? 0xa9865d : i % 3 === 1 ? 0x997751 : 0x8f6e49;
    parts.push(box(0, 0.24 + arch, pz, 3.16, 0.14, 0.49, col));
  }
  // Vertical wooden handrail posts on both sides
  for (const pz of [-4.8, -2.4, 0, 2.4, 4.8]) {
    const arch = Math.cos((pz / 5.0) * (Math.PI * 0.5)) * 0.22;
    for (const sx of [-1.5, 1.5]) {
      parts.push(box(sx, 0.72 + arch * 0.5, pz, 0.2, 1.12, 0.2, 0x6c5134));
    }
  }
  return compose(parts);
}

/** 0.175: Multi-lobed organic wilderness shrub / bush cluster (tinted per biome). */
export function buildWildBushGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "sphere", x: 0, y: 0.34, z: 0, sx: 0.68, sy: 0.52, sz: 0.66, color: 0x6fa84b },
    { shape: "sphere", x: 0.34, y: 0.26, z: 0.16, sx: 0.48, sy: 0.4, sz: 0.46, color: 0x7cb654 },
    { shape: "sphere", x: -0.32, y: 0.28, z: -0.14, sx: 0.5, sy: 0.42, sz: 0.48, color: 0x5f9640 },
    { shape: "sphere", x: 0.08, y: 0.46, z: -0.22, sx: 0.44, sy: 0.36, sz: 0.42, color: 0x86c05e },
    { shape: "sphere", x: -0.16, y: 0.22, z: 0.32, sx: 0.4, sy: 0.34, sz: 0.4, color: 0x69a046 },
  ]);
}

/** 0.175: Sunlit wildflower cluster with delicate green stems and blossom heads. */
export function buildWildFlowerGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    // Low leafy base
    { shape: "sphere", x: 0, y: 0.1, z: 0, sx: 0.42, sy: 0.16, sz: 0.42, color: 0x68a846 },
    // Stems + blossom heads
    { shape: "cyl", x: -0.16, y: 0.22, z: -0.12, sx: 0.04, sy: 0.34, sz: 0.04, color: 0x5c983c },
    { shape: "sphere", x: -0.16, y: 0.42, z: -0.12, sx: 0.17, sy: 0.11, sz: 0.17, color: 0xfff08a },
    { shape: "cyl", x: 0.18, y: 0.24, z: 0.08, sx: 0.04, sy: 0.38, sz: 0.04, color: 0x5c983c },
    { shape: "sphere", x: 0.18, y: 0.46, z: 0.08, sx: 0.18, sy: 0.12, sz: 0.18, color: 0xffd2e0 },
    { shape: "cyl", x: -0.04, y: 0.26, z: 0.18, sx: 0.04, sy: 0.4, sz: 0.04, color: 0x639e40 },
    { shape: "sphere", x: -0.04, y: 0.49, z: 0.18, sx: 0.16, sy: 0.11, sz: 0.16, color: 0xffffff },
    { shape: "cyl", x: 0.08, y: 0.2, z: -0.2, sx: 0.04, sy: 0.3, sz: 0.04, color: 0x589238 },
    { shape: "sphere", x: 0.08, y: 0.38, z: -0.2, sx: 0.15, sy: 0.1, sz: 0.15, color: 0xd8c2ff },
  ];
  return compose(parts);
}

/** 0.175: Fanned arching woodland fern / tall wild grass cluster. */
export function buildFernGeometry(): THREE.BufferGeometry {
  const fronds = 8;
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const base = new THREE.Color(0x4b8a3a);
  const mid = new THREE.Color(0x6db04c);
  const tip = new THREE.Color(0x9ad468);
  for (let i = 0; i < fronds; i += 1) {
    const a = (i / fronds) * Math.PI * 2 + (i % 2) * 0.22;
    const h = 0.56 + (i % 3) * 0.16;
    const reach = 0.52 + (i % 2) * 0.16;
    const w = 0.14 + (i % 2) * 0.03;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const tx = -dz * w;
    const tz = dx * w;
    const mx = dx * reach * 0.55;
    const mz = dz * reach * 0.55;
    const my = h * 0.72;
    const ex = dx * reach;
    const ez = dz * reach;
    const ey = h * 0.52;
    // Lower half of frond
    pos.push(-tx * 0.45, 0.02, -tz * 0.45, tx * 0.45, 0.02, tz * 0.45, mx, my, mz);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(base.r, base.g, base.b, base.r, base.g, base.b, mid.r, mid.g, mid.b);
    // Arching upper tip of frond
    pos.push(mx - tx * 0.7, my, mz - tz * 0.7, mx + tx * 0.7, my, mz + tz * 0.7, ex, ey, ez);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(mid.r, mid.g, mid.b, mid.r, mid.g, mid.b, tip.r, tip.g, tip.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Soft whitewater strip for shoreline surf (scaled/rotated per instance). */
export function buildFoamGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "sphere", x: 0, y: 0.04, z: 0, sx: 1.15, sy: 0.08, sz: 0.42, color: 0xf7fbff },
    { shape: "sphere", x: 0.35, y: 0.035, z: 0.02, sx: 0.7, sy: 0.06, sz: 0.28, color: 0xeef6fc },
    { shape: "sphere", x: -0.32, y: 0.03, z: -0.02, sx: 0.62, sy: 0.055, sz: 0.24, color: 0xf2f8fd },
  ]);
}

/** 0.169: 6-blade fanned grass tuft with up-facing normals & dark-base → sunlit-tip gradient (matches park meadows). */
export function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const blades = 6;
  const pos: number[] = [];
  const norm: number[] = [];
  const col: number[] = [];
  const base = new THREE.Color(0x7cb852);
  const tip = new THREE.Color(0xc2eb7a);
  for (let i = 0; i < blades; i += 1) {
    const a = (i / blades) * Math.PI * 2 + (i % 2) * 0.28;
    const h = 0.42 + (i % 3) * 0.14;
    const w = 0.085 + (i % 2) * 0.025;
    const lean = 0.12 + (i % 3) * 0.05;
    const r = 0.06 + (i % 2) * 0.05;
    const cx = Math.cos(a) * r;
    const cz = Math.sin(a) * r;
    const tx = -Math.sin(a) * w;
    const tz = Math.cos(a) * w;
    const lx = Math.cos(a) * lean;
    const lz = Math.sin(a) * lean;
    pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + lx, h, cz + lz);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

export type BoatKind = "cargo" | "fish" | "ferry" | "sail";

/**
 * 0.169: Detailed studio boats with deep submerged antifouling keels (y = -0.18..+0.14)
 * so every hull sits cleanly ON the waterline (never floating), with cabins, glazing, masts/sails & deck detail.
 */
export function buildBoatGeometry(kind: BoatKind): THREE.BufferGeometry {
  const antiFoul = 0xb63828;
  const white = 0xf5f0e4;
  const navy = 0x224668;
  const teak = 0xc99c62;
  const rail = 0xdde2e6;
  let geo: THREE.BufferGeometry;
  if (kind === "fish") {
    // Coastal fishing trawler: red keel, cream hull, teak deck, glazed wheelhouse, A-frame mast & nets
    geo = compose([
      box(-0.18, -0.02, 0, 1.82, 0.32, 0.86, antiFoul),     // Deep submerged antifouling hull
      box(-0.18, 0.15, 0, 1.86, 0.06, 0.88, white),         // Crisp waterline boot-top
      box(-0.18, 0.3, 0, 1.84, 0.26, 0.86, 0x28567c),       // Navy freeboard
      { shape: "cone", x: 0.98, y: 0.18, z: 0, sx: 0.43, sy: 0.86, sz: 0.43, color: 0x28567c, rz: -Math.PI / 2 },
      { shape: "cone", x: 0.92, y: 0.02, z: 0, sx: 0.41, sy: 0.78, sz: 0.41, color: antiFoul, rz: -Math.PI / 2 },
      box(-0.18, 0.44, 0, 1.7, 0.06, 0.76, teak),           // Teak working deck
      box(-0.56, 0.76, 0, 0.82, 0.56, 0.64, white),         // Wheelhouse cabin
      box(-0.56, 0.84, 0, 0.86, 0.22, 0.68, WIN),           // Wrap-around glazed windows
      box(-0.56, 1.06, 0, 0.94, 0.08, 0.72, 0x3b4d5c),      // Cabin roof visor
      { shape: "cyl", x: -0.72, y: 1.24, z: 0, sx: 0.08, sy: 0.42, sz: 0.08, color: 0xd94e32 }, // Exhaust stack
      { shape: "cyl", x: 0.12, y: 1.16, z: 0, sx: 0.045, sy: 1.5, sz: 0.045, color: 0xe7dcc4 }, // Mast
      box(0.12, 1.48, 0.3, 0.045, 0.72, 0.56, 0x6a7c86, { rx: 0.55 }),
      box(0.12, 1.48, -0.3, 0.045, 0.72, 0.56, 0x6a7c86, { rx: -0.55 }),
      box(-0.92, 0.58, 0.22, 0.26, 0.22, 0.26, 0xe87b32),   // Orange fish crate
      { shape: "cyl", x: -0.56, y: 0.64, z: 0.35, sx: 0.12, sy: 0.05, sz: 0.12, color: 0xe24230, rx: Math.PI / 2 },
    ]);
  } else if (kind === "sail") {
    // Graceful sailing yacht: deep keel, sleek white/navy hull, teak cockpit, mast, boom, billowing mainsail + jib
    geo = compose([
      box(-0.08, -0.04, 0, 2.05, 0.28, 0.76, antiFoul),     // Deep waterline keel
      box(-0.08, 0.14, 0, 2.14, 0.07, 0.84, navy),          // Navy sheer stripe (proud of hull)
      box(-0.08, 0.29, 0, 2.1, 0.22, 0.8, white),           // Sculpted white topsides
      { shape: "cone", x: 1.24, y: 0.2, z: 0, sx: 0.4, sy: 0.96, sz: 0.4, color: white, rz: -Math.PI / 2 },
      { shape: "cone", x: 1.16, y: 0.02, z: 0, sx: 0.36, sy: 0.82, sz: 0.36, color: antiFoul, rz: -Math.PI / 2 },
      box(-0.18, 0.4, 0, 1.88, 0.06, 0.68, teak),           // Teak cockpit & deck
      box(0.08, 0.54, 0, 0.88, 0.22, 0.52, white),          // Low coachroof cabin trunk
      box(0.08, 0.56, 0, 0.72, 0.1, 0.55, WIN),             // Cabin porthole glazing
      // Tall aluminum mast + spreaders + boom
      { shape: "cyl", x: 0.16, y: 1.72, z: 0, sx: 0.045, sy: 2.65, sz: 0.045, color: 0xd0d6dc },
      box(0.16, 2.05, 0, 0.04, 0.04, 0.68, 0xd0d6dc),       // Spreaders
      box(-0.36, 0.86, 0, 1.08, 0.05, 0.05, 0xbec6cc),      // Boom
      // Billowing warm-cream mainsail (slight heel angle) + foresail jib
      box(-0.32, 1.78, 0.05, 0.96, 1.78, 0.05, 0xfcf8ee, { ry: 0.12 }),
      box(-0.12, 2.35, 0.04, 0.55, 0.78, 0.05, 0xfcf8ee, { ry: 0.12, rz: -0.25 }),
      box(0.62, 1.56, -0.04, 0.72, 1.48, 0.05, 0xf7f1e2, { ry: -0.14, rz: 0.24 }),
      // Masthead wind vane / red pennant
      box(0.06, 3.04, 0, 0.24, 0.08, 0.03, 0xe23d2e),
    ]);
  } else if (kind === "ferry") {
    // Excursion motorboat / harbor passenger ferry: twin deck, panoramic saloon, sun deck, railings & bridge
    geo = compose([
      box(-0.15, -0.04, 0, 3.2, 0.34, 1.28, antiFoul),      // Deep submerged antifouling hull
      box(-0.15, 0.16, 0, 3.24, 0.08, 1.3, navy),           // Navy waterline band
      box(-0.15, 0.36, 0, 3.22, 0.32, 1.28, white),         // Crisp white hull
      { shape: "cone", x: 1.66, y: 0.28, z: 0, sx: 0.62, sy: 1.05, sz: 0.62, color: white, rz: -Math.PI / 2 },
      { shape: "cone", x: 1.56, y: 0.04, z: 0, sx: 0.58, sy: 0.92, sz: 0.58, color: antiFoul, rz: -Math.PI / 2 },
      box(-0.08, 0.56, 0, 2.95, 0.12, 1.18, teak),          // Main promenade deck
      // Lower panoramic glazed passenger saloon
      box(-0.22, 0.98, 0, 2.38, 0.72, 1.02, 0x2d78a6),
      box(-0.22, 1.06, 0, 2.44, 0.32, 1.06, WIN),
      box(-0.22, 1.38, 0, 2.54, 0.1, 1.12, white),          // Upper sun deck slab
      // Upper deck perimeter safety railings
      box(-0.22, 1.56, 0.52, 2.42, 0.06, 0.05, rail),
      box(-0.22, 1.56, -0.52, 2.42, 0.06, 0.05, rail),
      // Raised glazed wheelhouse bridge + radar mast + funnel
      box(0.55, 1.68, 0, 0.96, 0.54, 0.82, white),
      box(0.58, 1.76, 0, 1.0, 0.26, 0.86, WIN),
      box(0.55, 1.98, 0, 1.04, 0.08, 0.88, 0x3b4d5c),
      { shape: "cyl", x: -0.45, y: 1.78, z: 0, sx: 0.14, sy: 0.78, sz: 0.14, color: 0xd8462e },
      { shape: "cyl", x: -0.45, y: 2.08, z: 0, sx: 0.15, sy: 0.18, sz: 0.15, color: navy },
      { shape: "cyl", x: 0.55, y: 2.32, z: 0, sx: 0.04, sy: 0.65, sz: 0.04, color: rail },
      // Sun deck wooden benches + lifebuoys
      box(-0.85, 1.52, 0.24, 0.72, 0.14, 0.2, teak),
      box(-0.85, 1.52, -0.24, 0.72, 0.14, 0.2, teak),
      { shape: "cyl", x: 0.1, y: 0.78, z: 0.54, sx: 0.14, sy: 0.05, sz: 0.14, color: 0xe24230, rx: Math.PI / 2 },
      { shape: "cyl", x: 0.1, y: 0.78, z: -0.54, sx: 0.14, sy: 0.05, sz: 0.14, color: 0xe24230, rx: Math.PI / 2 },
    ]);
  } else {
    // Coastal container freighter: deep antifouling hull, sculpted bow, container bays & stern bridge tower
    geo = compose([
      box(-0.25, -0.02, 0, 5.65, 0.44, 1.98, antiFoul),     // Deep submerged keel
      box(-0.25, 0.24, 0, 5.7, 0.08, 2.0, white),           // Crisp Plimsoll waterline stripe
      box(-0.25, 0.56, 0, 5.65, 0.56, 1.96, 0x354352),      // Charcoal-navy steel freeboard
      { shape: "cone", x: 2.88, y: 0.48, z: 0, sx: 0.98, sy: 1.48, sz: 0.98, color: 0x2f3c4a, rz: -Math.PI / 2 },
      { shape: "cone", x: 2.78, y: 0.06, z: 0, sx: 0.92, sy: 1.32, sz: 0.92, color: antiFoul, rz: -Math.PI / 2 },
      box(-0.35, 0.9, 0, 4.85, 0.18, 1.78, 0x8f9aa4),       // Steel cargo deck
      // Stern bridge superstructure with glazed bridge wings & radar mast
      box(-2.0, 1.62, 0, 1.68, 1.24, 1.46, white),
      box(-2.0, 1.88, 0, 1.74, 0.34, 1.68, WIN),            // Panoramic bridge wings
      box(-2.0, 2.26, 0, 1.82, 0.1, 1.56, 0xc8d0d6),
      { shape: "cyl", x: -2.25, y: 2.68, z: 0, sx: 0.2, sy: 1.05, sz: 0.2, color: 0xd8462e },
      { shape: "cyl", x: -2.25, y: 3.12, z: 0, sx: 0.22, sy: 0.2, sz: 0.22, color: 0x262e36 },
      { shape: "cyl", x: -1.65, y: 2.78, z: 0, sx: 0.05, sy: 1.05, sz: 0.05, color: rail },
      // Multi-tier shipping container stacks
      box(0.28, 1.26, 0.48, 1.52, 0.54, 0.82, 0xc84a36),
      box(0.28, 1.26, -0.48, 1.52, 0.54, 0.82, 0x346894),
      box(1.75, 1.26, 0.44, 1.22, 0.54, 0.78, 0xdfac3e),
      box(1.75, 1.26, -0.44, 1.22, 0.54, 0.78, 0x387a52),
      box(0.28, 1.8, 0.48, 1.48, 0.52, 0.8, 0xdfac3e),
      box(0.28, 1.8, -0.48, 1.48, 0.52, 0.8, 0xc84a36),
    ]);
  }
  geo.rotateY(Math.PI / 2);
  return geo;
}

const SKIN = 0xf3c7a4;
const SHOE = 0x1c1916;
const HAIR = 0x3b2a20;
const EYE = 0x1a1614;
const CLOTH = 0xffffff;

function personArm(x: number, y: number, z: number, swing: number): Part[] {
  return [{ shape: "cyl", x, y, z, sx: 0.09, sy: 0.52, sz: 0.09, color: CLOTH, rx: swing }];
}

function personLeg(x: number, y: number, z: number, stride: number): Part[] {
  return [
    { shape: "cyl", x, y, z, sx: 0.11, sy: 0.58, sz: 0.11, color: CLOTH, rx: stride },
    box(x, 0.07, z + stride * 0.18, 0.18, 0.09, 0.28, SHOE),
  ];
}

function personTorso(y: number, z = 0): Part[] {
  return [
    { shape: "sphere", x: 0, y: y + 0.12, z, sx: 0.28, sy: 0.22, sz: 0.24, color: CLOTH },
    box(0, y - 0.02, z, 0.46, 0.52, 0.3, CLOTH),
  ];
}

function personBody(pose: PersonPose): Part[] {
  if (pose === "low") {
    return [
      { shape: "cyl", x: 0, y: 0.55, z: 0, sx: 0.2, sy: 0.95, sz: 0.2, color: CLOTH },
      { shape: "sphere", x: 0, y: 1.12, z: 0, sx: 0.26, sy: 0.26, sz: 0.26, color: CLOTH },
    ];
  }
  if (pose === "swim") {
    return [
      box(0, 0.16, 0, 0.42, 0.22, 0.7, CLOTH),
      { shape: "cyl", x: 0.22, y: 0.18, z: 0.12, sx: 0.08, sy: 0.46, sz: 0.08, color: CLOTH, rz: 1.1 },
      { shape: "cyl", x: -0.22, y: 0.18, z: -0.08, sx: 0.08, sy: 0.46, sz: 0.08, color: CLOTH, rz: -1.1 },
      { shape: "cyl", x: 0.12, y: 0.12, z: -0.48, sx: 0.09, sy: 0.5, sz: 0.09, color: CLOTH, rx: Math.PI / 2 },
      { shape: "cyl", x: -0.12, y: 0.12, z: -0.48, sx: 0.09, sy: 0.5, sz: 0.09, color: CLOTH, rx: Math.PI / 2 },
    ];
  }
  if (pose === "lie") {
    return [
      { shape: "sphere", x: 0, y: 0.26, z: 0.14, sx: 0.32, sy: 0.22, sz: 0.28, color: CLOTH },
      box(0, 0.24, -0.12, 0.48, 0.2, 0.58, CLOTH),
      { shape: "cyl", x: 0.14, y: 0.18, z: -0.52, sx: 0.1, sy: 0.5, sz: 0.1, color: CLOTH, rx: Math.PI / 2 },
      { shape: "cyl", x: -0.14, y: 0.18, z: -0.52, sx: 0.1, sy: 0.5, sz: 0.1, color: CLOTH, rx: Math.PI / 2 },
      box(0.14, 0.1, -0.78, 0.16, 0.08, 0.2, SHOE),
      box(-0.14, 0.1, -0.78, 0.16, 0.08, 0.2, SHOE),
      { shape: "cyl", x: 0.34, y: 0.26, z: 0.06, sx: 0.08, sy: 0.42, sz: 0.08, color: CLOTH, rz: Math.PI / 2 },
      { shape: "cyl", x: -0.34, y: 0.26, z: 0.06, sx: 0.08, sy: 0.42, sz: 0.08, color: CLOTH, rz: -Math.PI / 2 },
    ];
  }
  if (pose === "sit") {
    return [
      ...personTorso(0.58, 0),
      { shape: "cyl", x: 0.13, y: 0.26, z: 0.3, sx: 0.1, sy: 0.44, sz: 0.1, color: CLOTH, rx: Math.PI / 2 },
      { shape: "cyl", x: -0.13, y: 0.26, z: 0.3, sx: 0.1, sy: 0.44, sz: 0.1, color: CLOTH, rx: Math.PI / 2 },
      box(0.13, 0.09, 0.54, 0.16, 0.08, 0.2, SHOE),
      box(-0.13, 0.09, 0.54, 0.16, 0.08, 0.2, SHOE),
      { shape: "cyl", x: 0.28, y: 0.72, z: 0.04, sx: 0.08, sy: 0.42, sz: 0.08, color: CLOTH, rx: 0.55 },
      { shape: "cyl", x: -0.28, y: 0.72, z: 0.04, sx: 0.08, sy: 0.42, sz: 0.08, color: CLOTH, rx: 0.55 },
    ];
  }
  const left = pose === "walkL" ? 0.95 : pose === "walkR" ? -0.95 : 0.05;
  const right = -left;
  return [
    ...personTorso(0.92),
    ...personLeg(0.12, 0.42, 0, left),
    ...personLeg(-0.12, 0.42, 0, right),
    ...personArm(0.28, 1.12, 0, right * 0.78),
    ...personArm(-0.28, 1.12, 0, left * 0.78),
  ];
}

function personFace(y: number, z: number, hair = true): Part[] {
  return [
    { shape: "sphere", x: 0, y, z, sx: 0.26, sy: 0.28, sz: 0.26, color: SKIN },
    ...(hair
      ? [
          { shape: "sphere" as const, x: 0, y: y + 0.1, z: z - 0.04, sx: 0.28, sy: 0.18, sz: 0.28, color: HAIR },
          { shape: "sphere" as const, x: 0.16, y: y + 0.02, z: z - 0.08, sx: 0.1, sy: 0.14, sz: 0.12, color: HAIR },
        ]
      : []),
    { shape: "sphere", x: -0.07, y: y + 0.02, z: z + 0.22, sx: 0.04, sy: 0.045, sz: 0.035, color: EYE },
    { shape: "sphere", x: 0.07, y: y + 0.02, z: z + 0.22, sx: 0.04, sy: 0.045, sz: 0.035, color: EYE },
  ];
}

function personHead(pose: PersonPose): Part[] {
  if (pose === "low") return [];
  if (pose === "lie") return personFace(0.3, 0.5);
  if (pose === "swim") return personFace(0.22, 0.42);
  return personFace(pose === "sit" ? 1.05 : 1.42, 0.04);
}

export type PersonPose = "idle" | "walkL" | "walkR" | "sit" | "lie" | "low" | "swim";

export function buildPersonModels(): { key: PersonPose; body: THREE.BufferGeometry; head: THREE.BufferGeometry }[] {
  return (["idle", "walkL", "walkR", "sit", "lie", "low", "swim"] as const).map((key) => ({
    key,
    body: compose(personBody(key)),
    head: compose(personHead(key).length ? personHead(key) : [{ shape: "sphere", x: 0, y: 1.22, z: 0, sx: 0.01, sy: 0.01, sz: 0.01, color: SKIN }]),
  }));
}

export function buildTowelGeometry(): THREE.BufferGeometry {
  return compose([box(0, 0.03, 0, 1.15, 0.05, 1.85, 0xffffff)]);
}

export function buildUmbrellaGeometry(): THREE.BufferGeometry {
  const stripes: Part[] = [
    { shape: "cyl", x: 0, y: 0.95, z: 0, sx: 0.045, sy: 1.9, sz: 0.045, color: 0xe7dcc4 },
  ];
  const palette = [0xf4efe4, 0xe23b32, 0xf4efe4, 0x2f6fbe, 0xf4efe4, 0xf0c12e, 0xf4efe4, 0xe23b32];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    stripes.push(box(Math.sin(a) * 0.55, 1.88, Math.cos(a) * 0.55, 0.72, 0.1, 1.05, palette[i]!, { ry: a, rx: 0.42 }));
  }
  stripes.push({ shape: "cone", x: 0, y: 2.08, z: 0, sx: 0.22, sy: 0.22, sz: 0.22, color: 0xf4efe4 });
  return compose(stripes);
}

/**
 * 0.169: Detailed commercial jetliner with cylindrical fuselage, dark cockpit & passenger window row,
 * swept wings with upturned winglets, twin under-wing turbofans, striped livery tail fin & optional landing gear.
 */
export function buildPlaneGeometry(gearDown = false): THREE.BufferGeometry {
  const white = 0xf7f3eb;
  const belly = 0xd6dce2;
  const wingCol = 0xe8ecf0;
  const navy = 0x24466b;
  const coral = 0xdc4434;
  const gold = 0xe8b644;
  const glass = 0x1b2b3b;
  const engineMetal = 0x5c6a76;
  const intakeDark = 0x1c2228;
  const parts: Part[] = [
    // Cylindrical fuselage + tapered nose radome + tapered tail cone
    { shape: "cyl", x: 0.05, y: 0.42, z: 0, sx: 0.48, sy: 4.55, sz: 0.48, color: white, rz: Math.PI / 2 },
    box(0.05, 0.2, 0, 4.1, 0.22, 0.72, belly),
    { shape: "cone", x: 2.86, y: 0.4, z: 0, sx: 0.47, sy: 1.15, sz: 0.47, color: white, rz: -Math.PI / 2 },
    { shape: "cone", x: -2.75, y: 0.48, z: 0, sx: 0.46, sy: 1.25, sz: 0.46, color: white, rz: Math.PI / 2 },
    // Dark wrap-around cockpit windshield + passenger window row + airline cheatline
    box(2.22, 0.56, 0, 0.58, 0.22, 0.72, glass),
    box(0.18, 0.5, 0.47, 3.35, 0.12, 0.05, glass),
    box(0.18, 0.5, -0.47, 3.35, 0.12, 0.05, glass),
    box(0.05, 0.36, 0.475, 4.15, 0.08, 0.04, navy),
    box(0.05, 0.36, -0.475, 4.15, 0.08, 0.04, navy),
    // Swept main wings (left +z & right -z) with upturned coral-red winglets
    box(0.18, 0.3, 1.75, 1.28, 0.1, 3.25, wingCol, { ry: -0.32 }),
    box(0.18, 0.3, -1.75, 1.28, 0.1, 3.25, wingCol, { ry: 0.32 }),
    box(-0.34, 0.56, 3.24, 0.58, 0.52, 0.09, coral, { rx: 0.22 }),
    box(-0.34, 0.56, -3.24, 0.58, 0.52, 0.09, coral, { rx: -0.22 }),
    // Twin under-wing turbofan engines (pylon + cowling + dark intake + exhaust cone)
    ...[-1.38, 1.38].flatMap((ez): Part[] => [
      box(0.32, 0.16, ez, 0.65, 0.22, 0.12, engineMetal),
      { shape: "cyl", x: 0.52, y: 0.06, z: ez, sx: 0.27, sy: 0.96, sz: 0.27, color: engineMetal, rz: Math.PI / 2 },
      { shape: "cyl", x: 1.0, y: 0.06, z: ez, sx: 0.23, sy: 0.08, sz: 0.23, color: intakeDark, rz: Math.PI / 2 },
      { shape: "cone", x: -0.04, y: 0.06, z: ez, sx: 0.2, sy: 0.32, sz: 0.2, color: 0x3b444c, rz: Math.PI / 2 },
    ]),
    // Swept vertical tail fin with 3-stripe airline livery (navy, gold, coral)
    box(-2.45, 1.08, 0, 1.05, 1.18, 0.11, navy, { rz: 0.28 }),
    box(-2.55, 1.22, 0, 0.96, 0.28, 0.13, gold, { rz: 0.28 }),
    box(-2.64, 1.48, 0, 0.86, 0.3, 0.13, coral, { rz: 0.28 }),
    // Swept horizontal stabilizers
    box(-2.62, 0.54, 0.68, 0.62, 0.08, 1.28, wingCol, { ry: -0.28 }),
    box(-2.62, 0.54, -0.68, 0.62, 0.08, 1.28, wingCol, { ry: 0.28 }),
  ];
  if (gearDown) {
    // Tricycle landing gear for parked / runway taxiing aircraft
    parts.push(
      { shape: "cyl", x: 1.75, y: -0.1, z: 0, sx: 0.06, sy: 0.42, sz: 0.06, color: engineMetal },
      { shape: "cyl", x: 1.75, y: -0.28, z: 0, sx: 0.14, sy: 0.18, sz: 0.14, color: intakeDark, rx: Math.PI / 2 },
      { shape: "cyl", x: -0.12, y: -0.1, z: 0.62, sx: 0.07, sy: 0.44, sz: 0.07, color: engineMetal },
      { shape: "cyl", x: -0.12, y: -0.28, z: 0.62, sx: 0.16, sy: 0.22, sz: 0.16, color: intakeDark, rx: Math.PI / 2 },
      { shape: "cyl", x: -0.12, y: -0.1, z: -0.62, sx: 0.07, sy: 0.44, sz: 0.07, color: engineMetal },
      { shape: "cyl", x: -0.12, y: -0.28, z: -0.62, sx: 0.16, sy: 0.22, sz: 0.16, color: intakeDark, rx: Math.PI / 2 },
    );
  }
  return compose(parts);
}

export type CarKind = "sedan" | "hatch" | "wagon" | "van";

const CAR_BODY = 0xffffff;
const CAR_GLASS = 0x1c2733;
const CAR_TIRE = 0x151515;
const CAR_RIM = 0xc4cad0;
const CAR_LIGHT_F = 0xfff0c4;
const CAR_LIGHT_R = 0xd4543c;
const CAR_TRIM = 0x2c3036;
const CAR_BUMPER = 0xd8dde2;

function carWheel(x: number, y: number, z: number): Part[] {
  return [
    { shape: "cyl", x, y, z, sx: 0.34, sy: 0.24, sz: 0.34, color: CAR_TIRE, rz: Math.PI / 2 },
    { shape: "cyl", x, y, z, sx: 0.18, sy: 0.26, sz: 0.18, color: CAR_RIM, rz: Math.PI / 2 },
  ];
}

/** 0.182: dark wheel-arch lips over each wheel so the wheels sit in visible arches. */
function carArches(track: number, zFront: number, zRear: number, y = 0.34): Part[] {
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    for (const z of [zFront, zRear]) {
      parts.push(box(side * (track + 0.13), y + 0.3, z, 0.08, 0.1, 0.86, CAR_TRIM));
    }
  }
  return parts;
}

function carWheels(track: number, zFront: number, zRear: number, y = 0.34): Part[] {
  return [
    ...carWheel(-track, y, zFront),
    ...carWheel(track, y, zFront),
    ...carWheel(-track, y, zRear),
    ...carWheel(track, y, zRear),
  ];
}

function carLights(zFront: number, zRear: number, width: number, y = 0.48): Part[] {
  const half = width * 0.36;
  return [
    box(-half, y, zFront, 0.28, 0.16, 0.12, CAR_LIGHT_F),
    box(half, y, zFront, 0.28, 0.16, 0.12, CAR_LIGHT_F),
    box(-half, y, zRear, 0.24, 0.14, 0.1, CAR_LIGHT_R),
    box(half, y, zRear, 0.24, 0.14, 0.1, CAR_LIGHT_R),
  ];
}

/** White body parts take the instance tint; glass/tires stay dark. */
export function buildCarModels(): BuiltModel[] {
  return [
    { key: "sedan", height: 1.45, geometry: compose(sedanParts()) },
    { key: "hatch", height: 1.4, geometry: compose(hatchParts()) },
    { key: "wagon", height: 1.55, geometry: compose(wagonParts()) },
    { key: "van", height: 1.95, geometry: compose(vanParts()) },
  ];
}

function sedanParts(): Part[] {
  return [
    box(0, 0.42, 0, 1.85, 0.42, 4.15, CAR_BODY),
    box(0, 0.78, -0.15, 1.7, 0.38, 2.15, CAR_BODY),
    box(0, 0.95, -0.15, 1.55, 0.08, 1.9, CAR_TRIM),
    box(0, 0.82, 0.95, 1.52, 0.42, 0.08, CAR_GLASS),
    box(0, 0.82, -1.2, 1.52, 0.42, 0.08, CAR_GLASS),
    box(-0.82, 0.8, -0.15, 0.08, 0.36, 1.7, CAR_GLASS),
    box(0.82, 0.8, -0.15, 0.08, 0.36, 1.7, CAR_GLASS),
    box(0, 0.28, 2.05, 1.9, 0.22, 0.28, CAR_BUMPER),
    box(0, 0.28, -2.05, 1.9, 0.22, 0.28, CAR_BUMPER),
    box(0, 0.55, 1.55, 1.65, 0.12, 0.55, CAR_TRIM),
    // Radiator grille & side mirrors
    box(0, 0.44, 2.09, 0.78, 0.2, 0.08, CAR_TRIM),
    box(-0.98, 0.76, 0.68, 0.18, 0.12, 0.14, CAR_TRIM),
    box(0.98, 0.76, 0.68, 0.18, 0.12, 0.14, CAR_TRIM),
    ...carLights(2.12, -2.12, 1.85),
    ...carWheels(0.82, 1.25, -1.3),
    ...carArches(0.82, 1.25, -1.3),
    // Side skirts & front number plate
    box(-0.93, 0.24, -0.02, 0.06, 0.12, 2.1, CAR_TRIM),
    box(0.93, 0.24, -0.02, 0.06, 0.12, 2.1, CAR_TRIM),
    box(0, 0.3, 2.2, 0.5, 0.12, 0.03, 0xf1ead8),
  ];
}

function hatchParts(): Part[] {
  return [
    box(0, 0.4, 0.05, 1.7, 0.4, 3.5, CAR_BODY),
    box(0, 0.78, -0.05, 1.55, 0.42, 2.0, CAR_BODY),
    box(0, 0.88, -0.85, 1.45, 0.28, 0.7, CAR_BODY),
    box(0, 0.82, 0.9, 1.4, 0.4, 0.08, CAR_GLASS),
    box(0, 0.82, -1.15, 1.4, 0.38, 0.08, CAR_GLASS),
    box(-0.74, 0.78, -0.05, 0.08, 0.34, 1.55, CAR_GLASS),
    box(0.74, 0.78, -0.05, 0.08, 0.34, 1.55, CAR_GLASS),
    box(0, 0.26, 1.75, 1.75, 0.2, 0.24, CAR_BUMPER),
    box(0, 0.26, -1.7, 1.75, 0.2, 0.24, CAR_BUMPER),
    ...carLights(1.82, -1.78, 1.7, 0.46),
    ...carWheels(0.74, 1.05, -1.1),
    ...carArches(0.74, 1.05, -1.1),
    box(-0.86, 0.23, -0.02, 0.06, 0.12, 1.7, CAR_TRIM),
    box(0.86, 0.23, -0.02, 0.06, 0.12, 1.7, CAR_TRIM),
    box(0, 0.28, 1.88, 0.46, 0.11, 0.03, 0xf1ead8),
  ];
}

function wagonParts(): Part[] {
  return [
    box(0, 0.42, 0, 1.9, 0.42, 4.45, CAR_BODY),
    box(0, 0.82, -0.35, 1.72, 0.48, 2.85, CAR_BODY),
    box(0, 1.02, -0.35, 1.55, 0.08, 2.6, CAR_TRIM),
    box(0, 0.84, 1.05, 1.55, 0.42, 0.08, CAR_GLASS),
    box(0, 0.84, -1.75, 1.55, 0.42, 0.08, CAR_GLASS),
    box(-0.84, 0.82, -0.35, 0.08, 0.38, 2.4, CAR_GLASS),
    box(0.84, 0.82, -0.35, 0.08, 0.38, 2.4, CAR_GLASS),
    box(0, 0.28, 2.2, 1.95, 0.22, 0.28, CAR_BUMPER),
    box(0, 0.28, -2.2, 1.95, 0.22, 0.28, CAR_BUMPER),
    box(0, 0.55, 1.65, 1.7, 0.12, 0.55, CAR_TRIM),
    // Roof rails, grille & side mirrors
    box(-0.68, 1.12, -0.35, 0.08, 0.08, 2.2, CAR_RIM),
    box(0.68, 1.12, -0.35, 0.08, 0.08, 2.2, CAR_RIM),
    box(0, 0.44, 2.24, 0.82, 0.22, 0.08, CAR_TRIM),
    box(-1.0, 0.78, 0.72, 0.18, 0.12, 0.14, CAR_TRIM),
    box(1.0, 0.78, 0.72, 0.18, 0.12, 0.14, CAR_TRIM),
    ...carLights(2.28, -2.28, 1.9),
    ...carWheels(0.84, 1.35, -1.45),
    ...carArches(0.84, 1.35, -1.45),
    box(-0.96, 0.24, -0.05, 0.06, 0.12, 2.3, CAR_TRIM),
    box(0.96, 0.24, -0.05, 0.06, 0.12, 2.3, CAR_TRIM),
    box(0, 0.3, 2.35, 0.5, 0.12, 0.03, 0xf1ead8),
  ];
}

function vanParts(): Part[] {
  return [
    box(0, 0.55, -0.15, 1.95, 0.95, 4.5, CAR_BODY),
    box(0, 0.95, 1.55, 1.85, 0.55, 1.15, CAR_BODY),
    box(0, 0.95, 2.05, 1.7, 0.48, 0.08, CAR_GLASS),
    box(-0.9, 0.95, 1.55, 0.08, 0.42, 0.9, CAR_GLASS),
    box(0.9, 0.95, 1.55, 0.08, 0.42, 0.9, CAR_GLASS),
    box(-0.9, 0.95, -0.4, 0.08, 0.55, 1.4, CAR_GLASS),
    box(0.9, 0.95, -0.4, 0.08, 0.55, 1.4, CAR_GLASS),
    box(0, 0.95, -2.3, 1.7, 0.7, 0.08, CAR_GLASS),
    box(0, 0.32, 2.2, 2.0, 0.24, 0.3, CAR_BUMPER),
    box(0, 0.32, -2.35, 2.0, 0.24, 0.3, CAR_BUMPER),
    box(0, 1.45, -0.2, 1.8, 0.08, 3.8, CAR_TRIM),
    ...carLights(2.28, -2.4, 1.95, 0.55),
    ...carWheels(0.88, 1.4, -1.5, 0.36),
    ...carArches(0.88, 1.4, -1.5, 0.36),
    box(0, 0.34, 2.36, 0.5, 0.12, 0.03, 0xf1ead8),
    // Sliding-door rail line on both flanks
    box(-0.99, 0.72, -0.5, 0.03, 0.05, 2.6, CAR_TRIM),
    box(0.99, 0.72, -0.5, 0.03, 0.05, 2.6, CAR_TRIM),
  ];
}


/** 0.172: House Upgrade — Generous human-scale backyard swimming pool with tiled coping, steps, chrome ladder, full-size lounger & tall umbrella. */
export function buildUpgradePoolGeometry(): THREE.BufferGeometry {
  return compose([
    // Cream stone pool deck / coping rim (4.15 × 2.30)
    box(0, 0.13, 0, 4.15, 0.26, 2.3, 0xe8dec8),
    // Tiled inner pool edge border
    box(-0.48, 0.255, 0, 3.04, 0.04, 1.94, 0xbfd8e6),
    // Bright turquoise swimming pool water basin (2.92 × 1.82)
    box(-0.48, 0.24, 0, 2.92, 0.12, 1.82, 0x2eb6e6),
    // Sunlit water shimmer strips
    box(-0.72, 0.305, -0.32, 1.95, 0.02, 0.26, 0x7ce2ff),
    box(-0.22, 0.305, 0.38, 1.4, 0.02, 0.18, 0x8ae8ff),
    // Underwater Roman steps on right side of basin
    box(0.82, 0.21, -0.35, 0.26, 0.1, 0.9, 0x62ccf0),
    // Chrome pool ladder on right edge
    box(0.98, 0.54, -0.22, 0.06, 0.62, 0.06, 0xdce4ea),
    box(0.98, 0.54, 0.22, 0.06, 0.62, 0.06, 0xdce4ea),
    box(0.98, 0.84, 0, 0.06, 0.06, 0.48, 0xdce4ea),
    box(0.94, 0.44, 0, 0.06, 0.04, 0.44, 0xc8d2da),
    // Full-size wooden sun lounger (Sonnenliege, 0.78 × 1.65) beside pool (+X)
    box(1.52, 0.3, 0.08, 0.78, 0.12, 1.65, 0xa87c4f),
    box(1.22, 0.16, -0.58, 0.08, 0.22, 0.08, 0x7d5a38),
    box(1.82, 0.16, -0.58, 0.08, 0.22, 0.08, 0x7d5a38),
    box(1.22, 0.16, 0.74, 0.08, 0.22, 0.08, 0x7d5a38),
    box(1.82, 0.16, 0.74, 0.08, 0.22, 0.08, 0x7d5a38),
    box(1.52, 0.4, 0.18, 0.68, 0.1, 1.16, 0xf6efe2),
    box(1.52, 0.58, -0.48, 0.68, 0.1, 0.48, 0xe86c4a, { rx: 0.56 }),
    // Tall garden sun umbrella next to the lounger
    { shape: "cyl", x: 1.96, y: 1.12, z: -0.78, sx: 0.07, sy: 2.1, sz: 0.07, color: 0x7d5c3a },
    { shape: "cone", x: 1.96, y: 2.22, z: -0.78, sx: 1.08, sy: 0.44, sz: 1.08, color: 0xe6a82e },
  ]);
}

/** 0.172: House Upgrade — Roof-mounted full-width framed photovoltaic solar array. */
export function buildUpgradeSolarGeometry(): THREE.BufferGeometry {
  return compose([
    // Aluminum mounting rails
    box(0, 0.05, -0.35, 4.55, 0.06, 0.08, 0xaab4be, { rx: 0.48 }),
    box(0, 0.22, 0.35, 4.55, 0.06, 0.08, 0xaab4be, { rx: 0.48 }),
    // Left solar panel bank
    box(-1.18, 0.16, 0, 2.15, 0.09, 1.65, 0xcbd4dc, { rx: 0.48 }),
    box(-1.18, 0.21, 0.02, 1.98, 0.06, 1.48, 0x173566, { rx: 0.48 }),
    box(-1.18, 0.25, 0.03, 1.96, 0.015, 0.04, 0x80a6cf, { rx: 0.48 }),
    box(-1.52, 0.25, 0.03, 0.04, 0.015, 1.46, 0x80a6cf, { rx: 0.48 }),
    box(-0.84, 0.25, 0.03, 0.04, 0.015, 1.46, 0x80a6cf, { rx: 0.48 }),
    // Right solar panel bank
    box(1.18, 0.16, 0, 2.15, 0.09, 1.65, 0xcbd4dc, { rx: 0.48 }),
    box(1.18, 0.21, 0.02, 1.98, 0.06, 1.48, 0x173566, { rx: 0.48 }),
    box(1.18, 0.25, 0.03, 1.96, 0.015, 0.04, 0x80a6cf, { rx: 0.48 }),
    box(0.84, 0.25, 0.03, 0.04, 0.015, 1.46, 0x80a6cf, { rx: 0.48 }),
    box(1.52, 0.25, 0.03, 0.04, 0.015, 1.46, 0x80a6cf, { rx: 0.48 }),
  ]);
}

/** 0.172: House Upgrade — Walk-in human-scale timber-and-glass garden pavilion (Pavillon). */
export function buildUpgradePavilionGeometry(): THREE.BufferGeometry {
  return compose([
    // Timber deck base (2.65 × 2.25)
    box(0, 0.1, 0, 2.65, 0.2, 2.25, 0xa87e52),
    // 4 sturdy walk-in corner posts (2.15 tall)
    box(-1.14, 1.25, -0.94, 0.15, 2.15, 0.15, 0x6e4e30),
    box(1.14, 1.25, -0.94, 0.15, 2.15, 0.15, 0x6e4e30),
    box(-1.14, 1.25, 0.94, 0.15, 2.15, 0.15, 0x6e4e30),
    box(1.14, 1.25, 0.94, 0.15, 2.15, 0.15, 0x6e4e30),
    // Top timber fascia beams
    box(0, 2.3, -0.94, 2.45, 0.16, 0.16, 0x6e4e30),
    box(0, 2.3, 0.94, 2.45, 0.16, 0.16, 0x6e4e30),
    box(-1.14, 2.3, 0, 0.16, 0.16, 2.05, 0x6e4e30),
    box(1.14, 2.3, 0, 0.16, 0.16, 2.05, 0x6e4e30),
    // Lower timber wainscot + translucent-look rear & side glass panes
    box(0, 0.48, -0.94, 2.15, 0.56, 0.08, 0x8b643d),
    box(0, 1.48, -0.94, 2.12, 1.42, 0.06, 0x9acae0),
    box(-1.14, 0.48, 0, 0.08, 0.56, 1.75, 0x8b643d),
    box(-1.14, 1.48, 0, 0.06, 1.42, 1.72, 0x9acae0),
    // Interior garden dining table & wooden benches (human height)
    box(0, 0.82, 0.05, 1.15, 0.1, 0.78, 0xf2ead8),
    box(-0.42, 0.48, 0.05, 0.09, 0.6, 0.62, 0x7d5a38),
    box(0.42, 0.48, 0.05, 0.09, 0.6, 0.62, 0x7d5a38),
    box(0, 0.5, -0.52, 1.24, 0.1, 0.36, 0x8f663e),
    box(0, 0.5, 0.58, 1.24, 0.1, 0.36, 0x8f663e),
    // Warm hanging lantern inside pavilion
    { shape: "sphere", x: 0, y: 2.05, z: 0, sx: 0.16, sy: 0.18, sz: 0.16, color: 0xffdf88 },
    // Warm pitched forest-green pavilion roof (peaks at y = 3.12)
    { shape: "cone", x: 0, y: 2.74, z: 0, sx: 2.08, sy: 0.78, sz: 1.8, color: 0x2a5c46 },
  ]);
}

/** 0.172: House Upgrade — Full city-car-scale attached carport / garage with real sedan inside. */
export function buildUpgradeGarageGeometry(): THREE.BufferGeometry {
  return compose([
    // Paved concrete driveway pad (2.50 × 4.55)
    box(0, 0.07, 0, 2.5, 0.14, 4.55, 0x969186),
    // 4 sturdy timber carport posts (2.28 tall, clear headroom for cars & people)
    box(-1.1, 1.26, -2.02, 0.16, 2.28, 0.16, 0x5c4632),
    box(1.1, 1.26, -2.02, 0.16, 2.28, 0.16, 0x5c4632),
    box(-1.1, 1.26, 2.02, 0.16, 2.28, 0.16, 0x5c4632),
    box(1.1, 1.26, 2.02, 0.16, 2.28, 0.16, 0x5c4632),
    // Flat dark-slate carport roof + warm timber fascia
    box(0, 2.48, 0, 2.68, 0.2, 4.76, 0x454e54),
    box(0, 2.34, 0, 2.56, 0.12, 4.62, 0x8f663e),
    // Real city-car-scale family sedan parked neatly inside (1.68 × 3.72 × 1.38)
    box(0, 0.56, 0.05, 1.68, 0.44, 3.72, 0xc84b36),
    box(0, 0.94, -0.1, 1.5, 0.4, 2.02, 0xc84b36),
    box(0, 0.96, 0.92, 1.36, 0.36, 0.08, 0x8cb8d0),
    box(0, 0.96, -1.12, 1.36, 0.36, 0.08, 0x8cb8d0),
    box(-0.74, 0.94, -0.1, 0.08, 0.34, 1.58, 0x8cb8d0),
    box(0.74, 0.94, -0.1, 0.08, 0.34, 1.58, 0x8cb8d0),
    box(0, 0.4, 1.9, 1.72, 0.2, 0.22, 0x3b3e42),
    box(0, 0.4, -1.82, 1.72, 0.2, 0.22, 0x3b3e42),
    // Headlights & taillights
    box(-0.58, 0.58, 1.93, 0.28, 0.14, 0.06, 0xf8ebbc),
    box(0.58, 0.58, 1.93, 0.28, 0.14, 0.06, 0xf8ebbc),
    box(-0.58, 0.58, -1.84, 0.28, 0.14, 0.06, 0xe23d32),
    box(0.58, 0.58, -1.84, 0.28, 0.14, 0.06, 0xe23d32),
    // 4 real car wheels
    ...carWheels(0.76, 1.15, -1.1, 0.34),
  ]);
}

/** 0.172: House Upgrade — Walk-in human-scale glass greenhouse (Gewächshaus) with lush interior crop rows. */
export function buildUpgradeGreenhouseGeometry(): THREE.BufferGeometry {
  return compose([
    // Stone foundation plinth (2.35 × 2.15)
    box(0, 0.13, 0, 2.35, 0.26, 2.15, 0x9a9284),
    // Bright translucent-look glass enclosure (walk-in eaves at y = 2.02)
    box(0, 1.14, 0, 2.16, 1.76, 1.96, 0xb8e2ee),
    // Dark-green structural corner & mid mullions
    box(-1.08, 1.14, -0.98, 0.12, 1.82, 0.12, 0x26543d),
    box(1.08, 1.14, -0.98, 0.12, 1.82, 0.12, 0x26543d),
    box(-1.08, 1.14, 0.98, 0.12, 1.82, 0.12, 0x26543d),
    box(1.08, 1.14, 0.98, 0.12, 1.82, 0.12, 0x26543d),
    box(0, 1.14, -0.98, 0.09, 1.82, 0.09, 0x26543d),
    box(-1.08, 1.14, 0, 0.09, 1.82, 0.09, 0x26543d),
    box(1.08, 1.14, 0, 0.09, 1.82, 0.09, 0x26543d),
    // Front walk-in glass door frame (+Z)
    box(-0.42, 1.12, 1.0, 0.09, 1.74, 0.09, 0x26543d),
    box(0.42, 1.12, 1.0, 0.09, 1.74, 0.09, 0x26543d),
    box(0, 1.98, 1.0, 0.92, 0.09, 0.09, 0x26543d),
    // Lush raised vegetable & tomato beds visible inside
    box(-0.56, 0.56, -0.05, 0.62, 0.48, 1.56, 0x6e4e34),
    box(-0.56, 0.92, -0.05, 0.56, 0.36, 1.48, 0x4b943a),
    box(0.56, 0.56, -0.05, 0.62, 0.48, 1.56, 0x6e4e34),
    box(0.56, 0.92, -0.05, 0.56, 0.36, 1.48, 0x5aa644),
    // Pitched glass roof + dark-green ridge beam (peaks at y = 2.78)
    box(0, 2.38, -0.48, 2.3, 0.12, 1.24, 0xccecf6, { rx: -0.5 }),
    box(0, 2.38, 0.48, 2.3, 0.12, 1.24, 0xccecf6, { rx: 0.5 }),
    box(0, 2.72, 0, 2.34, 0.12, 0.14, 0x26543d),
  ]);
}

/** 0.199: Live construction site — Phase 1 (0–33 %): compact excavation pad, wooden formwork, brick pallet, timber planks, wheelbarrow & striped barrier strictly within 2.60 × 1.76. */
export function buildUpgradeSitePhase1Geometry(): THREE.BufferGeometry {
  return compose([
    // Compact gravel pad & excavated soil bed (strictly inside ±1.28 × ±0.86)
    box(0, 0.06, 0, 2.52, 0.12, 1.68, 0xa89b84),
    box(-0.12, 0.10, -0.06, 1.84, 0.07, 1.12, 0x7c6952),
    // Wooden foundation formwork frame (Schalung) + corner stakes
    box(-0.12, 0.19, -0.60, 1.92, 0.16, 0.07, 0xc89a58),
    box(-0.12, 0.19, 0.48, 1.92, 0.16, 0.07, 0xc89a58),
    box(-1.06, 0.19, -0.06, 0.07, 0.16, 1.14, 0xc89a58),
    box(0.82, 0.19, -0.06, 0.07, 0.16, 1.14, 0xc89a58),
    box(-1.08, 0.28, -0.62, 0.07, 0.36, 0.07, 0x8f6236),
    box(0.84, 0.28, -0.62, 0.07, 0.36, 0.07, 0x8f6236),
    box(-1.08, 0.28, 0.50, 0.07, 0.36, 0.07, 0x8f6236),
    box(0.84, 0.28, 0.50, 0.07, 0.36, 0.07, 0x8f6236),
    // Stacked timber planks (Bretterstapel) on left
    box(-0.66, 0.22, -0.18, 0.84, 0.07, 0.48, 0xc69454),
    box(-0.66, 0.30, -0.18, 0.80, 0.07, 0.44, 0xd4a464),
    box(-0.66, 0.38, -0.18, 0.76, 0.07, 0.40, 0xb88446),
    // Red brick pallet (Ziegelpalette) on wooden pallet
    box(0.42, 0.16, -0.22, 0.62, 0.06, 0.48, 0x9c7240),
    box(0.42, 0.30, -0.22, 0.54, 0.24, 0.42, 0xb94f36),
    box(0.42, 0.44, -0.22, 0.48, 0.08, 0.36, 0xc95e42),
    // Compact wheelbarrow (Schubkarre) on right
    box(0.98, 0.34, 0.18, 0.34, 0.18, 0.46, 0x2f684c),
    { shape: "cyl", x: 0.98, y: 0.16, z: 0.44, sx: 0.12, sy: 0.07, sz: 0.12, color: 0x2c3035, rz: Math.PI / 2 },
    box(0.90, 0.30, -0.12, 0.04, 0.04, 0.34, 0x8f6236),
    box(1.06, 0.30, -0.12, 0.04, 0.04, 0.34, 0x8f6236),
    // Clean red-white striped safety barrier (Absperrbake) along front
    box(-0.08, 0.58, 0.76, 1.76, 0.20, 0.07, 0xd8382c),
    box(-0.56, 0.58, 0.77, 0.30, 0.20, 0.08, 0xf6f2e8),
    box(0.08, 0.58, 0.77, 0.30, 0.20, 0.08, 0xf6f2e8),
    box(0.64, 0.58, 0.77, 0.24, 0.20, 0.08, 0xf6f2e8),
    box(-0.84, 0.38, 0.76, 0.07, 0.72, 0.07, 0x3b4046),
    box(0.68, 0.38, 0.76, 0.07, 0.72, 0.07, 0x3b4046),
    // 4 compact orange cones strictly inside bounds (±1.18, ±0.78)
    { shape: "cone", x: -1.18, y: 0.28, z: -0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
    { shape: "cone", x: 1.18, y: 0.28, z: -0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
    { shape: "cone", x: -1.18, y: 0.28, z: 0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
    { shape: "cone", x: 1.18, y: 0.28, z: 0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
  ]);
}

/** 0.199: Live construction site — Phase 2 (33–66 %): poured concrete slab, timber-framed masonry shell, steel scaffolding with planks, tool chest & mixer strictly within 2.60 × 1.76. */
export function buildUpgradeSitePhase2Geometry(): THREE.BufferGeometry {
  return compose([
    // Gravel pad + clean concrete slab
    box(0, 0.06, 0, 2.54, 0.12, 1.70, 0xa59a86),
    box(-0.10, 0.16, -0.06, 1.98, 0.18, 1.24, 0xc4bfb6),
    // Rising warm sandstone masonry shell (Rohbau) with timber framing
    box(-0.10, 0.86, -0.60, 1.84, 1.22, 0.15, 0xdfc196),
    box(-0.96, 0.86, -0.06, 0.15, 1.22, 1.12, 0xdfc196),
    box(0.76, 0.74, -0.06, 0.15, 0.98, 1.12, 0xd4b284),
    // Timber corner studs & lintel beams
    box(-0.96, 1.04, 0.48, 0.12, 1.54, 0.12, 0x8f6236),
    box(0.76, 1.04, 0.48, 0.12, 1.54, 0.12, 0x8f6236),
    box(-0.96, 1.04, -0.60, 0.12, 1.54, 0.12, 0x8f6236),
    box(0.76, 1.04, -0.60, 0.12, 1.54, 0.12, 0x8f6236),
    box(-0.10, 1.66, -0.60, 1.90, 0.12, 0.14, 0x8f6236),
    box(-0.10, 1.66, 0.48, 1.90, 0.10, 0.12, 0x9c6e40),
    // Clean steel scaffolding (Baugerüst) along rear with wooden catwalk planks & safety rail
    box(-1.14, 1.00, -0.78, 0.06, 1.92, 0.06, 0x7b8692),
    box(0.94, 1.00, -0.78, 0.06, 1.92, 0.06, 0x7b8692),
    box(-0.10, 1.10, -0.78, 2.16, 0.07, 0.26, 0xcba060),
    box(-0.10, 1.76, -0.78, 2.16, 0.05, 0.05, 0x7b8692),
    box(-0.10, 1.44, -0.78, 2.16, 0.04, 0.04, 0x7b8692),
    // Compact orange cement mixer on right
    { shape: "cyl", x: 1.04, y: 0.60, z: 0.22, sx: 0.24, sy: 0.44, sz: 0.24, color: 0xf08c20 },
    box(1.04, 0.28, 0.22, 0.34, 0.32, 0.32, 0x3b4046),
    // Red steel tool chest (Werkzeugkiste) on front-left
    box(-0.98, 0.28, 0.44, 0.40, 0.26, 0.26, 0xc83a2b),
    box(-0.98, 0.42, 0.44, 0.42, 0.05, 0.28, 0xa82e22),
    // Striped safety barrier & cones
    box(-0.14, 0.58, 0.78, 1.66, 0.20, 0.07, 0xd8382c),
    box(-0.56, 0.58, 0.79, 0.28, 0.20, 0.08, 0xf6f2e8),
    box(0.08, 0.58, 0.79, 0.28, 0.20, 0.08, 0xf6f2e8),
    box(-0.84, 0.38, 0.78, 0.07, 0.72, 0.07, 0x3b4046),
    box(0.56, 0.38, 0.78, 0.07, 0.72, 0.07, 0x3b4046),
    { shape: "cone", x: -1.18, y: 0.28, z: 0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
    { shape: "cone", x: 1.18, y: 0.28, z: 0.76, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
  ]);
}

/** 0.199: Live construction site — Phase 3 (66–99 %): near-finished pavilion/structure with roof rafters, aluminum ladder, timber stack & tool crate strictly within 2.60 × 1.76. */
export function buildUpgradeSitePhase3Geometry(): THREE.BufferGeometry {
  return compose([
    // Clean stone/concrete terrace pad
    box(0, 0.07, 0, 2.54, 0.14, 1.70, 0xdcd5c6),
    // Finished cream walls & glazed side panel
    box(-0.10, 1.02, -0.60, 1.94, 1.76, 0.14, 0xefe3ce),
    box(-1.00, 1.02, -0.04, 0.14, 1.76, 1.24, 0xefe3ce),
    box(0.80, 1.02, -0.04, 0.14, 1.76, 1.24, 0x9acae0),
    // Roof frame, ridge beam & timber rafters
    box(-0.10, 2.02, -0.28, 2.12, 0.12, 0.90, 0x3b6e52, { rx: -0.36 }),
    box(-0.10, 2.02, 0.28, 2.12, 0.12, 0.90, 0x3b6e52, { rx: 0.36 }),
    box(-0.10, 2.22, 0, 2.16, 0.10, 0.12, 0x8f6236),
    // Leaning aluminum ladder with rungs on right
    box(1.02, 1.02, 0.18, 0.05, 1.92, 0.05, 0xd2dae2, { rz: 0.22 }),
    box(1.02, 1.02, 0.44, 0.05, 1.92, 0.05, 0xd2dae2, { rz: 0.22 }),
    box(1.04, 0.56, 0.31, 0.04, 0.04, 0.28, 0xc2ccd6),
    box(1.00, 1.02, 0.31, 0.04, 0.04, 0.28, 0xc2ccd6),
    box(0.95, 1.48, 0.31, 0.04, 0.04, 0.28, 0xc2ccd6),
    // Wooden tool crate & tidy leftover planks on front-left
    box(-0.96, 0.28, 0.56, 0.44, 0.30, 0.34, 0xd48e32),
    box(-0.32, 0.20, 0.62, 0.66, 0.12, 0.26, 0xc89a58),
    // 2 remaining safety cones strictly inside bounds
    { shape: "cone", x: -1.18, y: 0.28, z: 0.78, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
    { shape: "cone", x: 1.18, y: 0.28, z: 0.78, sx: 0.14, sy: 0.36, sz: 0.14, color: 0xf06b22 },
  ]);
}

/** Backwards-compatible alias for Phase 1 site geometry. */
export function buildUpgradeSiteGeometry(): THREE.BufferGeometry {
  return buildUpgradeSitePhase1Geometry();
}

/** 0.182: Signal-red street hydrant with brass caps, side outlets & a small top nut. */
export function buildHydrantGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.06, 0, 0.5, 0.12, 0.5, 0x8e877c),
    { shape: "cyl", x: 0, y: 0.5, z: 0, sx: 0.17, sy: 0.78, sz: 0.17, color: 0xc8352a },
    { shape: "cyl", x: 0, y: 0.86, z: 0, sx: 0.22, sy: 0.08, sz: 0.22, color: 0xd9b25a },
    { shape: "sphere", x: 0, y: 0.95, z: 0, sx: 0.19, sy: 0.14, sz: 0.19, color: 0xc8352a },
    { shape: "cyl", x: 0, y: 1.08, z: 0, sx: 0.06, sy: 0.08, sz: 0.06, color: 0xd9b25a },
    { shape: "cyl", x: -0.22, y: 0.58, z: 0, sx: 0.08, sy: 0.14, sz: 0.08, color: 0xd9b25a, rz: Math.PI / 2 },
    { shape: "cyl", x: 0.22, y: 0.58, z: 0, sx: 0.08, sy: 0.14, sz: 0.08, color: 0xd9b25a, rz: Math.PI / 2 },
    { shape: "cyl", x: 0, y: 0.5, z: 0.2, sx: 0.1, sy: 0.12, sz: 0.1, color: 0xd9b25a, rx: Math.PI / 2 },
  ]);
}

/** 0.182: Dark-green street litter bin with a steel rim and a slotted lid. */
export function buildLitterBinGeometry(): THREE.BufferGeometry {
  return compose([
    { shape: "cyl", x: 0, y: 0.05, z: 0, sx: 0.3, sy: 0.1, sz: 0.3, color: 0x3a3f42 },
    { shape: "cyl", x: 0, y: 0.5, z: 0, sx: 0.27, sy: 0.82, sz: 0.27, color: 0x24503f },
    { shape: "cyl", x: 0, y: 0.9, z: 0, sx: 0.3, sy: 0.06, sz: 0.3, color: 0xb9c0c4 },
    { shape: "cyl", x: 0, y: 0.97, z: 0, sx: 0.26, sy: 0.08, sz: 0.26, color: 0x1b3b32 },
    box(0, 0.5, 0.265, 0.2, 0.1, 0.02, 0x14261f),
  ]);
}

/** 0.182: Small glazed bus shelter (glass back & side, dark-green frame, flat roof, bench) facing +z. */
export function buildBusShelterGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.05, 0, 2.5, 0.1, 1.15, 0xbdb5a6),
    // Back glass panel with dark-green posts
    box(0, 1.15, -0.5, 2.3, 1.95, 0.05, 0x9fc4d2),
    box(-1.18, 1.15, -0.5, 0.1, 2.05, 0.1, 0x1b3d34),
    box(1.18, 1.15, -0.5, 0.1, 2.05, 0.1, 0x1b3d34),
    // Side glass panel at the left end
    box(-1.18, 1.15, 0, 0.05, 1.95, 0.95, 0x9fc4d2),
    // Flat roof with a slight overhang and a warm trim edge
    box(0, 2.22, 0, 2.6, 0.1, 1.3, 0x1b3d34),
    box(0, 2.15, 0.62, 2.6, 0.06, 0.06, 0xe2b14a),
    // Wooden bench with legs
    box(0.1, 0.5, -0.3, 1.7, 0.08, 0.36, 0x9a6a3e),
    box(-0.6, 0.28, -0.3, 0.08, 0.4, 0.3, 0x2c3036),
    box(0.8, 0.28, -0.3, 0.08, 0.4, 0.3, 0x2c3036),
    // Small route plaque on the back glass
    box(0.7, 1.6, -0.46, 0.36, 0.3, 0.03, 0xf3e9d2),
  ]);
}

