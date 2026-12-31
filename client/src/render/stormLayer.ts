/** Lightning. Where and when comes from the clock of the city, so that friends see the same flash. */
import * as THREE from "three";
import { Soup } from "./boxSoup.ts";

/** Ticks between two chances for a flash. */
const EVERY = 7;
const roll = (tick: number, salt: number): number => {
  const v = Math.sin(tick * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export class StormLayer {
  readonly group = new THREE.Group();
  /** 0..1, how much brighter everything is right now. */
  flash = 0;
  /** Seconds until the thunder arrives, and how near it was (0..1). */
  thunder: (delay: number, near: number) => void = () => undefined;
  private readonly bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xeaf4ff, transparent: true, toneMapped: false, fog: false }));
  private last = -1;
  private age = 9;

  constructor() {
    this.group.name = "storm";
    this.bolt.visible = false;
    this.bolt.frustumCulled = false;
    this.group.add(this.bolt);
  }

  update(dt: number, on: boolean, tick: number, focus: THREE.Vector3, camera: THREE.Vector3): void {
    if (!on && this.age > 1) return;
    const turn = Math.floor(tick / EVERY);
    if (on && turn !== this.last) {
      if (this.last >= 0 && roll(turn, 1) < 0.55) this.strike(turn, focus, camera);
      this.last = turn;
    }
    this.age += dt;
    // Two short flashes, the second one weaker
    const { age } = this;
    this.flash = age < 0.09 ? 1 : age < 0.16 ? 0.15 : age < 0.24 ? 0.7 : Math.max(0, 0.7 - (age - 0.24) * 2.4);
    this.bolt.visible = age < 0.3;
    this.bolt.material.opacity = age < 0.24 ? 1 : 0.5;
  }

  private strike(turn: number, focus: THREE.Vector3, camera: THREE.Vector3): void {
    this.age = 0;
    const a = roll(turn, 2) * Math.PI * 2;
    const far = 170 + roll(turn, 3) * 420;
    let x = focus.x + Math.sin(a) * far;
    let z = focus.z + Math.cos(a) * far;
    this.thunder(Math.min(3.5, Math.hypot(x - camera.x, z - camera.z) / 260), 1 - far / 700);
    const soup = new Soup();
    let y = 260;
    for (let k = 0; y > 0; k += 1) {
      const step = 14 + roll(turn, k + 10) * 16;
      const nx = x + (roll(turn, k + 40) - 0.5) * 26;
      const nz = z + (roll(turn, k + 70) - 0.5) * 26;
      piece(soup, x, y, z, nx, y - step, nz, 1.5);
      if (k % 3 === 1) piece(soup, nx, y - step, nz, nx + (roll(turn, k + 100) - 0.5) * 60, y - step - 34, nz + (roll(turn, k + 130) - 0.5) * 60, 0.7);
      x = nx;
      z = nz;
      y -= step;
    }
    this.bolt.geometry.dispose();
    this.bolt.geometry = soup.geometry();
  }
}

const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _pC = new THREE.Vector3();
const _pD = new THREE.Vector3();
const _nPos = new THREE.Vector3();
const _nNeg = new THREE.Vector3();
function piece(soup: Soup, ax: number, ay: number, az: number, bx: number, by: number, bz: number, wide: number): void {
  for (const [ox, oz] of [[wide, 0], [0, wide]] as const) {
    _pA.set(ax - ox, ay, az - oz);
    _pB.set(ax + ox, ay, az + oz);
    _pC.set(bx + ox, by, bz + oz);
    _pD.set(bx - ox, by, bz - oz);
    _nPos.set(oz, 0, ox);
    _nNeg.set(-oz, 0, -ox);
    soup.quad(_pA, _pB, _pC, _pD, _nPos, 0xffffff);
    soup.quad(_pA, _pB, _pC, _pD, _nNeg, 0xffffff);
  }
}
