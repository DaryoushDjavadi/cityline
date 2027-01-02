/**
 * The homes of the players as the town sees them: what they put into their garden, smaller and moved together onto the
 * strip behind the house, and whoever is inside behind a lit window. Built once when somebody comes near.
 */
import * as THREE from "three";
import { cellCoords, cellToWorld, homeKind, homeStands, isUp, pieceBox, roomAt, type CityState, type Home, type HomePiece } from "../../../shared/src/index.ts";
import { homeModel } from "./homeModels.ts";
import { streetGround } from "./roadTiles.ts";
import { seasonCaps } from "./seasonLook.ts";
import { Yard, type P3 } from "./shipyard.ts";

const FAR = 150;
const SMALL = 0.62;
/** The strip behind each house (HOME_KINDS), and what the house itself has there: middle and half sizes. Front is +z. */
interface Lot { top: number; taken: readonly (readonly [number, number, number, number])[]; pool: readonly [number, number] | null; panes: readonly Pane[] }
/** A window one can look into: middle, size, side it faces. */
interface Pane { x: number; y: number; z: number; w: number; h: number; up?: true }
const LOTS: readonly Lot[] = [
  { top: -2, taken: [[1.5, -4, 0.35, 0.35], [-1.7, -3.35, 2.1, 1], [3.7, -1.6, 0.5, 0.5]], pool: [-1.7, -3.35], panes: [{ x: -2.3, y: 1.75, z: 3.68, w: 1.96, h: 1.1 }, { x: -2.4, y: 1.45, z: -1.25, w: 2.5, h: 1.9 }] },
  { top: -3.35, taken: [[0.4, -4, 2.45, 0.7]], pool: [0.4, -4], panes: [{ x: -1.8, y: 2.65, z: 1.96, w: 2.06, h: 1.15 }, { x: -0.4, y: 2.65, z: -2.76, w: 3.3, h: 1.25 }] },
  { top: -2.6, taken: [[-2.4, -3.7, 1, 1], [3.7, -3.7, 0.4, 0.4]], pool: null, panes: [{ x: -1.9, y: 2.5, z: 3.14, w: 1.26, h: 1.05 }, { x: -0.5, y: 2.5, z: -2.32, w: 3.1, h: 1.4 }] },
  { top: -2.3, taken: [[-1.2, -3.5, 2.05, 0.85]], pool: [-1.2, -3.5], panes: [{ x: -1.75, y: 1.5, z: 3.4, w: 1.46, h: 1.15 }, { x: -1.9, y: 1.6, z: -2.02, w: 1.16, h: 1.25 }, { x: 0.65, y: 4.15, z: 3.4, w: 1, h: 1.3, up: true }, { x: -1.9, y: 4.15, z: -2.02, w: 1.16, h: 1.25, up: true }] },
  { top: -2.9, taken: [[1.75, -3.9, 0.35, 0.35], [-1.7, -3.75, 2.35, 0.8]], pool: [-1.7, -3.75], panes: [{ x: -3.05, y: 1.85, z: 3.7, w: 1.06, h: 1.3 }, { x: 0.65, y: 1.85, z: 3.7, w: 1.06, h: 1.3 }, { x: -2.5, y: 1.75, z: -1.46, w: 2.5, h: 2 }, { x: 0.65, y: 4.75, z: 3.7, w: 1.06, h: 1.3, up: true }, { x: -2.5, y: 4.65, z: -1.46, w: 2.5, h: 2, up: true }] },
];
/** Where the annex stands outside: behind the garage, in the colours of the house. `y`: its floor. */
const ANNEX_LOOKS: readonly { x: number; z: number; w: number; d: number; wall: number; roof: number; trim: number }[] = [
  { x: 2.95, z: -1.6, w: 2.7, d: 2.5, wall: 0xfaf0dd, roof: 0xe8652d, trim: 0xfbf5ea },
  { x: 3.35, z: -1.95, w: 2.1, d: 2.5, wall: 0xa9dcd3, roof: 0xf5b83a, trim: 0xfbf5ea },
  { x: 3.45, z: -1.2, w: 2, d: 2.5, wall: 0x8a5a36, roof: 0x4d4550, trim: 0xf6ebd9 },
  { x: 3.05, z: -1.75, w: 2.5, d: 2.5, wall: 0xcf6a4a, roof: 0x2f9c9c, trim: 0xf6ebd9 },
  { x: 3.1, z: -1.6, w: 2.6, d: 2.5, wall: 0xf6dfb0, roof: 0xb8452f, trim: 0xfbf5ea },
];
/** The bigger one reaches further into the garden. */
const annexLook = (home: Home): (typeof ANNEX_LOOKS)[number] => {
  const look = ANNEX_LOOKS[home.kind] ?? ANNEX_LOOKS[0]!;
  return (home.annex ?? 0) > 1 ? { ...look, d: look.d + 1, z: look.z - 0.5 } : look;
};
function annexModel(home: Home): THREE.BufferGeometry {
  const { x, z, w, d, wall, roof, trim } = annexLook(home);
  const y = new Yard();
  y.box([x, 0.14, z], [w + 0.1, 0.28, d + 0.1], 0x9b9082).box([x, 1.2, z], [w, 2, d], wall);
  const [back, side] = [z - d / 2, x + w / 2];
  // Glass to the garden and at the side
  y.box([x, 1.2, back - 0.03], [w * 0.62 + 0.2, 1.5, 0.06], trim).box([x, 1.2, back - 0.06], [w * 0.62, 1.3, 0.06], 0x9fd4dc).box([x, 1.2, back - 0.09], [0.07, 1.3, 0.03], trim);
  for (const dz of (home.annex ?? 0) > 1 ? [-0.85, 0.85] : [0]) y.box([side + 0.03, 1.35, z + dz], [0.06, 1.1, 1.2], trim).box([side + 0.06, 1.35, z + dz], [0.06, 0.9, 1], 0x9fd4dc);
  // One slope down to the outside
  const [lo, hi] = [x + w / 2 + 0.25, x - w / 2];
  const [a, b] = [z - d / 2 - 0.25, z + d / 2 + 0.2];
  y.box([x, 2.24, z], [w + 0.1, 0.1, d + 0.1], trim);
  y.quad([hi, 2.95, b], [lo, 2.25, b], [lo, 2.25, a], [hi, 2.95, a], roof).quad([lo, 2.25, b], [lo, 2.13, b], [lo, 2.13, a], [lo, 2.25, a], trim);
  y.tri([hi, 2.25, b], [lo, 2.25, b], [hi, 2.95, b], wall).tri([lo, 2.25, a], [hi, 2.25, a], [hi, 2.95, a], wall).quad([hi, 2.25, a], [hi, 2.25, b], [hi, 2.95, b], [hi, 2.95, a], wall);
  return y.done();
}
const SIDE = 4.5;
const BACK = -4.65;

