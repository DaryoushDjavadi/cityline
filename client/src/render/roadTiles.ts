/**
 * Kenney City Kit (Roads) tiles (CC0) for the city road and bridge rendering.
 *
 * Every Kenney road tile is exactly 1×1 units and centred on the origin, so one
 * uniform scale of CELL_SIZE makes neighbouring tiles meet exactly on the cell
 * border (no gap, no overlap). Colours are baked into vertex colours once.
 * The procedural road boxes in CityRenderer stay as fallback until these load.
 */
import { BASE_URL } from "../base.ts";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CELL_SIZE } from "../../../shared/src/grid.ts";
import { isBridge, isDirt, isRoad } from "../../../shared/src/city.ts";
import type { CityState } from "../../../shared/src/types.ts";
import { cityGroundY } from "../../../shared/src/walk.ts";
import { groundSubVertexHeight, TERRAIN_SUB_DIV } from "../../../shared/src/terraforming.ts";

type KitTile = "straight" | "bend" | "intersection" | "crossroad" | "end" | "bridge" | "pillar";
/** `platz_<connections>_<open quarters>`: pieces for streets lying side by side, cut from the kit. */
export type RoadTileKind = KitTile | `platz_${number}_${number}`;

const ROAD_TILE_URLS: Record<KitTile, string> = {
  straight: BASE_URL + "models/kenney/roads/road-straight.glb",
  bend: BASE_URL + "models/kenney/roads/road-bend.glb",
  intersection: BASE_URL + "models/kenney/roads/road-intersection.glb",
  crossroad: BASE_URL + "models/kenney/roads/road-crossroad.glb",
  end: BASE_URL + "models/kenney/roads/road-end.glb",
  bridge: BASE_URL + "models/kenney/roads/road-bridge.glb",
  pillar: BASE_URL + "models/kenney/roads/bridge-pillar.glb",
};

/** Connections of each piece at rotation 0 (bits: 1 = N −z, 2 = E +x, 4 = S +z, 8 = W −x). */
const BASE_MASK: Partial<Record<RoadTileKind, number>> = {
  straight: 0b1010,
  bend: 0b1100,
  intersection: 0b1110,
  crossroad: 0b1111,
  end: 0b0010,
  bridge: 0b0101,
};

/** Asphalt surface height inside the baked road tiles (model 0.01 × CELL_SIZE). */
export const KENNEY_ROAD_SURFACE = 0.01 * CELL_SIZE;
/** Sidewalk surface height inside the baked road tiles (model 0.02 × CELL_SIZE). */
export const KENNEY_SIDEWALK_SURFACE = 0.02 * CELL_SIZE;
/** road-bridge: upper deck asphalt / sidewalk (model 0.51 / 0.52 × CELL_SIZE). */
export const KENNEY_BRIDGE_DECK_SURFACE = 0.51 * CELL_SIZE;
/** road-bridge: vertices at or above this height belong to the upper deck. */
export const KENNEY_BRIDGE_DECK_SPLIT = 0.435 * CELL_SIZE;
/** bridge-pillar height / half width after baking. */
export const KENNEY_PILLAR_HEIGHT = 0.5 * CELL_SIZE;

const cache = new Map<RoadTileKind, THREE.BufferGeometry>();
let loading: Promise<void> | null = null;

export function externalRoadTile(kind: RoadTileKind): THREE.BufferGeometry | null {
  return cache.get(kind) ?? null;
}

export function externalRoadTilesReady(): boolean {
  return (["straight", "bend", "intersection", "crossroad", "end"] as RoadTileKind[]).every((kind) => cache.has(kind));
}

/** Load and bake the road tiles once (≈90 kB of GLB + 11 kB colormap). */
export function loadRoadTiles(): Promise<void> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loading = Promise.all(
    (Object.entries(ROAD_TILE_URLS) as Array<[KitTile, string]>).map(
      ([kind, url]) =>
        new Promise<void>((resolve) => {
          loader.load(
            url,
            (gltf) => {
              try {
                cache.set(kind, bakeRoadTile(gltf.scene));
              } catch (error) {
                console.warn(`[roadTiles] ${kind} failed`, error);
              }
              resolve();
            },
            undefined,
            (error) => {
              console.warn(`[roadTiles] ${kind} failed`, error);
              resolve();
            },
          );
        }),
    ),
  ).then(() => {
    for (const [kit, mask, open] of PLAZAS) {
      const tile = cache.get(kit);
      if (tile) cache.set(`platz_${mask}_${open}`, cutPlaza(tile, open));
    }
  });
  return loading;
}

