import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { plainFigureGeometry } from "./staffFigure.ts";
import { externalPeopleReady, externalRoleGeometry, type RoleLookKey } from "./externalModels.ts";
import {
  LUMBER_SAWMILL,
  ServiceKind,
  Zone,
  cellCoords,
  cellIndex,
  cellToWorld,
  cityGroundY,
  inBounds,
  isBeach,
  isWater,
  vegetationRoll,
  type CityState,
} from "../../../shared/src/index.ts";

interface WorkTree {
  x: number;
  y: number;
  z: number;
  fallAngle: number;
  scale: number;
  /** Cycle time offset so trees near the same hut fall at staggered times. */
  phase: number;
}

interface LumberWorker {
  hutX: number;
  hutY: number;
  hutZ: number;
  role: "feller" | "chopper" | "sawyer";
  tree?: WorkTree;
  shirt: number;
  phase: number;
  sawX: number;
  sawY: number;
  sawZ: number;
}

interface SawSpin {
  x: number;
  y: number;
  z: number;
}

const MAX_WORKERS = 64;
const MAX_TREES = 96;
const MAX_CHIPS = 128;
const MAX_SAWS = 24;

const SHIRT_COLORS = [0xc83e2b, 0x356b43, 0xd48b2c, 0xa8362a, 0x3c5f78];
const DUMMY = new THREE.Object3D();
const COLOR = new THREE.Color();

// Full cycle for a feller: walk out (3.2s) -> chop tree (4.4s) -> tree falls (1.1s) -> carry log back (3.4s) -> drop & rest (1.4s) = 13.5s
const CYCLE_LEN = 13.5;
const T_WALK_OUT = 3.2;
const T_CHOP_END = 7.6;
const T_FALL_END = 8.7;
const T_CARRY_END = 12.1;

function hash(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function createPineGeometry(): THREE.BufferGeometry {
  // Single-color vertex-colored pine pivoted at y = 0 so tilting rotates from the base!
  const parts: { geo: THREE.BufferGeometry; color: number }[] = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.22, 1.3, 6);
  trunk.translate(0, 0.65, 0);
  parts.push({ geo: trunk, color: 0x765436 });

  const c1 = new THREE.ConeGeometry(1.05, 1.9, 7);
  c1.translate(0, 1.95, 0);
  parts.push({ geo: c1, color: 0x4d7e42 });

  const c2 = new THREE.ConeGeometry(0.78, 1.65, 7);
  c2.translate(0, 2.95, 0);
  parts.push({ geo: c2, color: 0x5c904e });

  const c3 = new THREE.ConeGeometry(0.46, 1.2, 7);
  c3.translate(0, 3.8, 0);
  parts.push({ geo: c3, color: 0x6ba059 });

  return mergeColored(parts);
}

function createStumpGeometry(): THREE.BufferGeometry {
  const bark = new THREE.CylinderGeometry(0.24, 0.3, 0.42, 7);
  bark.translate(0, 0.21, 0);
  const top = new THREE.CylinderGeometry(0.22, 0.22, 0.04, 7);
  top.translate(0, 0.43, 0);
  return mergeColored([
    { geo: bark, color: 0x6d4b2d },
    { geo: top, color: 0xe2c794 },
  ]);
}

function createAxeGeometry(): THREE.BufferGeometry {
  // Pivoted at the worker's hand (y = 0), extending forward/up along +Y
  const handle = new THREE.BoxGeometry(0.06, 0.68, 0.06);
  handle.translate(0, 0.34, 0);
  const blade = new THREE.BoxGeometry(0.08, 0.22, 0.28);
  blade.translate(0, 0.62, 0.1);
  return mergeColored([
    { geo: handle, color: 0x8f6239 },
    { geo: blade, color: 0xcbd4da },
  ]);
}

function mergeColored(parts: { geo: THREE.BufferGeometry; color: number }[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexed = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    totalVerts += g.attributes.position.count;
    return { g, color: new THREE.Color(p.color) };
  });
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  let off = 0;
  for (const { g, color } of nonIndexed) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    const count = p.count;
    for (let i = 0; i < count; i += 1) {
      pos[(off + i) * 3] = p.getX(i);
      pos[(off + i) * 3 + 1] = p.getY(i);
      pos[(off + i) * 3 + 2] = p.getZ(i);
      norm[(off + i) * 3] = n ? n.getX(i) : 0;
      norm[(off + i) * 3 + 1] = n ? n.getY(i) : 1;
      norm[(off + i) * 3 + 2] = n ? n.getZ(i) : 0;
      col[(off + i) * 3] = color.r;
      col[(off + i) * 3 + 1] = color.g;
      col[(off + i) * 3 + 2] = color.b;
    }
    off += count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(norm, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return out;
}