export interface GardenSpot { piece: HomePiece; x: number; z: number; s: number }
/** Where each thing of the garden stands on the small lot; what does not fit any more stays away. */
export function lotPlan(home: Home): GardenSpot[] {
  const lot = LOTS[home.kind] ?? LOTS[0]!;
  const out: GardenSpot[] = [];
  const taken: [number, number, number, number][] = lot.taken.map(([x, z, w, d]) => [x, z, w, d]);
  if (home.annex) { const { x, z, w, d } = annexLook(home); taken.push([x, z, w / 2 + 0.1, d / 2 + 0.1]); }
  const things = home.pieces
    .filter((piece) => !isUp(piece.x) && roomAt(piece.x, piece.z)?.id === "garden" && !homeKind(piece.k)?.flat)
    .map((piece) => ({ piece, box: pieceBox(piece) }))
    .sort((a, b) => (b.box.x1 - b.box.x0) * (b.box.z1 - b.box.z0) - (a.box.x1 - a.box.x0) * (a.box.z1 - a.box.z0));
  for (const { piece, box } of things) {
    const [w, d] = [box.x1 - box.x0, box.z1 - box.z0];
    const s = Math.min(SMALL, 2 / w, 1.5 / d);
    const [hw, hd] = [(w * s) / 2, (d * s) / 2];
    if (homeKind(piece.k)!.area === "pool") {
      if (lot.pool) out.push({ piece, x: lot.pool[0] + ((piece.x + 5) / 10) * 2, z: lot.pool[1], s: 0.4 });
      continue;
    }
    const want = { x: (piece.x / 15) * SIDE, z: lot.top + ((-4 - piece.z) / 21) * (BACK - lot.top) };
    let best: { x: number; z: number } | null = null;
    let near = Infinity;
    for (let x = -SIDE + hw; x <= SIDE - hw; x += 0.2) for (let z = BACK + hd; z <= lot.top - hd + 1e-6; z += 0.2) {
      const far = Math.hypot(x - want.x, z - want.z);
      if (far >= near || taken.some(([tx, tz, tw, td]) => Math.abs(x - tx) < tw + hw + 0.06 && Math.abs(z - tz) < td + hd + 0.06)) continue;
      best = { x, z };
      near = far;
    }
    if (!best) continue;
    taken.push([best.x, best.z, hw, hd]);
    out.push({ piece, ...best, s });
  }
  return out;
}

