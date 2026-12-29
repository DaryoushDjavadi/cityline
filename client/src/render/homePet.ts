/** The dog of the home: runs along with its human, sits down beside them and sleeps in its basket. */
import * as THREE from "three";
import type { HomePiece } from "../../../shared/src/index.ts";
import { HomeWays } from "../walk/folkMind.ts";
import { Yard, type P3 } from "./shipyard.ts";

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class HomeDog {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private way: { x: number; z: number }[] = [];
  private think = 0;
  private stride = 0;
  private sit = 0;
  private lie = 1;
  private glad = 0;
  private time = 0;

  constructor(public basket: HomePiece, fur: number, material: THREE.Material, private readonly ways: HomeWays) {
    const light = 0xf6ebd9;
    const dark = 0x2c2129;
    const mesh = (make: (yard: Yard) => void, at: P3, into: THREE.Object3D = this.body): THREE.Mesh => {
      const yard = new Yard();
      make(yard);
      const one = new THREE.Mesh(yard.done(), material);
      one.position.set(...at);
      one.castShadow = true;
      into.add(one);
      return one;
    };
    const blob = (yard: Yard, at: P3, size: P3, color: number): Yard => yard.geo(new THREE.IcosahedronGeometry(1, 2).scale(...size), color, at);
    mesh((y) => { blob(blob(blob(y, [0, 0, 0.02], [0.115, 0.12, 0.23], fur), [0, 0.015, 0.16], [0.125, 0.13, 0.12], fur), [0, -0.03, 0.2], [0.085, 0.1, 0.09], light); y.cyl([0, 0.1, 0.235], 0.075, 0.035, 0xd9482c, [0.5, 0, 0], 14); }, [0, 0.36, 0]);
    this.head = mesh((y) => {
      blob(blob(y, [0, 0.03, 0.03], [0.1, 0.095, 0.105], fur), [0, -0.005, 0.13], [0.05, 0.045, 0.07], light);
      y.ball([0, 0.015, 0.2], 0.02, dark);
      for (const x of [-0.045, 0.045]) y.ball([x, 0.055, 0.118], 0.014, dark);
      for (const x of [-1, 1]) blob(y, [x * 0.1, 0.02, 0.0], [0.026, 0.075, 0.045], 0x6d4534);
    }, [0, 0.53, 0.25]);
    this.tail = mesh((y) => { y.bar([0, 0, 0], [0, 0.085, -0.135], 0.022, fur, 7).ball([0, 0.09, -0.14], 0.027, light); }, [0, 0.42, -0.19]);
    for (const [x, z] of [[-0.065, 0.15], [0.065, 0.15], [-0.065, -0.14], [0.065, -0.14]] as const) {
      this.legs.push(mesh((y) => { y.bar([0, 0, 0], [0, -0.24, 0], 0.03, fur, 8); blob(y, [0, -0.265, 0.018], [0.038, 0.026, 0.05], light); }, [x, 0.29, z]));
    }
    this.root.add(this.body);
    this.root.position.set(basket.x, 0.06, basket.z);
  }

  /** Stroked: it is happy for a while. */
  pet(): void { this.glad = 3; }

  update(dt: number, me: { x: number; z: number }, night: boolean): void {
    this.time += dt;
    this.think -= dt;
    this.glad = Math.max(0, this.glad - dt);
    const { position } = this.root;
    const apart = Math.hypot(me.x - position.x, me.z - position.z);
    const toBed = night && this.glad <= 0;
    const goal = toBed ? this.basket : me;
    const far = Math.hypot(goal.x - position.x, goal.z - position.z);
    if (this.think <= 0) {
      this.think = 0.7;
      const want = toBed ? 0.12 : this.way.length ? 1.25 : 2.6;
      this.way = far > want ? this.ways.path(position.x, position.z, goal.x, goal.z) ?? [] : [];
    }
    const next = this.way[0];
    const stop = !toBed && far < 1.2;
    let speed = 0;
    if (next && !stop) {
      const [dx, dz] = [next.x - position.x, next.z - position.z];
      const left = Math.hypot(dx, dz);
      speed = far > 4 ? 3.6 : 1.9;
      const step = Math.min(left, speed * dt);
      if (left > 1e-4) {
        position.x += (dx / left) * step;
        position.z += (dz / left) * step;
        this.root.rotation.y += wrap(Math.atan2(dx, dz) - this.root.rotation.y) * (1 - Math.exp(-dt * 10));
      }
      if (left - step < 0.05) this.way.shift();
    } else if (!toBed && apart > 0.3) this.root.rotation.y += wrap(Math.atan2(me.x - position.x, me.z - position.z) - this.root.rotation.y) * (1 - Math.exp(-dt * 5));
    const inBed = Math.hypot(this.basket.x - position.x, this.basket.z - position.z) < 0.35;
    const ease = 1 - Math.exp(-dt * 6);
    this.sit += ((speed === 0 && !inBed && this.glad <= 0 ? 1 : 0) - this.sit) * ease;
    this.lie += ((speed === 0 && inBed && toBed ? 1 : 0) - this.lie) * ease;
    position.y = inBed ? 0.06 : 0;
    this.stride += dt * speed * 5.2;
    const swing = speed ? 0.62 : 0;
    this.legs.forEach((leg, i) => {
      const back = i > 1;
      leg.rotation.x = Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * swing - (back ? this.sit * 1.25 : 0) - this.lie * (back ? 1.4 : 1.45);
    });
    this.body.rotation.x = -this.sit * 0.5;
    this.body.position.set(0, (speed ? Math.abs(Math.sin(this.stride)) * 0.03 : 0) + (this.glad > 0 ? Math.abs(Math.sin(this.time * 11)) * 0.06 : 0) - this.sit * 0.06 - this.lie * 0.2, 0);
    this.head.rotation.set(this.sit * 0.4 + this.lie * 0.35 + Math.sin(this.time * 1.3) * 0.05, Math.sin(this.time * 0.6) * 0.25 * (speed ? 0 : 1), Math.sin(this.time * 0.37) > 0.8 ? 0.3 : 0);
    this.head.position.y = 0.53 - this.lie * 0.1;
    this.tail.rotation.z = Math.sin(this.time * (this.glad > 0 ? 22 : apart < 3 ? 13 : 5)) * (this.lie > 0.5 ? 0.05 : 0.55);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((part) => { if ((part as THREE.Mesh).isMesh) (part as THREE.Mesh).geometry.dispose(); });
  }
}
