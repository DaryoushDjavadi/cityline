/**
 * 0.139 Tauchen: the underwater world beside a research boat.
 *
 * Its own THREE.Scene (the city is not drawn while diving). One underwater shader for every solid
 * thing (light from above, caustics on up-facing surfaces, red-first depth absorption and a
 * direction-dependent fog: bright turquoise up, deep blue down), so rocks, corals, fish and the
 * wreck all sit in the same water. Additive light shafts, drifting particles and the surface seen
 * from below (Snell's window) do the rest. No post-processing, no shadows, ~25 draw calls: an
 * iPhone 11 keeps up.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { DiverFigure } from "./diverFigure.ts";
import { DiveSurf, SURF_CEILING_CUT, makeSurfCeilingUniforms } from "./diveSurf.ts";
import { PointPool, type SurfWaveSim } from "./surfWaves.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  CELL_SIZE,
  DIVE_RADIUS,
  MONSTER_PHASES,
  HARPOONS,
  type Harpoon,
  SEA_SPECIES,
  type DiveMessage,
  type MonsterPhase,
  findSurfSpots,
  reefAt,
  surfLocalToWorld,
  type SurfBreakSpot,
  depthFor,
  seaSpots,
  speciesById,
  type CityState,
  type ResearchBoat,
  type Species,
  type TreasureSpot,
} from "../../../shared/src/index.ts";

// ------------------------------------------------------------------ small helpers

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number): number {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.03 + 17, y * 2.03 - 9) * 0.3 + vnoise(x * 4.1 - 31, y * 4.1 + 5) * 0.15;
}

const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Non-indexed copy with a flat vertex colour (for merging into one draw call). */
export function part(geometry: THREE.BufferGeometry, color: number | THREE.Color, jitter = 0, seed = 1): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute("uv");
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const c = color instanceof THREE.Color ? color : new THREE.Color(color);
  const count = g.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const rand = mulberry(seed);
  for (let i = 0; i < count; i += 3) {
    const k = 1 + (rand() - 0.5) * jitter;
    for (let v = 0; v < 3 && i + v < count; v += 1) {
      colors[(i + v) * 3] = c.r * k;
      colors[(i + v) * 3 + 1] = c.g * k;
      colors[(i + v) * 3 + 2] = c.b * k;
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

export function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error("merge failed");
  return g;
}

// ------------------------------------------------------------------ caustics texture

let causticTex: THREE.DataTexture | null = null;

/** Tileable Worley-edge web, built once (~30 ms). */
export function caustics(): THREE.DataTexture {
  if (causticTex) return causticTex;
  const size = 256;
  const rand = mulberry(1337);
  const pts: number[] = [];
  for (let k = 0; k < 14; k += 1) pts.push(rand(), rand());
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      let f1 = 9;
      let f2 = 9;
      for (let k = 0; k < pts.length; k += 2) {
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            const dx = pts[k]! + ox - u;
            const dy = pts[k + 1]! + oy - v;
            const d = dx * dx + dy * dy;
            if (d < f1) {
              f2 = f1;
              f1 = d;
            } else if (d < f2) f2 = d;
          }
        }
      }
      const edge = Math.sqrt(f2) - Math.sqrt(f1);
      const line = Math.pow(1 - sat(edge / 0.075), 2.2);
      const value = Math.round(255 * sat(line));
      const i = (y * size + x) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  causticTex = tex;
  return tex;
}

// ------------------------------------------------------------------ shaders

const FOG_GLSL = /* glsl */ `
uniform vec3 uCamPos;
uniform vec3 uFogTop;
uniform vec3 uFogDeep;
uniform float uDensity;
vec3 fogColorFor(vec3 dir) {
  float camDepth = clamp(-uCamPos.y / 16.0, 0.0, 1.0);
  float t = clamp(0.48 + camDepth * 0.44 - dir.y * 1.25, 0.0, 1.0);
  t = t * t * (3.0 - 2.0 * t);
  return mix(uFogTop, uFogDeep, t);
}
vec3 uwFog(vec3 col, vec3 wp) {
  vec3 d = wp - uCamPos;
  float dist = length(d);
  vec3 dir = d / max(dist, 0.001);
  // Light that reached this point from the surface lost its red first.
  col *= exp(min(wp.y, 0.0) * vec3(0.052, 0.024, 0.016));
  // 0.190: Shorter, moodier underwater visibility — shallow clearer, deep mysterious.
  vec3 expF = 1.0 - exp(-dist * uDensity * vec3(0.112, 0.074, 0.066));
  float farClamp = smoothstep(17.0, 38.0, dist);
  vec3 f = clamp(max(expF, vec3(farClamp * 0.94)), 0.0, 1.0);
  return mix(col, fogColorFor(dir), f);
}
`;

const CAUSTIC_GLSL = /* glsl */ `
uniform sampler2D uCaustTex;
uniform float uTime;
uniform float uCaust;
float caustic(vec2 p) {
  vec2 a = p * 0.072 + vec2(uTime * 0.011, uTime * 0.007);
  a += 0.012 * sin(a.yx * 9.0 + uTime * 0.6);
  vec2 b = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 0.058 - vec2(uTime * 0.009, -uTime * 0.012);
  float ca = texture2D(uCaustTex, a).r;
  float cb = texture2D(uCaustTex, b).r;
  float c = ca * 0.55 + cb * 0.45;
  return c * c * 2.4 + ca * cb * 1.6;
}
`;

