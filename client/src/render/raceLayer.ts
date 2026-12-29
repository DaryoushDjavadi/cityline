/** Races in the city: a start arch with its name for each one, and all gates of the one that is ridden or laid out. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GATE_REACH, type RaceTrack } from "../../../shared/src/index.ts";
import { gateYaw } from "../race/raceRun.ts";

const HALF = GATE_REACH - 1;
const TALL = 4.2;
const CREAM = 0xf6ebd9;
const PLUM = 0x5b4c58;
const RED = 0xd9482c;
const YELLOW = 0xf5b83a;

function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const c = new THREE.Color(color);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

/** Two striped posts and a banner; start and finish with chequers. */
export function gateGeometry(chequered: boolean, main: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k += 1) parts.push(box(0.3, TALL / 6, 0.3, side * HALF, (k + 0.5) * (TALL / 6), 0, k % 2 ? CREAM : main));
    parts.push(box(0.9, 0.22, 0.9, side * HALF, 0.11, 0, PLUM));
  }
  if (chequered) {
    const cells = 16;
    const wide = (HALF * 2) / cells;
    for (let row = 0; row < 2; row += 1) for (let k = 0; k < cells; k += 1) parts.push(box(wide, 0.5, 0.12, -HALF + wide * (k + 0.5), TALL + 0.25 + row * 0.5, 0, (k + row) % 2 ? CREAM : PLUM));
  } else parts.push(box(HALF * 2, 0.55, 0.12, 0, TALL + 0.2, 0, main), box(HALF * 2, 0.12, 0.14, 0, TALL - 0.02, 0, CREAM));
  const all = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return all;
}

export class RaceLayer {
  readonly group = new THREE.Group();
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  private readonly pale = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false });
  private readonly shapes = { end: gateGeometry(true, RED), gate: gateGeometry(false, RED), next: gateGeometry(false, YELLOW) };
  private readonly beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 60, 16, 1, true).translate(0, 30, 0),
    new THREE.MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
  );
  private starts: { race: RaceTrack; mesh: THREE.Mesh; sign: THREE.Sprite }[] = [];
  private gates: THREE.Mesh[] = [];
  private ground: (x: number, z: number) => number = () => 0;

  constructor(private readonly sign: (text: string) => THREE.Sprite) {
    this.group.name = "races";
    this.beam.visible = false;
    this.group.add(this.beam);
  }

  /** Start arches; hidden while one race is ridden. */
  showStarts(races: readonly RaceTrack[], ground: (x: number, z: number) => number): void {
    this.ground = ground;
    for (const start of this.starts) {
      this.group.remove(start.mesh, start.sign);
      start.sign.material.map?.dispose();
      start.sign.material.dispose();
    }
    this.starts = races.map((race) => {
      const mesh = this.place(this.shapes.end, race.points, 0);
      const sign = this.sign(race.name);
      sign.position.set(mesh.position.x, mesh.position.y + TALL + 3.4, mesh.position.z);
      this.group.add(sign);
      return { race, mesh, sign };
    });
  }

  /** All gates of one track, or none. */
  showTrack(points: readonly number[] | null): void {
    for (const mesh of this.gates) this.group.remove(mesh);
    this.gates = [];
    this.beam.visible = false;
    for (const start of this.starts) start.mesh.visible = start.sign.visible = points === null;
    if (!points) return;
    const last = points.length / 2 - 1;
    this.gates = Array.from({ length: last + 1 }, (_, i) => this.place(i === 0 || i === last ? this.shapes.end : this.shapes.gate, points, i));
  }

  /** The next gate stands out, the ones after it are pale, passed ones are gone. */
  aim(next: number): void {
    const last = this.gates.length - 1;
    this.gates.forEach((mesh, i) => {
      mesh.visible = i >= next;
      mesh.material = i === next ? this.paint : this.pale;
      if (i > 0 && i < last) mesh.geometry = i === next ? this.shapes.next : this.shapes.gate;
    });
    const at = this.gates[next];
    this.beam.visible = at !== undefined;
    if (at) this.beam.position.copy(at.position);
  }

  /** Start arch under a tap. */
  pick(camera: THREE.Camera, clientX: number, clientY: number, rect: DOMRect, reach: number): RaceTrack | null {
    const spot = new THREE.Vector3();
    let best: RaceTrack | null = null;
    let near = reach;
    for (const { race, mesh, sign } of this.starts) {
      if (!mesh.visible || !sign.visible) continue;
      for (const up of [TALL * 0.6, TALL + 3.4]) {
        spot.copy(mesh.position).setY(mesh.position.y + up);
        if (camera.position.distanceTo(spot) > 420) continue;
        spot.project(camera);
        if (spot.z > 1) continue;
        const d = Math.hypot(rect.left + (spot.x * 0.5 + 0.5) * rect.width - clientX, rect.top + (0.5 - spot.y * 0.5) * rect.height - clientY);
        if (d < near) [near, best] = [d, race];
      }
    }
    return best;
  }

  /** Signs only where they can be read. */
  update(eye: THREE.Vector3): void {
    if (this.gates.length > 0) return;
    for (const { mesh, sign } of this.starts) sign.visible = eye.distanceToSquared(mesh.position) < 300 * 300;
  }

  private place(shape: THREE.BufferGeometry, points: readonly number[], i: number): THREE.Mesh {
    const mesh = new THREE.Mesh(shape, this.paint);
    const x = points[i * 2]!;
    const z = points[i * 2 + 1]!;
    mesh.position.set(x, this.ground(x, z), z);
    mesh.rotation.y = points.length > 2 ? gateYaw(points, i) : 0;
    mesh.castShadow = true;
    this.group.add(mesh);
    return mesh;
  }
}
