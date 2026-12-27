/** Snow blown out by the cannons: soft round puffs that fly, spread and sink. Everything moves in the shader, nothing is uploaded per frame. */
import * as THREE from "three";
import { CANNON_TILT } from "./skiShapes.ts";

const PUFFS = 64;
const MAX_CANNONS = 14;

export interface PlumeSource { x: number; y: number; z: number; yaw: number }

export class SnowPlumes {
  readonly mesh: THREE.Mesh;
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * MAX_CANNONS * 4), 4);
  private readonly mat: THREE.ShaderMaterial;

  constructor() {
    this.geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const seeds = new Float32Array(PUFFS * MAX_CANNONS * 4);
    for (let i = 0; i < seeds.length; i += 1) seeds[i] = Math.random();
    this.geo.setAttribute("aFrom", this.from);
    this.geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    this.geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uLight: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aFrom;
        attribute vec4 aSeed;
        uniform float uTime;
        varying vec2 vAt;
        varying float vAlpha;
        void main() {
          float life = 2.3 + aSeed.x * 1.5;
          float t = fract(uTime / life + aSeed.y);
          float age = t * life;
          float far = (10.5 + aSeed.z * 5.5) * (1.0 - exp(-0.75 * age)) / 0.75;
          float yaw = aFrom.w + sin(uTime * 0.45 + aFrom.x) * 0.1;
          vec3 fwd = vec3(sin(yaw), 0.0, cos(yaw));
          vec3 side = vec3(fwd.z, 0.0, -fwd.x);
          vec3 p = aFrom.xyz + fwd * far * ${Math.cos(CANNON_TILT).toFixed(3)} + side * (aSeed.w - 0.5) * (0.9 + far * 0.42);
          p.y += far * ${Math.sin(CANNON_TILT).toFixed(3)} + (aSeed.x - 0.5) * (0.9 + far * 0.2) - 0.72 * age * age;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = 0.3 + far * 0.13 + aSeed.w * 0.25;
          mv.xy += position.xy * size;
          vAt = position.xy;
          vAlpha = smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.5, 1.0, t)) * 0.46;
          // Right in front of the eyes a puff would only be a white screen
          vAlpha *= smoothstep(1.5, 5.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight;
        varying vec2 vAt;
        varying float vAlpha;
        void main() {
          float r = dot(vAt, vAt);
          if (r > 1.0) discard;
          float soft = (1.0 - r) * (1.0 - r);
          gl_FragColor = vec4(mix(vec3(0.80, 0.88, 0.97), vec3(1.0), 0.55 + vAt.y * 0.45) * uLight, soft * vAlpha);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  set(sources: readonly PlumeSource[]): void {
    const used = sources.slice(0, MAX_CANNONS);
    used.forEach((s, k) => {
      for (let i = 0; i < PUFFS; i += 1) this.from.setXYZW(k * PUFFS + i, s.x, s.y, s.z, s.yaw);
    });
    this.from.needsUpdate = true;
    this.geo.instanceCount = used.length * PUFFS;
    this.mesh.visible = used.length > 0;
  }

  update(time: number, light: number): void {
    this.mat.uniforms.uTime!.value = time;
    this.mat.uniforms.uLight!.value = light;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
