/**
 * 0.137: animated water on the city park fountains — droplets rise and fall in soft arcs.
 * One Points draw call for all parks; the motion runs in the vertex shader on the game clock.
 */
import * as THREE from "three";

const VERT = `
attribute float phase;
attribute float angle;
uniform float uTime;
uniform float uScale;
varying float vAlpha;
void main() {
  float t = fract(uTime * 0.7 + phase);
  float r = t * 0.95;
  float h = 1.9 * t - 2.1 * t * t;
  vec3 p = position + vec3(cos(angle) * r, max(h, -0.15) + 0.1, sin(angle) * r);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vAlpha = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.85, 1.0, t)) * 0.8;
  gl_PointSize = 0.32 * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.3, r) * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(0.82, 0.93, 1.0, a);
}`;

export class CityFountains {
  readonly material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: { value: 0 }, uScale: { value: 400 } }, transparent: true, depthWrite: false });
  private points: THREE.Points | null = null;
  private key = "";

  constructor(private readonly scene: THREE.Scene) {}

  /** World positions of fountain mouths. */
  setSpots(spots: { x: number; y: number; z: number }[], perFountain: number): void {
    const key = spots.map((s) => `${s.x.toFixed(1)},${s.z.toFixed(1)}`).join("|") + perFountain;
    if (key === this.key) return;
    this.key = key;
    if (this.points) {
      this.scene.remove(this.points);
      this.points.geometry.dispose();
      this.points = null;
    }
    if (spots.length === 0) return;
    const pos: number[] = [];
    const phase: number[] = [];
    const angle: number[] = [];
    spots.forEach((spot, s) => {
      for (let k = 0; k < perFountain; k += 1) {
        pos.push(spot.x, spot.y, spot.z);
        phase.push((k * 0.618 + s * 0.31) % 1);
        angle.push((k / perFountain) * Math.PI * 2 + s);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
    geo.setAttribute("angle", new THREE.Float32BufferAttribute(angle, 1));
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.scene.add(this.points);
  }

  update(time: number, height: number): void {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uScale.value = height;
  }
}
