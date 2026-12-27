import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";

interface DustPuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  color: number;
}

interface ImpactRing {
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  maxRadius: number;
  color: number;
}

const MAX_PUFFS = 220;
const MAX_RINGS = 48;

const BUILD_DUST = [0xf4ead8, 0xe8dcc4, 0xdccaa8, 0xf8f2e4];
const DEMOLISH_DUST = [0xc8bfb2, 0xa89f92, 0xb8a08a, 0x92897e, 0xd4c8b6];

/**
 * 0.150: Tactile 3D build & demolish juice.
 * Pooled InstancedMeshes (0 per-frame allocations) for ground impact rings and rising dust/rubble puffs.
 */
export class BuildFxLayer {
  private readonly puffsMesh: THREE.InstancedMesh;
  private readonly ringsMesh: THREE.InstancedMesh;
  private readonly puffs: DustPuff[] = [];
  private readonly rings: ImpactRing[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private seed = 1337;

  constructor(scene: THREE.Scene) {
    const puffGeo = new THREE.IcosahedronGeometry(0.55, 1);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.puffsMesh = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
    this.puffsMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 3), 3);
    this.puffsMesh.count = 0;
    this.puffsMesh.frustumCulled = false;
    this.puffsMesh.renderOrder = 6;

    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.ringsMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
    this.ringsMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
    this.ringsMesh.count = 0;
    this.ringsMesh.frustumCulled = false;
    this.ringsMesh.renderOrder = 5;

    scene.add(this.puffsMesh, this.ringsMesh);
  }

  private rand(): number {
    let x = this.seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return ((x >>> 0) % 10000) / 10000;
  }

  spawnBuild(x: number, y: number, z: number, radius = 4.6): void {
    const count = 7;
    for (let i = 0; i < count; i += 1) {
      if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
      const angle = (i / count) * Math.PI * 2 + (this.rand() - 0.5) * 0.45;
      const dist = radius * (0.45 + this.rand() * 0.35);
      const speed = 2.6 + this.rand() * 2.4;
      this.puffs.push({
        x: x + Math.cos(angle) * dist,
        y: y + 0.35 + this.rand() * 0.25,
        z: z + Math.sin(angle) * dist,
        vx: Math.cos(angle) * speed,
        vy: 1.8 + this.rand() * 1.9,
        vz: Math.sin(angle) * speed,
        age: 0,
        life: 0.44 + this.rand() * 0.16,
        size: 0.85 + this.rand() * 0.65,
        color: BUILD_DUST[i % BUILD_DUST.length]!,
      });
    }
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({
      x,
      y: y + 0.16,
      z,
      age: 0,
      life: 0.42,
      maxRadius: radius * 1.25,
      color: 0xf6e6c4,
    });
  }

  spawnDemolish(x: number, y: number, z: number, radius = 4.6): void {
    const count = 10;
    for (let i = 0; i < count; i += 1) {
      if (this.puffs.length >= MAX_PUFFS) this.puffs.shift();
      const angle = (i / count) * Math.PI * 2 + (this.rand() - 0.5) * 0.55;
      const dist = radius * (0.15 + this.rand() * 0.55);
      const speed = 2.2 + this.rand() * 3.4;
      this.puffs.push({
        x: x + Math.cos(angle) * dist,
        y: y + 0.5 + this.rand() * 1.1,
        z: z + Math.sin(angle) * dist,
        vx: Math.cos(angle) * speed,
        vy: 3.1 + this.rand() * 2.8,
        vz: Math.sin(angle) * speed,
        age: 0,
        life: 0.56 + this.rand() * 0.24,
        size: 1.1 + this.rand() * 0.9,
        color: DEMOLISH_DUST[i % DEMOLISH_DUST.length]!,
      });
    }
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({
      x,
      y: y + 0.16,
      z,
      age: 0,
      life: 0.48,
      maxRadius: radius * 1.35,
      color: 0xd4c2a8,
    });
  }

  update(dt: number): void {
    const step = Math.min(0.05, Math.max(0.001, dt));

    let pSlot = 0;
    for (let i = this.puffs.length - 1; i >= 0; i -= 1) {
      const p = this.puffs[i]!;
      p.age += step;
      if (p.age >= p.life) {
        this.puffs.splice(i, 1);
        continue;
      }
      const t = p.age / p.life;
      const drag = Math.max(0, 1 - step * 3.2);
      p.vx *= drag;
      p.vz *= drag;
      p.vy -= step * 1.6;
      p.x += p.vx * step;
      p.y = Math.max(p.y + p.vy * step, 0.05);
      p.z += p.vz * step;

      const grow = Math.sin(Math.min(1, t * 2.2) * (Math.PI / 2));
      const fade = 1 - t * t;
      const s = Math.max(0.02, p.size * (0.45 + grow * 0.95) * fade);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(t * 2.1 + i, t * 1.7, i * 0.5);
      this.dummy.scale.setScalar(s);
      this.dummy.updateMatrix();
      this.puffsMesh.setMatrixAt(pSlot, this.dummy.matrix);
      this.color.setHex(p.color);
      this.puffsMesh.setColorAt(pSlot, this.color);
      pSlot += 1;
    }
    this.puffsMesh.count = pSlot;
    this.puffsMesh.visible = pSlot > 0;
    if (pSlot > 0) {
      uploadUsed(this.puffsMesh.instanceMatrix, this.puffsMesh.count);
      if (this.puffsMesh.instanceColor) uploadUsed(this.puffsMesh.instanceColor, this.puffsMesh.count);
    }

    let rSlot = 0;
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += step;
      if (r.age >= r.life) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.life;
      const ease = 1 - (1 - t) ** 3;
      const rad = Math.max(0.2, r.maxRadius * (0.35 + ease * 0.65));
      const fade = 1 - t;
      this.dummy.position.set(r.x, r.y + ease * 0.12, r.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(rad, 1, rad);
      this.dummy.updateMatrix();
      this.ringsMesh.setMatrixAt(rSlot, this.dummy.matrix);
      this.color.setHex(r.color).multiplyScalar(0.5 + fade * 0.5);
      this.ringsMesh.setColorAt(rSlot, this.color);
      rSlot += 1;
    }
    this.ringsMesh.count = rSlot;
    this.ringsMesh.visible = rSlot > 0;
    if (rSlot > 0) {
      uploadUsed(this.ringsMesh.instanceMatrix, this.ringsMesh.count);
      if (this.ringsMesh.instanceColor) uploadUsed(this.ringsMesh.instanceColor, this.ringsMesh.count);
    }
  }

  activeCount(): number {
    return this.puffs.length + this.rings.length;
  }
}
