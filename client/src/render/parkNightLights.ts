/**
 * 0.137: park life by night and day — warm lanterns along the paths with light pools, glowing stalls,
 * a lit entrance, twinkling ride lights, steam over food stalls and waving flags at the gate.
 * Everything is instanced / point sprites: a handful of draw calls, cheap on phones.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { ballPart, box, compose, cylPart } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { GlowMap } from "./nightGlow.ts";

export interface ParkLightLayout {
  /** Lantern spots on path edges (world x/z). */
  lanterns: { x: number; z: number }[];
  /** Taller lanterns beside the paths (their own model in ParkScene, only the light comes from here). */
  tall?: { x: number; z: number }[];
  stalls: { x: number; z: number; kind: "food" | "drink" | "souvenir" | "toilet" }[];
  entrance: { x: number; z: number; facing: number } | null;
  /** Ride tiles (coasters, flat rides): coloured bulbs. */
  rides: { x: number; z: number }[];
  /** 0.149: 2×2 flat rides get festive glowing crowns & warm light pools at night. */
  flats?: { x: number; z: number; kind: string }[];
  /** 0.151: Coaster stations get warm platform light pools & hanging eave lanterns. */
  stations?: { x: number; z: number; fx: number; fz: number; length: number }[];
  /** 0.189: Decorative park fountain gets shimmering evening underwater uplights & glow pool. */
  fountain?: { x: number; z: number } | null;
}

const GLOW_VERT = `
attribute vec3 tint;
attribute float size;
attribute float phase;
attribute float twinkle;
uniform float uTime;
uniform float uNight;
uniform float uScale;
varying vec3 vTint;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 1.0 - twinkle * (0.5 + 0.5 * sin(uTime * (2.2 + phase * 1.7) + phase * 6.2831));
  vAlpha = uNight * mix(1.0, tw, step(0.01, twinkle));
  vTint = tint;
  // Kleiner Schein um die Lampe; gedeckelt, damit er aus der Nähe nicht den Bildschirm füllt.
  gl_PointSize = min(size * uScale * 0.4 / max(1.0, -mv.z), 96.0);
  gl_Position = projectionMatrix * mv;
}`;

const GLOW_FRAG = `
varying vec3 vTint;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  float core = smoothstep(0.35, 0.0, r);
  float halo = smoothstep(1.0, 0.0, r) * 0.24;
  float a = (core + halo) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vTint * (core * 1.2 + halo), a);
}`;

