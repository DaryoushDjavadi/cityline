/** A rope between two points that hangs through when it is slack. */
import * as THREE from "three";

const PARTS = 8;
const geometry = new THREE.CylinderGeometry(0.028, 0.028, 1, 5, 1, true);
const material = new THREE.MeshStandardMaterial({ color: 0xf5b83a, roughness: 0.8 });
const UP = new THREE.Vector3(0, 1, 0);

export class TowLine {
  readonly line = new THREE.InstancedMesh(geometry, material, PARTS);
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly size = new THREE.Vector3(1, 1, 1);
  private readonly turn = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();

  constructor() { this.line.frustumCulled = false; }

  set(from: THREE.Vector3, to: THREE.Vector3, sag: number, ground: (x: number, z: number) => number): void {
    const { a, b, mid, size } = this;
    a.copy(from);
    for (let i = 0; i < PARTS; i += 1) {
      const k = (i + 1) / PARTS;
      b.lerpVectors(from, to, k);
      b.y -= sag * 4 * k * (1 - k);
      if (k < 1) b.y = Math.max(b.y, ground(b.x, b.z) + 0.04);
      mid.addVectors(a, b).multiplyScalar(0.5);
      size.y = a.distanceTo(b) || 0.001;
      this.turn.setFromUnitVectors(UP, a.subVectors(b, a).divideScalar(size.y));
      this.line.setMatrixAt(i, this.matrix.compose(mid, this.turn, size));
      a.copy(b);
    }
    this.line.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { this.line.dispose(); }
}
