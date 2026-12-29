/** Petals in spring, leaves in autumn, snowflakes in winter around the camera. All motion happens in the shader. */
import * as THREE from "three";

const BOX = 38;
const TALL = 20;

export class SeasonFall {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    uTime: { value: 0 }, uMid: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(1, 0) },
    /** 0 petals, 1 leaves, 2 snow. */
    uKind: { value: 0 }, uAmount: { value: 0 }, uLight: { value: 1 },
  };

  constructor(count = 1100) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i += 1) seed[i] = Math.random();
    geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    geometry.instanceCount = count;
    const material = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime; uniform vec3 uMid; uniform vec2 uWind; uniform float uKind; uniform float uAmount;
        varying vec2 vUv; varying float vPick; varying float vFade; varying float vTurn;
        void main() {
          float snow = step(1.5, uKind);
          float pace = mix(0.9 + aSeed.w * 0.7, 1.7 + aSeed.w * 1.3, snow);
          vec3 at = vec3(aSeed.x * ${BOX}.0, aSeed.y * ${TALL}.0 - uTime * pace, aSeed.z * ${BOX}.0);
          float ph = aSeed.w * 40.0;
          at.xz += uWind * uTime * mix(1.6, 0.9, snow) + vec2(sin(uTime * 0.9 + ph), cos(uTime * 0.7 + ph * 1.7)) * mix(1.3, 0.5, snow);
          // Always the same flakes, moved along with the camera
          at.x = mod(at.x - uMid.x, ${BOX}.0) - ${BOX / 2}.0 + uMid.x;
          at.z = mod(at.z - uMid.z, ${BOX}.0) - ${BOX / 2}.0 + uMid.z;
          at.y = mod(at.y - uMid.y, ${TALL}.0) - ${(TALL * 0.4).toFixed(1)} + uMid.y;
          vec2 p = position.xy * mix(uKind < 0.5 ? 0.17 : 0.27, 0.11 + aSeed.y * 0.12, snow);
          float spin = uTime * (1.0 + aSeed.y * 2.0) + ph;
          vTurn = mix(cos(spin * 0.8), 1.0, snow);
          float c = cos(spin * 0.5), s = sin(spin * 0.5);
          p = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          p.x *= mix(0.25 + 0.75 * abs(vTurn), 1.0, snow);
          vec4 mv = viewMatrix * vec4(at, 1.0);
          mv.xy += p;
          vUv = position.xy + 0.5;
          vPick = aSeed.x;
          float away = length(at.xz - uMid.xz) / ${BOX / 2}.0;
          vFade = (1.0 - smoothstep(0.7, 1.0, away)) * step(fract(aSeed.z * 7.31), uAmount) * smoothstep(mix(2.2, 0.6, snow), mix(6.0, 2.4, snow), -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uKind; uniform float uLight;
        varying vec2 vUv; varying float vPick; varying float vFade; varying float vTurn;
        void main() {
          vec2 q = vUv * 2.0 - 1.0;
          float a;
          vec3 col;
          if (uKind > 1.5) { a = 1.0 - smoothstep(0.35, 1.0, length(q)); col = vec3(1.0); }
          else if (uKind > 0.5) {
            float leaf = abs(q.x) - (1.0 - q.y * q.y) * 0.55;
            a = 1.0 - smoothstep(-0.06, 0.06, leaf);
            col = vPick < 0.4 ? vec3(0.96, 0.66, 0.14) : vPick < 0.75 ? vec3(0.9, 0.38, 0.13) : vec3(0.78, 0.2, 0.12);
            col *= 0.86 + 0.14 * step(0.0, q.x);
          } else {
            // Petal: narrow at the stalk, wide and notched at the tip, darker towards the stalk
            float wide = 0.72 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.62 + 0.38 * q.y);
            float tip = 0.92 - 0.34 * (1.0 - smoothstep(0.0, 0.3, abs(q.x)));
            a = (1.0 - smoothstep(-0.08, 0.04, abs(q.x) - wide)) * (1.0 - smoothstep(tip - 0.08, tip, q.y));
            col = mix(vec3(0.95, 0.52, 0.64), vPick < 0.6 ? vec3(1.0, 0.76, 0.82) : vec3(1.0, 0.9, 0.9), smoothstep(-0.9, 0.2, q.y));
          }
          col *= 0.8 + 0.2 * abs(vTurn);
          gl_FragColor = vec4(col * uLight, a * vFade * 0.95);
          if (gl_FragColor.a < 0.02) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  /** `amount` 0 … 1; `near`: the camera is close enough to see single leaves. */
  update(dt: number, mid: THREE.Vector3, wind: THREE.Vector2, kind: 0 | 1 | 2, amount: number, light: number, near: boolean): void {
    const want = near ? amount : 0;
    this.u.uAmount.value += (want - this.u.uAmount.value) * Math.min(1, dt * 1.5);
    this.mesh.visible = this.u.uAmount.value > 0.01;
    if (!this.mesh.visible) {
      this.u.uKind.value = kind;
      return;
    }
    // One kind at a time: the old one thins out first
    if (this.u.uKind.value !== kind) {
      this.u.uAmount.value = Math.max(0, this.u.uAmount.value - dt * 2);
      if (this.u.uAmount.value < 0.05) this.u.uKind.value = kind;
    }
    this.u.uTime.value = (this.u.uTime.value + dt) % 3600;
    this.u.uMid.value.copy(mid);
    this.u.uWind.value.copy(wind);
    this.u.uLight.value = light;
  }
}
