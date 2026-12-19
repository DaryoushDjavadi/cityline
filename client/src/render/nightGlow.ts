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
}

export class GlowMap {
  readonly uniforms: GlowUniforms;
  private acc = new Float32Array(1);
  private tmp = new Float32Array(1);
  private size = 0;
  private minX = 0;
  private minZ = 0;
  private texel = 1;

  constructor() {
    const tex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
    tex.needsUpdate = true;
    this.uniforms = { uGlowMap: { value: tex }, uGlowRect: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlowNight: { value: 0 } };
  }

  /** Start a new map covering the world square [minX, minX + span] × [minZ, minZ + span]. */
  begin(minX: number, minZ: number, span: number, resolution: number): void {
    const size = Math.max(16, Math.min(256, Math.round(resolution / 4) * 4));
    if (size !== this.size) {
      this.size = size;
      this.acc = new Float32Array(size * size);
      this.tmp = new Float32Array(size * size);
    } else this.acc.fill(0);
    this.minX = minX;
    this.minZ = minZ;
    this.texel = span / size;
  }

  /** Add a soft light pool (world units). */
  splat(x: number, z: number, radius: number, strength: number): void {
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
        this.acc[tz * size + tx] += strength * Math.exp(-d2 * 1.6);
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
    const data = new Uint8Array(size * size);
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const i = z * size + x;
        const v = (t[i] * 2 + (z > 0 ? t[i - size] : 0) + (z < size - 1 ? t[i + size] : 0)) * 0.25;
        data[i] = Math.round((1 - Math.exp(-v * 1.5)) * 255);
      }
    }
    const old = this.uniforms.uGlowMap.value;
    if (old.image.width === size) {
      (old.image.data as Uint8Array).set(data);
      old.needsUpdate = true;
    } else {
      const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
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
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>
varying vec2 vGlowXZ;`)
    .replace("#include <project_vertex>", `#include <project_vertex>
{
  vec4 glowW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  glowW = instanceMatrix * glowW;
  #endif
  vGlowXZ = (modelMatrix * glowW).xz;
}`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
varying vec2 vGlowXZ;
uniform sampler2D uGlowMap;
uniform vec4 uGlowRect;
uniform float uGlowNight;`)
    .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
if (uGlowNight > 0.001) {
  float glowA = texture2D(uGlowMap, (vGlowXZ - uGlowRect.xy) * uGlowRect.zw).r;
  glowA = glowA * glowA * (3.0 - 2.0 * glowA) * uGlowNight;
  vec3 glowC = mix(vec3(1.0, 0.54, 0.18), vec3(1.0, 0.84, 0.48), glowA);
  totalEmissiveRadiance += glowC * glowA * (diffuseColor.rgb * ${gain.toFixed(2)} + ${air.toFixed(3)});
}`);
}
