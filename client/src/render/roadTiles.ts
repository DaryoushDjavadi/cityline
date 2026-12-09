/**
 * Kenney City Kit (Roads) tiles (CC0) for the city road and bridge rendering.
 *
 * Every Kenney road tile is exactly 1×1 units and centred on the origin, so one
 * uniform scale of CELL_SIZE makes neighbouring tiles meet exactly on the cell
 * border (no gap, no overlap). Colours are baked into vertex colours once.
 * The procedural road boxes in CityRenderer stay as fallback until these load.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CELL_SIZE } from "../../../shared/src/grid.ts";

export type RoadTileKind = "straight" | "bend" | "intersection" | "crossroad" | "end" | "bridge" | "pillar";

const ROAD_TILE_URLS: Record<RoadTileKind, string> = {
  straight: "/models/kenney/roads/road-straight.glb",
  bend: "/models/kenney/roads/road-bend.glb",
  intersection: "/models/kenney/roads/road-intersection.glb",
  crossroad: "/models/kenney/roads/road-crossroad.glb",
  end: "/models/kenney/roads/road-end.glb",
  bridge: "/models/kenney/roads/road-bridge.glb",
  pillar: "/models/kenney/roads/bridge-pillar.glb",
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
    (Object.entries(ROAD_TILE_URLS) as Array<[RoadTileKind, string]>).map(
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
  ).then(() => undefined);
  return loading;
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
      colors.push(r, g, b);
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
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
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
