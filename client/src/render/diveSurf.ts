/** Breaking waves seen from below: the real wave shape as a moving water ceiling, plus rolling clouds of whitewater. */
import * as THREE from "three";
import { sectionAt } from "../../../shared/src/index.ts";
import { PointPool, SURF_WATER_Y, SurfSpotView, WAVE_SLOTS, type SurfWaveSim } from "./surfWaves.ts";

export interface SurfCeilingUniforms {
  uReefOrigin: { value: THREE.Vector2 };
  uReefAlong: { value: THREE.Vector2 };
  uReefShore: { value: THREE.Vector2 };
  uReefLen: { value: number };
  /** Crest position and 1 while the wave is there. */
  uReefWaves: { value: THREE.Vector4[] };
}

export function makeSurfCeilingUniforms(): SurfCeilingUniforms {
  return {
    uReefOrigin: { value: new THREE.Vector2() },
    uReefAlong: { value: new THREE.Vector2(1, 0) },
    uReefShore: { value: new THREE.Vector2(0, 1) },
    uReefLen: { value: 0 },
    uReefWaves: { value: Array.from({ length: WAVE_SLOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
  };
}

/** For the flat water ceiling: leave out the strip where a wave stands. */
export const SURF_CEILING_CUT = /* glsl */ `
uniform vec2 uReefOrigin;
uniform vec2 uReefAlong;
uniform vec2 uReefShore;
uniform float uReefLen;
uniform vec4 uReefWaves[${WAVE_SLOTS}];
bool underWave(vec2 p) {
  if (uReefLen < 1.0) return false;
  vec2 q = p - uReefOrigin;
  float along = dot(q, uReefAlong);
  if (abs(along) > uReefLen * 0.49) return false;
  float depth = dot(q, uReefShore);
  float u = along / (uReefLen * 0.5);
  float bend = 6.5 * u * u + 0.9 * sin(along * 0.085 + 0.7);
  for (int i = 0; i < ${WAVE_SLOTS}; i++) {
    float rel = uReefWaves[i].x + bend * uReefWaves[i].w + uReefWaves[i].z * along - depth;
    if (uReefWaves[i].y > 0.5 && rel > -6.2 && rel < 11.6) return true;
  }
  return false;
}
`;

export interface SurfPush {
  x: number;
  z: number;
  /** 0..1 how hard the diver is tumbled. */
  tumble: number;
}

export class DiveSurf {
  readonly group = new THREE.Group();
  readonly push: SurfPush = { x: 0, z: 0, tumble: 0 };
  private readonly view: SurfSpotView;
  private readonly clouds = new PointPool(230, 1.9, 0.34, -0.55, 1.5, -30);
  private readonly fizz = new PointPool(260, 0.16, 0.85, -1.5, 1.1, -30);

  constructor(readonly sim: SurfWaveSim, private readonly uniforms: SurfCeilingUniforms, material: THREE.Material) {
    this.view = new SurfSpotView(sim, material, null);
    this.view.group.position.y = -SURF_WATER_Y - 0.03;
    this.group.add(this.view.group, this.clouds.points, this.fizz.points);
    const s = sim.spot;
    uniforms.uReefOrigin.value.set(s.originX, s.originZ);
    uniforms.uReefAlong.value.set(s.alongDirX, s.alongDirZ);
    uniforms.uReefShore.value.set(s.shoreDirX, s.shoreDirZ);
    uniforms.uReefLen.value = s.zoneLength;
  }

  update(dt: number, cam: THREE.Vector3): void {
    const sim = this.sim;
    const spot = sim.spot;
    sim.step(dt);
    this.view.update(dt, false, this.clouds, this.clouds);
    sim.waves.forEach((w, i) => this.uniforms.uReefWaves.value[i]!.set(w.depthLocal, w.active && w.envelope > 0.015 ? 1 : 0, w.skew, w.bend));
    const here = sim.worldToLocal(cam.x, cam.z);
    const push = this.push;
    push.x = push.z = push.tumble = 0;
    const depth = Math.max(0, -cam.y);
    const amount = Math.min(3, dt * 60);
    for (const w of sim.waves) {
      if (!w.active || w.envelope < 0.25) continue;
      const strength = w.envelope * (0.55 + 0.45 * sectionAt(spot.style, w.ride).hollow);
      // Whitewater rolls in under the surface behind the breaking point
      for (let i = Math.floor(2.4 * amount * strength + Math.random()); i > 0; i -= 1) {
        const back = Math.pow(Math.random(), 1.6) * 46;
        const along = w.peelAlong - (3 + back) * spot.peelDir;
        if (Math.abs(along) > spot.zoneLength * 0.5) continue;
        const roll = Math.random() * Math.PI * 2;
        const p = sim.localToWorld(along, sim.crestDepth(w, along) + 3.5 + Math.cos(roll) * 1.8);
        const down = 0.5 + (1 + Math.sin(roll)) * 0.95 * (back < 10 ? 1.25 : 0.8);
        const v = w.travelSpeed * 0.75 - Math.sin(roll) * 1.4;
        this.clouds.emit(p.x, -down, p.z, spot.shoreDirX * v, -Math.cos(roll) * 1.5, spot.shoreDirZ * v, 1.1 + Math.random() * 1.1);
        for (let k = 0; k < 2; k += 1) {
          this.fizz.emit(p.x + (Math.random() - 0.5) * 2, -down - Math.random() * 1.2, p.z + (Math.random() - 0.5) * 2, spot.shoreDirX * v * 0.6, -0.8 + Math.random(), spot.shoreDirZ * v * 0.6, 1 + Math.random());
        }
      }
      // What the diver feels: the swell swings, the bore drags along
      const rel = sim.crestDepth(w, here.along) - here.depth;
      if (Math.abs(here.along) > spot.zoneLength * 0.52 || rel < -13 || rel > 13) continue;
      const ahead = (here.along - w.peelAlong) * spot.peelDir;
      const swing = Math.exp(-depth / 5) * Math.exp(-Math.pow((rel + 1) / 6, 2)) * w.envelope;
      const bore = ahead < 1 ? Math.max(0, 1 - depth / 3.4) * Math.exp(-Math.pow((rel + 3.4) / 3.4, 2)) * w.envelope : 0;
      const speed = swing * 1.5 + bore * 6.5;
      push.x += spot.shoreDirX * speed;
      push.z += spot.shoreDirZ * speed;
      push.tumble = Math.max(push.tumble, bore);
    }
    this.clouds.update(dt);
    this.fizz.update(dt);
  }

  dispose(): void {
    this.uniforms.uReefLen.value = 0;
    for (const w of this.uniforms.uReefWaves.value) w.set(0, 0, 0, 1);
    this.clouds.mat.dispose();
    this.fizz.mat.dispose();
  }
}
