/**
 * Litter, janitors and entertainers in the park scene. Everything here only draws what the sim decided:
 * the litter on the paths (zoo.litter), the hired janitors (zoo.janitors) who walk to the dirtiest tiles
 * and sweep, and the entertainers (zoo.acts) who dance on their tile. Nothing here feeds back into the sim.
 */
import * as THREE from "three";
import { PARK_SIZE, PARK_TILE, TILE, isTraining, listStaff, litterTargets, staffLabel, walkable, type ZooState } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl, buildPersonModels, type Part } from "./models.ts";
import { clampSignRect, ownerOnScreen, signWouldMislead, type SignInset } from "./staffSignClip.ts";

const HALF = (PARK_SIZE * PARK_TILE) / 2;
const WALK_Y = 0.08;
const LITTER_CAP = 420;
const LITTER_COLORS = [0xf6f1e4, 0xf0cf6a, 0xe0705e, 0x7aa8d8];

const tileCenter = (tile: number): { x: number; z: number } => ({ x: ((tile % PARK_SIZE) + 0.5) * PARK_TILE - HALF, z: (Math.floor(tile / PARK_SIZE) + 0.5) * PARK_TILE - HALF });
const tileOf = (x: number, z: number): number => {
  const tx = Math.floor((x + HALF) / PARK_TILE);
  const tz = Math.floor((z + HALF) / PARK_TILE);
  return tx < 0 || tz < 0 || tx >= PARK_SIZE || tz >= PARK_SIZE ? -1 : tz * PARK_SIZE + tx;
};

function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x51ed270b, 0x85ebca6b) ^ Math.imul(b + 0x2545f491, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

interface LitterPiece {
  x: number;
  z: number;
  rot: number;
  kind: number;
  color: number;
}

/** Deterministic spots for every litter piece (the same on every client; pieces of one tile keep their place as the count changes). */
export function litterPieces(litter: Record<number, number> | undefined): LitterPiece[] {
  const out: LitterPiece[] = [];
  for (const [key, amount] of Object.entries(litter ?? {})) {
    const tile = Number(key);
    const c = tileCenter(tile);
    for (let k = 0; k < amount; k += 1) {
      const h = hash(tile, k);
      out.push({
        x: c.x + ((h & 255) / 255 - 0.5) * 1.5,
        z: c.z + (((h >>> 8) & 255) / 255 - 0.5) * 1.5,
        rot: (((h >>> 16) & 255) / 255) * Math.PI * 2,
        kind: (h >>> 24) % 3,
        color: LITTER_COLORS[(h >>> 4) % LITTER_COLORS.length],
      });
    }
  }
  return out;
}

type Pose = "idle" | "walkL" | "walkR";

interface Figure {
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh;
  pose: Pose;
}

interface Janitor {
  group: THREE.Group;
  broom: THREE.Group;
  sign: THREE.Sprite;
  name: string;
  x: number;
  z: number;
  heading: number;
  target: number;
  route: number[];
  sweep: number;
  lane: number;
}

interface Act {
  fig: Figure | null;
  group: THREE.Group;
  sign: THREE.Sprite;
  name: string;
  arm: THREE.Object3D | null;
  balls: THREE.Mesh[];
  phase: number;
  baseHeading: number;
}

export const SIGN_ASPECT = 3.6;
const signCache = new Map<string, THREE.CanvasTexture>();

/** Cream board, brown frame, dark ink — same concept-art language as the station name signs, but smaller. */
function staffSignTexture(text: string): THREE.CanvasTexture {
  const cached = signCache.get(text);
  if (cached) return cached;
  const w = 768;
  const h = Math.round(w / SIGN_ASPECT);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#f6eddb";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "#5a3a2a";
  g.lineWidth = 10;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = "#5a3a2a";
  g.fillRect(28, h - 28, w - 56, 8);
  g.fillStyle = "#3a2e26";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = 92;
  const family = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
  g.font = `bold ${size}px ${family}`;
  while (g.measureText(text).width > w - 80 && size > 28) {
    size -= 4;
    g.font = `bold ${size}px ${family}`;
  }
  g.fillText(text, w / 2, h / 2 - 6);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  signCache.set(text, texture);
  return texture;
}

export function makeSign(text: string): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: staffSignTexture(text),
    transparent: true,
    depthWrite: false,
    depthTest: false,
  }));
  sprite.center.set(0.5, 0);
  // Above habitats, roofs, stands and figures; HTML bars stay on top as CSS.
  sprite.renderOrder = 10;
  sprite.userData.text = text;
  return sprite;
}

