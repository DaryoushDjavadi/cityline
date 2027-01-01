import * as THREE from "three";
import { PIXEL_REPAIR } from "./pixelGuard.ts";
import { WALL_PAINTS } from "./modelStyle.ts";
import type { BiomeId, Climate } from "../../../shared/src/index.ts";
import type { GfxProfile } from "./quality.ts";

const tmp = new THREE.Color();
const tmpB = new THREE.Color();
const cloudDummy = new THREE.Object3D();
const _sunPos = new THREE.Vector3();
const _sunDir = new THREE.Vector3();

/** Default camera azimuth is ~0.58; sun sits front-left in that framing. */
const DEFAULT_AZIMUTH = 0.58;
const DUSK_HEADING = Math.atan2(
  -Math.cos(DEFAULT_AZIMUTH) + 0.62 * Math.sin(DEFAULT_AZIMUTH),
  -Math.sin(DEFAULT_AZIMUTH) - 0.62 * Math.cos(DEFAULT_AZIMUTH),
);

export interface Atmosphere {
  sky: THREE.Mesh;
  skyMaterial: THREE.ShaderMaterial;
  clouds: THREE.InstancedMesh;
  stars: THREE.Points;
  moon: THREE.Mesh;
  /** 0.181: soft additive halo around the moon. */
  moonHalo: THREE.Sprite;
  sunDisc: THREE.Mesh;
}

export function createAtmosphere(): Atmosphere {
  const skyMaterial = skyGradient();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 64, 32), skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -20;

  const cloudGeo = buildDioramaCloudGeometry();
  const clouds = new THREE.InstancedMesh(
    cloudGeo,
    cloudMaterial(),
    18,
  );
  clouds.count = 18;
  clouds.frustumCulled = false;
  clouds.castShadow = false;
  clouds.receiveShadow = false;
  clouds.renderOrder = -5;
  layoutClouds(clouds, new THREE.Vector3(), 0);

  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const p = Math.acos(Math.random() * 0.72);
    const r = 1100;
    starPos[i * 3] = Math.sin(p) * Math.cos(a) * r;
    starPos[i * 3 + 1] = Math.abs(Math.cos(p)) * r + 80;
    starPos[i * 3 + 2] = Math.sin(p) * Math.sin(a) * r;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xf4f0e4, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }),
  );
  stars.frustumCulled = false;
  stars.renderOrder = -18;

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(11, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff4c8 }),
  );
  moon.frustumCulled = false;

  // 0.181: soft moon halo (one additive quad facing the default view is enough; billboarded in applyLook).
  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: moonHaloTexture(),
      color: 0xc8d8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  moonHalo.frustumCulled = false;
  moonHalo.renderOrder = -17;
  moonHalo.visible = false;

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(15, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff0c2, transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false }),
  );
  sunDisc.frustumCulled = false;

  return { sky, skyMaterial, clouds, stars, moon, moonHalo, sunDisc };
}

