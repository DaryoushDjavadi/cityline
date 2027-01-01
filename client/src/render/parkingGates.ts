/** The drive from a car park over the pavement down onto the street. Built anew only when a lot, a street or the ground changed. */
import * as THREE from "three";
import { CELL_SIZE, isDirt, isRoad, worldToCell, cellIndex, type CityState } from "../../../shared/src/index.ts";
import { compose } from "./models.ts";
import { PARKING_GATE, PARKING_TOP, parkingFloor } from "./parkingModel.ts";
import { streetGround } from "./roadTiles.ts";

const ASPHALT = new THREE.Color(0x645d6e);
const KERB = new THREE.Color(0xe4d8c4);
/** From the lot to where the asphalt of the street begins, in metres from the middle of the lot. */
const FROM = CELL_SIZE / 2 - 0.45;
const TO = CELL_SIZE / 2 + 2.05;
const LONG = 8;
/** Across: outer foot, kerb, kerb, lane. The same mirrored. */
const ACROSS = [-1.28, -1.16, -1.02, -1, -0.5, 0, 0.5, 1, 1.02, 1.16, 1.28] as const;
const isKerb = (w: number): boolean => Math.abs(w) > 1.01;

export class ParkingGates {
  readonly mesh: THREE.Mesh;
  private stamp = "";
  private floor: THREE.BufferGeometry | null = null;

  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  sync(city: CityState, lots: readonly { x: number; y: number; z: number; yaw: number }[]): void {
    const gates = lots.filter((lot) => {
      const c = worldToCell(city, lot.x + Math.cos(lot.yaw) * CELL_SIZE, lot.z - Math.sin(lot.yaw) * CELL_SIZE);
      if (!c) return false;
      const cell = cellIndex(city, c.x, c.y);
      return isRoad(city, cell) && !isDirt(city, cell);
    });
    // The height in front of the gate changes with the ground and with the corners of the street
    const stamp = lots.map((lot) => `${lot.x},${lot.z},${lot.y.toFixed(2)},${lot.yaw.toFixed(2)}`).join(";") + "|" + gates.map((lot) => {
      const [cos, sin] = [Math.cos(lot.yaw), Math.sin(lot.yaw)];
      const near = [-2, 2].map((w) => streetGround(city, lot.x + cos * 6.5 + sin * w, lot.z - sin * 6.5 + cos * w).toFixed(2));
      return `${lot.x},${lot.z},${lot.y.toFixed(2)},${lot.yaw.toFixed(2)},${near.join()}`;
    }).join(";");
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    const pos: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const floor = (this.floor ??= compose(parkingFloor()));
    const spots = floor.getAttribute("position");
    const tints = floor.getAttribute("color");
    for (const lot of lots) {
      const [cos, sin] = [Math.cos(lot.yaw), Math.sin(lot.yaw)];
      const first = pos.length / 3;
      for (let i = 0; i < spots.count; i += 1) {
        const [x, z] = [spots.getX(i), spots.getZ(i)];
        pos.push(lot.x + x * cos + z * sin, lot.y + spots.getY(i) + 0.012, lot.z + z * cos - x * sin);
        color.push(tints.getX(i), tints.getY(i), tints.getZ(i));
      }
      for (const i of floor.getIndex()!.array) index.push(first + i);
    }
    for (const lot of gates) {
      const [cos, sin] = [Math.cos(lot.yaw), Math.sin(lot.yaw)];
      const first = pos.length / 3;
      for (let i = 0; i <= LONG; i += 1) {
        const t = i / LONG;
        const u = FROM + (TO - FROM) * t;
        // Wider towards the street, so cars can turn in
        const half = PARKING_GATE + 0.95 * Math.max(0, (u - CELL_SIZE / 2) / (TO - CELL_SIZE / 2)) ** 2;
        for (const w of ACROSS) {
          const v = half * w;
          const x = lot.x + cos * u + sin * v;
          const z = lot.z - sin * u + cos * v;
          const blend = Math.max(0, Math.min(1, (u - CELL_SIZE / 2 + 0.1) / 1.7));
          const ease = blend * blend * (3 - 2 * blend);
          const top = lot.y + PARKING_TOP + 0.015;
          const street = streetGround(city, x, z) + 0.03;
          const outer = Math.abs(w) > 1.2;
          const rim = isKerb(w) && !outer ? 0.09 * (1 - ease) : 0;
          // The outer foot reaches down to the pavement, so no gap shows from the side
          pos.push(x, outer ? Math.min(street, top) - 0.06 : top + (street - top) * ease + rim, z);
          const c = isKerb(w) ? KERB : ASPHALT;
          color.push(c.r, c.g, c.b);
        }
      }
      const row = ACROSS.length;
      for (let i = 0; i < LONG; i += 1) for (let k = 0; k < row - 1; k += 1) {
        const a = first + i * row + k;
        index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
    this.mesh.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    if (index.length > 0) {
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
    }
    this.mesh.geometry = geometry;
    this.mesh.visible = index.length > 0;
  }
}