/** The six greys of the road kit in the colours of docs/STYLE.md: plum asphalt, cream pavement, bright lines. */
const ROAD_PAINTS: Array<[number, THREE.Color]> = [
  [0x515566, new THREE.Color(0x7d7584)],
  [0x666b80, new THREE.Color(0x645d6e)],
  [0x7d829c, new THREE.Color(0x8f857c)],
  [0x8e95b3, new THREE.Color(0xf1ebdc)],
  [0x9da4c4, new THREE.Color(0x8b8391)],
  [0xbdc6ee, new THREE.Color(0xe4d8c4)],
  [0xadb5d9, new THREE.Color(0xd8ccb8)],
  [0x8d93b1, new THREE.Color(0xb3a99f)],
];
function roadPaint(r: number, g: number, b: number): THREE.Color {
  let best = ROAD_PAINTS[0]![1];
  let least = 1e9;
  for (const [hex, paint] of ROAD_PAINTS) {
    const d = Math.abs(r * 255 - (hex >> 16)) + Math.abs(g * 255 - ((hex >> 8) & 255)) + Math.abs(b * 255 - (hex & 255));
    if (d < least) { least = d; best = paint; }
  }
  return best;
}

/** Flatten a Kenney road GLB: vertex colours from the colormap (raw v), scaled to one cell, bottom at y = 0. */
function bakeRoadTile(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  let canvasData: Uint8ClampedArray | null = null;
  let canvasW = 0;
  let canvasH = 0;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = (mesh.geometry as THREE.BufferGeometry).clone().applyMatrix4(mesh.matrixWorld);
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const map = mat?.map ?? null;
    if (map?.image && !canvasData) {
      const image = map.image as CanvasImageSource & { width: number; height: number };
      const canvas = document.createElement("canvas");
      canvas.width = image.width || 64;
      canvas.height = image.height || 64;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        canvasData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        canvasW = canvas.width;
        canvasH = canvas.height;
      }
    }
    const base = positions.length / 3;
    const tint = mat?.color ?? new THREE.Color(0xffffff);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      let r = tint.r;
      let g = tint.g;
      let b = tint.b;
      if (canvasData && uv) {
        let u = uv.getX(i);
        let v = uv.getY(i);
        u -= Math.floor(u);
        v -= Math.floor(v);
        const x = Math.min(canvasW - 1, Math.max(0, Math.floor(u * canvasW)));
        // Road kit UVs use raw v (canvas row = v · height).
        const y = Math.min(canvasH - 1, Math.max(0, Math.floor(v * canvasH)));
        const o = (y * canvasW + x) * 4;
        r *= (canvasData[o] ?? 255) / 255;
        g *= (canvasData[o + 1] ?? 255) / 255;
        b *= (canvasData[o + 2] ?? 255) / 255;
      }
      const paint = roadPaint(r, g, b);
      colors.push(paint.r, paint.g, paint.b);
    }
    const index = geo.getIndex();
    if (index) for (let i = 0; i < index.count; i += 1) indices.push(index.getX(i) + base);
    else for (let i = 0; i < pos.count; i += 1) indices.push(base + i);
    geo.dispose();
  });
  if (positions.length === 0) throw new Error("empty road tile");
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  // Kenney tiles are 1×1 and centred: scale uniformly so the tile is exactly one cell.
  const matrix = new THREE.Matrix4()
    .makeTranslation(0, -box.min.y, 0)
    .premultiply(new THREE.Matrix4().makeScale(CELL_SIZE, CELL_SIZE, CELL_SIZE));
  geometry.applyMatrix4(matrix);
  geometry.computeVertexNormals();
  // Corners that only touch slivers without area get no direction, and a pixel without one glows as a black block
  const normal = geometry.getAttribute("normal");
  for (let i = 0; i < normal.count; i += 1) if (!(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > 0.5)) normal.setXYZ(i, 0, 1, 0);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Streets side by side: [piece of the kit, its connections, open quarters]. Quarters: 1 = NE, 2 = SE, 4 = SW, 8 = NW. Everything else is one of these, turned. */
