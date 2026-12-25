import * as THREE from "three";
import { PARK_SIZE, PARK_TILE, walkable, type Walker } from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl } from "./models.ts";
import { animateStaffRig, buildArticulatedPoliceRig, type ArticulatedStaffRig } from "./staffFigure.ts";

const HALF = (PARK_SIZE * PARK_TILE) / 2;
const WALK_Y = 0.08;

const walkerTile = (w: Walker): number => {
  const tx = Math.max(0, Math.min(PARK_SIZE - 1, Math.floor(w.x)));
  const ty = Math.max(0, Math.min(PARK_SIZE - 1, Math.floor(w.y)));
  return ty * PARK_SIZE + tx;
};
const tileCenter = (tile: number): { x: number; z: number } => ({
  x: ((tile % PARK_SIZE) + 0.5) * PARK_TILE - HALF,
  z: (Math.floor(tile / PARK_SIZE) + 0.5) * PARK_TILE - HALF,
});

interface FighterRig {
  walkerId: number;
  root: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  angleOffset: number;
  phase: number;
}

export interface ParkBrawlInfo {
  id: number;
  x: number;
  z: number;
  participantIds: number[];
  policeDispatched: boolean;
  policeArrived: boolean;
}

interface ActiveBrawl {
  id: number;
  tile: number;
  x: number;
  z: number;
  age: number;
  group: THREE.Group;
  fighters: FighterRig[];
  dust: THREE.Mesh[];
  stars: THREE.Mesh[];
  badge: THREE.Sprite;
  policeDispatched: boolean;
  policeArrived: boolean;
  policeGroup: THREE.Group | null;
  policeRig: ArticulatedStaffRig | null;
  policeRoute: { x: number; z: number }[];
  policeStep: number;
  policeProgress: number;
  resolveTimer: number;
}

const FIGHTER_SHIRTS = [0xd45a3c, 0x2f7d9a, 0xe2a03a, 0x8a52a8, 0x3d8a4a];

function makeBrawlBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 144;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 144);
  // Parkschild alert badge: dark park green rim, cream inner frame, signal-red core
  g.fillStyle = "#16261f";
  g.beginPath();
  g.roundRect(10, 14, 236, 116, 26);
  g.fill();
  g.strokeStyle = "#f4e8cf";
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(18, 22, 220, 100, 20);
  g.stroke();
  g.fillStyle = "#c9382d";
  g.beginPath();
  g.roundRect(26, 30, 204, 84, 14);
  g.fill();
  g.fillStyle = "#f7f0df";
  g.font = "bold 42px 'Barlow Semi Condensed', 'Trebuchet MS', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("STREIT!", 128, 73);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildFighterRig(walkerId: number, shirtColor: number, mat: THREE.Material, angleOffset: number, phase: number): FighterRig {
  const skin = 0xe9cfa6;
  const trousers = 0x2d3a4c;
  const root = new THREE.Group();
  const body = new THREE.Group();

  // Legs + torso + expressive head
  const torso = new THREE.Mesh(compose([
    box(-0.11, 0.05, 0.03, 0.15, 0.1, 0.26, 0x2c2420),
    box(0.11, 0.05, 0.03, 0.15, 0.1, 0.26, 0x2c2420),
    cyl(-0.11, 0.34, 0, 0.088, 0.52, trousers),
    cyl(0.11, 0.34, 0, 0.088, 0.52, trousers),
    box(0, 0.62, 0, 0.38, 0.15, 0.22, trousers),
    box(0, 0.94, 0, 0.42, 0.4, 0.24, shirtColor),
    ball(0, 1.32, 0, 0.175, skin),
    ball(0, 1.4, -0.02, 0.17, 0x4a3426, 0.11),
    // Furrowed angry brows & eyes
    box(-0.06, 1.37, 0.165, 0.06, 0.018, 0.02, 0x221a16, { rz: -0.28 }),
    box(0.06, 1.37, 0.165, 0.06, 0.018, 0.02, 0x221a16, { rz: 0.28 }),
    ball(-0.055, 1.33, 0.165, 0.02, 0x221a16),
    ball(0.055, 1.33, 0.165, 0.02, 0x221a16),
  ]), mat);
  body.add(torso);

  // Independent left & right arm pivots for real swinging punches
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26, 1.1, 0.02);
    const armMesh = new THREE.Mesh(compose([
      cyl(0, -0.18, 0, 0.062, 0.36, shirtColor),
      ball(0, -0.38, 0.02, 0.072, skin),
    ]), mat);
    pivot.add(armMesh);
    body.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  root.add(body);
  root.scale.setScalar(1.06);
  return { walkerId, root, body, leftArm, rightArm, angleOffset, phase };
}

