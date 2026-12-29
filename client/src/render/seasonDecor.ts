/**
 * What people put in front of their houses in each season, and the hidden finds of the season. Two instanced meshes
 * for the decoration (one of them only the little lamps) and one for the finds; set again only when something changed.
 */
import * as THREE from "three";
import { cellCoords, cellToWorld, sampleLiveTerrainHeight, type CityState } from "../../../shared/src/index.ts";
import { homeCells } from "../../../shared/src/cells.ts";
import type { SeasonId } from "../../../shared/src/season.ts";
import { box, compose, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { seasonCaps } from "./seasonLook.ts";

const { brick, cream, teal, plum, white, yellow, wood, leaf } = STYLE;
const CAP = 56;
const ball = (x: number, y: number, z: number, s: number, color: number, sy = s): Part => ({ shape: "sphere", x, y, z, sx: s, sy, sz: s, color });
const rod = (x: number, y: number, z: number, r: number, h: number, color: number, more: Partial<Part> = {}): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...more });
const pumpkin = (x: number, y: number, z: number, s: number): Part[] => [
  ball(x - 0.16 * s, y, z, 0.42 * s, 0xe07a22, 0.4 * s), ball(x + 0.16 * s, y, z, 0.42 * s, 0xe88a2c, 0.4 * s), ball(x, y, z + 0.14 * s, 0.42 * s, 0xe8842a, 0.42 * s), ball(x, y, z - 0.14 * s, 0.42 * s, 0xd8701e, 0.4 * s),
  rod(x, y + 0.42 * s, z, 0.07 * s, 0.2 * s, 0x6e7c3c, { rz: 0.25 }),
];

/** Two of each season, turn and turn about. */
const DECOR: Record<SeasonId, readonly (() => Part[])[]> = {
  spring: [
    () => {
      const parts: Part[] = [box(0, 0.18, 0, 1.5, 0.36, 0.6, brick), box(0, 0.37, 0, 1.36, 0.06, 0.46, 0x6e4a34)];
      for (let i = 0; i < 9; i += 1) {
        const x = -0.56 + i * 0.14;
        const z = i % 2 ? 0.12 : -0.12;
        parts.push(rod(x, 0.56, z, 0.025, 0.36, leaf), ball(x, 0.8, z, 0.1, [brick, yellow, 0xe58aa4, white][i % 4]!, 0.13));
      }
      return parts;
    },
    () => {
      const parts: Part[] = [rod(0, 0.7, 0, 0.09, 1.4, wood), ball(0, 1.75, 0, 0.72, 0xf2b3c0, 0.62), ball(0.36, 1.5, 0.2, 0.42, 0xf7cdd4, 0.36), ball(-0.34, 1.56, -0.18, 0.42, 0xf7cdd4, 0.36)];
      for (let i = 0; i < 7; i += 1) parts.push(ball(Math.cos(i * 0.9) * 0.72, 1.15 + (i % 3) * 0.2, Math.sin(i * 0.9) * 0.72, 0.1, [brick, teal, yellow][i % 3]!, 0.14));
      return parts;
    },
  ],
  summer: [
    () => [
      rod(0, 1, 0, 0.05, 2, white), { shape: "cone", x: 0, y: 2.05, z: 0, sx: 1.15, sy: 0.5, sz: 1.15, color: brick }, ball(0, 2.33, 0, 0.09, cream),
      box(0.55, 0.3, 0, 0.6, 0.08, 1.3, yellow), box(0.55, 0.52, -0.72, 0.6, 0.08, 0.6, yellow, { rx: 0.9 }), box(0.55, 0.14, 0.3, 0.5, 0.28, 0.06, wood), box(0.55, 0.14, -0.4, 0.5, 0.28, 0.06, wood),
    ],
    () => {
      const parts: Part[] = [box(0, 0.16, 0, 1.6, 0.32, 0.5, wood)];
      for (let i = 0; i < 5; i += 1) {
        const x = -0.6 + i * 0.3;
        const y = 1.25 + (i % 3) * 0.24;
        parts.push(rod(x, y / 2, 0, 0.035, y, leaf), { shape: "cyl", x, y, z: 0.05, sx: 0.24, sy: 0.05, sz: 0.24, color: yellow, rx: 1.25 }, { shape: "cyl", x, y, z: 0.09, sx: 0.12, sy: 0.05, sz: 0.12, color: 0x6b4226, rx: 1.25 });
      }
      return parts;
    },
  ],
  autumn: [
    () => [...pumpkin(0, 0.34, 0, 0.95), ...pumpkin(0.72, 0.22, 0.2, 0.62), ...pumpkin(-0.62, 0.18, 0.3, 0.5)],
    () => [
      box(0, 0.32, 0, 1.3, 0.64, 0.7, 0xdab054), box(0, 0.32, 0.36, 1.32, 0.05, 0.02, brick), box(0, 0.5, 0.36, 1.32, 0.05, 0.02, brick), ...pumpkin(0.1, 0.92, 0, 0.7),
      rod(-0.95, 0.75, 0, 0.05, 1.5, wood), box(-0.95, 1.2, 0, 0.9, 0.06, 0.06, wood), box(-0.95, 1.0, 0, 0.42, 0.6, 0.2, plum), ball(-0.95, 1.52, 0, 0.19, cream), { shape: "cone", x: -0.95, y: 1.78, z: 0, sx: 0.3, sy: 0.34, sz: 0.3, color: 0x9a6a34 },
    ],
  ],
  winter: [
    () => [
      ball(0, 0.42, 0, 0.55, 0xf4f8ff, 0.5), ball(0, 1.12, 0, 0.4, 0xf4f8ff, 0.38), ball(0, 1.66, 0, 0.28, 0xf4f8ff), rod(0, 1.42, 0, 0.3, 0.1, brick), box(0.16, 1.2, 0.34, 0.12, 0.4, 0.06, brick, { rz: 0.15 }),
      { shape: "cone", x: 0, y: 1.64, z: 0.36, sx: 0.06, sy: 0.3, sz: 0.06, color: 0xe8842a, rx: 1.57 }, ball(-0.1, 1.74, 0.24, 0.035, plum), ball(0.1, 1.74, 0.24, 0.035, plum), ball(0, 1.2, 0.38, 0.04, plum), ball(0, 1.02, 0.4, 0.04, plum),
      rod(0, 1.9, 0, 0.3, 0.05, plum), rod(0, 2.07, 0, 0.2, 0.32, plum), rod(-0.55, 1.28, 0, 0.03, 0.7, wood, { rz: 0.9 }), rod(0.55, 1.28, 0, 0.03, 0.7, wood, { rz: -0.9 }),
    ],
    () => {
      const parts: Part[] = [rod(0, 0.2, 0, 0.12, 0.4, wood)];
      for (const [y, s] of [[0.85, 0.95], [1.4, 0.74], [1.9, 0.52], [2.32, 0.32]] as const) parts.push({ shape: "cone", x: 0, y, z: 0, sx: s, sy: 0.85, sz: s, color: 0x2f6a48 });
      parts.push(box(0.75, 0.16, 0.5, 0.36, 0.32, 0.36, brick), box(0.75, 0.16, 0.5, 0.37, 0.33, 0.08, cream), box(-0.7, 0.12, 0.62, 0.3, 0.24, 0.3, teal), box(-0.7, 0.12, 0.62, 0.08, 0.25, 0.31, yellow));
      return parts;
    },
  ],
};