const PLAZAS: ReadonlyArray<readonly [KitTile, number, number]> = [
  ["bend", 0b1100, 4],
  ["intersection", 0b1110, 2], ["intersection", 0b1110, 4], ["intersection", 0b1110, 6],
  ["crossroad", 15, 1], ["crossroad", 15, 3], ["crossroad", 15, 5], ["crossroad", 15, 7], ["crossroad", 15, 15],
];
export const PLAZA_KINDS: readonly RoadTileKind[] = PLAZAS.map(([, mask, open]) => `platz_${mask}_${open}` as const);

/** Takes the pavement corners out of a piece and lays flat asphalt there: streets side by side are one plain area. */
export function cutPlaza(tile: THREE.BufferGeometry, open: number): THREE.BufferGeometry {
  const half = CELL_SIZE / 2;
  const asphalt = new THREE.Color(0x645d6e);
  const line = new THREE.Color(0xf1ebdc);
  type Corner = number[];
  const out: Corner[] = [];
  const at = (x: number, z: number, c: THREE.Color): Corner => [x, KENNEY_ROAD_SURFACE, z, 0, 1, 0, c.r, c.g, c.b];
  /** Four triangles, so that it bends along either diagonal of the ground. */
  const flat = (x0: number, z0: number, x1: number, z1: number, c: THREE.Color): void => {
    const ring = [at(x0, z0, c), at(x0, z1, c), at(x1, z1, c), at(x1, z0, c)];
    const mid = at((x0 + x1) / 2, (z0 + z1) / 2, c);
    ring.forEach((a, i) => out.push(a, ring[(i + 1) % 4]!, mid));
  };
  const clip = (poly: Corner[], axis: 0 | 2, sign: number): Corner[] => {
    const cut: Corner[] = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      const [da, db] = [a[axis]! * sign, b[axis]! * sign];
      if (da >= 0) cut.push(a);
      if (da * db < 0) cut.push(a.map((v, k) => v + (b[k]! - v) * (da / (da - db))));
    });
    return cut;
  };
  const get = (name: string): THREE.BufferAttribute => tile.getAttribute(name) as THREE.BufferAttribute;
  const [pos, nor, col, index] = [get("position"), get("normal"), get("color"), tile.getIndex()!];
  const quarters = [[1, 1, -1], [2, 1, 1], [4, -1, 1], [8, -1, -1]] as const;
  for (const [bit, sx, sz] of quarters) {
    if (open & bit) {
      flat(Math.min(0, sx * half), Math.min(0, sz * half), Math.max(0, sx * half), Math.max(0, sz * half), asphalt);
      continue;
    }
    for (let i = 0; i < index.count; i += 3) {
      const face = [0, 1, 2].map((k) => {
        const v = index.getX(i + k);
        const c = [col.getX(v), col.getY(v), col.getZ(v)];
        // Lines of a single street make no sense beside an open square
        const painted = Math.abs(c[0]! - line.r) + Math.abs(c[1]! - line.g) + Math.abs(c[2]! - line.b) < 0.02;
        return [pos.getX(v), pos.getY(v), pos.getZ(v), nor.getX(v), nor.getY(v), nor.getZ(v), ...(painted ? [asphalt.r, asphalt.g, asphalt.b] : c)];
      });
      const part = clip(clip(face, 0, sx), 2, sz);
      for (let k = 2; k < part.length; k += 1) out.push(part[0]!, part[k - 1]!, part[k]!);
    }
  }
  const geometry = new THREE.BufferGeometry();
  const pick = (from: number): THREE.Float32BufferAttribute => new THREE.Float32BufferAttribute(out.flatMap((v) => v.slice(from, from + 3)), 3);
  geometry.setAttribute("position", pick(0));
  geometry.setAttribute("normal", pick(3));
  geometry.setAttribute("color", pick(6));
  geometry.setIndex(out.map((_, i) => i));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Which quarters of a street cell lie in the middle of four streets (or four paths): 1 = NE, 2 = SE, 4 = SW, 8 = NW. */
export function openQuarters(city: CityState, x: number, y: number): number {
  const mine = roadAt(city, x, y);
  if (mine < 0 || isBridge(city, mine)) return 0;
  const path = isDirt(city, mine);
  const same = (dx: number, dy: number): boolean => {
    const i = roadAt(city, x + dx, y + dy);
    return i >= 0 && !isBridge(city, i) && isDirt(city, i) === path;
  };
  const [n, e, s, w] = [same(0, -1), same(1, 0), same(0, 1), same(-1, 0)];
  return (n && e && same(1, -1) ? 1 : 0) | (e && s && same(1, 1) ? 2 : 0) | (s && w && same(-1, 1) ? 4 : 0) | (w && n && same(-1, -1) ? 8 : 0);
}