function bfsParkPath(grid: Uint8Array, startTile: number, goalTile: number): number[] {
  if (startTile < 0 || goalTile < 0) return [];
  if (startTile === goalTile) return [goalTile];
  const prev = new Int32Array(PARK_SIZE * PARK_SIZE).fill(-2);
  prev[startTile] = -1;
  const queue = [startTile];
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head]!;
    if (at === goalTile) break;
    const x = at % PARK_SIZE;
    const y = Math.floor(at / PARK_SIZE);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
      const next = ny * PARK_SIZE + nx;
      if (prev[next] !== -2 || !(walkable(grid[next]!) || next === goalTile)) continue;
      prev[next] = at;
      queue.push(next);
    }
  }
  if (prev[goalTile] === -2) return [startTile, goalTile];
  const route: number[] = [];
  for (let at = goalTile; at >= 0; at = prev[at]!) route.push(at);
  return route.reverse();
}

/**
 * 0.167: Rare park visitor brawls with real 3D fighting animations (punching, dodging, staggering,
 * lunging), stylized comic dust clouds, orbiting golden action stars, Parkschild alert badge,
 * bystander reactions, and dispatched 3D city police officer.
 */
export class ParkBrawlLayer {
  private fightHidden = new Set<number>();
  private fightHiddenPolice = new Set<number>();

