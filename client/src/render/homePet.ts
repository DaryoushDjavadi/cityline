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

/** Where a cat likes to sleep, and how high that is. */
const SOFT: Record<string, number> = { sofa: 0.47, ecksofa: 0.47, zweisitzer: 0.47, sessel: 0.47, bett: 0.56, einzelbett: 0.52, himmelbett: 0.56, teppich: 0.02, rundteppich: 0.02, laeufer: 0.02 };

/** The cat: does what it likes. Strolls around, sits down and watches, and sleeps on the sofa; now and then it comes along. */
export class HomeCat {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly head: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private readonly tip: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private way: { x: number; z: number }[] = [];
  /** Where it lies after the last jump, and the floor in front of it. */
  private bed: { x: number; z: number; y: number } | null;
  private hop: { from: THREE.Vector3; to: THREE.Vector3; t: number } | null = null;
  private then: { x: number; z: number; y: number } | null = null;
  private left = 6;
  private stride = 0;
  private sit = 0;
  private lie = 1;
  private glad = 0;
  private time = Math.random() * 20;

  constructor(public basket: HomePiece, fur: number, material: THREE.Material, private readonly ways: HomeWays, private readonly home: () => readonly HomePiece[], private readonly roll: () => number = Math.random) {
    const light = 0xf6ebd9;
    const dark = 0x2c2129;
    const stripe = new THREE.Color(fur).multiplyScalar(0.72).getHex();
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
    mesh((y) => {
      blob(blob(blob(y, [0, 0, 0], [0.075, 0.082, 0.17], fur), [0, 0.005, 0.11], [0.072, 0.08, 0.08], fur), [0, -0.02, 0.14], [0.05, 0.065, 0.065], light);
      for (const z of [-0.1, -0.03, 0.04]) blob(y, [0, 0.03, z], [0.07, 0.06, 0.012], stripe);
    }, [0, 0.23, 0]);
    this.head = mesh((y) => {
      blob(blob(y, [0, 0.02, 0.02], [0.078, 0.07, 0.07], fur), [0, -0.005, 0.08], [0.036, 0.026, 0.024], light);
      blob(y, [0, 0.008, 0.104], [0.01, 0.008, 0.006], 0xff9a86);
      for (const s of [-1, 1]) {
        blob(y, [s * 0.032, 0.035, 0.08], [0.013, 0.015, 0.008], 0x7fbf5a);
        blob(y, [s * 0.032, 0.035, 0.087], [0.005, 0.012, 0.004], dark);
        y.geo(new THREE.ConeGeometry(0.03, 0.065, 5), fur, [s * 0.047, 0.095, 0.01], [0, 0, -s * 0.22]).geo(new THREE.ConeGeometry(0.016, 0.04, 4), 0xff9a86, [s * 0.046, 0.09, 0.024], [0, 0, -s * 0.22]);
        for (const h of [-0.004, 0.008]) y.bar([s * 0.03, h, 0.09], [s * 0.1, h * 2.4, 0.08], 0.0022, 0xffffff, 3);
      }
    }, [0, 0.33, 0.18]);
    this.tail = mesh((y) => { y.bar([0, 0, 0], [0, 0.13, -0.09], 0.019, fur, 7).ball([0, 0.13, -0.09], 0.019, fur); }, [0, 0.27, -0.15]);
    this.tip = mesh((y) => { y.bar([0, 0, 0], [0, 0.1, 0.02], 0.018, stripe, 7).ball([0, 0.105, 0.021], 0.02, light); }, [0, 0.13, -0.09], this.tail);
    for (const [x, z] of [[-0.042, 0.12], [0.042, 0.12], [-0.042, -0.11], [0.042, -0.11]] as const) {
      this.legs.push(mesh((y) => { y.bar([0, 0, 0], [0, -0.165, 0], 0.02, fur, 7); blob(y, [0, -0.18, 0.01], [0.024, 0.017, 0.032], light); }, [x, 0.2, z]));
    }
    this.root.add(this.body);
    this.bed = { x: basket.x, z: basket.z, y: 0.07 };
    this.root.position.set(basket.x, 0.07, basket.z);
    this.left = 3 + this.roll() * 5;
  }

  get asleep(): boolean { return this.lie > 0.7 && this.glad <= 0; }
  /** Stroked: it purrs, and stays where it is. */
  pet(): void { this.glad = 4; this.left = Math.max(this.left, 5); }

