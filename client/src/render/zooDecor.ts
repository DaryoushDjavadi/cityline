/**
 * Habitat dressing for the zoo: painted ground textures, instanced grass that sways in the wind
 * (vertex shader, no CPU per frame), bushes, flowers, stones, water with gentle waves, ice floes,
 * hay, varied wooden fences and soft blob shadows. Shared by the interior view (full set) and the
 * city layer (grass only). Everything is instanced: a few draw calls per habitat.
 */
import * as THREE from "three";
import { blobPositions } from "./facets.ts";
import { compose, type Part } from "./models.ts";
import { parkStyle } from "./modelStyle.ts";

export type DecorType = "savanne" | "wald" | "wasser" | "polar" | "wiese";

/** Deterministic tiny PRNG so a habitat always looks the same. */
export function rng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ wind shader

const windTime = { value: 0 };
/** Advance the shared wind clock (one uniform for every grass/water material). */
export function setWindTime(time: number): void {
  windTime.value = time;
}

/** MeshStandardMaterial whose vertices bend with height (y²) in a soft wind, per-instance phase. */
export function swayMaterial(strength = 1): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          float h = max(transformed.y, 0.0);
          #ifdef USE_INSTANCING
            vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          #else
            vec3 root = vec3(0.0);
          #endif
          float phase = root.x * 0.37 + root.z * 0.29;
          float gust = 0.6 + 0.4 * sin(uWind * 0.45 + root.x * 0.05);
          transformed.x += sin(uWind * 1.7 + phase) * ${(0.16 * strength).toFixed(3)} * h * h * gust;
          transformed.z += cos(uWind * 1.3 + phase * 1.4) * ${(0.1 * strength).toFixed(3)} * h * h * gust;
        }`,
      );
  };
  // Two-sided blades keep the up-facing normal on both sides (no black backfaces).
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n  normal = normalize(vNormal);");
  };
  material.customProgramCacheKey = () => `sway-${strength}`;
  return material;
}

/** A grass tuft: `blades` tapered blades fanned around the root, height 1, base dark → tip light. */
export function tuftGeometry(blades = 6, seed = 3): THREE.BufferGeometry {
  const random = rng(seed);
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < blades; i += 1) {
    const a = (i / blades) * Math.PI * 2 + random() * 0.6;
    const lean = 0.12 + random() * 0.22;
    const w = 0.06 + random() * 0.035;
    const h = 0.65 + random() * 0.35;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const px = -cz * w;
    const pz = cx * w;
    const ox = cx * 0.05;
    const oz = cz * 0.05;
    // two triangles: wide base, narrow tip that leans outward
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + cx * lean, h, oz + cz * lean);
    col.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.12, 1.12, 1.12);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  // Up-facing normals: tufts are lit like the ground, never black from behind.
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  return geometry;
}

const GRASS: Record<DecorType, { colors: number[]; height: [number, number]; density: number }> = {
  savanne: { colors: [0xd8c070, 0xcbb060, 0xbfa456, 0xa8a456, 0xe0cc84], height: [0.4, 0.78], density: 0.8 },
  wald: { colors: [0x6f9a44, 0x7fa84e, 0x628c3e, 0x8cb458], height: [0.3, 0.6], density: 1 },
  wasser: { colors: [0x8cb452, 0x7ca44a, 0x9cc05e], height: [0.3, 0.55], density: 0.75 },
  polar: { colors: [0xc0b894, 0xb0a888, 0xd0c8a8], height: [0.22, 0.4], density: 0.12 },
  wiese: { colors: [0x92bc56, 0xa2c864, 0x84ae4c, 0xb0d070], height: [0.26, 0.48], density: 1.05 },
};

export interface GrassSpot {
  x: number;
  z: number;
}

/** Instanced, wind-swayed grass for one rectangular area; `skip` keeps tufts out of pools etc. */
export function grassField(type: DecorType, opts: { half: number; count: number; seed: number; scale?: number; skip?: (x: number, z: number) => boolean }): THREE.InstancedMesh {
  const conf = GRASS[type];
  const count = Math.max(1, Math.round(opts.count * conf.density));
  const mesh = new THREE.InstancedMesh(tuftGeometry(7, opts.seed), swayMaterial(type === "savanne" ? 1.3 : 1), count);
  const random = rng(opts.seed * 7 + 11);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  const scale = opts.scale ?? 1;
  let n = 0;
  for (let tries = 0; n < count && tries < count * 6; tries += 1) {
    const x = (random() * 2 - 1) * opts.half;
    const z = (random() * 2 - 1) * opts.half;
    if (opts.skip?.(x, z)) continue;
    // patchy: clumps where a cheap noise is high
    const patch = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 2) * Math.cos(z * 0.8 - x * 0.3);
    if (random() > 0.35 + patch * 0.75) continue;
    const h = (conf.height[0] + random() * (conf.height[1] - conf.height[0])) * scale * (0.8 + patch * 0.4);
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, random() * Math.PI * 2);
    s.set(h * (0.8 + random() * 0.5), h, h * (0.8 + random() * 0.5));
    p.set(x, 0, z);
    mesh.setMatrixAt(n, m.compose(p, q, s));
    c.setHex(conf.colors[Math.floor(random() * conf.colors.length)]).multiplyScalar(0.9 + random() * 0.2);
    mesh.setColorAt(n, c);
    n += 1;
  }
  mesh.count = n;
  mesh.receiveShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ ground

/** Painted ground: base color, soft blotches and type details (sand, moss, leaves, snow shadows, hay). */
export function groundTexture(type: DecorType, size = 512): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = rng(type.length * 97 + type.charCodeAt(0));
  const base: Record<DecorType, string> = { savanne: "#e6c67c", wald: "#7f9a52", wasser: "#9fc06c", polar: "#f7f4ec", wiese: "#acd070" };
  ctx.fillStyle = base[type];
  ctx.fillRect(0, 0, size, size);
  const blob = (color: string, count: number, rMin: number, rMax: number, alpha: number) => {
    for (let i = 0; i < count; i += 1) {
      const x = random() * size;
      const y = random() * size;
      const r = rMin + random() * (rMax - rMin);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      // Fade to the same color at alpha 0 (fading to transparent black leaves grey rims).
      const hex = parseInt(color.slice(1), 16);
      const clear = `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},0)`;
      g.addColorStop(0, color);
      g.addColorStop(1, clear);
      ctx.globalAlpha = alpha * (0.6 + random() * 0.4);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.6 + random() * 0.6), random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  const dots = (colors: string[], count: number, r: number) => {
    for (let i = 0; i < count; i += 1) {
      ctx.fillStyle = colors[Math.floor(random() * colors.length)];
      ctx.globalAlpha = 0.55 + random() * 0.45;
      ctx.beginPath();
      ctx.ellipse(random() * size, random() * size, r * (0.6 + random()), r * (0.4 + random() * 0.6), random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  if (type === "savanne") {
    blob("#f2dca6", 9, 40, 95, 0.9); // sand patches
    blob("#d4aa5c", 26, 20, 60, 0.5);
    blob("#b8b060", 10, 20, 50, 0.35);
    dots(["#c09a5a", "#a88650", "#e6d6a6"], 500, 1.6);
  } else if (type === "wald") {
    blob("#688644", 26, 30, 80, 0.6); // moss shade
    blob("#a07c50", 10, 18, 45, 0.55); // earth
    blob("#94b05e", 18, 20, 60, 0.45);
    dots(["#a8642c", "#c08a3a", "#7a5a2a", "#b8782e", "#8a4a22"], 700, 2.4); // leaves
  } else if (type === "wasser") {
    blob("#8cb05a", 22, 25, 70, 0.55);
    blob("#c4cc8c", 10, 20, 50, 0.35);
    dots(["#80a650", "#b0cc78", "#d8d4b0"], 400, 1.6);
  } else if (type === "polar") {
    blob("#dbe6e4", 20, 30, 90, 0.5); // blue snow shadows
    blob("#ffffff", 18, 20, 70, 0.85);
    blob("#cfdfe0", 8, 15, 40, 0.35);
    dots(["#ffffff", "#dfe9f4"], 600, 1.4);
  } else {
    blob("#bcdc84", 22, 25, 70, 0.6);
    blob("#98be60", 16, 25, 60, 0.45);
    blob("#d8c070", 7, 14, 30, 0.6); // hay
    for (let i = 0; i < 320; i += 1) {
      ctx.strokeStyle = random() < 0.5 ? "#e0c878" : "#c8b060";
      ctx.globalAlpha = 0.5 + random() * 0.4;
      ctx.lineWidth = 1.4;
      const x = random() * size;
      const y = random() * size;
      const a = random() * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    dots(["#ffffff", "#ffe066", "#f4a6c8", "#b8a0f0"], 260, 1.8); // flowers in the turf
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Soft radial dark spot used as contact shadow / ambient occlusion under animals and objects. */
let blobTexture: THREE.CanvasTexture | null = null;
export function blobShadowMaterial(): THREE.MeshBasicMaterial {
  if (!blobTexture) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(30,24,12,0.55)");
    g.addColorStop(0.55, "rgba(30,24,12,0.28)");
    g.addColorStop(1, "rgba(30,24,12,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    blobTexture = new THREE.CanvasTexture(canvas);
  }
  return new THREE.MeshBasicMaterial({ map: blobTexture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
}

// ------------------------------------------------------------------ interior set

export interface InteriorDecor {
  group: THREE.Group;
  groundMap: THREE.CanvasTexture;
  dispose(): void;
}

interface Pool {
  x: number;
  z: number;
  w: number;
  d: number;
}

const FENCE_STYLE: Record<DecorType, { color: number; post: "log" | "plank" | "picket"; height: number; rails: number[]; r: number }> = {
  savanne: { color: 0xa9774a, post: "log", height: 1.5, rails: [0.55, 1.15], r: 0.14 },
  wald: { color: 0x8a5a3a, post: "log", height: 2.5, rails: [0.8, 1.6, 2.3], r: 0.17 },
  wasser: { color: 0xf6ebd9, post: "plank", height: 1.3, rails: [0.5, 1.05], r: 0.12 },
  polar: { color: 0xdfe4dc, post: "plank", height: 1.6, rails: [0.5, 1.0, 1.45], r: 0.13 },
  wiese: { color: 0xf6f1e6, post: "picket", height: 1.1, rails: [0.35, 0.8], r: 0.09 },
};

function fence(type: DecorType, edge: number, step: number, random: () => number): THREE.Object3D[] {
  const style = FENCE_STYLE[type];
  const picket = style.post === "picket";
  const spacing = picket ? step * 0.34 : step;
  const n = Math.round((edge * 2) / spacing);
  const geometry = style.post === "log" ? new THREE.CylinderGeometry(style.r * 0.9, style.r, 1, 7) : picket ? new THREE.BoxGeometry(0.16, 1, 0.06) : new THREE.BoxGeometry(style.r * 1.6, 1, style.r * 1.6);
  if (picket) {
    // pointed picket top
    const tip = new THREE.ConeGeometry(0.11, 0.16, 4).rotateY(Math.PI / 4).translate(0, 0.58, 0);
    tip.scale(1, 1, 0.4);
    const merged = mergeSimple([geometry, tip]);
    geometry.dispose();
    return fenceMeshes(merged, style, edge, n, random, picket);
  }
  return fenceMeshes(geometry, style, edge, n, random, picket);
}

function fenceMeshes(post: THREE.BufferGeometry, style: (typeof FENCE_STYLE)[DecorType], edge: number, n: number, random: () => number, picket: boolean): THREE.Object3D[] {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const posts = new THREE.InstancedMesh(post, material, 4 * (n + 1));
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 0.1), material, 4 * style.rails.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  let k = 0;
  for (let i = 0; i <= n; i += 1) {
    const t = -edge + (i * edge * 2) / n;
    for (const [x, z, side] of [[t, -edge, 0], [t, edge, 0], [-edge, t, 1], [edge, t, 1]] as const) {
      if (i === 0 && (z === edge || x === edge)) continue;
      const h = style.height * (picket ? 0.95 + random() * 0.1 : 0.92 + random() * 0.16);
      e.set((random() - 0.5) * 0.05, side ? Math.PI / 2 : 0, (random() - 0.5) * 0.05);
      q.setFromEuler(e);
      s.set(1, h, 1);
      p.set(x, h / 2, z);
      posts.setMatrixAt(k, m.compose(p, q, s));
      c.setHex(style.color).multiplyScalar(0.84 + random() * 0.24);
      posts.setColorAt(k, c);
      k += 1;
    }
  }
  posts.count = k;
  let r = 0;
  for (const y of style.rails) {
    for (const [x, z, w, rot] of [[0, -edge, edge * 2, 0], [0, edge, edge * 2, 0], [-edge, 0, edge * 2, 1], [edge, 0, edge * 2, 1]] as const) {
      q.setFromEuler(e.set(0, rot ? Math.PI / 2 : 0, (random() - 0.5) * 0.012));
      s.set(w, 1, 1);
      p.set(x, y + (random() - 0.5) * 0.05, z + (rot ? 0 : (z > 0 ? -1 : 1) * (picket ? 0.06 : 0.02)));
      rails.setMatrixAt(r, m.compose(p, q, s));
      c.setHex(style.color).multiplyScalar(0.8 + random() * 0.2);
      rails.setColorAt(r, c);
      r += 1;
    }
  }
  posts.castShadow = rails.castShadow = true;
  posts.receiveShadow = rails.receiveShadow = true;
  return [posts, rails];
}

/** Uneven ball with flat facets (bushes, snow mounds). */
function facetBall(): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(blobPositions(1, 1, 1, 7, 0.2), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Merge non-indexed copies of simple geometries (position+normal only). */
function mergeSimple(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let count = 0;
  for (const g of flat) count += g.getAttribute("position").count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of flat) {
    pos.set(g.getAttribute("position").array as Float32Array, o * 3);
    nor.set(g.getAttribute("normal").array as Float32Array, o * 3);
    o += g.getAttribute("position").count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}

function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, spots: { x: number; y: number; z: number; s: number; sy?: number; color: number; ry?: number }[], shadows = true): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, spots.length));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  spots.forEach((spot, i) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, spot.ry ?? 0);
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(spot.x, spot.y, spot.z), q, new THREE.Vector3(spot.s, spot.sy ?? spot.s, spot.s)));
    mesh.setColorAt(i, c.setHex(spot.color));
  });
  mesh.count = spots.length;
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  return mesh;
}

/** Water surface with slow vertex waves and a slightly darker basin + pebble rim. */
function waterSet(type: DecorType, pool: Pool, random: () => number, low: boolean): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  const shore = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 0.04, 28).scale(pool.w / 2 + 0.7, 1, pool.d / 2 + 0.6),
    new THREE.MeshStandardMaterial({ color: type === "polar" ? 0xeef0ea : 0xe8d09a, roughness: 1 }),
  );
  shore.position.set(pool.x, 0.012, pool.z);
  shore.receiveShadow = true;
  out.push(shore);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.05, 28).scale(pool.w / 2, 1, pool.d / 2), new THREE.MeshStandardMaterial({ color: type === "polar" ? 0x23808c : 0x2a8a90, roughness: 0.6 }));
  basin.position.set(pool.x, 0.03, pool.z);
  out.push(basin);
  // Elliptic, radially subdivided disc (so the waves have vertices to move).
  const surface = new THREE.RingGeometry(0.001, 0.5, low ? 16 : 40, low ? 3 : 8).rotateX(-Math.PI / 2);
  const material = waterSurfaceMaterial(type === "polar" ? 0x5aa6d6 : 0x4cb8d8);
  const water = new THREE.Mesh(surface, material);
  water.scale.set(pool.w * 0.97, 1, pool.d * 0.97);
  water.position.set(pool.x, 0.1, pool.z);
  out.push(water);
  // pebbles around the rim
  const pebbles: Parameters<typeof scatter>[2] = [];
  const ring = low ? 22 : 46;
  for (let i = 0; i < ring; i += 1) {
    const a = (i / ring) * Math.PI * 2 + random() * 0.1;
    const rx = pool.w / 2 + 0.15 + random() * 0.4;
    const rz = pool.d / 2 + 0.15 + random() * 0.35;
    pebbles.push({ x: pool.x + Math.cos(a) * rx, y: 0.04, z: pool.z + Math.sin(a) * rz, s: 0.12 + random() * 0.16, sy: 0.08 + random() * 0.08, color: type === "polar" ? 0xa8b4c2 : [0xb8ae9c, 0xa09684, 0xcfc4ae][i % 3], ry: random() * 6 });
  }
  out.push(scatter(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), pebbles));
  if (type === "polar") {
    // ice floes
    const floes: Parameters<typeof scatter>[2] = [];
    for (let i = 0; i < 4; i += 1) floes.push({ x: pool.x + (random() - 0.5) * pool.w * 0.6, y: 0.13, z: pool.z + (random() - 0.5) * pool.d * 0.55, s: 0.45 + random() * 0.45, sy: 0.12, color: i % 2 ? 0xf4f8fc : 0xdceaf6, ry: random() * 6 });
    out.push(scatter(new THREE.CylinderGeometry(1, 0.85, 1, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, flatShading: true }), floes));
  } else {
    // reeds and lily pads
    const pads: Parameters<typeof scatter>[2] = [];
    for (let i = 0; i < 5; i += 1) pads.push({ x: pool.x + (random() - 0.5) * pool.w * 0.7, y: 0.13, z: pool.z + (random() - 0.5) * pool.d * 0.6, s: 0.22 + random() * 0.12, sy: 0.02, color: 0x5a9a48, ry: random() * 6 });
    out.push(scatter(new THREE.CylinderGeometry(1, 1, 1, 9, 1, false, 0, Math.PI * 1.75), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), pads, false));
  }
  return out;
}

/** Transparent water with slow vertex waves (shared wind clock). */
export function waterSurfaceMaterial(color: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.85 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        transformed.y += sin(position.x * 18.0 + uWind * 1.6) * 0.012 + cos(position.z * 15.0 - uWind * 1.2) * 0.012;`,
      )
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        objectNormal = normalize(vec3(-cos(position.x * 18.0 + uWind * 1.6) * 0.1, 1.0, sin(position.z * 15.0 - uWind * 1.2) * 0.1));`);
  };
  material.customProgramCacheKey = () => "zoo-water";
  return material;
}

/**
 * Große Blickfänge je Gehege-Art (Einheiten der Innenansicht). Sie stehen am Rand, damit Tiere und
 * die Einrichtung der Spieler in der Mitte Platz haben. Wasser und Polar lassen das Becken hinten rechts frei.
 */
export function landmarkParts(type: DecorType, half: number): Part[] {
  const parts: Part[] = [];
  const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rx = 0, rz = 0, ry = 0): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, rx, ry, rz });
  const ball = (x: number, y: number, z: number, rx: number, ry: number, color: number): Part => ({ shape: "sphere", x, y, z, sx: rx, sy: ry, sz: rx, color });
  const cone = (x: number, y: number, z: number, r: number, h: number, color: number): Part => ({ shape: "cone", x, y, z, sx: r, sy: h, sz: r, color });
  const block = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0, rz = 0, rx = 0): Part => ({ shape: "box", x, y, z, sx, sy, sz, color, rx, ry, rz });
  const stone = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): Part => ({ shape: "blob", x, y, z, sx, sy, sz, color });
  const boulders = (x: number, z: number, s: number, low: number, top: number) => {
    parts.push(stone(x, 0.5 * s, z, 1.12 * s, 0.82 * s, 0.98 * s, low), stone(x + 1.1 * s, 0.28 * s, z + 0.6 * s, 0.66 * s, 0.5 * s, 0.6 * s, low));
    parts.push(stone(x - 0.2 * s, 1.24 * s, z - 0.1 * s, 0.66 * s, 0.5 * s, 0.6 * s, top), stone(x - 1.0 * s, 0.2 * s, z + 0.8 * s, 0.44 * s, 0.36 * s, 0.42 * s, top));
  };
  const acaciaAt = (x: number, z: number, s: number) => {
    parts.push(cyl(x, 1.4 * s, z, 0.17 * s, 2.8 * s, 0x6e5238, 0, 0.12), cyl(x - 0.45 * s, 2.3 * s, z, 0.09 * s, 1.3 * s, 0x6e5238, 0, 0.75));
    for (const [dx, y, dz, r] of [[0.15, 2.95, 0, 1.6], [-0.1, 3.25, 0.15, 1.1], [-0.95, 2.85, -0.1, 0.75]] as const) parts.push(cyl(x + dx * s, y * s, z + dz * s, r * s, 0.3 * s, y > 3 ? 0x9cb65c : 0x86a24e));
  };
  const pine = (x: number, z: number, s: number, color: number) => {
    parts.push(cyl(x, 0.5 * s, z, 0.2 * s, 1.0 * s, 0x6a4a30));
    for (const [y, r] of [[1.5, 1.3], [2.3, 1.0], [3.05, 0.7]] as const) parts.push({ shape: "tier", x, y: y * s, z, sx: r * s, sy: 1.5 * s, sz: r * s, color, ry: y });
  };
  const back = -half + 1.9;
  const right = half - 1.9;
  const left = -half + 1.5;

  if (type === "savanne") {
    boulders(right - 0.3, back + 0.2, 1.5, 0xc69e70, 0xdcb884);
    parts.push(stone(right - 0.6, 2.3, back + 0.1, 1.3, 0.26, 0.95, 0xe6cb98));
    acaciaAt(left, 1.2, 1.15);
    acaciaAt(2.0, back - 0.4, 0.85);
    // Termitenhügel und bleiche Äste
    for (const [x, z, s] of [[right + 0.3, 1.4, 1], [right - 0.2, 2.2, 0.6]] as const) parts.push(cone(x, 0.8 * s, z, 0.55 * s, 1.6 * s, 0xb8865a), cone(x + 0.3 * s, 0.45 * s, z + 0.2, 0.34 * s, 0.9 * s, 0xc29060));
    parts.push(cyl(-2.2, 0.3, half - 1.6, 0.2, 2.4, 0xc8b496, 0, Math.PI / 2, 0.35), cyl(-1.6, 0.6, half - 1.7, 0.09, 1.1, 0xc8b496, 0.3, -0.7));
  } else if (type === "wald") {
    pine(right + 0.2, back - 0.2, 1.5, 0x3f7a42);
    pine(right - 1.9, back - 0.6, 1.05, 0x4f8a48);
    pine(left - 0.3, 1.6, 1.25, 0x356e3e);
    pine(left, -0.8, 0.85, 0x4a8444);
    // Klettergerüst aus Stämmen mit Plattform und Seilreifen
    for (const [x, z, h] of [[0.2, back, 2.6], [2.2, back + 0.1, 1.9], [1.1, back + 1.3, 1.3]] as const) parts.push(cyl(x, h / 2, z, 0.2, h, 0x7a5638), cyl(x, h + 0.03, z, 0.18, 0.06, 0xc8a878));
    parts.push(block(1.2, 1.85, back + 0.05, 2.5, 0.16, 0.9, 0x9a7048), cyl(1.6, 0.9, back + 0.8, 0.14, 2.0, 0x8a6040, 0.75), cyl(1.2, 2.45, back, 0.11, 2.4, 0x8a6040, 0, Math.PI / 2 - 0.3));
    parts.push(cyl(0.6, 1.5, back + 0.4, 0.03, 1.1, 0x4a4038), cyl(0.6, 0.95, back + 0.4, 0.3, 0.16, 0x2e2a28));
    boulders(right, 1.8, 0.8, 0xb0a494, 0x7fa650);
    for (const [x, z] of [[-3.0, half - 1.3], [-2.6, half - 1.0], [3.4, back + 0.4]] as const) parts.push(cyl(x, 0.16, z, 0.08, 0.32, 0xf4ecd8), ball(x, 0.36, z, 0.22, 0.13, 0xc84a3a));
  } else if (type === "wasser") {
    // Wasserfall-Felsen neben dem Becken
    boulders(-0.4, back - 0.3, 1.25, 0xb0a494, 0xc9bfb0);
    parts.push(block(0.55, 1.05, back - 0.15, 0.14, 1.9, 0.8, 0x8fd4ee, 0, -0.28), block(1.0, 0.14, back - 0.05, 0.8, 0.16, 1.1, 0xeaf8fc, 0.3));
    // Holzsteg bis ans Becken
    for (let k = 0; k < 7; k += 1) parts.push(block(2.4 + k * 0.04, 0.34, -1.0 - k * 0.42, 1.7, 0.1, 0.36, k % 2 ? 0x9a7650 : 0x8a6844));
    for (const [x, z] of [[1.55, -1.0], [3.35, -1.0], [1.75, -3.5], [3.55, -3.5]] as const) parts.push(cyl(x, 0.45, z, 0.11, 0.9, 0x6a4a30));
    for (const [x, z] of [[5.4, -5.0], [6.4, -6.6], [3.6, -6.9]] as const) parts.push(cyl(x, 0.17, z, 0.46, 0.04, 0x5c9a48), ball(x + 0.12, 0.27, z, 0.15, 0.11, 0xf4a8c0));
    for (let k = 0; k < 8; k += 1) {
      const x = left + (k % 3) * 0.4;
      const z = 2.2 + k * 0.28;
      parts.push(cyl(x, 0.75, z, 0.04, 1.5, 0x6e9a40), cyl(x, 1.52, z, 0.1, 0.42, 0x6a4a30));
    }
  } else if (type === "polar") {
    // Eisberg mit Höhle links, Spitzen vorn
    parts.push(stone(left + 0.3, 0.95, 0.4, 1.7, 1.5, 2.0, 0xd6e6e6), stone(left + 0.1, 2.3, 0.1, 1.15, 0.8, 1.3, 0xeaf2ee), stone(left, 3.05, -0.1, 0.55, 0.6, 0.6, 0xfdfaf4));
    parts.push(block(left + 1.78, 0.6, 0.5, 0.3, 1.2, 1.2, 0x4f7f8c, 0.15), block(left + 1.95, 1.32, 0.5, 0.35, 0.22, 1.55, 0xf4fbff, 0.15));
    for (const [x, z, h] of [[left, 3.2, 2.1], [left + 0.8, 3.8, 1.3], [-0.6, back - 0.3, 2.4], [0.2, back + 0.1, 1.5]] as const) parts.push(cone(x, h / 2, z, 0.5, h, 0xb8dcdc));
    for (const [x, z, sx] of [[-2.8, half - 1.5, 1.8], [2.6, half - 1.2, 1.2]] as const) parts.push(ball(x, 0.1, z, sx, 0.45, 0xf8fcff));
  } else {
    // Scheune mit Kreuztor, Kletterrampe und Strohballen
    const bx = right - 0.4;
    const bz = back;
    parts.push(block(bx, 1.05, bz, 3.0, 2.1, 2.2, 0xc84a3a));
    for (const side of [-1, 1]) parts.push(block(bx, 2.55, bz + side * 0.65, 3.3, 0.16, 1.55, 0x7a4632, 0, 0, side * 0.55));
    parts.push(block(bx, 2.45, bz, 2.96, 0.7, 0.9, 0xc84a3a), block(bx, 0.75, bz + 1.12, 1.2, 1.5, 0.06, 0xf4efe4));
    for (const tilt of [-0.66, 0.66]) parts.push(block(bx, 0.75, bz + 1.16, 0.12, 1.85, 0.04, 0xc84a3a, 0, tilt));
    parts.push(block(left + 0.8, 1.0, 0.6, 1.8, 0.16, 1.6, 0xa07c50), block(left + 2.4, 0.55, 0.6, 1.8, 0.12, 0.8, 0xb08c5c, 0, -0.55));
    for (const dx of [0.1, 1.5]) for (const dz of [0, 1.2]) parts.push(cyl(left + dx, 0.5, dz, 0.11, 1.0, 0x7a5638));
    for (const [x, y, z] of [[1.6, 0.4, back], [2.5, 0.4, back + 0.2], [2.0, 1.1, back + 0.1]] as const) parts.push(block(x, y, z, 0.85, 0.7, 0.65, 0xe4c464, 0.15), block(x, y, z, 0.1, 0.72, 0.67, 0xb08c3c, 0.15));
  }
  return parts;
}

/**
 * Full interior dressing for a habitat of `half` size (items live on a grid inside),
 * `pool` = water area for water/polar habitats.
 */
export function buildInteriorDecor(type: DecorType, opts: { half: number; edge: number; step: number; pool: Pool | null; low: boolean }): InteriorDecor {
  const group = new THREE.Group();
  const random = rng(type.charCodeAt(0) * 131 + type.length);
  const { half, pool, low } = opts;
  const inPool = (x: number, z: number, margin = 0.6) => !!pool && Math.abs(x - pool.x) < pool.w / 2 + margin && Math.abs(z - pool.z) < pool.d / 2 + margin;
  group.add(...fence(type, opts.edge, opts.step, random));
  const landmarks = new THREE.Mesh(compose(parkStyle(landmarkParts(type, half))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, flatShading: true }));
  landmarks.castShadow = true;
  landmarks.receiveShadow = true;
  group.add(landmarks);
  // 0.151: Clean stone/timber enclosure curb, corner anchor pillars, shade shelter, watering trough & feed rack.
  {
    const curbColor = type === "polar" ? 0xe2e6e0 : type === "savanne" ? 0xd8b882 : type === "wald" ? 0x9a6f48 : 0xe4d8c4;
    const curbMat = new THREE.MeshStandardMaterial({ color: curbColor, roughness: 0.92 });
    const e = opts.edge;
    for (const [x, z, w, d] of [
      [0, -e, e * 2 + 0.36, 0.32],
      [0, e, e * 2 + 0.36, 0.32],
      [-e, 0, 0.32, e * 2 + 0.36],
      [e, 0, 0.32, e * 2 + 0.36],
    ] as const) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), curbMat);
      curb.position.set(x, 0.08, z);
      curb.receiveShadow = true;
      group.add(curb);
    }
    const pillarMat = new THREE.MeshStandardMaterial({ color: type === "polar" ? 0xc9d4d0 : 0xd9c3a2, roughness: 0.88 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd9482c, roughness: 0.75 });
    const ph = FENCE_STYLE[type].height + 0.24;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, ph, 0.46), pillarMat);
        pillar.position.set(sx * e, ph / 2, sz * e);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), capMat);
        cap.position.set(sx * e, ph + 0.06, sz * e);
        group.add(pillar, cap);
      }
    }
  }
  // Small timber shade shelter (Schatten-Unterstand) in back-left corner, safely clear of pools
  {
    const sx = -half + 2.85;
    const sz = -half + 2.55;
    if (!inPool(sx, sz, 1.5)) {
      const postMat = new THREE.MeshStandardMaterial({ color: type === "polar" ? 0x5b4c58 : 0x8a5a3a, roughness: 0.9 });
      const roofColor = type === "savanne" ? 0xf0b548 : type === "wald" ? 0x5b4c58 : type === "polar" ? 0xfaf6ee : type === "wasser" ? 0x2f9c9c : 0xe8652d;
      const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.86 });
      const floorMat = new THREE.MeshStandardMaterial({ color: type === "polar" ? 0xe6e8e0 : 0xdcc8a4, roughness: 0.95 });
      const basePad = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 2.2), floorMat);
      basePad.position.set(sx, 0.05, sz);
      basePad.receiveShadow = true;
      group.add(basePad);
      for (const dx of [-1.1, 1.1]) {
        for (const dz of [-0.85, 0.85]) {
          const h = dz < 0 ? 2.15 : 1.85;
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, h, 6), postMat);
          post.position.set(sx + dx, h / 2, sz + dz);
          post.castShadow = true;
          group.add(post);
        }
      }
      // Back windbreak wall + slanted shelter roof
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.45, 0.14), postMat);
      backWall.position.set(sx, 0.82, sz - 0.88);
      backWall.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 2.55), roofMat);
      roof.position.set(sx, 2.08, sz);
      roof.rotation.x = 0.16;
      roof.castShadow = true;
      roof.receiveShadow = true;
      group.add(backWall, roof);
    }
  }
  // Watering trough (Tränke) near drinking corner (+0.58, -0.58)
  {
    const wx = half * 0.56;
    const wz = -half * 0.56;
    if (!inPool(wx, wz, 0.9)) {
      const troughMat = new THREE.MeshStandardMaterial({ color: 0xc9bfb4, roughness: 0.9 });
      const waterMat = new THREE.MeshStandardMaterial({ color: 0x4bb6c0, roughness: 0.25 });
      const rim = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, 0.92), troughMat);
      rim.position.set(wx, 0.21, wz);
      rim.castShadow = true;
      rim.receiveShadow = true;
      const fill = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.68), waterMat);
      fill.position.set(wx, 0.39, wz);
      group.add(rim, fill);
    }
  }
  // Feed/hay trough (Futtertrog) near feeding corner (-0.58, +0.58) + decorative boulder cluster
  {
    const fx = -half * 0.42;
    const fz = half * 0.46;
    if (!inPool(fx, fz, 0.9)) {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a5f3a, roughness: 0.92 });
      const hayMat = new THREE.MeshStandardMaterial({ color: type === "polar" ? 0x7fb8bc : 0xf0c75c, roughness: 0.95 });
      const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.92), woodMat);
      boxMesh.position.set(fx, 0.24, fz);
      boxMesh.castShadow = true;
      const hay = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 0.72), hayMat);
      hay.position.set(fx, 0.48, fz);
      hay.castShadow = true;
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), hayMat);
      mound.position.set(fx, 0.62, fz);
      mound.scale.set(1.3, 0.55, 0.75);
      group.add(boxMesh, hay, mound);
    }
    // Natural layered boulder cluster near front-right corner
    const rx = half - 1.75;
    const rz = half - 1.55;
    if (!inPool(rx, rz, 0.8)) {
      const rockCol = type === "polar" ? 0xc6d4d2 : type === "savanne" ? 0xcfa676 : 0xb0a494;
      const rockMat = new THREE.MeshStandardMaterial({ color: rockCol, roughness: 0.94, flatShading: true });
      for (const [dx, dz, s, sy] of [[0, 0, 0.72, 0.58], [0.68, 0.22, 0.46, 0.36], [-0.52, 0.38, 0.38, 0.32]] as const) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), rockMat);
        rock.position.set(rx + dx, sy * 0.65, rz + dz);
        rock.scale.set(s, sy, s * 0.9);
        rock.rotation.y = dx * 2.1 + dz;
        rock.castShadow = true;
        rock.receiveShadow = true;
        group.add(rock);
      }
    }
  }
  if (pool) group.add(...waterSet(type, pool, random, low));
  // grass
  const grassCount = low ? 260 : 800;
  group.add(grassField(type, { half: half - 0.1, count: grassCount, seed: 5 + type.length, skip: (x, z) => inPool(x, z, 0.3) }));
  if (type === "wasser" && pool) {
    // reeds on the shore
    const reeds = grassField("wald", { half: half, count: low ? 40 : 110, seed: 77, scale: 2.4, skip: (x, z) => !inPool(x, z, 1.1) || inPool(x, z, 0.35) });
    group.add(reeds);
  }
  const edgeSpot = (band = 1.3) => {
    const side = Math.floor(random() * 4);
    const t = (random() * 2 - 1) * (half - 0.4);
    const d = half - 0.3 - random() * band;
    return side === 0 ? { x: t, z: -d } : side === 1 ? { x: t, z: d } : side === 2 ? { x: -d, z: t } : { x: d, z: t };
  };
  // bushes along the fence
  const bushColors: Record<DecorType, number[]> = { savanne: [0xa8ac54, 0xb8b660, 0x98a04a], wald: [0x5c8a3e, 0x6c9a46, 0x507c38], wasser: [0x6f9e48, 0x80ae52], polar: [0xfaf6ee, 0xeef0ea], wiese: [0x7cac4a, 0x90be58] };
  const bushCount: Record<DecorType, number> = { savanne: 7, wald: 20, wasser: 10, polar: 8, wiese: 9 };
  const bushes: Parameters<typeof scatter>[2] = [];
  for (let i = 0; i < bushCount[type]; i += 1) {
    const at = edgeSpot();
    if (inPool(at.x, at.z, 0.4)) continue;
    const s = (type === "wald" ? 0.7 : 0.5) + random() * 0.45;
    const colors = bushColors[type];
    // polar "bushes" are snow mounds
    bushes.push({ x: at.x, y: s * (type === "polar" ? 0.05 : 0.45), z: at.z, s, sy: s * (type === "polar" ? 0.45 : 0.8), color: colors[i % colors.length], ry: random() * 6 });
    if (type !== "polar" && random() < 0.6) bushes.push({ x: at.x + (random() - 0.5) * s, y: s * 0.35, z: at.z + (random() - 0.5) * s, s: s * 0.7, sy: s * 0.6, color: colors[(i + 1) % colors.length], ry: random() * 6 });
  }
  if (bushes.length) group.add(scatter(facetBall(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), bushes));
  // flowers
  const flowerCount: Record<DecorType, number> = { savanne: 14, wald: 26, wasser: 22, polar: 0, wiese: 70 };
  const flowerColors: Record<DecorType, number[]> = { savanne: [0xf4d040, 0xe8a030], wald: [0xffffff, 0x9ab4f0, 0xf4e070], wasser: [0xffffff, 0xf4d040, 0xc8a0f0], polar: [], wiese: [0xffffff, 0xffe066, 0xf49ac0, 0xb8a0f0, 0xff8a6a] };
  const flowers: Parameters<typeof scatter>[2] = [];
  for (let i = 0; i < (low ? Math.round(flowerCount[type] / 2) : flowerCount[type]); i += 1) {
    const x = (random() * 2 - 1) * (half - 0.4);
    const z = (random() * 2 - 1) * (half - 0.4);
    if (inPool(x, z)) continue;
    const colors = flowerColors[type];
    flowers.push({ x, y: 0.28 + random() * 0.12, z, s: 0.07 + random() * 0.04, sy: 0.05, color: colors[i % colors.length], ry: random() * 6 });
  }
  if (flowers.length) group.add(scatter(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0x222018 }), flowers, false));
  // stones
  const stoneCount: Record<DecorType, number> = { savanne: 22, wald: 16, wasser: 8, polar: 14, wiese: 8 };
  const stones: Parameters<typeof scatter>[2] = [];
  for (let i = 0; i < stoneCount[type]; i += 1) {
    const x = (random() * 2 - 1) * (half - 0.3);
    const z = (random() * 2 - 1) * (half - 0.3);
    if (inPool(x, z)) continue;
    const s = 0.08 + random() * 0.14;
    stones.push({ x, y: s * 0.3, z, s, sy: s * 0.6, color: type === "polar" ? 0xc2ccc8 : type === "savanne" ? [0xd2b080, 0xb89a70][i % 2] : [0xbcb0a0, 0xa89a8a][i % 2], ry: random() * 6 });
  }
  group.add(scatter(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), stones));
  // type extras
  if (type === "wiese") {
    const bales: Parameters<typeof scatter>[2] = [];
    for (const [x, z] of [[-half + 1.1, half - 1.2], [-half + 2.3, half - 0.9]]) bales.push({ x, y: 0.42, z, s: 0.55, sy: 0.85, color: 0xe2c66a, ry: random() });
    const bale = new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2);
    group.add(scatter(bale, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), bales));
  }
  if (type === "savanne") {
    // a dry log and a termite mound
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.2, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 }));
    log.position.set(half - 1.6, 0.22, half - 1.0);
    log.rotation.y = 0.5;
    const mound = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.4, 7), new THREE.MeshStandardMaterial({ color: 0xb8865a, roughness: 1, flatShading: true }));
    mound.position.set(-half + 1.0, 0.7, -half + 1.2);
    log.castShadow = mound.castShadow = true;
    group.add(log, mound);
  }
  if (type === "wald") {
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.45, 9), new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 1 }));
    stump.position.set(half - 1.3, 0.22, half - 1.4);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 9), new THREE.MeshStandardMaterial({ color: 0xd8b886, roughness: 1 }));
    top.position.set(half - 1.3, 0.46, half - 1.4);
    stump.castShadow = true;
    group.add(stump, top);
  }
  const groundMap = groundTexture(type, low ? 256 : 512);
  return {
    group,
    groundMap,
    dispose() {
      group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((m) => m.dispose());
        else material?.dispose();
      });
      groundMap.dispose();
    },
  };
}
