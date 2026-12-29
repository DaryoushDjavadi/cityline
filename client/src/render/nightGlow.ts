/**
 * 0.138.1: area light by night. Instead of many point lights (too spotty, too expensive on phones) every
 * lamp, lit window block and stall splats a soft gaussian into one small light map. Ground, roads and
 * buildings sample it in their shader: built-up areas read as lit as a whole, warm light spills onto the
 * streets, empty land stays dark. One texture, no extra draw call, rebuilt only when the layout changes.
 */
import * as THREE from "three";

export interface GlowUniforms {
  uGlowMap: { value: THREE.DataTexture };
  /** xy = world min corner, zw = 1 / world size. */
  uGlowRect: { value: THREE.Vector4 };
  /** 0 by day, 1 at full night. */
  uGlowNight: { value: number };
  /** Shadows of drifting clouds: xy = drift in world units, z = how dark, 0 = none. */
  uCloudShade: { value: THREE.Vector3 };
}

const PLAIN = [1, 1, 1] as const;
/** Light of whole quarters, as a factor on the warm lamp colour. */
export const QUARTER_TINTS = {
  /** Shopping streets: neon, another colour from one quarter to the next. */
  neon: [[1.05, 0.5, 1.75], [0.35, 1.3, 2.3], [0.85, 0.62, 2.7], [1.25, 0.62, 0.5]],
  /** Works and offices: cool white. */
  cool: [0.8, 1.12, 1.9],
  /** By the water. */
  water: [0.55, 1.2, 2.1],
} as const;

export function neonAt(x: number, y: number): readonly [number, number, number] {
  const spot = Math.sin(Math.floor(x / 7) * 127.1 + Math.floor(y / 7) * 311.7) * 43758.5453;
  return QUARTER_TINTS.neon[Math.floor((spot - Math.floor(spot)) * QUARTER_TINTS.neon.length)]!;
}

export class GlowMap {
  readonly uniforms: GlowUniforms;
  private acc = new Float32Array(1);
  private tmp = new Float32Array(1);
  /** Colour of the light, weighted by its strength. */
  private hue = new Float32Array(4);
  private size = 0;
  private minX = 0;
  private minZ = 0;
  private texel = 1;

  constructor() {
    const tex = new THREE.DataTexture(new Uint8Array([0, 85, 85, 85]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.needsUpdate = true;
    this.uniforms = { uGlowMap: { value: tex }, uGlowRect: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlowNight: { value: 0 }, uCloudShade: { value: new THREE.Vector3() } };
  }

  /** Start a new map covering the world square [minX, minX + span] × [minZ, minZ + span]. */
  begin(minX: number, minZ: number, span: number, resolution: number): void {
    const size = Math.max(16, Math.min(256, Math.round(resolution / 4) * 4));
    if (size !== this.size) {
      this.size = size;
      this.acc = new Float32Array(size * size);
      this.tmp = new Float32Array(size * size);
      this.hue = new Float32Array(size * size * 4);
    } else {
      this.acc.fill(0);
      this.hue.fill(0);
    }
    this.minX = minX;
    this.minZ = minZ;
    this.texel = span / size;
  }

  /** Add a soft light pool (world units). `tint` multiplies the warm lamp colour, `loud` lets it win over plain lamps nearby. */
  splat(x: number, z: number, radius: number, strength: number, tint: readonly [number, number, number] = PLAIN, loud = 1): void {
    const size = this.size;
    const cx = (x - this.minX) / this.texel - 0.5;
    const cz = (z - this.minZ) / this.texel - 0.5;
    const r = radius / this.texel;
    const reach = Math.ceil(r * 1.6);
    const x0 = Math.max(1, Math.floor(cx - reach));
    const x1 = Math.min(size - 2, Math.ceil(cx + reach));
    const z0 = Math.max(1, Math.floor(cz - reach));
    const z1 = Math.min(size - 2, Math.ceil(cz + reach));
    const inv = 1 / (r * r);
    for (let tz = z0; tz <= z1; tz += 1) {
      const dz = tz - cz;
      for (let tx = x0; tx <= x1; tx += 1) {
        const dx = tx - cx;
        const d2 = (dx * dx + dz * dz) * inv;
        if (d2 > 2.6) continue;
        const light = strength * Math.exp(-d2 * 1.6);
        const i = tz * size + tx;
        this.acc[i] += light;
        const say = light * loud;
        this.hue[i * 4] += say * tint[0];
        this.hue[i * 4 + 1] += say * tint[1];
        this.hue[i * 4 + 2] += say * tint[2];
        this.hue[i * 4 + 3] += say;
      }
    }
  }

  /** Blur once (smooth overlap), compress (many lamps saturate softly instead of clipping) and upload. */
  end(): void {
    const size = this.size;
    const a = this.acc;
    const t = this.tmp;
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = z * size + x;
        t[i] = (a[i] * 2 + (x > 0 ? a[i - 1] : 0) + (x < size - 1 ? a[i + 1] : 0)) * 0.25;
      }
    }
    const data = new Uint8Array(size * size * 4);
    const { hue } = this;
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = z * size + x;
        const v = (t[i] * 2 + (z > 0 ? t[i - size] : 0) + (z < size - 1 ? t[i + size] : 0)) * 0.25;
        const o = i * 4;
        data[o] = Math.round((1 - Math.exp(-v * 1.5)) * 255);
        const say = hue[o + 3];
        for (let c = 0; c < 3; c += 1) data[o + 1 + c] = say > 1e-4 ? Math.min(255, Math.round((hue[o + c] / say) * 85)) : 85;
      }
    }
    const old = this.uniforms.uGlowMap.value;
    if (old.image.width === size) {
      (old.image.data as Uint8Array).set(data);
      old.needsUpdate = true;
    } else {
      const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      this.uniforms.uGlowMap.value = tex;
      old.dispose();
    }
    const span = this.texel * size;
    this.uniforms.uGlowRect.value.set(this.minX, this.minZ, 1 / span, 1 / span);
  }

  dispose(): void {
    this.uniforms.uGlowMap.value.dispose();
  }
}

