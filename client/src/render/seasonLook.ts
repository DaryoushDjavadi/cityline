/** Seasons in the shaders: three numbers for the whole city, nothing is rebuilt when they change. */
import type * as THREE from "three";
import type { SeasonMix } from "../../../shared/src/season.ts";

export const seasonUniforms = { uSnow: { value: 0 }, uAutumn: { value: 0 }, uSpring: { value: 0 } };

/** True when something changed enough to be seen. */
export function setSeasonLook(mix: SeasonMix): boolean {
  const u = seasonUniforms;
  if (Math.abs(u.uSnow.value - mix.snow) + Math.abs(u.uAutumn.value - mix.autumn) + Math.abs(u.uSpring.value - mix.spring) < 0.004) return false;
  u.uSnow.value = mix.snow;
  u.uAutumn.value = mix.autumn;
  u.uSpring.value = mix.spring;
  return true;
}

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
type Kind = "ground" | "tree" | "caps";

const SNOW = "vec3(0.80, 0.92, 1.10)";

const GROUND = `
  if (uSnow + uAutumn + uSpring > 0.001) {
    float sgGreen = smoothstep(0.01, 0.06, diffuseColor.g - diffuseColor.r) * smoothstep(0.03, 0.11, diffuseColor.g - diffuseColor.b);
    float sgWide = tNoise(vTerrWorld.xz * 0.045 + 7.0);
    float sgMid = tNoise(vTerrWorld.xz * 0.31 + 3.0);
    float sgLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 sgFall = mix(vec3(0.95, 0.82, 0.22), vec3(1.25, 0.72, 0.2), smoothstep(0.35, 0.75, sgWide)) * (sgLuma * 1.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, sgFall, sgGreen * uAutumn * (0.38 + 0.4 * smoothstep(0.25, 0.7, sgMid)));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94, 1.1, 0.86), sgGreen * uSpring * 0.8);
    float sgFlat = smoothstep(0.5, 0.82, vTerrNorm.y);
    float sgShore = smoothstep(0.35, 1.1, vTerrWorld.y + (sgMid - 0.5) * 0.7);
    float sgLie = smoothstep(0.0, 0.3, uSnow * 1.3 - (sgWide * 0.55 + sgMid * 0.45) * 0.95) * sgFlat * sgShore;
    vec3 sgSnow = mix(vec3(0.64, 0.78, 0.99), ${SNOW}, smoothstep(0.2, 0.75, tNoise(vec2(vTerrWorld.x * 0.2 + vTerrWorld.z * 0.07, vTerrWorld.z * 0.5))));
    diffuseColor.rgb = mix(diffuseColor.rgb, sgSnow, sgLie);
  }`;

const TREE = `
  if (uSnow + uAutumn + uSpring > 0.001) {
    float stLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    float stLeaf = vLeaf * smoothstep(0.0, 0.05, diffuseColor.g - diffuseColor.r);
    vec3 stFall = vTreeId < 0.34 ? vec3(1.9, 1.02, 0.12) : vTreeId < 0.64 ? vec3(1.95, 0.55, 0.09) : vTreeId < 0.82 ? vec3(1.55, 0.26, 0.09) : vec3(1.15, 1.05, 0.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, stFall * (0.1 + stLuma * 1.25), stLeaf * uAutumn);
    vec3 stBloom = vTreeId < 0.3 ? vec3(1.0, 0.5, 0.6) : vec3(1.0, 0.93, 0.88);
    diffuseColor.rgb = mix(diffuseColor.rgb, stBloom * (0.42 + stLuma * 1.5), stLeaf * uSpring * (1.0 - step(0.46, vTreeId)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.6, 0.68) * (0.45 + stLuma * 1.7), stLeaf * uSnow * 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, mix(smoothstep(0.42, 0.62, vSeasonUp + (stLuma - 0.1) * 0.9), smoothstep(0.2, 0.62, vSeasonUp), vLeaf) * smoothstep(0.35, 0.9, uSnow));
  }`;

const CAPS = `
  if (uSnow > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, smoothstep(0.52, 0.8, vSeasonUp) * smoothstep(0.35, 0.9, uSnow));`;

/** Call after the other changes to the shader. The ground needs vTerrWorld, vTerrNorm and tNoise. */
export function seasonCompile(shader: Shader, kind: Kind): void {
  Object.assign(shader.uniforms, seasonUniforms);
  if (kind !== "ground") {
    const tree = kind === "tree";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying float vSeasonUp;${tree ? "\nattribute float aLeaf;\nvarying float vLeaf;\nvarying float vTreeId;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          vec3 up = objectNormal;
          #ifdef USE_INSTANCING
            up = mat3(instanceMatrix) * up;
            ${tree ? "vTreeId = fract(sin(dot(floor(instanceMatrix[3].xz * 4.0), vec2(12.9898, 78.233))) * 43758.5453);" : ""}
          #endif
          vSeasonUp = normalize(mat3(modelMatrix) * up).y;
          ${tree ? "vLeaf = aLeaf;" : ""}
        }`);
  }
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\nuniform float uSnow;\nuniform float uAutumn;\nuniform float uSpring;${kind === "ground" ? "" : "\nvarying float vSeasonUp;"}${kind === "tree" ? "\nvarying float vLeaf;\nvarying float vTreeId;" : ""}`)
    .replace("#include <roughnessmap_fragment>", `${kind === "ground" ? GROUND : kind === "tree" ? TREE : CAPS}\n#include <roughnessmap_fragment>`);
}

/** Snow on everything that looks up, for materials without a change of their own. */
export function seasonCaps<T extends THREE.Material>(material: T, key = "plain"): T {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    seasonCompile(shader, "caps");
  };
  material.customProgramCacheKey = () => `${key}-season-1`;
  return material;
}