/** Coloured lamps on the little fir tree. */
function lamps(): Part[] {
  const parts: Part[] = [ball(0, 2.86, 0, 0.12, 0xffd75a)];
  const colors = [0xffc65a, 0xff6a4d, 0x7fe0d0, 0xffe9b0];
  for (let i = 0; i < 22; i += 1) {
    const t = i / 21;
    const r = 0.92 - t * 0.68;
    parts.push(ball(Math.cos(i * 1.9) * r, 0.55 + t * 1.85, Math.sin(i * 1.9) * r, 0.065, colors[i % 4]!));
  }
  return parts;
}

export const FIND_NAMES: Readonly<Record<SeasonId, readonly [one: string, many: string]>> = {
  spring: ["Osterei", "Ostereier"], summer: ["Muschel", "Muscheln"], autumn: ["Kürbis", "Kürbisse"], winter: ["Geschenk", "Geschenke"],
};
const FIND: Record<SeasonId, () => Part[]> = {
  spring: () => [ball(0, 0.5, 0, 0.36, brick, 0.48), rod(0, 0.5, 0, 0.37, 0.12, cream), rod(0, 0.7, 0, 0.32, 0.06, yellow), rod(0, 0.3, 0, 0.33, 0.06, yellow), ball(0, 0.05, 0, 0.42, leaf, 0.1)],
  summer: () => {
    const parts: Part[] = [box(0, 0.22, -0.2, 0.34, 0.16, 0.16, 0xe89a86)];
    for (let i = -3; i <= 3; i += 1) parts.push({ shape: "sphere", x: Math.sin(i * 0.36) * 0.3, y: 0.24 + Math.cos(i * 0.36) * 0.32, z: 0, sx: 0.09, sy: 0.4, sz: 0.12, rz: -i * 0.36, color: i % 2 ? 0xf7d3c4 : 0xf2a791 });
    return parts;
  },
  autumn: () => pumpkin(0, 0.42, 0, 1),
  winter: () => [box(0, 0.36, 0, 0.66, 0.66, 0.66, teal), box(0, 0.36, 0, 0.68, 0.68, 0.14, cream), box(0, 0.36, 0, 0.14, 0.68, 0.68, cream), ball(-0.14, 0.78, 0, 0.15, brick, 0.1), ball(0.14, 0.78, 0, 0.15, brick, 0.1)],
};

