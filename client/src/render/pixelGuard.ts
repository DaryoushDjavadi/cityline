/**
 * One broken pixel (not a number, e.g. from a triangle without area) is invisible on its own, but the
 * bloom smears it over a block of hundreds of pixels that turn black. Every lit material is checked where
 * it writes its colour, and the bloom checks once more what it takes in.
 */
import * as THREE from "three";
import type { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Comparisons as well as isnan: some drivers optimise one or the other away. */
const bad = (v: string): string => `(isnan(${v}.r + ${v}.g + ${v}.b) || isinf(${v}.r + ${v}.g + ${v}.b) || !(abs(${v}.r) + abs(${v}.g) + abs(${v}.b) < 6.0e4))`;

THREE.ShaderChunk.opaque_fragment = `
vec3 lit = outgoingLight;
if (${bad("lit")}) {
  lit = diffuseColor.rgb * 0.4;
  if (${bad("lit")}) lit = vec3(0.05);
}
${THREE.ShaderChunk.opaque_fragment.replace("vec4( outgoingLight,", "vec4( lit,")}
if (!(gl_FragColor.a >= 0.0)) gl_FragColor.a = 0.0;
`;

/** Bloom takes in nothing from broken pixels. */
export function guardBloom(bloom: UnrealBloomPass): void {
  const { materialHighPassFilter: filter } = bloom as unknown as { materialHighPassFilter: THREE.ShaderMaterial };
  filter.fragmentShader = filter.fragmentShader.replace(/float v = luminance/, `if (${bad("texel")}) texel = vec4(0.0);\n\t\t\tfloat v = luminance`);
  filter.needsUpdate = true;
}

/** For the pass that writes the picture: a broken pixel takes the colour next to it. */
export const PIXEL_REPAIR = `
      if (${bad("src")}) src = texture2D(tDiffuse, vUv + vec2(0.0015, 0.0));
      if (${bad("src")}) src = texture2D(tDiffuse, vUv + vec2(0.0, 0.003));
      if (${bad("src")}) src = vec4(0.1, 0.1, 0.1, 1.0);
`;
