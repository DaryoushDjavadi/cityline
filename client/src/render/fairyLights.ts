/** Lichterketten: strings of coloured bulbs across the shopping streets. By day a wire with small bulbs, by night they glow. */
import * as THREE from "three";
import { cellCoords, cellIndex, cellToWorld, inBounds, isRoad, POWER_BIT, Zone, type CityState } from "../../../shared/src/index.ts";
import { softDotTexture } from "./softDot.ts";

const BULBS = 9;
const HALF = 5.1;
const HIGH = 6;
const SAG = 1.15;
const MOST = 260;
const COLORS = [0xffc94d, 0xff6a4a, 0x43d6c6, 0xfff0c8, 0xff7fb0].map((hex) => new THREE.Color(hex));

export interface Garland { cell: number; x: number; z: number; /** The street runs north to south, the string from west to east. */ across: boolean }

/** Every other straight piece of street with a lit shop beside it. */
export function garlandSpots(city: CityState): Garland[] {
  const out: Garland[] = [];
  const lit = (x: number, y: number): boolean => {
    if (!inBounds(city, x, y)) return false;
    const cell = cellIndex(city, x, y);
    return city.zones[cell] === Zone.Commercial && city.levels[cell]! > 0 && (city.utility[cell]! & POWER_BIT) !== 0;
  };
  for (let cell = 0; cell < city.roads.length && out.length < MOST; cell += 1) {
    if (!isRoad(city, cell)) continue;
    const links = city.roads[cell]! & 15;
    if (links !== 5 && links !== 10) continue;
    const { x, y } = cellCoords(city, cell);
    const across = links === 5;
    if (((across ? y : x) & 1) === 0) continue;
    if (across ? !lit(x - 1, y) && !lit(x + 1, y) : !lit(x, y - 1) && !lit(x, y + 1)) continue;
    const at = cellToWorld(city, x, y);
    out.push({ cell, x: at.x, z: at.z, across });
  }
  return out;
}

export class FairyLights {
  readonly group = new THREE.Group();
  private readonly bulbMat = new THREE.PointsMaterial({ map: softDotTexture(), size: 0.62, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
  private readonly wireMat = new THREE.LineBasicMaterial({ color: 0x4a3b48 });
  private readonly poleMat = new THREE.MeshLambertMaterial({ color: 0x5b4c58 });
  private readonly poleGeo = new THREE.CylinderGeometry(0.07, 0.1, HIGH, 6).translate(0, HIGH / 2, 0);
  private bulbs: THREE.Points | null = null;
  private wires: THREE.LineSegments | null = null;
  private poles: THREE.InstancedMesh | null = null;

  constructor() {
    this.group.name = "fairy-lights";
  }

  /** New strings; only when shops, streets or the power changed. */
  build(city: CityState, groundAt: (x: number, z: number) => number): void {
    this.clear();
    const spots = garlandSpots(city);
    if (spots.length === 0) return;
    const pos = new Float32Array(spots.length * BULBS * 3);
    const col = new Float32Array(spots.length * BULBS * 3);
    const wire = new Float32Array(spots.length * (BULBS + 1) * 6);
    const poles = new THREE.InstancedMesh(this.poleGeo, this.poleMat, spots.length * 2);
    const put = new THREE.Matrix4();
    spots.forEach(({ x, z, across, cell }, n) => {
      const ends = [-1, 1].map((side) => {
        const ex = x + (across ? side * HALF : 0);
        const ez = z + (across ? 0 : side * HALF);
        return { x: ex, z: ez, y: groundAt(ex, ez) };
      });
      ends.forEach((end, i) => poles.setMatrixAt(n * 2 + i, put.makeTranslation(end.x, end.y, end.z)));
      const [a, b] = ends as [typeof ends[0], typeof ends[0]];
      const on = (t: number): [number, number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + HIGH - 0.1 - SAG * 4 * t * (1 - t), a.z + (b.z - a.z) * t];
      for (let i = 0; i < BULBS; i += 1) {
        const [bx, by, bz] = on((i + 1) / (BULBS + 1));
        pos.set([bx, by - 0.14, bz], (n * BULBS + i) * 3);
        COLORS[(i + cell) % COLORS.length]!.toArray(col, (n * BULBS + i) * 3);
      }
      for (let i = 0; i <= BULBS; i += 1) wire.set([...on(i / (BULBS + 1)), ...on((i + 1) / (BULBS + 1))], (n * (BULBS + 1) + i) * 6);
    });
    this.bulbs = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3)).setAttribute("color", new THREE.BufferAttribute(col, 3)), this.bulbMat);
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(wire, 3)), this.wireMat);
    this.poles = poles;
    for (const thing of [this.bulbs, this.wires, poles]) {
      if (thing !== poles) thing.geometry.computeBoundingSphere();
      thing.matrixAutoUpdate = false;
      this.group.add(thing);
    }
    poles.computeBoundingSphere();
  }

  /** 0 by day, 1 at night. */
  setNight(night: number): void {
    this.bulbMat.color.setScalar(0.72 + night * 1.5);
    this.bulbMat.size = 0.42 + night * 0.4;
  }

  private clear(): void {
    this.group.clear();
    this.bulbs?.geometry.dispose();
    this.wires?.geometry.dispose();
    this.poles?.dispose();
    this.bulbs = this.wires = this.poles = null;
  }

  dispose(): void {
    this.clear();
    this.poleGeo.dispose();
    this.poleMat.dispose();
    this.wireMat.dispose();
    this.bulbMat.dispose();
  }
}
