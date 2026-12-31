/** Records the actual rider, board, boat and kite into a fixed ring; playback puts the same models back at the recorded time. */
import * as THREE from "three";

const STRIDE = 11;

interface LineTrack {
  object: THREE.Line;
  attr: THREE.BufferAttribute;
  offset: number;
  length: number;
}

export class ReplayModels {
  roots: readonly THREE.Object3D[] | null = null;
  private rootCopy: THREE.Object3D[] = [];
  private nodes: THREE.Object3D[] = [];
  private lines: LineTrack[] = [];
  private readonly stack: THREE.Object3D[] = [];
  private data = new Float32Array(0);
  private saved = new Float32Array(0);
  private width = 0;
  private applied = false;
  private readonly qa = new THREE.Quaternion();
  private readonly qb = new THREE.Quaternion();

  constructor(readonly capacity: number) {}

  get bound(): boolean { return this.nodes.length > 0; }
  get byteLength(): number { return this.data.byteLength; }

  /** Called only when a sample is taken. True if the hierarchy is another one and had to be bound again. */
  bind(roots: readonly THREE.Object3D[], check: boolean): boolean {
    let changed = this.roots === null || roots.length !== this.rootCopy.length;
    if (!changed) for (let i = 0; i < roots.length; i += 1) if (roots[i] !== this.rootCopy[i]) { changed = true; break; }
    if (!changed && check) {
      let n = 0;
      this.stack.length = 0;
      for (let i = roots.length - 1; i >= 0; i -= 1) this.stack.push(roots[i]!);
      while (this.stack.length) {
        const o = this.stack.pop()!;
        if ((o as THREE.Points).isPoints || (o as THREE.InstancedMesh).isInstancedMesh) continue;
        if (this.nodes[n++] !== o) { changed = true; break; }
        for (let i = o.children.length - 1; i >= 0; i -= 1) this.stack.push(o.children[i]!);
      }
      if (n !== this.nodes.length) changed = true;
    }
    if (!changed) return false;
    this.restore();
    this.roots = roots;
    this.rootCopy = roots.slice();
    this.nodes = [];
    this.lines = [];
    const lines: { object: THREE.Line; attr: THREE.BufferAttribute }[] = [];
    for (const root of roots) root.traverse((o) => {
      if ((o as THREE.Points).isPoints || (o as THREE.InstancedMesh).isInstancedMesh) return;
      this.nodes.push(o);
      const line = o as THREE.Line;
      if (line.isLine) {
        const attr = line.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
        if (attr && !("isInterleavedBufferAttribute" in attr) && attr.count <= 64) lines.push({ object: line, attr });
      }
    });
    // Traverse visits particles' children too; rebuild with the same order as the check above
    this.nodes = [];
    this.stack.length = 0;
    for (let i = roots.length - 1; i >= 0; i -= 1) this.stack.push(roots[i]!);
    while (this.stack.length) {
      const o = this.stack.pop()!;
      if ((o as THREE.Points).isPoints || (o as THREE.InstancedMesh).isInstancedMesh) continue;
      this.nodes.push(o);
      for (let i = o.children.length - 1; i >= 0; i -= 1) this.stack.push(o.children[i]!);
    }
    let width = this.nodes.length * STRIDE;
    for (const l of lines) {
      const length = l.attr.count * 3;
      this.lines.push({ ...l, offset: width, length });
      width += length;
    }
    this.width = width;
    if (this.data.length < width * this.capacity || this.data.length > width * this.capacity * 2) this.data = new Float32Array(width * this.capacity);
    this.saved = new Float32Array(width);
    return true;
  }

  clear(): void {
    this.restore();
    this.roots = null;
    this.rootCopy = [];
    this.nodes = [];
    this.lines = [];
    this.data = new Float32Array(0);
    this.saved = new Float32Array(0);
    this.width = 0;
  }

