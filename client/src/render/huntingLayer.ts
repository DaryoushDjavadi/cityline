/**
 * Instanced low-poly forest wildlife renderer for Cityline ("Jagen", Phase 1).
 * Uses one THREE.InstancedMesh per species (8 draw calls max), styled in the
 * Modellbau palette (docs/STYLE.md) — visible in both build mode and walk mode.
 * Stylized hits: animal tips cleanly onto its side and shrinks away (NO blood).
 */

import * as THREE from "three";
import { MAX_LOCAL_ANIMALS, type HuntingAnimal, type HuntingDogState } from "../walk/huntingSim.ts";
import { HUNTING_SPECIES, type HuntingAnimalKind } from "../walk/huntingStore.ts";

interface ColoredPart {
  geo: THREE.BufferGeometry;
  color: number;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.rotateX(rx), g.rotateY(ry), g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function mergeColored(parts: ColoredPart[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const items = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.computeVertexNormals();
    totalVerts += g.attributes.position.count;
    return { g, c: new THREE.Color(p.color) };
  });
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const { g, c } of items) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 1) {
      const k = (off + i) * 3;
      pos[k] = p.getX(i);
      pos[k + 1] = p.getY(i);
      pos[k + 2] = p.getZ(i);
      if (n) {
        norm[k] = n.getX(i);
        norm[k + 1] = n.getY(i);
        norm[k + 2] = n.getZ(i);
      }
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
    off += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}

