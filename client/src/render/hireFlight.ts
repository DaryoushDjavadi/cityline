import * as THREE from "three";
import { plainFigureGeometry } from "./staffFigure.ts";
import { softDotTexture } from "./softDot.ts";

const MOST = 8;
const DOTS = 7;
const SIZE = 6;

interface Flyer { mesh: THREE.Mesh; trail: THREE.Points; from: THREE.Vector3; wait: number; age: number; turn: number }

const ease = (t: number): number => t * t * (3 - 2 * t);

/** New staff is plucked from home by an invisible hand and drawn into the workplace. */
export class HireFlight {
  private flyers: Flyer[] = [];
  private readonly to = new THREE.Vector3();
  private time = 1.25;
  private shapes: THREE.BufferGeometry[] = [];
  private readonly skin = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.75, metalness: 0.04 });
  private readonly dust = new THREE.PointsMaterial({ color: 0xffe9b0, size: 2.4, map: softDotTexture(), transparent: true, opacity: 0.85, depthWrite: false });
  private landed: ((x: number, y: number, z: number) => void) | null = null;
  private finished: (() => void) | null = null;

  constructor(private readonly scene: THREE.Scene) {}

  get busy(): boolean { return this.flyers.length > 0; }

  start(homes: readonly THREE.Vector3[], to: THREE.Vector3, quick: boolean, landed: (x: number, y: number, z: number) => void, finished: () => void): void {
    this.stop();
    if (this.shapes.length === 0) {
      this.shapes = [[0xc83e2b, 0x2c4a6b, 0x4a3426], [0x2a7f86, 0x3b444f, 0x8a5a30], [0xf2b33d, 0x46394a, 0x2b211f], [0x356b43, 0x5b4c58, 0xb98a52]]
        .map(([shirt, trousers, hair]) => plainFigureGeometry(shirt!, trousers!, { hair: hair! }));
    }
    this.to.copy(to);
    this.time = quick ? 0.75 : 1.25;
    this.landed = landed;
    this.finished = finished;
    homes.slice(0, MOST).forEach((home, i) => {
      // Who lives far away comes flying in from the edge of the picture, so nobody has to wait for them
      const from = home.clone();
      const way = from.clone().sub(to).setY(0);
      if (way.length() > 62) from.copy(to).add(way.setLength(62)).setY(home.y);
      // One house may send several people: side by side, each on a bow of their own
      from.x += (((i * 7) % 5) - 2) * 2.4;
      from.z += (((i * 3) % 4) - 1.5) * 2.4;
      const mesh = new THREE.Mesh(this.shapes[i % this.shapes.length]!, this.skin);
      mesh.scale.setScalar(0.001);
      mesh.position.copy(from);
      const dots = new THREE.BufferGeometry();
      const places = new Float32Array(DOTS * 3);
      for (let k = 0; k < DOTS; k += 1) places.set([from.x, from.y, from.z], k * 3);
      dots.setAttribute("position", new THREE.BufferAttribute(places, 3));
      const trail = new THREE.Points(dots, this.dust);
      trail.frustumCulled = false;
      trail.visible = false;
      this.scene.add(mesh, trail);
      this.flyers.push({ mesh, trail, from, wait: i * (quick ? 0.06 : 0.12), age: 0, turn: i * 1.7 });
    });
  }

  /** Where a figure is: a short tug upwards, then a wide bow into the building. */
  private place(one: Flyer, t: number, out: THREE.Vector3): THREE.Vector3 {
    const lift = ease(Math.min(1, t / 0.28));
    const go = Math.max(0, (t - 0.2) / 0.8) ** 2.1;
    const high = 5 + one.from.distanceTo(this.to) * (0.13 + (one.turn % 1) * 0.1);
    return out.set(
      THREE.MathUtils.lerp(one.from.x, this.to.x, go),
      THREE.MathUtils.lerp(one.from.y, this.to.y, go) + lift * 4 * (1 - go) + Math.sin(Math.PI * Math.min(1, go)) * high,
      THREE.MathUtils.lerp(one.from.z, this.to.z, go),
    );
  }

  update(dt: number): void {
    if (this.flyers.length === 0) return;
    const p = new THREE.Vector3();
    for (let i = this.flyers.length - 1; i >= 0; i -= 1) {
      const one = this.flyers[i]!;
      one.age += dt;
      const t = (one.age - one.wait) / this.time;
      if (t < 0) continue;
      if (t >= 1) {
        this.drop(one);
        this.flyers.splice(i, 1);
        this.landed?.(this.to.x, this.to.y, this.to.z);
        continue;
      }
      this.place(one, t, one.mesh.position);
      const go = Math.max(0, (t - 0.2) / 0.8);
      // Kicks a little when grabbed, tumbles on the way, shrinks into the door
      one.mesh.scale.setScalar(SIZE * Math.min(1, t / 0.14) * (1 - 0.75 * Math.max(0, (t - 0.86) / 0.14)));
      one.mesh.rotation.set(Math.sin(one.age * 16 + one.turn) * 0.28 * (1 - go) + go * 5.2, one.turn + go * 4, Math.sin(one.age * 13) * 0.22);
      one.trail.visible = go > 0;
      const at = one.trail.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let k = 0; k < DOTS; k += 1) {
        this.place(one, Math.max(0.2, t - (k + 1) * 0.022), p);
        at.setXYZ(k, p.x, p.y + 2.6, p.z);
      }
      at.needsUpdate = true;
    }
    if (this.flyers.length === 0) this.end();
  }

  private drop(one: Flyer): void {
    this.scene.remove(one.mesh, one.trail);
    one.trail.geometry.dispose();
  }

  private end(): void {
    const done = this.finished;
    this.finished = null;
    this.landed = null;
    done?.();
  }

  /** Ends the show at once; whoever waits for it is told. */
  stop(): void {
    for (const one of this.flyers.splice(0)) this.drop(one);
    this.end();
  }
}