  private write(out: Float32Array, base: number): void {
    for (let i = 0; i < this.nodes.length; i += 1) {
      const o = this.nodes[i]!;
      const k = base + i * STRIDE;
      out[k] = o.position.x; out[k + 1] = o.position.y; out[k + 2] = o.position.z;
      out[k + 3] = o.quaternion.x; out[k + 4] = o.quaternion.y; out[k + 5] = o.quaternion.z; out[k + 6] = o.quaternion.w;
      out[k + 7] = o.scale.x; out[k + 8] = o.scale.y; out[k + 9] = o.scale.z;
      out[k + 10] = o.visible ? 1 : 0;
    }
    for (let i = 0; i < this.lines.length; i += 1) {
      const l = this.lines[i]!;
      for (let j = 0; j < l.length / 3; j += 1) {
        out[base + l.offset + j * 3] = l.attr.getX(j);
        out[base + l.offset + j * 3 + 1] = l.attr.getY(j);
        out[base + l.offset + j * 3 + 2] = l.attr.getZ(j);
      }
    }
  }

  private read(src: Float32Array, base: number, other: number, t: number): void {
    for (let i = 0; i < this.nodes.length; i += 1) {
      const o = this.nodes[i]!;
      const a = base + i * STRIDE;
      const b = other + i * STRIDE;
      o.position.set(
        src[a]! + (src[b]! - src[a]!) * t,
        src[a + 1]! + (src[b + 1]! - src[a + 1]!) * t,
        src[a + 2]! + (src[b + 2]! - src[a + 2]!) * t,
      );
      this.qa.set(src[a + 3]!, src[a + 4]!, src[a + 5]!, src[a + 6]!);
      this.qb.set(src[b + 3]!, src[b + 4]!, src[b + 5]!, src[b + 6]!);
      o.quaternion.slerpQuaternions(this.qa, this.qb, t);
      o.scale.set(
        src[a + 7]! + (src[b + 7]! - src[a + 7]!) * t,
        src[a + 8]! + (src[b + 8]! - src[a + 8]!) * t,
        src[a + 9]! + (src[b + 9]! - src[a + 9]!) * t,
      );
      o.visible = src[(t < 0.5 ? a : b) + 10]! > 0.5;
      if (!o.matrixAutoUpdate) o.updateMatrix();
    }
    for (let i = 0; i < this.lines.length; i += 1) {
      const l = this.lines[i]!;
      for (let j = 0; j < l.length / 3; j += 1) {
        const a = base + l.offset + j * 3;
        const b = other + l.offset + j * 3;
        l.attr.setXYZ(j,
          src[a]! + (src[b]! - src[a]!) * t,
          src[a + 1]! + (src[b + 1]! - src[a + 1]!) * t,
          src[a + 2]! + (src[b + 2]! - src[a + 2]!) * t);
      }
      l.attr.needsUpdate = true;
    }
  }

  record(slot: number): void {
    if (this.bound) this.write(this.data, slot * this.width);
  }

  begin(): void {
    this.restore();
    if (this.bound) this.write(this.saved, 0);
  }

  /** Before the next live step: give the ride its own state back. */
  restore(): void {
    if (!this.applied) return;
    this.applied = false;
    this.read(this.saved, 0, 0, 0);
  }

  show(a: number, b: number, t: number): void {
    if (!this.bound) return;
    if (!this.applied) this.write(this.saved, 0);
    this.applied = true;
    this.read(this.data, a * this.width, b * this.width, t);
  }
}

/** Shows the rider from outside while recording or filming; the ride gets its own visibility back afterwards. */
export class OutsideVisibility {
  private readonly objects: THREE.Object3D[] = [];
  private readonly values: boolean[] = [];

  set(o: THREE.Object3D | null | undefined, visible: boolean): void {
    if (!o || o.visible === visible) return;
    this.objects.push(o);
    this.values.push(o.visible);
    o.visible = visible;
  }

  restore(): void {
    for (let i = this.objects.length - 1; i >= 0; i -= 1) this.objects[i]!.visible = this.values[i]!;
    this.objects.length = 0;
    this.values.length = 0;
  }
}