/**
 * Patch a MeshStandard/Lambert material: the light map lights the surface (albedo × warm light) and adds
 * a faint albedo-free lift (`air`) so lit districts read hazy and volumetric rather than painted.
 */
export function glowCompile(shader: THREE.WebGLProgramParametersWithUniforms, uniforms: GlowUniforms, gain = 1.6, air = 0.05): void {
  shader.uniforms.uGlowMap = uniforms.uGlowMap;
  shader.uniforms.uGlowRect = uniforms.uGlowRect;
  shader.uniforms.uGlowNight = uniforms.uGlowNight;
  shader.uniforms.uCloudShade = uniforms.uCloudShade;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>
varying vec2 vGlowXZ;
varying float vCloudShade;
uniform vec3 uCloudShade;
float shadeHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9871.13); }
float shadeNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(shadeHash(i), shadeHash(i + vec2(1.0, 0.0)), f.x), mix(shadeHash(i + vec2(0.0, 1.0)), shadeHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`)
    .replace("#include <project_vertex>", `#include <project_vertex>
{
  vec4 glowW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  glowW = instanceMatrix * glowW;
  #endif
  vGlowXZ = (modelMatrix * glowW).xz;
  vCloudShade = 0.0;
  if (uCloudShade.z > 0.001) {
    vec2 at = (vGlowXZ - uCloudShade.xy) * 0.0105;
    vCloudShade = uCloudShade.z * smoothstep(0.52, 0.74, shadeNoise(at) * 0.72 + shadeNoise(at * 2.7 + 9.0) * 0.28);
  }
}`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
#define HAS_GLOW
varying vec2 vGlowXZ;
varying float vCloudShade;
uniform sampler2D uGlowMap;
uniform vec4 uGlowRect;
uniform float uGlowNight;`)
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
diffuseColor.rgb *= 1.0 - vCloudShade * vec3(1.0, 0.92, 0.78);
vec3 glowTint = vec3(1.0);
if (uGlowNight > 0.001) {
  vec4 glowT = texture2D(uGlowMap, (vGlowXZ - uGlowRect.xy) * uGlowRect.zw);
  float glowA = glowT.r;
  glowTint = glowT.gba * 3.0;
  glowA = glowA * glowA * (3.0 - 2.0 * glowA) * uGlowNight;
  // Neon is louder than a lamp
  vec3 glowC = mix(vec3(1.0, 0.54, 0.18), vec3(1.0, 0.84, 0.48), glowA) * glowTint * (1.0 + 1.1 * smoothstep(0.35, 1.3, distance(glowTint, vec3(1.0))));
  totalEmissiveRadiance += glowC * glowA * (diffuseColor.rgb * ${gain.toFixed(2)} + ${air.toFixed(3)});
}`);
}