export function sunElevation(hour: number): number {
  const t = (hour - 5.7) / 13.6;
  return Math.max(0.02, Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
}

export function poseSun(hour: number, target: THREE.Vector3, out = _sunPos): THREE.Vector3 {
  const elev = sunElevation(hour);
  const golden = goldenAmount(hour);
  const height = 16 + elev * 88 - golden * 8;
  const ring = 108 + (1 - elev) * 70;
  return out.set(
    target.x + Math.cos(DUSK_HEADING) * ring,
    height,
    target.z + Math.sin(DUSK_HEADING) * ring,
  );
}

let cachedWaterNormal: THREE.DataTexture | null = null;

/** 0.174: Tileable 128×128 procedural tangent-space normal map for subtle animated water micro-waves (ocean, lakes, rivers, rafting). */
export function waterNormalTexture(): THREE.DataTexture {
  if (cachedWaterNormal) return cachedWaterNormal;
  const size = 128;
  const heights = new Float32Array(size * size);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y += 1) {
    const v = (y / size) * tau;
    for (let x = 0; x < size; x += 1) {
      const u = (x / size) * tau;
      // Periodic multi-directional capillary waves (exact wrap at u,v = 2π)
      const h =
        Math.sin(u * 2 + v * 1) * 0.34 +
        Math.cos(u * 1 - v * 3 + 0.7) * 0.28 +
        Math.sin(u * 4 + v * 3 + 1.4) * 0.18 +
        Math.cos(u * 5 - v * 4 + 2.1) * 0.13 +
        Math.sin(u * 7 + v * 6 + 0.3) * 0.08 +
        Math.cos(u * 9 - v * 7 + 1.9) * 0.05;
      heights[y * size + x] = h;
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 1.65;
  for (let y = 0; y < size; y += 1) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const o = (y * size + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedWaterNormal = tex;
  return tex;
}

export function seaMaterial(): THREE.ShaderMaterial {
  const blank = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
  blank.needsUpdate = true;
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uShade: { value: 1 },
      uNight: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.28, -0.4) },
      uDeep: { value: new THREE.Color(0x17608c) },
      uMid: { value: new THREE.Color(0x2176a4) },
      uShallow: { value: new THREE.Color(0x2c88b2) },
      uLagoon: { value: new THREE.Color(0x7ee8d6) },
      uHorizon: { value: new THREE.Color(0xf0c48a) },
      uLand: { value: blank },
      uMapHalf: { value: 320 },
      uMapExtent: { value: 640 },
      // 0.138.1: shared with the city light map (CityRenderer swaps in its uniforms).
      uGlowMap: { value: blank },
      uGlowRect: { value: new THREE.Vector4(0, 0, 0, 0) },
      uGlowNight: { value: 0 },
      uNormalMap: { value: waterNormalTexture() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 shifted = position;
        float wave = sin(position.x * 0.018 + uTime * 0.28) * 0.09
          + sin(position.z * 0.014 - uTime * 0.22) * 0.06
          + sin(position.x * 0.055 - position.z * 0.04 + uTime * 0.85) * 0.035
          + sin(position.z * 0.07 + position.x * 0.03 - uTime * 0.7) * 0.028;
        shifted.y += wave;
        vNormalW = normalize(vec3(
          -cos(position.x * 0.018 + uTime * 0.28) * 0.018 - cos(position.x * 0.055 - position.z * 0.04 + uTime * 0.85) * 0.055,
          1.0,
          -cos(position.z * 0.014 - uTime * 0.22) * 0.014 - cos(position.z * 0.07 + position.x * 0.03 - uTime * 0.7) * 0.07
        ));
        vec4 world = modelMatrix * vec4(shifted, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uShade;
      uniform float uNight;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uShallow;
      uniform vec3 uLagoon;
      uniform vec3 uHorizon;
      uniform sampler2D uLand;
      uniform float uMapHalf;
      uniform float uMapExtent;
      uniform sampler2D uGlowMap;
      uniform vec4 uGlowRect;
      uniform float uGlowNight;
      uniform sampler2D uNormalMap;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      // 0.169: multi-scale anti-aliased water ripples (macro swell + mid waves + fine close-up shimmer)
      // so near, mid and far zoom keep the exact same cohesive water material without colour/pattern jumps.
      float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      vec2 vgrad(vec2 p, float e) {
        float n0 = vnoise(p);
        return vec2(vnoise(p + vec2(e, 0.0)) - n0, vnoise(p + vec2(0.0, e)) - n0);
      }
      vec2 rippleMulti(vec2 p, float t, float midW, float fineW) {
        // Macro swell: always present at every zoom so far ocean/lakes stay lively, never flat plastic.
        vec2 m1 = vgrad(p * 0.036 + vec2(t * 0.022, t * 0.015), 0.32);
        vec2 m2 = vgrad(p * 0.062 - vec2(t * 0.018, -t * 0.026), 0.32);
        vec2 g = (m1 * 0.62 + m2 * 0.44);
        // Mid waves: smoothly tapered at very far zoom to stay crisp without pixel shimmer.
        if (midW > 0.01) {
          vec2 a = vgrad(p * 0.12 + vec2(t * 0.048, t * 0.031), 0.34);
          vec2 b = vgrad(p * 0.21 - vec2(t * 0.038, -t * 0.055), 0.34);
          g += (a * 0.68 + b * 0.45) * midW;
        }
        // Fine capillary detail: close-up only, zero-mean so average hue/brightness stays identical.
        if (fineW > 0.01) {
          vec2 f1 = vgrad(p * 0.39 + vec2(-t * 0.065, t * 0.045), 0.35);
          g += f1 * 0.32 * fineW;
        }
        return g;
      }
      void main() {
        float dist = length(vWorld.xz);
        vec2 uv = (vWorld.xz + uMapHalf) / max(uMapExtent, 1.0);
        float land = 0.0;
        // Open sea 1, river or lake 0; where a river runs to
        float open = 1.0;
        vec2 flow = vec2(0.0);
        if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
          vec4 shore = texture2D(uLand, uv);
          land = shore.r;
          open = shore.g;
          flow = (shore.ba - 0.5) * 2.0;
        }
        // The Atlantic in the north: darker, greyer, rougher. The south stays tropical.
        float north = 1.0 - smoothstep(-0.95, 0.55, vWorld.z / uMapHalf);
        float camDist = length(cameraPosition - vWorld);
        // Smooth, wide scale weights — no abrupt threshold when zooming in or out.
        float midW = mix(0.32, 1.0, 1.0 - smoothstep(220.0, 920.0, camDist));
        float fineW = 1.0 - smoothstep(55.0, 260.0, camDist);
        float causFade = 1.0 - smoothstep(100.0, 420.0, camDist);
        float nearShore = smoothstep(0.02, 0.42, land);
        float foam = smoothstep(0.16, 0.34, land) * smoothstep(0.52, 0.3, land);
        foam *= 0.5 + 0.5 * sin(uTime * 1.7 + vWorld.x * 0.31 + vWorld.z * 0.27);
        // Rolling whitewater bands that wash onto the beach.
        float surf = smoothstep(0.06, 0.3, land) * smoothstep(0.5, 0.22, land) * open;
        float roll = sin(land * 34.0 - uTime * 2.6 + vWorld.x * 0.09 + vWorld.z * 0.07);
        float wash = surf * smoothstep(0.05, 0.9, roll);
        float lace = surf * smoothstep(0.55, 0.95, sin(land * 52.0 + uTime * 3.1 + vWorld.z * 0.12));
        // 0.180: Subtle organic shoreline foam lip right where shallow water laps the sand.
        float shoreWave = 0.65 + 0.35 * sin(uTime * 1.9 + vWorld.x * 0.24 - vWorld.z * 0.21);
        float shoreLip = smoothstep(0.28, 0.44, land) * (1.0 - smoothstep(0.46, 0.60, land)) * shoreWave * 0.62;
        foam = max(foam * open, max(wash * (0.85 + north * 0.25) + lace * 0.55, shoreLip * mix(0.35, 1.0, open)));
        // Broken up like real foam instead of an even veil
        float torn = vnoise(vWorld.xz * 0.55 + uTime * 0.12) * 0.6 + vnoise(vWorld.xz * 1.7 - uTime * 0.17) * 0.4;
        foam *= mix(1.0, smoothstep(0.24, 0.62, torn + foam * 0.22), 0.8 * (1.0 - smoothstep(140.0, 420.0, camDist)));
        // Depth gradient — translucent turquoise shallows, sunlit shelf, rich mid-blue & deep ocean offshore.
        float box = max(abs(vWorld.x), abs(vWorld.z));
        float offshore = smoothstep(uMapHalf * 0.82, uMapHalf * 2.45, box);
        float shelf = smoothstep(0.0, 0.24, land);
        float innerShallow = smoothstep(0.16, 0.50, land);
        vec3 color = mix(uMid, uDeep * 0.82, offshore);
        color = mix(color, uShallow * 1.08, shelf * 0.62);
        color = mix(color, uLagoon * vec3(0.88, 1.02, 0.98), nearShore * mix(0.68, 0.28, uNight));
        color = mix(color, uLagoon * vec3(0.96, 1.05, 1.0), innerShallow * mix(0.26, 0.08, uNight));
        float grey = dot(color, vec3(0.3, 0.5, 0.2));
        color = mix(color, mix(color, vec3(grey) * vec3(0.62, 1.0, 1.08), 0.55) * 0.72, north);
        color = mix(color, color * vec3(0.86, 1.05, 1.03), (1.0 - north) * nearShore * (1.0 - uNight));
        // Rivers: a calm green-blue with streaks that run with the current
        color = mix(color, mix(uShallow, uMid, 0.35) * vec3(0.86, 1.02, 0.92), (1.0 - open) * 0.6);
        // Multi-scale wave normal (consistent apparent roughness from street level to island overview).
        vec2 rp = rippleMulti(vWorld.xz, uTime, midW, fineW);
        // 0.174: Dual-scrolling mipmapped bump/normal map for crisp, subtle micro-waves & sun glints at every zoom.
        vec2 bmUv1 = vWorld.xz * 0.042 + vec2(uTime * 0.024, uTime * 0.017);
        vec2 bmUv2 = vec2(vWorld.x * 0.071 - vWorld.z * 0.029, vWorld.x * 0.029 + vWorld.z * 0.071) + vec2(-uTime * 0.031, uTime * 0.022);
        vec2 bn1 = texture2D(uNormalMap, bmUv1).xy * 2.0 - 1.0;
        vec2 bn2 = texture2D(uNormalMap, bmUv2).xy * 2.0 - 1.0;
        // From high up the small ripples are finer than a pixel and the sun turned them into a grey grid: keep them calm there
        float high = smoothstep(150.0, 480.0, camDist);
        float bumpW = mix(0.28, 1.0, midW) * (1.0 - 0.85 * high) * (0.85 + north * open * 0.75);
        vec2 bumpXZ = (bn1 * 0.58 + bn2 * 0.42) * 0.24 * bumpW;
        vec3 n = normalize(vNormalW + vec3(rp.x * 0.30 + bumpXZ.x, 0.0, rp.y * 0.30 + bumpXZ.y));
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 sun = normalize(uSunDir);
        vec3 h = normalize(sun + view);
        float spec = pow(max(dot(n, h), 0.0001), 160.0);
        // Soft caustic web in the shallows (day only, gently tapered so far zoom stays clean).
        vec2 cp = vWorld.xz * 0.40;
        float caus = abs(sin(cp.x + uTime * 0.9 + sin(cp.y * 0.8 - uTime * 0.6) * 1.7) * sin(cp.y - uTime * 0.7 + sin(cp.x * 0.9 + uTime * 0.5) * 1.7));
        caus = pow(max(1.0 - caus, 0.0001), 7.2) * nearShore * (1.0 - foam) * causFade * (1.0 - uNight);
        color += vec3(0.86, 1.0, 0.96) * caus * 0.135;
        float speed = length(flow) * (1.0 - open);
        if (speed > 0.05 && camDist < 420.0) {
          // Two layers that take turns, so the pattern never stretches
          float ph0 = fract(uTime * 0.28);
          float ph1 = fract(uTime * 0.28 + 0.5);
          vec2 dir = flow / max(length(flow), 0.001);
          vec2 q = vec2(dot(vWorld.xz, vec2(-dir.y, dir.x)) * 1.1, dot(vWorld.xz, dir) * 0.24);
          float s0 = vnoise(q - vec2(0.0, ph0 * 1.9));
          float s1 = vnoise(q + 17.3 - vec2(0.0, ph1 * 1.9));
          float run = mix(s0, s1, abs(ph0 * 2.0 - 1.0));
          float fade = speed * (1.0 - smoothstep(160.0, 420.0, camDist));
          color *= 1.0 + (run - 0.5) * 0.3 * fade;
          foam = max(foam, smoothstep(0.74, 0.9, run) * 0.34 * fade);
        }
        // White horses out on the rough sea
        float gust = vnoise(vWorld.xz * 0.045 + vec2(uTime * 0.05, uTime * 0.09));
        float crest = vnoise(vec2(vWorld.x * 0.3 + uTime * 0.16, vWorld.z * 1.05 - uTime * 0.7));
        float froth = vnoise(vWorld.xz * vec2(1.3, 2.6) + uTime * vec2(0.2, -0.6));
        float horses = smoothstep(0.7, 0.92, crest * 0.7 + gust * 0.3 - 0.02) * smoothstep(0.2, 0.62, froth) * north * open * (1.0 - nearShore) * (1.0 - smoothstep(140.0, 420.0, camDist));
        foam = max(foam, horses * 0.8);
        // Zero-mean wave luminance modulation keeps surface texture readable at every zoom without colour shift.
        // Aus großer Höhe ruhig: das Wellenmuster sah sonst wie grauer Nebel aus.
        float calm = 1.0 - 0.8 * smoothstep(160.0, 700.0, camDist);
        color *= 1.0 + clamp((rp.x + rp.y) * 0.12, -0.095, 0.095) * calm;
        vec2 sunXZ = normalize(sun.xz + vec2(0.0001));
        float along = dot(normalize(vWorld.xz + vec2(0.0001)), sunXZ);
        vec2 acrossV = vWorld.xz - sunXZ * dot(vWorld.xz, sunXZ);
        float streak = exp(-dot(acrossV, acrossV) * 0.00022) * smoothstep(0.1, 0.65, along)
          * (1.0 - smoothstep(480.0, 1500.0, dist));
        vec3 glitter = mix(vec3(1.0, 0.92, 0.72), vec3(0.78, 0.88, 1.0), uNight);
        float microSpec = pow(max(dot(n, h), 0.0001), 44.0) * bumpW;
        color += glitter * ((spec * 0.30 + microSpec * 0.08) * (1.0 - 0.6 * high) * (1.0 - smoothstep(480.0, 1450.0, dist)) + streak * mix(0.085, 0.032, uNight));
        // Night: smooth moon reflection and shimmering column across all zoom levels.
        vec3 camFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec2 fwdXZ = normalize(camFwd.xz + vec2(0.0001));
        vec3 moon = normalize(vec3(fwdXZ.x * 0.86, 0.36, fwdXZ.y * 0.86));
        vec3 nMoon = normalize(vNormalW + vec3(rp.x * 0.22, 0.0, rp.y * 0.22));
        vec3 refl = reflect(-view, nMoon);
        float moonDot = max(dot(refl, moon), 0.0001);
        float moonVis = smoothstep(45.0, 220.0, camDist);
        float moonLobe = (pow(moonDot, 68.0) * 0.3 + pow(moonDot, 12.0) * 0.015) * moonVis * calm;
        color += vec3(0.75, 0.84, 1.0) * moonLobe * uNight;
        vec3 rayN = normalize(vWorld - cameraPosition);
        vec2 hv = normalize(rayN.xz + vec2(0.0001));
        vec2 moonAz = vec2(fwdXZ.x * 0.978 - fwdXZ.y * 0.208, fwdXZ.x * 0.208 + fwdXZ.y * 0.978);
        float az = dot(hv, moonAz) + (rp.x + rp.y) * 0.03;
        float column = pow(clamp(az, 0.0001, 1.0), 250.0);
        float band = smoothstep(0.75, 0.08, -rayN.y);
        float glint = 0.48 + 0.52 * smoothstep(0.15, 0.6, sin(vWorld.x * 0.85 + vWorld.z * 1.2 + uTime * 1.6 + rp.x * 16.0));
        color += vec3(0.78, 0.86, 1.0) * column * band * glint * moonVis * uNight * 0.2;
        // Moonlit sky in the water: night sea never goes flat black, ripples stay readable at every zoom.
        float ndv = clamp(dot(n, view), 0.22, 1.0);
        float nightSheen = pow(1.0 - ndv, 2.8);
        color += vec3(0.02, 0.05, 0.11) * uNight * (0.42 + nightSheen * 0.3);
        // Night: warm city lights spill onto the water near the shore, shimmering on the ripples.
        if (uGlowNight > 0.001) {
          vec4 gt = texture2D(uGlowMap, (vWorld.xz + rp * 8.5 - uGlowRect.xy) * uGlowRect.zw);
          float g = gt.r;
          float shimmer = 0.58 + 0.42 * sin(vWorld.z * 0.6 + rp.x * 12.0 + uTime * 1.3);
          color += vec3(1.0, 0.70, 0.36) * gt.gba * 3.0 * g * (0.38 + 0.62 * g) * shimmer * uGlowNight * 0.68;
        }
        // Specular sparkle on breaking crests near the shore.
        color += vec3(0.92, 0.97, 1.0) * wash * mix(0.18, 0.05, uNight) * (0.4 + 0.6 * spec);
        color = mix(color, vec3(0.95, 0.98, 1.0), foam * mix(0.62, 0.18, uNight));
        vec3 ray = normalize(vWorld - cameraPosition);
        float horizonFade = smoothstep(0.002, -0.003, ray.y) * smoothstep(1400.0, 2700.0, dist);
        // The open sea gets lighter with distance and meets the sky softly instead of in a dark navy band.
        color = mix(color, mix(uMid, uHorizon, 0.55), smoothstep(450.0, 2600.0, dist) * mix(0.62, 0.10, uNight));
        vec3 hazeCol = mix(uDeep, uHorizon, mix(0.28, 0.08, uNight));
        color = mix(color, hazeCol, horizonFade * mix(0.12, 0.06, uNight));
        // Angle-stabilised Fresnel: prevents close grazing zoom from bleaching the water pale relative to far overview.
        float fresnel = pow(1.0 - ndv, 3.2);
        color = mix(color, mix(uMid, uShallow, 0.55), fresnel * 0.12 * (1.0 - uNight * 0.65));
        color *= uShade;
        gl_FragColor = vec4(color, 1.0);
        // Without the bloom composer (low/mobile) this renders straight to the screen:
        // apply tone mapping + sRGB like the built-in materials (no-ops into the composer's target).
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

interface BiomeMood {
  zenith: number;
  horizon: number;
  fog: number;
  hemi: number;
  ground: number;
  sun: number;
  sunBoost: number;
  fill: number;
  seaDeep: number;
  seaMid: number;
  seaShallow: number;
  seaLagoon: number;
  seaHorizon: number;
}

const BIOME_MOODS: Record<BiomeId, BiomeMood> = {
  temperate: {
    zenith: 0x3282c8, horizon: 0xf4e8d2, fog: 0xdfeae9, hemi: 0xfff5e2, ground: 0x566e4e,
    sun: 0xffecc8, sunBoost: 0.03, fill: 0x98b4e4,
    seaDeep: 0x135484, seaMid: 0x1c74a4, seaShallow: 0x2e98be, seaLagoon: 0x7ae8d6, seaHorizon: 0x7abcc8,
  },
  arid: {
    zenith: 0x2874be, horizon: 0xfbd8b2, fog: 0xf2dcc2, hemi: 0xfff1ce, ground: 0x9e6e42,
    sun: 0xffeab2, sunBoost: 0.12, fill: 0xb0b6d6,
    seaDeep: 0x145880, seaMid: 0x1e7c9e, seaShallow: 0x3ca8b8, seaLagoon: 0x78e4c8, seaHorizon: 0xa6c8c2,
  },
  alpine: {
    zenith: 0x1d64bc, horizon: 0xe0f0fc, fog: 0xd4e6f4, hemi: 0xf2f8ff, ground: 0x4a6266,
    sun: 0xfff6e6, sunBoost: 0.07, fill: 0x86ace6,
    seaDeep: 0x0d4076, seaMid: 0x16629c, seaShallow: 0x2c90c6, seaLagoon: 0x7edef2, seaHorizon: 0x86c0da,
  },
  tropical: {
    zenith: 0x1c86d2, horizon: 0xf7efd6, fog: 0xdaf2ec, hemi: 0xfff8e0, ground: 0x427848,
    sun: 0xfff0c0, sunBoost: 0.09, fill: 0x8cc0e4,
    seaDeep: 0x0a6086, seaMid: 0x1094b0, seaShallow: 0x24c8d0, seaLagoon: 0x66fae4, seaHorizon: 0x74dad8,
  },
  archipelago: {
    zenith: 0x2686d4, horizon: 0xeaf4f0, fog: 0xdaf0ee, hemi: 0xf8faf2, ground: 0x507260,
    sun: 0xfff2d4, sunBoost: 0.06, fill: 0x8ebce6,
    seaDeep: 0x105c8c, seaMid: 0x1884b4, seaShallow: 0x2cb4d0, seaLagoon: 0x80f6e6, seaHorizon: 0x7eccda,
  },
};

/** The warm sun of some climates turns white snow into sand: its colour is balanced so that it looks as white there as in the alps. */
export function snowBalance(biome: BiomeId): THREE.Color {
  const light = (mood: BiomeMood) => new THREE.Color(mood.sun).multiplyScalar(0.6).add(new THREE.Color(mood.hemi).multiplyScalar(0.4));
  const here = light(BIOME_MOODS[biome] ?? BIOME_MOODS.temperate);
  const there = light(BIOME_MOODS.alpine);
  const out = new THREE.Color(there.r / here.r, there.g / here.g, there.b / here.b);
  // Not all the way: at night the light is the same everywhere, and the snow would turn blue
  return out.multiplyScalar(3 / (out.r + out.g + out.b)).lerp(new THREE.Color(1, 1, 1), 0.4);
}

export function applyLook(
  climate: Climate,
  hemi: THREE.HemisphereLight,
  sun: THREE.DirectionalLight,
  fill: THREE.DirectionalLight,
  fog: THREE.Fog,
  skyMaterial: THREE.ShaderMaterial,
  seaMaterial: THREE.ShaderMaterial,
  clouds: THREE.InstancedMesh,
  stars: THREE.Points,
  moon: THREE.Mesh,
  moonHalo: THREE.Sprite,
  sunDisc: THREE.Mesh,
  target: THREE.Vector3,
  quality: GfxProfile,
  biome: BiomeId = "temperate",
  stormIntensity = 0,
  lightningFlash = 0,
): { nightLit: boolean; exposure: number } {
  const mood = BIOME_MOODS[biome] ?? BIOME_MOODS.temperate;
  const day = climate.daylight;
  const rainy = climate.weather === "rain";
  const cloudy = climate.weather === "cloud" || rainy;
  const storm = climate.extra === "storm";
  const foggy = climate.extra === "fog";
  const dawnAmt = dawnAmount(climate.hour);
  const duskAmt = duskAmount(climate.hour);
  const goldenAmt = Math.max(dawnAmt, duskAmt);
  // Smooth 0..1 night blend (dusk 19:00–21:00, dawn 04:45–06:45) – continuous, no hard jumps.
  const nightAmt = nightAmount(climate.hour);
  const night = nightAmt > 0.65;
  const elev = sunElevation(climate.hour);

  // 0.154 + 0.156: biome-tuned diorama sky & fresh slate-blue rain / golden-hour palette.
  const dayZenith = rainy
    ? tmp.set(0x587a9e)
    : tmp.set(mood.zenith).lerp(mixB.set(0x4d73b4), dawnAmt * 0.78).lerp(mixB.set(0x2a4b90), duskAmt * 0.86);
  const dayHorizon = rainy
    ? tmpB.set(0x9db7cc)
    : tmpB.set(mood.horizon).lerp(mixB.set(0xfbc69a), dawnAmt * 0.94).lerp(mixB.set(0xf69850), duskAmt * 0.96);
  if (storm || stormIntensity > 0.02) {
    const si = Math.max(storm ? 0.65 : 0, stormIntensity);
    // 0.303.47: darker storm sky, especially the zenith seen from high up; horizon stays readable (plum, not black).
    dayZenith.lerp(mixB.set(0x2a2433), Math.min(0.97, 0.72 + si * 0.28));
    dayHorizon.lerp(mixB.set(0x4a4252), Math.min(0.9, 0.5 + si * 0.36));
  } else if (foggy) {
    dayZenith.lerp(mixB.set(0xb6c4cc), 0.8);
    dayHorizon.lerp(mixB.set(0xdde3e2), 0.85);
  }
  const zenith = dayZenith.lerp(NIGHT.zenith, nightAmt);
  const horizon = dayHorizon.lerp(rainy ? NIGHT.zenith : NIGHT.horizon, nightAmt);
  if (lightningFlash > 0.02) {
    zenith.lerp(mixB.set(0xdcf0ff), lightningFlash * 0.62);
    horizon.lerp(mixB.set(0xe8f6ff), lightningFlash * 0.52);
  }

  skyMaterial.uniforms.uZenith.value.copy(zenith);
  skyMaterial.uniforms.uHorizon.value.copy(horizon);
  skyMaterial.uniforms.uNight.value = nightAmt;
  skyMaterial.uniforms.uVeil.value = foggy ? 0.88 : storm ? 0.3 : 0;
  skyMaterial.uniforms.uDay.value = rainy || foggy ? 0 : (1 - nightAmt) * (1 - goldenAmt) * (cloudy ? 0.55 : 1);
  skyMaterial.uniforms.uHaze.value = rainy ? 0.28 : cloudy ? 0.32 : 0.04 + goldenAmt * 0.11;
  skyMaterial.uniforms.uGlow.value = (rainy ? 0.18 : 0.45 + goldenAmt * 0.6) * (1 - nightAmt) + 0.04 * nightAmt;
  // 0.181: golden-hour warmth band + dusk rose/violet belt + moonlit halo direction.
  skyMaterial.uniforms.uGolden.value = goldenAmt * (rainy ? 0.35 : 1);
  skyMaterial.uniforms.uTwilight.value = twilightAmount(climate.hour) * (rainy ? 0.3 : cloudy ? 0.6 : 1);

  const sunPos = poseSun(climate.hour, target, _sunPos);
  sun.position.copy(sunPos);
  sun.target.position.copy(target);
  sun.target.updateMatrixWorld();
  const sunDir = _sunDir.copy(sunPos).sub(target).normalize();
  skyMaterial.uniforms.uSunDir.value.copy(sunDir);

  const dayFog = rainy
    ? 0x8aa6be
    : mixA.set(mood.fog).lerp(mixB.set(0xf2c69c), dawnAmt * 0.68).lerp(mixB.set(0xeea972), duskAmt * 0.74).getHex();
  fog.color.copy(mixHex(dayFog, NIGHT.fog, nightAmt));
  fog.near = rainy ? 380 : lerp(4200, 1400, nightAmt);
  fog.far = rainy ? 1580 : lerp(9000, 4200, nightAmt);
  // 0.303.48: heavy storm also darkens and greys the ground-level light and pulls in grey fog.
  const stormAmt = storm || stormIntensity > 0.02 ? Math.max(storm ? 0.65 : 0, stormIntensity) * (1 - nightAmt) : 0;
  if (stormAmt > 0) {
    fog.color.lerp(mixB.set(0x55505e), Math.min(0.75, stormAmt * 0.85));
    fog.near = lerp(fog.near, 70, Math.min(1, stormAmt));
    fog.far = lerp(fog.far, 620, Math.min(1, stormAmt));
  }

  const dayHemi = rainy
    ? 0xd2e2f2
    : mixA.set(mood.hemi).lerp(mixB.set(0xffd4aa), dawnAmt * 0.78).lerp(mixB.set(0xffc686), duskAmt * 0.84).getHex();
  hemi.color.copy(mixHex(dayHemi, NIGHT.hemi, nightAmt));
  hemi.groundColor.copy(mixHex(rainy ? 0x4b5e5a : mood.ground, NIGHT.ground, nightAmt));
  if (stormAmt > 0) {
    hemi.color.lerp(mixB.set(0x8d8a99), Math.min(0.7, stormAmt * 0.8));
    hemi.groundColor.lerp(mixB.set(0x3a3842), Math.min(0.6, stormAmt * 0.7));
  }
  // Crisp cool-slate rain & cool-indigo night ambience so warm windows and street lamps pop.
  // Nacht bewusst hell (Mondlicht): Figuren und Bäume sollen Farbe behalten.
  hemi.intensity = lerp(rainy ? 1.5 : 1.7 + (1 - goldenAmt) * 0.25, 1.5, nightAmt) * (1 - stormIntensity * 0.34) * (1 - stormAmt * 0.42) + lightningFlash * 1.65;

  const sunDay = rainy
    ? 0xc8dcf0
    : mixA
        .set(mood.sun)
        .lerp(mixB.set(0xffc992), dawnAmt * 0.86)
        .lerp(mixB.set(0xff9642), duskAmt * 0.95)
        .getHex();
  sun.color.copy(mixHex(sunDay, NIGHT.moon, nightAmt));
  sun.intensity = lerp(2.5 + mood.sunBoost + elev * 0.7 + goldenAmt * 0.6, 1.3, nightAmt) * (storm ? 0.42 : rainy ? 0.62 : foggy ? 0.55 : cloudy ? 0.8 : 1);
  if (stormAmt > 0) {
    sun.intensity *= 1 - stormAmt * 0.45;
    sun.color.lerp(mixB.set(0xb9bcc8), Math.min(0.7, stormAmt * 0.8));
  }
  sun.castShadow = quality.shadows && !night;

  fill.position.set(target.x - sunDir.x * 80, 36, target.z - sunDir.z * 80);
  fill.target.position.copy(target);
  fill.target.updateMatrixWorld();
  // Soft cool bluish-violet fill light for diorama shadows (warms slightly with twilight violet at dawn/dusk).
  const dayFill = rainy
    ? 0x7e9cc4
    : mixA.set(mood.fill).lerp(mixB.set(0x8e9ad6), goldenAmt * 0.68).getHex();
  fill.color.copy(mixHex(dayFill, NIGHT.fill, nightAmt));
  fill.intensity = lerp(rainy ? 0.52 : 0.56 - goldenAmt * 0.06, 0.55, nightAmt);
  if (stormAmt > 0) fill.intensity *= 1 - stormAmt * 0.4;

  seaMaterial.uniforms.uSunDir.value.copy(sunDir);
  seaMaterial.uniforms.uNight.value = nightAmt;
  seaMaterial.uniforms.uShade.value = lerp(rainy ? 0.84 : 1, 0.36, nightAmt);
  seaMaterial.uniforms.uDeep.value.copy(mixHex(mood.seaDeep, NIGHT.seaDeep, nightAmt));
  seaMaterial.uniforms.uMid.value.copy(mixHex(mood.seaMid, NIGHT.seaMid, nightAmt));
  seaMaterial.uniforms.uShallow.value.copy(mixHex(mood.seaShallow, NIGHT.seaShallow, nightAmt));
  seaMaterial.uniforms.uLagoon.value.copy(mixHex(mood.seaLagoon, NIGHT.lagoon, nightAmt));
  const daySeaHorizon = mixA.set(mood.seaHorizon).lerp(mixB.set(0xf2b982), dawnAmt * 0.85).lerp(mixB.set(0xefa262), duskAmt * 0.9).getHex();
  seaMaterial.uniforms.uHorizon.value.copy(mixHex(daySeaHorizon, NIGHT.seaHorizon, nightAmt));

  clouds.visible = quality.clouds;
  const cloudMat = clouds.material as THREE.MeshBasicMaterial;
  const cloudLight = cloudMat.userData as CloudLight;
  cloudLight.uSun.value.copy(sunDir);
  cloudLight.uSoft.value = rainy ? 0.25 : cloudy ? 0.6 : 1;
  cloudLight.uShadow.value.set(0xa9b9d6).lerp(mixB.set(0x9a6fa8), goldenAmt * 0.9);
  const dawnRose = mixA.set(0xfffaf2).lerp(mixB.set(0xffcfb0), dawnAmt * 0.88).lerp(mixB.set(0xffb48a), duskAmt * 0.92);
  if (rainy) dawnRose.lerp(mixB.set(0x9ca6b6), 0.55);
  else if (cloudy) dawnRose.lerp(mixB.set(0xd2d8e0), 0.35);
  cloudMat.color.copy(mixHex(dawnRose.getHex(), 0x263254, nightAmt));
  cloudMat.opacity = lerp(cloudy ? 0.9 : 0.84, 0.42, nightAmt);

  const starMat = stars.material as THREE.PointsMaterial;
  stars.visible = quality.stars && nightAmt > 0.15 && !cloudy;
  starMat.opacity = smooth(0.15, 0.85, nightAmt) * 0.95;

  moon.visible = nightAmt > 0.35 && !rainy;
  moon.position.set(target.x - sunDir.x * 340, 250, target.z - sunDir.z * 340);
  moonHalo.visible = moon.visible && quality.stars;
  moonHalo.position.copy(moon.position);
  moonHalo.scale.set(64, 64, 1);
  moonHalo.material.opacity = 0.55 * smooth(0.35, 0.9, nightAmt);
  skyMaterial.uniforms.uMoonDir.value.copy(moon.position).sub(target).normalize();

  sunDisc.visible = nightAmt < 0.55 && elev > 0.03 && !rainy;
  sunDisc.position.copy(target).addScaledVector(sunDir, 900);
  const sunDiscMat = sunDisc.material as THREE.MeshBasicMaterial;
  sunDiscMat.color.copy(mixA.set(0xffeec0).lerp(mixB.set(0xffbd66), goldenAmt * 0.85));
  sunDiscMat.opacity = 0.9 * (1 - smooth(0.15, 0.55, nightAmt));

  return {
    nightLit: nightAmt > 0.12 || goldenAmt > 0.55 || day < 0.28 || rainy,
    exposure: lerp(rainy ? 0.98 : 1.01 + goldenAmt * 0.05, 0.98, nightAmt) * (1 - stormAmt * 0.2),
  };
}

/** 0.142: deep Zlín night blue / indigo — strong cool contrast to warm amber windows and street lamps. */
const NIGHT = {
  zenith: new THREE.Color(0x0e1c48),
  horizon: new THREE.Color(0x4a64a8),
  fog: 0x2a3d70,
  hemi: 0x9db4f4,
  ground: 0x3c4e74,
  moon: 0xb2ccf8,
  fill: 0x6282d6,
  // Deep indigo night sea coupled to ambient moonlight (no glowing unlit blue).
  seaDeep: 0x0a2450,
  seaMid: 0x123a6e,
  seaShallow: 0x1d5a8a,
  lagoon: 0x2c7c9c,
  seaHorizon: 0x1a2c5a,
};

const mixA = new THREE.Color();
const mixB = new THREE.Color();
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function mixHex(day: number, night: number, t: number): THREE.Color {
  return mixA.set(day).lerp(mixB.set(night), t).clone();
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** 0 = day … 1 = full night, smooth through dusk and dawn. */
export function nightAmount(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 12) return smooth(19.0, 21.0, h);
  return 1 - smooth(4.8, 6.8, h);
}

/** Smooth bell curve for sunrise / morning twilight (peaks ~06:25). */
export function dawnAmount(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return smooth(4.6, 6.3, h) * (1 - smooth(6.5, 8.6, h));
}

/** Smooth bell curve for sunset / evening golden hour (peaks ~18:15). */
export function duskAmount(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  return smooth(15.8, 18.1, h) * (1 - smooth(18.5, 20.5, h));
}

export function goldenAmount(hour: number): number {
  return Math.max(dawnAmount(hour), duskAmount(hour));
}

/** 0.181: blue-hour / twilight belt (after sunset ~18:45–20:40, before sunrise ~04:30–06:10). */
export function twilightAmount(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 12) return smooth(18.0, 19.3, h) * (1 - smooth(19.9, 21.2, h));
  return smooth(4.2, 5.2, h) * (1 - smooth(5.9, 6.9, h));
}

export const COLOR_GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    uWarm: { value: 0.075 },
    uContrast: { value: 1.035 },
    uSat: { value: 1.055 },
    uVignette: { value: 0.12 },
    uStorm: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uWarm;
    uniform float uContrast;
    uniform float uSat;
    uniform float uVignette;
    uniform float uStorm;
    varying vec2 vUv;
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      ${PIXEL_REPAIR}
      vec3 color = src.rgb;
      // Subtle warm daylight split-tint and crisp filmic contrast
      color *= vec3(1.0 + uWarm * 0.15, 1.0 + uWarm * 0.03, 1.0 - uWarm * 0.09);
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSat);
      color = max(vec3(0.0), (color - 0.5) * uContrast + 0.5);
      // 0.303.48: heavy storm desaturates and darkens the whole frame, also close to the ground.
      if (uStorm > 0.001) {
        float sl = dot(color, vec3(0.2126, 0.7152, 0.0722));
        color = mix(color, vec3(sl), 0.62 * uStorm);
        color *= 1.0 - 0.3 * uStorm;
        color = mix(color, color * vec3(0.9, 0.93, 1.0), uStorm);
      }
      float r = length(vUv - 0.5);
      color *= 1.0 - smoothstep(0.48, 0.98, r) * uVignette;
      gl_FragColor = vec4(color, src.a);
    }
  `,
};

export function nightWindowCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uNightWindows = { value: 0 };
  shader.uniforms.uWalls = { value: WALL_PAINTS.map((hex) => new THREE.Color(hex)) };
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
       attribute float aWindow;
       #define WALLS ${WALL_PAINTS.length}.0
       uniform vec3 uWalls[${WALL_PAINTS.length}];
       varying float vWindow;
       varying vec3 vWinWorld;`,
    )
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
       {
         vWindow = aWindow < 1.5 ? aWindow : 0.0;
         #if defined(USE_INSTANCING) && defined(USE_INSTANCING_COLOR)
         if (aWindow > 1.5) {
           // Every house has its own coat of paint, fixed by where it stands
           vec2 spot = floor(instanceMatrix[3].xz * 0.1 + 0.5);
           float pick = fract(sin(dot(spot, vec2(12.9898, 78.233))) * 43758.5453) * WALLS;
           vColor.xyz = uWalls[int(min(pick, WALLS - 1.0))] * instanceColor.xyz;
         }
         #endif
         vec4 winW = vec4(transformed, 1.0);
         #ifdef USE_INSTANCING
         winW = instanceMatrix * winW;
         #endif
         vWinWorld = (modelMatrix * winW).xyz;
       }`,
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <common>",
    `#include <common>
     uniform float uNightWindows;
     varying float vWindow;
     varying vec3 vWinWorld;`,
  ).replace(
    "#include <emissivemap_fragment>",
    `#include <emissivemap_fragment>
     float windowMask = step(0.5, vWindow);
     if (windowMask > 0.5 && uNightWindows > 0.001) {
       // 0.142: per-room Zlín window variation — dark rooms, deep amber, warm gold and soft cream.
       vec3 room = floor(vWinWorld / vec3(1.15, 1.65, 1.15));
       float h = fract(sin(dot(room, vec3(127.1, 311.7, 74.7))) * 43758.5453);
       float litRoom = step(0.20, h);
       vec3 deepAmber = vec3(1.0, 0.58, 0.18);
       vec3 warmGold = vec3(1.0, 0.78, 0.34);
       vec3 softCream = vec3(1.0, 0.92, 0.68);
       vec3 lamp = h < 0.42 ? deepAmber : (h < 0.86 ? warmGold : softCream);
       #ifdef HAS_GLOW
       // Shopping quarters: every other window in the colour of its neon street
       lamp = mix(lamp, min(lamp * glowTint, vec3(1.25)), step(0.45, fract(h * 53.7)) * 0.85);
       #endif
       float glowGain = mix(0.85, 1.38, fract(h * 17.3));
       vec3 darkPane = vec3(0.08, 0.14, 0.28);
       vec3 targetCol = mix(darkPane, lamp, litRoom);
       diffuseColor.rgb = mix(diffuseColor.rgb, targetCol, uNightWindows);
       totalEmissiveRadiance += lamp * litRoom * uNightWindows * 2.65 * glowGain;
     }`,
  );
}

export function skyGradient(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x4a90c8) },
      uHorizon: { value: new THREE.Color(0xf6d09a) },
      uNight: { value: 0 },
      uDay: { value: 0 },
      uHaze: { value: 0.1 },
      uVeil: { value: 0 },
      uGlow: { value: 0.7 },
      uSunDir: { value: new THREE.Vector3(0.6, 0.25, -0.4) },
      uGolden: { value: 0 },
      uTwilight: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      /** Northern lights, 0…1; some nights only. */
      uAurora: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform float uNight;
      uniform float uDay;
      uniform float uHaze;
      uniform float uVeil;
      uniform float uGlow;
      uniform vec3 uSunDir;
      uniform float uGolden;
      uniform float uTwilight;
      uniform vec3 uMoonDir;
      uniform float uTime;
      uniform float uAurora;
      varying vec3 vWorld;
      float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec3 ray = normalize(vWorld - cameraPosition);
        float h = ray.y;
        float band = pow(clamp((h + 0.18) / 0.72, 0.0001, 1.0), 0.72);
        vec3 color = mix(uHorizon, uZenith, band);
        // Clear day: pale at the horizon, then quickly into a real blue. A straight mix of cream and blue is grey.
        float rise = clamp(h / 0.62, 0.0, 1.0);
        vec3 fresh = mix(mix(vec3(0.46, 0.76, 1.02), uHorizon, 0.10), vec3(0.15, 0.46, 0.94), smoothstep(0.0, 0.30, rise));
        fresh = mix(fresh, uZenith * vec3(0.86, 0.98, 1.16), smoothstep(0.22, 1.0, rise));
        color = mix(color, fresh, uDay);
        vec3 sun = normalize(uSunDir);
        float sunDot = max(dot(ray, sun), 0.0001);
        float glow = pow(sunDot, 18.0) * uGlow * (1.0 - uNight);
        float halo = pow(sunDot, 5.5) * 0.11 * uGlow * (1.0 - uNight);
        float low = pow(max(1.0 - clamp(h + 0.04, 0.0, 1.0), 0.0001), 4.2);
        color += vec3(1.0, 0.76, 0.40) * glow * 0.42;
        color += vec3(1.0, 0.82, 0.52) * halo * low;
        color = mix(color, uHorizon, uHaze * (1.0 - band) * 0.04);
        color = mix(color, vec3(0.16, 0.20, 0.44), uNight * 0.16 * (1.0 - smoothstep(0.0, 0.6, h)));
        // 0.181: golden hour — warm amber horizon band concentrated toward the sun side.
        float sunSide = 0.45 + 0.55 * max(dot(normalize(vec3(ray.x, 0.0, ray.z) + vec3(0.0001)), normalize(vec3(sun.x, 0.0, sun.z) + vec3(0.0001))), 0.0);
        float lowBand = pow(max(1.0 - clamp(h + 0.02, 0.0, 1.0), 0.0001), 2.6);
        color += vec3(1.0, 0.52, 0.22) * lowBand * uGolden * sunSide * 0.24 * (1.0 - uNight * 0.6);
        // Sunset: a glowing red line where the sun goes, fading into rose on the way up
        float ember = pow(max(1.0 - clamp(h * 2.2, 0.0, 1.0), 0.0001), 3.0) * uGolden * smoothstep(0.55, 1.0, sunSide);
        color = mix(color, vec3(1.0, 0.36, 0.20), ember * 0.55 * (1.0 - uNight));
        color = mix(color, vec3(0.95, 0.50, 0.58), smoothstep(0.10, 0.30, h) * (1.0 - smoothstep(0.30, 0.62, h)) * uGolden * (0.16 + 0.24 * sunSide) * (1.0 - uNight));
        // 0.181: twilight — rosy belt just above the horizon fading into violet higher up (blue hour).
        float roseBelt = smoothstep(-0.02, 0.10, h) * (1.0 - smoothstep(0.16, 0.40, h));
        float violetBelt = smoothstep(0.18, 0.42, h) * (1.0 - smoothstep(0.45, 0.85, h));
        color = mix(color, vec3(0.86, 0.46, 0.56), roseBelt * uTwilight * (0.35 + 0.35 * sunSide));
        color = mix(color, vec3(0.36, 0.30, 0.62), violetBelt * uTwilight * 0.30);
        // 0.181: cool moonlit halo in the night sky opposite the sun.
        float moonDot = max(dot(ray, normalize(uMoonDir)), 0.0);
        color += vec3(0.42, 0.52, 0.82) * pow(moonDot, 6.0) * 0.16 * uNight;
        // Weiche Schleierwolken und Sterne, direkt im Himmel (auch auf schwachen Geräten sichtbar).
        float up = smoothstep(0.02, 0.22, h);
        vec2 cuv = ray.xz / max(h + 0.18, 0.12);
        float cloud = skyNoise(cuv * 1.3) * 0.6 + skyNoise(cuv * 3.1 + 17.0) * 0.3 + skyNoise(cuv * 7.0 + 5.0) * 0.1;
        cloud = smoothstep(0.52, 0.82, cloud) * up;
        // In the evening the veils catch fire towards the sun and turn violet away from it
        vec3 veilDay = mix(vec3(1.0, 0.98, 0.95), mix(vec3(0.80, 0.52, 0.76), vec3(1.0, 0.48, 0.24), smoothstep(0.5, 0.98, sunSide)), clamp(uGolden * 1.15, 0.0, 1.0));
        color = mix(color, mix(veilDay, vec3(0.10, 0.13, 0.27), uNight), cloud * (0.55 + 0.27 * uGolden) * (1.0 - 0.35 * uNight));
        vec2 suv = vec2(atan(ray.z, ray.x) * 90.0, asin(clamp(h, -1.0, 1.0)) * 90.0);
        vec2 cell = floor(suv);
        if (uNight > 0.05) {
          float pickStar = skyHash(cell);
          // Milky Way: a band across the sky with dust in it, and more stars than elsewhere
          float across = dot(ray, vec3(0.52, 0.46, -0.72));
          vec2 along = vec2(dot(ray, vec3(0.81, -0.02, 0.58)), across) * 5.0;
          float dust = skyNoise(along * vec2(1.0, 2.2) + 3.0) * 0.6 + skyNoise(along * 3.4) * 0.4;
          float milky = exp(-across * across * 26.0) * (0.35 + 0.95 * dust) * (1.0 - 0.6 * exp(-across * across * 420.0) * smoothstep(0.35, 0.7, dust));
          float bright = step(0.9965, pickStar);
          float seen = step(0.985 - milky * 0.022, pickStar);
          float spark = 1.0 - smoothstep(0.06, 0.26 + bright * 0.16, length(fract(suv) - 0.5));
          float twinkle = 0.72 + 0.28 * sin(uTime * (1.4 + pickStar * 90.0 - 88.0) + pickStar * 900.0);
          vec3 tone = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.90, 0.74), fract(pickStar * 731.0));
          float clearSky = uNight * up * (1.0 - cloud);
          color += tone * seen * spark * twinkle * (0.75 + bright * 0.9) * clearSky;
          color += vec3(0.30, 0.34, 0.58) * milky * 0.13 * clearSky;
          // Shooting stars: every few seconds one, somewhere
          float beat = uTime / 9.0;
          float turn = floor(beat);
          float gone = fract(beat) * 9.0;
          if (gone < 1.1 && skyHash(vec2(turn, 5.0)) > 0.45) {
            float side = skyHash(vec2(turn, 1.0)) * 6.283;
            vec3 from = normalize(vec3(cos(side), 0.55 + 0.6 * skyHash(vec2(turn, 2.0)), sin(side)));
            vec3 way = normalize(cross(from, vec3(0.3, 1.0, 0.2)) * (skyHash(vec2(turn, 3.0)) > 0.5 ? 1.0 : -1.0) - vec3(0.0, 0.45, 0.0));
            vec3 rel = ray - normalize(from + way * gone * 0.42);
            float back = -dot(rel, way);
            float off = length(rel + way * back);
            float trail = smoothstep(0.0, 0.01, back + 0.006) * (1.0 - smoothstep(0.0, 0.19, back)) * (1.0 - smoothstep(0.0008, 0.0034, off));
            color += vec3(0.95, 0.97, 1.0) * trail * 1.6 * sin(min(gone / 1.1, 1.0) * 3.1416) * clearSky;
          }
          // Northern lights: slow curtains, green below, violet above
          if (uAurora > 0.01 && h > 0.02) {
            vec2 fold = ray.xz / (h + 0.32);
            float bend = skyNoise(fold * 1.1 + vec2(uTime * 0.018, 0.0)) * 2.4;
            float ribbon = abs(fract(fold.x * 0.42 + fold.y * 0.20 + bend * 0.38) - 0.5) * 2.0;
            float curtain = pow(1.0 - ribbon, 3.0) * (0.55 + 0.45 * skyNoise(vec2(fold.x * 9.0 + bend * 5.0, uTime * 0.14)));
            float rising = smoothstep(0.03, 0.16, h) * (1.0 - smoothstep(0.42, 0.88, h));
            vec3 light = mix(vec3(0.16, 0.95, 0.56), vec3(0.56, 0.34, 0.95), smoothstep(0.16, 0.58, h + curtain * 0.08));
            color += light * curtain * rising * uAurora * uNight * (1.0 - cloud * 0.7) * 0.6;
          }
        }
        // Fog and storm clouds swallow the sky.
        color = mix(color, uHorizon, uVeil);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function buildDioramaCloudGeometry(): THREE.BufferGeometry {
  // Multi-puff cumulus diorama cloud with flat-ish bottom and soft top-to-bottom shading via vertex colors.
  const puffs: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number }> = [
    { x: 0, y: 2.4, z: 0, rx: 17, ry: 11.5, rz: 12.5 },
    { x: -13.5, y: 0.5, z: 1.8, rx: 13.0, ry: 8.8, rz: 10.5 },
    { x: 14.0, y: 0.7, z: -1.2, rx: 13.5, ry: 9.0, rz: 10.5 },
    { x: -6.5, y: 6.2, z: -2.2, rx: 11.5, ry: 9.2, rz: 9.5 },
    { x: 6.2, y: 5.6, z: 2.2, rx: 11.0, ry: 8.4, rz: 9.2 },
    { x: -22.5, y: -1.0, z: -0.5, rx: 8.8, ry: 5.8, rz: 7.8 },
    { x: 23.0, y: -0.9, z: 0.9, rx: 9.2, ry: 6.0, rz: 8.0 },
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const topC = new THREE.Color(0xffffff);
  const botC = new THREE.Color(0xd2d8e4);
  const c = new THREE.Color();
  const base = new THREE.SphereGeometry(1, 13, 9);
  const idx = base.getIndex();
  const pAttr = base.getAttribute("position") as THREE.BufferAttribute;
  for (const puff of puffs) {
    const triCount = idx ? idx.count : pAttr.count;
    for (let k = 0; k < triCount; k += 1) {
      const vi = idx ? idx.getX(k) : k;
      const vx = pAttr.getX(vi) * puff.rx + puff.x;
      let vy = pAttr.getY(vi);
      // Flatten underside slightly like a warm diorama cumulus cloud
      if (vy < 0) vy *= 0.55;
      vy = vy * puff.ry + puff.y;
      const vz = pAttr.getZ(vi) * puff.rz + puff.z;
      pos.push(vx, vy, vz);
      const nx = (vx - puff.x) / (puff.rx * puff.rx);
      const ny = (vy - puff.y) / (puff.ry * puff.ry);
      const nz = (vz - puff.z) / (puff.rz * puff.rz);
      const nl = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / nl, ny / nl, nz / nl);
      const shade = Math.max(0, Math.min(1, (vy + 4) / 13));
      c.copy(botC).lerp(topC, shade);
      col.push(c.r, c.g, c.b);
    }
  }
  base.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

interface CloudLight { uSun: { value: THREE.Vector3 }; uShadow: { value: THREE.Color }; uSoft: { value: number } }

/** Lit from where the sun stands, darker below and behind: the clouds get a body. */
function cloudMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.96, depthWrite: true });
  const light: CloudLight = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uShadow: { value: new THREE.Color(0xa9b9d6) }, uSoft: { value: 1 } };
  material.userData = light;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPuff;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvPuff = normalize(mat3(instanceMatrix) * normal);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPuff;\nuniform vec3 uSun;\nuniform vec3 uShadow;\nuniform float uSoft;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat puffLit = smoothstep(-0.55, 0.65, dot(normalize(vPuff), normalize(uSun + vec3(0.0, 0.35, 0.0))));\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uShadow, (1.0 - puffLit) * uSoft);");
  };
  return material;
}

export function layoutClouds(clouds: THREE.InstancedMesh, target: THREE.Vector3, timeSec = 0, walking = false, camera?: THREE.Vector3): void {
  // Hohe Kamera: Wolken zwischen ihr und der Stadt schrumpfen weg, sonst verdecken sie beim Drehen das Bild.
  const camX = camera ? camera.x - target.x : 0;
  const camZ = camera ? camera.z - target.z : 0;
  const away = Math.hypot(camX, camZ) || 1;
  const high = camera && !walking ? THREE.MathUtils.smoothstep(camera.y, 45, 80) : 0;
  const az = DEFAULT_AZIMUTH;
  const fwdX = -Math.sin(az);
  const fwdZ = -Math.cos(az);
  const leftX = -Math.cos(az);
  const leftZ = Math.sin(az);
  const span = 820;
  const drift = timeSec * 2.8;
  for (let i = 0; i < clouds.count; i += 1) {
    // Spread clouds gracefully across foreground-high and horizon sky with seamless wrapping drift
    const rawSide = ((i * 113 + drift * (0.75 + (i % 3) * 0.22)) % span) - span * 0.5;
    const band = i % 3;
    const push = (band === 0 ? 175 : band === 1 ? 265 : 355) + ((i * 37) % 45) - 22;
    const yBase = (band === 0 ? 96 : band === 1 ? 118 : 142) + ((i * 17) % 16);
    // On foot one looks into every direction: a ring all around. From above they stay where the default view looks.
    const turn = i * 2.39996 + drift * 0.0011 * (0.75 + (i % 3) * 0.22);
    cloudDummy.position.set(
      target.x + (walking ? Math.cos(turn) * push * 1.5 : fwdX * push + leftX * rawSide),
      yBase + (walking ? 58 : 0),
      target.z + (walking ? Math.sin(turn) * push * 1.5 : fwdZ * push + leftZ * rawSide),
    );
    cloudDummy.rotation.set(0, az + (i % 5) * 0.42, 0.03 * ((i % 3) - 1));
    const toward = ((cloudDummy.position.x - target.x) * camX + (cloudDummy.position.z - target.z) * camZ) / away;
    const s = (0.78 + (i % 4) * 0.22) * (walking ? 1.85 : 1) * (1 - high * THREE.MathUtils.smoothstep(toward, -70, 10));
    cloudDummy.scale.set(s * 1.35, s * 0.85, s * 1.05);
    cloudDummy.updateMatrix();
    clouds.setMatrixAt(i, cloudDummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
}

let cachedMoonHalo: THREE.DataTexture | null = null;

/** 0.181: radial soft halo texture for the moon (32×32, generated once). */
function moonHaloTexture(): THREE.DataTexture {
  if (cachedMoonHalo) return cachedMoonHalo;
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      const a = Math.pow(1 - r, 2.4);
      const o = (y * size + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.needsUpdate = true;
  cachedMoonHalo = tex;
  return tex;
}
