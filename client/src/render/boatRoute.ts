/**
 * Where a boat is going: a broad dashed band on the water from the boat to its flag, with the metres that are
 * left. Band, flag and sign keep their size on the screen, so the way can be read from high up as well.
 */
import * as THREE from "three";

const MAX = 258;
const Y = -0.12;

export type RouteKind = "go" | "dive" | "mate" | "plan";
const COLOR: Record<RouteKind, number> = { go: 0xf5b83a, dive: 0x7fe3dc, mate: 0xf6ebd9, plan: 0xf6ebd9 };

/** Metres left along the way, `path` = x, z, x, z … */
export function routeMetres(x: number, z: number, path: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i + 1 < path.length; i += 2) {
    sum += Math.hypot(path[i]! - x, path[i + 1]! - z);
    x = path[i]!;
    z = path[i + 1]!;
  }
  return sum;
}

/** Big numbers in tens, the last stretch exactly. */
export const metresLeft = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${m >= 100 ? Math.round(m / 10) * 10 : Math.max(1, Math.round(m))} m`);

export class BoatRoute {
  readonly group = new THREE.Group();
  private readonly pos = new Float32Array(MAX * 2 * 3);
  private readonly side = new Float32Array(MAX * 2 * 3);
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.ShaderMaterial;
  private readonly flag = new THREE.Group();
  private readonly tint: THREE.MeshBasicMaterial;
  private readonly canvas = document.createElement("canvas");
  private readonly tex: THREE.CanvasTexture;
  /** The same sign at the flag and under the boat: one of them is nearly always in the picture. */
  private readonly sign: THREE.Sprite;
  private readonly near: THREE.Sprite;
  private text = "";

  constructor() {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    // xy = direction across the band, z = metres still to go
    this.geo.setAttribute("aSide", new THREE.BufferAttribute(this.side, 3).setUsage(THREE.DynamicDrawUsage));
    const index: number[] = [];
    for (let i = 0; i < MAX - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.geo.setIndex(index);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uUnit: { value: 1 }, uAlpha: { value: 1 } },
      vertexShader: `
        attribute vec3 aSide;
        uniform float uUnit;
        varying float vEdge;
        varying float vLeft;
        void main() {
          vEdge = gl_VertexID % 2 == 0 ? -1.0 : 1.0;
          vLeft = aSide.z;
          vec3 at = position + vec3(aSide.x, 0.0, aSide.y) * uUnit * 0.62;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uUnit;
        uniform float uAlpha;
        varying float vEdge;
        varying float vLeft;
        void main() {
          // Dashes run towards the flag, a dark rim keeps them readable on light water
          float d = fract(vLeft / (uUnit * 4.6) + uTime * 0.9);
          float dash = smoothstep(0.0, 0.07, d) * smoothstep(0.66, 0.59, d);
          float rim = smoothstep(0.52, 0.66, abs(vEdge));
          float outer = 1.0 - smoothstep(0.86, 1.0, abs(vEdge));
          vec3 col = mix(uColor, vec3(0.14, 0.11, 0.17), rim * 0.75);
          float a = max(dash, 0.2) * outer * uAlpha;
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }`,
    });
    const band = new THREE.Mesh(this.geo, this.mat);
    band.frustumCulled = false;
    band.renderOrder = 7;
    this.tint = new THREE.MeshBasicMaterial({ color: COLOR.go, side: THREE.DoubleSide });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6).translate(0, 1.6, 0), new THREE.MeshLambertMaterial({ color: 0xf3e9d2 }));
    const cloth = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0.08, 3.2, 0, 0.08, 1.9, 0, 1.7, 2.55, 0]), 3)), this.tint);
    const base = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 32).rotateX(-Math.PI / 2).translate(0, 0.06, 0), this.tint);
    base.renderOrder = 7;
    this.flag.add(pole, cloth, base);
    this.canvas.width = 256;
    this.canvas.height = 96;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
    this.sign.center.set(0.5, 0);
    this.sign.renderOrder = 30;
    this.near = new THREE.Sprite(this.sign.material);
    this.near.center.set(0.5, 1.7);
    this.near.renderOrder = 30;
    this.group.add(band, this.flag, this.sign, this.near);
    this.hide();
  }

  hide(): void {
    this.group.visible = false;
  }

  /** `zoom` = distance of the camera, `tall` = height of the picture in pixels. */
  show(x: number, z: number, path: readonly number[], kind: RouteKind, time: number, zoom: number, tall: number): void {
    const n = Math.min(MAX, path.length / 2 + 1);
    if (n < 2) return this.hide();
    let left = routeMetres(x, z, path);
    const at = (i: number): [number, number] => (i <= 0 ? [x, z] : [path[(Math.min(i, n - 1) - 1) * 2]!, path[(Math.min(i, n - 1) - 1) * 2 + 1]!]);
    for (let i = 0; i < n; i += 1) {
      const [px, pz] = at(i);
      const [ax, az] = at(i - 1);
      const [bx, bz] = at(i + 1);
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const sx = -(bz - az) / len;
      const sz = (bx - ax) / len;
      if (i > 0) left -= Math.hypot(px - ax, pz - az);
      this.pos.set([px, Y, pz, px, Y, pz], i * 6);
      this.side.set([-sx, -sz, left, sx, sz, left], i * 6);
    }
    this.geo.getAttribute("position").needsUpdate = true;
    this.geo.getAttribute("aSide").needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
    const unit = Math.max(0.7, Math.min(7, zoom * 0.0085));
    const u = this.mat.uniforms;
    (u.uColor!.value as THREE.Color).setHex(COLOR[kind]);
    u.uTime!.value = kind === "plan" ? 0 : time % 1000;
    u.uUnit!.value = unit;
    u.uAlpha!.value = kind === "mate" ? 0.6 : 0.95;
    this.tint.color.setHex(COLOR[kind]);
    const [ex, ez] = at(n - 1);
    this.flag.position.set(ex, Y, ez);
    this.flag.rotation.y = time * 0.8;
    this.flag.scale.setScalar(Math.max(1, unit * 0.9));
    this.paintSign(metresLeft(routeMetres(x, z, path)));
    this.sign.position.set(ex, Y + 3.5 * Math.max(1, unit * 0.9), ez);
    // About 32 pixels high whatever the window
    const h = 40 / Math.max(300, tall);
    this.sign.scale.set((h * 256) / 96, h, 1);
    this.near.position.set(x, Y, z);
    this.near.scale.copy(this.sign.scale);
    // Close together one is enough
    this.near.visible = Math.hypot(ex - x, ez - z) > zoom * 0.35;
    this.group.visible = true;
  }

  private paintSign(text: string): void {
    if (text === this.text) return;
    this.text = text;
    const g = this.canvas.getContext("2d")!;
    g.clearRect(0, 0, 256, 96);
    g.font = "700 50px 'CL Text', system-ui, sans-serif";
    const w = Math.min(250, g.measureText(text).width + 44);
    g.fillStyle = "#5b4c58";
    g.beginPath();
    g.roundRect(128 - w / 2, 9, w, 78, 16);
    g.fill();
    g.fillStyle = "#f6ebd9";
    g.beginPath();
    g.roundRect(128 - w / 2, 4, w, 76, 16);
    g.fill();
    g.fillStyle = "#4a3a46";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 44);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
    this.sign.material.dispose();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