/** The piece for a cell with open quarters. */
export function choosePlaza(mask: number, open: number): RoadTileChoice | null {
  for (const [, base, hole] of PLAZAS) {
    // The quarters turn in the same order as the sides
    for (let k = 0; k < 4; k += 1) if (rotateMask(base, k) === (mask & 15) && rotateMask(hole, k) === open) return { kind: `platz_${base}_${hole}`, quarterTurns: k };
  }
  return null;
}

/** Rotate a connection mask by quarter turns around +y (Three.js positive yaw: E → N → W → S). */
export function rotateMask(mask: number, quarterTurns: number): number {
  let out = mask & 0b1111;
  for (let k = 0; k < ((quarterTurns % 4) + 4) % 4; k += 1) {
    // N→W, E→N, S→E, W→S
    out = ((out & 1) << 3) | ((out & 2) >> 1) | ((out & 4) >> 1) | ((out & 8) >> 1);
  }
  return out;
}

export interface RoadTileChoice {
  kind: RoadTileKind;
  quarterTurns: number;
}

/** Pick the Kenney tile + yaw that matches a road connection mask. */
export function chooseRoadTile(mask: number, bridgeDeck = false): RoadTileChoice {
  const m = mask & 0b1111;
  const bits = (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);
  let kind: RoadTileKind;
  if (bits === 4) kind = "crossroad";
  else if (bits === 3) kind = "intersection";
  else if (bits === 2) kind = m === 0b0101 || m === 0b1010 ? "straight" : "bend";
  else kind = "end";
  if (bridgeDeck && kind === "straight") kind = "bridge";
  const base = BASE_MASK[kind] ?? 0;
  if (bits === 0) return { kind, quarterTurns: 0 };
  for (let k = 0; k < 4; k += 1) {
    if (rotateMask(base, k) === m) return { kind, quarterTurns: k };
  }
  return { kind, quarterTurns: 0 };
}

/**
 * Where a local direction of a tile ends up in the world after `quarterTurns`.
 * Returns index into [N, E, S, W].
 */
export function localSideToWorld(localSide: number, quarterTurns: number): number {
  // local sides: 0 N, 1 E, 2 S, 3 W. +90° yaw: E→N→W→S→E, i.e. index −1.
  return (((localSide - quarterTurns) % 4) + 4) % 4;
}

// ---------------------------------------------------------------------------
// Seam-free road heights: every road cell follows the terrain triangles through
// its four shared grid corners, so neighbouring road cells (and the terrain
// under them) meet at identical heights along every shared edge.


/** Land road asphalt top above the terrain surface (old flat slabs: asphalt gy+0.17 ≈ terrain). */
export const ROAD_ASPHALT_ABOVE_TERRAIN = 0.17;
/** Bridge deck top above its crest (procedural deck box: centre crest, height 0.16). */
export const BRIDGE_DECK_ABOVE_CREST = 0.08;
const ROAD_TOP_LEVEL = 0.2;
const SPAN_TOP_LEVEL = 3.05;
const RAMP_CREST = 1.45;

const SIDE_STEPS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
] as const;

function roadAt(city: CityState, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= city.width || y >= city.height) return -1;
  const index = y * city.width + x;
  return isRoad(city, index) ? index : -1;
}

/** Bridge crest of a bridge cell: low deck for 1-cell shore/stream bridges, ramp next to land, high span over open water. */
export function bridgeCrestLevel(city: CityState, index: number): number {
  if (!isBridge(city, index)) return ROAD_TOP_LEVEL;
  const x = index % city.width;
  const y = Math.floor(index / city.width);
  let touchesLandRoad = false;
  let touchesBridge = false;
  let landHeightSum = 0;
  let landHeightCount = 0;
  for (const side of SIDE_STEPS) {
    const next = roadAt(city, x + side.dx, y + side.dy);
    if (next < 0) continue;
    if (isBridge(city, next)) {
      touchesBridge = true;
    } else {
      touchesLandRoad = true;
      landHeightSum += groundCorner(city, x + (side.dx > 0 ? 1 : 0), y + (side.dy > 0 ? 1 : 0));
      landHeightCount += 1;
    }
  }
  // 0.175: A single bridge cell connected only to land roads (e.g. shore curve or 1-cell crossing) stays level with the shore instead of spiking up to a ramp crest.
  if (touchesLandRoad && !touchesBridge) {
    const avgLand = landHeightCount > 0 ? landHeightSum / landHeightCount : 0.2;
    return Math.max(ROAD_TOP_LEVEL, avgLand + ROAD_ASPHALT_ABOVE_TERRAIN - BRIDGE_DECK_ABOVE_CREST + 0.08);
  }
  if (touchesLandRoad) return RAMP_CREST;
  return SPAN_TOP_LEVEL;
}