const STEAM_VERT = `
attribute float phase;
uniform float uTime;
uniform float uScale;
varying float vAlpha;
void main() {
  float t = fract(uTime * 0.32 + phase);
  vec3 p = position + vec3(sin(uTime * 0.9 + phase * 9.0) * 0.18 * t, t * 2.2, cos(uTime * 0.7 + phase * 5.0) * 0.12 * t);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vAlpha = smoothstep(0.0, 0.15, t) * (1.0 - t) * 0.42;
  gl_PointSize = (0.55 + t * 1.4) * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const STEAM_FRAG = `
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.2, r) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vec3(0.97, 0.97, 0.95), a);
}`;

const FLAG_VERT = `
uniform float uTime;
varying vec2 vUv;
varying float vShade;
void main() {
  vUv = uv;
  vec3 p = position;
  float k = uv.x;
  float wave = sin(uTime * 4.2 - k * 5.0 + position.y * 0.6) * 0.16 * k;
  p.z += wave;
  p.y += sin(uTime * 3.1 - k * 4.0) * 0.04 * k;
  vShade = 0.82 + wave * 1.4;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FLAG_FRAG = `
uniform vec3 uColor;
uniform float uDim;
varying vec2 vUv;
varying float vShade;
void main() {
  vec3 c = mix(uColor, vec3(1.0, 0.96, 0.86), step(0.5, fract(vUv.y * 2.0)) * 0.35);
  gl_FragColor = vec4(c * vShade * uDim, 1.0);
}`;

const BULB_ON = new THREE.Color(0xffe8b4);
const BUNTING_COLORS = [0xd9482c, 0xfaf6ee, 0xf5b83a, 0x2f9c9c];
const RIDE_COLORS = [0xff5a6e, 0xffd24a, 0x5ad8ff, 0x9dff6a, 0xff9a3c, 0xd77bff];

export class ParkNightLights {
  readonly group = new THREE.Group();
  private readonly glowMat: THREE.ShaderMaterial;
  private readonly steamMat: THREE.ShaderMaterial;
  private readonly flagMats: THREE.ShaderMaterial[] = [];
  private glow: THREE.Points | null = null;
  private steam: THREE.Points | null = null;
  private bunting: THREE.Mesh | null = null;
  private readonly buntingMat: THREE.MeshStandardMaterial;
  private readonly posts: THREE.InstancedMesh;
  private readonly bulbs: THREE.InstancedMesh;
  private readonly pools: THREE.InstancedMesh;
  private readonly bulbMat: THREE.MeshBasicMaterial;
  private readonly poolMat: THREE.MeshBasicMaterial;
  private readonly flags = new THREE.Group();
  private readonly cap: number;
  private readonly dummy = new THREE.Object3D();
  /** 0.138.1: one soft light map over the park (paths, stalls, rides lit as areas, not dots). */
  readonly glowMap = new GlowMap();

  constructor(private readonly low: boolean, private readonly half = 40) {
    this.cap = low ? 48 : 110;
    const uniforms = () => ({ uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 300 } });
    this.glowMat = new THREE.ShaderMaterial({ vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, uniforms: uniforms(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.steamMat = new THREE.ShaderMaterial({ vertexShader: STEAM_VERT, fragmentShader: STEAM_FRAG, uniforms: uniforms(), transparent: true, depthWrite: false });
    // Plum post on a stone foot, bulb in a little cage under a brick-red hood.
    const postGeo = compose([
      box(0, 0.07, 0, 0.34, 0.14, 0.34, STYLE.stone),
      cylPart(0, 0.24, 0, 0.1, 0.22, STYLE.plum),
      cylPart(0, 1.22, 0, 0.055, 1.9, STYLE.plum),
      cylPart(0, 2.17, 0, 0.17, 0.06, STYLE.yellow),
      box(0, 1.86, 0, 0.5, 0.04, 0.05, STYLE.plum),
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * 0.13, 2.36, z * 0.13, 0.025, 0.34, 0.025, STYLE.plum))),
      { shape: "cone", x: 0, y: 2.62, z: 0, sx: 0.3, sy: 0.2, sz: 0.3, color: STYLE.brick },
      ballPart(0, 2.74, 0, 0.05, STYLE.yellow),
    ]);
    this.posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.7, metalness: 0.05 }), this.cap);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0xf3e4bd });
    this.bulbs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.1, 0.3, 8), this.bulbMat, this.cap);
    const poolTex = new THREE.CanvasTexture(radialCanvas());
    this.poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffb862, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const poolGeo = new THREE.PlaneGeometry(7.5, 7.5);
    poolGeo.rotateX(-Math.PI / 2);
    this.pools = new THREE.InstancedMesh(poolGeo, this.poolMat, this.cap + 72);
    this.buntingMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide });
    for (const mesh of [this.posts, this.bulbs, this.pools]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
    }
    this.pools.renderOrder = 3;
    this.group.add(this.posts, this.bulbs, this.pools, this.flags);
  }

  setLayout(layout: ParkLightLayout): void {
    const lanterns = layout.lanterns.slice(0, this.cap);
    let p = 0;
    for (const spot of lanterns) {
      this.dummy.position.set(spot.x, 0, spot.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.posts.setMatrixAt(p, this.dummy.matrix);
      this.dummy.position.y = 2.36;
      this.dummy.updateMatrix();
      this.bulbs.setMatrixAt(p, this.dummy.matrix);
      p += 1;
    }
    this.posts.count = p;
    this.bulbs.count = p;
    uploadUsed(this.posts.instanceMatrix, this.posts.count);
    uploadUsed(this.bulbs.instanceMatrix, this.bulbs.count);

    // Light pools under lanterns and in front of stalls / the gate.
    let n = 0;
    const pool = (x: number, z: number, s: number) => {
      if (n >= this.pools.instanceMatrix.count) return;
      this.dummy.position.set(x, 0.07, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.pools.setMatrixAt(n++, this.dummy.matrix);
    };
    for (const spot of lanterns) pool(spot.x, spot.z, 1.05);
    for (const spot of (layout.tall ?? []).slice(0, 24)) pool(spot.x, spot.z, 1.15);
    for (const stall of layout.stalls.slice(0, 20)) pool(stall.x, stall.z, stall.kind === "toilet" ? 0.85 : 1.08);
    for (const flat of (layout.flats ?? []).slice(0, 10)) pool(flat.x, flat.z, 1.38);
    for (const st of (layout.stations ?? []).slice(0, 6)) {
      pool(st.x + st.fx * st.length * 0.5, st.z + st.fz * st.length * 0.5, 1.32);
    }
    if (layout.entrance) pool(layout.entrance.x, layout.entrance.z, 1.72);
    if (layout.fountain) pool(layout.fountain.x, layout.fountain.z, 1.25);
    this.pools.count = n;
    uploadUsed(this.pools.instanceMatrix, this.pools.count);

    // 0.138.1 + 0.158: warm overlapping area pools over paths, stalls, stations & rides; meadow stays moonlit indigo.
    const pad = 6;
    this.glowMap.begin(-this.half - pad, -this.half - pad, (this.half + pad) * 2, this.low ? 96 : 128);
    for (const spot of layout.lanterns) this.glowMap.splat(spot.x, spot.z, 4.2, 0.72);
    for (const spot of layout.tall ?? []) this.glowMap.splat(spot.x, spot.z, 4.4, 0.74);
    for (const stall of layout.stalls) this.glowMap.splat(stall.x, stall.z, stall.kind === "toilet" ? 3.5 : 5.0, stall.kind === "toilet" ? 0.44 : 0.84);
    for (const ride of layout.rides) this.glowMap.splat(ride.x, ride.z, 3.2, 0.24);
    for (const flat of layout.flats ?? []) this.glowMap.splat(flat.x, flat.z, 5.8, 0.84);
    for (const st of layout.stations ?? []) {
      for (const u of [0.22, 0.5, 0.78]) {
        this.glowMap.splat(st.x + st.fx * st.length * u, st.z + st.fz * st.length * u, 5.2, 0.82);
      }
    }
    if (layout.entrance) this.glowMap.splat(layout.entrance.x, layout.entrance.z, 8.0, 1.42);
    if (layout.fountain) this.glowMap.splat(layout.fountain.x, layout.fountain.z, 4.8, 0.78);
    this.glowMap.end();

    // Glow sprites: lantern bulbs (warm), stall signs, gate, ride bulbs (coloured, twinkling).
    const pos: number[] = [];
    const tint: number[] = [];
    const size: number[] = [];
    const phase: number[] = [];
    const twinkle: number[] = [];
    const c = new THREE.Color();
    const add = (x: number, y: number, z: number, color: number, s: number, ph: number, tw: number) => {
      c.setHex(color);
      pos.push(x, y, z);
      tint.push(c.r, c.g, c.b);
      size.push(s);
      phase.push(ph);
      twinkle.push(tw);
    };
    for (const spot of lanterns) add(spot.x, 2.36, spot.z, 0xffc070, 3.4, 0, 0);
    for (const spot of layout.tall ?? []) add(spot.x, 2.76, spot.z, 0xffc070, 3.6, 0, 0);
    // 0.149 + 0.158: Warm festoon string-lights & Parkschild triangular pennant bunting between nearby path lanterns.
    const stringBudget = this.low ? 12 : 32;
    let strings = 0;
    const buntPos: number[] = [];
    const buntCol: number[] = [];
    const addPennantSpan = (ax: number, az: number, bx: number, bz: number, yTop: number, sagMax: number, seed: number) => {
      const dx = bx - ax;
      const dz = bz - az;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.2) return;
      const count = Math.max(5, Math.min(10, Math.round(dist * 1.45)));
      const hw = Math.min(0.19, (dist / (count + 1)) * 0.44);
      const ux = dx / dist;
      const uz = dz / dist;
      c.setHex(0x5b4c58);
      for (let k = 0; k <= count; k += 1) {
        // the cord: one thin strip per section
        const at = (u: number, up: number): [number, number, number] => [ax + dx * u, yTop + up - Math.sin(u * Math.PI) * sagMax, az + dz * u];
        const u0 = k / (count + 1);
        const u1 = (k + 1) / (count + 1);
        buntPos.push(...at(u0, 0), ...at(u1, 0), ...at(u1, 0.03), ...at(u0, 0), ...at(u1, 0.03), ...at(u0, 0.03));
        for (let v = 0; v < 6; v += 1) buntCol.push(c.r, c.g, c.b);
      }
      for (let k = 1; k <= count; k += 1) {
        const u = k / (count + 1);
        const sag = Math.sin(u * Math.PI) * sagMax;
        const cx = ax + dx * u;
        const cy = yTop - sag;
        const cz = az + dz * u;
        c.setHex(BUNTING_COLORS[(seed + k) % BUNTING_COLORS.length]!);
        // Triangle pointing downward along the span
        buntPos.push(
          cx - ux * hw, cy, cz - uz * hw,
          cx + ux * hw, cy, cz + uz * hw,
          cx, cy - 0.34, cz,
        );
        for (let v = 0; v < 3; v += 1) buntCol.push(c.r, c.g, c.b);
      }
    };
    for (let i = 0; i < lanterns.length && strings < stringBudget; i += 1) {
      const a = lanterns[i]!;
      let bestJ = -1;
      let bestD = 8.8;
      for (let j = i + 1; j < lanterns.length; j += 1) {
        const b = lanterns[j]!;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 2.2 && d < bestD) {
          bestD = d;
          bestJ = j;
        }
      }
      if (bestJ < 0) continue;
      const b = lanterns[bestJ]!;
      for (let k = 1; k <= 3; k += 1) {
        const u = k / 4;
        const sag = Math.sin(u * Math.PI) * 0.22;
        add(a.x + (b.x - a.x) * u, 2.68 - sag, a.z + (b.z - a.z) * u, 0xffd284, 1.55, (i + k) * 0.23, 0.22);
      }
      if (strings < (this.low ? 10 : 28)) {
        addPennantSpan(a.x, a.z, b.x, b.z, 2.66, 0.2, i);
      }
      strings += 1;
    }
    if (this.bunting) {
      this.group.remove(this.bunting);
      this.bunting.geometry.dispose();
      this.bunting = null;
    }
    if (buntPos.length > 0) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute("position", new THREE.Float32BufferAttribute(buntPos, 3));
      bGeo.setAttribute("color", new THREE.Float32BufferAttribute(buntCol, 3));
      bGeo.computeVertexNormals();
      this.bunting = new THREE.Mesh(bGeo, this.buntingMat);
      this.bunting.frustumCulled = false;
      this.group.add(this.bunting);
    }
    // 0.149: Festive twinkling crown bulbs on 2×2 flat rides.
    for (const [fi, flat] of (layout.flats ?? []).entries()) {
      const count = this.low ? 6 : 10;
      const r = flat.kind === "tower" ? 1.28 : 1.85;
      const y = flat.kind === "tower" ? 8.85 : flat.kind === "bumper" ? 2.66 : flat.kind === "wheel" ? 4.2 : 2.18;
      for (let k = 0; k < count; k += 1) {
        const a = (k / count) * Math.PI * 2;
        add(flat.x + Math.sin(a) * r, y, flat.z + Math.cos(a) * r, RIDE_COLORS[(fi + k) % RIDE_COLORS.length]!, 2.35, ((fi * 7 + k) * 0.19) % 1, 0.6);
      }
      if (flat.kind === "carousel" || flat.kind === "tower") {
        add(flat.x, flat.kind === "tower" ? 11.25 : 3.52, flat.z, 0xffe49a, 3.8, fi * 0.3, 0.25);
      }
    }
    // 0.151: Warm counter lamps under stall awnings + balanced roof-topper accent glow.
    layout.stalls.forEach((stall, i) => {
      if (stall.kind === "toilet") {
        add(stall.x, 1.85, stall.z + 0.55, 0xffd488, 1.75, i * 0.29, 0);
        return;
      }
      const color = stall.kind === "food" ? 0xffae52 : stall.kind === "drink" ? 0x6ec8f2 : 0xf496c2;
      add(stall.x, 3.45, stall.z, color, 2.45, i * 0.37, 0.1);
      add(stall.x - 0.48, 1.94, stall.z + 0.52, 0xffcf7a, 1.85, i * 0.11, 0.06);
      add(stall.x + 0.48, 1.94, stall.z + 0.52, 0xffcf7a, 1.85, i * 0.17, 0.06);
      // 0.189: Warm RCT3-style fairy-bulb fascia garland along stall awning
      if (!this.low) {
        for (let k = -1; k <= 1; k += 1) {
          add(stall.x + k * 0.42, 2.28, stall.z + 0.68, k === 0 ? color : 0xffe09c, 1.35, ((i * 3 + k + 2) * 0.27) % 1, 0.28);
        }
      }
    });
    // 0.151: Coaster station warm hanging eave lanterns & front gable crest glow.
    (layout.stations ?? []).forEach((st, si) => {
      const rx = -st.fz;
      const rz = st.fx;
      for (const dist of [1.1, st.length * 0.5, st.length - 1.1]) {
        for (const side of [-0.9, 0.9]) {
          add(st.x + st.fx * dist + rx * side, 2.13, st.z + st.fz * dist + rz * side, 0xffcc76, 2.35, si * 0.31 + dist * 0.1, 0.08);
        }
      }
      add(st.x + st.fx * (st.length + 0.14), 2.86, st.z + st.fz * (st.length + 0.14), 0xffd98a, 2.4, si * 0.4, 0.14);
    });
    if (layout.entrance) {
      const { x, z, facing } = layout.entrance;
      const cx = Math.cos(facing);
      const cz = -Math.sin(facing);
      const ox = Math.sin(facing);
      const oz = Math.cos(facing);
      for (const f of [-1, 1]) {
        // windows of the two towers and the bulbs along the arch, on both faces of the gate
        for (const k of [-1, 1]) add(x + cx * 1.42 * k + ox * 0.55 * f, 1.8, z + cz * 1.42 * k + oz * 0.55 * f, 0xffd08a, 3.2, 0, 0);
        for (let i = 0; i < 9; i += 1) {
          const a = Math.PI * ((i + 0.5) / 9);
          const u = -Math.cos(a) * 1.08;
          add(x + cx * u + ox * 0.32 * f, 2.62 + Math.sin(a), z + cz * u + oz * 0.32 * f, 0xffdca0, 1.7, i * 0.21, 0.3);
        }
      }
    }
    // 0.189: Shimmering aqua-gold evening basin uplights on the park fountain
    if (layout.fountain) {
      const fx = layout.fountain.x;
      const fz = layout.fountain.z;
      const uCount = this.low ? 3 : 5;
      for (let k = 0; k < uCount; k += 1) {
        const a = (k / uCount) * Math.PI * 2;
        const col = k % 2 === 0 ? 0x86e8ff : 0xffe09a;
        add(fx + Math.cos(a) * 0.56, 0.68, fz + Math.sin(a) * 0.56, col, 2.1, (k * 0.31) % 1, 0.35);
      }
      add(fx, 1.62, fz, 0xbef4ff, 2.45, 0.42, 0.28);
    }
    const rideCap = this.low ? 60 : 160;
    layout.rides.slice(0, rideCap).forEach((spot, i) => {
      // Smooth wave phase along coaster tiles creates a classic gentle carnival chase glow
      const chasePhase = (i * 0.16) % 1;
      add(spot.x, 0.9 + (i % 3) * 0.9, spot.z, RIDE_COLORS[i % RIDE_COLORS.length], 1.82, chasePhase, 0.62);
    });
    this.group.remove(...(this.glow ? [this.glow] : []));
    this.glow?.geometry.dispose();
    this.glow = null;
    if (pos.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3));
      geo.setAttribute("size", new THREE.Float32BufferAttribute(size, 1));
      geo.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
      geo.setAttribute("twinkle", new THREE.Float32BufferAttribute(twinkle, 1));
      this.glow = new THREE.Points(geo, this.glowMat);
      this.glow.frustumCulled = false;
      this.glow.renderOrder = 6;
      this.group.add(this.glow);
    }

    // Steam over food stalls (day and night).
    if (this.steam) {
      this.group.remove(this.steam);
      this.steam.geometry.dispose();
      this.steam = null;
    }
    const food = layout.stalls.filter((stall) => stall.kind === "food").slice(0, this.low ? 6 : 14);
    if (food.length > 0) {
      const sp: number[] = [];
      const sph: number[] = [];
      food.forEach((stall, i) => {
        for (let k = 0; k < 4; k += 1) {
          sp.push(stall.x + 0.44, 3.35, stall.z - 0.33);
          sph.push(k / 4 + i * 0.13);
        }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3));
      geo.setAttribute("phase", new THREE.Float32BufferAttribute(sph, 1));
      this.steam = new THREE.Points(geo, this.steamMat);
      this.steam.frustumCulled = false;
      this.steam.renderOrder = 5;
      this.group.add(this.steam);
    }

    // Two waving flags at the gate.
    this.flags.clear();
    for (const mat of this.flagMats) mat.dispose();
    this.flagMats.length = 0;
    if (layout.entrance) {
      const { x, z, facing } = layout.entrance;
      const pole = new THREE.CylinderGeometry(0.05, 0.05, 5.2, 6);
      pole.translate(0, 2.6, 0);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xf6ebd9, metalness: 0, roughness: 0.7 });
      [0xd9482c, 0x2f9c9c].forEach((color, k) => {
        const side = k === 0 ? -1 : 1;
        const px = x + Math.cos(facing) * 3.6 * side + Math.sin(facing) * 1.2;
        const pz = z - Math.sin(facing) * 3.6 * side + Math.cos(facing) * 1.2;
        const poleMesh = new THREE.Mesh(pole, poleMat);
        poleMesh.position.set(px, 0, pz);
        const mat = new THREE.ShaderMaterial({ vertexShader: FLAG_VERT, fragmentShader: FLAG_FRAG, uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uDim: { value: 1 } }, side: THREE.DoubleSide });
        this.flagMats.push(mat);
        const cloth = new THREE.PlaneGeometry(1.5, 0.9, 10, 2);
        cloth.translate(0.75, 0, 0);
        const flag = new THREE.Mesh(cloth, mat);
        flag.position.set(px, 4.7, pz);
        flag.rotation.y = facing + Math.PI / 2;
        this.flags.add(poleMesh, flag);
      });
    }
  }

  /** `time` = scene game clock (paused game = still), `night` 0..1, `height` = canvas height in px, `ground` = how strongly lamps light the ground. */
  update(time: number, night: number, height: number, pixelRatio: number, ground = night): void {
    const level = (value: number): number => Math.max(0, Math.min(1, (value - 0.04) / 0.44));
    const glowOn = level(night);
    const groundOn = level(ground);
    const scale = height * pixelRatio * 0.9;
    this.glowMat.uniforms.uTime.value = time;
    this.glowMat.uniforms.uNight.value = glowOn;
    this.glowMat.uniforms.uScale.value = scale;
    this.steamMat.uniforms.uTime.value = time;
    this.steamMat.uniforms.uScale.value = scale;
    if (this.glow) this.glow.visible = glowOn > 0.01;
    this.poolMat.opacity = groundOn * 0.55;
    this.glowMap.uniforms.uGlowNight.value = groundOn;
    this.pools.visible = groundOn > 0.01;
    this.bulbMat.color.setHex(0xf3e4bd).lerp(BULB_ON, glowOn);
    for (const mat of this.flagMats) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uDim.value = 1 - night * 0.62;
    }
  }

  dispose(): void {
    this.glow?.geometry.dispose();
    this.glow = null;
    this.steam?.geometry.dispose();
    this.steam = null;
    this.bunting?.geometry.dispose();
    this.bunting = null;
    this.buntingMat.dispose();
    this.flags.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
    });
    this.flags.clear();
    for (const mat of this.flagMats) mat.dispose();
    this.flagMats.length = 0;
    this.glowMat.dispose();
    this.steamMat.dispose();
    this.poolMat.dispose();
    this.bulbMat.dispose();
    this.pools.geometry.dispose();
    this.posts.geometry.dispose();
    (this.posts.material as THREE.Material).dispose();
    this.bulbs.geometry.dispose();
    this.glowMap.uniforms.uGlowMap.value.dispose();
  }
}

function radialCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.45, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return canvas;
}