function buildSpeciesGeometry(kind: HuntingAnimalKind): THREE.BufferGeometry {
  const parts: ColoredPart[] = [];
  const add = (color: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    parts.push({ geo: box(w, h, d, x, y, z, rx, ry, rz), color });
  };

  // Palette from docs/STYLE.md (warm Modellbau, plum-darks, cream highlights, no pure black)
  const PLUM = 0x5b4c58;
  const CREAM = 0xf6ebd9;
  const WHITE = 0xfaf6ee;
  const BRICK = 0xd9482c;
  const ORANGE = 0xe8652d;
  const OCHRE = 0xf0a83c;
  const PETROL = 0x2f9c9c;
  const PINE = 0x2f6a48;

  if (kind === "deer") {
    const coat = 0xa86b3e;
    const belly = 0xd9b896;
    const antler = 0xe4d8c4;
    // Body & belly
    add(coat, 0.56, 0.52, 1.32, 0, 1.02, 0);
    add(belly, 0.44, 0.16, 1.04, 0, 0.78, 0);
    // 4 slender legs
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.46, 0.44]) {
        add(coat, 0.12, 0.78, 0.12, lx, 0.42, lz);
        add(PLUM, 0.13, 0.12, 0.13, lx, 0.06, lz);
      }
    }
    // Neck & head (+z forward)
    add(coat, 0.24, 0.56, 0.28, 0, 1.42, 0.58, 0.28);
    add(coat, 0.26, 0.26, 0.44, 0, 1.72, 0.78);
    add(PLUM, 0.14, 0.1, 0.1, 0, 1.69, 1.01);
    // Ears
    add(coat, 0.1, 0.18, 0.06, -0.16, 1.88, 0.64, 0, 0, 0.35);
    add(coat, 0.1, 0.18, 0.06, 0.16, 1.88, 0.64, 0, 0, -0.35);
    // Stag antlers
    add(antler, 0.05, 0.44, 0.05, -0.14, 2.02, 0.68, -0.15, 0, 0.36);
    add(antler, 0.05, 0.44, 0.05, 0.14, 2.02, 0.68, -0.15, 0, -0.36);
    add(antler, 0.04, 0.22, 0.04, -0.25, 2.1, 0.76, 0.35, 0, 0.65);
    add(antler, 0.04, 0.22, 0.04, 0.25, 2.1, 0.76, 0.35, 0, -0.65);
    // White tail
    add(WHITE, 0.16, 0.2, 0.14, 0, 1.08, -0.7);
  } else if (kind === "boar") {
    const coat = 0x5c4749;
    const bristle = 0x4b3c46;
    const snout = 0x8d6c68;
    add(coat, 0.62, 0.54, 1.15, 0, 0.64, 0);
    add(bristle, 0.22, 0.14, 0.88, 0, 0.94, 0.06);
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.36, 0.36]) add(PLUM, 0.15, 0.42, 0.15, lx, 0.21, lz);
    }
    add(coat, 0.44, 0.4, 0.42, 0, 0.66, 0.66);
    add(snout, 0.24, 0.18, 0.22, 0, 0.56, 0.92);
    // Tusks
    add(CREAM, 0.05, 0.14, 0.05, -0.14, 0.6, 0.92, -0.3, 0, 0.35);
    add(CREAM, 0.05, 0.14, 0.05, 0.14, 0.6, 0.92, -0.3, 0, -0.35);
    // Ears & short tail
    add(bristle, 0.12, 0.14, 0.06, -0.18, 0.9, 0.62);
    add(bristle, 0.12, 0.14, 0.06, 0.18, 0.9, 0.62);
    add(PLUM, 0.08, 0.14, 0.08, 0, 0.68, -0.6);
  } else if (kind === "fox") {
    add(ORANGE, 0.32, 0.3, 0.78, 0, 0.44, 0);
    add(CREAM, 0.24, 0.2, 0.24, 0, 0.42, 0.34);
    for (const lx of [-0.11, 0.11]) {
      for (const lz of [-0.26, 0.26]) add(PLUM, 0.08, 0.3, 0.08, lx, 0.15, lz);
    }
    add(ORANGE, 0.26, 0.22, 0.32, 0, 0.56, 0.48);
    add(CREAM, 0.14, 0.1, 0.16, 0, 0.52, 0.68);
    add(ORANGE, 0.08, 0.16, 0.06, -0.1, 0.72, 0.42);
    add(ORANGE, 0.08, 0.16, 0.06, 0.1, 0.72, 0.42);
    // Bushy tail with white tip
    add(ORANGE, 0.18, 0.18, 0.48, 0, 0.46, -0.58, 0.18);
    add(WHITE, 0.16, 0.16, 0.18, 0, 0.41, -0.84, 0.18);
  } else if (kind === "hare") {
    const fur = 0xb5956b;
    add(fur, 0.26, 0.24, 0.48, 0, 0.26, 0);
    for (const lx of [-0.09, 0.09]) {
      add(fur, 0.08, 0.18, 0.14, lx, 0.09, -0.14);
      add(fur, 0.07, 0.16, 0.08, lx, 0.08, 0.16);
    }
    add(fur, 0.2, 0.18, 0.22, 0, 0.38, 0.26);
    // Long hare ears
    add(fur, 0.06, 0.26, 0.06, -0.07, 0.56, 0.22, -0.18);
    add(fur, 0.06, 0.26, 0.06, 0.07, 0.56, 0.22, -0.18);
    add(WHITE, 0.12, 0.12, 0.12, 0, 0.28, -0.28);
  } else if (kind === "duck") {
    const wing = 0x8e7255;
    add(wing, 0.28, 0.22, 0.46, 0, 0.24, 0);
    add(CREAM, 0.22, 0.1, 0.36, 0, 0.18, 0);
    add(PETROL, 0.18, 0.18, 0.2, 0, 0.4, 0.24);
    add(OCHRE, 0.12, 0.06, 0.16, 0, 0.38, 0.4);
    add(OCHRE, 0.06, 0.14, 0.08, -0.08, 0.07, 0);
    add(OCHRE, 0.06, 0.14, 0.08, 0.08, 0.07, 0);
  } else if (kind === "pheasant") {
    const rust = 0xc45e32;
    add(rust, 0.24, 0.22, 0.44, 0, 0.3, 0);
    add(PINE, 0.16, 0.22, 0.16, 0, 0.46, 0.22);
    add(BRICK, 0.18, 0.08, 0.1, 0, 0.5, 0.26);
    add(OCHRE, 0.08, 0.05, 0.12, 0, 0.48, 0.35);
    // Long tail feathers
    add(OCHRE, 0.1, 0.08, 0.62, 0, 0.34, -0.46, 0.15);
    add(OCHRE, 0.05, 0.2, 0.05, -0.06, 0.1, 0);
    add(OCHRE, 0.05, 0.2, 0.05, 0.06, 0.1, 0);
  } else if (kind === "bear") {
    const fur = 0x5e4234;
    const snout = 0x8a6953;
    add(fur, 0.96, 0.88, 1.72, 0, 0.96, 0);
    // Hump
    add(fur, 0.84, 0.28, 0.64, 0, 1.44, 0.32);
    for (const lx of [-0.32, 0.32]) {
      for (const lz of [-0.56, 0.56]) add(fur, 0.28, 0.62, 0.28, lx, 0.31, lz);
    }
    add(fur, 0.56, 0.5, 0.54, 0, 1.18, 0.96);
    add(snout, 0.3, 0.24, 0.26, 0, 1.08, 1.3);
    add(PLUM, 0.14, 0.1, 0.08, 0, 1.12, 1.44);
    add(fur, 0.14, 0.14, 0.1, -0.22, 1.48, 0.92);
    add(fur, 0.14, 0.14, 0.1, 0.22, 1.48, 0.92);
  } else {
    // wolf
    const coat = 0x7a7078;
    const chest = 0xd6cfc8;
    add(coat, 0.44, 0.44, 1.12, 0, 0.66, 0);
    add(chest, 0.36, 0.28, 0.42, 0, 0.6, 0.36);
    for (const lx of [-0.15, 0.15]) {
      for (const lz of [-0.38, 0.38]) add(coat, 0.11, 0.46, 0.11, lx, 0.23, lz);
    }
    add(coat, 0.34, 0.32, 0.4, 0, 0.84, 0.66);
    add(chest, 0.18, 0.14, 0.22, 0, 0.78, 0.92);
    add(PLUM, 0.1, 0.08, 0.08, 0, 0.8, 1.04);
    add(coat, 0.09, 0.18, 0.06, -0.13, 1.06, 0.58);
    add(coat, 0.09, 0.18, 0.06, 0.13, 1.06, 0.58);
    add(coat, 0.16, 0.16, 0.5, 0, 0.64, -0.74, -0.28);
  }

  return mergeColored(parts);
}

