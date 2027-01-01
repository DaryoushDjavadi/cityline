import type * as THREE from "three";
import type { CityState } from "../../../shared/src/index.ts";

/** One tree, rock or tuft as it was written into its instanced mesh. */
export class GreenItem {
  lastSlot: number;
  constructor(readonly mesh: THREE.InstancedMesh, readonly key: string, private readonly matrix: Float32Array, private readonly tint: Float32Array, slot = -1) {
    this.lastSlot = slot;
  }

  copyTo(slot: number): void {
    this.lastSlot = slot;
    this.mesh.instanceMatrix.array.set(this.matrix, slot * 16);
    this.mesh.instanceColor!.array.set(this.tint, slot * 3);
  }
}

/** How far a building changes the meadow around it: corner heights reach one cell, plants stand up to half a cell off. */
const REACH = 2;

/**
 * Remembers what grows on each empty cell. A build click changes one place: all other meadows are copied back
 * instead of being worked out again (noise, slopes, water and snow checks for thousands of cells).
 */
export class GreeneryMemory {
  recording = false;
  /** Counts up whenever something was really built, torn down or reshaped. */
  version = 0;
  private cell = -1;
  private readonly notes: { mesh: THREE.InstancedMesh; slot: number }[] = [];
  private readonly cells: (GreenItem[] | null)[] = [];
  private crowds = new Uint8Array(0);
  private crowd = 0;
  private around = "";
  private layers: Uint8Array[] = [];

  /** Tree and rock meshes by name, for the slots they fill. */
  private readonly keys = new Map<THREE.InstancedMesh, string>();

  /** A tree or rock mesh was (re)built: the remembered plants belong to the old one. */
  meshAdded(mesh: THREE.InstancedMesh, key: string): void {
    this.keys.set(mesh, key);
    this.around = "";
  }

  /** Forget everything when `around` (island, snow, pistes, graphics) changed, otherwise the surroundings of changed cells. */
  refresh(city: CityState, around: string): void {
    const now = [city.roads, city.zones, city.levels, city.services, city.lines, city.pipes, city.sculpt] as Uint8Array[];
    const count = city.width * city.height;
    if (around !== this.around || this.layers.length === 0) {
      this.around = around;
      this.version += 1;
      this.cells.length = 0;
      this.cells.length = count;
      this.cells.fill(null);
      this.crowds = new Uint8Array(count);
      this.layers = now.map((layer) => layer.slice());
      return;
    }
    let changed = false;
    now.forEach((layer, l) => {
      const before = this.layers[l]!;
      for (let i = 0; i < count; i += 1) {
        if (before[i] === layer[i]) continue;
        before[i] = layer[i]!;
        changed = true;
        const x = i % city.width;
        const y = (i - x) / city.width;
        for (let ny = Math.max(0, y - REACH); ny <= Math.min(city.height - 1, y + REACH); ny += 1)
          for (let nx = Math.max(0, x - REACH); nx <= Math.min(city.width - 1, x + REACH); nx += 1) this.cells[ny * city.width + nx] = null;
      }
    });
    if (changed) this.version += 1;
  }

  /** `crowded`: which plant meshes were already full before this cell — it decides what could still grow here. */
  recall(cell: number, crowded: number): readonly GreenItem[] | null {
    return this.crowds[cell] === crowded ? this.cells[cell] ?? null : null;
  }

  /** Replay a remembered meadow without the crowding check (static chunk skip). */
  remembered(cell: number): readonly GreenItem[] | null {
    return this.cells[cell] ?? null;
  }

  start(cell: number, crowded: number): void {
    this.crowd = crowded;
    this.recording = true;
    this.cell = cell;
    this.notes.length = 0;
  }

  note(mesh: THREE.InstancedMesh, slot: number): void {
    this.notes.push({ mesh, slot });
  }

  /** Keeps the cell, unless a mesh ran full right here. */
  stop(crowded: number): void {
    if (!this.recording) return;
    this.recording = false;
    if (crowded !== this.crowd) return;
    this.crowds[this.cell] = crowded;
    this.cells[this.cell] = this.notes.map(({ mesh, slot }) => new GreenItem(
      mesh,
      this.keys.get(mesh) ?? "",
      (mesh.instanceMatrix.array as Float32Array).slice(slot * 16, slot * 16 + 16),
      (mesh.instanceColor!.array as Float32Array).slice(slot * 3, slot * 3 + 3),
      slot,
    ));
  }
}