const UW_VERT = /* glsl */ `
uniform float uTime;
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec3 vLocal;
#if defined(WIGGLE) || defined(FLAP)
attribute vec2 aPhase;
#endif
void main() {
  vec3 p = position;
  #ifdef WIGGLE
    float back = clamp(0.35 - p.z * 1.6, 0.0, 1.6);
    p.x += sin(uTime * aPhase.y + aPhase.x - p.z * 5.0) * 0.085 * back;
  #endif
  #ifdef FLAP
    p.y += sin(uTime * aPhase.y + aPhase.x - p.z * 2.0) * abs(p.x) * 0.45;
  #endif
  vec4 wp = vec4(p, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
    #ifdef SWAY
      vec3 o = instanceMatrix[3].xyz;
      float h = max(p.y, 0.0);
      float s = sin(uTime * 1.25 + o.x * 0.31 + o.z * 0.23 + p.y * 0.6);
      p.x += s * 0.16 * h * h;
      p.z += cos(uTime * 0.95 + o.z * 0.29) * 0.09 * h * h;
      wp = vec4(p, 1.0);
    #endif
    wp = instanceMatrix * wp;
    n = mat3(instanceMatrix) * n;
  #endif
  wp = modelMatrix * wp;
  vN = normalize(mat3(modelMatrix) * n);
  vW = wp.xyz;
  vLocal = position;
  vCol = vec3(1.0);
  #ifdef USE_COLOR
    vCol = color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vCol *= instanceColor;
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const UW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uGlow;
uniform float uPattern;
#ifdef FACE
uniform float uHappy;
#endif
varying vec3 vW;
varying vec3 vN;
varying vec3 vCol;
varying vec3 vLocal;
` + FOG_GLSL + CAUSTIC_GLSL + `
void main() {
  vec3 base = uColor * vCol;
  #ifdef LACE
    vec2 q = vLocal.xy - vec2(0.0, 0.12);
    float rr = length(q);
    float ang = atan(q.x, q.y);
    float spokes = abs(fract(ang * 4.2 + sin(rr * 9.0) * 0.3) - 0.5) * rr * 3.0;
    float rings = abs(fract(rr * 17.0 + sin(ang * 7.0) * 0.4) - 0.5);
    if (min(spokes, rings) > 0.17 && rr > 0.08 && rr < 0.72) discard;
    base *= 0.85 + 0.3 * smoothstep(0.75, 0.2, rr);
  #endif
  #ifdef ROCK
    float algae = smoothstep(0.45, 0.85, normalize(vN).y);
    base = mix(base, base * vec3(0.72, 0.98, 0.62) + vec3(0.02, 0.05, 0.0), algae * 0.75);
  #endif
  #ifdef BELLY
    base = mix(uAccent, base, smoothstep(-0.1, 0.07, vLocal.y));
    if (uPattern > 0.5 && uPattern < 1.5) base = mix(base, uAccent, step(0.82, abs(sin(vLocal.z * 8.5 + 0.6))));
    if (uPattern > 1.5 && uPattern < 2.5) base = mix(base, base * 0.35, step(0.55, sin(vLocal.z * 46.0 + sin(vLocal.y * 40.0) * 2.0)) * step(0.05, vLocal.y));
    if (uPattern > 2.5) base = mix(base, uAccent, step(0.7, sin(vLocal.z * 30.0) * sin(vLocal.y * 30.0)));
    // eye
    vec2 e = vec2(vLocal.z - 0.33, vLocal.y - 0.05);
    float eye = length(e);
    #ifdef FACE
      // Seen from close up: a white eye with a glint that turns into a happy arc, and a mouth that smiles
      float open = 1.0 - smoothstep(0.3, 0.7, uHappy);
      float arc = abs(length(e + vec2(0.0, 0.022)) - 0.04);
      base = mix(base, vec3(0.98, 0.97, 0.93), (1.0 - smoothstep(0.046, 0.052, eye)) * open);
      base = mix(base, vec3(0.05, 0.03, 0.06), (1.0 - smoothstep(0.03, 0.036, eye)) * open);
      base = mix(base, vec3(1.0), (1.0 - smoothstep(0.008, 0.013, length(e - vec2(0.009, 0.013)))) * open);
      base = mix(base, vec3(0.05, 0.03, 0.06), (1.0 - smoothstep(0.007, 0.012, arc)) * step(-0.018, e.y) * (1.0 - open));
      float mz = vLocal.z - 0.4;
      float smile = -0.052 + mz * mz * 16.0 * uHappy - 0.004;
      base = mix(base, vec3(0.28, 0.08, 0.1), (1.0 - smoothstep(0.004, 0.009, abs(vLocal.y - smile))) * step(abs(mz), 0.052));
      base = mix(base, vec3(1.0, 0.5, 0.45), (1.0 - smoothstep(0.014, 0.032, length(vec2(vLocal.z - 0.285, vLocal.y + 0.022)))) * uHappy * 0.75);
    #else
    base = mix(base, vec3(0.02), 1.0 - smoothstep(0.028, 0.04, eye));
    #endif
  #endif
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float sun = max(dot(n, normalize(vec3(0.22, 1.0, 0.12))), 0.0);
  float lit = 0.62 + 0.62 * sun + 0.12 * max(n.y, 0.0);
  vec3 col = base * lit * vec3(0.92, 1.0, 1.02);
  float ca = caustic(vW.xz) * smoothstep(0.08, 0.78, n.y) * exp(vW.y * 0.068) * uCaust;
  col += base * ca * 1.15 + ca * vec3(0.08, 0.15, 0.17);
  col += base * uGlow;
  col = uwFog(col, vW);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface Shared {
  uTime: { value: number };
  uCamPos: { value: THREE.Vector3 };
  uFogTop: { value: THREE.Color };
  uFogDeep: { value: THREE.Color };
  uDensity: { value: number };
  uCaustTex: { value: THREE.Texture };
  uCaust: { value: number };
}

export function uwMaterial(shared: Shared, opts: { color?: number; accent?: number; glow?: number; pattern?: number; defines?: Record<string, string>; vertexColors?: boolean; side?: THREE.Side } = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uColor: { value: new THREE.Color(opts.color ?? 0xffffff) },
      uAccent: { value: new THREE.Color(opts.accent ?? 0xffffff) },
      uGlow: { value: opts.glow ?? 0 },
      uPattern: { value: opts.pattern ?? 0 },
    },
    defines: opts.defines ?? {},
    vertexShader: UW_VERT,
    fragmentShader: UW_FRAG,
    vertexColors: opts.vertexColors ?? false,
    side: opts.side ?? THREE.FrontSide,
  });
}

// ------------------------------------------------------------------ geometry builders

export function fishGeometry(fin = 1): THREE.BufferGeometry {
  // Unit length along +z (nose at +0.5), 0.42 high, 0.2 wide.
  const body = new THREE.SphereGeometry(0.5, 14, 9);
  const pos = body.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i) * 0.4;
    let y = pos.getY(i) * 0.84;
    const z = pos.getZ(i) * 2;
    const zz = z * 0.5;
    const taper = zz < 0 ? 1 + zz * 1.35 : 1 - zz * zz * 0.6;
    x *= taper;
    y *= taper;
    pos.setXYZ(i, x * 0.5, y * 0.5, zz);
  }
  body.computeVertexNormals();
  const fins = new THREE.BufferGeometry();
  const f = fin;
  const verts = new Float32Array([
    // tail fin (forked)
    0, 0, -0.4, 0, 0.24 * f, -0.68, 0, 0.02, -0.56,
    0, 0, -0.4, 0, -0.02, -0.56, 0, -0.24 * f, -0.68,
    // dorsal fin
    0, 0.17, 0.12, 0, 0.17 + 0.17 * f, -0.08, 0, 0.13, -0.2,
    // pectoral fins
    0.07, -0.04, 0.12, 0.2, -0.1, -0.02, 0.06, -0.06, -0.02,
    -0.07, -0.04, 0.12, -0.06, -0.06, -0.02, -0.2, -0.1, -0.02,
  ]);
  fins.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  fins.computeVertexNormals();
  const a = body.toNonIndexed();
  a.deleteAttribute("uv");
  return merged([a, fins]);
}

export function rayGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.5);
  shape.quadraticCurveTo(0.42, 0.18, 0.55, -0.08);
  shape.quadraticCurveTo(0.2, -0.22, 0, -0.38);
  shape.quadraticCurveTo(-0.2, -0.22, -0.55, -0.08);
  shape.quadraticCurveTo(-0.42, 0.18, 0, 0.5);
  const top = new THREE.ShapeGeometry(shape, 6);
  top.rotateX(-Math.PI / 2);
  // lift the middle a little so it reads as a body
  const p = top.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const z = -p.getY(i);
    p.setXYZ(i, x, 0.06 * (1 - Math.min(1, Math.abs(x) * 2.2)), p.getZ(i));
    void z;
  }
  top.computeVertexNormals();
  const tail = new THREE.CylinderGeometry(0.012, 0.03, 0.75, 4);
  tail.rotateX(Math.PI / 2);
  tail.translate(0, 0.02, -0.72);
  const t = top.toNonIndexed();
  t.deleteAttribute("uv");
  const tl = tail.toNonIndexed();
  tl.deleteAttribute("uv");
  return merged([t, tl]);
}

export function rockGeometry(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 0.72 + 0.5 * hash2(Math.round(x * 50) + seed, Math.round(y * 50) * 7 + Math.round(z * 50) * 13);
    p.setXYZ(i, x * k, Math.max(-0.35, y) * k * 0.72, z * k);
  }
  const n = g.toNonIndexed();
  n.deleteAttribute("uv");
  n.computeVertexNormals();
  return n;
}

export function grassClump(blades: number, seed: number, tall = 1): THREE.BufferGeometry {
  const rand = mulberry(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < blades; k += 1) {
    const h = (0.55 + rand() * 0.75) * tall;
    const blade = new THREE.PlaneGeometry(0.11 * Math.sqrt(tall), h, 1, 4);
    const p = blade.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) {
      const y = p.getY(i) + h / 2;
      const taper = 1 - (y / h) * 0.7;
      p.setXYZ(i, p.getX(i) * taper + Math.sin(y * 2.2 + k) * 0.05 * y, y, p.getZ(i) + y * y * 0.05 * (rand() - 0.5));
    }
    blade.rotateY(rand() * Math.PI);
    blade.translate((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5);
    const g = blade.toNonIndexed();
    g.deleteAttribute("uv");
    g.computeVertexNormals();
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const baseC = new THREE.Color(0x1f4d2a);
    const tipC = new THREE.Color(0x9fbf4a);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i += 1) {
      c.copy(baseC).lerp(tipC, sat(pos.getY(i) / (1.6 * tall)));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  return merged(parts);
}

/** Kelp: a stipe with leaves alternating up its length (unit height, scaled per instance). */
export function kelpGeometry(seed: number): THREE.BufferGeometry {
  const rand = mulberry(seed);
  const parts: THREE.BufferGeometry[] = [];
  const stipe = new THREE.CylinderGeometry(0.012, 0.02, 1, 4, 6);
  stipe.translate(0, 0.5, 0);
  parts.push(part(stipe, 0x6b5a2a));
  for (let k = 0; k < 11; k += 1) {
    const y = 0.08 + k * 0.085;
    const leaf = new THREE.PlaneGeometry(0.16, 0.09, 2, 1);
    const lp = leaf.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i += 1) lp.setY(i, lp.getY(i) + Math.abs(lp.getX(i)) * 0.25);
    leaf.translate(0.09, 0, 0);
    leaf.rotateZ(0.5);
    leaf.rotateY((k % 2 ? Math.PI : 0) + (rand() - 0.5) * 0.8);
    leaf.translate(0, y, 0);
    parts.push(part(leaf, new THREE.Color(0x8a7a2e).lerp(new THREE.Color(0xb8a447), rand()), 0.2, k));
  }
  return merged(parts);
}

export function coralBranch(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = mulberry(77);
  for (let k = 0; k < 7; k += 1) {
    const len = 0.5 + rand() * 0.6;
    const c = new THREE.CylinderGeometry(0.035, 0.08, len, 5);
    c.translate(0, len / 2, 0);
    c.rotateZ((rand() - 0.5) * 1.2);
    c.rotateY(rand() * Math.PI * 2);
    const tip = new THREE.SphereGeometry(0.06, 5, 4);
    tip.translate(0, len, 0);
    tip.rotateZ(0);
    parts.push(part(c, 0xffffff), part(tip, 0xffffff));
  }
  return merged(parts);
}

export function coralBrain(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(x * 22 + Math.sin(z * 18) * 2);
    p.setXYZ(i, x * k, (y - 0.12) * 0.75 * k, z * k);
  }
  return part(g, 0xffffff, 0.25, 3);
}

export function coralFan(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.75, 24, 0, Math.PI);
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin(p.getX(i) * 5) * 0.06);
  g.translate(0, 0.12, 0);
  const stalk = new THREE.CylinderGeometry(0.03, 0.05, 0.2, 4);
  stalk.translate(0, 0.1, 0);
  return merged([part(g, 0xffffff, 0.2, 5), part(stalk, 0xbbbbbb)]);
}

export function coralTubes(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = mulberry(31);
  for (let k = 0; k < 5; k += 1) {
    const h = 0.4 + rand() * 0.8;
    const c = new THREE.CylinderGeometry(0.1, 0.12, h, 7, 1, true);
    c.translate((rand() - 0.5) * 0.35, h / 2, (rand() - 0.5) * 0.35);
    parts.push(part(c, 0xffffff, 0.15, k + 2));
  }
  return merged(parts);
}

export function chestGeometry(): THREE.BufferGeometry {
  const wood = 0x6b4423;
  const gold = 0xd4a62a;
  const body = new THREE.BoxGeometry(1, 0.55, 0.66);
  body.translate(0, 0.275, 0);
  const lid = new THREE.CylinderGeometry(0.33, 0.33, 1, 10, 1, false, 0, Math.PI);
  lid.rotateZ(Math.PI / 2);
  lid.rotateX(Math.PI / 2);
  lid.translate(0, 0.55, 0);
  const bandA = new THREE.BoxGeometry(0.07, 0.6, 0.7);
  bandA.translate(0.34, 0.3, 0);
  const bandB = bandA.clone();
  bandB.translate(-0.68, 0, 0);
  const lock = new THREE.BoxGeometry(0.16, 0.18, 0.06);
  lock.translate(0, 0.5, 0.35);
  return merged([part(body, wood, 0.2, 1), part(lid, 0x5a3a1e, 0.2, 2), part(bandA, gold), part(bandB, gold), part(lock, gold)]);
}

/** Giant clam, open a hand's width, with the black pearl inside. */
export function clamGeometry(): THREE.BufferGeometry {
  const shell = (up: number): THREE.BufferGeometry => {
    const g = new THREE.SphereGeometry(0.62, 26, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i += 1) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const rim = 1 - p.getY(i) / 0.62;
      const wave = 1 + Math.cos(a * 9) * 0.09 * rim;
      p.setXYZ(i, p.getX(i) * wave * 1.12, p.getY(i) * 0.62 + Math.cos(a * 9) * 0.05 * rim, p.getZ(i) * wave * 0.82);
    }
    if (up < 0) g.rotateX(Math.PI);
    g.rotateX(up > 0 ? -0.62 : 0);
    g.translate(0, up > 0 ? 0.5 : 0.36, up > 0 ? -0.12 : 0);
    return g;
  };
  const flesh = new THREE.SphereGeometry(0.5, 16, 6).scale(1.06, 0.22, 0.78).translate(0, 0.38, 0.03);
  const pearl = new THREE.SphereGeometry(0.16, 14, 10).translate(0, 0.54, 0.16);
  return merged([part(shell(-1), 0xb9a68c, 0.25, 3), part(shell(1), 0xc9b79c, 0.25, 7), part(flesh, 0x3aa6b8, 0.3, 2), part(pearl, 0x2a2440)]);
}

/** Lost balsa longboard with a red stripe and a bite of coral growth. */
function longboardGeometry(): THREE.BufferGeometry {
  const outline = (w: number, l: number): THREE.Shape => {
    const sh = new THREE.Shape();
    sh.moveTo(0, l);
    sh.bezierCurveTo(w * 0.9, l * 0.86, w, l * 0.3, w, 0);
    sh.bezierCurveTo(w, -l * 0.5, w * 0.8, -l * 0.9, w * 0.45, -l);
    sh.lineTo(-w * 0.45, -l);
    sh.bezierCurveTo(-w * 0.8, -l * 0.9, -w, -l * 0.5, -w, 0);
    sh.bezierCurveTo(-w, l * 0.3, -w * 0.9, l * 0.86, 0, l);
    return sh;
  };
  const deck = new THREE.ExtrudeGeometry(outline(0.31, 1.45), { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 }).rotateX(Math.PI / 2);
  const stripe = new THREE.BoxGeometry(0.05, 0.02, 2.6).translate(0, 0.04, -0.04);
  const band = new THREE.BoxGeometry(0.56, 0.02, 0.16).translate(0, 0.042, 0.62);
  const fin = new THREE.ConeGeometry(0.13, 0.32, 4).scale(0.18, 1, 1).rotateX(Math.PI).translate(0, -0.24, -1.12);
  return merged([part(deck, 0xe2c48c, 0.14, 5), part(stripe, 0x5c3a22), part(band, 0xd0402c), part(fin, 0x7a2f22)]);
}

export function amphoraGeometry(): THREE.BufferGeometry {
  const pts = [
    [0.0, 0], [0.06, 0.0], [0.13, 0.08], [0.22, 0.28], [0.25, 0.48], [0.2, 0.7], [0.11, 0.84], [0.075, 0.96], [0.1, 1.02], [0.09, 1.04],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const body = new THREE.LatheGeometry(pts, 12);
  const handle = new THREE.TorusGeometry(0.12, 0.022, 4, 8, Math.PI);
  handle.rotateY(Math.PI / 2);
  handle.translate(0, 0.84, 0.0);
  const h1 = handle.clone();
  h1.translate(0.09, 0, 0);
  const h2 = handle.clone();
  h2.rotateY(Math.PI);
  h2.translate(-0.09, 0, 0);
  return merged([part(body, 0xb5653a, 0.12, 4), part(h1, 0xa2552e), part(h2, 0xa2552e)]);
}

export function bellGeometry(): THREE.BufferGeometry {
  const pts = [
    [0.0, 0.62], [0.12, 0.6], [0.16, 0.52], [0.2, 0.3], [0.28, 0.1], [0.36, 0.0], [0.33, -0.02],
  ].map(([r, y]) => new THREE.Vector2(r!, y!));
  const body = new THREE.LatheGeometry(pts, 14);
  const crown = new THREE.TorusGeometry(0.06, 0.02, 4, 8);
  crown.translate(0, 0.67, 0);
  return merged([part(body, 0x8a7a45, 0.25, 6), part(crown, 0x6f8f6a)]);
}

function wreckGeometry(): THREE.BufferGeometry {
  const hull = new THREE.BoxGeometry(3.8, 2.6, 13, 6, 3, 14);
  const p = hull.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 1) {
    let x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const t = z / 6.5;
    const bow = t > 0 ? 1 - Math.pow(t, 2.2) * 0.92 : 1 - Math.pow(-t, 4) * 0.25;
    const keel = y < 0 ? 0.35 + 0.65 * ((y + 1.3) / 1.3) : 1;
    x *= bow * keel;
    p.setXYZ(i, x, y + (t > 0 ? t * t * 0.7 : 0), z);
  }
  const hullN = hull.toNonIndexed();
  hullN.deleteAttribute("uv");
  hullN.computeVertexNormals();
  // weathered wood with algae on top
  const hp = hullN.getAttribute("position") as THREE.BufferAttribute;
  const colors = new Float32Array(hp.count * 3);
  const wood = new THREE.Color(0x6a4a32);
  const algae = new THREE.Color(0x5f7d40);
  const c = new THREE.Color();
  for (let i = 0; i < hp.count; i += 1) {
    const y = hp.getY(i);
    const n = fbm(hp.getX(i) * 0.6 + 3, hp.getZ(i) * 0.45 + y * 0.5);
    c.copy(wood).lerp(algae, sat((y - 0.2) * 0.6 + (n - 0.5) * 1.2));
    c.multiplyScalar(0.75 + n * 0.45);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  hullN.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const cabin = new THREE.BoxGeometry(2.2, 1.3, 2.6);
  cabin.rotateZ(0.12);
  cabin.translate(0.1, 1.9, -3.2);
  const mast = new THREE.CylinderGeometry(0.14, 0.18, 6.5, 6);
  mast.translate(0, 3.25, 0);
  mast.rotateZ(-0.95);
  mast.translate(0.4, 1.3, 1.2);
  const stump = new THREE.CylinderGeometry(0.18, 0.2, 1.4, 6);
  stump.translate(0, 1.9, 1.2);
  const parts = [hullN, part(cabin, 0x3d2c20, 0.3, 9), part(mast, 0x524030, 0.2, 2), part(stump, 0x524030)];
  for (let k = 0; k < 5; k += 1) {
    const plank = new THREE.BoxGeometry(0.25, 0.06, 1.6 + k * 0.2);
    plank.rotateY(k * 0.9);
    plank.translate(-2.6 - k * 0.5, -1.0, -5 + k * 1.7);
    parts.push(part(plank, 0x4a3626, 0.3, k));
  }
  return merged(parts);
}

// ------------------------------------------------------------------ world model

export const SHAPE: Record<string, [number, number, number]> = {
  barrakuda: [0.62, 0.52, 1.12],
  napoleon: [1.25, 1.5, 0.95],
  sardine: [0.85, 0.75, 1],
  doktor: [0.8, 1.45, 1],
  clown: [1, 1.2, 1],
  papagei: [1.15, 1.25, 1],
  makrele: [0.9, 0.8, 1],
  dorade: [0.85, 1.35, 1],
  zackenbarsch: [1.5, 1.2, 1],
  rochen: [1, 1, 1],
  kabeljau: [1.1, 1, 1],
  thunfisch: [1.15, 1.0, 1],
  seeteufel: [2.2, 0.7, 1],
};
export const PATTERN: Record<string, number> = { clown: 1, makrele: 2, thunfisch: 2, sardine: 0, zackenbarsch: 3, seeteufel: 3, barrakuda: 2, napoleon: 3 };

interface School {
  key: string;
  sp: Species;
  home: THREE.Vector3;
  center: THREE.Vector3;
  fear: number;
  t0: number;
  t: number;
  radius: number;
  speedK: number;
  bottom: number;
  fish: Fish[];
}

interface Fish {
  key: string;
  sp: Species;
  school: School;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  off: THREE.Vector3;
  alive: boolean;
  hooked: boolean;
  index: number;
  yaw: number;
  rare: boolean;
}

interface Treasure {
  spot: TreasureSpot;
  mesh: THREE.Mesh;
  outline: THREE.Mesh;
  ring: THREE.Mesh;
  glint: THREE.Sprite;
  pos: THREE.Vector3;
  pending: boolean;
}

const NO_PUSH = { x: 0, z: 0 };
const LINE_POINTS = 18;
/** From this price on a fish pulls back and has to be played on the line. */
const FIGHT_PRICE = 90;

/** Fish caught here stay gone for a while, even across dives (key → ms timestamp when back). */
const caughtUntil = new Map<string, number>();
const FISH_RESPAWN_MS = 150_000;

/** Seconds spent under water since the game was started, and when the monster shows up next: rare, whether the dives are long or short. */
let underWater = 0;
let monsterDue = 240 + Math.random() * 240;
const monsterRest = (): number => underWater + 420 + Math.random() * 360;
/** No word from a friend for so long: they are gone. */
const FRIEND_GONE_MS = 4000;

const turn = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Another player under water. */
interface DiveFriend {
  name: string;
  figure: DiverFigure;
  sign: THREE.Sprite;
  spear: THREE.Mesh;
  line: THREE.Line;
  /** Their eyes, gliding to `want`. */
  pos: THREE.Vector3;
  want: THREE.Vector3;
  yaw: number;
  pitch: number;
  speed: number;
  breath: number;
  last: DiveMessage;
  at: number;
}

const REEF_WAVE_FRAG = `varying vec3 vW; varying vec3 vN; varying vec3 vData;`;

export interface DiveEvents {
  /** A fish was speared. Return false when the server/hold refused (the fish slips off). */
  onCatch(species: string): boolean;
  /** Touched a treasure. Return false when it could not be taken. */
  onFind(id: string): boolean;
  onShark(phase: "warn" | "gone" | "push"): void;
  /** 0.185: Underwater sea monster events. */
  onMonster?: (
    event: "appear" | "telegraph" | "hit" | "flee" | "hurt" | "emergency" | "retreat",
    detail?: { hpLeft?: number; playerHits?: number; mine?: boolean },
  ) => void;
  say(text: string): void;
  sound(cue: "shot" | "hit" | "find" | "hook" | "reel" | "snap" | "wash"): void;
}

export interface DiveInfo {
  depth: number;
  floor: number;
  boatDist: number;
  /** Angle to the boat relative to the view (0 = straight ahead, + = right). */
  boatAngle: number;
  nearTreasure: string | null;
  shark: "none" | "warn" | "near";
  /** 0.185: Underwater sea monster state. */
  monster: "none" | "stalk" | "telegraph" | "lunge" | "flee";
  /** 0.188: Remaining sea monster hits (0..3) while active. */
  monsterHp: number;
  /** The monster winds up or lunges: at a friend or at this player, from where (0 = ahead, + = right). */
  attack: { friend: string; lunge: boolean; charge: number; angle: number } | null;
  /** 0..1 red hit-flash intensity right after a monster bite. */
  hitFlash: number;
  reload: number;
  /** 0.188: 0 = ready, 1 = just fired (for smooth HUD cooldown bar). */
  reloadFrac: number;
  fishNear: number;
  /** Current of the breaking waves (world units per second). */
  push: { x: number; z: number };
  onReef: boolean;
  /** Big fish on the line. */
  fight: { name: string; progress: number; tension: number; burst: boolean } | null;
  /** 0.190: Currently aimed target under the crosshair (for lock-on ring & name/value badge). */
  aimTarget: { name: string; price: number; kind: "fish" | "monster"; rare: boolean; dist: number } | null;
}

export class DiveScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(72, 1, 0.08, 400);
  active = false;
  private readonly shared: Shared;
  private readonly root = new THREE.Group();
  private readonly fixed: THREE.Object3D[] = [];
  city: CityState | null = null;
  private boat: ResearchBoat | null = null;
  private boatId = -1;
  private cx = 0;
  private cz = 0;
  // height field (y of the floor), sampled every STEP units
  private readonly half = 132;
  private readonly step = 2;
  private n = 0;
  private heights = new Float32Array(0);
  private schools: School[] = [];
  private fishMeshes = new Map<string, THREE.InstancedMesh>();
  private treasures: Treasure[] = [];
  private shafts!: THREE.InstancedMesh;
  private shaftData: { x: number; z: number; w: number; h: number }[] = [];
  private particles!: THREE.Points;
  private bubbles!: THREE.Points;
  private bubbleData: { x: number; y: number; z: number; v: number; life: number }[] = [];
  private nextBreath = 2;
  private surface!: THREE.Mesh;
  private dome!: THREE.Mesh;
  private boatHull!: THREE.Mesh;
  /** Boats of the others who came here too. */
  private readonly moreHulls: THREE.Mesh[] = [];
  private rope!: THREE.Mesh;
  private gun = new THREE.Group();
  private gunBands!: THREE.Mesh;
  private gunBody!: THREE.Mesh;
  private gunKind = "";
  private gunMuzzle = new THREE.Object3D();
  private spear!: THREE.Mesh;
  private spearLine!: THREE.Line;
  private readonly spearLinePos = new Float32Array(LINE_POINTS * 3);
  private spearBubbleAcc = 0;
  private spearState: "ready" | "fly" | "back" = "ready";
  private spearPos = new THREE.Vector3();
  private spearVel = new THREE.Vector3();
  private spearDist = 0;
  private spearFish: Fish | null = null;
  private reloadLeft = 0;
  /** The better the city fishes, the better the harpoon. */
  harpoon: Harpoon = HARPOONS[0]!;
  private shark!: THREE.Mesh;
  private sharkPhase: "idle" | "warn" | "near" | "leave" = "idle";
  private sharkAt = 0;
  private sharkT = 0;
  private sharkPos = new THREE.Vector3();
  private sharkYaw = 0;
  // 0.185: Underwater sea monster (Leviathan)
  private monsterRoot = new THREE.Group();
  private monsterHead = new THREE.Group();
  private monsterJaw!: THREE.Mesh;
  private monsterSkinMat!: THREE.ShaderMaterial;
  private monsterEyeMat!: THREE.MeshBasicMaterial;
  private monsterSegs: THREE.Mesh[] = [];
  private monsterTail!: THREE.Mesh;
  private monsterPhase: MonsterPhase = "idle";
  private monsterT = 0;
  private monsterPos = new THREE.Vector3();
  private monsterYaw = 0;
  private monsterPitch = 0;
  private monsterLungeDir = new THREE.Vector3();
  private monsterHp = 3;
  private monsterPlayerHits = 0;
  private monsterHitFlash = 0;
  private monsterShake = 0;
  private monsterVignetteFlash = 0;
  private monsterOrbitDir = 1;
  private monsterOrbitAngle = 0;
  private monsterLungeHit = false;
  private time = 0;
  private readonly ceiling = makeSurfCeilingUniforms();
  private surf: DiveSurf | null = null;
  private reefs: SurfBreakSpot[] = [];
  private tumble = 0;
  // Fighting a big fish on the line
  private fight: { fish: Fish; progress: number; tension: number; burst: boolean; next: number; strength: number } | null = null;
  private yaw = 0;
  private pitch = 0;
  private sway = 0;
  private readonly friends = new Map<string, DiveFriend>();
  private myId = "";
  /** The friend who leads the monster, empty = this player. */
  private monsterLead = "";
  /** Whom the monster is after, empty = this player. */
  private prey = "";
  private sent: { fish: string[]; hit: number; bite: string } = { fish: [], hit: 0, bite: "" };
  private readonly ray = new THREE.Raycaster();
  private readonly tmpM = new THREE.Matrix4();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpQ2 = new THREE.Quaternion();
  private readonly tmpE = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly tmpS = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpW = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpSize = new THREE.Vector2();
  private readonly tmpNdc = new THREE.Vector2();
  private events: DiveEvents | null = null;
  private lowQuality: boolean;

  constructor(private readonly renderer: THREE.WebGLRenderer, low: boolean, private readonly nameSign: (name: string) => THREE.Sprite) {
    this.lowQuality = low;
    this.shared = {
      uTime: { value: 0 },
      uCamPos: { value: new THREE.Vector3() },
      uFogTop: { value: new THREE.Color(0x58ccd4) },
      uFogDeep: { value: new THREE.Color(0x0a3f5e) },
      uDensity: { value: 1 },
      uCaustTex: { value: caustics() },
      uCaust: { value: 1 },
    };
    this.scene.add(this.root, this.camera);
    this.buildFixed();
  }

  // ------------------------------------------------------------ fixed pieces (built once)

  private buildFixed(): void {
    const s = this.shared;
    // Background dome: the same fog colour everything fades into.
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(300, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: { ...s },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 wp = modelMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `varying vec3 vDir;` + FOG_GLSL + `
          void main(){ vec3 c = fogColorFor(vDir); c += vec3(0.05, 0.12, 0.12) * pow(max(vDir.y, 0.0), 3.0) * (1.0 - clamp(-uCamPos.y / 22.0, 0.0, 1.0)); gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.dome = dome;
    // The surface from below: Snell's window straight up, mirror of the water around it.
    const surface = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520, 1, 1).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { ...s, ...this.ceiling },
        vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `varying vec3 vW;` + FOG_GLSL + CAUSTIC_GLSL + SURF_CEILING_CUT + `
          void main(){
            if (underWave(vW.xz)) discard;
            vec3 d = normalize(vW - uCamPos);
            vec2 p = vW.xz;
            float r = texture2D(uCaustTex, p * 0.045 + vec2(uTime * 0.012, -uTime * 0.008)).r;
            float r2 = texture2D(uCaustTex, p * 0.031 - vec2(uTime * 0.01, uTime * 0.013)).r;
            vec2 wob = vec2(sin(p.x * 0.55 + uTime * 1.1) + (r - 0.5) * 2.0, cos(p.y * 0.5 - uTime * 0.9) + (r2 - 0.5) * 2.0) * 0.06;
            float cosT = d.y + dot(wob, d.xz);
            float win = smoothstep(0.6, 0.74, cosT);
            float dim = exp(uCamPos.y * 0.06);
            vec3 sky = mix(vec3(0.36, 0.7, 0.86), vec3(0.85, 0.97, 1.0), clamp(r * r2 * 3.0, 0.0, 1.0)) * (0.7 + 0.3 * dim);
            vec3 tir = mix(uFogTop * 0.7, uFogTop * 1.25, r * 0.6 + r2 * 0.4);
            vec3 col = mix(tir, sky, win);
            col += vec3(0.5, 0.8, 0.88) * exp(-pow((cosT - 0.67) * 18.0, 2.0)) * 0.25;
            float dist = length(vW - uCamPos);
            float f = 1.0 - exp(-dist * uDensity * 0.052);
            col = mix(col, fogColorFor(d) * 1.08, f);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        side: THREE.DoubleSide,
        depthWrite: true,
      }),
    );
    surface.renderOrder = -5;
    surface.frustumCulled = false;
    this.surface = surface;
    // Light shafts (instanced, yaw-billboarded on the CPU).
    const shaftCount = this.lowQuality ? 14 : 24;
    const shaftGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
    const seeds = new Float32Array(shaftCount * 2);
    const rand = mulberry(99);
    for (let k = 0; k < shaftCount; k += 1) {
      seeds[k * 2] = rand();
      seeds[k * 2 + 1] = 0.55 + rand() * 0.45;
      this.shaftData.push({ x: 0, z: 0, w: 1.8 + rand() * 3.8, h: 16 + rand() * 18 });
    }
    shaftGeo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 2));
    this.shafts = new THREE.InstancedMesh(
      shaftGeo,
      new THREE.ShaderMaterial({
        uniforms: { uTime: s.uTime, uCamPos: s.uCamPos, uShaft: { value: 1 } },
        vertexShader: `
          attribute vec2 aSeed; varying vec2 vUv; varying float vA; varying vec3 vW; uniform float uTime;
          void main(){
            vUv = uv; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vW = wp.xyz;
            vA = aSeed.y * (0.62 + 0.25 * sin(uTime * 0.58 + aSeed.x * 6.283) + 0.13 * sin(uTime * 1.15 + aSeed.x * 13.7));
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: `
          varying vec2 vUv; varying float vA; varying vec3 vW; uniform float uShaft; uniform vec3 uCamPos;
          void main(){
            vec3 d = vW - uCamPos;
            float dist = length(d);
            float side = 1.0 - abs(d.y) / max(dist, 0.001);
            float fade = smoothstep(2.5, 8.5, dist) * (1.0 - smoothstep(32.0, 62.0, dist)) * side * side;
            float e = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
            float a = pow(e, 1.55) * pow(vUv.y, 1.45) * vA * fade * uShaft;
            vec3 rayCol = mix(vec3(0.45, 0.88, 1.0), vec3(0.86, 0.99, 1.0), pow(vUv.y, 1.2));
            gl_FragColor = vec4(rayCol * a * 0.54, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
      shaftCount,
    );
    this.shafts.frustumCulled = false;
    this.shafts.renderOrder = 5;
    // Drifting particles ("marine snow"), wrapped around the camera in the shader.
    const count = this.lowQuality ? 450 : 900;
    const pPos = new Float32Array(count * 3);
    const pr = mulberry(5);
    for (let k = 0; k < count; k += 1) {
      pPos[k * 3] = pr() * 36;
      pPos[k * 3 + 1] = pr() * 22;
      pPos[k * 3 + 2] = pr() * 36;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    this.particles = new THREE.Points(
      pGeo,
      new THREE.ShaderMaterial({
        uniforms: { uTime: s.uTime, uCamPos: s.uCamPos, uScale: { value: 400 } },
        vertexShader: `
          uniform vec3 uCamPos; uniform float uTime; uniform float uScale; varying float vA; varying float vSpark;
          void main(){
            vec3 box = vec3(36.0, 22.0, 36.0);
            vec3 p = position + vec3(sin(uTime * 0.15 + position.y) * 0.7, uTime * 0.11, cos(uTime * 0.13 + position.x) * 0.7);
            p = mod(p - uCamPos + box * 0.5, box) - box * 0.5 + uCamPos;
            vec4 mv = viewMatrix * vec4(p, 1.0);
            float d = -mv.z;
            float tw = 0.65 + 0.35 * sin(uTime * 2.1 + position.x * 3.7 + position.z * 2.9);
            vA = smoothstep(0.4, 1.4, d) * (1.0 - smoothstep(10.0, 19.0, d)) * step(p.y, -0.1) * tw;
            vSpark = smoothstep(-9.0, -1.0, p.y);
            gl_PointSize = uScale * (0.035 + 0.035 * fract(position.x * 7.13)) / max(d, 0.2);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          varying float vA; varying float vSpark;
          void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.08, length(q)) * vA * 0.82; vec3 col = mix(vec3(0.68, 0.94, 0.99), vec3(1.0, 0.97, 0.86), vSpark * 0.55); gl_FragColor = vec4(col * a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 6;
    // Breath bubbles (0..39) + ambient rising reef bubble streams (40..95).
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(96 * 3), 3));
    bGeo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(96), 1));
    this.bubbles = new THREE.Points(
      bGeo,
      new THREE.ShaderMaterial({
        uniforms: { uScale: this.particles.material instanceof THREE.ShaderMaterial ? this.particles.material.uniforms.uScale! : { value: 400 } },
        vertexShader: `attribute float aSize; uniform float uScale; varying float vA;
          void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); vA = step(0.001, aSize); gl_PointSize = uScale * aSize / max(-mv.z, 0.2); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA;
          void main(){ float r = length(gl_PointCoord - 0.5); float ring = smoothstep(0.5, 0.38, r) * (0.35 + 0.65 * smoothstep(0.2, 0.42, r)); float hi = smoothstep(0.16, 0.0, length(gl_PointCoord - vec2(0.36, 0.34))); float a = (ring * 0.6 + hi) * vA; gl_FragColor = vec4(vec3(0.85, 0.98, 1.0) * a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.bubbles.frustumCulled = false;
    this.bubbles.renderOrder = 7;
    for (let k = 0; k < 96; k += 1) this.bubbleData.push({ x: 0, y: 0, z: 0, v: 0, life: 0 });
    // Boat hull from below + anchor rope.
    const hullGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    hullGeo.scale(1.05, 0.55, 2.9);
    this.boatHull = new THREE.Mesh(hullGeo, uwMaterial(s, { color: 0x2b3640 }));
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 4).translate(0, -0.5, 0), uwMaterial(s, { color: 0xc9b98f }));
    // 0.190: Detailed 3D First-Person Harpoon Speargun (barrel, grip, trigger guard, muzzle, side reel, tensioned power bands)
    const gunBody = this.gunBody = new THREE.Mesh(
      merged([
        // Main anodized barrel + dorsal rail
        part(new THREE.CylinderGeometry(0.036, 0.042, 0.88, 8).rotateX(Math.PI / 2), 0x243038),
        part(new THREE.BoxGeometry(0.03, 0.018, 0.76).translate(0, 0.038, -0.02), 0x455866),
        // Muzzle head + iron sight notch
        part(new THREE.BoxGeometry(0.095, 0.062, 0.09).translate(0, 0.008, -0.44), 0x1c252b),
        part(new THREE.BoxGeometry(0.016, 0.032, 0.016).translate(0, 0.052, -0.44), 0xf2b33d),
        // Ergonomic handle + teak cheek inlay + trigger guard
        part(new THREE.BoxGeometry(0.056, 0.18, 0.088).rotateX(0.22).translate(0, -0.1, 0.25), 0x182026),
        part(new THREE.BoxGeometry(0.062, 0.11, 0.052).rotateX(0.22).translate(0, -0.095, 0.25), 0xa87642),
        part(new THREE.BoxGeometry(0.018, 0.05, 0.09).translate(0, -0.065, 0.16), 0x2f3b44),
        // Side line reel drum
        part(new THREE.CylinderGeometry(0.048, 0.048, 0.036, 10).rotateZ(Math.PI / 2).translate(-0.046, -0.022, -0.1), 0xd4a438),
        part(new THREE.CylinderGeometry(0.028, 0.028, 0.044, 8).rotateZ(Math.PI / 2).translate(-0.046, -0.022, -0.1), 0xf0e6c8),
      ]),
      uwMaterial(s, { vertexColors: true, glow: 0.06 }),
    );
    // Twin tensioned rubber power bands (visibly snap forward on fire & stretch back on reload)
    this.gunBands = new THREE.Mesh(
      merged([
        part(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 5).rotateX(Math.PI / 2).translate(0.042, 0.026, -0.15), 0xe2452b),
        part(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 5).rotateX(Math.PI / 2).translate(-0.042, 0.026, -0.15), 0xe2452b),
      ]),
      uwMaterial(s, { vertexColors: true, glow: 0.08 }),
    );
    this.gunMuzzle.position.set(0, 0.032, -0.49);
    // Detailed barbed steel spear with bright hi-vis tail fin
    this.spear = new THREE.Mesh(
      merged([
        part(new THREE.CylinderGeometry(0.01, 0.01, 1.36, 6).rotateX(Math.PI / 2), 0x9aa9b2),
        part(new THREE.ConeGeometry(0.028, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.74), 0xe4eef4),
        // Twin barbs behind tip
        part(new THREE.BoxGeometry(0.065, 0.012, 0.09).rotateY(0.35).translate(0, 0, 0.62), 0xc8d8e2),
        part(new THREE.BoxGeometry(0.065, 0.012, 0.09).rotateY(-0.35).translate(0, 0, 0.62), 0xc8d8e2),
        // Hi-vis gold/orange tail collar for tracking in water
        part(new THREE.CylinderGeometry(0.018, 0.015, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0, -0.58), 0xffb838),
      ]),
      uwMaterial(s, { vertexColors: true, glow: 0.14 }),
    );
    // Taut 3D tether line from speargun muzzle to flying/reeling spear (zero per-frame allocs)
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(this.spearLinePos, 3));
    this.spearLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xf4ecd6, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.spearLine.frustumCulled = false;
    this.spearLine.visible = false;
    this.gun.add(gunBody, this.gunBands, this.gunMuzzle);
    this.gun.position.set(0.24, -0.24, -0.48);
    this.gun.rotation.set(0.05, 0.06, 0);
    this.gun.scale.setScalar(0.64);
    this.camera.add(this.gun);
    // Shark.
    const sharkGeo = fishGeometry(1.6);
    this.shark = new THREE.Mesh(
      sharkGeo,
      uwMaterial(s, { color: 0x5f6c78, accent: 0xd7dde0, defines: { BELLY: "" }, side: THREE.DoubleSide }),
    );
    // A non-instanced mesh can't use the aPhase attribute; wiggle comes from the swim path instead.
    this.shark.scale.set(3.6 * 0.75, 3.6 * 0.7, 3.6);
    this.shark.visible = false;
    // 0.185: Underwater Sea Monster (articulated head + jaw + glowing eyes + 7 body segments + tail fluke).
    this.monsterSkinMat = uwMaterial(s, { vertexColors: true, glow: 0.04 });
    this.monsterEyeMat = new THREE.MeshBasicMaterial({ color: 0xffbe3b, toneMapped: false });
    this.monsterRoot = new THREE.Group();
    this.monsterHead = new THREE.Group();

    const skullParts: THREE.BufferGeometry[] = [];
    const cranium = new THREE.SphereGeometry(0.68, 8, 6);
    cranium.scale(0.86, 0.72, 1.32);
    cranium.translate(0, 0.16, 0.1);
    skullParts.push(part(cranium, 0x164a51, 0.09, 201));

    const snout = new THREE.ConeGeometry(0.46, 1.4, 7);
    snout.rotateX(Math.PI / 2);
    snout.scale(0.95, 0.56, 1);
    snout.translate(0, 0.14, 1.15);
    skullParts.push(part(snout, 0x1b5c63, 0.09, 202));

    // Upper teeth
    for (let i = 0; i < 4; i += 1) {
      for (const side of [-1, 1]) {
        const tooth = new THREE.ConeGeometry(0.055, 0.22, 4);
        tooth.rotateX(Math.PI);
        tooth.translate(side * (0.28 - i * 0.04), -0.06, 0.72 + i * 0.24);
        skullParts.push(part(tooth, 0xebe6d5, 0.04, 210 + i * 2 + side));
      }
    }

    // Swept dorsal head crests
    for (let i = 0; i < 3; i += 1) {
      const crest = new THREE.ConeGeometry(0.14 - i * 0.02, 0.76 - i * 0.12, 4);
      crest.rotateX(-0.55);
      crest.scale(0.42, 1, 1);
      crest.translate(0, 0.68 - i * 0.06, -0.05 - i * 0.36);
      skullParts.push(part(crest, 0x2f9484, 0.08, 220 + i));
    }

    // Cheek fins
    for (const side of [-1, 1]) {
      const fin = new THREE.ConeGeometry(0.22, 1.1, 4);
      fin.rotateZ(side * 1.18);
      fin.rotateY(side * -0.4);
      fin.scale(0.45, 1, 0.42);
      fin.translate(side * 0.66, 0.06, -0.2);
      skullParts.push(part(fin, 0x278075, 0.08, 230 + side));
    }

    const skullMesh = new THREE.Mesh(merged(skullParts), this.monsterSkinMat);
    this.monsterHead.add(skullMesh);

    // Articulated lower jaw (pivots at back of head)
    const jawParts: THREE.BufferGeometry[] = [];
    const jawBone = new THREE.BoxGeometry(0.58, 0.2, 1.28);
    jawBone.translate(0, -0.08, 0.62);
    jawParts.push(part(jawBone, 0x5c948e, 0.06, 240));
    for (let i = 0; i < 3; i += 1) {
      for (const side of [-1, 1]) {
        const lt = new THREE.ConeGeometry(0.048, 0.18, 4);
        lt.translate(side * (0.22 - i * 0.03), 0.06, 0.65 + i * 0.24);
        jawParts.push(part(lt, 0xebe6d5, 0.04, 245 + i * 2 + side));
      }
    }
    this.monsterJaw = new THREE.Mesh(merged(jawParts), this.monsterSkinMat);
    this.monsterJaw.position.set(0, -0.14, 0.18);
    this.monsterHead.add(this.monsterJaw);

    // Glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.115, 7, 6);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, this.monsterEyeMat);
      eye.position.set(side * 0.44, 0.3, 0.56);
      this.monsterHead.add(eye);
    }
    this.monsterRoot.add(this.monsterHead);

    // 7 articulated body segments + pectoral fins on segment 0
    const segParts: THREE.BufferGeometry[] = [];
    const segCore = new THREE.SphereGeometry(0.68, 8, 6);
    segCore.scale(0.84, 0.86, 1.38);
    segParts.push(part(segCore, 0x16464d, 0.09, 260));
    const segBelly = new THREE.SphereGeometry(0.55, 6, 5);
    segBelly.scale(0.72, 0.46, 1.12);
    segBelly.translate(0, -0.34, 0);
    segParts.push(part(segBelly, 0x629992, 0.06, 261));
    const segSpine = new THREE.ConeGeometry(0.14, 0.68, 4);
    segSpine.rotateX(-0.35);
    segSpine.scale(0.36, 1, 1);
    segSpine.translate(0, 0.72, -0.05);
    segParts.push(part(segSpine, 0x2f9484, 0.08, 262));
    const segGeo = merged(segParts);

    const pecParts: THREE.BufferGeometry[] = [segGeo.clone()];
    for (const side of [-1, 1]) {
      const pec = new THREE.ConeGeometry(0.28, 1.45, 4);
      pec.rotateZ(side * 1.35);
      pec.rotateY(side * -0.45);
      pec.scale(0.45, 1, 0.32);
      pec.translate(side * 0.92, -0.14, -0.05);
      pecParts.push(part(pec, 0x24786e, 0.08, 270 + side));
    }
    const frontSegGeo = merged(pecParts);

    this.monsterSegs = [];
    for (let i = 0; i < 7; i += 1) {
      const seg = new THREE.Mesh(i === 0 ? frontSegGeo : segGeo, this.monsterSkinMat);
      this.monsterSegs.push(seg);
      this.monsterRoot.add(seg);
    }

    // Tail fluke
    const tailParts: THREE.BufferGeometry[] = [];
    const stalk = new THREE.ConeGeometry(0.4, 1.75, 6);
    stalk.rotateX(-Math.PI / 2);
    stalk.translate(0, 0, -0.72);
    tailParts.push(part(stalk, 0x16464d, 0.08, 280));
    for (const dir of [-1, 1]) {
      const fluke = new THREE.ConeGeometry(0.26, 1.25, 4);
      fluke.rotateX(dir > 0 ? -0.95 : -2.25);
      fluke.scale(0.26, 1, 0.88);
      fluke.translate(0, dir * 0.42, -1.66);
      tailParts.push(part(fluke, 0x2f9484, 0.08, 285 + dir));
    }
    this.monsterTail = new THREE.Mesh(merged(tailParts), this.monsterSkinMat);
    this.monsterRoot.add(this.monsterTail);
    this.monsterRoot.visible = false;
  }

  // ------------------------------------------------------------ open / close

  /** Build the reef around the boat. */
  /** Better harpoons look better: steel, a second pair of bands, gold. */
  private dressGun(): void {
    this.gunKind = this.harpoon.name;
    const level = HARPOONS.indexOf(this.harpoon);
    this.gunBody.geometry.dispose();
    const metal = [0x243038, 0x8fa3b0, 0x5b4c58, 0xe0a52e][level] ?? 0x243038;
    const rail = [0x455866, 0xd7e2e8, 0xe8652d, 0xf6ebd9][level] ?? 0x455866;
    const parts = [
      part(new THREE.CylinderGeometry(0.036, 0.042, 0.88, 8).rotateX(Math.PI / 2), metal),
      part(new THREE.BoxGeometry(0.03, 0.018, 0.76).translate(0, 0.038, -0.02), rail),
      part(new THREE.BoxGeometry(0.095, 0.062, 0.09).translate(0, 0.008, -0.44), level >= 3 ? 0xf5b83a : 0x1c252b),
      part(new THREE.BoxGeometry(0.016, 0.032, 0.016).translate(0, 0.052, -0.44), 0xf2b33d),
      part(new THREE.BoxGeometry(0.056, 0.18, 0.088).rotateX(0.22).translate(0, -0.1, 0.25), 0x182026),
      part(new THREE.BoxGeometry(0.062, 0.11, 0.052).rotateX(0.22).translate(0, -0.095, 0.25), 0xa87642),
      part(new THREE.BoxGeometry(0.018, 0.05, 0.09).translate(0, -0.065, 0.16), 0x2f3b44),
      part(new THREE.CylinderGeometry(0.048, 0.048, 0.036, 10).rotateZ(Math.PI / 2).translate(-0.046, -0.022, -0.1), 0xd4a438),
      part(new THREE.CylinderGeometry(0.028, 0.028, 0.044, 8).rotateZ(Math.PI / 2).translate(-0.046, -0.022, -0.1), 0xf0e6c8),
    ];
    // Rings around the barrel: one more with every level
    for (let k = 0; k < level; k += 1) parts.push(part(new THREE.CylinderGeometry(0.052, 0.052, 0.034, 10).rotateX(Math.PI / 2).translate(0, 0, -0.3 + k * 0.1), level >= 3 ? 0xd9482c : 0xf5b83a));
    this.gunBody.geometry = merged(parts);
    const bands: THREE.BufferGeometry[] = [];
    for (const [x, y] of level >= 2 ? [[0.042, 0.03], [-0.042, 0.03], [0.05, -0.004], [-0.05, -0.004]] : [[0.042, 0.026], [-0.042, 0.026]]) {
      bands.push(part(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 5).rotateX(Math.PI / 2).translate(x!, y!, -0.15), 0xe2452b));
    }
    this.gunBands.geometry.dispose();
    this.gunBands.geometry = merged(bands);
  }

  open(city: CityState, boat: ResearchBoat, events: DiveEvents, sims: readonly SurfWaveSim[] = [], myId = ""): void {
    this.close();
    this.myId = myId;
    this.active = true;
    this.city = city;
    this.boat = boat;
    this.boatId = boat.id;
    this.events = events;
    this.cx = boat.x;
    this.cz = boat.z;
    this.time = 0;
    this.spearState = "ready";
    this.reloadLeft = 0;
    this.spearFish = null;
    this.sharkPhase = "idle";
    this.sharkAt = 70 + Math.random() * 60;
    this.monsterPhase = "idle";
    this.monsterT = 0;
    this.monsterHp = 3;
    this.monsterPlayerHits = 0;
    this.monsterHitFlash = 0;
    this.monsterShake = 0;
    this.monsterVignetteFlash = 0;
    this.monsterLungeHit = false;
    this.monsterRoot.visible = false;
    this.monsterSkinMat.uniforms.uGlow!.value = 0.04;
    this.monsterEyeMat.color.setHex(0xffbe3b);
    this.root.clear();
    this.moreHulls.length = 0;
    this.spearLine.visible = false;
    this.root.add(this.dome, this.surface, this.shafts, this.particles, this.bubbles, this.boatHull, this.rope, this.shark, this.monsterRoot, this.spearLine, this.sparks.points);
    this.gun.add(this.spear);
    this.spear.position.set(0, 0.044, -0.32);
    this.spear.rotation.set(0, Math.PI, 0);
    this.fight = null;
    this.tumble = 0;
    this.reefs = findSurfSpots(city).filter((r) => Math.hypot(r.originX - this.cx, r.originZ - this.cz) < this.half + 60);
    this.buildHeights(city);
    this.buildFloor();
    const seed = (Math.round(this.cx / 20) * 73856093) ^ (Math.round(this.cz / 20) * 19349663);
    this.scatter(city, seed >>> 0);
    this.buildFish(city, seed >>> 0);
    this.buildTreasure(city);
    const near = sims
      .filter((sim) => !sim.calm && Math.hypot(sim.spot.originX - this.cx, sim.spot.originZ - this.cz) < this.half + 50)
      .sort((a, b) => Math.hypot(a.spot.originX - this.cx, a.spot.originZ - this.cz) - Math.hypot(b.spot.originX - this.cx, b.spot.originZ - this.cz))[0];
    if (near) {
      this.surf = new DiveSurf(near, this.ceiling, this.waveCeilingMaterial());
      this.keep(this.surf.group);
      this.surf.update(0, this.camera.position);
    }
    for (const d of this.shaftData) {
      d.x = this.cx + (Math.random() - 0.5) * 60;
      d.z = this.cz + (Math.random() - 0.5) * 60;
    }
  }

  /** On a surf reef right now? */
  onReef(): boolean {
    const c = this.camera.position;
    return this.reefs.some((r) => reefAt(r, c.x, c.z) > 0.25);
  }

  /** Any surf reef within swimming range of the boat. */
  get hasReef(): boolean {
    return this.reefs.some((r) => Math.hypot(r.originX - this.cx, r.originZ - this.cz) < DIVE_RADIUS);
  }

  /** The wave itself as water ceiling: sky through the glassy face, white where it breaks. */
  private waveCeilingMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...this.shared },
      vertexShader: `attribute vec3 aWaveData; ` + REEF_WAVE_FRAG + ` void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normal; vData = aWaveData; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: REEF_WAVE_FRAG + FOG_GLSL + CAUSTIC_GLSL + `
        void main(){
          vec3 d = normalize(vW - uCamPos);
          vec3 n = normalize(vN);
          if (dot(n, d) < 0.0) n = -n;
          vec2 p = vW.xz;
          float r = texture2D(uCaustTex, p * 0.06 + vec2(uTime * 0.05, -uTime * 0.03)).r;
          float r2 = texture2D(uCaustTex, p * 0.11 - vec2(uTime * 0.06, uTime * 0.05)).r;
          float cosT = dot(d, n) + (r - 0.5) * 0.16 + (r2 - 0.5) * 0.1;
          float win = smoothstep(0.52, 0.76, cosT);
          vec3 sky = mix(vec3(0.42, 0.78, 0.88), vec3(0.93, 1.0, 1.0), clamp(r * r2 * 3.0 + vData.z * 0.35, 0.0, 1.0));
          vec3 tir = mix(uFogTop * 0.55, uFogTop * 1.35, r * 0.5 + r2 * 0.3 + vData.z * 0.3);
          vec3 col = mix(tir, sky, win);
          float foam = clamp(max(vData.x * 1.15, vData.y * 0.8) + (r2 - 0.5) * 0.7 * step(0.05, vData.x + vData.y), 0.0, 1.0);
          foam = smoothstep(0.25, 0.75, foam);
          vec3 white = mix(vec3(0.55, 0.82, 0.88), vec3(0.97, 1.0, 1.0), r * 0.6 + r2 * 0.5);
          col = mix(col, white, foam * 0.92);
          float f = 1.0 - exp(-length(vW - uCamPos) * uDensity * 0.045);
          col = mix(col, fogColorFor(d) * 1.08, f);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.DoubleSide,
    });
  }

  /** 0.185: True while an underwater sea monster is actively menacing the diver. */
  isMonsterActive(): boolean {
    return this.monsterPhase !== "idle" && this.monsterPhase !== "flee";
  }

  close(): void {
    if (!this.active) return;
    this.active = false;
    for (const id of [...this.friends.keys()]) this.dropFriend(id);
    this.sent = { fish: [], hit: 0, bite: "" };
    this.monsterLead = "";
    this.prey = "";
    this.monsterPhase = "idle";
    this.monsterRoot.visible = false;
    this.monsterShake = 0;
    this.monsterHitFlash = 0;
    this.monsterVignetteFlash = 0;
    this.monsterPlayerHits = 0;
    for (const obj of this.fixed) {
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry && !SHARED_GEOS.has(mesh.geometry)) mesh.geometry.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) {
          for (const m of mat) m.dispose();
        } else if (mat) {
          mat.dispose();
        }
      });
    }
    this.fixed.length = 0;
    this.surf?.dispose();
    this.surf = null;
    this.fight = null;
    this.fishMeshes.clear();
    this.schools = [];
    this.treasures = [];
    this.root.clear();
    this.city = null;
    this.boat = null;
    this.events = null;
  }

  private keep(obj: THREE.Object3D): void {
    this.fixed.push(obj);
    this.root.add(obj);
  }

  // ------------------------------------------------------------ floor

  private cellDepth(city: CityState, shore: Uint8Array, gx: number, gy: number): number {
    if (gx < 0 || gy < 0 || gx >= city.width || gy >= city.height) return 17.5;
    const s = shore[gy * city.width + gx]!;
    return s > 0 ? depthFor(s) : -2.6;
  }

  private baseDepth(city: CityState, shore: Uint8Array, x: number, z: number): number {
    const gx = x / CELL_SIZE + city.width / 2 - 0.5;
    const gy = z / CELL_SIZE + city.height / 2 - 0.5;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    let fx = gx - ix;
    let fy = gy - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = this.cellDepth(city, shore, ix, iy);
    const b = this.cellDepth(city, shore, ix + 1, iy);
    const c = this.cellDepth(city, shore, ix, iy + 1);
    const d = this.cellDepth(city, shore, ix + 1, iy + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  }

  private buildHeights(city: CityState): void {
    const shore = seaSpots(city).shore;
    this.n = Math.floor((this.half * 2) / this.step) + 1;
    this.heights = new Float32Array(this.n * this.n);
    const x0 = this.cx - this.half;
    const z0 = this.cz - this.half;
    for (let j = 0; j < this.n; j += 1) {
      for (let i = 0; i < this.n; i += 1) {
        const x = x0 + i * this.step;
        const z = z0 + j * this.step;
        let D = this.baseDepth(city, shore, x, z);
        for (const r of this.reefs) {
          const v = reefAt(r, x, z);
          if (v <= 0.01 || D < 3) continue;
          // Coral ridges with sandy channels between them, both running toward the beach
          const along = (x - r.originX) * r.alongDirX + (z - r.originZ) * r.alongDirZ;
          const across = (x - r.originX) * r.shoreDirX + (z - r.originZ) * r.shoreDirZ;
          const ch = sat((Math.sin(along * 0.3 + Math.sin(across * 0.16) * 0.9) - 0.38) / 0.42);
          const top = 3.5 + (fbm(x * 0.09 + 9, z * 0.09) - 0.5) * 2.4 + ch * ch * (3 - 2 * ch) * 3.4;
          const k = sat(v * 1.7);
          D += (Math.min(D, top) - D) * k * k * (3 - 2 * k);
        }
        const deep = sat(D / 4);
        const big = (fbm(x * 0.028, z * 0.028) - 0.5) * 3.2 * deep * sat((D - 3) / 5);
        const ripple = Math.sin(x * 0.42 + 1.8 * Math.sin(z * 0.13)) * 0.12 * deep;
        this.heights[j * this.n + i] = -(D + big) + ripple;
      }
    }
  }

  /** Seabed height (y) at a world point. */
  floorAt(x: number, z: number): number {
    if (this.n === 0) return -10;
    const fx = (x - (this.cx - this.half)) / this.step;
    const fz = (z - (this.cz - this.half)) / this.step;
    const i = Math.max(0, Math.min(this.n - 2, Math.floor(fx)));
    const j = Math.max(0, Math.min(this.n - 2, Math.floor(fz)));
    const u = sat(fx - i);
    const v = sat(fz - j);
    const h = this.heights;
    const n = this.n;
    const a = h[j * n + i]!;
    const b = h[j * n + i + 1]!;
    const c = h[(j + 1) * n + i]!;
    const d = h[(j + 1) * n + i + 1]!;
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  private buildFloor(): void {
    const segs = this.lowQuality ? 88 : 120;
    const geo = new THREE.PlaneGeometry(this.half * 2, this.half * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(this.cx, 0, this.cz);
    const p = geo.getAttribute("position") as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const sandHi = new THREE.Color(0xe9d7a8);
    const sandMid = new THREE.Color(0xcdb98c);
    const silt = new THREE.Color(0x8c8a76);
    const rock = new THREE.Color(0x6d665a);
    const weed = new THREE.Color(0x5d6f3c);
    const reefTint = new THREE.Color(0x9a6f63);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const y = this.floorAt(x, z);
      p.setY(i, y);
      const D = -y;
      c.copy(sandHi).lerp(sandMid, sat((D - 2) / 6)).lerp(silt, sat((D - 9) / 7));
      const r = fbm(x * 0.07 + 40, z * 0.07 - 12);
      if (r > 0.6) c.lerp(rock, sat((r - 0.6) * 6));
      const w = fbm(x * 0.05 - 7, z * 0.05 + 21);
      if (w > 0.58 && D < 10) c.lerp(weed, sat((w - 0.58) * 5) * 0.6);
      for (const r of this.reefs) c.lerp(reefTint, sat((reefAt(r, x, z) - 0.2) * 1.4) * sat((7 - D) / 2.4) * 0.75);
      const speck = 0.88 + hash2(Math.round(x * 3), Math.round(z * 3)) * 0.18;
      colors[i * 3] = c.r * speck;
      colors[i * 3 + 1] = c.g * speck;
      colors[i * 3 + 2] = c.b * speck;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const floor = new THREE.Mesh(geo, uwMaterial(this.shared, { vertexColors: true }));
    floor.frustumCulled = false;
    this.keep(floor);
  }

  // ------------------------------------------------------------ rocks, plants, corals

  private scatter(city: CityState, seed: number): void {
    const rand = mulberry(seed ^ 0x9e3779b9);
    const s = this.shared;
    const low = this.lowQuality;
    const rocks: THREE.Matrix4[] = [];
    const rockColors: THREE.Color[] = [];
    const grass: THREE.Matrix4[] = [];
    const kelp: THREE.Matrix4[] = [];
    const corals: THREE.Matrix4[][] = [[], [], [], []];
    const coralColors: THREE.Color[][] = [[], [], [], []];
    const palette = [0xff7a4d, 0xe8609c, 0x9b6ad0, 0xf2c94c, 0xff5a4f, 0x4fd1c5, 0xf09a3e, 0xd94f8a];
    // Deeper reefs: sea fans and sponges in muted reds, ochres and violets.
    const deepPalette = [0xc2462f, 0xd9823a, 0x8c5aa0, 0xc9a25a, 0xa8344a, 0xe0b04a];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();
    const place = (x: number, z: number, sx: number, sy: number, sz: number, tilt = 0.15, sink = 0) => {
      e.set((rand() - 0.5) * tilt, rand() * Math.PI * 2, (rand() - 0.5) * tilt);
      q.setFromEuler(e);
      pos.set(x, this.floorAt(x, z) - sink, z);
      scl.set(sx, sy, sz);
      return m.clone().compose(pos, q, scl);
    };
    const spots = seaSpots(city);
    const R = this.half - 6;
    // Rocks around amphorae and the wrecks first (amphorae lie between rocks).
    for (const t of spots.treasure) {
      if (Math.hypot(t.x - this.cx, t.z - this.cz) > R) continue;
      const n = t.kind === "amphore" ? 4 : 2;
      for (let k = 0; k < n; k += 1) {
        const a = rand() * Math.PI * 2;
        const d = 1.6 + rand() * 2.8;
        const size = 0.5 + rand() * 1.3;
        rocks.push(place(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, size * (1 + rand() * 0.5), size, size * (1 + rand() * 0.4), 0.6, size * 0.25));
        rockColors.push(new THREE.Color(0x857b6b).multiplyScalar(0.75 + rand() * 0.4));
      }
    }
    // A small reef right by the boat, so the first look down already has something to explore.
    for (let k = 0; k < 3; k += 1) {
      const a = rand() * Math.PI * 2;
      const d = 9 + rand() * 14;
      const rx = this.cx + Math.cos(a) * d;
      const rz = this.cz + Math.sin(a) * d;
      const D = -this.floorAt(rx, rz);
      if (D < 1.5) continue;
      for (let i = 0; i < 7; i += 1) {
        const x = rx + (rand() - 0.5) * 9;
        const z = rz + (rand() - 0.5) * 9;
        const size = 0.6 + Math.pow(rand(), 1.5) * 2.4;
        rocks.push(place(x, z, size * (1 + rand() * 0.6), size * (0.7 + rand() * 0.6), size * (1 + rand() * 0.5), 0.7, size * 0.25));
        rockColors.push(new THREE.Color(rand() < 0.4 ? 0x6f7d55 : 0x7d7468).multiplyScalar(0.7 + rand() * 0.45));
      }
      for (let i = 0; i < 16; i += 1) {
        const x = rx + (rand() - 0.5) * 12;
        const z = rz + (rand() - 0.5) * 12;
        const deepHere = -this.floorAt(x, z) >= 8.5;
        const kind = deepHere ? (rand() < 0.55 ? 2 : 3) : Math.floor(rand() * 4);
        const size = 0.6 + rand() * 1.2;
        corals[kind]!.push(place(x, z, size, size * (0.8 + rand() * 0.6), size, 0.25, 0.05));
        const pal = deepHere ? deepPalette : KIND_PALETTE[kind] ?? palette;
        coralColors[kind]!.push(new THREE.Color(pal[Math.floor(rand() * pal.length)]!).multiplyScalar(0.85 + rand() * 0.3));
      }
    }
    // Surf reefs: dense coral gardens on the ridges, rock arches at the outer edge
    for (const r of this.reefs) {
      const n = low ? 420 : 760;
      for (let k = 0; k < n; k += 1) {
        const w = surfLocalToWorld(r, (rand() - 0.5) * r.zoneLength, (rand() - 0.5) * r.zoneDepth * 1.3);
        if (Math.hypot(w.x - this.cx, w.z - this.cz) > R || reefAt(r, w.x, w.z) < 0.35) continue;
        const D = -this.floorAt(w.x, w.z);
        if (D < 1.6 || D > 6.4) continue;
        if (rand() < 0.2) {
          const size = 0.5 + rand() * 1.5;
          rocks.push(place(w.x, w.z, size * 1.3, size * 0.8, size * 1.2, 0.6, size * 0.3));
          rockColors.push(new THREE.Color(rand() < 0.5 ? 0x8b6a5e : 0x6f7d55).multiplyScalar(0.75 + rand() * 0.45));
          continue;
        }
        const kind = Math.floor(rand() * 4);
        const size = (0.7 + rand() * 1.5) * (kind === 1 ? 1.25 : 1);
        corals[kind]!.push(place(w.x, w.z, size, size * (0.8 + rand() * 0.5), size, 0.28, 0.06));
        const pal = KIND_PALETTE[kind] ?? palette;
        coralColors[kind]!.push(new THREE.Color(pal[Math.floor(rand() * pal.length)]!).multiplyScalar(0.9 + rand() * 0.35));
      }
      for (const share of [-0.24, 0.02, 0.27]) {
        const c = surfLocalToWorld(r, share * r.zoneLength, r.zoneDepth * 0.02);
        if (Math.hypot(c.x - this.cx, c.z - this.cz) > R) continue;
        const base = this.floorAt(c.x, c.z);
        const top = Math.min(5.2, -base - 1.1);
        if (top < 2) continue;
        for (let k = 0; k <= 8; k += 1) {
          const a = (k / 8) * Math.PI;
          const px = Math.cos(a) * 3.6;
          e.set(rand() * 3, rand() * 3, rand() * 3);
          q.setFromEuler(e);
          const size = 1.25 + rand() * 0.5;
          pos.set(c.x + r.alongDirX * px, base - 0.3 + Math.sin(a) * top, c.z + r.alongDirZ * px);
          scl.set(size, size, size);
          rocks.push(m.clone().compose(pos, q, scl));
          rockColors.push(new THREE.Color(0x7f6a5c).multiplyScalar(0.8 + rand() * 0.35));
        }
      }
    }
    const tries = low ? 2600 : 4200;
    for (let k = 0; k < tries; k += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * R;
      const x = this.cx + Math.cos(a) * r;
      const z = this.cz + Math.sin(a) * r;
      const y = this.floorAt(x, z);
      if (y > -0.7) continue;
      const D = -y;
      const rockN = fbm(x * 0.07 + 40, z * 0.07 - 12);
      const reef = fbm(x * 0.045 + 101, z * 0.045 + 7);
      const meadow = fbm(x * 0.05 - 7, z * 0.05 + 21);
      const roll = rand();
      if (rockN > 0.56 && roll < (D > 8 ? 0.3 : 0.22) && rocks.length < (low ? 170 : 280)) {
        const size = 0.4 + Math.pow(rand(), 2) * 2.6;
        rocks.push(place(x, z, size * (1 + rand() * 0.6), size * (0.6 + rand() * 0.6), size * (1 + rand() * 0.5), 0.7, size * 0.3));
        const tint = rand() < 0.3 ? new THREE.Color(0x6f7d55) : new THREE.Color(0x7d7468);
        rockColors.push(tint.multiplyScalar(0.7 + rand() * 0.45));
      } else if (D < 8.5 && reef > 0.52 && roll < 0.55) {
        const kind = rand() < 0.38 ? 0 : rand() < 0.5 ? 1 : rand() < 0.5 ? 2 : 3;
        if (corals[kind]!.length > (low ? 70 : 130)) continue;
        const size = (0.6 + rand() * 1.1) * (kind === 1 ? 1.2 : 1);
        corals[kind]!.push(place(x, z, size, size * (0.8 + rand() * 0.6), size, kind === 2 ? 0.2 : 0.3, 0.05));
        const pal = KIND_PALETTE[kind] ?? palette;
        const col = new THREE.Color(pal[Math.floor(rand() * pal.length)]!);
        coralColors[kind]!.push(col.multiplyScalar(0.85 + rand() * 0.3));
      } else if (D < 9.5 && meadow > 0.46 && rockN < 0.6 && roll < 0.85) {
        if (grass.length > (low ? 340 : 620)) continue;
        const size = 0.7 + rand() * 0.7;
        grass.push(place(x, z, size, size * (0.8 + D * 0.06), size, 0.15, 0));
      } else if (D >= 8.5 && reef > 0.5 && roll < 0.5) {
        // deep reef: fans and sponges
        const kind = rand() < 0.55 ? 2 : 3;
        if (corals[kind]!.length > (low ? 70 : 130)) continue;
        const size = 0.8 + rand() * 1.3;
        corals[kind]!.push(place(x, z, size, size * (0.9 + rand() * 0.7), size, 0.2, 0.05));
        coralColors[kind]!.push(new THREE.Color(deepPalette[Math.floor(rand() * deepPalette.length)]!).multiplyScalar(0.8 + rand() * 0.3));
      } else if (D > 6 && D < 16 && rockN > 0.46 && roll < 0.9 && kelp.length < (low ? 50 : 100)) {
        const size = 2.2 + rand() * 1.4;
        kelp.push(place(x, z, size, Math.min(D - 1.5, 4 + rand() * 6), size, 0.1, 0));
      }
    }
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], colors?: THREE.Color[]) => {
      if (list.length === 0) return;
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => {
        mesh.setMatrixAt(i, mm);
        if (colors) mesh.setColorAt(i, colors[i]!);
      });
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
      mesh.frustumCulled = false;
      this.keep(mesh);
    };
    inst(rockGeometry(seed & 1023), uwMaterial(s, { defines: { ROCK: "" } }), rocks, rockColors);
    inst(grassClump(9, 17), uwMaterial(s, { vertexColors: true, defines: { SWAY: "" }, side: THREE.DoubleSide }), grass);
    inst(kelpGeometry(seed & 255), uwMaterial(s, { vertexColors: true, defines: { SWAY: "" }, side: THREE.DoubleSide, glow: 0.06 }), kelp);
    const coralGeos = [coralBranch(), coralBrain(), coralFan(), coralTubes()];
    coralGeos.forEach((geo, k) => inst(geo, uwMaterial(s, { vertexColors: true, glow: 0.16, side: k >= 2 ? THREE.DoubleSide : THREE.FrontSide, defines: k === 2 ? { LACE: "" } : {} }), corals[k]!, coralColors[k]!));
  }

  // ------------------------------------------------------------ fish

  private buildFish(city: CityState, seed: number): void {
    const rand = mulberry(seed ^ 0x51ed27);
    const spots = seaSpots(city);
    const R = this.half - 10;
    const list: { x: number; z: number; species: string; count: number; key: string }[] = [];
    spots.fish.forEach((f, k) => {
      if (Math.hypot(f.x - this.cx, f.z - this.cz) < R) list.push({ ...f, key: `s${k}` });
    });
    this.reefs.forEach((r, ri) => {
      const names = ["napoleon", "barrakuda", "doktor", "papagei", "clown", "doktor", "sardine", "barrakuda", "papagei"];
      names.forEach((species, k) => {
        const w = surfLocalToWorld(r, ((k + 0.5) / names.length - 0.5) * r.zoneLength * 0.74, (rand() - 0.4) * 20);
        if (Math.hypot(w.x - this.cx, w.z - this.cz) > R || -this.floorAt(w.x, w.z) < 1.8) return;
        const sp = speciesById(species)!;
        list.push({ x: w.x, z: w.z, species, count: sp.school[0] + Math.floor(rand() * (sp.school[1] - sp.school[0] + 1)), key: `r${ri}_${k}` });
      });
    });
    // Local everyday schools so every dive has life around the boat (the hotspots seen from above are richer).
    for (let k = 0; k < 11; k += 1) {
      const a = rand() * Math.PI * 2;
      const r = k < 5 ? 5 + rand() * 13 : 16 + rand() * 58;
      const x = this.cx + Math.cos(a) * r;
      const z = this.cz + Math.sin(a) * r;
      const D = -this.floorAt(x, z);
      if (D < 1.4) continue;
      const band = D < 5 ? "shallow" : D < 9.5 ? "mid" : "deep";
      const options = SEA_SPECIES.filter((sp) => (sp.band === band || (band === "deep" && sp.band === "mid" && sp.id !== "rochen")) && sp.id !== "seeteufel" && !sp.reef);
      const sp = options[Math.floor(rand() * options.length)]!;
      const count = Math.max(1, Math.round((sp.school[0] + rand() * (sp.school[1] - sp.school[0])) * 0.7));
      list.push({ x, z, species: sp.id, count, key: `l${Math.round(this.cx)}_${Math.round(this.cz)}_${k}` });
    }
    const perSpecies = new Map<string, number>();
    const schools: School[] = [];
    let total = 0;
    const cap = this.lowQuality ? 150 : 240;
    for (const entry of list) {
      const sp = speciesById(entry.species);
      if (!sp) continue;
      const floor = this.floorAt(entry.x, entry.z);
      const D = -floor;
      if (D < 1.2) continue;
      const bottom = sp.id === "seeteufel" ? 0.2 : sp.id === "rochen" ? 0.55 : 0;
      const y = bottom > 0 ? floor + bottom : sp.id === "sardine" ? Math.max(floor + 1.2, -1.6 - rand() * 1.5) : floor + Math.min(D - 1, 1.2 + rand() * Math.min(5, D * 0.5));
      const school: School = {
        key: entry.key,
        sp,
        home: new THREE.Vector3(entry.x, y, entry.z),
        center: new THREE.Vector3(entry.x, y, entry.z),
        fear: 0,
        // By the clock on the wall: friends see the schools at the same place
        t0: rand() * 100,
        t: 0,
        radius: 0.6 + Math.sqrt(entry.count) * sp.size * 0.9,
        speedK: 0.6 + rand() * 0.5,
        bottom,
        fish: [],
      };
      const count = Math.min(entry.count, cap - total);
      for (let k = 0; k < count; k += 1) {
        const off = new THREE.Vector3((rand() - 0.5) * 2, (rand() - 0.5) * (bottom ? 0 : 0.8), (rand() - 0.5) * 2).multiplyScalar(school.radius);
        const key = `${entry.key}:${k}`;
        const rare = (sp.price >= 60 && rand() < 0.18) || (sp.price >= 130 && k === 0);
        const fish: Fish = {
          key,
          sp,
          school,
          pos: school.center.clone().add(off),
          vel: new THREE.Vector3(),
          off,
          alive: (caughtUntil.get(key) ?? 0) < performance.now(),
          hooked: false,
          index: perSpecies.get(sp.id) ?? 0,
          yaw: rand() * Math.PI * 2,
          rare,
        };
        perSpecies.set(sp.id, fish.index + 1);
        school.fish.push(fish);
      }
      total += count;
      schools.push(school);
      if (total >= cap) break;
    }
    this.schools = schools;
    const fishGeo = fishGeometry();
    const rayGeo = rayGeometry();
    for (const [id, count] of perSpecies) {
      const sp = speciesById(id)!;
      const geo = (id === "rochen" ? rayGeo : fishGeo).clone();
      const phase = new Float32Array(count * 2);
      for (let k = 0; k < count; k += 1) {
        phase[k * 2] = rand() * 6.28;
        phase[k * 2 + 1] = id === "rochen" ? 1.6 : 7 + sp.speed * 4 + rand() * 2;
      }
      geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 2));
      const mat = uwMaterial(this.shared, {
        color: sp.color,
        accent: sp.accent,
        pattern: PATTERN[id] ?? 0,
        glow: 0.08,
        defines: id === "rochen" ? { FLAP: "" } : { WIGGLE: "", BELLY: "" },
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      mesh.frustumCulled = false;
      const normalCol = new THREE.Color(0xffffff);
      const rareCol = new THREE.Color(0xffe596);
      for (const sc of schools) {
        if (sc.sp.id !== id) continue;
        for (const f of sc.fish) mesh.setColorAt(f.index, f.rare ? rareCol : normalCol);
      }
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
      this.fishMeshes.set(id, mesh);
      this.keep(mesh);
    }
  }

  // ------------------------------------------------------------ treasure

  private buildTreasure(city: CityState): void {
    const spots = seaSpots(city);
    const sea = city.progress?.sea;
    const R = this.half - 8;
    const geos = { truhe: chestGeometry(), amphore: amphoraGeometry(), glocke: bellGeometry(), perle: clamGeometry(), longboard: longboardGeometry() };
    const glintTex = glintTexture();
    for (const w of spots.wrecks) {
      if (Math.hypot(w.x - this.cx, w.z - this.cz) > R + 10) continue;
      const mesh = new THREE.Mesh(wreckGeometry(), uwMaterial(this.shared, { vertexColors: true }));
      mesh.position.set(w.x, this.floorAt(w.x, w.z) + 0.4, w.z);
      mesh.rotation.set(0.06, w.heading, 0.32, "YXZ");
      this.keep(mesh);
    }
    const ringGeo = new THREE.RingGeometry(0.62, 0.88, 28).rotateX(-Math.PI / 2);
    for (const t of spots.treasure) {
      if (Math.hypot(t.x - this.cx, t.z - this.cz) > R) continue;
      const baseGeo = geos[t.kind];
      const mesh = new THREE.Mesh(baseGeo, uwMaterial(this.shared, { vertexColors: true, glow: t.kind === "truhe" ? 0.14 : 0.08 }));
      const y = this.floorAt(t.x, t.z);
      mesh.position.set(t.x, y + (t.kind === "amphore" ? 0.26 : t.kind === "longboard" ? 0.55 : -0.08), t.z);
      if (t.kind === "amphore") mesh.rotation.set(0, t.heading, Math.PI / 2 - 0.2, "YXZ");
      else if (t.kind === "glocke") mesh.rotation.set(0.9, t.heading, 0.3, "YXZ");
      else if (t.kind === "longboard") mesh.rotation.set(0.5, t.heading, 0.35, "YXZ");
      else mesh.rotation.set(0.12, t.heading, -0.08, "YXZ");
      const baseScale = t.kind === "longboard" || t.kind === "perle" ? 1.25 : t.kind === "glocke" ? 1.6 : t.kind === "amphore" ? 1.35 : 1.0;
      mesh.scale.setScalar(baseScale);

      // 0.190: Clearly visible blinking BackSide outline shell (cuts gently through underwater fog)
      const outlineMat = new THREE.MeshBasicMaterial({
        color: 0xffe484,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      });
      const outline = new THREE.Mesh(baseGeo, outlineMat);
      outline.position.copy(mesh.position);
      outline.rotation.copy(mesh.rotation);
      outline.scale.setScalar(baseScale * 1.13);
      outline.renderOrder = 3;

      // Pulsing seabed highlight ring around collectible
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x8ef4ff,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const ring = new THREE.Mesh(ringGeo.clone(), ringMat);
      ring.position.set(t.x, y + 0.08, t.z);
      ring.renderOrder = 3;

      const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: 0xffe29a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      glint.position.set(t.x, y + 0.75, t.z);
      glint.scale.setScalar(1.3);
      const taken = (sea?.taken[t.id] ?? 0) > city.tick;
      mesh.visible = !taken;
      outline.visible = !taken;
      ring.visible = !taken;
      glint.visible = !taken;
      this.keep(mesh);
      this.keep(outline);
      this.keep(ring);
      this.keep(glint);
      this.treasures.push({ spot: t, mesh, outline, ring, glint, pos: new THREE.Vector3(t.x, y + 0.35, t.z), pending: false });
    }
    ringGeo.dispose();
  }

  // ------------------------------------------------------------ input

  setPose(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.camera.position.set(x, y, z);
    this.yaw = yaw;
    this.pitch = pitch;
  }

  /** Fire the harpoon towards a screen point (with generous aim-assist magnetism for crisp desktop & mobile feel). */
  shoot(clientX: number, clientY: number, rect: DOMRect): "fired" | "reload" | "pull" {
    if (this.fight) {
      this.haul();
      return "pull";
    }
    if (this.spearState !== "ready" || this.reloadLeft > 0) return "reload";
    this.tmpNdc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(this.tmpNdc, this.camera);
    this.spear.updateWorldMatrix(true, false);
    this.spear.getWorldPosition(this.spearPos);
    this.tmpDir.copy(this.ray.ray.direction);

    // Gentle aim magnetism: if a fish or sea monster is within a fair cone of the shot ray, steer straight into it
    const origin = this.ray.ray.origin;
    let bestScore = 0.095; // ~5.4° cone
    let lockPos: THREE.Vector3 | null = null;
    if (this.monsterPhase !== "idle" && this.monsterPhase !== "flee") {
      const toM = this.tmpV.subVectors(this.monsterHead.position, origin);
      const md = toM.length();
      if (md > 0.6 && md < this.harpoon.range + 2) {
        const ang = Math.acos(Math.min(1, Math.max(-1, toM.dot(this.tmpDir) / md)));
        if (ang < 0.14) {
          bestScore = ang;
          lockPos = this.monsterHead.position;
        }
      }
    }
    for (const s of this.schools) {
      if (s.center.distanceTo(origin) > this.harpoon.range + 4) continue;
      for (const f of s.fish) {
        if (!f.alive || f.hooked) continue;
        const toF = this.tmpV.subVectors(f.pos, origin);
        const fd = toF.length();
        if (fd < 0.5 || fd > this.harpoon.range) continue;
        const ang = Math.acos(Math.min(1, Math.max(-1, toF.dot(this.tmpDir) / fd)));
        if (ang < bestScore) {
          bestScore = ang;
          lockPos = f.pos;
        }
      }
    }
    if (lockPos) {
      this.tmpDir.subVectors(lockPos, this.spearPos).normalize();
    }

    this.spearPos.addScaledVector(this.tmpDir, 0.25);
    this.spearVel.copy(this.tmpDir).multiplyScalar(this.harpoon.speed);
    this.spearDist = 0;
    this.spearBubbleAcc = 0;
    this.spearState = "fly";
    this.gun.remove(this.spear);
    this.root.add(this.spear);
    this.spear.position.copy(this.spearPos);
    this.spear.lookAt(this.tmpV.copy(this.spearPos).add(this.spearVel));
    this.spearLine.visible = true;
    this.events?.sound("shot");
    this.kick = 1;
    return "fired";
  }

  private kick = 0;
  private readonly sparks = new PointPool(60, 0.09, 0.95, 0.5, 2.6, -40);

  // ------------------------------------------------------------ per frame

  update(dt: number, city: CityState): DiveInfo {
    this.city = city;
    const boat = city.progress?.sea?.boats.find((b) => b.id === this.boatId) ?? this.boat;
    this.boat = boat;
    this.time += dt;
    const t = this.time;
    const cam = this.camera.position;
    this.shared.uTime.value = t;
    this.shared.uCamPos.value.copy(cam);
    const depth = Math.max(0, -cam.y);
    this.shared.uDensity.value = 1.15 + sat(depth / 12) * 0.85;
    this.shared.uCaust.value = 1.25 - sat(depth / 15) * 0.6;
    // camera: gentle swim sway + brief camera jolt when hit by sea monster
    this.sway += dt;
    this.monsterShake = Math.max(0, this.monsterShake - dt * 2.4);
    this.monsterVignetteFlash = Math.max(0, this.monsterVignetteFlash - dt * 1.5);
    const shakeP = (this.monsterShake > 0 ? Math.sin(this.time * 42) * 0.075 * this.monsterShake : 0) + Math.sin(this.time * 5.1) * 0.12 * this.tumble;
    const shakeR = (this.monsterShake > 0 ? Math.cos(this.time * 36) * 0.11 * this.monsterShake : 0) + Math.sin(this.time * 3.7) * 0.3 * this.tumble;
    this.tmpE.set(this.pitch + Math.sin(this.sway * 1.3) * 0.006 + shakeP, this.yaw, Math.sin(this.sway * 0.8) * 0.018 + shakeR, "YXZ");
    this.camera.quaternion.setFromEuler(this.tmpE);
    const size = this.tmpSize;
    this.renderer.getSize(size);
    if (size.y > 0 && Math.abs(this.camera.aspect - size.x / size.y) > 0.001) {
      this.camera.aspect = size.x / size.y;
      this.camera.updateProjectionMatrix();
    }
    const pm = this.particles.material as THREE.ShaderMaterial;
    pm.uniforms.uScale!.value = size.y * this.renderer.getPixelRatio() * 0.9;
    this.dome.position.copy(cam);
    this.surface.position.set(cam.x, 0, cam.z);
    if (boat) {
      this.boatHull.position.set(boat.x, 0.05, boat.z);
      this.boatHull.rotation.y = boat.heading;
      const near = (city.progress?.sea?.boats ?? []).filter((other) => other !== boat && other.id !== boat.id && Math.hypot(other.x - this.cx, other.z - this.cz) < 70);
      while (this.moreHulls.length < near.length) {
        const hull = new THREE.Mesh(this.boatHull.geometry, this.boatHull.material);
        hull.visible = false;
        this.moreHulls.push(hull);
        this.root.add(hull);
      }
      this.moreHulls.forEach((hull, i) => {
        const other = near[i];
        if (other) {
          const k = hull.visible ? Math.min(1, dt * 1.5) : 1;
          hull.position.set(hull.position.x + (other.x - hull.position.x) * k, 0.05, hull.position.z + (other.z - hull.position.z) * k);
          hull.rotation.y += turn(other.heading - hull.rotation.y) * k;
        }
        hull.visible = !!other;
      });
      const floor = this.floorAt(boat.x + 1.2, boat.z);
      this.rope.position.set(boat.x + 1.2, -0.1, boat.z);
      this.rope.scale.set(1, Math.max(0.5, -floor - 0.1), 1);
    }
    if (this.surf) {
      this.surf.update(dt, cam);
      const wash = this.surf.push.tumble;
      if (wash > 0.35 && this.tumble <= 0.35) {
        this.events?.sound("wash");
        this.events?.say("Waschgang! Tiefer tauchen, dort ist es ruhig.");
      }
      this.tumble += (wash - this.tumble) * Math.min(1, dt * 5);
    }
    this.updateShafts(cam);
    this.updateBubbles(dt, cam);
    this.updateFriends(dt, cam);
    this.updateFish(dt, cam);
    this.updateSpear(dt, cam);
    this.sparks.update(dt);
    this.updateTreasure(cam, city);
    this.updateShark(dt, cam);
    this.updateMonster(dt, cam);
    // 0.190: Smooth gun swim sway, snappy recoil kickback + muzzle flip, and tensioned rubber band animation
    this.kick = Math.max(0, this.kick - dt * 4.6);
    if (this.gunKind !== this.harpoon.name) this.dressGun();
    const reloadTilt = this.spearState === "ready" && this.reloadLeft > 0 ? Math.sin(sat(this.reloadLeft / this.harpoon.reload) * Math.PI) * 0.14 : 0;
    this.gun.position.set(
      0.24 + Math.cos(this.sway * 1.1) * 0.005,
      -0.24 + Math.sin(this.sway * 1.8) * 0.008 - reloadTilt * 0.08,
      -0.48 + this.kick * 0.095,
    );
    this.gun.rotation.set(0.05 + this.kick * 0.18 - reloadTilt * 0.5, 0.06, -this.kick * 0.04);
    const bandStretch = this.spearState === "ready" ? 1 - sat(this.reloadLeft / this.harpoon.reload) * 0.42 : 0.45;
    this.gunBands.scale.set(1, 1, bandStretch);
    this.gunBands.position.z = -(1 - bandStretch) * 0.24;

    // Crosshair lock-on detection for HUD reticle & target badge (zero allocations)
    this.camera.getWorldDirection(this.tmpDir);
    let aimTarget: DiveInfo["aimTarget"] = null;
    let bestAng = 0.09;
    if (this.monsterPhase !== "idle" && this.monsterPhase !== "flee") {
      const toM = this.tmpV.subVectors(this.monsterHead.position, cam);
      const md = toM.length();
      if (md > 0.6 && md < this.harpoon.range + 2) {
        const a = Math.acos(Math.min(1, Math.max(-1, toM.dot(this.tmpDir) / md)));
        if (a < 0.14) {
          bestAng = a;
          aimTarget = { name: "Seeungeheuer", price: 150, kind: "monster", rare: true, dist: md };
        }
      }
    }
    for (const s of this.schools) {
      if (s.center.distanceTo(cam) > 21) continue;
      for (const f of s.fish) {
        if (!f.alive || f.hooked) continue;
        const toF = this.tmpV.subVectors(f.pos, cam);
        const fd = toF.length();
        if (fd < 0.6 || fd > 17.5) continue;
        const a = Math.acos(Math.min(1, Math.max(-1, toF.dot(this.tmpDir) / fd)));
        if (a < bestAng) {
          bestAng = a;
          aimTarget = { name: f.sp.name, price: f.sp.price, kind: "fish", rare: f.rare, dist: fd };
        }
      }
    }

    const dx = (boat?.x ?? this.cx) - cam.x;
    const dz = (boat?.z ?? this.cz) - cam.z;
    let ang = Math.atan2(-dx, -dz) - this.yaw;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    let near: string | null = null;
    let nearD = 18;
    for (const tr of this.treasures) {
      if (!tr.mesh.visible) continue;
      const d = tr.pos.distanceTo(cam);
      if (d < nearD) {
        nearD = d;
        near = tr.spot.kind;
      }
    }
    let fishNear = 0;
    for (const s of this.schools) if (s.center.distanceTo(cam) < 14) fishNear += s.fish.filter((f) => f.alive).length;
    return {
      depth,
      floor: this.floorAt(cam.x, cam.z),
      boatDist: Math.hypot(dx, dz),
      boatAngle: -ang,
      nearTreasure: near,
      shark: this.sharkPhase === "warn" ? "warn" : this.sharkPhase === "near" ? "near" : "none",
      monster: this.monsterPhase === "idle" ? "none" : this.monsterPhase,
      monsterHp: this.monsterHp,
      attack: this.attack(),
      hitFlash: this.monsterVignetteFlash,
      reload: this.spearState === "ready" ? this.reloadLeft : 1,
      reloadFrac: this.spearState === "ready" ? Math.min(1, Math.max(0, this.reloadLeft / this.harpoon.reload)) : 1,
      fishNear,
      push: this.surf?.push ?? NO_PUSH,
      onReef: this.onReef(),
      fight: this.fight ? { name: this.fight.fish.sp.name, progress: Math.min(1, this.fight.progress), tension: Math.min(1, this.fight.tension), burst: this.fight.burst } : null,
      aimTarget: this.fight ? null : aimTarget,
    };
  }

  private updateShafts(cam: THREE.Vector3): void {
    const right = this.tmpV;
    const up = this.tmpW.set(0.16, 1, 0.08).normalize();
    for (let k = 0; k < this.shaftData.length; k += 1) {
      const d = this.shaftData[k]!;
      const dx = d.x - cam.x;
      const dz = d.z - cam.z;
      if (Math.hypot(dx, dz) > 42) {
        // respawn ahead of the diver
        const a = this.yaw + Math.PI + (Math.random() - 0.5) * 2.2;
        const r = 10 + Math.random() * 28;
        d.x = cam.x - Math.sin(a) * r * -1;
        d.z = cam.z - Math.cos(a) * r * -1;
      }
      const toCam = Math.atan2(cam.x - d.x, cam.z - d.z);
      right.set(Math.cos(toCam), 0, -Math.sin(toCam)).multiplyScalar(d.w);
      const fwd = this.tmpV2.set(Math.sin(toCam), 0, Math.cos(toCam));
      const upv = this.tmpS.copy(up).multiplyScalar(d.h);
      this.tmpM.makeBasis(right, upv, fwd);
      this.tmpM.setPosition(d.x, 0, d.z);
      this.shafts.setMatrixAt(k, this.tmpM);
    }
    uploadUsed(this.shafts.instanceMatrix, this.shafts.count);
    const mat = this.shafts.material as THREE.ShaderMaterial;
    mat.uniforms.uShaft!.value = 1 - sat(-cam.y / 30) * 0.5;
  }

  private updateBubbles(dt: number, cam: THREE.Vector3): void {
    this.nextBreath -= dt;
    if (this.nextBreath <= 0) {
      this.nextBreath = 3.2 + Math.random() * 1.1;
      let n = 0;
      for (let i = 0; i < 40; i += 1) {
        const b = this.bubbleData[i]!;
        if (b.life > 0 || n >= 9) continue;
        n += 1;
        const fwd = this.tmpV.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        b.x = cam.x + fwd.x * 0.55 + (Math.random() - 0.5) * 0.24;
        b.y = cam.y - 0.15 - Math.random() * 0.15;
        b.z = cam.z + fwd.z * 0.55 + (Math.random() - 0.5) * 0.24;
        b.v = 0.8 + Math.random() * 0.8;
        b.life = 4.2;
      }
    }
    // Ambient rising reef bubble streams around the diver (indices 40..95)
    for (let i = 40; i < this.bubbleData.length; i += 1) {
      const b = this.bubbleData[i]!;
      if (b.life <= 0) {
        const ang = (i * 2.39996) + this.time * 0.17;
        const rad = 3.5 + ((i * 7) % 16) + Math.random() * 2.5;
        const bx = cam.x + Math.cos(ang) * rad;
        const bz = cam.z + Math.sin(ang) * rad;
        const fl = this.floorAt(bx, bz);
        if (fl < -0.9) {
          b.x = bx;
          b.z = bz;
          b.y = fl + 0.15 + Math.random() * Math.max(0.2, -fl * 0.65);
          b.v = 0.55 + Math.random() * 0.65;
          b.life = 3.5 + Math.random() * 3.5;
        }
      }
    }
    const pos = this.bubbles.geometry.getAttribute("position") as THREE.BufferAttribute;
    const sizes = this.bubbles.geometry.getAttribute("aSize") as THREE.BufferAttribute;
    this.bubbleData.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.y += b.v * dt;
        b.v = Math.min(2.1, b.v + dt * 0.45);
        b.x += Math.sin(this.time * 5.5 + i) * dt * 0.16;
        b.z += Math.cos(this.time * 4.8 + i * 1.3) * dt * 0.12;
        if (b.y > -0.06) b.life = 0;
      }
      pos.setXYZ(i, b.x, b.y, b.z);
      const baseSize = i < 40 ? 0.038 + (i % 4) * 0.013 : 0.032 + (i % 5) * 0.014;
      sizes.setX(i, b.life > 0 ? baseSize : 0);
    });
    pos.needsUpdate = true;
    sizes.needsUpdate = true;
  }

  private spawnBubbleBurst(origin: THREE.Vector3, count: number, wide = 1.1): void {
    let spawned = 0;
    for (let i = 0; i < 40 && spawned < count; i += 1) {
      const b = this.bubbleData[i]!;
      if (b.life > 0.4) continue;
      b.x = origin.x + (Math.random() - 0.5) * wide;
      b.y = origin.y + (Math.random() - 0.5) * 0.8;
      b.z = origin.z + (Math.random() - 0.5) * wide;
      b.v = 1.1 + Math.random() * 1.3;
      b.life = 1.8 + Math.random() * 1.4;
      spawned += 1;
    }
  }

  private updateFish(dt: number, cam: THREE.Vector3): void {
    const now = performance.now();
    const clock = Date.now() / 1000;
    const step = Math.min(dt, 0.05);
    const desired = this.tmpV;
    const away = this.tmpW;
    for (const s of this.schools) {
      s.t = s.t0 + clock * s.speedK;
      // Fish keep away from whoever is closest
      let by = cam;
      for (const friend of this.friends.values()) if (friend.pos.distanceToSquared(s.center) < by.distanceToSquared(s.center)) by = friend.pos;
      s.fear = Math.max(0, s.fear - step * 0.22);
      const toDiver = s.center.distanceTo(by);
      if (toDiver < 2.6 + s.sp.size * 2.2) s.fear = Math.max(s.fear, 0.45);
      // wander around home, or flee away from the diver
      const wr = 3 + s.radius * 1.5;
      const tx = s.home.x + Math.cos(s.t * 0.09) * wr;
      const tz = s.home.z + Math.sin(s.t * 0.07) * wr;
      let ty = s.home.y + Math.sin(s.t * 0.13) * (s.bottom ? 0 : 0.6);
      desired.set(tx, ty, tz);
      if (s.fear > 0.05) {
        away.subVectors(s.center, by);
        away.y *= 0.3;
        away.normalize();
        desired.copy(s.center).addScaledVector(away, 10 * s.fear);
        if (desired.distanceTo(s.home) > 22) desired.lerp(s.home, 0.5);
      }
      const speed = (0.6 + s.sp.speed * 0.8) * (1 + s.fear * 3.2) * step;
      const d = desired.sub(s.center);
      const len = d.length();
      if (len > 0.001) s.center.addScaledVector(d, Math.min(1, speed / len));
      const floor = this.floorAt(s.center.x, s.center.z);
      ty = s.bottom ? floor + s.bottom : Math.max(floor + 0.9, Math.min(-0.8, s.center.y));
      s.center.y = ty;
      const mesh = this.fishMeshes.get(s.sp.id);
      if (!mesh) continue;
      const ca = Math.cos(s.t * 0.35);
      const sa = Math.sin(s.t * 0.35);
      for (const f of s.fish) {
        if (!f.alive) {
          if (!f.hooked && (caughtUntil.get(f.key) ?? 0) < now) {
            // back: swim in from the edge of the school
            f.alive = true;
            f.pos.copy(s.center).addScaledVector(f.off, 3);
          } else if (!f.hooked) {
            this.tmpM.makeScale(0, 0, 0);
            mesh.setMatrixAt(f.index, this.tmpM);
            continue;
          }
        }
        if (f.hooked) {
          // carried on the spear tip
          this.tmpQ.copy(this.spear.quaternion);
          this.tmpS.set(1, 1, 1).multiplyScalar(f.sp.size);
          const sh = SHAPE[f.sp.id] ?? [1, 1, 1];
          const fScale = f.sp.size * (f.rare ? 1.22 : 1.0);
        this.tmpS.set(sh[0] * fScale, sh[1] * fScale, sh[2] * fScale);
          const wriggle = Math.sin(this.time * 28) * 0.34;
          this.tmpE.set(wriggle * 0.4, Math.PI / 2 + wriggle, 0.6);
          this.tmpQ.multiply(this.tmpQ2.setFromEuler(this.tmpE));
          this.tmpV2.copy(this.spearVel).normalize().multiplyScalar(0.45).add(this.spear.position);
          this.tmpM.compose(this.tmpV2, this.tmpQ, this.tmpS);
          mesh.setMatrixAt(f.index, this.tmpM);
          continue;
        }
        // own slot in the school, slowly rotating
        desired.set(f.off.x * ca - f.off.z * sa, f.off.y, f.off.x * sa + f.off.z * ca).add(s.center);
        if (s.bottom) desired.y = this.floorAt(desired.x, desired.z) + s.bottom;
        const steer = away.subVectors(desired, f.pos).multiplyScalar(1.8 + s.fear * 2);
        f.vel.addScaledVector(steer, step);
        const close = f.pos.distanceTo(by);
        if (close < 3.2) {
          const push = this.tmpS.subVectors(f.pos, by).normalize().multiplyScalar((3.2 - close) * 5 * f.sp.speed);
          f.vel.addScaledVector(push, step);
        }
        f.vel.multiplyScalar(1 - Math.min(0.9, step * 1.6));
        const maxV = (1.0 + f.sp.speed * 1.2) * (1 + s.fear * 2.4);
        const v = f.vel.length();
        if (v > maxV) f.vel.multiplyScalar(maxV / v);
        f.pos.addScaledVector(f.vel, step);
        const fl = this.floorAt(f.pos.x, f.pos.z);
        if (f.pos.y < fl + 0.2 + (s.bottom ? 0 : 0.3)) f.pos.y = fl + 0.2 + (s.bottom ? 0 : 0.3);
        if (f.pos.y > -0.35) f.pos.y = -0.35;
        if (v > 0.05) {
          const targetYaw = Math.atan2(f.vel.x, f.vel.z);
          let dy = targetYaw - f.yaw;
          while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          f.yaw += dy * Math.min(1, step * 6);
        }
        const pitch = v > 0.05 ? -Math.asin(Math.max(-1, Math.min(1, f.vel.y / v))) * 0.6 : 0;
        this.tmpE.set(pitch, f.yaw, 0, "YXZ");
        this.tmpQ.setFromEuler(this.tmpE);
        const sh = SHAPE[f.sp.id] ?? [1, 1, 1];
        this.tmpS.set(sh[0] * f.sp.size, sh[1] * f.sp.size, sh[2] * f.sp.size);
        this.tmpM.compose(f.pos, this.tmpQ, this.tmpS);
        mesh.setMatrixAt(f.index, this.tmpM);
      }
      uploadUsed(mesh.instanceMatrix, mesh.count);
    }
  }

  private spawnSpearBubble(p: THREE.Vector3): void {
    for (let k = 0; k < 40; k += 1) {
      const b = this.bubbleData[k]!;
      if (b.life <= 0) {
        b.x = p.x + (Math.random() - 0.5) * 0.14;
        b.y = p.y + (Math.random() - 0.5) * 0.14;
        b.z = p.z + (Math.random() - 0.5) * 0.14;
        b.v = 0.45 + Math.random() * 0.45;
        b.life = 0.85 + Math.random() * 0.6;
        return;
      }
    }
  }

  private updateSpearLine(): void {
    if (this.spearState === "ready") {
      this.spearLine.visible = false;
      return;
    }
    this.gunMuzzle.updateWorldMatrix(true, false);
    this.gunMuzzle.getWorldPosition(this.tmpV2);
    const lp = this.spearLinePos;
    // Slack while flying out, tight and humming when a fish pulls
    const dist = this.tmpV2.distanceTo(this.spearPos);
    const pull = this.fight ? 0.35 + this.fight.tension * 0.65 : this.spearState === "back" ? 0.6 : 0;
    const sag = Math.min(1.1, dist * 0.07) * (1 - pull);
    const hum = this.fight ? 0.02 + this.fight.tension * 0.03 : 0;
    for (let i = 0; i < LINE_POINTS; i += 1) {
      const u = i / (LINE_POINTS - 1);
      const belly = 4 * u * (1 - u);
      const wave = Math.sin(u * 15 + this.time * 26) * belly;
      lp[i * 3] = this.tmpV2.x + (this.spearPos.x - this.tmpV2.x) * u + wave * hum;
      lp[i * 3 + 1] = this.tmpV2.y + (this.spearPos.y - this.tmpV2.y) * u - belly * sag + wave * hum + (this.spearState === "fly" ? Math.sin(u * 9 - this.time * 18) * 0.05 * belly : 0);
      lp[i * 3 + 2] = this.tmpV2.z + (this.spearPos.z - this.tmpV2.z) * u;
    }
    (this.spearLine.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    this.spearLine.visible = true;
  }

  /** A few silver scales where the spear hits. */
  private scales(at: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.emit(at.x, at.y, at.z, (Math.random() - 0.5) * 3.4, (Math.random() - 0.3) * 2.6, (Math.random() - 0.5) * 3.4, 0.5 + Math.random() * 0.7);
    }
  }

  /** Pull on the line. Good while the fish rests, risky while it runs. */
  private haul(): void {
    const f = this.fight;
    if (!f) return;
    this.kick = Math.max(this.kick, 0.35);
    if (f.burst) f.tension += 0.3;
    else {
      f.progress += 0.15 / f.strength;
      f.tension += 0.04;
    }
    this.events?.sound("reel");
  }

  /** Big fish on the line. Returns true once it is beaten (or the line has snapped). */
  private playFish(dt: number): boolean {
    const f = this.fight!;
    f.next -= dt;
    if (f.next <= 0) {
      f.burst = !f.burst;
      f.next = f.burst ? 0.65 + Math.random() * 0.55 : 1.1 + Math.random() * 0.9;
    }
    f.tension = Math.max(0, f.tension - dt * (f.burst ? 0.12 : 0.55));
    if (!f.burst) f.progress += (dt * 0.13) / f.strength;
    const t = this.time;
    const home = this.gunMuzzle.getWorldPosition(this.tmpV);
    const away = this.tmpW.subVectors(this.spearPos, home);
    const d = Math.max(0.5, away.length());
    away.divideScalar(d);
    // It runs out and to the side, and tires the more line comes back
    const want = 3 + (1 - f.progress) * 7 + (f.burst ? 2.6 : 0);
    const radial = (want - d) * 1.7;
    const side = Math.sin(t * 2.3 + f.strength * 7) * (f.burst ? 4.6 : 1.8);
    this.spearVel.set(away.x * radial - away.z * side, Math.sin(t * 3.1) * (f.burst ? 1.7 : 0.6) + away.y * radial, away.z * radial + away.x * side);
    this.spearPos.addScaledVector(this.spearVel, dt);
    this.spearPos.y = Math.min(-0.7, Math.max(this.floorAt(this.spearPos.x, this.spearPos.z) + 0.6, this.spearPos.y));
    this.spear.position.copy(this.spearPos);
    // The shaft points the way the fish swims
    this.spear.lookAt(this.tmpV2.copy(this.spearPos).addScaledVector(away, 1.2).addScaledVector(this.spearVel, 0.12));
    this.spearVel.copy(away);
    if (f.burst && Math.random() < dt * 14) this.spawnSpearBubble(this.spearPos);
    this.updateSpearLine();
    if (f.tension >= 1) {
      f.fish.hooked = false;
      f.fish.alive = true;
      f.fish.pos.copy(this.spearPos);
      f.fish.school.fear = 1;
      this.spearFish = null;
      this.fight = null;
      this.events?.say("Die Leine ist gerissen! Nicht ziehen, wenn der Fisch wegzieht.");
      this.events?.sound("snap");
      return true;
    }
    if (f.progress < 1) return false;
    const ok = this.events?.onCatch(f.fish.sp.id) ?? false;
    if (ok) {
      caughtUntil.set(f.fish.key, performance.now() + FISH_RESPAWN_MS);
      this.sent.fish.push(f.fish.key);
      this.events?.sound("hit");
    } else {
      f.fish.hooked = false;
      f.fish.alive = true;
      this.spearFish = null;
    }
    this.fight = null;
    return true;
  }

  private updateSpear(dt: number, _cam: THREE.Vector3): void {
    if (this.spearState === "ready") {
      this.reloadLeft = Math.max(0, this.reloadLeft - dt);
      this.spear.visible = this.reloadLeft <= 0.35;
      this.spearLine.visible = false;
      return;
    }
    if (this.spearState === "fly") {
      const steps = 4;
      for (let k = 0; k < steps && this.spearState === "fly"; k += 1) {
        this.spearVel.multiplyScalar(Math.exp(-0.75 * (dt / steps)));
        this.spearVel.y -= 1.6 * (dt / steps);
        const move = this.tmpV.copy(this.spearVel).multiplyScalar(dt / steps);
        this.spearPos.add(move);
        this.spearDist += move.length();
        this.spearBubbleAcc += move.length();
        if (this.spearBubbleAcc >= 0.45) {
          this.spearBubbleAcc = 0;
          this.spawnSpearBubble(this.spearPos);
        }
        // 0.185: hit the underwater sea monster?
        if (this.monsterPhase !== "idle" && this.monsterPhase !== "flee") {
          let hitMonster = false;
          if (this.monsterHead.position.distanceTo(this.spearPos) < 1.65) {
            hitMonster = true;
          } else {
            for (let i = 0; i < 4 && i < this.monsterSegs.length; i += 1) {
              if (this.monsterSegs[i]!.position.distanceTo(this.spearPos) < 1.35) {
                hitMonster = true;
                break;
              }
            }
          }
          if (hitMonster) {
            this.onMonsterHarpoonHit(this.spearPos);
            this.spearState = "back";
            break;
          }
        }
        // hit a fish?
        for (const s of this.schools) {
          if (s.center.distanceTo(this.spearPos) > s.radius + 4.5) continue;
          for (const f of s.fish) {
            if (!f.alive || f.hooked) continue;
            const r = f.sp.size * (f.rare ? 0.62 : 0.54) + 0.34;
            if (f.pos.distanceTo(this.spearPos) < r) {
              s.fear = 1;
              this.scales(f.pos, f.sp.price >= FIGHT_PRICE ? 16 : 9);
              if (f.sp.price >= FIGHT_PRICE || f.rare) {
                // Head shot: most of the strength is gone at once
                this.tmpV2.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)).multiplyScalar(f.sp.size * 0.36).add(f.pos);
                const head = this.tmpV2.distanceTo(this.spearPos) < f.sp.size * 0.3 + 0.12;
                f.alive = false;
                f.hooked = true;
                this.spearFish = f;
                this.fight = { fish: f, progress: head ? 0.6 : 0.12, tension: 0, burst: false, next: 0.7, strength: Math.min(2.2, 0.75 + f.sp.price / 220) / this.harpoon.reel };
                this.kick = Math.max(this.kick, 0.6);
                this.events?.say(head ? "Volltreffer! Jetzt einholen." : `${f.sp.name} hängt! Tippen zum Einholen, loslassen wenn die Leine rot wird.`);
                this.events?.sound("hook");
                this.spearState = "back";
                break;
              }
              const ok = this.events?.onCatch(f.sp.id) ?? false;
              if (ok) {
                f.alive = false;
                f.hooked = true;
                this.spearFish = f;
                caughtUntil.set(f.key, performance.now() + FISH_RESPAWN_MS);
                this.sent.fish.push(f.key);
                this.events?.sound("hit");
              }
              this.spearState = "back";
              break;
            }
          }
          if (this.spearState !== "fly") break;
          // Lively near-miss reaction: nearby fish dart away from the whizzing spear
          if (s.center.distanceTo(this.spearPos) < 6.5) s.fear = Math.max(s.fear, 0.88);
        }
        if (this.spearState === "fly" && (this.spearDist > this.harpoon.range || this.spearPos.y < this.floorAt(this.spearPos.x, this.spearPos.z) + 0.05 || this.spearPos.y > -0.05)) {
          if (this.spearPos.y < -0.6 && this.spearDist <= this.harpoon.range) this.scales(this.spearPos, 8);
          this.spearState = "back";
        }
      }
      this.spear.position.copy(this.spearPos);
      this.updateSpearLine();
      return;
    }
    if (this.fight && !this.playFish(dt)) return;
    // back: reel in towards the speargun muzzle (with hooked fish wriggling)
    this.gunMuzzle.updateWorldMatrix(true, false);
    const home = this.gunMuzzle.getWorldPosition(this.tmpV);
    const toHome = this.tmpW.subVectors(home, this.spearPos);
    const d = toHome.length();
    const reelSpeed = (this.spearFish ? 16 : 24) * this.harpoon.reel;
    const move = Math.min(d, reelSpeed * dt);
    if (d > 0.001) this.spearPos.addScaledVector(toHome.divideScalar(d), move);
    this.spear.position.copy(this.spearPos);
    this.updateSpearLine();
    if (d < 0.72) {
      this.root.remove(this.spear);
      this.gun.add(this.spear);
      this.spear.position.set(0, 0.044, -0.32);
      this.spear.rotation.set(0, Math.PI, 0);
      this.spearState = "ready";
      this.spearLine.visible = false;
      this.reloadLeft = this.harpoon.reload;
      if (this.spearFish) {
        this.spearFish.hooked = false;
        this.spearFish = null;
      }
    }
  }

  private updateTreasure(cam: THREE.Vector3, city: CityState): void {
    const sea = city.progress?.sea;
    for (const tr of this.treasures) {
      const takenNow = (sea?.taken[tr.spot.id] ?? 0) > city.tick;
      if (takenNow && !tr.pending) {
        tr.mesh.visible = false;
        tr.outline.visible = false;
        tr.ring.visible = false;
        tr.glint.visible = false;
        continue;
      }
      if (!takenNow && !tr.mesh.visible && !tr.pending) {
        tr.mesh.visible = true;
        tr.outline.visible = true;
        tr.ring.visible = true;
        tr.glint.visible = true;
      }
      if (!tr.mesh.visible) continue;
      const d = tr.pos.distanceTo(cam);
      const blink = 0.5 + 0.5 * Math.sin(this.time * 4.4 + tr.pos.x * 0.37);
      const fogVis = sat((28 - d) / 12);

      // Blinking BackSide outline shell — clearly stands out in the denser underwater haze
      const outMat = tr.outline.material as THREE.MeshBasicMaterial;
      outMat.opacity = (0.35 + blink * 0.6) * fogVis;
      outMat.color.setHex(blink > 0.5 ? 0xffe88c : 0x7ef2ff);

      // Pulsing seabed highlight ring
      const ringMat = tr.ring.material as THREE.MeshBasicMaterial;
      ringMat.opacity = (0.28 + blink * 0.52) * fogVis;
      const rs = 0.92 + blink * 0.28;
      tr.ring.scale.set(rs, 1, rs);

      const mat = tr.glint.material as THREE.SpriteMaterial;
      mat.opacity = (0.45 + blink * 0.5) * fogVis * 0.68;
      tr.glint.scale.setScalar(0.85 + blink * 0.45);
      if (d < 2.6 && !tr.pending) {
        tr.pending = true;
        const ok = this.events?.onFind(tr.spot.id) ?? false;
        if (ok) {
          tr.mesh.visible = false;
          tr.outline.visible = false;
          tr.ring.visible = false;
          tr.glint.visible = false;
          this.events?.sound("find");
        }
        // try again only after swimming away
        window.setTimeout(() => {
          tr.pending = false;
        }, ok ? 4000 : 2500);
      }
    }
  }

  private updateShark(dt: number, cam: THREE.Vector3): void {
    const boat = this.boat;
    const safe = (boat ? Math.hypot(boat.x - cam.x, boat.z - cam.z) < 7 : false) || cam.y > -1.1;
    if (this.sharkPhase === "idle") {
      if (this.friendShark(dt)) return;
      this.shark.visible = false;
      if (this.time > this.sharkAt && !safe && cam.y < -2.5 && this.monsterPhase === "idle") {
        this.sharkPhase = "warn";
        this.sharkT = 0;
        const a = this.yaw + Math.PI * 0.6;
        this.sharkPos.set(cam.x + Math.sin(a) * 22, cam.y - 1, cam.z + Math.cos(a) * 22);
        this.events?.onShark("warn");
      }
      return;
    }
    this.shark.visible = true;
    this.sharkT += dt;
    let target: THREE.Vector3;
    let speed: number;
    if (this.sharkPhase === "warn") {
      // circles at a distance first: clearly visible, 10 s to get back to the boat
      const a = this.sharkT * 0.32 + 1.1;
      const r = 17 - Math.min(6, this.sharkT * 0.55);
      target = this.tmpV.set(cam.x + Math.cos(a) * r, Math.max(this.floorAt(cam.x, cam.z) + 1.5, cam.y - 1.2), cam.z + Math.sin(a) * r);
      speed = 5.5;
      if (safe) {
        this.sharkPhase = "leave";
        this.sharkT = 0;
        this.events?.onShark("gone");
      } else if (this.sharkT > 10) {
        this.sharkPhase = "near";
        this.sharkT = 0;
      }
    } else if (this.sharkPhase === "near") {
      target = this.tmpV.copy(cam).add(this.tmpW.set(0, -0.6, 0));
      speed = 8;
      if (safe) {
        this.sharkPhase = "leave";
        this.sharkT = 0;
        this.events?.onShark("gone");
      } else if (this.sharkPos.distanceTo(cam) < 3.2) {
        this.sharkPhase = "leave";
        this.sharkT = 0;
        this.events?.onShark("push");
      }
    } else {
      const a = this.sharkYaw;
      target = this.tmpV.set(this.sharkPos.x + Math.sin(a) * 20, this.sharkPos.y - 2, this.sharkPos.z + Math.cos(a) * 20);
      speed = 7;
      if (this.sharkT > 6) {
        this.sharkPhase = "idle";
        this.sharkAt = this.time + 90 + Math.random() * 70;
        this.shark.visible = false;
        return;
      }
    }
    const dir = this.tmpW.subVectors(target, this.sharkPos);
    const len = dir.length();
    if (len > 0.01) {
      const want = Math.atan2(dir.x, dir.z);
      let dy = want - this.sharkYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.sharkYaw += dy * Math.min(1, dt * 1.6);
      this.sharkPos.x += Math.sin(this.sharkYaw) * speed * dt;
      this.sharkPos.z += Math.cos(this.sharkYaw) * speed * dt;
      this.sharkPos.y += Math.sign(dir.y) * Math.min(Math.abs(dir.y), speed * 0.4 * dt);
    }
    this.shark.position.copy(this.sharkPos);
    this.shark.rotation.set(0, this.sharkYaw + Math.sin(this.time * 3.2) * 0.12, 0, "YXZ");
  }

  private onMonsterHarpoonHit(hitPos: THREE.Vector3): void {
    this.monsterHitFlash = 1;
    this.spawnBubbleBurst(hitPos, this.lowQuality ? 8 : 16);
    if (this.monsterLead) {
      // Whoever leads the monster counts the hits
      this.sent.hit += this.harpoon.power;
      return;
    }
    this.monsterHp = Math.max(0, this.monsterHp - this.harpoon.power);
    if (this.monsterHp <= 0) {
      this.monsterPhase = "flee";
      this.monsterT = 0;
      this.events?.onMonster?.("flee", { hpLeft: 0, mine: true });
    } else {
      // Interrupt telegraph or lunge & recoil back to circling
      if (this.monsterPhase === "telegraph" || this.monsterPhase === "lunge") {
        this.monsterPhase = "stalk";
        this.monsterT = 0;
        this.monsterLungeHit = false;
      }
      this.events?.onMonster?.("hit", { hpLeft: this.monsterHp });
    }
  }

  private updateMonster(dt: number, cam: THREE.Vector3): void {
    underWater += dt;
    if (this.followMonster(dt)) return;
    // Two divers, one monster: only one of them brings it in, and it is after whoever is out in the open
    if (this.monsterPhase !== "flee" && !this.exposed(this.prey)) this.prey = this.pickPrey() ?? this.prey;
    const open = this.exposed(this.prey);
    if (this.prey) cam = this.friends.get(this.prey)?.pos ?? cam;

    if (this.monsterPhase === "idle") {
      this.monsterRoot.visible = false;
      if (underWater > monsterDue && open && cam.y < -1.2 && this.sharkPhase === "idle" && ![...this.friends.keys()].some((id) => id < this.myId)) {
        this.monsterPhase = "stalk";
        this.monsterT = 0;
        this.monsterHp = 3;
        this.monsterLungeHit = false;
        this.monsterOrbitDir = Math.random() < 0.5 ? 1 : -1;
        // Emerge from underwater fog roughly in front-side of the diver so it is dramatic and clearly visible
        const spawnAng = this.yaw + Math.PI + (Math.random() < 0.5 ? 0.45 : -0.45);
        this.monsterOrbitAngle = spawnAng;
        const dist = 23;
        const sx = cam.x + Math.sin(spawnAng) * dist;
        const sz = cam.z + Math.cos(spawnAng) * dist;
        const fl = this.floorAt(sx, sz);
        const sy = Math.max(fl + 1.8, Math.min(-1.6, cam.y - 1.4));
        this.monsterPos.set(sx, sy, sz);
        this.monsterYaw = Math.atan2(cam.x - sx, cam.z - sz);
        this.monsterPitch = 0;
        this.monsterRoot.visible = true;
        this.events?.onMonster?.("appear", { hpLeft: this.monsterHp });
      }
      return;
    }

    this.monsterRoot.visible = true;
    this.monsterT += dt;

    // Retreating to the boat or surface during stalking makes the monster break off
    if (!open && this.monsterPhase !== "flee") {
      this.monsterPhase = "flee";
      this.monsterT = 0;
      this.events?.onMonster?.("retreat");
    }

    let speed = 5.4;
    let jawOpen = 0.08 + Math.sin(this.time * 2.4) * 0.04;
    let waveFreq = 4.6;
    let waveAmp = 0.42;

    if (this.monsterPhase === "stalk") {
      this.monsterOrbitAngle += this.monsterOrbitDir * dt * 0.42;
      const desiredR = Math.max(10.5, 16.5 - this.monsterT * 1.15);
      const tx = cam.x + Math.sin(this.monsterOrbitAngle) * desiredR;
      const tz = cam.z + Math.cos(this.monsterOrbitAngle) * desiredR;
      const fl = this.floorAt(tx, tz);
      const ty = Math.max(fl + 1.5, Math.min(-1.3, cam.y - 0.5 + Math.sin(this.time * 1.5) * 0.9));
      const dir = this.tmpW.set(tx - this.monsterPos.x, ty - this.monsterPos.y, tz - this.monsterPos.z);
      const len = dir.length();
      if (len > 0.01) {
        const wantYaw = Math.atan2(dir.x, dir.z);
        let dy = wantYaw - this.monsterYaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        this.monsterYaw += dy * Math.min(1, dt * 2.6);
        const wantPitch = Math.max(-0.55, Math.min(0.55, -Math.asin(Math.max(-1, Math.min(1, dir.y / len)))));
        this.monsterPitch += (wantPitch - this.monsterPitch) * Math.min(1, dt * 2.4);
      }
      speed = 6.2;
      this.monsterPos.x += Math.sin(this.monsterYaw) * Math.cos(this.monsterPitch) * speed * dt;
      this.monsterPos.z += Math.cos(this.monsterYaw) * Math.cos(this.monsterPitch) * speed * dt;
      this.monsterPos.y += -Math.sin(this.monsterPitch) * speed * dt;

      if (this.monsterT >= 4.2 && this.monsterPos.distanceTo(cam) < 16) {
        this.monsterPhase = "telegraph";
        this.monsterT = 0;
        this.monsterLungeHit = false;
        this.events?.onMonster?.("telegraph", { hpLeft: this.monsterHp });
      }
    } else if (this.monsterPhase === "telegraph") {
      // Clear wind-up: faces the diver, coils back slightly, opens jaw wide & flares glowing crimson eyes
      const toCam = this.tmpW.subVectors(cam, this.monsterPos);
      const dist = Math.max(0.01, toCam.length());
      const wantYaw = Math.atan2(toCam.x, toCam.z);
      let dy = wantYaw - this.monsterYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.monsterYaw += dy * Math.min(1, dt * 5.2);
      const wantPitch = Math.max(-0.6, Math.min(0.6, -Math.asin(Math.max(-1, Math.min(1, toCam.y / dist)))));
      this.monsterPitch += (wantPitch - this.monsterPitch) * Math.min(1, dt * 5.2);

      // Slight coil-back motion
      const p = Math.min(1, this.monsterT / 1.15);
      this.monsterPos.addScaledVector(toCam.normalize(), -1.2 * dt * (1 - p));
      jawOpen = 0.15 + p * 0.62;
      waveFreq = 8.0;
      waveAmp = 0.55;

      if (this.monsterT >= 1.15) {
        // Lock lunge direction so strafing / swimming sideways lets the player dodge!
        this.monsterLungeDir.subVectors(cam, this.monsterPos).normalize();
        this.monsterPhase = "lunge";
        this.monsterT = 0;
        this.spawnBubbleBurst(this.monsterPos, this.lowQuality ? 5 : 10);
      }
    } else if (this.monsterPhase === "lunge") {
      // Slight gentle steering (still very dodgeable!)
      const toCam = this.tmpW.subVectors(cam, this.monsterPos);
      const dist = toCam.length();
      if (dist > 3.2 && this.monsterT < 0.45) {
        this.monsterLungeDir.lerp(toCam.normalize(), dt * 0.55).normalize();
      }
      speed = 13.8;
      this.monsterPos.addScaledVector(this.monsterLungeDir, speed * dt);
      this.monsterYaw = Math.atan2(this.monsterLungeDir.x, this.monsterLungeDir.z);
      this.monsterPitch = Math.max(-0.65, Math.min(0.65, -Math.asin(Math.max(-1, Math.min(1, this.monsterLungeDir.y)))));
      jawOpen = 0.72;
      waveFreq = 10.5;
      waveAmp = 0.48;

      if (!this.monsterLungeHit && this.prey && this.monsterPos.distanceTo(cam) < 2.75) {
        // The friend is bitten: they feel it on their side
        this.sent.bite = this.prey;
        this.monsterPhase = "stalk";
        this.monsterT = 0;
        this.monsterOrbitAngle = Math.atan2(this.monsterPos.x - cam.x, this.monsterPos.z - cam.z) + this.monsterOrbitDir * 0.9;
        this.prey = this.pickPrey() ?? this.prey;
      } else if (!this.monsterLungeHit && this.monsterPos.distanceTo(cam) < 2.75) {
        this.monsterLungeHit = true;
        this.monsterPlayerHits += 1;
        this.monsterShake = 1;
        this.monsterVignetteFlash = 1;
        this.spawnBubbleBurst(cam, this.lowQuality ? 8 : 14);
        if (this.monsterPlayerHits >= 2) {
          this.monsterPhase = "flee";
          this.monsterT = 0;
          this.events?.onMonster?.("emergency", { playerHits: this.monsterPlayerHits });
          return;
        } else {
          // Push monster past & back into stalking so the player has a fair chance to retaliate or surface
          this.monsterPhase = "stalk";
          this.monsterT = 0;
          this.monsterOrbitAngle = Math.atan2(this.monsterPos.x - cam.x, this.monsterPos.z - cam.z) + this.monsterOrbitDir * 0.9;
          this.events?.onMonster?.("hurt", { playerHits: this.monsterPlayerHits, hpLeft: this.monsterHp });
        }
      } else if (this.monsterT >= 1.25) {
        this.monsterPhase = "stalk";
        this.monsterT = 0;
        this.monsterOrbitAngle = Math.atan2(this.monsterPos.x - cam.x, this.monsterPos.z - cam.z);
        this.prey = this.pickPrey() ?? this.prey;
      }
    } else if (this.monsterPhase === "flee") {
      // Swim away and dive deep into the abyss
      const away = this.tmpW.subVectors(this.monsterPos, cam);
      away.y = -0.35;
      if (away.lengthSq() < 0.01) away.set(1, -0.35, 0);
      away.normalize();
      const wantYaw = Math.atan2(away.x, away.z);
      let dy = wantYaw - this.monsterYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.monsterYaw += dy * Math.min(1, dt * 3.8);
      this.monsterPitch += (0.35 - this.monsterPitch) * Math.min(1, dt * 2.5);
      speed = 11.5;
      this.monsterPos.x += Math.sin(this.monsterYaw) * speed * dt;
      this.monsterPos.z += Math.cos(this.monsterYaw) * speed * dt;
      this.monsterPos.y -= 2.4 * dt;
      waveFreq = 9.5;
      waveAmp = 0.55;

      if (this.monsterT >= 4.2 || this.monsterPos.distanceTo(cam) > 38) {
        this.monsterPhase = "idle";
        this.monsterT = 0;
        this.monsterRoot.visible = false;
        this.prey = "";
        monsterDue = monsterRest();
        return;
      }
    }

    // Keep monster above seabed and below surface
    const flNow = this.floorAt(this.monsterPos.x, this.monsterPos.z);
    if (this.monsterPhase !== "flee") {
      this.monsterPos.y = Math.max(flNow + 1.1, Math.min(-1.05, this.monsterPos.y));
    }

    this.poseMonster(dt, jawOpen, waveFreq, waveAmp);
  }

  /** Head, jaw, body and tail along a sinuous spine, eyes by mood. */
  private poseMonster(dt: number, jawOpen: number, waveFreq: number, waveAmp: number): void {
    // Hit flash & eye color
    this.monsterHitFlash = Math.max(0, this.monsterHitFlash - dt * 3.2);
    this.monsterSkinMat.uniforms.uGlow!.value = 0.04 + this.monsterHitFlash * 0.9;
    if (this.monsterHitFlash > 0.25) {
      this.monsterEyeMat.color.setHex(0xe8ffff);
    } else if (this.monsterPhase === "telegraph" || this.monsterPhase === "lunge") {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);
      this.monsterEyeMat.color.setRGB(1, 0.22 + pulse * 0.25, 0.08);
    } else {
      this.monsterEyeMat.color.setHex(0xffbe3b);
    }

    // Pose articulated head, jaw, 7 body segments & tail along a sinuous spine
    const fwdX = Math.sin(this.monsterYaw) * Math.cos(this.monsterPitch);
    const fwdY = -Math.sin(this.monsterPitch);
    const fwdZ = Math.cos(this.monsterYaw) * Math.cos(this.monsterPitch);
    const rightX = Math.cos(this.monsterYaw);
    const rightZ = -Math.sin(this.monsterYaw);

    const headSway = Math.sin(this.time * waveFreq) * 0.16;
    this.monsterHead.position.set(
      this.monsterPos.x + rightX * headSway,
      this.monsterPos.y,
      this.monsterPos.z + rightZ * headSway,
    );
    this.monsterHead.rotation.set(this.monsterPitch, this.monsterYaw + headSway * 0.35, Math.sin(this.time * waveFreq) * 0.08, "YXZ");
    this.monsterJaw.rotation.x = jawOpen;

    for (let i = 0; i < this.monsterSegs.length; i += 1) {
      const seg = this.monsterSegs[i]!;
      const back = 1.25 + i * 1.12;
      const ph = this.time * waveFreq - (i + 1) * 0.65;
      const lat = Math.sin(ph) * waveAmp * (0.65 + i * 0.12);
      const vert = Math.cos(ph * 0.7) * 0.16;
      const taper = 1.0 - i * 0.09;
      seg.position.set(
        this.monsterPos.x - fwdX * back + rightX * lat,
        this.monsterPos.y - fwdY * back + vert,
        this.monsterPos.z - fwdZ * back + rightZ * lat,
      );
      seg.scale.setScalar(taper);
      seg.rotation.set(this.monsterPitch, this.monsterYaw + Math.cos(ph) * 0.22, 0, "YXZ");
    }

    const tailBack = 1.25 + this.monsterSegs.length * 1.12;
    const tailPh = this.time * waveFreq - (this.monsterSegs.length + 1) * 0.65;
    const tailLat = Math.sin(tailPh) * waveAmp * 1.55;
    this.monsterTail.position.set(
      this.monsterPos.x - fwdX * tailBack + rightX * tailLat,
      this.monsterPos.y - fwdY * tailBack + Math.cos(tailPh * 0.7) * 0.2,
      this.monsterPos.z - fwdZ * tailBack + rightZ * tailLat,
    );
    this.monsterTail.rotation.set(this.monsterPitch, this.monsterYaw + Math.cos(tailPh) * 0.35, 0, "YXZ");
  }

  // ------------------------------------------------------------ friends under water

  /** Word from another diver. `skin` and `stripe` dress their figure. */
  receive(id: string, name: string, message: DiveMessage, skin: number, stripe: number): void {
    if (!this.active) return;
    const p = message.p;
    // Diving somewhere else on the island
    if (!p || Math.hypot(p[0]! - this.cx, p[2]! - this.cz) > this.half * 1.6) {
      this.dropFriend(id);
      return;
    }
    let friend = this.friends.get(id);
    if (!friend) {
      const figure = new DiverFigure(uwMaterial(this.shared, { vertexColors: true, glow: 0.25 }), skin, stripe);
      const sign = this.nameSign(name);
      const spear = new THREE.Mesh(this.spear.geometry, this.spear.material);
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3)), this.spearLine.material);
      line.frustumCulled = false;
      this.root.add(figure.root, sign, spear, line);
      const at = new THREE.Vector3(p[0], p[1], p[2]);
      friend = { name, figure, sign, spear, line, pos: at, want: at.clone(), yaw: p[3]!, pitch: p[4]!, speed: 0, breath: 1.5, last: message, at: 0 };
      this.friends.set(id, friend);
      this.events?.say(`${name} taucht mit dir.`);
    }
    if (message.h && !friend.last.h) this.events?.say(`Ein Hai ist hinter ${name} her!`);
    friend.want.set(p[0]!, p[1]!, p[2]!);
    friend.last = message;
    friend.at = performance.now();
    for (const key of message.fish ?? []) this.fishGone(key);
    if (message.hit && !this.monsterLead && this.isMonsterActive()) for (let i = 0; i < message.hit && this.monsterHp > 0; i += 1) this.onMonsterHarpoonHit(this.monsterHead.position);
    if (message.bite && message.bite === this.myId) this.bitten();
  }

  dropFriend(id: string): void {
    const friend = this.friends.get(id);
    if (!friend) return;
    this.friends.delete(id);
    this.root.remove(friend.figure.root, friend.sign, friend.spear, friend.line);
    friend.figure.dispose();
    friend.line.geometry.dispose();
    friend.sign.material.map?.dispose();
    friend.sign.material.dispose();
    if (this.prey === id) this.prey = "";
  }

  /** What the friends have to know now; catches and hits are handed over once. */
  message(): DiveMessage {
    const round = (v: number): number => Math.round(v * 100) / 100;
    const c = this.camera.position;
    const out: DiveMessage = { p: [round(c.x), round(c.y), round(c.z), round(turn(this.yaw)), round(this.pitch)] };
    if (this.spearState !== "ready") out.s = [round(this.spearPos.x), round(this.spearPos.y), round(this.spearPos.z)];
    if (this.monsterPhase !== "idle" && !this.monsterLead) {
      out.m = [MONSTER_PHASES.indexOf(this.monsterPhase), this.monsterHp, round(this.monsterPos.x), round(this.monsterPos.y), round(this.monsterPos.z), round(turn(this.monsterYaw)), round(this.monsterPitch)];
    }
    if (out.m) out.t = this.prey || this.myId;
    if (this.sharkPhase !== "idle") out.h = [round(this.sharkPos.x), round(this.sharkPos.y), round(this.sharkPos.z), round(turn(this.sharkYaw))];
    if (this.sent.fish.length > 0) out.fish = this.sent.fish.splice(0, 6);
    // The server lets three through
    if (this.sent.hit > 0) out.hit = Math.min(3, this.sent.hit);
    if (this.sent.bite) out.bite = this.sent.bite;
    this.sent.hit = 0;
    this.sent.bite = "";
    return out;
  }

  /** A friend has caught it. */
  private fishGone(key: string): void {
    caughtUntil.set(key, performance.now() + FISH_RESPAWN_MS);
    for (const school of this.schools) {
      if (!key.startsWith(`${school.key}:`)) continue;
      const fish = school.fish.find((f) => f.key === key);
      if (!fish || !fish.alive || fish.hooked) return;
      fish.alive = false;
      school.fear = 1;
      this.scales(fish.pos, 9);
      return;
    }
  }

  private updateFriends(dt: number, cam: THREE.Vector3): void {
    const now = performance.now();
    for (const [id, friend] of this.friends) {
      if (now - friend.at > FRIEND_GONE_MS) {
        this.dropFriend(id);
        continue;
      }
      const { figure, pos, want, last, sign, spear, line } = friend;
      const from = this.tmpW.copy(pos);
      if (pos.distanceToSquared(want) > 400) pos.copy(want);
      const k = 1 - Math.exp(-dt * 9);
      pos.lerp(want, k);
      friend.speed += (from.distanceTo(pos) / Math.max(dt, 0.001) - friend.speed) * Math.min(1, dt * 6);
      friend.yaw += turn(last.p![3]! - friend.yaw) * k;
      friend.pitch += (last.p![4]! - friend.pitch) * k;
      // The camera looks along -z, the figure along +z with its neck a little behind the eyes
      const yaw = friend.yaw + Math.PI;
      const { root } = figure;
      root.position.set(pos.x - Math.sin(yaw) * 0.25, pos.y - 0.07, pos.z - Math.cos(yaw) * 0.25);
      figure.update(dt, yaw, friend.pitch, friend.speed);
      const far = pos.distanceTo(cam);
      // Nobody wants to see the inside of the other mask
      root.visible = far > 0.7;
      const size = Math.min(1.2, Math.max(Math.min(0.3, far * 0.07), far * 0.034));
      sign.scale.set(size * (sign.userData.ratio as number), size, 1);
      sign.position.set(pos.x, pos.y + 0.55 + size * 0.6, pos.z);
      sign.visible = root.visible;
      friend.breath -= dt;
      if (friend.breath <= 0) {
        friend.breath = 3.2 + Math.random();
        this.spawnBubbleBurst(pos, 5, 0.25);
      }
      spear.visible = line.visible = !!last.s;
      if (last.s) {
        const at = this.tmpV.set(last.s[0]!, last.s[1]!, last.s[2]!);
        const muzzle = figure.muzzle.getWorldPosition(this.tmpV2);
        if (!line.userData.out) spear.position.copy(muzzle);
        spear.position.lerp(at, 1 - Math.exp(-dt * 16));
        spear.lookAt(this.tmpS.copy(spear.position).multiplyScalar(2).sub(muzzle));
        const ends = line.geometry.getAttribute("position") as THREE.BufferAttribute;
        ends.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
        ends.setXYZ(1, spear.position.x, spear.position.y, spear.position.z);
        ends.needsUpdate = true;
      }
      line.userData.out = !!last.s;
    }
  }

  /** The shark that is after a friend, to be seen but not to be feared. */
  private friendShark(dt: number): boolean {
    for (const { last } of this.friends.values()) {
      if (!last.h) continue;
      const at = this.tmpV.set(last.h[0]!, last.h[1]!, last.h[2]!);
      if (!this.shark.visible || this.sharkPos.distanceToSquared(at) > 400) {
        this.sharkPos.copy(at);
        this.sharkYaw = last.h[3]!;
      }
      const k = 1 - Math.exp(-dt * 7);
      this.sharkPos.lerp(at, k);
      this.sharkYaw += turn(last.h[3]! - this.sharkYaw) * k;
      this.shark.visible = true;
      this.shark.position.copy(this.sharkPos);
      this.shark.rotation.set(0, this.sharkYaw + Math.sin(this.time * 3.2) * 0.12, 0, "YXZ");
      return true;
    }
    return false;
  }

  /** Away from the boat and the surface: this player (empty) or a friend. */
  private exposed(id: string): boolean {
    const at = id ? this.friends.get(id)?.pos : this.camera.position;
    if (!at) return false;
    return at.y <= -0.95 && !(this.boat && Math.hypot(this.boat.x - at.x, this.boat.z - at.z) < 6.5);
  }

  private attack(): DiveInfo["attack"] {
    const lunge = this.monsterPhase === "lunge";
    if (!lunge && this.monsterPhase !== "telegraph") return null;
    let friend = this.prey ? this.friends.get(this.prey)?.name ?? "" : "";
    if (this.monsterLead) {
      const lead = this.friends.get(this.monsterLead);
      const target = lead?.last.t ?? "";
      friend = target === this.myId ? "" : target === this.monsterLead ? lead!.name : this.friends.get(target)?.name ?? "";
    }
    const c = this.camera.position;
    return { friend, lunge, charge: Math.min(1, this.monsterT / 1.15), angle: -turn(Math.atan2(c.x - this.monsterPos.x, c.z - this.monsterPos.z) - this.yaw) };
  }

  /** Everyone gets their turn. */
  private pickPrey(): string | null {
    const open = ["", ...this.friends.keys()].filter((id) => this.exposed(id));
    return open.length > 0 ? open[Math.floor(Math.random() * open.length)]! : null;
  }

  private bitten(): void {
    if (this.monsterPhase === "idle" || this.monsterPhase === "flee") return;
    this.monsterPlayerHits += 1;
    this.monsterShake = 1;
    this.monsterVignetteFlash = 1;
    this.spawnBubbleBurst(this.camera.position, this.lowQuality ? 8 : 14);
    this.events?.onMonster?.(this.monsterPlayerHits >= 2 ? "emergency" : "hurt", { playerHits: this.monsterPlayerHits, hpLeft: this.monsterHp });
  }

  /** A friend leads the monster: same place, same mood here. */
  private followMonster(dt: number): boolean {
    let lead = "";
    for (const [id, friend] of this.friends) if (friend.last.m && (this.monsterPhase === "idle" || this.monsterLead || id < this.myId)) lead = id;
    if (!lead) {
      if (!this.monsterLead) return false;
      // Its diver went up
      this.monsterLead = "";
      if (this.monsterPhase !== "flee") this.events?.onMonster?.("retreat");
      this.monsterPhase = "idle";
      this.monsterRoot.visible = false;
      monsterDue = monsterRest();
      return true;
    }
    const m = this.friends.get(lead)!.last.m!;
    const phase = MONSTER_PHASES[m[0]!]!;
    const at = this.tmpV.set(m[2]!, m[3]!, m[4]!);
    const before = this.monsterPhase;
    const fresh = before === "idle" || this.monsterLead !== lead;
    this.monsterLead = lead;
    this.monsterPhase = phase;
    this.monsterT = phase === before ? this.monsterT + dt : 0;
    if (fresh) {
      this.monsterHp = m[1]!;
      this.monsterPos.copy(at);
      this.monsterYaw = m[5]!;
      if (phase !== "flee") this.events?.onMonster?.("appear", { hpLeft: this.monsterHp });
    } else {
      if (m[1]! < this.monsterHp) {
        this.monsterHp = m[1]!;
        this.monsterHitFlash = 1;
        if (this.monsterHp > 0) this.events?.onMonster?.("hit", { hpLeft: this.monsterHp });
      }
      if (phase !== before) {
        if (phase === "flee") this.events?.onMonster?.(this.monsterHp <= 0 ? "flee" : "retreat", { hpLeft: this.monsterHp });
        else if (phase === "telegraph") this.events?.onMonster?.("telegraph", { hpLeft: this.monsterHp });
      }
    }
    const k = 1 - Math.exp(-dt * 9);
    this.monsterPos.lerp(at, k);
    this.monsterYaw += turn(m[5]! - this.monsterYaw) * k;
    this.monsterPitch += (m[6]! - this.monsterPitch) * k;
    this.monsterRoot.visible = true;
    const wild = phase === "lunge" ? 10.5 : phase === "flee" ? 9.5 : phase === "telegraph" ? 8 : 4.6;
    this.poseMonster(dt, phase === "lunge" ? 0.72 : phase === "telegraph" ? 0.6 : 0.08 + Math.sin(this.time * 2.4) * 0.04, wild, phase === "stalk" ? 0.42 : 0.52);
    return true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** For tests: where the fish are, what is near. */
  debug(): { schools: { species: string; x: number; y: number; z: number; alive: number }[]; treasure: { id: string; kind: string; x: number; y: number; z: number; visible: boolean }[]; floor: number } {
    return {
      schools: this.schools.map((s) => ({ species: s.sp.id, x: s.center.x, y: s.center.y, z: s.center.z, alive: s.fish.filter((f) => f.alive).length })),
      treasure: this.treasures.map((t) => ({ id: t.spot.id, kind: t.spot.kind, x: t.pos.x, y: t.pos.y, z: t.pos.z, visible: t.mesh.visible })),
      floor: this.floorAt(this.camera.position.x, this.camera.position.z),
    };
  }

  /** For tests: bring the monster now. */
  forceMonster(): void {
    monsterDue = 0;
  }

  /** For tests: who else is here and what the monster does. */
  company(): { friends: { name: string; x: number; y: number; z: number; harpoon: boolean }[]; monster: string; lead: string; prey: string; hp: number; at: number[] } {
    return {
      friends: [...this.friends.values()].map((f) => ({ name: f.name, x: f.pos.x, y: f.pos.y, z: f.pos.z, harpoon: f.spear.visible })),
      monster: this.monsterPhase, lead: this.monsterLead, prey: this.prey, hp: this.monsterHp, at: this.monsterPos.toArray(),
    };
  }

  /** For tests: start the shark now. */
  forceShark(): void {
    this.sharkAt = 0;
    this.time = Math.max(this.time, 1);
  }
}

const SHARED_GEOS = new Set<THREE.BufferGeometry>();

/** Coral colours per shape: branching (vivid), brain (ochre/olive), fan (reds/violets), tubes (sponges). */
const KIND_PALETTE: number[][] = [
  [0xff7648, 0xf25b9d, 0xffd04a, 0xff5249, 0x42d9cc, 0xf49738, 0xe04c8f],
  [0xd8ae56, 0xbec05e, 0xe6be88, 0xa8be68, 0xf0cc6a],
  [0xd64830, 0xa852e0, 0xe65392, 0xed703c, 0x52c8d8],
  [0xa86ee0, 0xf79f3e, 0xf2cc46, 0x47ced4, 0xe87b3c],
];

let glintTex: THREE.Texture | null = null;
function glintTexture(): THREE.Texture {
  if (glintTex) return glintTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(255,236,170,0.8)");
  grad.addColorStop(1, "rgba(255,220,120,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "rgba(255,255,240,0.9)";
  g.beginPath();
  g.arc(32, 32, 3, 0, Math.PI * 2);
  g.fill();
  glintTex = new THREE.CanvasTexture(c);
  return glintTex;
}

export const DIVE_LIMIT = DIVE_RADIUS;
