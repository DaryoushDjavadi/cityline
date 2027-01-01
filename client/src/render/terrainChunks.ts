import { WIND_GLSL, WIND_VIEW_GLSL, type WindField } from "./windField.ts";
import * as THREE from "three";
import { snowBalance } from "./look.ts";
import { cellTriangleHeight } from "./roadTiles.ts";
import {
  CELL_SIZE,
  TERRAIN_CHUNK_TILES,
  TERRAIN_SUB_DIV,
  TERRAIN_WATER_LEVEL,
  cellFlattened,
  chunkGridSize,
  computeVertexHeights,
  computeVertexSands,
  hasRelief,
  inBounds,
  isBridge,
  isRoad,
  isWater,
  oceanMask,
  resolveSubVertexMaterial,
  activeSnowCannonSignature,
  activeSnowCannonSprays,
  citySnowDepth,
  localSnowDepthAt,
  sampleLiveTerrainHeight,
  snowLineOf,
  SNOW_CANNON_RADIUS_WORLD,
  cellToWorld,
  cellCoords,
  snowSeasonOf,
  snowVisualLiftAt,
  subVertexDelta,
  subVertexSnow,
  groundSubVertexHeight,
  hasTerrainEdits,
  TERRAIN_HEIGHT_MAX,
  TERRAIN_HEIGHT_MIN,
  type BiomeId,
  type CityState,
  type TerrainBrushMode,
} from "../../../shared/src/index.ts";
const smooth01 = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

function groundPalette(biome: BiomeId): [number, number] {
  if (biome === "arid") return [0xd9b984, 0xd0ae78];
  if (biome === "alpine") return [0x86ad5c, 0x7da455];
  if (biome === "tropical") return [0x7dba56, 0x74b14e];
  if (biome === "archipelago") return [0x98c264, 0x8fb95c];
  return [0x9fbf6b, 0x96b762];
}