/**
 * 0.144: Instanced 3D lumberjacks around every Holzfällerhütte.
 * Workers walk to nearby trees, swing axes with flying wood chips, fell trees into stumps
 * that regrow as saplings, carry logs back to the hut, split firewood at the chopping block,
 * and run the spinning saw blade when a Sägewerk is built.
 */
export class LumberLayer {
  readonly group = new THREE.Group();
  private workers: LumberWorker[] = [];
  private saws: SawSpin[] = [];
  private stamp = "";

  private readonly fallbackFigure: THREE.InstancedMesh;
  private readonly extMeshes = new Map<string, THREE.InstancedMesh>();
  private extReady = false;
  private readonly axe: THREE.InstancedMesh;
  private readonly carryLog: THREE.InstancedMesh;
  private readonly workTrees: THREE.InstancedMesh;
  private readonly stumps: THREE.InstancedMesh;
  private readonly chips: THREE.InstancedMesh;
  private readonly sawBlades: THREE.InstancedMesh;

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.04 });
    const vcolMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.04 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xd8e0e6, roughness: 0.35, metalness: 0.65 });

    const make = (geo: THREE.BufferGeometry, material: THREE.Material, cap: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, material, cap);
      m.count = 0;
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };

    const fallbackGeo = plainFigureGeometry(0xc83e2b, 0x35404d, { top: "plaid", accent: 0x3a1a16, hat: "cap", hatColor: 0x2a332e });
    this.fallbackFigure = make(fallbackGeo, vcolMat, MAX_WORKERS);
    this.axe = make(createAxeGeometry(), vcolMat, MAX_WORKERS);
    this.carryLog = make(new THREE.CylinderGeometry(0.13, 0.14, 1.35, 6), mat, MAX_WORKERS);
    this.workTrees = make(createPineGeometry(), vcolMat, MAX_TREES);
    this.stumps = make(createStumpGeometry(), vcolMat, MAX_TREES);
    this.chips = make(new THREE.BoxGeometry(0.11, 0.06, 0.07), mat, MAX_CHIPS);
    this.sawBlades = make(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 12), metalMat, MAX_SAWS);

    scene.add(this.group);
    this.refreshExternalModels();
  }

  refreshExternalModels(): void {
    if (this.extReady || !externalPeopleReady()) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.65, metalness: 0.04 });
    const roleKeys: readonly RoleLookKey[] = ["lumber0", "lumber1", "lumber2"];
    const poses = ["idle0", "walk0", "walk1", "walk2", "walk3", "walk4", "walk5", "work0", "work1", "work2", "work3"] as const;
    let built = 0;
    for (const rk of roleKeys) {
      for (const pose of poses) {
        const geo = externalRoleGeometry(rk, pose);
        if (!geo) continue;
        const m = new THREE.InstancedMesh(geo, mat, MAX_WORKERS);
        m.count = 0;
        m.frustumCulled = false;
        this.extMeshes.set(`${rk}:${pose}`, m);
        this.group.add(m);
        built += 1;
      }
    }
    if (built > 0) {
      this.extReady = true;
      this.fallbackFigure.count = 0;
      this.fallbackFigure.visible = false;
    }
  }

  /** Rebuild worker & work-tree assignments whenever lumber huts change. */
  sync(city: CityState): void {
    const huts: { index: number; skills: number }[] = [];
    for (let i = 0; i < city.zones.length; i += 1) {
      if (city.zones[i] === Zone.Lumber && city.levels[i] > 0) {
        huts.push({ index: i, skills: city.skills[i] });
      }
    }
    const nextStamp = huts.map((h) => `${h.index}:${h.skills}`).join(",");
    if (nextStamp === this.stamp) return;
    this.stamp = nextStamp;

    this.workers = [];
    this.saws = [];
    if (huts.length === 0) {
      this.clearCounts();
      return;
    }

    const seed = city.gen?.seed ?? 1;
    const forest = city.gen?.forest ?? 50;

    for (const hut of huts) {
      const { x, y } = cellCoords(city, hut.index);
      const world = cellToWorld(city, x, y);
      const hutY = cityGroundY(city, world.x, world.z);
      const hasSawmill = (hut.skills & LUMBER_SAWMILL) !== 0;

      // Pick up to 2 nearby land cells for felling trees (prefer forested empty land, fallback to hut edge).
      const candidates: { wx: number; wz: number; score: number }[] = [];
      for (let dy = -3; dy <= 3; dy += 1) {
        for (let dx = -3; dx <= 3; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const dist = Math.hypot(dx, dy);
          if (dist < 1 || dist > 3.2) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (!inBounds(city, nx, ny)) continue;
          const cell = cellIndex(city, nx, ny);
          if (isWater(city, cell) || isBeach(city, cell)) continue;
          if (city.roads[cell] !== 0 || city.zones[cell] !== Zone.None || city.services[cell] !== ServiceKind.None) continue;
          const w = cellToWorld(city, nx, ny);
          const hasTree = vegetationRoll(nx, ny, seed) < forest * 0.72;
          candidates.push({ wx: w.x, wz: w.z, score: (hasTree ? 10 : 0) - dist });
        }
      }
      candidates.sort((a, b) => b.score - a.score);

      const treeSpots: WorkTree[] = [];
      for (let k = 0; k < 2; k += 1) {
        const pick = candidates[k];
        const tx = pick ? pick.wx + ((hash(hut.index * 13 + k) % 5) - 2) * 0.6 : world.x + (k === 0 ? -4.2 : 4.2);
        const tz = pick ? pick.wz + ((hash(hut.index * 29 + k) % 5) - 2) * 0.6 : world.z - 3.6;
        treeSpots.push({
          x: tx,
          y: cityGroundY(city, tx, tz),
          z: tz,
          fallAngle: ((hash(hut.index * 7 + k) % 360) * Math.PI) / 180,
          scale: 0.92 + (hash(hut.index + k * 17) % 25) * 0.01,
          phase: ((hash(hut.index * 31 + k * 11) % 100) / 100) * CYCLE_LEN,
        });
      }

      // Worker 0: Tree Feller (walks to tree 0, chops, fells, carries log back)
      if (this.workers.length < MAX_WORKERS) {
        this.workers.push({
          hutX: world.x - 1.6,
          hutY,
          hutZ: world.z + 2.4,
          role: "feller",
          tree: treeSpots[0],
          shirt: SHIRT_COLORS[hash(hut.index) % SHIRT_COLORS.length],
          phase: treeSpots[0].phase,
          sawX: world.x + 2.2,
          sawY: hutY,
          sawZ: world.z - 0.9,
        });
      }

      // Worker 1: Yard Chopper at Hackklotz (always visibly chopping firewood!)
      if (this.workers.length < MAX_WORKERS) {
        this.workers.push({
          hutX: world.x + 0.8,
          hutY,
          hutZ: world.z + 2.2,
          role: "chopper",
          shirt: SHIRT_COLORS[hash(hut.index + 3) % SHIRT_COLORS.length],
          phase: (hash(hut.index * 5) % 100) * 0.06,
          sawX: world.x + 2.2,
          sawY: hutY,
          sawZ: world.z - 0.9,
        });
      }

      // Worker 2: Second feller OR sawmill operator when upgraded
      if (this.workers.length < MAX_WORKERS) {
        if (hasSawmill) {
          this.workers.push({
            hutX: world.x + 1.15,
            hutY,
            hutZ: world.z - 0.7,
            role: "sawyer",
            tree: treeSpots[1],
            shirt: SHIRT_COLORS[hash(hut.index + 7) % SHIRT_COLORS.length],
            phase: treeSpots[1].phase,
            sawX: world.x + 2.2,
            sawY: hutY,
            sawZ: world.z - 0.9,
          });
          // 0.153: toothed studio circular saw blades are rendered for all lumber mills in BuildingAnimLayer.
        } else {
          this.workers.push({
            hutX: world.x - 1.4,
            hutY,
            hutZ: world.z + 2.2,
            role: "feller",
            tree: treeSpots[1],
            shirt: SHIRT_COLORS[hash(hut.index + 9) % SHIRT_COLORS.length],
            phase: treeSpots[1].phase,
            sawX: world.x + 2.2,
            sawY: hutY,
            sawZ: world.z - 0.9,
          });
        }
      }
    }
  }

  private clearCounts(): void {
    this.fallbackFigure.count = 0;
    for (const m of this.extMeshes.values()) m.count = 0;
    this.axe.count = 0;
    this.carryLog.count = 0;
    this.workTrees.count = 0;
    this.stumps.count = 0;
    this.chips.count = 0;
    this.sawBlades.count = 0;
  }

  /** Animate workers, swinging axes, falling trees, stumps, regrowing saplings, wood chips & saw blades. */
  paint(time: number): void {
    if (this.workers.length === 0) return;

    const extSlots = new Map<string, number>();
    for (const k of this.extMeshes.keys()) extSlots.set(k, 0);
    const roleKeys: readonly RoleLookKey[] = ["lumber0", "lumber1", "lumber2"];
    let wSlot = 0;
    let axeSlot = 0;
    let logSlot = 0;
    let treeSlot = 0;
    let stumpSlot = 0;
    let chipSlot = 0;

    for (const w of this.workers) {
      if (wSlot >= MAX_WORKERS) break;
      let px = w.hutX;
      let py = w.hutY;
      let pz = w.hutZ;
      let facing = 0;
      let walkAmt = 0;
      let chopPhase = -1; // >= 0 when actively swinging axe
      let carrying = false;
      let chipX = 0;
      let chipY = 0;
      let chipZ = 0;

      if (w.role === "feller" && w.tree) {
        const tree = w.tree;
        const t = (time + w.phase) % CYCLE_LEN;
        const dx = tree.x - w.hutX;
        const dz = tree.z - w.hutZ;
        const dist = Math.hypot(dx, dz) || 1;
        // Stop 1.15 units in front of the trunk
        const stopX = tree.x - (dx / dist) * 1.15;
        const stopZ = tree.z - (dz / dist) * 1.15;

        if (t < T_WALK_OUT) {
          const u = t / T_WALK_OUT;
          px = w.hutX + (stopX - w.hutX) * u;
          pz = w.hutZ + (stopZ - w.hutZ) * u;
          py = w.hutY + (tree.y - w.hutY) * u;
          facing = Math.atan2(dx, dz);
          walkAmt = 1;
          // Tree stands upright waiting
          if (treeSlot < MAX_TREES) {
            this.putTree(treeSlot, tree.x, tree.y, tree.z, tree.scale, 0, tree.fallAngle);
            treeSlot += 1;
          }
        } else if (t < T_CHOP_END) {
          px = stopX;
          pz = stopZ;
          py = tree.y;
          facing = Math.atan2(dx, dz);
          chopPhase = (t - T_WALK_OUT) * 5.6;
          chipX = tree.x - (dx / dist) * 0.25;
          chipY = tree.y + 0.72;
          chipZ = tree.z - (dz / dist) * 0.25;
          // Tree shudders slightly on each axe hit
          const hit = Math.max(0, Math.sin(chopPhase));
          const shudder = hit > 0.85 ? (hit - 0.85) * 0.35 : 0;
          if (treeSlot < MAX_TREES) {
            this.putTree(treeSlot, tree.x, tree.y, tree.z, tree.scale, shudder, tree.fallAngle);
            treeSlot += 1;
          }
        } else if (t < T_FALL_END) {
          px = stopX;
          pz = stopZ;
          py = tree.y;
          facing = Math.atan2(dx, dz);
          const u = (t - T_FALL_END + (T_FALL_END - T_CHOP_END)) / (T_FALL_END - T_CHOP_END);
          // Gravity-accelerated topple (0 -> 84 deg) with tiny bounce at landing
          const ease = u < 0.85 ? Math.pow(u / 0.85, 2.2) : 1 - Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.05;
          const tilt = ease * 1.46;
          const shrink = u > 0.88 ? 1 - ((u - 0.88) / 0.12) * 0.35 : 1;
          if (treeSlot < MAX_TREES) {
            this.putTree(treeSlot, tree.x, tree.y + 0.32, tree.z, tree.scale * shrink, tilt, tree.fallAngle);
            treeSlot += 1;
          }
          if (stumpSlot < MAX_TREES) {
            this.putStump(stumpSlot, tree.x, tree.y, tree.z);
            stumpSlot += 1;
          }
        } else if (t < T_CARRY_END) {
          const u = (t - T_FALL_END) / (T_CARRY_END - T_FALL_END);
          px = stopX + (w.hutX - stopX) * u;
          pz = stopZ + (w.hutZ - stopZ) * u;
          py = tree.y + (w.hutY - tree.y) * u;
          facing = Math.atan2(-dx, -dz);
          walkAmt = 1;
          carrying = true;
          // Stump remains while worker carries log back
          if (stumpSlot < MAX_TREES) {
            this.putStump(stumpSlot, tree.x, tree.y, tree.z);
            stumpSlot += 1;
          }
          // Sapling starts sprouting halfway through carry
          if (u > 0.45 && treeSlot < MAX_TREES) {
            const grow = 0.18 + ((u - 0.45) / 0.55) * 0.35;
            this.putTree(treeSlot, tree.x, tree.y, tree.z, tree.scale * grow, 0, tree.fallAngle);
            treeSlot += 1;
          }
        } else {
          // Rest at hut while sapling finishes regrowing to full tree
          px = w.hutX;
          pz = w.hutZ;
          py = w.hutY;
          facing = Math.atan2(dx, dz);
          const u = (t - T_CARRY_END) / (CYCLE_LEN - T_CARRY_END);
          const grow = 0.53 + u * 0.47;
          if (treeSlot < MAX_TREES) {
            this.putTree(treeSlot, tree.x, tree.y, tree.z, tree.scale * grow, 0, tree.fallAngle);
            treeSlot += 1;
          }
        }
      } else if (w.role === "chopper") {
        // Stands beside the chopping block splitting firewood continuously
        px = w.hutX + 0.72;
        pz = w.hutZ + 0.1;
        py = w.hutY;
        facing = -Math.PI / 2;
        chopPhase = (time + w.phase) * 4.8;
        chipX = w.hutX;
        chipY = w.hutY + 0.96;
        chipZ = w.hutZ;
      } else {
        // Sawmill operator guiding planks next to the spinning saw table
        const sway = Math.sin(time * 2.1 + w.phase) * 0.55;
        px = w.hutX;
        pz = w.hutZ + sway;
        py = w.hutY;
        facing = Math.PI / 2;
        walkAmt = Math.abs(Math.cos(time * 2.1 + w.phase)) * 0.4;
        // Sawdust chips puff from the saw table
        chipX = w.sawX;
        chipY = w.sawY + 1.55;
        chipZ = w.sawZ;
        chopPhase = time * 8;
        // Keep second tree spot alive with a gentle regrowing tree
        if (w.tree && treeSlot < MAX_TREES) {
          this.putTree(treeSlot, w.tree.x, w.tree.y, w.tree.z, w.tree.scale, 0, w.tree.fallAngle);
          treeSlot += 1;
        }
      }

      const bob = walkAmt > 0 ? Math.abs(Math.sin(time * 8.5 + w.phase)) * 0.1 : 0;
      const lean = chopPhase >= 0 && w.role !== "sawyer" ? Math.sin(chopPhase) * 0.18 : 0;

      DUMMY.position.set(px, py + bob * 0.25, pz);
      DUMMY.rotation.order = "YXZ";
      DUMMY.rotation.set(lean, facing, 0);
      DUMMY.scale.setScalar(0.98);
      DUMMY.updateMatrix();
      if (this.extReady) {
        const rk = roleKeys[wSlot % roleKeys.length]!;
        const working = chopPhase >= 0 || w.role === "sawyer";
        const pose = walkAmt > 0.1
          ? `walk${Math.floor(time * 7 + w.phase) % 6}`
          : working ? `work${Math.floor(time * 5 + w.phase) % 4}` : "idle0";
        const key = `${rk}:${pose}`;
        const mesh = this.extMeshes.get(key) ?? this.extMeshes.get(`${rk}:idle0`);
        if (mesh) {
          const slot = extSlots.get(key) ?? 0;
          if (slot < MAX_WORKERS) {
            mesh.setMatrixAt(slot, DUMMY.matrix);
            extSlots.set(key, slot + 1);
          }
        }
      } else {
        this.fallbackFigure.setMatrixAt(wSlot, DUMMY.matrix);
      }

      // Axe (held in right hand, swinging during chopPhase)
      if (!carrying && w.role !== "sawyer" && axeSlot < MAX_WORKERS) {
        const rightX = Math.cos(facing) * 0.26;
        const rightZ = -Math.sin(facing) * 0.26;
        const fwdX = Math.sin(facing) * 0.16;
        const fwdZ = Math.cos(facing) * 0.16;
        const swing = chopPhase >= 0 ? -0.35 + Math.sin(chopPhase) * 1.15 : 0.35;
        DUMMY.position.set(px + rightX + fwdX, py + 0.92 + bob, pz + rightZ + fwdZ);
        DUMMY.rotation.set(swing, facing, 0);
        DUMMY.scale.set(1, 1, 1);
        DUMMY.updateMatrix();
        this.axe.setMatrixAt(axeSlot, DUMMY.matrix);
        axeSlot += 1;
      }

      // Carried log on shoulder
      if (carrying && logSlot < MAX_WORKERS) {
        const rightX = Math.cos(facing) * 0.24;
        const rightZ = -Math.sin(facing) * 0.24;
        DUMMY.position.set(px + rightX, py + 1.16 + bob, pz + rightZ);
        DUMMY.rotation.set(Math.PI / 2, facing, 0);
        DUMMY.scale.set(1, 1, 1);
        DUMMY.updateMatrix();
        this.carryLog.setMatrixAt(logSlot, DUMMY.matrix);
        this.carryLog.setColorAt(logSlot, COLOR.setHex(0x7c5330));
        logSlot += 1;
      }

      // Flying wood chips on axe strikes / sawmill cutting
      if (chopPhase >= 0 && chipSlot + 3 <= MAX_CHIPS) {
        const burst = ((chopPhase / (Math.PI * 2)) % 1 + 1) % 1;
        if (burst < 0.65) {
          const u = burst / 0.65;
          for (let c = 0; c < 3; c += 1) {
            const ang = facing + (c - 1) * 1.15 + Math.PI * 0.5;
            const spread = (0.35 + c * 0.2) * u;
            const arcY = Math.sin(u * Math.PI) * 0.65 - u * u * 0.25;
            DUMMY.position.set(
              chipX + Math.sin(ang) * spread,
              chipY + arcY,
              chipZ + Math.cos(ang) * spread
            );
            DUMMY.rotation.set(u * 5 + c, ang, u * 4);
            const s = (1 - u) * 1.1;
            DUMMY.scale.set(s, s, s);
            DUMMY.updateMatrix();
            this.chips.setMatrixAt(chipSlot, DUMMY.matrix);
            this.chips.setColorAt(chipSlot, COLOR.setHex(c % 2 === 0 ? 0xe6cb97 : 0xcfa96c));
            chipSlot += 1;
          }
        }
      }

      wSlot += 1;
    }

    // Spinning circular saw blades on sawmills
    let sawSlot = 0;
    for (const saw of this.saws) {
      if (sawSlot >= MAX_SAWS) break;
      DUMMY.position.set(saw.x, saw.y, saw.z);
      DUMMY.rotation.set(0, 0, Math.PI / 2);
      DUMMY.rotateY(time * 14);
      DUMMY.scale.set(1, 1, 1);
      DUMMY.updateMatrix();
      this.sawBlades.setMatrixAt(sawSlot, DUMMY.matrix);
      sawSlot += 1;
    }

    if (this.extReady) {
      for (const [k, m] of this.extMeshes) this.finish(m, extSlots.get(k) ?? 0, false);
    } else {
      this.finish(this.fallbackFigure, wSlot, false);
    }
    this.finish(this.axe, axeSlot, false);
    this.finish(this.carryLog, logSlot, true);
    this.finish(this.workTrees, treeSlot, false);
    this.finish(this.stumps, stumpSlot, false);
    this.finish(this.chips, chipSlot, true);
    this.finish(this.sawBlades, sawSlot, false);
  }

  private putTree(slot: number, x: number, y: number, z: number, scale: number, tilt: number, fallAngle: number): void {
    DUMMY.position.set(x, y, z);
    DUMMY.rotation.set(0, fallAngle, 0);
    if (tilt > 0) DUMMY.rotateX(tilt);
    DUMMY.scale.set(scale, scale, scale);
    DUMMY.updateMatrix();
    this.workTrees.setMatrixAt(slot, DUMMY.matrix);
  }

  private putStump(slot: number, x: number, y: number, z: number): void {
    DUMMY.position.set(x, y, z);
    DUMMY.rotation.set(0, 0, 0);
    DUMMY.scale.set(1, 1, 1);
    DUMMY.updateMatrix();
    this.stumps.setMatrixAt(slot, DUMMY.matrix);
  }

  private finish(mesh: THREE.InstancedMesh, count: number, colored: boolean): void {
    mesh.count = count;
    if (count > 0) {
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (colored && mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
    }
  }
}
