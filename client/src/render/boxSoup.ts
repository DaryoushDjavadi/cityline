/** Triangles with colours, collected into one mesh. */
import * as THREE from "three";

export class Soup {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  private readonly c = new THREE.Color();

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hint: THREE.Vector3, color: number): void {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    if (n.dot(hint) < 0) {
      n.negate();
      [b, c] = [c, b];
    }
    this.c.setHex(color);
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hint: THREE.Vector3, color: number): void {
    this.tri(a, b, c, hint, color);
    this.tri(a, c, d, hint, color);
  }

  /** Oriented box: centre, size (x = across, y = up, z = along), yaw about Y. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, yaw: number, color: number, top = color): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const corner = (ix: number, iy: number, iz: number): THREE.Vector3 => {
      const lx = ix * sx * 0.5;
      const lz = iz * sz * 0.5;
      return new THREE.Vector3(cx + lx * cos + lz * sin, cy + iy * sy * 0.5, cz - lx * sin + lz * cos);
    };
    const right = new THREE.Vector3(cos, 0, -sin);
    const fwd = new THREE.Vector3(sin, 0, cos);
    const up = new THREE.Vector3(0, 1, 0);
    this.quad(corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1), up, top);
    this.quad(corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1), up.clone().negate(), color);
    this.quad(corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(1, -1, 1), right, color);
    this.quad(corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1), corner(-1, -1, 1), right.clone().negate(), color);
    this.quad(corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1), fwd, color);
    this.quad(corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1), fwd.clone().negate(), color);
  }

  get empty(): boolean { return this.pos.length === 0; }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return geometry;
  }
}