function terrainNoise(vx: number, vy: number, seed: number, scale: number): number {
  const x = vx * scale;
  const y = vy * scale;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const h = (ix: number, iy: number) => {
    let n = Math.imul(ix + seed * 13, 374761393) ^ Math.imul(iy + seed * 7, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = h(x0, y0);
  const b = h(x0 + 1, y0);
  const c = h(x0, y0 + 1);
  const d = h(x0 + 1, y0 + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export interface CachedBaseGrid {
  width: number;
  height: number;
  cols: number;
  rows: number;
  pointX: Float32Array;
  pointZ: Float32Array;
  /** Unit vector from the land to the water at every coast corner (0 where the coast has no clear side). */
  outX: Float32Array;
  outZ: Float32Array;
  coast: CoastCorner[];
  vHeight: Float32Array;
  vSand: Float32Array;
  ocean: Uint8Array;
  biome: BiomeId;
  seed: number;
}

const SCRATCH_SNOW_TMP = new THREE.Color();
const SCRATCH_GRASS_TMP = new THREE.Color();
const SCRATCH_MAT_TMP = new THREE.Color();

const MAT_COLORS = {
  grass: new THREE.Color(0x6da853),
  dirt: new THREE.Color(0x8e5d36),
  dirtDark: new THREE.Color(0x6c4223),
  sand: new THREE.Color(0xdcc288),
  rock: new THREE.Color(0x747980),
  rockDark: new THREE.Color(0x555a61),
};

const BRUSH_COLORS: Record<TerrainBrushMode, number> = {
  raise: 0xe6b43c,
  lower: 0xd94b26,
  flatten: 0xf4e8c4,
  waterpit: 0x3ea8dc,
  paint: 0x52b866,
  peak: 0xffffff,
  ridge: 0xc9b6ff,
  terrace: 0xf0a04b,
  smooth: 0x9be0c8,
  clear: 0xff7a4d,
  grow: 0x7ed957,
};

/**
 * 0.205: Chunked sub-tile (2x2 per tile, 8x8 tiles per chunk) live terrain mesh manager.
 * Editing terrain only rebuilds the 1-4 touched chunks immediately at high FPS.
 */
export class TerrainChunkManager {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<number, THREE.Mesh>();
  private readonly waterPits = new Map<number, THREE.Mesh>();
  private readonly waterPitMat = new THREE.MeshStandardMaterial({
    color: 0x2c8bb8,
    roughness: 0.22,
    metalness: 0.12,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  private baseCache: CachedBaseGrid | null = null;

  /** Ground points as drawn (rounded coast, corner heights). */
  get grid(): CachedBaseGrid | null {
    return this.baseCache;
  }

  private lastDeltaRev = -1;
  private lastSnowSignature = "";
  /** The streets the ground was last built for. */
  private streets: ArrayLike<number> | null = null;
  private lastCannons = "";
  /** Chunks that still show the old snow cover. */
  private readonly snowQueue = new Set<number>();
  private readonly groundQueue = new Set<number>();
  private lastDeltaH = new Map<string, number>();
  private lastDeltaM = new Map<string, number>();
  private lastSnow: Record<string, number> = {};
  /** Built during a brush stroke, before the edits were noted down again. */
  private readonly strokeChunks = new Set<number>();
  private receiveShadow = true;
  private readonly contourUniforms = {
    uContourEnabled: { value: 0.0 },
    uSnowLine: { value: 21.0 },
  };

  constructor(private readonly material: THREE.MeshStandardMaterial, private readonly wind?: WindField) {
    this.group.name = "terrain-chunks";
    this.attachContourShader(material);
  }

  /**
   * 0.211: Crisp screen-space derivative (fwidth) topographic contour lines in the terrain shader.
   * Minor lines every 2 m, bold major lines every 10 m, plus subtle icy-blue snowline band.
   * Updates live at 60 FPS while terraforming with zero extra geometry!
   */
  private attachContourShader(mat: THREE.MeshStandardMaterial): void {
    const prevCompile = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) + "-contour-v3" : "terrain-contour-v3");
    mat.onBeforeCompile = (shader, renderer) => {
      if (prevCompile) prevCompile.call(mat, shader, renderer);
      shader.uniforms.uContourEnabled = this.contourUniforms.uContourEnabled;
      shader.uniforms.uSnowLine = this.contourUniforms.uSnowLine;
      const wind = this.wind;
      if (wind) Object.assign(shader.uniforms, wind.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying float vContourWorldY;\nvarying vec2 vWindXZ;",
        )
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvContourWorldY = (modelMatrix * vec4(transformed, 1.0)).y;\nvWindXZ = (modelMatrix * vec4(transformed, 1.0)).xz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uContourEnabled;\nuniform float uSnowLine;\nvarying float vContourWorldY;\nvarying vec2 vWindXZ;" + (wind ? WIND_GLSL + "\nuniform float uWindShow;\nuniform float uWindClock;" : ""),
        )
        .replace(
          "#include <dithering_fragment>",
          `if (uContourEnabled > 0.5 && vContourWorldY > 0.08) {
            float minorStep = 2.0;
            float majorStep = 10.0;
            float mCoord = vContourWorldY / minorStep;
            float mDist = abs(fract(mCoord + 0.5) - 0.5) / max(fwidth(mCoord), 0.0005);
            float minorLine = 1.0 - smoothstep(0.7, 1.7, mDist);

            float MCoord = vContourWorldY / majorStep;
            float MDist = abs(fract(MCoord + 0.5) - 0.5) / max(fwidth(MCoord), 0.0005);
            float majorLine = 1.0 - smoothstep(1.4, 2.6, MDist);

            float snowDist = abs(vContourWorldY - uSnowLine) / max(fwidth(vContourWorldY), 0.002);
            float snowBand = 1.0 - smoothstep(1.2, 2.8, snowDist);

            // Subtle hypsometric warmth/cool tint by altitude
            float altNorm = clamp(vContourWorldY / 52.0, 0.0, 1.0);
            vec3 elevTint = mix(vec3(0.95, 1.0, 0.92), vec3(0.88, 0.94, 1.04), altNorm);
            gl_FragColor.rgb *= mix(vec3(1.0), elevTint, 0.28);

            vec3 minorCol = vec3(0.11, 0.16, 0.13);
            vec3 majorCol = vec3(0.06, 0.09, 0.07);
            vec3 snowCol = vec3(0.24, 0.68, 0.96);

            gl_FragColor.rgb = mix(gl_FragColor.rgb, minorCol, minorLine * 0.62);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, majorCol, majorLine * 0.9);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, snowCol, snowBand * 0.72);
          }
          ${wind ? WIND_VIEW_GLSL : ""}
          #include <dithering_fragment>`,
        );
    };
    mat.needsUpdate = true;
  }

  /** Toggle topographic contour-line overlay ("Höhen", key G). */
  setContourOverlay(enabled: boolean, snowLine?: number): void {
    this.contourUniforms.uContourEnabled.value = enabled ? 1.0 : 0.0;
    if (typeof snowLine === "number" && Number.isFinite(snowLine)) {
      this.contourUniforms.uSnowLine.value = snowLine;
    }
  }

  setReceiveShadow(on: boolean): void {
    this.receiveShadow = on;
    for (const mesh of this.chunks.values()) mesh.receiveShadow = on;
  }

  private snapshotDeltas(city: CityState): void {
    this.strokeChunks.clear();
    this.lastDeltaH.clear();
    this.lastDeltaM.clear();
    this.lastSnow = city.terrainDeltas?.s ?? {};
    const td = city.terrainDeltas;
    if (!td) return;
    if (td.h) {
      for (const [k, v] of Object.entries(td.h)) this.lastDeltaH.set(k, v);
    }
    if (td.m) {
      for (const [k, v] of Object.entries(td.m)) this.lastDeltaM.set(k, v);
    }
  }

  private collectDirtyDeltaChunks(city: CityState): number[] {
    const dirty = new Set<number>(this.strokeChunks);
    const sCols = city.width * TERRAIN_SUB_DIV + 1;
    const { chunksX, chunksY } = chunkGridSize(city);
    const markSubVertex = (keyStr: string) => {
      const svIdx = Number(keyStr);
      if (!Number.isFinite(svIdx) || svIdx < 0) return;
      const sx = svIdx % sCols;
      const sy = Math.floor(svIdx / sCols);
      // Include +/-1 sub-vertex margin so shared chunk borders & normals stay seamless
      const tx0 = Math.max(0, Math.floor((sx - 1) / TERRAIN_SUB_DIV));
      const tx1 = Math.min(city.width - 1, Math.floor((sx + 1) / TERRAIN_SUB_DIV));
      const ty0 = Math.max(0, Math.floor((sy - 1) / TERRAIN_SUB_DIV));
      const ty1 = Math.min(city.height - 1, Math.floor((sy + 1) / TERRAIN_SUB_DIV));
      const cx0 = Math.max(0, Math.floor(tx0 / TERRAIN_CHUNK_TILES));
      const cx1 = Math.min(chunksX - 1, Math.floor(tx1 / TERRAIN_CHUNK_TILES));
      const cy0 = Math.max(0, Math.floor(ty0 / TERRAIN_CHUNK_TILES));
      const cy1 = Math.min(chunksY - 1, Math.floor(ty1 / TERRAIN_CHUNK_TILES));
      for (let cy = cy0; cy <= cy1; cy += 1) {
        for (let cx = cx0; cx <= cx1; cx += 1) dirty.add(cy * chunksX + cx);
      }
    };

    const nextH = city.terrainDeltas?.h ?? {};
    for (const [k, v] of Object.entries(nextH)) {
      if (this.lastDeltaH.get(k) !== v) markSubVertex(k);
    }
    for (const [k] of this.lastDeltaH) {
      if (!(k in nextH)) markSubVertex(k);
    }

    // Never changed in place: a new run brings a new list
    const snow = city.terrainDeltas?.s ?? {};
    if (snow !== this.lastSnow) {
      for (const k in snow) if (this.lastSnow[k] !== snow[k]) markSubVertex(k);
      for (const k in this.lastSnow) if (!(k in snow)) markSubVertex(k);
    }

    const nextM = city.terrainDeltas?.m ?? {};
    for (const [k, v] of Object.entries(nextM)) {
      if (this.lastDeltaM.get(k) !== v) markSubVertex(k);
    }
    for (const [k] of this.lastDeltaM) {
      if (!(k in nextM)) markSubVertex(k);
    }
    return [...dirty];
  }

  /** Recompute base grid (coast rounding + tile corner heights/sands) and rebuild ALL chunks. */
  rebuildAll(city: CityState): void {
    this.baseCache = buildBaseGrid(city);
    this.lastDeltaRev = city.terrainDeltas?.rev ?? 0;
    this.snapshotDeltas(city);
    this.lastCannons = activeSnowCannonSignature(city);
    this.lastSnowSignature = String(Math.round(citySnowDepth(city) / 5)) + ":" + this.lastCannons + ":" + snowSeasonOf(city);
    this.snowQueue.clear();
    this.groundQueue.clear();
    const { chunksX, chunksY } = chunkGridSize(city);
    const total = chunksX * chunksY;

    // Remove obsolete chunks if map size changed
    for (const [key, mesh] of this.chunks) {
      if (key >= total) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
    for (const [key, mesh] of this.waterPits) {
      if (key >= total) {
        this.group.remove(mesh);
        mesh.geometry.dispose();
        this.waterPits.delete(key);
      }
    }

    this.streets = city.roads.slice();
    for (let cy = 0; cy < chunksY; cy += 1) {
      for (let cx = 0; cx < chunksX; cx += 1) {
        this.rebuildSingleChunk(city, cx, cy);
      }
    }
  }

  /**
   * Rebuild only the chunks whose ground points really moved. sameLand: only roads and buildings changed; false: land was
   * filled up or dug away, then coast, sand and sea are looked at again as well.
   */
  rebuildChanged(city: CityState, sameLand = true): void {
    const before = this.baseCache;
    if (!before || before.width !== city.width || before.height !== city.height || this.chunks.size === 0) {
      this.rebuildAll(city);
      return;
    }
    const next = buildBaseGrid(city, sameLand ? before : undefined);
    this.baseCache = next;
    const { chunksX, chunksY } = chunkGridSize(city);
    const dirty = new Set<number>();
    for (let vy = 0; vy < next.rows; vy += 1) {
      for (let vx = 0; vx < next.cols; vx += 1) {
        const i = vy * next.cols + vx;
        if (
          before.vHeight[i] === next.vHeight[i] &&
          before.pointX[i] === next.pointX[i] &&
          before.pointZ[i] === next.pointZ[i] &&
          before.outX[i] === next.outX[i] &&
          before.outZ[i] === next.outZ[i] &&
          (sameLand || (before.vSand[i] === next.vSand[i] && before.ocean[i] === next.ocean[i]))
        ) continue;
        // Two tiles of margin: normals and slope colours look at the neighbouring corners
        const cx0 = Math.max(0, Math.floor((vx - 3) / TERRAIN_CHUNK_TILES));
        const cx1 = Math.min(chunksX - 1, Math.floor((vx + 2) / TERRAIN_CHUNK_TILES));
        const cy0 = Math.max(0, Math.floor((vy - 3) / TERRAIN_CHUNK_TILES));
        const cy1 = Math.min(chunksY - 1, Math.floor((vy + 2) / TERRAIN_CHUNK_TILES));
        for (let cy = cy0; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) dirty.add(cy * chunksX + cx);
      }
    }
    // The ground under a street has its own shape, also where no corner moved
    const streets = this.streets;
    if (streets?.length === city.roads.length) {
      for (let i = 0; i < streets.length; i += 1) {
        if ((streets[i] === 0) === (city.roads[i] === 0)) continue;
        dirty.add(Math.floor(Math.floor(i / city.width) / TERRAIN_CHUNK_TILES) * chunksX + Math.floor((i % city.width) / TERRAIN_CHUNK_TILES));
      }
    }
    this.streets = city.roads.slice();
    // A road or house: the new ground follows over the next frames, one piece each. New land shows at once.
    if (sameLand) for (const idx of dirty) this.groundQueue.add(idx);
    else for (const idx of dirty) this.rebuildSingleChunk(city, idx % chunksX, Math.floor(idx / chunksX));
    // Terraforming and snow that changed in the same step
    this.syncDeltas(city);
  }

  /** Rebuild ONLY the specified chunk indices (typically 1-4 chunks during live terraforming). */
  rebuildChunks(city: CityState, chunkIndices: readonly number[]): void {
    if (!this.baseCache || this.baseCache.width !== city.width || this.baseCache.height !== city.height) {
      this.rebuildAll(city);
      return;
    }
    const { chunksX, chunksY } = chunkGridSize(city);
    const seen = new Set<number>();
    for (const idx of chunkIndices) {
      if (seen.has(idx)) continue;
      seen.add(idx);
      const cx = idx % chunksX;
      const cy = Math.floor(idx / chunksX);
      if (cx >= 0 && cx < chunksX && cy >= 0 && cy < chunksY) {
        this.rebuildSingleChunk(city, cx, cy);
      }
    }
    this.lastDeltaRev = city.terrainDeltas?.rev ?? 0;
    // Noting down every edit of the island takes long: once after the stroke is enough (syncDeltas)
    for (const idx of seen) this.strokeChunks.add(idx);
  }

  /** Called every render sync: if terrainDeltas.rev changed externally (e.g. multiplayer), refresh ONLY affected chunks. */
  syncDeltas(city: CityState): void {
    const rev = city.terrainDeltas?.rev ?? 0;
    const cannons = activeSnowCannonSignature(city);
    const snowSig = String(Math.round(citySnowDepth(city) / 5)) + ":" + cannons + ":" + snowSeasonOf(city);
    if (rev === this.lastDeltaRev && snowSig === this.lastSnowSignature) {
      if (this.strokeChunks.size > 0) this.snapshotDeltas(city);
      return;
    }
    if (!this.baseCache || this.baseCache.width !== city.width || this.baseCache.height !== city.height) {
      this.rebuildAll(city);
      return;
    }
    const snowChanged = snowSig !== this.lastSnowSignature;
    this.lastDeltaRev = rev;
    this.lastSnowSignature = snowSig;
    if (snowChanged) this.queueSnow(city, cannons !== this.lastCannons);
    this.lastCannons = cannons;
    const dirtyChunks = this.collectDirtyDeltaChunks(city);
    this.snapshotDeltas(city);
    if (dirtyChunks.length === 0) return;
    const { chunksX, chunksY } = chunkGridSize(city);
    for (const idx of dirtyChunks) {
      const cx = idx % chunksX;
      const cy = Math.floor(idx / chunksX);
      if (cx >= 0 && cx < chunksX && cy >= 0 && cy < chunksY) {
        this.rebuildSingleChunk(city, cx, cy);
      }
    }
  }

  /**
   * The snow cover changed: only ground up at the snow line looks different (everything when a snow cannon was switched).
   * Repainting the whole island at once froze the picture every few seconds while it snowed.
   */
  private queueSnow(city: CityState, cannonsChanged: boolean): void {
    const from = snowLineOf(city.gen) - 1.5;
    const { chunksX, chunksY } = chunkGridSize(city);
    const size = TERRAIN_CHUNK_TILES * CELL_SIZE;
    const selected = new Set<number>();
    const mark = (x: number, z: number, r: number): void => {
      const cx0 = Math.max(0, Math.floor((x - r + (city.width * CELL_SIZE) / 2) / size));
      const cx1 = Math.min(chunksX - 1, Math.floor((x + r + (city.width * CELL_SIZE) / 2) / size));
      const cy0 = Math.max(0, Math.floor((z - r + (city.height * CELL_SIZE) / 2) / size));
      const cy1 = Math.min(chunksY - 1, Math.floor((z + r + (city.height * CELL_SIZE) / 2) / size));
      for (let cy = cy0; cy <= cy1; cy += 1) for (let cx = cx0; cx <= cx1; cx += 1) selected.add(cy * chunksX + cx);
    };
    // Piled snow and cannon snow can lie below the natural snow line.
    const cols = city.width * TERRAIN_SUB_DIV + 1;
    for (const key in city.terrainDeltas?.s ?? {}) {
      if (!city.terrainDeltas!.s![key]) continue;
      const i = Number(key);
      const tx = (i % cols) / TERRAIN_SUB_DIV;
      const ty = Math.floor(i / cols) / TERRAIN_SUB_DIV;
      mark((tx - city.width / 2) * CELL_SIZE, (ty - city.height / 2) * CELL_SIZE, CELL_SIZE / TERRAIN_SUB_DIV);
    }
    for (const sig of cannonsChanged ? [this.lastCannons, activeSnowCannonSignature(city)] : [this.lastCannons]) {
      for (const part of sig.split(",")) {
        if (!part) continue;
        const c = cellCoords(city, Number(part.split(":")[0]));
        const w = cellToWorld(city, c.x, c.y);
        mark(w.x, w.z, SNOW_CANNON_RADIUS_WORLD + 6);
      }
    }
    for (const [key, mesh] of this.chunks) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      if (selected.has(key) || mesh.geometry.boundingBox!.max.y >= from) this.snowQueue.add(key);
    }
  }

  /** Once per frame: repaint a few chunks of the changed snow cover, `budgetMs` at most. */
  paintSnow(city: CityState, budgetMs = 3): void {
    if (this.snowQueue.size + this.groundQueue.size === 0) return;
    const base = this.baseCache;
    if (!base || base.width !== city.width || base.height !== city.height) return;
    const { chunksX } = chunkGridSize(city);
    const until = performance.now() + budgetMs;
    for (const key of this.groundQueue) {
      this.groundQueue.delete(key);
      this.snowQueue.delete(key);
      this.rebuildSingleChunk(city, key % chunksX, Math.floor(key / chunksX));
      if (performance.now() >= until) return;
    }
    for (const key of this.snowQueue) {
      this.snowQueue.delete(key);
      this.rebuildSingleChunk(city, key % chunksX, Math.floor(key / chunksX));
      if (performance.now() >= until) break;
    }
  }

  dispose(): void {
    for (const mesh of this.chunks.values()) mesh.geometry.dispose();
    for (const mesh of this.waterPits.values()) mesh.geometry.dispose();
    this.chunks.clear();
    this.waterPits.clear();
    this.waterPitMat.dispose();
  }

  private rebuildSingleChunk(city: CityState, cx: number, cy: number): void {
    const base = this.baseCache;
    if (!base) return;
    const { chunksX } = chunkGridSize(city);
    const chunkKey = cy * chunksX + cx;

    const tx0 = cx * TERRAIN_CHUNK_TILES;
    const ty0 = cy * TERRAIN_CHUNK_TILES;
    const tx1 = Math.min(city.width, tx0 + TERRAIN_CHUNK_TILES);
    const ty1 = Math.min(city.height, ty0 + TERRAIN_CHUNK_TILES);

    let mesh = this.chunks.get(chunkKey);
    const built = buildChunkGeometry(city, base, tx0, ty0, tx1, ty1, mesh?.geometry);

    if (!mesh) {
      mesh = new THREE.Mesh(built.ground, this.material);
      mesh.renderOrder = 1;
      mesh.receiveShadow = this.receiveShadow;
      mesh.frustumCulled = true;
      this.group.add(mesh);
      this.chunks.set(chunkKey, mesh);
    } else if (mesh.geometry !== built.ground) {
      mesh.geometry.dispose();
      mesh.geometry = built.ground;
    }

    // Optional water-pit surface inside dug pits below water level
    let pitMesh = this.waterPits.get(chunkKey);
    if (built.waterPit) {
      if (!pitMesh) {
        pitMesh = new THREE.Mesh(built.waterPit, this.waterPitMat);
        pitMesh.renderOrder = 2;
        this.group.add(pitMesh);
        this.waterPits.set(chunkKey, pitMesh);
      } else {
        pitMesh.geometry.dispose();
        pitMesh.geometry = built.waterPit;
        pitMesh.visible = true;
      }
    } else if (pitMesh) {
      pitMesh.visible = false;
    }
  }
}

/** A grid corner between land and water and the neighbouring corners along the waterline. */
interface CoastCorner {
  i: number;
  links: number[];
  /** Direction to the water: sum over the touching waterline edges. */
  ox: number;
  oz: number;
}

/** How far the drawn waterline may leave the square grid, in world units. Walking and building keep using the grid. */
const COAST_DRIFT = CELL_SIZE * 0.32;

function coastCorners(city: CityState): CoastCorner[] {
  const cols = city.width + 1;
  const land = (x: number, y: number): boolean => inBounds(city, x, y) && !isWater(city, y * city.width + x);
  const corners: CoastCorner[] = [];
  for (let y = 0; y <= city.height; y += 1) {
    for (let x = 0; x <= city.width; x += 1) {
      const nw = land(x - 1, y - 1);
      const ne = land(x, y - 1);
      const sw = land(x - 1, y);
      const se = land(x, y);
      if (nw === ne && ne === sw && sw === se) continue;
      const i = y * cols + x;
      const corner: CoastCorner = { i, links: [], ox: 0, oz: 0 };
      if (nw !== ne) { corner.links.push(i - cols); corner.ox += nw ? 1 : -1; }
      if (sw !== se) { corner.links.push(i + cols); corner.ox += sw ? 1 : -1; }
      if (nw !== sw) { corner.links.push(i - 1); corner.oz += nw ? 1 : -1; }
      if (ne !== se) { corner.links.push(i + 1); corner.oz += ne ? 1 : -1; }
      corners.push(corner);
    }
  }
  return corners;
}

/** `known`: grid of the same island before something was built — its coast, sand and sea are still right. */
function buildBaseGrid(city: CityState, known?: CachedBaseGrid): CachedBaseGrid {
  const cols = city.width + 1;
  const rows = city.height + 1;
  const half = (city.width * CELL_SIZE) / 2;
  const seed = city.gen?.seed ?? 1;
  const pointX = new Float32Array(cols * rows);
  const pointZ = new Float32Array(cols * rows);
  const biome = city.gen?.biome ?? "temperate";
  const ocean = known?.ocean ?? oceanMask(city);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      pointX[y * cols + x] = -half + x * CELL_SIZE;
      pointZ[y * cols + x] = -half + y * CELL_SIZE;
    }
  }

  // The square steps of the waterline become one soft curve: every corner moves toward its neighbours along the
  // shore, with a little noise so that straight runs are not ruler-straight. Roads and houses stay where they are.
  const coast = known?.coast ?? coastCorners(city);
  const flat = (x: number, y: number): boolean => inBounds(city, x, y) && cellFlattened(city, y * city.width + x);
  const loose = coast.filter(({ i, links }) => {
    const x = i % cols;
    const y = (i - x) / cols;
    return links.length === 2 && !flat(x - 1, y - 1) && !flat(x, y - 1) && !flat(x - 1, y) && !flat(x, y);
  });
  for (const { i, ox, oz } of loose) {
    const x = i % cols;
    const y = (i - x) / cols;
    const push = (terrainNoise(x, y, seed + 911, 0.31) - 0.5) * CELL_SIZE * 0.5;
    const len = Math.hypot(ox, oz) || 1;
    pointX[i] += (ox / len) * push;
    pointZ[i] += (oz / len) * push;
  }
  const midX = new Float32Array(loose.length);
  const midZ = new Float32Array(loose.length);
  for (let pass = 0; pass < 4; pass += 1) {
    loose.forEach(({ links }, k) => {
      midX[k] = (pointX[links[0]!]! + pointX[links[1]!]!) / 2;
      midZ[k] = (pointZ[links[0]!]! + pointZ[links[1]!]!) / 2;
    });
    loose.forEach(({ i }, k) => {
      pointX[i] = pointX[i]! * 0.45 + midX[k]! * 0.55;
      pointZ[i] = pointZ[i]! * 0.45 + midZ[k]! * 0.55;
    });
  }
  for (const { i } of loose) {
    const x = i % cols;
    const homeX = -half + x * CELL_SIZE;
    const homeZ = -half + ((i - x) / cols) * CELL_SIZE;
    const far = Math.hypot(pointX[i]! - homeX, pointZ[i]! - homeZ);
    if (far <= COAST_DRIFT) continue;
    pointX[i] = homeX + ((pointX[i]! - homeX) * COAST_DRIFT) / far;
    pointZ[i] = homeZ + ((pointZ[i]! - homeZ) * COAST_DRIFT) / far;
  }
  const outX = new Float32Array(cols * rows);
  const outZ = new Float32Array(cols * rows);
  for (const { i, links, ox, oz } of coast) {
    if (links.length !== 2) continue;
    // Square to the line between both neighbours, on the side of the water
    let nx = pointZ[links[0]!]! - pointZ[links[1]!]!;
    let nz = pointX[links[1]!]! - pointX[links[0]!]!;
    const len = Math.hypot(nx, nz) || 1;
    const side = nx * ox + nz * oz < 0 ? -1 : 1;
    nx *= side / len;
    nz *= side / len;
    outX[i] = nx;
    outZ[i] = nz;
  }

  const vHeight = computeVertexHeights(city);
  const vSand = known?.vSand ?? computeVertexSands(city);
  return {
    width: city.width,
    height: city.height,
    cols,
    rows,
    pointX,
    pointZ,
    outX,
    outZ,
    coast,
    vHeight,
    vSand,
    ocean,
    biome,
    seed,
  };
}

function buildChunkGeometry(
  city: CityState,
  base: CachedBaseGrid,
  tx0: number,
  ty0: number,
  tx1: number,
  ty1: number,
  reuseGround?: THREE.BufferGeometry,
): { ground: THREE.BufferGeometry; waterPit: THREE.BufferGeometry | null } {
  // Once per chunk, not once per vertex: this scans the whole map
  const sprays = activeSnowCannonSprays(city);
  const { cols, pointX, pointZ, outX, outZ, vHeight, vSand, ocean, biome, seed } = base;
  const palette = groundPalette(biome);
  const subDiv = TERRAIN_SUB_DIV;
  const maxSx = city.width * subDiv;
  const maxSy = city.height * subDiv;

  const baseHAt = (sx: number, sy: number): number => {
    const vx0 = Math.max(0, Math.min(city.width, Math.floor(sx / subDiv)));
    const vy0 = Math.max(0, Math.min(city.height, Math.floor(sy / subDiv)));
    const vx1 = Math.min(city.width, vx0 + 1);
    const vy1 = Math.min(city.height, vy0 + 1);
    const fx = sx / subDiv - vx0;
    const fy = sy / subDiv - vy0;
    const h00 = vHeight[vy0 * cols + vx0]!;
    if (fx === 0 && fy === 0) return h00;
    const h10 = vHeight[vy0 * cols + vx1]!;
    const h01 = vHeight[vy1 * cols + vx0]!;
    const h11 = vHeight[vy1 * cols + vx1]!;
    const soft = (h00 + (h10 - h00) * fx) * (1 - fy) + (h01 + (h11 - h01) * fx) * fy;
    if (fx === 0 || fy === 0 || vx0 >= city.width || vy0 >= city.height) return soft;
    // Streets are two flat triangles: on a twisted slope the rounder ground would come up through the asphalt
    const cell = vy0 * city.width + vx0;
    return isRoad(city, cell) && !isBridge(city, cell) ? Math.min(soft, cellTriangleHeight([h00, h10, h11, h01], fx, fy)) : soft;
  };

  const edited = hasTerrainEdits(city);
  /** Reshaped ground between the corners of a street must not come up through the asphalt. */
  const underRoad = (sx: number, sy: number, h: number): number => {
    if (!edited || (sx % subDiv === 0 && sy % subDiv === 0)) return h;
    let low = h;
    for (let y = Math.max(0, Math.ceil(sy / subDiv) - 1); y <= sy / subDiv && y < city.height; y += 1) {
      for (let x = Math.max(0, Math.ceil(sx / subDiv) - 1); x <= sx / subDiv && x < city.width; x += 1) {
        const cell = y * city.width + x;
        if (!isRoad(city, cell) || isBridge(city, cell)) continue;
        const corner = (cx: number, cy: number): number => groundSubVertexHeight(city, cx * subDiv, cy * subDiv);
        low = Math.min(low, cellTriangleHeight([corner(x, y), corner(x + 1, y), corner(x + 1, y + 1), corner(x, y + 1)], sx / subDiv - x, sy / subDiv - y));
      }
    }
    return low;
  };

  const liveHAt = (sx: number, sy: number): number => {
    const csx = Math.max(0, Math.min(maxSx, sx));
    const csy = Math.max(0, Math.min(maxSy, sy));
    const bh = baseHAt(csx, csy);
    const d = subVertexDelta(city, csx, csy) + subVertexSnow(city, csx, csy);
    const shaped = d === 0 ? bh : Math.max(TERRAIN_HEIGHT_MIN, Math.min(TERRAIN_HEIGHT_MAX, bh + d));
    const baseH = underRoad(csx, csy, shaped);
    if (baseH > 0.35) {
      const wx = (csx / subDiv - city.width / 2) * CELL_SIZE;
      const wz = (csy / subDiv - city.height / 2) * CELL_SIZE;
      const lift = snowVisualLiftAt(city, wx, wz, sprays);
      if (lift > 0) return Math.min(TERRAIN_HEIGHT_MAX, baseH + lift);
    }
    return baseH;
  };

  const posAt = (tx: number, ty: number, ux: number, uy: number): [number, number] => {
    const i00 = ty * cols + tx;
    const i10 = ty * cols + (tx + 1);
    const i01 = (ty + 1) * cols + tx;
    const i11 = (ty + 1) * cols + (tx + 1);
    const px = (pointX[i00]! * (1 - ux) + pointX[i10]! * ux) * (1 - uy) + (pointX[i01]! * (1 - ux) + pointX[i11]! * ux) * uy;
    const pz = (pointZ[i00]! * (1 - ux) + pointZ[i10]! * ux) * (1 - uy) + (pointZ[i01]! * (1 - ux) + pointZ[i11]! * ux) * uy;
    return [px, pz];
  };

  const subNormal = (sx: number, sy: number): [number, number, number] => {
    const hx = liveHAt(sx + 1, sy) - liveHAt(sx - 1, sy);
    const hz = liveHAt(sx, sy + 1) - liveHAt(sx, sy - 1);
    const nx = -hx / CELL_SIZE;
    const nz = -hz / CELL_SIZE;
    const len = Math.hypot(nx, 1, nz);
    return [nx / len, 1 / len, nz / len];
  };

  const earthDeep = new THREE.Color(
    biome === "arid" ? 0x8a4d2a : biome === "alpine" ? 0x525860 : biome === "tropical" ? 0x8a5226 : biome === "archipelago" ? 0x945c2c : 0x9a5a28,
  );
  const sand = new THREE.Color(
    biome === "arid" ? 0xe8cea0 : biome === "alpine" ? 0xc2b89e : biome === "tropical" ? 0xf5e2b2 : biome === "archipelago" ? 0xf2e1b2 : 0xead6a0,
  );
  const sandDeep = new THREE.Color(
    biome === "arid" ? 0xb49668 : biome === "alpine" ? 0x8a826e : biome === "tropical" ? 0xc2ad7c : biome === "archipelago" ? 0xc0ab7c : 0xbca678,
  );
  const wetSand = new THREE.Color(biome === "arid" ? 0xc8a472 : 0xbfa674);
  const mossyBank = new THREE.Color(biome === "arid" ? 0x7ba84e : biome === "tropical" ? 0x4ca242 : 0x5ca04c);
  const cliffRock = new THREE.Color(
    biome === "arid" ? 0xc06a3c : biome === "alpine" ? 0x9a9b9c : biome === "tropical" ? 0x75705f : biome === "archipelago" ? 0xb8ad94 : 0x97907f,
  );
  /** Second rock colour: layers and shaded cracks. */
  const layerRock = new THREE.Color(
    biome === "arid" ? 0x96482a : biome === "alpine" ? 0x6b7078 : biome === "tropical" ? 0x4c4a42 : biome === "archipelago" ? 0x8c8270 : 0x6f6a5f,
  );
  const rockTmp = new THREE.Color();
  /** How much bare rock the last coloured point showed: rock gets sharp edges, meadows stay soft. */
  let bare = 0;
  /** How much snow it showed: snow has facets too, but one clean colour. */
  let white = 0;
  const alpineSlate = new THREE.Color(0x88929c);
  const highMeadow = new THREE.Color(biome === "tropical" ? 0x7fb866 : 0x8dbb78);
  const alpineSnow = new THREE.Color(0xfafdff);
  const thinSnow = new THREE.Color(0xe6f0fa);
  const alpineSnowShade = new THREE.Color(0xd6eaff);
  for (const c of [alpineSnow, thinSnow, alpineSnowShade]) c.multiply(snowBalance(biome));
  const snowTmp = SCRATCH_SNOW_TMP;
  const snowLine = snowLineOf(city.gen);
  const treeless = Math.min(60, snowLine);
  // High mountains keep snow only where it can lie: walls and ribs stay dark
  const shedFrom = hasRelief(city.gen) ? 0.6 : 0.8;
  const terracottaRidge = new THREE.Color(0xc47648);
  const grassTmp = SCRATCH_GRASS_TMP;
  const matTmp = SCRATCH_MAT_TMP;

  const colorAt = (sx: number, sy: number, out: THREE.Color): THREE.Color => {
    const vx = Math.max(0, Math.min(city.width, Math.round(sx / subDiv)));
    const vy = Math.max(0, Math.min(city.height, Math.round(sy / subDiv)));
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    let freshWaterNear = false;
    for (const [dx, dy] of [[-1, -1], [-1, 0], [0, -1], [0, 0]] as const) {
      const cx = vx + dx;
      const cy = vy + dy;
      if (!inBounds(city, cx, cy)) continue;
      const ci = cy * city.width + cx;
      if (isWater(city, ci)) {
        if (ocean[ci] === 0) freshWaterNear = true;
        continue;
      }
      grassTmp.set(palette[(cx + cy) & 1] ?? palette[0]);
      r += grassTmp.r;
      g += grassTmp.g;
      b += grassTmp.b;
      n += 1;
    }
    if (n === 0) out.copy(wetSand);
    else out.setRGB(r / n, g / n, b / n);

    const h = liveHAt(sx, sy);
    const hx = liveHAt(sx + 1, sy) - liveHAt(sx - 1, sy);
    const hz = liveHAt(sx, sy + 1) - liveHAt(sx, sy - 1);
    const slope = Math.hypot(hx, hz) / CELL_SIZE;
    const macroN = (terrainNoise(sx * 0.5, sy * 0.5, seed + 223, 0.065) - 0.5) * 2.0;
    const microN = (terrainNoise(sx * 0.5, sy * 0.5, seed + 641, 0.24) - 0.5) * 2.0;

    out.offsetHSL(
      macroN * 0.02 + microN * 0.008,
      0.015 + macroN * 0.04,
      Math.min(0.05, h * 0.016) + macroN * 0.03 + microN * 0.016,
    );

    // Higher ground turns into pale mountain meadow. (Used to get darker without limit: black on the tall hills.)
    if (biome !== "arid" && h > 2.6) out.lerp(highMeadow, smooth01((h - 2.6) / 7) * (0.6 + macroN * 0.3));

    if (freshWaterNear && h < 1.35) {
      out.lerp(mossyBank, (1 - Math.max(0, Math.min(1, h / 1.35))) * 0.42);
    }
    // Meadow and forest reach far up in the lowland, near the tree line even gentler slopes are bare
    const high = smooth01(h / (treeless * 0.85));
    white = 0;
    bare = h < 1.2 ? 0 : smooth01((slope - (0.6 - high * 0.3) - macroN * 0.14) / 0.3);
    if (bare > 0.01) {
      const layer = Math.sin(h * 1.55 + macroN * 3.2) * 0.5 + 0.5;
      rockTmp.copy(cliffRock).lerp(layerRock, Math.min(1, layer * layer * 0.7 + Math.max(0, microN) * 0.6));
      out.lerp(rockTmp, bare * 0.94);
    }
    if (biome === "arid" && h > 1.5) out.lerp(terracottaRidge, Math.min(0.54, (h - 1.5) * 0.18));
    const hdRock = h + (microN * 0.45 + macroN * 0.35) * 0.6;
    const rockStart = biome === "alpine" ? snowLine - 3.2 : snowLine - 2.6;
    if (hdRock > rockStart) {
      const rockT = Math.min(1, (hdRock - rockStart) / 1.9);
      out.lerp(alpineSlate, Math.min(0.5, rockT * rockT * 0.5) * (0.45 + 0.55 * smooth01((slope - 0.12) / 0.3)));
    }
    const sandMix = vSand[vy * cols + vx] ?? 0;
    if (sandMix > 0.01) {
      out.lerp(sand, freshWaterNear ? sandMix * 0.48 : sandMix);
      if (sandMix > 0.38 && h < 0.26) out.lerp(wetSand, Math.min(0.45, ((0.26 - h) / 0.26) * (sandMix - 0.3) * 0.7));
    }

    // 0.205: Live Dirt-Town material layer reveal (Gras -> Erde -> Sand -> Fels) & painted overrides
    const delta = subVertexDelta(city, sx, sy);
    const resolved = resolveSubVertexMaterial(city, sx, sy, delta, slope);
    if (resolved.mat !== 0 && resolved.weight > 0.01) {
      const shade = 0.92 + microN * 0.08;
      if (resolved.mat === 1) matTmp.copy(MAT_COLORS.grass);
      else if (resolved.mat === 2) matTmp.copy(MAT_COLORS.dirt).lerp(MAT_COLORS.dirtDark, Math.max(0, Math.min(0.45, -delta * 0.35)));
      else if (resolved.mat === 3) matTmp.copy(MAT_COLORS.sand);
      else matTmp.copy(MAT_COLORS.rock).lerp(MAT_COLORS.rockDark, Math.max(0, Math.min(0.4, slope * 1.4)));
      matTmp.multiplyScalar(shade);
      out.lerp(matTmp, resolved.weight);
    }

    // 0.210.1: Crisp noise-fractured mountain snow edge (no muddy gray-green band) + steep cliff rock exposure.
    const wx = (sx / subDiv - city.width / 2) * CELL_SIZE;
    const wz = (sy / subDiv - city.height / 2) * CELL_SIZE;
    const localSnow = localSnowDepthAt(city, wx, wz, h, sprays);
    const edgeNoise = macroN * 0.65 + microN * 0.35;
    const hdSnow = h + edgeNoise * 0.55;
    const naturalSnow = hdSnow >= snowLine && localSnow >= 12;
    const cannonSnow = !naturalSnow && localSnow >= 12 + edgeNoise * 4;
    if (naturalSnow || cannonSnow) {
      // Steep alpine cliffs shed snow so dark rock peeks through naturally
      // (a clear edge between snow and stone, with snow left lying on the ledges in between)
      const ledge = Math.sin(h * 0.85 + macroN * 3.4) * 0.1;
      const cliffShed = 1 - smooth01((slope - shedFrom - 0.14 + microN * 0.14 + ledge) / 0.12);
      if (cliffShed > 0.15) {
        const crispEdge = naturalSnow
          ? Math.min(1, 0.78 + ((hdSnow - snowLine) / 0.55) * 0.22)
          : Math.min(1, 0.62 + ((localSnow - 12) / 28) * 0.38);
        const depthFactor = Math.min(1, Math.max(0.72, localSnow / 60));
        // Fades in over the last half metre instead of ending in square steps
        const fringe = naturalSnow ? smooth01(0.12 + (hdSnow - snowLine) / 0.5) : 1;
        const snowWeight = Math.min(0.98, crispEdge * depthFactor * cliffShed * fringe);
        snowTmp.copy(thinSnow).lerp(alpineSnow, Math.min(1, localSnow / 85));
        // Issue #197: Give shadowed snow slopes a fresh cool-blue alpine sky bounce instead of muddy gray
        const sNorm = subNormal(sx, sy);
        const sunDot = sNorm[0] * 0.56 + sNorm[1] * 0.72 + sNorm[2] * 0.41;
        const shadeSide = Math.max(0, Math.min(1, (0.58 - sunDot) * 1.45));
        if (shadeSide > 0.01) {
          snowTmp.lerp(alpineSnowShade, shadeSide * 0.42);
        }
        out.lerp(snowTmp, snowWeight);
        white = snowWeight;
        bare = Math.max(bare * (1 - snowWeight * 0.4), 0.62 * smooth01((h - snowLine - 2) / 8));
      }
    }

    // Damp darkening at bottom of water pits
    if (h < TERRAIN_WATER_LEVEL + 0.08) {
      out.lerp(wetSand, Math.min(0.6, (TERRAIN_WATER_LEVEL + 0.08 - h) * 1.6));
    }
    return out;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const pitPositions: number[] = [];

  // Every ground point once: up to four squares share it
  const vw = (tx1 - tx0) * subDiv + 1;
  const total = vw * ((ty1 - ty0) * subDiv + 1);
  const ready = new Uint8Array(total);
  const at = new Float64Array(total * 11);
  const pointColor = new THREE.Color();
  /** Offset of a ground point in `at`: position 3, normal 3, colour 3, bare rock, snow. */
  const point = (gsx: number, gsy: number): number => {
    const k = (gsy - ty0 * subDiv) * vw + gsx - tx0 * subDiv;
    const o = k * 11;
    if (ready[k]) return o;
    ready[k] = 1;
    const normal = subNormal(gsx, gsy);
    colorAt(gsx, gsy, pointColor);
    let px = gsx / subDiv;
    let py = gsy / subDiv;
    let h = liveHAt(gsx, gsy);
    // Rock breaks irregularly: its points leave the square grid (and take the height of the slope there)
    const loose = h > 1.6 && gsx > 0 && gsy > 0 && gsx < maxSx && gsy < maxSy ? smooth01((bare - 0.25) / 0.5) * smooth01((0.95 - normal[1]) / 0.1) : 0;
    if (loose > 0.02 && !padAt(gsx, gsy)) {
      const before = baseHAt(gsx, gsy);
      px += (terrainNoise(gsx, gsy, seed + 1201, 1) - 0.5) * 0.62 * loose / subDiv;
      py += (terrainNoise(gsx, gsy, seed + 1409, 1) - 0.5) * 0.62 * loose / subDiv;
      h += baseHAt(px * subDiv, py * subDiv) - before;
    }
    const tx = Math.min(city.width - 1, Math.floor(px));
    const ty = Math.min(city.height - 1, Math.floor(py));
    const [wx, wz] = posAt(tx, ty, px - tx, py - ty);
    at[o] = wx;
    at[o + 1] = h;
    at[o + 2] = wz;
    at[o + 3] = normal[0];
    at[o + 4] = normal[1];
    at[o + 5] = normal[2];
    at[o + 6] = pointColor.r;
    at[o + 7] = pointColor.g;
    at[o + 8] = pointColor.b;
    at[o + 9] = bare;
    at[o + 10] = white;
    return o;
  };
  /** A road or house plot touches this point: it has to stay in place. */
  const padAt = (gsx: number, gsy: number): boolean => {
    for (let y = Math.ceil(gsy / subDiv) - 1; y <= gsy / subDiv; y += 1)
      for (let x = Math.ceil(gsx / subDiv) - 1; x <= gsx / subDiv; x += 1)
        if (inBounds(city, x, y) && cellFlattened(city, y * city.width + x)) return true;
    return false;
  };
  const groundTri = (a: number, b: number, c: number) => {
    for (const o of [a, b, c]) {
      positions.push(at[o]!, at[o + 1]!, at[o + 2]!);
      normals.push(at[o + 3]!, at[o + 4]!, at[o + 5]!);
      colors.push(at[o + 6]!, at[o + 7]!, at[o + 8]!);
    }
  };

  const pushTri = (
    ax: number, ay: number, az: number, ac: THREE.Color, an: [number, number, number],
    bx: number, by: number, bz: number, bc: THREE.Color, bn: [number, number, number],
    cx: number, cy: number, cz: number, cc: THREE.Color, cn: [number, number, number],
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normals.push(an[0], an[1], an[2], bn[0], bn[1], bn[2], cn[0], cn[1], cn[2]);
    colors.push(ac.r, ac.g, ac.b, bc.r, bc.g, bc.b, cc.r, cc.g, cc.b);
  };

  /** Rock: the triangle becomes one flat face (`sharp` 0–1) with its own slightly different tone. */
  const facet = (sharp: number, grain: number, a: number, b: number, c: number) => {
    const abx = at[b]! - at[a]!;
    const aby = at[b + 1]! - at[a + 1]!;
    const abz = at[b + 2]! - at[a + 2]!;
    const acx = at[c]! - at[a]!;
    const acy = at[c + 1]! - at[a + 1]!;
    const acz = at[c + 2]! - at[a + 2]!;
    let fx = aby * acz - abz * acy;
    let fy = abz * acx - abx * acz;
    let fz = abx * acy - aby * acx;
    const len = Math.hypot(fx, fy, fz) || 1;
    fx /= len;
    fy /= len;
    fz /= len;
    const soft = 1 - sharp;
    const mr = (at[a + 6]! + at[b + 6]! + at[c + 6]!) / 3;
    const mg = (at[a + 7]! + at[b + 7]! + at[c + 7]!) / 3;
    const mb = (at[a + 8]! + at[b + 8]! + at[c + 8]!) / 3;
    const tone = 1 + (terrainNoise(at[a]! + at[c]!, at[a + 2]! + at[b + 2]!, seed + 57, 0.37) - 0.5) * grain * sharp;
    for (const o of [a, b, c]) {
      positions.push(at[o]!, at[o + 1]!, at[o + 2]!);
      normals.push(at[o + 3]! * soft + fx * sharp, at[o + 4]! * soft + fy * sharp, at[o + 5]! * soft + fz * sharp);
      colors.push((at[o + 6]! * soft + mr * sharp) * tone, (at[o + 7]! * soft + mg * sharp) * tone, (at[o + 8]! * soft + mb * sharp) * tone);
    }
  };

  const topA = new THREE.Color();
  const topB = new THREE.Color();
  const lowA = new THREE.Color();
  const lowB = new THREE.Color();
  /** The bank from the edge of the land down under water, between two grid corners (land on the right-hand side). */
  const addSkirt = (vx0: number, vy0: number, vx1: number, vy1: number) => {
    const i0 = vy0 * cols + vx0;
    const i1 = vy1 * cols + vx1;
    const x0 = pointX[i0]!;
    const z0 = pointZ[i0]!;
    const x1 = pointX[i1]!;
    const z1 = pointZ[i1]!;
    let nx = z1 - z0;
    let nz = x0 - x1;
    const edge = Math.hypot(nx, nz) || 1;
    nx /= edge;
    nz /= edge;
    const p0 = point(vx0 * subDiv, vy0 * subDiv);
    const p1 = point(vx1 * subDiv, vy1 * subDiv);
    topA.setRGB(at[p0 + 6]!, at[p0 + 7]!, at[p0 + 8]!);
    topB.setRGB(at[p1 + 6]!, at[p1 + 7]!, at[p1 + 8]!);
    const y0 = at[p0 + 1]!;
    const y1 = at[p1 + 1]!;
    const deepY = -0.78;
    const foot = (i: number, y: number, from: THREE.Color, low: THREE.Color): [number, number, [number, number, number]] => {
      let ox = outX[i]!;
      let oz = outZ[i]!;
      if (ox * nx + oz * nz < 0.2) {
        ox = nx;
        oz = nz;
      }
      const sandy = Math.min(1, vSand[i]! * 1.6);
      const reach = 1.7 + sandy * 2 + Math.min(1.4, Math.max(0, y - 0.6) * 0.5);
      low.copy(earthDeep).lerp(sandDeep, sandy).lerp(from, 0.3);
      const up = reach / Math.max(0.4, y - deepY);
      const len = Math.hypot(1, up);
      return [ox * reach, oz * reach, [ox / len, up / len, oz / len]];
    };
    const [ax, az, an] = foot(i0, y0, topA, lowA);
    const [bx, bz, bn] = foot(i1, y1, topB, lowB);
    pushTri(x0, y0, z0, topA, an, x1 + bx, deepY, z1 + bz, lowB, bn, x0 + ax, deepY, z0 + az, lowA, an);
    pushTri(x0, y0, z0, topA, an, x1, y1, z1, topB, bn, x1 + bx, deepY, z1 + bz, lowB, bn);
  };

  const landAt = (x: number, y: number) => inBounds(city, x, y) && !isWater(city, y * city.width + x);

  for (let ty = ty0; ty < ty1; ty += 1) {
    for (let tx = tx0; tx < tx1; tx += 1) {
      const ci = ty * city.width + tx;
      if (isWater(city, ci)) continue;

      // 2x2 sub-quads per tile
      for (let sy = 0; sy < subDiv; sy += 1) {
        for (let sx = 0; sx < subDiv; sx += 1) {
          const gsx = tx * subDiv + sx;
          const gsy = ty * subDiv + sy;
          const p00 = point(gsx, gsy);
          const p10 = point(gsx + 1, gsy);
          const p11 = point(gsx + 1, gsy + 1);
          const p01 = point(gsx, gsy + 1);
          const edge = at[p00 + 9]! + at[p10 + 9]! + at[p11 + 9]! + at[p01 + 9]!;
          if (edge > 0.2) {
            const cold = at[p00 + 10]! + at[p10 + 10]! + at[p11 + 10]! + at[p01 + 10]!;
            const sharp = Math.min(1, edge / 2.4);
            const grain = 0.5 * (1 - Math.min(1, cold / 3.2) * 0.86);
            // Cracks run both ways, but under a street the way the street folds
            if (isRoad(city, ci) || terrainNoise(gsx, gsy, seed + 77, 1) < 0.5) {
              facet(sharp, grain, p00, p01, p11);
              facet(sharp, grain, p00, p11, p10);
            } else {
              facet(sharp, grain, p00, p01, p10);
              facet(sharp, grain, p10, p01, p11);
            }
          } else {
            groundTri(p00, p01, p11);
            groundTri(p00, p11, p10);
          }

          // If dug below water level, emit a water surface quad for the pit
          if (Math.min(at[p00 + 1]!, at[p10 + 1]!, at[p11 + 1]!, at[p01 + 1]!) < TERRAIN_WATER_LEVEL - 0.03) {
            const wy = TERRAIN_WATER_LEVEL;
            pitPositions.push(at[p00]!, wy, at[p00 + 2]!, at[p01]!, wy, at[p01 + 2]!, at[p11]!, wy, at[p11 + 2]!);
            pitPositions.push(at[p00]!, wy, at[p00 + 2]!, at[p11]!, wy, at[p11 + 2]!, at[p10]!, wy, at[p10 + 2]!);
          }
        }
      }

      // Banks on edges facing water
      if (!landAt(tx, ty - 1)) addSkirt(tx, ty, tx + 1, ty);
      if (!landAt(tx + 1, ty)) addSkirt(tx + 1, ty, tx + 1, ty + 1);
      if (!landAt(tx, ty + 1)) addSkirt(tx + 1, ty + 1, tx, ty + 1);
      if (!landAt(tx - 1, ty)) addSkirt(tx, ty + 1, tx, ty);
    }
  }

  let ground: THREE.BufferGeometry;
  const posAttr = reuseGround?.getAttribute("position") as THREE.BufferAttribute | undefined;
  const normAttr = reuseGround?.getAttribute("normal") as THREE.BufferAttribute | undefined;
  const colAttr = reuseGround?.getAttribute("color") as THREE.BufferAttribute | undefined;
  if (
    reuseGround &&
    posAttr &&
    normAttr &&
    colAttr &&
    posAttr.array.length === positions.length &&
    normAttr.array.length === normals.length &&
    colAttr.array.length === colors.length
  ) {
    (posAttr.array as Float32Array).set(positions);
    (normAttr.array as Float32Array).set(normals);
    (colAttr.array as Float32Array).set(colors);
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    reuseGround.computeBoundingSphere();
    reuseGround.boundingBox = null;
    ground = reuseGround;
  } else {
    ground = new THREE.BufferGeometry();
    ground.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    ground.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    ground.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    ground.computeBoundingSphere();
  }

  let waterPit: THREE.BufferGeometry | null = null;
  if (pitPositions.length > 0) {
    waterPit = new THREE.BufferGeometry();
    waterPit.setAttribute("position", new THREE.Float32BufferAttribute(pitPositions, 3));
    waterPit.computeVertexNormals();
    waterPit.computeBoundingSphere();
  }

  return { ground, waterPit };
}

/**
 * 0.205: Live 3D terrain brush ring preview that conforms to sculpted ground height.
 */
export class TerrainBrushPreview {
  readonly group = new THREE.Group();
  private readonly line: THREE.LineLoop;
  private readonly lineMat: THREE.LineBasicMaterial;
  private readonly segs = 40;
  private readonly positions: Float32Array;

  constructor() {
    this.positions = new Float32Array(this.segs * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xe6b43c, depthTest: false, transparent: true, opacity: 0.95 });
    this.line = new THREE.LineLoop(geo, this.lineMat);
    this.line.renderOrder = 30;
    this.group.add(this.line);
    this.group.visible = false;
  }

  update(city: CityState, wx: number, wz: number, radiusTiles: number, mode: TerrainBrushMode): void {
    const r = radiusTiles * CELL_SIZE;
    this.lineMat.color.setHex(BRUSH_COLORS[mode] ?? 0xe6b43c);
    for (let i = 0; i < this.segs; i += 1) {
      const a = (i / this.segs) * Math.PI * 2;
      const px = wx + Math.cos(a) * r;
      const pz = wz + Math.sin(a) * r;
      const py = sampleLiveTerrainHeight(city, px, pz) + 0.22;
      this.positions[i * 3] = px;
      this.positions[i * 3 + 1] = py;
      this.positions[i * 3 + 2] = pz;
    }
    (this.line.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.line.geometry.computeBoundingSphere();
    this.group.visible = true;
  }

  hide(): void {
    this.group.visible = false;
  }

  dispose(): void {
    this.line.geometry.dispose();
    this.lineMat.dispose();
  }
}
