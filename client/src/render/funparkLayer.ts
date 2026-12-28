/** Kickers, rails, boxes and pipes of the snow park. An own small layer: turning, tilting and painting a piece touches nothing else on the island. */
import * as THREE from "three";
import { collectFunparkObstacles, FUNPARK_COLORS, FUNPARK_LENGTH, funparkPose, funparkTune, ServiceKind, type CityState, type FunparkPose, type FunparkTune, type ServiceId } from "../../../shared/src/index.ts";
import { compose } from "./models.ts";
import { FUNPARK_PARTS, splitPaint } from "./skiParts.ts";

const CAP = 160;
const forward = new THREE.Vector3();
const left = new THREE.Vector3();
const up = new THREE.Vector3();
const scale = new THREE.Vector3();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();
const basis = new THREE.Matrix4();

/** Direction and stretch of a piece as it lies on the snow. */
export function funparkTurn(pose: FunparkPose, kind: number, quaternion: THREE.Quaternion, size: THREE.Vector3): void {
  const sin = Math.sin(pose.yaw);
  const cos = Math.cos(pose.yaw);
  forward.set(sin, pose.rise, cos).normalize();
  left.set(cos, pose.across, -sin);
  up.crossVectors(forward, left).normalize();
  left.crossVectors(up, forward);
  quaternion.setFromRotationMatrix(basis.makeBasis(left, up, forward));
  size.set(1, pose.scale, pose.len / (FUNPARK_LENGTH[kind] ?? pose.len));
}

interface Kind { original: THREE.InstancedMesh; bare: THREE.InstancedMesh; paint: THREE.InstancedMesh }

export class FunparkLayer {
  readonly group = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly kinds = new Map<number, Kind>();
  private readonly matrix = new THREE.Matrix4();
  private readonly tint = new THREE.Color();
  private drawn = "";
  private held: { cell: number; tune: FunparkTune } | null = null;

  constructor(material: THREE.Material) {
    for (const kind of [ServiceKind.FunparkKicker, ServiceKind.FunparkRail, ServiceKind.FunparkBox, ServiceKind.FunparkPipe]) {
      const parts = FUNPARK_PARTS[kind]!;
      const { bare, paint } = splitPaint(parts);
      const make = (geometry: THREE.BufferGeometry): THREE.InstancedMesh => {
        const mesh = new THREE.InstancedMesh(geometry, material, CAP);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3).fill(1), 3);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.meshes.push(mesh);
        this.group.add(mesh);
        return mesh;
      };
      this.kinds.set(kind, { original: make(compose(parts())), bare: make(compose(bare)), paint: make(compose(paint)) });
    }
  }

  /** While a slider moves: show one piece differently without changing the city. */
  hold(city: CityState, cell: number, tune: FunparkTune | null): boolean {
    this.held = tune ? { cell, tune } : null;
    return this.sync(city);
  }

  /** True when something had to be drawn anew. */
  sync(city: CityState): boolean {
    const pieces = collectFunparkObstacles(city).map((o) => {
      const tune = this.held?.cell === o.cell ? this.held.tune : funparkTune(city, o.cell);
      const pose: FunparkPose = this.held?.cell === o.cell ? funparkPose(city, o.cell, tune) : o;
      return { kind: o.kind as ServiceId, color: tune.color ?? 0, pose };
    });
    const sig = pieces.map(({ kind, color, pose: p }) => `${kind}/${color}/${[p.x, p.y, p.z, p.yaw, p.rise, p.across, p.len, p.scale].map((n) => n.toFixed(3)).join(",")}`).join(";");
    if (sig === this.drawn) return false;
    this.drawn = sig;
    for (const mesh of this.meshes) mesh.count = 0;
    for (const { kind, color, pose } of pieces) {
      funparkTurn(pose, kind, turn, scale);
      this.matrix.compose(spot.set(pose.x, pose.y - 0.12, pose.z), turn, scale);
      const own = this.kinds.get(kind)!;
      for (const mesh of color > 0 ? [own.bare, own.paint] : [own.original]) {
        if (mesh.count >= CAP) continue;
        mesh.setMatrixAt(mesh.count, this.matrix);
        if (mesh === own.paint) mesh.setColorAt(mesh.count, this.tint.set(FUNPARK_COLORS[color]!.hex));
        mesh.count += 1;
      }
    }
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    return true;
  }
}
