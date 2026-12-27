import * as THREE from "three";

/**
 * Same results as the methods of BufferGeometry, straight on the number arrays.
 * three.js goes through a getter and a setter per number, and models are built from thousands of small parts.
 */

/** Vertex normals like BufferGeometry.computeVertexNormals(). */
export function normalsOf(position: ArrayLike<number>, index: ArrayLike<number> | null): Float32Array {
  const normal = new Float32Array(position.length);
  const count = index ? index.length : position.length / 3;
  for (let i = 0; i < count; i += 3) {
    const a = (index ? index[i]! : i) * 3;
    const b = (index ? index[i + 1]! : i + 1) * 3;
    const c = (index ? index[i + 2]! : i + 2) * 3;
    const bx = position[b]!;
    const by = position[b + 1]!;
    const bz = position[b + 2]!;
    const cx = position[c]! - bx;
    const cy = position[c + 1]! - by;
    const cz = position[c + 2]! - bz;
    const ax = position[a]! - bx;
    const ay = position[a + 1]! - by;
    const az = position[a + 2]! - bz;
    const x = cy * az - cz * ay;
    const y = cz * ax - cx * az;
    const z = cx * ay - cy * ax;
    normal[a] += x;
    normal[a + 1] += y;
    normal[a + 2] += z;
    normal[b] += x;
    normal[b + 1] += y;
    normal[b + 2] += z;
    normal[c] += x;
    normal[c + 1] += y;
    normal[c + 2] += z;
  }
  unitLength(normal);
  return normal;
}

function unitLength(list: Float32Array): void {
  for (let i = 0; i < list.length; i += 3) {
    const x = list[i]!;
    const y = list[i + 1]!;
    const z = list[i + 2]!;
    const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    list[i] = x * k;
    list[i + 1] = y * k;
    list[i + 2] = z * k;
  }
}

const turn = new THREE.Matrix3();

/** Positions through `m`, written to `to` from number `at` on. */
export function movePoints(from: ArrayLike<number>, m: THREE.Matrix4, to: Float32Array, at = 0): void {
  const e = m.elements;
  for (let i = 0; i < from.length; i += 3) {
    const x = from[i]!;
    const y = from[i + 1]!;
    const z = from[i + 2]!;
    to[at + i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    to[at + i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    to[at + i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
  }
}

/** Normals through `m`, written to `to` from number `at` on. */
export function turnNormals(from: ArrayLike<number>, m: THREE.Matrix4, to: Float32Array, at = 0): void {
  const e = turn.getNormalMatrix(m).elements;
  for (let i = 0; i < from.length; i += 3) {
    const nx = from[i]!;
    const ny = from[i + 1]!;
    const nz = from[i + 2]!;
    const x = e[0]! * nx + e[3]! * ny + e[6]! * nz;
    const y = e[1]! * nx + e[4]! * ny + e[7]! * nz;
    const z = e[2]! * nx + e[5]! * ny + e[8]! * nz;
    const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    to[at + i] = x * k;
    to[at + i + 1] = y * k;
    to[at + i + 2] = z * k;
  }
}

/** geometry.applyMatrix4(m) for plain float positions and normals (no bounds, no tangents). */
export function moveShape(geometry: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const position = geometry.getAttribute("position").array as Float32Array;
  movePoints(position, m, position);
  const normal = geometry.getAttribute("normal")?.array as Float32Array | undefined;
  if (normal) turnNormals(normal, m, normal);
  return geometry;
}