/** Deck top of a bridge cell (flat reference level of the cell). */
export function bridgeDeckLevel(city: CityState, index: number): number {
  return bridgeCrestLevel(city, index) + BRIDGE_DECK_ABOVE_CREST;
}

function rawRoadCornerSurface(city: CityState, vx: number, vy: number): number {
  let land = false;
  let bridgeSum = 0;
  let bridgeCount = 0;
  const landCoords: Array<[number, number]> = [];
  const bridgeCoords: Array<[number, number]> = [];
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
    const cx = vx + dx;
    const cy = vy + dy;
    const index = roadAt(city, cx, cy);
    if (index < 0) continue;
    if (isBridge(city, index)) {
      bridgeSum += bridgeDeckLevel(city, index);
      bridgeCount += 1;
      bridgeCoords.push([cx, cy]);
    } else {
      land = true;
      landCoords.push([cx, cy]);
    }
  }
  if (bridgeCount > 0 && land) {
    // 0.175: Only pull a bridge corner down to land height if a touching land road is orthogonally adjacent to a touching bridge cell.
    // Diagonal unconnected land roads near a high bridge span no longer twist one bridge corner downward.
    const orthoConnected = bridgeCoords.some(([bx, by]) =>
      landCoords.some(([lx, ly]) => Math.abs(bx - lx) + Math.abs(by - ly) === 1),
    );
    if (!orthoConnected) return bridgeSum / bridgeCount;
  }
  if (!land && bridgeCount > 0) return bridgeSum / bridgeCount;
  return groundCorner(city, vx, vy) + ROAD_ASPHALT_ABOVE_TERRAIN;
}

/**
 * Road surface (asphalt top) height at a grid corner (vx, vy), shared by all (up to four) cells
 * around it. Terrain corner when any orthogonally connected cell is a land road (or none is a bridge);
 * for an unconnected outer corner of a curved shore/ramp bridge, keeps the corner planar with the
 * other three corners so railings never shoot up diagonally into the sky.
 */
export function roadCornerSurface(city: CityState, vx: number, vy: number): number {
  let bridgeX = -1;
  let bridgeY = -1;
  let bridgeIndex = -1;
  let bridgeCount = 0;
  let landCount = 0;
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
    const cx = vx + dx;
    const cy = vy + dy;
    const index = roadAt(city, cx, cy);
    if (index < 0) continue;
    if (isBridge(city, index)) {
      bridgeX = cx;
      bridgeY = cy;
      bridgeIndex = index;
      bridgeCount += 1;
    } else {
      landCount += 1;
    }
  }
  // Outer corner touched by exactly one bridge cell (no other roads touching this corner):
  // if that bridge cell touches a land road, extrapolate planar height from its other 3 corners
  // so curved shore/ramp bridge corners stay flush with the road deck instead of poking upward.
  if (bridgeCount === 1 && landCount === 0 && bridgeIndex >= 0) {
    let hasLandNeighbor = false;
    for (const side of SIDE_STEPS) {
      const next = roadAt(city, bridgeX + side.dx, bridgeY + side.dy);
      if (next >= 0 && !isBridge(city, next)) {
        hasLandNeighbor = true;
        break;
      }
    }
    if (hasLandNeighbor) {
      const ox = vx === bridgeX ? bridgeX + 1 : bridgeX;
      const oy = vy === bridgeY ? bridgeY + 1 : bridgeY;
      const hAdjX = rawRoadCornerSurface(city, ox, vy);
      const hAdjY = rawRoadCornerSurface(city, vx, oy);
      const hOpp = rawRoadCornerSurface(city, ox, oy);
      const minH = Math.min(hAdjX, hAdjY, hOpp);
      const maxH = Math.max(hAdjX, hAdjY, hOpp);
      return Math.max(minH, Math.min(maxH, hAdjX + hAdjY - hOpp));
    }
  }
  return rawRoadCornerSurface(city, vx, vy);
}