interface Folk { cell: number; side: number; up: boolean; at: number; figure: THREE.Group; x: number; colors: string }
interface Lit { key: string; group: THREE.Group; panes: { pane: Pane; folks: THREE.Group }[] }
interface Plot { home: Home; key: string; group: THREE.Group; lit: Lit | null }

export class GardenLayer {
  readonly group = new THREE.Group();
  private readonly plots = new Map<number, Plot>();
  private readonly folks = new Map<string, Folk>();
  private readonly solid = seasonCaps(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }), "gardens");
  private readonly plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
  private readonly bright = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly glass = new THREE.MeshBasicMaterial({ color: 0xcfe9ee, transparent: true, opacity: 0.16, depthWrite: false });
  private list: readonly Home[] | undefined;
  private stamp: unknown = null;
  private wait = 0;
  /** From inside, the own small house is not in the picture, and its garden neither. */
  hidden = -1;

  /** `turnOf`: where the front of the house on this cell looks; null = not drawn yet. */
  constructor(readonly turnOf: (cell: number) => number | null) {}

  /** A new state of the city. */
  sync(city: CityState, stamp: unknown): void {
    const homes = city.progress?.homes;
    if (homes === this.list && stamp === this.stamp) return;
    const ground = stamp !== this.stamp;
    this.list = homes;
    this.stamp = stamp;
    const here = new Map((homes ?? []).filter((home) => homeStands(city, home)).map((home) => [home.cell, home]));
    for (const [cell, plot] of this.plots) {
      const home = here.get(cell);
      if (home && !ground && (home === plot.home || JSON.stringify([home.kind, home.curtain, home.annex, home.pieces]) === plot.key)) plot.home = home;
      else this.drop(cell);
    }
    this.wait = 0;
  }

  private drop(cell: number): void {
    const plot = this.plots.get(cell);
    if (!plot) return;
    this.plots.delete(cell);
    plot.group.removeFromParent();
    for (const folk of this.folks.values()) folk.figure.removeFromParent();
    plot.group.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
  }

  private build(city: CityState, home: Home): void {
    const turn = this.turnOf(home.cell);
    if (turn === null) return;
    const spot = cellCoords(city, home.cell);
    const { x, z } = cellToWorld(city, spot.x, spot.y);
    const base = streetGround(city, x, z);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const solid: THREE.BufferGeometry[] = [];
    const glow: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    if (home.annex) solid.push(annexModel(home));
    for (const { piece, x: px, z: pz, s: size } of lotPlan(home)) {
      const model = homeModel(piece.k, piece.c, piece.n);
      const pool = homeKind(piece.k)!.area === "pool";
      const y = pool ? 0.16 : streetGround(city, x + px * c + pz * s, z + pz * c - px * s) - base;
      m.makeRotationY((piece.r * Math.PI) / 2).scale(new THREE.Vector3(size, size, size)).setPosition(px, y, pz);
      solid.push((model.shape ?? model.solid.done()).applyMatrix4(m));
      if (model.move) (model.move.how === "flame" ? glow : solid).push(model.move.solid.done().translate(...model.move.at).applyMatrix4(m));
      glow.push(model.glow.done().applyMatrix4(m));
    }
    const group = new THREE.Group();
    group.position.set(x, base, z);
    group.rotation.y = turn;
    const add = (list: THREE.BufferGeometry[], material: THREE.Material): void => {
      const one = join(list);
      if (!one) return;
      const mesh = new THREE.Mesh(one, material);
      mesh.receiveShadow = material === this.solid;
      group.add(mesh);
    };
    add(solid, this.solid);
    add(glow, this.bright);
    this.group.add(group);
    this.plots.set(home.cell, { home, key: JSON.stringify([home.kind, home.curtain, home.annex, home.pieces]), group, lit: null });
  }

  /** Somebody is in a room of this home. `side` 0..1 along the house. */
  inside(id: string, cell: number, side: number, up: boolean, look: { skin: number; hairColor: number; shirtColor: number }, now: number): void {
    const colors = `${look.skin}|${look.hairColor}|${look.shirtColor}`;
    let folk = this.folks.get(id);
    if (!folk || folk.colors !== colors) {
      if (folk) this.away(id);
      folk = { cell, side, up, at: now, figure: this.bust(look), x: NaN, colors };
      this.folks.set(id, folk);
    }
    if (folk.cell !== cell || folk.up !== up) folk.x = NaN;
    Object.assign(folk, { cell, side, up, at: now });
  }
  away(id: string): void {
    const folk = this.folks.get(id);
    if (!folk) return;
    this.folks.delete(id);
    folk.figure.removeFromParent();
    folk.figure.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
  }
  /** Who stands at which window of this home, for tests. */
  seen(cell: number): string[] { return [...this.folks].filter(([, folk]) => folk.cell === cell && folk.figure.parent).map(([id]) => id); }

  /** Head and shoulders, flat like behind a pane. */
  private bust(look: { skin: number; hairColor: number; shirtColor: number }): THREE.Group {
    const y = new Yard();
    const blob = (at: P3, size: P3, color: number): void => void y.geo(new THREE.IcosahedronGeometry(1, 3).scale(...size), color, at);
    blob([0, 0.02, 0], [0.27, 0.3, 0.02], look.shirtColor);
    y.box([0, 0.34, 0.004], [0.1, 0.14, 0.02], look.skin);
    blob([0, 0.53, 0.004], [0.165, 0.18, 0.02], look.hairColor);
    blob([0, 0.49, 0.012], [0.14, 0.15, 0.02], look.skin);
    for (const x of [-0.05, 0.05]) blob([x, 0.5, 0.032], [0.018, 0.022, 0.004], 0x2c2129);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(y.done(), this.plain));
    return group;
  }

  private light(plot: Plot, on: boolean): void {
    if (on === (plot.lit !== null)) return;
    if (!on) {
      for (const folk of this.folks.values()) if (plot.lit!.panes.some((entry) => entry.folks === folk.figure.parent)) folk.figure.removeFromParent();
      plot.lit!.group.removeFromParent();
      plot.lit!.group.traverse((node) => (node as THREE.Mesh).geometry?.dispose());
      plot.lit = null;
      return;
    }
    const group = new THREE.Group();
    const y = new Yard();
    const panes = (LOTS[plot.home.kind] ?? LOTS[0]!).panes.map((pane) => {
      const out = Math.sign(pane.z);
      y.quad(...(out > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[1, -1], [-1, -1], [-1, 1], [1, 1]]).map(([a, b]): P3 => [pane.x + (a! * pane.w) / 2, pane.y + (b! * pane.h) / 2, pane.z]) as [P3, P3, P3, P3], 0xffd98a);
      if (plot.home.curtain) for (let i = 0; i < 9; i += 1) y.box([pane.x + ((i - 4) / 9) * pane.w, pane.y, pane.z + out * 0.02], [pane.w / 9.6, pane.h, 0.02], i % 2 ? 0xe2c79a : 0xf0dcb6);
      const folks = new THREE.Group();
      folks.position.set(pane.x, pane.y - pane.h / 2, pane.z + out * 0.02);
      if (out < 0) folks.rotation.y = Math.PI;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(pane.w, pane.h), this.glass);
      front.position.set(0, pane.h / 2, 0.06);
      folks.add(front);
      group.add(folks);
      return { pane, folks };
    });
    group.add(new THREE.Mesh(y.done(), this.bright));
    plot.group.add(group);
    plot.lit = { key: "", group, panes };
  }

  /** Every frame; the search for homes nearby only now and then. */
  update(dt: number, city: CityState, eye: THREE.Vector3, now: number): void {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.4;
      for (const [id, folk] of this.folks) if (now - folk.at > 9000) this.away(id);
      let fresh = true;
      for (const home of this.list ?? []) {
        if (!homeStands(city, home)) continue;
        const spot = cellCoords(city, home.cell);
        const { x, z } = cellToWorld(city, spot.x, spot.y);
        const near = Math.hypot(x - eye.x, eye.y, z - eye.z) < FAR;
        // One at a time
        if (near && fresh && !this.plots.has(home.cell)) { this.build(city, home); fresh = false; }
        const plot = this.plots.get(home.cell);
        if (!plot) continue;
        plot.group.visible = near && home.cell !== this.hidden;
        this.light(plot, near && [...this.folks.values()].some((folk) => folk.cell === home.cell));
      }
    }
    for (const folk of this.folks.values()) {
      const plot = this.plots.get(folk.cell);
      if (!plot?.lit || plot.home.curtain || !plot.group.visible) { folk.figure.removeFromParent(); continue; }
      const floor = plot.lit.panes.filter((entry) => !!entry.pane.up === folk.up);
      const wide = floor.length ? floor : plot.lit.panes;
      // On whichever side one looks at the house
      const behind = (eye.x - plot.group.position.x) * Math.sin(plot.group.rotation.y) + (eye.z - plot.group.position.z) * Math.cos(plot.group.rotation.y) < 0;
      const facing = wide.filter((entry) => entry.pane.z < 0 === behind);
      const few = facing.length ? facing : wide;
      const { pane, folks } = few[Math.min(few.length - 1, Math.floor(folk.side * few.length))]!;
      const within = folk.side * few.length - Math.floor(Math.min(folk.side, 0.999) * few.length);
      const to = (within - 0.5) * Math.max(0, pane.w - 0.6) * (pane.z < 0 ? -1 : 1);
      if (folk.figure.parent !== folks) { folks.add(folk.figure); folk.x = to; }
      folk.x = Number.isNaN(folk.x) ? to : folk.x + (to - folk.x) * (1 - Math.exp(-dt * 4));
      folk.figure.position.set(folk.x, 0.3, 0.02);
    }
  }
}

/** Only what all of them have: place, direction and colour. */
function join(list: readonly THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const parts = list.map((one) => { const flat = one.index ? one.toNonIndexed() : one; if (flat !== one) one.dispose(); return flat; }).filter((one) => (one.getAttribute("position")?.count ?? 0) > 0);
  const total = parts.reduce((sum, one) => sum + one.getAttribute("position").count, 0);
  if (!total) return null;
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "color"]) {
    const all = new Float32Array(total * 3).fill(name === "color" ? 1 : 0);
    let at = 0;
    for (const one of parts) {
      const from = one.getAttribute(name);
      if (from) for (let i = 0; i < from.count; i += 1) all.set([from.getX(i), from.getY(i), from.getZ(i)], (at + i) * 3);
      at += one.getAttribute("position").count;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  for (const one of parts) one.dispose();
  return out;
}
