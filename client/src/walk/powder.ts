/** Soft powder snow: round, see-through puffs that always face the camera, plus snow on the lens. */
import { uploadUsed } from "../render/instanceUpload.ts";
import * as THREE from "three";

const MAX_PUFFS = 120;

interface Puff {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number; life: number; size: number;
}

let puffTexture: THREE.CanvasTexture | null = null;

function getPuffTexture(): THREE.CanvasTexture {
  if (puffTexture) return puffTexture;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const c = cv.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.4, "rgba(255,255,255,0.6)");
  g.addColorStop(0.75, "rgba(250,252,255,0.18)");
  g.addColorStop(1, "rgba(250,252,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  puffTexture = new THREE.CanvasTexture(cv);
  return puffTexture;
}

export class PowderCloud {
  private readonly mesh: THREE.InstancedMesh;
  private readonly fade: THREE.InstancedBufferAttribute;
  private readonly puffs: Puff[] = [];
  private next = 0;
  private readonly dummy = new THREE.Object3D();

  constructor(private readonly scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS), 1);
    geo.setAttribute("aFade", this.fade);
    const mat = new THREE.MeshBasicMaterial({ map: getPuffTexture(), transparent: true, depthWrite: false, color: 0xf9fcff });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aFade;\nvarying float vFade;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFade = aFade;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vFade;")
        .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= vFade;");
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    for (let i = 0; i < MAX_PUFFS; i += 1) this.puffs.push({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, size: 1 });
    scene.add(this.mesh);
  }

  burst(x: number, y: number, z: number, vx: number, vz: number, count: number, force: number): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.puffs[this.next]!;
      this.next = (this.next + 1) % MAX_PUFFS;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * force;
      p.x = x + Math.cos(a) * 0.4;
      p.y = y;
      p.z = z + Math.sin(a) * 0.4;
      p.vx = vx + Math.cos(a) * r;
      p.vy = 0.8 + Math.random() * force * 0.8;
      p.vz = vz + Math.sin(a) * r;
      p.age = 0;
      p.life = 0.7 + Math.random() * 0.75;
      p.size = 0.7 + Math.random() * 1.1;
    }
  }

  update(dt: number, camera: THREE.Camera): void {
    const drag = Math.exp(-dt * 2.3);
    for (let i = 0; i < MAX_PUFFS; i += 1) {
      const p = this.puffs[i]!;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        this.dummy.position.set(0, -99, 0);
        this.dummy.scale.setScalar(0.001);
        this.fade.setX(i, 0);
      } else {
        p.vx *= drag;
        p.vz *= drag;
        p.vy = p.vy * drag - 1.7 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.quaternion.copy(camera.quaternion);
        this.dummy.scale.setScalar(p.size * (0.55 + 1.7 * k));
        this.fade.setX(i, Math.min(1, k * 10) * (1 - k) * 0.75);
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    uploadUsed(this.mesh.instanceMatrix, this.mesh.count);
    this.fade.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** Snow hits the camera, sticks and slides off. Skipped with reduced motion. */
export function splashLensSnow(strength: number): void {
  if (typeof document === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  document.querySelector(".lens-snow")?.remove();
  const el = document.createElement("div");
  el.className = "lens-snow";
  const n = Math.round(10 + 22 * Math.min(1, strength));
  for (let i = 0; i < n; i += 1) {
    const flake = document.createElement("i");
    const size = 24 + Math.random() * 110 * strength;
    flake.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size * (0.8 + Math.random() * 0.4)}px;--slide:${40 + Math.random() * 190}px;animation-delay:${Math.random() * 90}ms;animation-duration:${900 + Math.random() * 900}ms`;
    el.appendChild(flake);
  }
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 2100);
}
