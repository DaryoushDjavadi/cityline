import * as THREE from "three";
import { CELL_SIZE, cellCoords, sampleLiveTerrainHeight, type CityState } from "../../../shared/src/index.ts";

/** Points per cell edge; two follow the hills closely enough. */
const STEP = CELL_SIZE / 2;
const LIFT = 0.45;

/**
 * Range of the building in hand: a tinted area with a bright edge that follows the ground.
 * A flat square used to cut through every hill and hid the building itself.
 * The shape is only rebuilt when the cell or the ground changes.
 */
export class RangeArea {
  readonly mesh = new THREE.Group();
  private readonly fill = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: 0x3fb3ae, transparent: true, opacity: 0.08, depthWrite: false }),
  );
  private readonly edge = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }),
  );
  private key = "";

  constructor() {
    this.fill.renderOrder = 9;
    this.edge.renderOrder = 10;
    this.mesh.add(this.fill, this.edge);
    this.mesh.visible = false;
  }

  show(city: CityState, cell: number, radius: number): void {
    this.mesh.visible = cell >= 0;
    if (cell < 0) return;
    const key = `${cell}:${radius}:${city.width}:${city.revision}:${city.terrainDeltas?.rev ?? 0}`;
    if (key === this.key) return;
    this.key = key;
    const { x, y } = cellCoords(city, cell);
    const x0 = Math.max(0, x - radius);
    const y0 = Math.max(0, y - radius);
    const nx = (Math.min(city.width, x + radius + 1) - x0) * 2;
    const ny = (Math.min(city.height, y + radius + 1) - y0) * 2;
    const left = (x0 - city.width / 2) * CELL_SIZE;
    const top = (y0 - city.height / 2) * CELL_SIZE;
    const points = new Float32Array((nx + 1) * (ny + 1) * 3);
    for (let j = 0, at = 0; j <= ny; j += 1) {
      for (let i = 0; i <= nx; i += 1) {
        const wx = left + i * STEP;
        const wz = top + j * STEP;
        points[at++] = wx;
        points[at++] = Math.max(0, sampleLiveTerrainHeight(city, wx, wz)) + LIFT;
        points[at++] = wz;
      }
    }
    const row = nx + 1;
    const faces: number[] = [];
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const a = j * row + i;
        faces.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
      }
    }
    this.replace(this.fill, points, faces);

    // Edge: a narrow band along the border, pulled inwards
    const ring: number[] = [];
    for (let i = 0; i < nx; i += 1) ring.push(i);
    for (let j = 0; j < ny; j += 1) ring.push(j * row + nx);
    for (let i = nx; i > 0; i -= 1) ring.push(ny * row + i);
    for (let j = ny; j > 0; j -= 1) ring.push(j * row);
    const cx = left + (nx * STEP) / 2;
    const cz = top + (ny * STEP) / 2;
    const halfX = (nx * STEP) / 2;
    const halfZ = (ny * STEP) / 2;
    const band = new Float32Array(ring.length * 6);
    const bandFaces: number[] = [];
    ring.forEach((point, slot) => {
      const px = points[point * 3]!;
      const py = points[point * 3 + 1]! + 0.1;
      const pz = points[point * 3 + 2]!;
      band.set([px, py, pz, cx + (px - cx) * (1 - 1.1 / halfX), py, cz + (pz - cz) * (1 - 1.1 / halfZ)], slot * 6);
      const next = (slot + 1) % ring.length;
      bandFaces.push(slot * 2, slot * 2 + 1, next * 2, next * 2, slot * 2 + 1, next * 2 + 1);
    });
    this.replace(this.edge, band, bandFaces);
  }

  private replace(target: THREE.Mesh, points: Float32Array, faces: number[]): void {
    target.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(points, 3));
    geometry.setIndex(faces);
    geometry.computeBoundingSphere();
    target.geometry = geometry;
  }
}