  /** 0.182: Hide other street brawls (fighters, dust, badges) near the First-Person fight; radius 0 restores them. */
  hideNearFight(camX: number, camZ: number, cx: number, cz: number, radius: number): void {
    const r2 = radius * radius;
    for (const b of this.brawls) {
      const x = b.group.position.x;
      const z = b.group.position.z;
      const near = radius > 0 && ((x - camX) * (x - camX) + (z - camZ) * (z - camZ) < r2 || (x - cx) * (x - cx) + (z - cz) * (z - cz) < r2);
      const pg = b.policeGroup;
      const policeNear = !!pg && radius > 0 && ((pg.position.x - camX) ** 2 + (pg.position.z - camZ) ** 2 < r2 || (pg.position.x - cx) ** 2 + (pg.position.z - cz) ** 2 < r2);
      if (near) {
        b.group.visible = false;
        this.fightHidden.add(b.id);
      } else if (this.fightHidden.has(b.id)) {
        b.group.visible = b.id !== this.hiddenBrawlId;
        this.fightHidden.delete(b.id);
      }
      if (pg) {
        if (policeNear) {
          pg.visible = false;
          this.fightHiddenPolice.add(b.id);
        } else if (this.fightHiddenPolice.has(b.id)) {
          pg.visible = true;
          this.fightHiddenPolice.delete(b.id);
        }
      }
    }
  }

  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 });
  private readonly dustMat = new THREE.MeshBasicMaterial({ color: 0xf4ead2, transparent: true, opacity: 0.58, depthWrite: false });
  private readonly starMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
  private readonly badgeMat = new THREE.SpriteMaterial({ map: makeBrawlBadgeTexture(), transparent: true, depthTest: false, depthWrite: false });

  private brawls: ActiveBrawl[] = [];
  private hiddenBrawlId: number | null = null;
  private brawlingIds = new Set<number>();
  private nextId = 1;
  private time = 0;
  private spontaneousTimer = 190;
  private readonly projVec = new THREE.Vector3();

  setHiddenBrawl(brawlId: number | null): void {
    this.hiddenBrawlId = brawlId;
    for (const b of this.brawls) {
      if (b.id === this.hiddenBrawlId) continue;
      b.group.visible = b.id !== brawlId;
    }
  }

  getBrawl(brawlId: number): ParkBrawlInfo | null {
    const b = this.brawls.find((entry) => entry.id === brawlId);
    if (!b) return null;
    return {
      id: b.id,
      x: b.x,
      z: b.z,
      participantIds: b.fighters.map((f) => f.walkerId),
      policeDispatched: b.policeDispatched,
      policeArrived: b.policeArrived,
    };
  }

  isBrawling(walkerId: number): boolean {
    return this.brawlingIds.has(walkerId);
  }

  activePoliceCallCount(): number {
    let n = 0;
    for (const b of this.brawls) if (b.policeDispatched) n += 1;
    return n;
  }

  brawlForGuest(walkerId: number): ParkBrawlInfo | null {
    for (const b of this.brawls) {
      if (b.fighters.some((f) => f.walkerId === walkerId)) {
        return {
          id: b.id,
          x: b.x,
          z: b.z,
          participantIds: b.fighters.map((f) => f.walkerId),
          policeDispatched: b.policeDispatched,
          policeArrived: b.policeArrived,
        };
      }
    }
    return null;
  }

  /** Trigger a brawl immediately (for "Streit testen" button), spawning temporary visitors if < 2 are in the park. */
  triggerTestBrawl(
    walkers: Walker[],
    grid: Uint8Array,
    entrance: number,
    spawnExtra?: (tile: number, count: number) => Walker[],
  ): ParkBrawlInfo | null {
    // Pick a good walkable path tile near existing visitors or near the entrance
    const candidates = walkers.filter((w) => w.state !== "gone" && w.state !== "ride" && !this.brawlingIds.has(w.id));
    let anchorTile = entrance >= 0 ? entrance : -1;
    let picked: Walker[] = [];

    if (candidates.length >= 2) {
      const lead = candidates[Math.floor(Math.random() * candidates.length)]!;
      anchorTile = walkerTile(lead);
      const center = tileCenter(anchorTile);
      picked = [...candidates]
        .sort((a, b) => {
          const ca = tileCenter(walkerTile(a));
          const cb = tileCenter(walkerTile(b));
          return Math.hypot(ca.x - center.x, ca.z - center.z) - Math.hypot(cb.x - center.x, cb.z - center.z);
        })
        .slice(0, Math.min(4, candidates.length));
    } else {
      // Find any walkable tile near entrance
      if (anchorTile < 0 || !walkable(grid[anchorTile]!)) {
        for (let i = 0; i < grid.length; i += 1) {
          if (walkable(grid[i]!)) {
            anchorTile = i;
            break;
          }
        }
      }
      if (anchorTile < 0) return null;
      picked = [...candidates];
      if (spawnExtra && picked.length < 2) {
        const extra = spawnExtra(anchorTile, Math.max(2, 3 - picked.length));
        picked.push(...extra);
      }
    }

    if (picked.length === 0 || anchorTile < 0) return null;
    return this.createBrawl(anchorTile, picked);
  }

  private createBrawl(tile: number, participants: Walker[]): ParkBrawlInfo {
    const c = tileCenter(tile);
    const id = this.nextId++;
    const group = new THREE.Group();
    group.position.set(c.x, WALK_Y, c.z);

    const fighters: FighterRig[] = [];
    const count = Math.max(1, Math.min(5, participants.length));
    for (let i = 0; i < count; i += 1) {
      const w = participants[i]!;
      const angle = (i / count) * Math.PI * 2;
      const shirt = FIGHTER_SHIRTS[(w.id + i) % FIGHTER_SHIRTS.length]!;
      const rig = buildFighterRig(w.id, shirt, this.mat, angle, i * 1.35 + id * 0.7);
      group.add(rig.root);
      fighters.push(rig);
      this.brawlingIds.add(w.id);
    }

    // Stylized comic dust cloud (5 churning puffs)
    const dustGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const dust: THREE.Mesh[] = [];
    for (let k = 0; k < 5; k += 1) {
      const m = new THREE.Mesh(dustGeo, this.dustMat);
      group.add(m);
      dust.push(m);
    }

    // Small orbiting golden action stars
    const starGeo = new THREE.OctahedronGeometry(0.14, 0);
    const stars: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k += 1) {
      const st = new THREE.Mesh(starGeo, this.starMat);
      group.add(st);
      stars.push(st);
    }

    // Sharp Parkschild brawl badge
    const badge = new THREE.Sprite(this.badgeMat);
    badge.position.set(0, 2.85, 0);
    badge.scale.set(1.85, 1.05, 1);
    badge.renderOrder = 14;
    group.add(badge);

    this.group.add(group);
    const brawl: ActiveBrawl = {
      id,
      tile,
      x: c.x,
      z: c.z,
      age: 0,
      group,
      fighters,
      dust,
      stars,
      badge,
      policeDispatched: false,
      policeArrived: false,
      policeGroup: null,
      policeRig: null,
      policeRoute: [],
      policeStep: 0,
      policeProgress: 0,
      resolveTimer: 0,
    };
    this.brawls.push(brawl);

    return {
      id,
      x: c.x,
      z: c.z,
      participantIds: fighters.map((f) => f.walkerId),
      policeDispatched: false,
      policeArrived: false,
    };
  }

  /** "Schlichten": immediately calm a brawl and restore participants' mood. */
  calmBrawl(brawlId: number, walkers: Walker[]): boolean {
    const idx = this.brawls.findIndex((b) => b.id === brawlId);
    if (idx < 0) return false;
    const b = this.brawls.splice(idx, 1)[0]!;
    for (const f of b.fighters) {
      this.brawlingIds.delete(f.walkerId);
      const w = walkers.find((entry) => entry.id === f.walkerId);
      if (w) w.happy = Math.min(100, w.happy + 18);
    }
    if (b.policeGroup) this.group.remove(b.policeGroup);
    this.group.remove(b.group);
    return true;
  }

  /** "Polizei rufen": dispatch a 3D city police officer from the park entrance to break up the brawl. */
  dispatchPolice(brawlId: number, grid: Uint8Array, entrance: number): boolean {
    const b = this.brawls.find((entry) => entry.id === brawlId);
    if (!b || b.policeDispatched) return false;
    const startTile = entrance >= 0 ? entrance : b.tile;
    const tiles = bfsParkPath(grid, startTile, b.tile);
    const route = tiles.length > 0 ? tiles.map(tileCenter) : [tileCenter(startTile), { x: b.x, z: b.z }];

    const policeRig = buildArticulatedPoliceRig(this.mat);
    const policeGroup = policeRig.root;
    policeGroup.position.set(route[0]!.x, WALK_Y, route[0]!.z);
    this.group.add(policeGroup);

    b.policeDispatched = true;
    b.policeGroup = policeGroup;
    b.policeRig = policeRig;
    b.policeRoute = route;
    b.policeStep = 0;
    b.policeProgress = 0;
    b.resolveTimer = 2.4;
    return true;
  }

  /** Click/tap hit test on brawl fighters or the floating Parkschild "STREIT!" badge. */
  pickBrawl(camera: THREE.Camera, canvas: HTMLCanvasElement, clientX: number, clientY: number): ParkBrawlInfo | null {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    for (const b of this.brawls) {
      // Check badge & brawl center
      for (const yOff of [1.0, 2.85]) {
        this.projVec.set(b.x, WALK_Y + yOff, b.z).project(camera);
        if (this.projVec.z < -1 || this.projVec.z > 1) continue;
        const px = (this.projVec.x * 0.5 + 0.5) * rect.width;
        const py = (-this.projVec.y * 0.5 + 0.5) * rect.height;
        if (Math.hypot(px - sx, py - sy) < 42) {
          return {
            id: b.id,
            x: b.x,
            z: b.z,
            participantIds: b.fighters.map((f) => f.walkerId),
            policeDispatched: b.policeDispatched,
            policeArrived: b.policeArrived,
          };
        }
      }
    }
    return null;
  }

  update(dt: number, walkers: Walker[], grid: Uint8Array, entrance: number): void {
    this.time += dt;
    const t = this.time;

    // Very rare spontaneous brawl (~every 4–6 minutes when >= 6 visitors are strolling)
    this.spontaneousTimer -= dt;
    if (this.spontaneousTimer <= 0 && this.brawls.length === 0) {
      this.spontaneousTimer = 240 + Math.random() * 120;
      const strolling = walkers.filter((w) => w.state !== "gone" && w.state !== "ride");
      if (strolling.length >= 6 && Math.random() < 0.35) {
        this.triggerTestBrawl(walkers, grid, entrance);
      }
    }

    for (let bi = this.brawls.length - 1; bi >= 0; bi -= 1) {
      const b = this.brawls[bi]!;
      b.age += dt;

      // Animate fighters: alternating punch swings, ducks/dodges, staggers & lunges!
      const count = b.fighters.length;
      for (let i = 0; i < count; i += 1) {
        const f = b.fighters[i]!;
        const p = t * 7.2 + f.phase;
        const orbit = f.angleOffset + Math.sin(t * 1.4 + f.phase) * 0.28;
        const lunge = Math.max(0, Math.sin(p)) * 0.24;
        const recoil = Math.max(0, -Math.sin(p)) * 0.14;
        const radius = count === 1 ? 0.18 : 0.68 - lunge + recoil;

        f.root.position.set(Math.cos(orbit) * radius, 0, Math.sin(orbit) * radius);
        // Face inward toward the center/opponent
        f.root.rotation.y = Math.atan2(-Math.cos(orbit), -Math.sin(orbit)) + Math.sin(p * 0.5) * 0.18;

        // Duck/dodge + stagger wobble
        const duck = Math.max(0, Math.sin(p + 1.8)) * 0.18;
        f.body.position.y = -duck + Math.abs(Math.sin(p * 1.3)) * 0.05;
        f.body.rotation.x = lunge * 1.2 - recoil * 1.4;
        f.body.rotation.z = Math.sin(p * 0.9) * 0.16;

        // Alternating wind-up and fast forward punches!
        f.rightArm.rotation.x = -0.35 - Math.sin(p) * 1.55;
        f.rightArm.rotation.z = -0.18 - Math.max(0, Math.sin(p)) * 0.28;
        f.leftArm.rotation.x = -0.35 - Math.sin(p + Math.PI) * 1.55;
        f.leftArm.rotation.z = 0.18 + Math.max(0, Math.sin(p + Math.PI)) * 0.28;
      }

      // Stylized churning comic dust cloud
      for (let k = 0; k < b.dust.length; k += 1) {
        const dMesh = b.dust[k]!;
        const a = t * 3.8 + (k / b.dust.length) * Math.PI * 2;
        const r = 0.35 + Math.sin(t * 5.2 + k * 1.7) * 0.28;
        const h = 0.35 + Math.abs(Math.sin(t * 4.4 + k * 1.3)) * 0.65;
        dMesh.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
        dMesh.rotation.set(t * 2.2 + k, t * 1.7, 0);
        const sc = 0.68 + Math.sin(t * 6.5 + k * 2.1) * 0.28;
        dMesh.scale.setScalar(sc);
      }

      // Orbiting golden action stars above the scuffle
      for (let k = 0; k < b.stars.length; k += 1) {
        const st = b.stars[k]!;
        const a = t * 4.6 + (k / b.stars.length) * Math.PI * 2;
        st.position.set(Math.cos(a) * 0.72, 1.9 + Math.sin(t * 6 + k * 1.5) * 0.22, Math.sin(a) * 0.72);
        st.rotation.set(t * 5, t * 4, k);
      }

      // Floating badge pulse
      b.badge.position.y = 2.85 + Math.sin(t * 4.4 + b.id) * 0.14;

      // Nearby passersby react (slow down / keep distance)
      for (const w of walkers) {
        if (w.state === "gone" || w.state === "ride" || this.brawlingIds.has(w.id)) continue;
        const wc = tileCenter(walkerTile(w));
        if (Math.hypot(wc.x - b.x, wc.z - b.z) < 4.5) {
          w.happy = Math.max(5, w.happy - dt * 1.2);
        }
      }

      // Step dispatched 3D City Police Officer
      if (b.policeDispatched && b.policeGroup) {
        if (!b.policeArrived) {
          const speed = 3.8; // brisk sprint along park path
          b.policeProgress += dt * speed;
          while (b.policeProgress >= 1 && b.policeStep < b.policeRoute.length - 1) {
            b.policeProgress -= 1;
            b.policeStep += 1;
          }
          const pa = b.policeRoute[Math.min(b.policeStep, b.policeRoute.length - 1)]!;
          const pb = b.policeRoute[Math.min(b.policeStep + 1, b.policeRoute.length - 1)]!;
          const u = Math.min(1, b.policeProgress);
          const px = pa.x + (pb.x - pa.x) * u;
          const pz = pa.z + (pb.z - pa.z) * u;
          b.policeGroup.position.set(px, WALK_Y, pz);
          if (b.policeRig) animateStaffRig(b.policeRig, t * 11.5 + b.id, true, "walk");
          if (Math.hypot(pb.x - pa.x, pb.z - pa.z) > 0.01) {
            b.policeGroup.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z);
          }
          if (b.policeStep >= b.policeRoute.length - 1) {
            b.policeArrived = true;
            b.policeGroup.position.set(b.x + 1.2, WALK_Y, b.z + 0.8);
            b.policeGroup.rotation.y = Math.atan2(-1.2, -0.8);
          }
        } else {
          if (b.policeRig) animateStaffRig(b.policeRig, t * 4.5 + b.id, false, "alert");
          b.policeGroup.rotation.z = 0;
          b.resolveTimer -= dt;
          if (b.resolveTimer <= 0) {
            this.calmBrawl(b.id, walkers);
          }
        }
      }
    }
  }

  dispose(): void {
    this.mat.dispose();
    this.dustMat.dispose();
    this.starMat.dispose();
    this.badgeMat.map?.dispose();
    this.badgeMat.dispose();
  }
}