function disposeSign(sign: THREE.Sprite, root: THREE.Object3D): void {
  root.remove(sign);
  sign.material.dispose();
}

export class StaffLayer {
  /** Collision posts of the entertainers for walking in first person (janitors move, like visitors, and do not block). */
  posts: { x: number; z: number; top: number }[] = [];
  private readonly root = new THREE.Group();
  private readonly sheets: THREE.InstancedMesh;
  private readonly cups: THREE.InstancedMesh;
  private readonly balls: THREE.InstancedMesh;
  private readonly poses = new Map<Pose, { body: THREE.BufferGeometry; head: THREE.BufferGeometry }>();
  private readonly janitors: Janitor[] = [];
  private acts: Act[] = [];
  private litter: Record<number, number> | undefined;
  private litterKey = "";
  private actKey = "";
  private targets: number[] = [];
  private grid: Uint8Array = new Uint8Array(0);
  private entrance = -1;
  private time = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly shared = { head: null as THREE.MeshStandardMaterial | null };
  private readonly scratch = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, private readonly material: THREE.MeshStandardMaterial, private readonly low: boolean) {
    for (const model of buildPersonModels()) if (model.key === "idle" || model.key === "walkL" || model.key === "walkR") this.poses.set(model.key, { body: model.body, head: model.head });
    const make = (geometry: THREE.BufferGeometry) => {
      const mesh = new THREE.InstancedMesh(geometry, material, LITTER_CAP);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LITTER_CAP * 3), 3);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      return mesh;
    };
    // Concept-art litter: a little oversized so it reads from the iso camera, never gross.
    this.sheets = make(compose([box(0, 0.02, 0, 0.36, 0.035, 0.27, 0xffffff), box(0.02, 0.045, 0.01, 0.2, 0.02, 0.14, 0xe9e4d6, { ry: 0.5 })]));
    this.cups = make(compose([cyl(0, 0.12, 0, 0.085, 0.22, 0xffffff, { rz: 0.0 }), box(0, 0.24, 0, 0.19, 0.03, 0.19, 0xf2f0ea)]));
    this.balls = make(compose([ball(0, 0.1, 0, 0.11, 0xffffff), ball(0.1, 0.07, 0.05, 0.07, 0xe9e4d6)]));
    this.root.add(this.sheets, this.cups, this.balls);
    scene.add(this.root);
  }

  private figure(shirt: number, hat: number | null): Figure {
    const group = new THREE.Group();
    const bodyMat = this.material.clone();
    bodyMat.color = new THREE.Color(shirt);
    const headMat = (this.shared.head ??= this.material.clone());
    const geo = this.poses.get("idle")!;
    const body = new THREE.Mesh(geo.body, bodyMat);
    const head = new THREE.Mesh(geo.head, headMat);
    body.castShadow = !this.low;
    group.add(body, head);
    if (hat !== null) {
      const cap = new THREE.Mesh(compose([cyl(0, 1.4, 0, 0.23, 0.07, hat), ball(0, 1.4, 0, 0.2, hat, 0.14), box(0, 1.37, 0.22, 0.26, 0.03, 0.14, hat)]), this.material);
      group.add(cap);
    }
    group.scale.setScalar(0.92);
    this.root.add(group);
    return { group, body, head, pose: "idle" };
  }

  private setPose(fig: Figure, pose: Pose): void {
    if (fig.pose === pose) return;
    fig.pose = pose;
    const geo = this.poses.get(pose)!;
    fig.body.geometry = geo.body;
    fig.head.geometry = geo.head;
  }

  /** Take the sim state: litter, janitors, entertainers. Cheap when nothing changed. */
  setState(zoo: ZooState, grid: Uint8Array, tick = 0): void {
    this.grid = grid;
    this.entrance = zoo.park?.entrance ?? -1;
    const litterKey = JSON.stringify(zoo.litter ?? null);
    if (litterKey !== this.litterKey) {
      this.litterKey = litterKey;
      this.litter = zoo.litter;
      this.targets = litterTargets(zoo.litter);
      this.drawLitter();
    }
    const working = listStaff(zoo, tick).filter((entry) => entry.role === "janitor" && !entry.training);
    const want = working.length;
    while (this.janitors.length > want) {
      const j = this.janitors.pop()!;
      this.root.remove(j.group);
      disposeSign(j.sign, this.root);
    }
    while (this.janitors.length < want) this.addJanitor();
    for (let i = 0; i < this.janitors.length; i += 1) this.setJanitorName(this.janitors[i], working[i]?.name ?? "");
    const visibleActs = (zoo.acts ?? []).filter((act) => !isTraining(act.trainUntil, tick));
    // Rebuild when an act moves, is away for training, or the tiles around one change.
    const around = visibleActs.map((act) => [1, -1, PARK_SIZE, -PARK_SIZE].map((d) => grid[act.tile + d] ?? 0).join("")).join(",");
    const actKey = `${JSON.stringify(visibleActs)}|${around}`;
    if (actKey !== this.actKey) {
      this.actKey = actKey;
      this.buildActs({ ...zoo, acts: visibleActs });
    }
  }

  private drawLitter(): void {
    const pieces = litterPieces(this.litter);
    const used = [0, 0, 0];
    const meshes = [this.sheets, this.cups, this.balls];
    for (const piece of pieces) {
      const mesh = meshes[piece.kind];
      const n = used[piece.kind];
      if (n >= LITTER_CAP) continue;
      this.dummy.position.set(piece.x, WALK_Y, piece.z);
      this.dummy.rotation.set(0, piece.rot, piece.kind === 1 ? ((piece.rot * 7) % 1) * 0.8 : 0);
      this.dummy.scale.setScalar(piece.kind === 1 ? 1.5 : 1.7);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(n, this.dummy.matrix);
      mesh.setColorAt(n, this.color.setHex(piece.color));
      used[piece.kind] = n + 1;
    }
    meshes.forEach((mesh, k) => {
      mesh.count = used[k];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }

  private addJanitor(): void {
    const lane = this.janitors.length;
    // Distinctive handyman: green overalls, bright yellow high-vis vest with pale stripes, red cap, broom in the hand.
    const group = new THREE.Group();
    const body = new THREE.Mesh(compose([
      box(-0.14, 0.28, 0, 0.22, 0.56, 0.22, 0x2d8a4c),
      box(0.14, 0.28, 0, 0.22, 0.56, 0.22, 0x2d8a4c),
      box(0, 0.86, 0, 0.5, 0.64, 0.3, 0x2d8a4c),
      box(-0.34, 0.8, 0, 0.16, 0.5, 0.16, 0x2d8a4c),
      box(0.34, 0.8, 0, 0.16, 0.5, 0.16, 0x2d8a4c),
      box(0, 0.88, 0.03, 0.54, 0.5, 0.34, 0xf2c43a),
      box(0, 0.72, 0.2, 0.52, 0.07, 0.08, 0xfff6d8),
      box(0, 1.02, 0.2, 0.52, 0.07, 0.08, 0xfff6d8),
      box(0, 0.88, 0.2, 0.08, 0.46, 0.06, 0xfff6d8),
      ball(0, 1.34, 0, 0.23, 0xe9cfa6),
      cyl(0, 1.5, 0, 0.26, 0.12, 0xd63b32),
      ball(0, 1.52, 0, 0.2, 0xd63b32, 0.1),
      box(0, 1.46, 0.22, 0.28, 0.04, 0.16, 0xd63b32),
    ]), this.material);
    body.castShadow = !this.low;
    group.add(body);
    const broom = new THREE.Group();
    broom.add(new THREE.Mesh(compose([
      cyl(0, 0.78, 0, 0.035, 1.5, 0x8a5a32),
      box(0, 0.08, 0, 0.46, 0.2, 0.16, 0xe0b24a),
      box(0, 0.16, 0, 0.5, 0.05, 0.1, 0xb07830),
    ]), this.material));
    broom.position.set(0.4, 0.62, 0.12);
    group.add(broom);
    group.scale.setScalar(1.12);
    this.root.add(group);
    const start = this.entrance >= 0 ? tileCenter(this.entrance) : { x: 0, z: 0 };
    const sign = makeSign("Hausmeister");
    this.root.add(sign);
    this.janitors.push({ group, broom, sign, name: "", x: start.x, z: start.z, heading: 0, target: -2, route: [], sweep: 0, lane });
  }

  private setJanitorName(janitor: Janitor, first: string): void {
    if (janitor.name === first) return;
    janitor.name = first;
    const text = first ? staffLabel("janitor", first) : "";
    janitor.sign.visible = text.length > 0;
    if (!text) return;
    if (janitor.sign.userData.text !== text) {
      janitor.sign.material.map = staffSignTexture(text);
      janitor.sign.material.needsUpdate = true;
      janitor.sign.userData.text = text;
    }
  }

  /** Path from a tile to another over walkable tiles (4-neighbour); null when there is none. */
  private bfs(from: number, to: number): number[] | null {
    if (from < 0 || to < 0) return null;
    if (from === to) return [];
    const prev = new Int32Array(PARK_SIZE * PARK_SIZE).fill(-2);
    prev[from] = -1;
    const queue = [from];
    for (let head = 0; head < queue.length; head += 1) {
      const at = queue[head];
      if (at === to) break;
      const x = at % PARK_SIZE;
      const y = Math.floor(at / PARK_SIZE);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
        const next = ny * PARK_SIZE + nx;
        if (prev[next] !== -2 || !(walkable(this.grid[next]) || next === to)) continue;
        prev[next] = at;
        queue.push(next);
      }
    }
    if (prev[to] === -2) return null;
    const route: number[] = [];
    for (let at = to; at !== from && at >= 0; at = prev[at]) route.push(at);
    return route.reverse();
  }

  private restTile(): number {
    // The path tile next to the gate (janitors wait there when everything is clean).
    if (this.entrance < 0) return -1;
    const x = this.entrance % PARK_SIZE;
    const y = Math.floor(this.entrance / PARK_SIZE);
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
      if (this.grid[ny * PARK_SIZE + nx] === TILE.path) return ny * PARK_SIZE + nx;
    }
    return this.entrance;
  }

  private buildActs(zoo: ZooState): void {
    for (const act of this.acts) {
      this.root.remove(act.group);
      disposeSign(act.sign, this.root);
    }
    this.acts = [];
    this.posts = [];
    for (const entry of zoo.acts ?? []) {
      const c = tileCenter(entry.tile);
      // Stand at the tile's edge, on the side of a non-path neighbour when there is one, so paths stay passable.
      const x = entry.tile % PARK_SIZE;
      const y = Math.floor(entry.tile / PARK_SIZE);
      let ox = 0.55;
      let oz = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        const code = nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE ? TILE.grass : this.grid[ny * PARK_SIZE + nx];
        if (!walkable(code)) {
          ox = dx * 0.55;
          oz = dy * 0.55;
          break;
        }
      }
      const px = c.x + ox;
      const pz = c.z + oz;
      const group = new THREE.Group();
      group.position.set(px, 0, pz);
      const baseHeading = Math.atan2(-ox, -oz);
      this.root.add(group);
      let fig: Figure | null = null;
      let arm: THREE.Object3D | null = null;
      const balls: THREE.Mesh[] = [];
      if (entry.kind === "artist") {
        fig = this.figure(0x9a5ad0, 0xd2503f);
        this.root.remove(fig.group);
        group.add(fig.group);
        // Open hat on the ground with a few coins, and three juggling balls.
        group.add(new THREE.Mesh(compose([cyl(0, 0.05, 0.62, 0.2, 0.1, 0x3a2e26), cyl(0, 0.11, 0.62, 0.15, 0.03, 0xe9c14a)]), this.material));
        const ballMat = this.material.clone();
        [0xe0705e, 0xf0cf6a, 0x7aa8d8].forEach((hex) => {
          const mesh = new THREE.Mesh(compose([ball(0, 0, 0, 0.1, hex)]), ballMat);
          group.add(mesh);
          balls.push(mesh);
        });
      } else {
        const parts: Part[] = [
          ball(0, 0.55, 0, 0.44, 0xb07a4a, 0.5),
          ball(0, 0.5, 0.3, 0.26, 0xe9cfa6, 0.3),
          ball(0, 1.38, 0, 0.36, 0xb07a4a),
          ball(-0.28, 1.68, 0, 0.13, 0xb07a4a),
          ball(0.28, 1.68, 0, 0.13, 0xb07a4a),
          ball(-0.28, 1.68, 0.05, 0.07, 0xe9cfa6),
          ball(0.28, 1.68, 0.05, 0.07, 0xe9cfa6),
          ball(0, 1.28, 0.3, 0.16, 0xe9cfa6, 0.13),
          ball(0, 1.34, 0.44, 0.05, 0x2c2420),
          ball(-0.13, 1.46, 0.31, 0.045, 0x2c2420),
          ball(0.13, 1.46, 0.31, 0.045, 0x2c2420),
          box(0, 0.98, 0.32, 0.34, 0.1, 0.06, 0xe2463a),
          box(-0.2, 0.2, 0.05, 0.2, 0.4, 0.26, 0x8a5c36),
          box(0.2, 0.2, 0.05, 0.2, 0.4, 0.26, 0x8a5c36),
        ];
        const mascot = new THREE.Mesh(compose(parts), this.material);
        mascot.castShadow = !this.low;
        group.add(mascot);
        const waving = new THREE.Group();
        waving.position.set(0.42, 0.85, 0);
        waving.add(new THREE.Mesh(compose([cyl(0.1, 0.2, 0, 0.1, 0.5, 0xb07a4a, { rz: -0.5 }), ball(0.2, 0.46, 0, 0.12, 0xe9cfa6)]), this.material));
        group.add(waving);
        arm = waving;
        const other = new THREE.Mesh(compose([cyl(-0.5, 0.78, 0, 0.1, 0.5, 0xb07a4a, { rz: 0.5 }), ball(-0.58, 0.58, 0, 0.12, 0xe9cfa6)]), this.material);
        group.add(other);
      }
      group.rotation.y = baseHeading;
      // Two posts across the figure's tile edge: a first-person walker bumps into the figure, the path stays open.
      const perpX = Math.abs(oz) > 0.01 ? 1 : 0;
      const perpZ = perpX ? 0 : 1;
      for (const s of [-0.3, 0.3]) this.posts.push({ x: px + perpX * s, z: pz + perpZ * s, top: 2 });
      const first = entry.name ?? "";
      const sign = makeSign(first ? staffLabel(entry.kind, first) : "");
      sign.visible = first.length > 0;
      this.root.add(sign);
      this.acts.push({ fig, group, sign, name: first, arm, balls, phase: (entry.tile % 7) * 0.9, baseHeading });
    }
  }

  update(dt: number, camera?: THREE.PerspectiveCamera, screenW = 1280, screenH = 800, walking = false, inset: SignInset = { top: 0, bottom: 0 }): void {
    this.time += dt;
    const t = this.time;
    for (const act of this.acts) {
      const beat = t * (act.fig ? 5.2 : 4.0) + act.phase;
      const bounce = Math.abs(Math.sin(beat)) * (act.fig ? 0.1 : 0.16);
      if (act.fig) {
        this.setPose(act.fig, Math.sin(beat) > 0 ? "walkL" : "walkR");
        act.fig.group.position.y = WALK_Y + bounce;
        act.fig.group.rotation.y = Math.sin(beat * 0.5) * 0.45;
        act.balls.forEach((mesh, k) => {
          const a = t * 6 + k * ((Math.PI * 2) / 3);
          mesh.position.set(Math.cos(a) * 0.3, 1.55 + Math.abs(Math.sin(a)) * 0.35, 0.1);
        });
      } else {
        // Mascot: bounces, waves, sways.
        for (const child of act.group.children) child.position.y = bounce;
        if (act.arm) {
          act.arm.position.y = 0.85 + bounce;
          act.arm.rotation.z = -0.4 + Math.sin(beat * 1.6) * 0.7;
        }
        act.group.rotation.y = act.baseHeading + Math.sin(beat * 0.5) * 0.25;
      }
    }
    for (const janitor of this.janitors) this.stepJanitor(janitor, Math.min(dt, 0.1), t);
    if (camera) {
      const homes: { sign: THREE.Sprite; x: number; y: number; z: number }[] = [];
      for (const janitor of this.janitors) {
        const bob = janitor.group.position.y;
        homes.push({ sign: janitor.sign, x: janitor.x, y: 2.18 + bob, z: janitor.z });
      }
      for (const act of this.acts) {
        const bounce = act.fig ? act.fig.group.position.y : (act.arm ? act.arm.position.y - 0.85 : 0);
        const height = act.fig ? 2.02 + bounce : 2.28 + Math.max(0, bounce);
        homes.push({ sign: act.sign, x: act.group.position.x, y: height, z: act.group.position.z });
      }
      const clip = walking ? { top: 0, bottom: 0 } : inset;
      const owners = homes.map((home) => this.projectScreen(home.x, home.y, home.z, camera, screenW, screenH));
      for (let i = 0; i < homes.length; i += 1) {
        this.placeSign(homes[i], camera, screenW, screenH, walking, clip, owners[i], owners.filter((_, k) => k !== i));
      }
    }
  }

  private projectScreen(x: number, y: number, z: number, camera: THREE.PerspectiveCamera, screenW: number, screenH: number): { x: number; y: number; z: number } {
    this.scratch.set(x, y, z).project(camera);
    return { x: (this.scratch.x * 0.5 + 0.5) * screenW, y: (-this.scratch.y * 0.5 + 0.5) * screenH, z: this.scratch.z };
  }

  private placeSign(
    home: { sign: THREE.Sprite; x: number; y: number; z: number },
    camera: THREE.PerspectiveCamera,
    screenW: number,
    screenH: number,
    walking: boolean,
    inset: SignInset,
    owner: { x: number; y: number; z: number },
    others: { x: number; y: number }[],
  ): void {
    const sign = home.sign;
    sign.position.set(home.x, home.y, home.z);
    const fov = camera.fov * (Math.PI / 180);
    const dist = camera.position.distanceTo(sign.position);
    const worldPerPx = (2 * Math.max(0.8, dist) * Math.tan(fov / 2)) / Math.max(1, screenH);
    // First person: a modest badge. Iso/orbit: large enough to read at the usual zoom.
    const height = walking
      ? Math.min(0.18, Math.max(0.1, worldPerPx * 16))
      : Math.min(1.7, Math.max(0.4, worldPerPx * 22));
    sign.scale.set(height * SIGN_ASPECT, height, 1);
    const ndc = this.scratch.set(home.x, home.y, home.z).project(camera);
    const pxW = height * SIGN_ASPECT / worldPerPx;
    const pxH = height / worldPerPx;
    const rawX = (ndc.x * 0.5 + 0.5) * screenW;
    const rawY = (-ndc.y * 0.5 + 0.5) * screenH;
    const visible = ownerOnScreen(owner.x, owner.y, screenW, screenH, inset);
    let sx = rawX;
    let sy = rawY;
    if (visible) {
      const full = clampSignRect(rawX, rawY, pxW, pxH, screenW, screenH, inset);
      const vert = clampSignRect(rawX, rawY, pxW, pxH, screenW, screenH, { ...inset, left: 0, right: 0 });
      // Prefer the full clamp; if that would sit over someone else, keep only the vertical nudge.
      if (!signWouldMislead(full.x, full.y, pxH, owner.x, owner.y, others)) {
        sx = full.x;
        sy = full.y;
      } else if (!signWouldMislead(rawX, vert.y, pxH, owner.x, owner.y, others)) {
        sx = rawX;
        sy = vert.y;
      }
    }
    if (sx !== rawX || sy !== rawY) {
      this.scratch.set((sx / screenW) * 2 - 1, -(sy / screenH) * 2 + 1, ndc.z).unproject(camera);
      sign.position.copy(this.scratch);
    }
    sign.userData.left = sx - pxW / 2;
    sign.userData.right = sx + pxW / 2;
    sign.userData.top = sy - pxH;
    sign.userData.bottom = sy;
  }

  private stepJanitor(j: Janitor, dt: number, t: number): void {
    const here = tileOf(j.x, j.z);
    const litter = this.litter ?? {};
    if (j.target >= 0 && !litter[j.target]) j.target = -2;
    if (j.target === -2 || (j.target === -1 && this.targets.length > 0)) {
      const taken = new Set(this.janitors.map((other) => other.target));
      let best = -1;
      let bestD = Infinity;
      for (const tile of this.targets) {
        if (taken.has(tile)) continue;
        const d = Math.abs((tile % PARK_SIZE) - (here % PARK_SIZE)) + Math.abs(Math.floor(tile / PARK_SIZE) - Math.floor(here / PARK_SIZE));
        if (d < bestD) {
          bestD = d;
          best = tile;
        }
      }
      j.target = best;
      const goal = best >= 0 ? best : this.restTile();
      j.route = (goal >= 0 && this.bfs(here, goal)) || [];
      if (best < 0) j.target = -1;
      j.sweep = 0;
    }
    const goalTile = j.target >= 0 ? j.target : this.restTile();
    const goal = goalTile >= 0 ? tileCenter(goalTile) : { x: j.x, z: j.z };
    // Walk the route tile by tile, then to the exact centre (a little aside per janitor so they do not overlap).
    const lane = (j.lane % 3 - 1) * 0.35;
    let tx = goal.x + (j.route.length === 0 ? lane : 0);
    let tz = goal.z + (j.route.length === 0 ? lane * 0.6 : 0);
    if (j.route.length > 0) {
      const c = tileCenter(j.route[0]);
      tx = c.x;
      tz = c.z;
    }
    const dx = tx - j.x;
    const dz = tz - j.z;
    const dist = Math.hypot(dx, dz);
    const speed = 2.3;
    let moving = false;
    if (dist > 0.08) {
      const step = Math.min(dist, speed * dt);
      j.x += (dx / dist) * step;
      j.z += (dz / dist) * step;
      j.heading = Math.atan2(dx, dz);
      moving = true;
    } else if (j.route.length > 0) {
      j.route.shift();
    }
    const sweeping = !moving && j.target >= 0 && j.route.length === 0;
    if (sweeping) j.sweep += dt;
    const bob = moving ? Math.abs(Math.sin(t * 8 + j.lane)) * 0.08 : 0;
    j.group.position.set(j.x, bob, j.z);
    j.group.rotation.y = sweeping ? j.heading + Math.sin(t * 7 + j.lane) * 0.2 : j.heading;
    if (sweeping) {
      // Brush on the path, swinging in the right hand.
      const swing = Math.sin(t * 9 + j.lane);
      j.broom.position.set(0.42, 0.55, 0.18 + swing * 0.16);
      j.broom.rotation.set(-1.05 + swing * 0.4, 0.15, -0.25 + swing * 0.35);
    } else {
      // Carried upright at the side, brush off the ground.
      j.broom.position.set(0.4, 0.62, 0.12);
      j.broom.rotation.set(-0.45, 0.1, -0.35);
    }
  }

  /** Test/debug: world positions of the janitors. */
  janitorSpots(): { x: number; z: number; sweeping: boolean; name: string }[] {
    return this.janitors.map((j) => ({ x: j.x, z: j.z, sweeping: j.target >= 0 && j.route.length === 0 && j.sweep > 0, name: j.name }));
  }

  /** World positions of the entertainers (tests). */
  actSpots(): { x: number; z: number; kids: number; name: string; kind: string }[] {
    return this.acts.map((act) => ({ x: act.group.position.x, z: act.group.position.z, kids: act.group.children.length, name: act.name, kind: act.fig ? "artist" : "mascot" }));
  }

  /** Name signs currently drawn (tests and screenshots). */
  labels(): { x: number; y: number; z: number; text: string; left: number; top: number; right: number; bottom: number }[] {
    const box = (sign: THREE.Sprite) => ({
      x: sign.position.x,
      y: sign.position.y,
      z: sign.position.z,
      text: String(sign.userData.text ?? ""),
      left: Number(sign.userData.left ?? 0),
      top: Number(sign.userData.top ?? 0),
      right: Number(sign.userData.right ?? 0),
      bottom: Number(sign.userData.bottom ?? 0),
    });
    const out: ReturnType<StaffLayer["labels"]> = [];
    for (const janitor of this.janitors) if (janitor.sign.visible) out.push(box(janitor.sign));
    for (const act of this.acts) if (act.sign.visible) out.push(box(act.sign));
    return out;
  }

  /** Litter pieces currently drawn. */
  litterCount(): number {
    return this.sheets.count + this.cups.count + this.balls.count;
  }

  dispose(): void {
    this.scene.remove(this.root);
    for (const janitor of this.janitors) disposeSign(janitor.sign, this.root);
    for (const act of this.acts) disposeSign(act.sign, this.root);
    for (const mesh of [this.sheets, this.cups, this.balls]) mesh.geometry.dispose();
    this.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.material !== this.material && !Array.isArray(mesh.material)) (mesh.material as THREE.Material).dispose();
    });
  }
}