export class HuntingLayer {
  readonly group = new THREE.Group();
  private readonly dogGroup = new THREE.Group();
  private readonly dogTail: THREE.Mesh;
  private readonly meshes = new Map<HuntingAnimalKind, THREE.InstancedMesh>();
  private readonly material: THREE.MeshStandardMaterial;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.group.name = "hunting-wildlife";
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.04,
      flatShading: true,
    });
    for (const spec of HUNTING_SPECIES) {
      const geo = buildSpeciesGeometry(spec.kind);
      const mesh = new THREE.InstancedMesh(geo, this.material, MAX_LOCAL_ANIMALS);
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.meshes.set(spec.kind, mesh);
    }
    const dogMat = new THREE.MeshStandardMaterial({ color: 0x9b683b, roughness: 0.78 });
    const dogDark = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.82 });
    const dogCollar = new THREE.MeshStandardMaterial({ color: 0xd9482c, roughness: 0.55 });
    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      this.dogGroup.add(m);
      return m;
    };
    addBox(0.36, 0.34, 0.78, 0, 0.44, 0, dogMat);
    addBox(0.28, 0.28, 0.34, 0, 0.62, 0.42, dogMat);
    addBox(0.18, 0.14, 0.22, 0, 0.56, 0.62, dogDark);
    addBox(0.08, 0.2, 0.12, -0.16, 0.58, 0.38, dogDark);
    addBox(0.08, 0.2, 0.12, 0.16, 0.58, 0.38, dogDark);
    addBox(0.3, 0.1, 0.14, 0, 0.52, 0.26, dogCollar);
    addBox(0.11, 0.32, 0.11, -0.12, 0.16, 0.26, dogDark);
    addBox(0.11, 0.32, 0.11, 0.12, 0.16, 0.26, dogDark);
    addBox(0.11, 0.32, 0.11, -0.12, 0.16, -0.26, dogDark);
    addBox(0.11, 0.32, 0.11, 0.12, 0.16, -0.26, dogDark);
    this.dogTail = addBox(0.08, 0.08, 0.32, 0, 0.58, -0.48, dogDark);
    this.dogTail.rotation.x = 0.45;
    this.dogGroup.visible = false;
    this.group.add(this.dogGroup);
  }

  /** Sync all active animals into per-species InstancedMeshes. */
  paint(animals: readonly HuntingAnimal[], cameraPos: THREE.Vector3, buildModeScale = 1): void {
    const counts = new Map<HuntingAnimalKind, number>();
    for (const spec of HUNTING_SPECIES) counts.set(spec.kind, 0);

    for (const a of animals) {
      const mesh = this.meshes.get(a.kind);
      if (!mesh) continue;
      const idx = counts.get(a.kind) ?? 0;
      if (idx >= MAX_LOCAL_ANIMALS) continue;

      // Simple LOD culling beyond 140 m
      const dx = a.x - cameraPos.x;
      const dz = a.z - cameraPos.z;
      if (dx * dx + dz * dz > 140 * 140) continue;

      const scaleBase = (0.88 + 0.24 * a.sizeRoll) * buildModeScale;
      const d = this.dummy;
      d.position.set(a.x, a.y, a.z);
      d.rotation.set(0, a.yaw, 0);

      if (a.state === "fallen") {
        // Stylized hit: cleanly tip over on side (90 deg) and shrink away, ZERO blood
        const t = Math.min(1, a.fallProgress);
        const fade = a.fallProgress > 0.85 ? Math.max(0.001, 1 - (a.fallProgress - 0.85) / 0.6) : 1;
        d.rotation.z = t * (Math.PI * 0.48);
        d.position.y = a.y + 0.15 * (1 - t);
        d.scale.setScalar(scaleBase * fade);
      } else {
        const moving = a.speed > 0.1;
        const hop = moving ? Math.abs(Math.sin(a.phase)) * (a.kind === "hare" ? 0.28 : 0.12) : 0;
        const sway = moving ? Math.sin(a.phase) * 0.08 : 0;
        const grazePitch = a.state === "graze" ? 0.12 + 0.05 * Math.sin(a.phase) : 0;
        d.position.y = a.y + hop;
        d.rotation.x = grazePitch;
        d.rotation.z = sway;
        d.scale.setScalar(scaleBase);
      }
      d.updateMatrix();
      mesh.setMatrixAt(idx, d.matrix);
      counts.set(a.kind, idx + 1);
    }

    for (const [kind, mesh] of this.meshes) {
      const next = counts.get(kind) ?? 0;
      mesh.count = next;
      if (next > 0) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      mesh.geometry.dispose();
    }
    this.material.dispose();
  }

  /** Paint the low-poly hunting dog (tracking & pointing toward game). */
  paintDog(dog: HuntingDogState): void {
    this.dogGroup.visible = dog.active;
    if (!dog.active) return;
    const bob = dog.mode === "point" ? 0 : Math.abs(Math.sin(dog.phase)) * 0.06;
    this.dogGroup.position.set(dog.x, dog.y + bob, dog.z);
    this.dogGroup.rotation.y = dog.yaw;
    this.dogTail.rotation.y = Math.sin(dog.phase * (dog.mode === "point" ? 2.6 : 1.7)) * 0.48;
  }
}
