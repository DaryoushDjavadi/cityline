/**
 * Litter, janitors and entertainers in the park scene. Everything here only draws what the sim decided:
 * the litter on the paths (zoo.litter), the hired janitors (zoo.janitors) who walk to the dirtiest tiles
 * and sweep, and the entertainers (zoo.acts) who dance on their tile. Nothing here feeds back into the sim.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { PARK_SIZE, PARK_TILE, TILE, isTraining, listStaff, litterTargets, staffLabel, walkable, type ZooState } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl, type Part } from "./models.ts";
import { animateStaffRig, buildArticulatedRangerRig, buildArticulatedStaffRig, staffFigureParts, type ArticulatedStaffRig } from "./staffFigure.ts";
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

interface PathRanger {
  group: THREE.Group;
  rig: ArticulatedStaffRig;
  sign: THREE.Sprite;
  habitatCell: number;
  x: number;
  z: number;
  heading: number;
  target: number;
  route: number[];
  lane: number;
  walkPhase: number;
}

interface Janitor {
  group: THREE.Group;
  rig: ArticulatedStaffRig;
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
  walkPhase: number;
}

interface Act {
  isArtist: boolean;
  body: THREE.Group;
  group: THREE.Group;
  sign: THREE.Sprite;
  name: string;
  arm: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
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
  /** 0.182: Hide janitors, rangers, entertainers & their name signs within `radius` of the First-Person fight camera/centre. */
  hideNearFight(camX: number, camZ: number, cx: number, cz: number, radius: number): void {
    const r2 = radius * radius;
    const near = (x: number, z: number): boolean =>
      (x - camX) * (x - camX) + (z - camZ) * (z - camZ) < r2 || (x - cx) * (x - cx) + (z - cz) * (z - cz) < r2;
    for (const j of this.janitors) {
      if (!near(j.group.position.x, j.group.position.z)) continue;
      j.group.visible = false;
      j.sign.visible = false;
    }
    for (const r of this.rangers) {
      if (!near(r.group.position.x, r.group.position.z)) continue;
      r.group.visible = false;
      r.sign.visible = false;
    }
    for (const a of this.acts) {
      if (!near(a.group.position.x, a.group.position.z)) continue;
      a.group.visible = false;
      a.sign.visible = false;
    }
  }

  /** Collision posts of the entertainers for walking in first person (janitors move, like visitors, and do not block). */
  posts: { x: number; z: number; top: number }[] = [];
  private readonly root = new THREE.Group();
  private readonly sheets: THREE.InstancedMesh;
  private readonly cups: THREE.InstancedMesh;
  private readonly balls: THREE.InstancedMesh;
  private readonly janitors: Janitor[] = [];
  private readonly rangers: PathRanger[] = [];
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
  private readonly scratch = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, private readonly material: THREE.MeshStandardMaterial, private readonly low: boolean) {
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
    const keeperHabitats = (zoo.habitats ?? []).filter((h) => h.keeper);
    while (this.rangers.length > keeperHabitats.length) {
      const r = this.rangers.pop()!;
      this.root.remove(r.group);
      disposeSign(r.sign, this.root);
    }
    while (this.rangers.length < keeperHabitats.length) {
      this.addPathRanger(keeperHabitats[this.rangers.length]!.cell);
    }
    for (let i = 0; i < this.rangers.length; i += 1) {
      this.rangers[i]!.habitatCell = keeperHabitats[i]!.cell;
    }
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
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
    });
  }

  private addJanitor(): void {
    const lane = this.janitors.length;
    // Distinctive handyman: green overalls, bright yellow high-vis vest with pale stripes, red cap, broom in the hand.
    const rig = buildArticulatedStaffRig({
      trousers: 0xdce6e4,
      shirt: 0xf4f7f5,
      hat: { kind: "cap", color: 0x169a94 },
      belt: 0x186e6b,
      extra: [
        box(0, 1.05, 0.005, 0.305, 0.40, 0.185, 0x18a39b),
        box(0, 0.94, 0.10, 0.305, 0.04, 0.015, 0xffffff),
        box(0, 1.10, 0.10, 0.305, 0.04, 0.015, 0xffffff),
        box(0, 0.94, -0.10, 0.305, 0.04, 0.015, 0xffffff),
        box(0, 1.10, -0.10, 0.305, 0.04, 0.015, 0xffffff),
        box(-0.088, 1.12, 0.098, 0.04, 0.22, 0.015, 0xcbdad8),
        box(0.088, 1.12, 0.098, 0.04, 0.22, 0.015, 0xcbdad8),
        box(0, 1.505, 0.08, 0.11, 0.025, 0.045, 0xffffff),
      ],
    }, this.material, {
      castShadow: !this.low,
      leftHandParts: [
        cyl(-0.03, -0.54, 0.04, 0.085, 0.17, 0x24b4ac),
        cyl(-0.03, -0.455, 0.04, 0.095, 0.022, 0xe8f2f0),
        box(-0.03, -0.60, 0.15, 0.11, 0.03, 0.11, 0xf2c23a),
      ],
    });
    const group = rig.root;
    const broom = new THREE.Group();
    broom.add(new THREE.Mesh(compose([
      cyl(0, 0.72, 0, 0.022, 1.44, 0x9b6838),
      box(0, 0.06, 0, 0.36, 0.14, 0.11, 0xe8be54),
      box(0, 0.13, 0, 0.38, 0.04, 0.08, 0x18a39b),
    ]), this.material));
    broom.position.set(0.24, 0.28, 0.10);
    group.add(broom);
    this.root.add(group);
    const start = this.entrance >= 0 ? tileCenter(this.entrance) : { x: 0, z: 0 };
    const sign = makeSign("Hausmeister");
    this.root.add(sign);
    this.janitors.push({ group, rig, broom, sign, name: "", x: start.x, z: start.z, heading: 0, target: -2, route: [], sweep: 0, lane, walkPhase: lane * 1.7 });
  }

  private addPathRanger(habitatCell: number): void {
    const lane = this.rangers.length;
    const rig = buildArticulatedRangerRig(this.material, !this.low);
    const group = rig.root;
    this.root.add(group);
    const start = this.entrance >= 0 ? tileCenter(this.entrance) : { x: 0, z: 0 };
    const sign = makeSign("Ranger");
    this.root.add(sign);
    this.rangers.push({ group, rig, sign, habitatCell, x: start.x, z: start.z, heading: 0, target: -2, route: [], lane, walkPhase: lane * 2.1 });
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
      const isArtist = entry.kind === "artist";
      const body = new THREE.Group();
      group.add(body);
      let arm: THREE.Object3D | null = null;
      let leftArm: THREE.Object3D | null = null;
      const balls: THREE.Mesh[] = [];
      if (isArtist) {
        // 0.149: Studio Straßenkünstler — Frack, Goldweste, Fliege, Zylinder, animierte Jonglier-Arme & Münz-Hut.
        const coatPalette = [
          { coat: 0x7b2c5c, vest: 0xe6b64c, trousers: 0x2a2430, tie: 0xd83b32 },
          { coat: 0x245678, vest: 0xe89c3c, trousers: 0x242830, tie: 0xe05246 },
          { coat: 0x2c6a4a, vest: 0xf0c858, trousers: 0x282622, tie: 0xc83a4a },
        ];
        const pal = coatPalette[entry.tile % coatPalette.length]!;
        const artistMesh = new THREE.Mesh(compose(staffFigureParts({
          trousers: pal.trousers,
          shirt: pal.coat,
          hair: 0x3b281c,
          hat: { kind: "tophat", color: 0x222026, band: pal.vest },
          skipArms: true,
          extra: [
            // Schlanke Brokat-Weste + weißes Hemd-Dreieck + Fliege + Frackschöße
            box(0, 1.06, 0.02, 0.24, 0.36, 0.155, pal.vest),
            box(0, 1.19, 0.09, 0.095, 0.11, 0.02, 0xf8f3e8),
            box(-0.038, 1.22, 0.105, 0.048, 0.03, 0.018, pal.tie, { rz: 0.18 }),
            box(0.038, 1.22, 0.105, 0.048, 0.03, 0.018, pal.tie, { rz: -0.18 }),
            box(0, 1.22, 0.108, 0.024, 0.024, 0.02, pal.tie),
            ball(0, 1.11, 0.10, 0.013, 0xfff0b0),
            ball(0, 1.02, 0.10, 0.013, 0xfff0b0),
            box(-0.08, 0.72, -0.09, 0.12, 0.32, 0.04, pal.coat, { rx: 0.12 }),
            box(0.08, 0.72, -0.09, 0.12, 0.32, 0.04, pal.coat, { rx: 0.12 }),
            box(-0.03, 1.385, 0.115, 0.044, 0.013, 0.014, 0x3b281c, { rz: 0.14 }),
            box(0.03, 1.385, 0.115, 0.044, 0.013, 0.014, 0x3b281c, { rz: -0.14 }),
          ],
        })), this.material);
        artistMesh.castShadow = !this.low;
        body.add(artistMesh);

        // Artikulierte Jonglier-Arme (Oberarm + angewinkelter Unterarm + weißer Handschuh)
        const makeArm = (side: -1 | 1): THREE.Group => {
          const g = new THREE.Group();
          g.position.set(side * 0.175, 1.21, 0.015);
          g.add(new THREE.Mesh(compose([
            cyl(0, -0.12, 0.015, 0.042, 0.24, pal.coat, { rx: -0.25 }),
            cyl(0, -0.21, 0.13, 0.038, 0.21, pal.coat, { rx: 1.15 }),
            cyl(0, -0.195, 0.22, 0.042, 0.03, 0xf8f3e8, { rx: 1.15 }),
            ball(0, -0.19, 0.26, 0.046, 0xfbf7ee),
          ]), this.material));
          body.add(g);
          return g;
        };
        arm = makeArm(1);
        leftArm = makeArm(-1);
        body.scale.setScalar(1.0);

        // Roter Bühnen-Teppich + umgedrehter Zylinder mit Goldmünzen auf dem Boden
        const prop = new THREE.Mesh(compose([
          cyl(0, 0.025, 0.18, 0.56, 0.03, 0x8e2a34),
          cyl(0, 0.035, 0.18, 0.48, 0.02, 0xd8a846),
          cyl(0, 0.06, 0.68, 0.22, 0.03, 0x222026),
          cyl(0, 0.14, 0.68, 0.16, 0.15, 0x222026),
          cyl(0, 0.18, 0.68, 0.145, 0.03, 0xe9c14a),
          ball(-0.05, 0.21, 0.66, 0.035, 0xffe066),
          ball(0.05, 0.21, 0.7, 0.035, 0xffe066),
          ball(0.01, 0.22, 0.67, 0.03, 0xf5c040),
          // Bunter schwebender Park-Luftballon an Schnur neben dem Straßenkünstler
          cyl(-0.48, 1.35, -0.1, 0.012, 1.65, 0xf6eedc),
          ball(-0.48, 2.38, -0.1, 0.26, 0xe84a3c, 1.18),
          ball(-0.54, 2.46, -0.02, 0.07, 0xffb8a8),
        ]), this.material);
        group.add(prop);

        // Drei leuchtende Jonglierbälle
        const ballMat = this.material.clone();
        [0xe85648, 0xf5ce4e, 0x4ea8de].forEach((hex) => {
          const mesh = new THREE.Mesh(compose([ball(0, 0, 0, 0.095, hex)]), ballMat);
          group.add(mesh);
          balls.push(mesh);
        });
      } else {
        // 0.149: Studio Maskottchen — 3 liebevolle Park-Kostüme (Park-Bär, Park-Fuchs, Park-Löwe) mit beiden animierten Armen.
        const variant = entry.tile % 3;
        const fur = variant === 0 ? 0xb47948 : variant === 1 ? 0xd9682e : 0xdca03a;
        const belly = variant === 0 ? 0xf2d9b4 : variant === 1 ? 0xfaf2e2 : 0xf6e2b2;
        const dark = 0x28221e;
        const outfit = variant === 0 ? 0x2b6e4c : variant === 1 ? 0xe8b948 : 0x2e5e96;
        const accent = variant === 0 ? 0xe2463a : variant === 1 ? 0x2b6e4c : 0xe8b948;

        const parts: Part[] = [
          // Dicke gepolsterte Pfoten/Füße + Beine
          ball(-0.22, 0.12, 0.12, 0.17, fur, 0.11),
          ball(0.22, 0.12, 0.12, 0.17, fur, 0.11),
          cyl(-0.21, 0.34, 0.02, 0.14, 0.34, variant === 0 ? outfit : fur),
          cyl(0.21, 0.34, 0.02, 0.14, 0.34, variant === 0 ? outfit : fur),
          // Rundlicher Kostüm-Torso + heller Bauch
          ball(0, 0.68, 0, 0.44, fur, 0.48),
          ball(0, 0.64, 0.28, 0.27, belly, 0.32),
          // Kostüm-Kleidung (Latzhose beim Bär, Schal beim Fuchs, Weste beim Löwen)
          ...(variant === 0
            ? [
                cyl(0, 0.56, 0, 0.45, 0.26, outfit),
                box(-0.18, 0.88, 0.33, 0.09, 0.32, 0.05, outfit),
                box(0.18, 0.88, 0.33, 0.09, 0.32, 0.05, outfit),
                ball(-0.18, 0.75, 0.36, 0.032, 0xf2c85b),
                ball(0.18, 0.75, 0.36, 0.032, 0xf2c85b),
                // Große rote Fliege
                box(-0.11, 1.06, 0.34, 0.14, 0.09, 0.05, accent, { rz: 0.16 }),
                box(0.11, 1.06, 0.34, 0.14, 0.09, 0.05, accent, { rz: -0.16 }),
                ball(0, 1.06, 0.36, 0.045, accent),
              ]
            : variant === 1
              ? [
                  // Goldener Schal + buschiger Fuchsschwanz mit weißer Spitze
                  cyl(0, 1.05, 0.02, 0.33, 0.12, outfit),
                  box(0.14, 0.88, 0.34, 0.12, 0.32, 0.06, outfit, { rz: -0.15 }),
                  ball(0, 0.44, -0.48, 0.22, fur, 0.18),
                  ball(0, 0.54, -0.68, 0.18, belly, 0.16),
                ]
              : [
                  // Königsblaue Weste + Löwenschwanz mit Quaste
                  cyl(0, 0.74, -0.02, 0.45, 0.38, outfit),
                  box(-0.22, 0.74, 0.35, 0.12, 0.34, 0.05, accent),
                  box(0.22, 0.74, 0.35, 0.12, 0.34, 0.05, accent),
                  cyl(0, 0.44, -0.48, 0.05, 0.38, fur, { rx: 0.85 }),
                  ball(0, 0.54, -0.68, 0.13, 0x8a4e1e),
                ]),
          // Großer ausdrucksstarker Maskottchen-Kopf
          ball(0, 1.44, 0, 0.38, fur, 0.36),
          // Schnauze, Nase, leuchtende Augen & rosa Bäckchen
          ball(0, 1.35, 0.32, 0.17, belly, 0.13),
          ball(0, 1.41, 0.46, 0.055, dark, 0.042),
          ball(-0.13, 1.52, 0.32, 0.05, dark),
          ball(0.13, 1.52, 0.32, 0.05, dark),
          ball(-0.115, 1.54, 0.36, 0.018, 0xffffff),
          ball(0.145, 1.54, 0.36, 0.018, 0xffffff),
          ball(-0.22, 1.39, 0.28, 0.06, 0xf28d88, 0.04),
          ball(0.22, 1.39, 0.28, 0.06, 0xf28d88, 0.04),
          // Ohren (rund für Bär/Löwe, spitz für Fuchs) + Löwenmähne
          ...(variant === 1
            ? [
                { shape: "cone", x: -0.24, y: 1.84, z: 0, sx: 0.13, sy: 0.3, sz: 0.13, color: fur, rz: 0.22 } as Part,
                { shape: "cone", x: 0.24, y: 1.84, z: 0, sx: 0.13, sy: 0.3, sz: 0.13, color: fur, rz: -0.22 } as Part,
                { shape: "cone", x: -0.24, y: 1.82, z: 0.04, sx: 0.07, sy: 0.18, sz: 0.07, color: belly, rz: 0.22 } as Part,
                { shape: "cone", x: 0.24, y: 1.82, z: 0.04, sx: 0.07, sy: 0.18, sz: 0.07, color: belly, rz: -0.22 } as Part,
              ]
            : [
                ball(-0.29, 1.75, 0, 0.13, fur),
                ball(0.29, 1.75, 0, 0.13, fur),
                ball(-0.29, 1.75, 0.055, 0.075, belly),
                ball(0.29, 1.75, 0.055, 0.075, belly),
              ]),
          ...(variant === 2
            ? Array.from({ length: 10 }, (_, k) => {
                const a = (k / 10) * Math.PI * 2;
                return ball(Math.cos(a) * 0.39, 1.44 + Math.sin(a) * 0.37, -0.05, 0.15, 0x9b5420);
              })
            : []),
        ];
        const mascot = new THREE.Mesh(compose(parts), this.material);
        mascot.castShadow = !this.low;
        body.add(mascot);

        const waving = new THREE.Group();
        waving.position.set(0.42, 0.9, 0.04);
        waving.add(new THREE.Mesh(compose([
          cyl(0.11, 0.2, 0, 0.105, 0.46, fur, { rz: -0.45 }),
          ball(0.22, 0.45, 0.02, 0.13, belly),
        ]), this.material));
        body.add(waving);
        arm = waving;

        const other = new THREE.Group();
        other.position.set(-0.42, 0.9, 0.04);
        other.add(new THREE.Mesh(compose([
          cyl(-0.11, -0.14, 0, 0.105, 0.44, fur, { rz: 0.38 }),
          ball(-0.2, -0.36, 0.02, 0.125, belly),
        ]), this.material));
        body.add(other);
        leftArm = other;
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
      this.acts.push({ isArtist, body, group, sign, name: first, arm, leftArm, balls, phase: (entry.tile % 7) * 0.9, baseHeading });
    }
  }

  update(dt: number, camera?: THREE.PerspectiveCamera, screenW = 1280, screenH = 800, walking = false, inset: SignInset = { top: 0, bottom: 0 }): void {
    this.time += dt;
    const t = this.time;
    // 0.167: Patrolling Park Rangers roam outside park paths when not inside a habitat feeding visit.
    for (let ri = 0; ri < this.rangers.length; ri += 1) {
      const r = this.rangers[ri]!;
      const seed = (r.habitatCell * 1664525 + 1013904223) >>> 0;
      const walkDur = 7 + ((seed % 5) - 2) * 0.65;
      const tendDur = 3.4 + (((seed >> 4) % 5) - 2) * 0.35;
      const visitDur = walkDur + tendDur;
      const patrolCycle = visitDur + 32;
      const localT = t + (seed % 97) * 0.37;
      const inCycle = localT - Math.floor(localT / patrolCycle) * patrolCycle;
      const insideHabitat = inCycle < visitDur;
      r.group.visible = !insideHabitat;
      r.sign.visible = !insideHabitat && !walking;
      if (insideHabitat) continue;
      if (r.route.length === 0) {
        const cur = tileOf(r.x, r.z);
        const startTile = cur >= 0 && walkable(this.grid[cur]!) ? cur : this.entrance;
        // Pick a random walkable park path tile to patrol
        let goal = -1;
        for (let tries = 0; tries < 14; tries += 1) {
          const cand = hash(Math.floor(t * 10) + ri * 31 + tries * 17, r.habitatCell) % (PARK_SIZE * PARK_SIZE);
          if (walkable(this.grid[cand]!)) {
            goal = cand;
            break;
          }
        }
        if (startTile >= 0 && goal >= 0) {
          r.route = this.bfs(startTile, goal) ?? [];
        }
      }
      let moving = false;
      if (r.route.length > 0) {
        const next = tileCenter(r.route[0]!);
        const dx = next.x - r.x;
        const dz = next.z - r.z;
        const d = Math.hypot(dx, dz);
        const step = dt * 1.85;
        if (d <= step) {
          r.x = next.x;
          r.z = next.z;
          r.route.shift();
          moving = d > 0.001;
        } else if (d > 0.001) {
          r.x += (dx / d) * step;
          r.z += (dz / d) * step;
          r.heading = Math.atan2(dx, dz);
          moving = true;
        }
      }
      r.walkPhase += dt * (moving ? 7.6 : 2.1);
      animateStaffRig(r.rig, r.walkPhase, moving, moving ? "walk" : "idle");
      r.group.position.set(r.x, WALK_Y, r.z);
      r.group.rotation.y = r.heading;
      r.group.rotation.z = 0;
      r.sign.position.set(r.x, WALK_Y + 2.15, r.z);
      r.sign.scale.set(0.85, 0.85 / SIGN_ASPECT, 1);
    }
    for (const act of this.acts) {
      const tempo = 0.88 + ((Math.abs(Math.round(act.phase * 100)) % 27) / 100);
      const beat = t * (act.isArtist ? 4.8 : 4.2) * tempo + act.phase;
      const bounce = Math.abs(Math.sin(beat)) * (act.isArtist ? 0.065 : 0.16);
      if (act.isArtist) {
        // Straßenkünstler: sanftes Mitwippen, echte Kaskaden-Jonglage mit synchronen Händen.
        act.body.position.y = WALK_Y + bounce;
        act.body.rotation.y = Math.sin(beat * 0.45) * 0.28;
        act.body.rotation.z = Math.sin(beat * 0.5) * 0.05;
        const juggleT = t * 5.4 + act.phase;
        if (act.arm) act.arm.rotation.x = -0.35 + Math.sin(juggleT) * 0.42;
        if (act.leftArm) act.leftArm.rotation.x = -0.35 + Math.sin(juggleT + Math.PI) * 0.42;
        act.balls.forEach((mesh, k) => {
          const a = juggleT + k * ((Math.PI * 2) / 3);
          // Echte Achter-Kaskade vor dem Körper
          const x = Math.sin(a) * 0.34;
          const y = 1.38 + Math.abs(Math.cos(a * 0.5)) * 0.62 + bounce;
          const z = 0.36 + Math.sin(a * 2) * 0.07;
          mesh.position.set(x, y, z);
        });
      } else {
        // Maskottchen: fröhliches Hüpfen, lebhaftes Winken mit beiden Armen, Schunkeln & kleiner Jubel-Dreh.
        act.body.position.y = WALK_Y + bounce;
        act.body.rotation.z = Math.sin(beat * 0.5) * 0.09;
        const spinCycle = (t * 0.22 + act.phase) % 1;
        const flourish = spinCycle > 0.84 ? Math.sin(((spinCycle - 0.84) / 0.16) * Math.PI) * Math.PI * 2 : 0;
        act.group.rotation.y = act.baseHeading + Math.sin(beat * 0.5) * 0.28 + flourish;
        if (act.arm) act.arm.rotation.z = -0.25 + Math.sin(beat * 1.8) * 0.68;
        if (act.leftArm) act.leftArm.rotation.z = 0.15 + Math.sin(beat * 1.2 + 1.1) * 0.42;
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
        const bounce = Math.max(0, act.body.position.y - WALK_Y);
        const height = (act.isArtist ? 2.38 : 2.32) + bounce;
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
      : Math.min(1.4, Math.max(0.34, worldPerPx * 17));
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
    const cadence = 7.4 + ((j.lane * 1.37) % 1.6);
    const phase = j.lane * 2.13;
    j.walkPhase += dt * (moving ? cadence : sweeping ? 6.5 : 2.0);
    animateStaffRig(j.rig, j.walkPhase, moving, moving ? "walk" : sweeping ? "sweep" : "idle");
    const idleLook = !moving && !sweeping ? Math.sin(t * 0.95 + phase) * 0.45 : 0;
    j.group.position.set(j.x, 0, j.z);
    j.group.rotation.order = "YXZ";
    j.group.rotation.set(0, sweeping ? j.heading + Math.sin(t * 6.5 + phase) * 0.24 : j.heading + idleLook, 0);
    if (sweeping) {
      const swing = Math.sin(t * (8.4 + (j.lane % 3) * 0.7) + phase);
      j.broom.position.set(0.42, 0.55, 0.18 + swing * 0.18);
      j.broom.rotation.set(-1.05 + swing * 0.44, 0.15, -0.25 + swing * 0.38);
    } else {
      const carrySwing = moving ? Math.sin(t * cadence + phase) * 0.14 : Math.sin(t * 1.4 + phase) * 0.03;
      j.broom.position.set(0.4, 0.62, 0.12);
      j.broom.rotation.set(-0.45 + carrySwing, 0.1, -0.35);
    }
  }

  /** Test/debug: world positions of the janitors. */
  janitorSpots(): { x: number; z: number; sweeping: boolean; name: string }[] {
    return this.janitors.map((j) => ({ x: j.x, z: j.z, sweeping: j.target >= 0 && j.route.length === 0 && j.sweep > 0, name: j.name }));
  }

  /** World positions of the entertainers (tests). */
  actSpots(): { x: number; z: number; kids: number; name: string; kind: string }[] {
    return this.acts.map((act) => ({ x: act.group.position.x, z: act.group.position.z, kids: act.group.children.length, name: act.name, kind: act.isArtist ? "artist" : "mascot" }));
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