const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;

export class SeasonDecor {
  readonly group = new THREE.Group();
  private readonly material = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }), "season-decor");
  private readonly plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
  private readonly shine = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private sets: { mesh: THREE.InstancedMesh; which: number }[] = [];
  private finds: THREE.InstancedMesh | null = null;
  private halo: THREE.InstancedMesh | null = null;
  private spots: { x: number; y: number; z: number }[] = [];
  private season: SeasonId | null = null;
  private stamp = "";
  private readonly dummy = new THREE.Object3D();

  private build(season: SeasonId): void {
    for (const { mesh } of this.sets) this.drop(mesh);
    if (this.finds) this.drop(this.finds);
    this.season = season;
    this.sets = DECOR[season].map((make, which) => ({ mesh: this.make(compose(make()), this.material, CAP), which }));
    if (season === "winter") this.sets.push({ mesh: this.make(compose(lamps()), this.shine, CAP), which: 1 });
    this.finds = this.make(compose(FIND[season](), 2), this.plain, 12);
    this.finds.castShadow = true;
    if (!this.halo) {
      const ring = new THREE.RingGeometry(0.62, 0.82, 28).rotateX(-Math.PI / 2);
      this.halo = new THREE.InstancedMesh(ring, new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.75, depthWrite: false }), 12);
      this.halo.frustumCulled = false;
      this.group.add(this.halo);
    }
  }

  private make(geometry: THREE.BufferGeometry, material: THREE.Material, room: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, room);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  private drop(mesh: THREE.InstancedMesh): void {
    this.group.remove(mesh);
    mesh.geometry.dispose();
    mesh.dispose();
  }

  /** `built` changes when houses or roads did. */
  sync(city: CityState, season: SeasonId, built: string): void {
    const stamp = `${season}:${built}`;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    if (season !== this.season) this.build(season);
    const counts = [0, 0];
    const cells = homeCells(city);
    const every = Math.max(1, Math.ceil(cells.length / (CAP * 2)));
    for (let i = 0; i < cells.length; i += every) {
      const cell = cells[i]!;
      const { x, y } = cellCoords(city, cell);
      const side = SIDES.findIndex(([dx, dy]) => x + dx >= 0 && x + dx < city.width && y + dy >= 0 && y + dy < city.height && city.roads[(y + dy) * city.width + x + dx]! > 0);
      if (side < 0) continue;
      const [dx, dz] = SIDES[side]!;
      const which = ((cell * 2654435761) >>> 9) % 2;
      const slot = counts[which]!;
      if (slot >= CAP) continue;
      const mid = cellToWorld(city, x, y);
      const lean = cell % 2 ? 3.7 : -3.7;
      const wx = mid.x + dx * 4.1 + dz * lean;
      const wz = mid.z + dz * 4.1 + dx * lean;
      this.dummy.position.set(wx, sampleLiveTerrainHeight(city, wx, wz) + 0.08, wz);
      this.dummy.rotation.set(0, Math.atan2(dx, dz), 0);
      this.dummy.scale.setScalar(0.72);
      this.dummy.updateMatrix();
      for (const set of this.sets) if (set.which === which) set.mesh.setMatrixAt(slot, this.dummy.matrix);
      counts[which] = slot + 1;
    }
    for (const set of this.sets) {
      set.mesh.count = counts[set.which]!;
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Where the finds are that the player has not picked up yet. */
  setFinds(spots: { x: number; y: number; z: number }[]): void {
    this.spots = spots;
  }

  update(time: number, camera: THREE.Vector3, far: number): void {
    this.group.visible = far < 320;
    if (!this.finds || !this.halo) return;
    let shown = 0;
    if (far < 160) for (const spot of this.spots) {
      if (Math.hypot(spot.x - camera.x, spot.z - camera.z) > 150) continue;
      this.dummy.position.set(spot.x, spot.y + 0.32 + Math.sin(time * 2 + spot.x) * 0.1, spot.z);
      this.dummy.rotation.set(0, time * 0.9 + spot.z, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.finds.setMatrixAt(shown, this.dummy.matrix);
      this.dummy.position.y = spot.y + 0.3;
      this.dummy.scale.setScalar(1 + 0.12 * Math.sin(time * 3));
      this.dummy.updateMatrix();
      this.halo.setMatrixAt(shown, this.dummy.matrix);
      shown += 1;
    }
    this.finds.count = this.halo.count = shown;
    this.finds.visible = this.halo.visible = shown > 0;
    if (shown) this.finds.instanceMatrix.needsUpdate = this.halo.instanceMatrix.needsUpdate = true;
  }
}