/** The four grid corners of a cell in world order NW (x, y), NE, SE, SW (x, y+1). */
export function roadCellCorners(city: CityState, x: number, y: number): [number, number, number, number] {
  return [
    roadCornerSurface(city, x, y),
    roadCornerSurface(city, x + 1, y),
    roadCornerSurface(city, x + 1, y + 1),
    roadCornerSurface(city, x, y + 1),
  ];
}

/**
 * Terrain-triangulated height inside a cell. Corners world order NW, NE, SE, SW; u east, v south in [0, 1].
 * The ground mesh splits each cell along the NW–SE diagonal.
 */
export function cellTriangleHeight(corners: readonly [number, number, number, number], u: number, v: number): number {
  const [nw, ne, se, sw] = corners;
  if (u >= v) return nw + u * (ne - nw) + v * (se - ne);
  return nw + v * (sw - nw) + u * (se - sw);
}

/**
 * Per-instance deformation for a tile rotated by `quarterTurns` (+90° steps):
 * corner offsets (relative to `reference`) in the tile's local corner order, plus whether the
 * terrain diagonal runs local NE–SW (odd quarter turns) instead of local NW–SE.
 */
export function roadTileDeform(
  worldCorners: readonly [number, number, number, number],
  quarterTurns: number,
  reference: number,
): { corners: [number, number, number, number]; flippedDiagonal: boolean } {
  const k = ((quarterTurns % 4) + 4) % 4;
  const corners = [0, 1, 2, 3].map((local) => worldCorners[(((local - k) % 4) + 4) % 4]! - reference) as [
    number,
    number,
    number,
    number,
  ];
  return { corners, flippedDiagonal: k % 2 === 1 };
}

/** Ground under a grid corner, with what the brushes did to it. */
function groundCorner(city: CityState, vx: number, vy: number): number {
  return groundSubVertexHeight(city, vx * TERRAIN_SUB_DIV, vy * TERRAIN_SUB_DIV);
}

/** How far the pavement of the tiles stands above their asphalt, and where the kerb runs (metres from the middle line). */
const PAVEMENT = 0.1;
/** Concrete lies just above the asphalt. */
export const PLAZA_TOP = 0.03;
const KERB_FROM = 3;
const KERB_TO = 3.6;

/** Extra height of the pavement at an offset from the middle of a road cell, 0 on the asphalt. */
export function pavementAt(city: CityState, cx: number, cy: number, dx: number, dz: number): number {
  if (isPlaza(city, cy * city.width + cx)) return PLAZA_TOP;
  const quarter = dx >= 0 ? (dz < 0 ? 1 : 2) : dz >= 0 ? 4 : 8;
  if (openQuarters(city, cx, cy) & quarter) return 0;
  const u = Math.abs(dx);
  const v = Math.abs(dz);
  let off = Math.max(u, v);
  if (roadAt(city, cx, cy + (dz < 0 ? -1 : 1)) >= 0) off = Math.min(off, u);
  if (roadAt(city, cx + (dx < 0 ? -1 : 1), cy) >= 0) off = Math.min(off, v);
  return PAVEMENT * Math.max(0, Math.min(1, (off - KERB_FROM) / (KERB_TO - KERB_FROM)));
}

import { isPlaza, streetTop } from "../../../shared/src/index.ts";

/** What feet and wheels stand on: the ground with the ramps that stand free on it. */
export const streetY = (city: CityState, wx: number, wz: number): number => streetGround(city, wx, wz) + streetTop(city, wx, wz);

/** The drawn road with its pavement, the ground everywhere else, without ramps. */
export function streetGround(city: CityState, wx: number, wz: number): number {
  const x = Math.floor(wx / CELL_SIZE + city.width / 2);
  const y = Math.floor(wz / CELL_SIZE + city.height / 2);
  if (roadAt(city, x, y) < 0) return cityGroundY(city, wx, wz);
  const dx = wx - (x + 0.5 - city.width / 2) * CELL_SIZE;
  const dz = wz - (y + 0.5 - city.height / 2) * CELL_SIZE;
  return roadSurfaceAt(roadCellCorners(city, x, y), dx, dz) + pavementAt(city, x, y, dx, dz);
}

/** Surface height at a world offset (dx, dz) from the cell centre. */
export function roadSurfaceAt(
  worldCorners: readonly [number, number, number, number],
  dx: number,
  dz: number,
): number {
  return cellTriangleHeight(worldCorners, dx / CELL_SIZE + 0.5, dz / CELL_SIZE + 0.5);
}