  /** What next: somewhere soft, over to the human, or just across the room. */
  private choose(me: { x: number; z: number }, night: boolean): void {
    const p = this.root.position;
    const luck = this.roll();
    const soft = this.home().filter((piece) => SOFT[piece.k] !== undefined);
    const nap = night ? 0.8 : 0.45;
    this.then = null;
    let goal: { x: number; z: number };
    if (luck < nap) {
      const piece = soft.length && this.roll() < 0.8 ? soft[Math.floor(this.roll() * soft.length)]! : this.basket;
      goal = { x: piece.x, z: piece.z };
      this.then = { ...goal, y: SOFT[piece.k] ?? 0.07 };
      // Not where somebody sits
      if (Math.hypot(me.x - piece.x, me.z - piece.z) < 0.7) this.then = null;
    } else if (luck < nap + 0.25) goal = { x: me.x + this.roll() - 0.5, z: me.z + this.roll() - 0.5 };
    else goal = { x: p.x + (this.roll() - 0.5) * 9, z: p.z + (this.roll() - 0.5) * 9 };
    this.way = this.ways.path(p.x, p.z, goal.x, goal.z) ?? [];
    if (!this.way.length || (this.then && Math.hypot(this.way.at(-1)!.x - goal.x, this.way.at(-1)!.z - goal.z) > 1.8)) this.then = null;
    this.left = 5 + this.roll() * 9;
    if (this.bed && this.way.length) {
      // Down first
      const first = this.way.shift()!;
      this.hop = { from: p.clone(), to: new THREE.Vector3(first.x, 0, first.z), t: 0 };
      this.bed = null;
    }
  }

  update(dt: number, me: { x: number; z: number }, night: boolean): void {
    this.time += dt;
    this.glad = Math.max(0, this.glad - dt);
    const p = this.root.position;
    const face = (x: number, z: number, quick: number): void => { this.root.rotation.y += wrap(Math.atan2(x - p.x, z - p.z) - this.root.rotation.y) * (1 - Math.exp(-dt * quick)); };
    let speed = 0;
    if (this.hop) {
      const hop = this.hop;
      hop.t = Math.min(1, hop.t + dt / 0.42);
      p.lerpVectors(hop.from, hop.to, hop.t);
      p.y += Math.sin(hop.t * Math.PI) * 0.22;
      face(hop.to.x, hop.to.z, 14);
      if (hop.t === 1) this.hop = null;
    } else if (this.way.length) {
      const next = this.way[0]!;
      const left = Math.hypot(next.x - p.x, next.z - p.z);
      speed = 1.15;
      const step = Math.min(left, speed * dt);
      if (left > 1e-4) {
        face(next.x, next.z, 9);
        p.x += ((next.x - p.x) / left) * step;
        p.z += ((next.z - p.z) / left) * step;
      }
      if (left - step < 0.05) this.way.shift();
      if (!this.way.length && this.then) {
        this.bed = this.then;
        this.hop = { from: p.clone(), to: new THREE.Vector3(this.then.x, this.then.y, this.then.z), t: 0 };
        this.then = null;
        this.left = (night ? 40 : 18) + this.roll() * 25;
      }
    } else {
      this.left -= dt;
      if (!this.bed && Math.hypot(me.x - p.x, me.z - p.z) < 4) face(me.x, me.z, 3);
      if (this.left <= 0) this.choose(me, night);
    }
    const still = speed === 0 && !this.hop;
    const ease = 1 - Math.exp(-dt * 5);
    this.sit += ((still && !this.bed ? 1 : 0) - this.sit) * ease;
    this.lie += ((still && this.bed ? 1 : 0) - this.lie) * ease;
    this.stride += dt * speed * 9;
    this.legs.forEach((leg, i) => {
      const back = i > 1;
      leg.rotation.x = (speed ? Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : this.hop ? (back ? 0.9 : -0.9) : 0) - (back ? this.sit * 1.2 : 0) + this.lie * (back ? -1.45 : -1.5);
    });
    const breath = Math.sin(this.time * (this.glad > 0 ? 9 : 1.9)) * 0.004;
    this.body.rotation.set(-this.sit * 0.55, 0, 0);
    this.body.position.y = breath - this.sit * 0.035 - this.lie * 0.15;
    this.head.rotation.set(this.sit * 0.5 + this.lie * (this.glad > 0 ? -0.1 : 0.5), (1 - this.lie) * Math.sin(this.time * 0.5) * 0.4 * (speed ? 0.2 : 1) + this.lie * 0.5, this.glad > 0 ? Math.sin(this.time * 3) * 0.16 : 0);
    this.head.position.y = 0.33 - this.lie * (this.glad > 0 ? 0.02 : 0.07);
    this.tail.rotation.set(this.lie * -1.5 - this.sit * 0.9, 0, Math.sin(this.time * (this.glad > 0 ? 3.2 : 1.4)) * (0.35 - this.lie * 0.2));
    this.tip.rotation.set(-0.3 - this.lie * 0.9, 0, Math.sin(this.time * 2.1 + 1) * 0.5);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((part) => { if ((part as THREE.Mesh).isMesh) (part as THREE.Mesh).geometry.dispose(); });
  }
}
