/**
 * 3D Player Fishing Mode ("Angeln"):
 * - Reuses the full resident/player character model (buildAvatarRig) standing at the pier,
 *   beach, riverbank, lakeshore or harbour — never a placeholder figure.
 * - Renders fishing rod, curved catenary fishing line, floating red/white bobber,
 *   rising air bubbles + water ripples when a fish approaches, fish shadow, and a leaping 3D fish on catch.
 * - Simple, responsive reel-in mechanic for both touch (iPhone portrait) and PC (Space / click / hold).
 */
import * as THREE from "three";
import {
  biteDelaySec,
  DEFAULT_BAIT_ID,
  rollFishCatch,
  type FishHabitat,
  type FishSpecies,
  type FishingOrigin,
} from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";

export type FishingPhase = "idle" | "casting" | "waiting" | "bubbles" | "bite" | "reeling" | "caught" | "escaped";

export interface FishingSnapshot {
  phase: FishingPhase;
  baitId: string;
  origin: FishingOrigin;
  targetX: number;
  targetZ: number;
  habitat: Exclude<FishHabitat, "any">;
  /** 0..1 reel progress during reeling. */
  reelProgress: number;
  /** 0..1 line tension during reeling. */
  tension: number;
  /** True while the fish is pulling hard (ease off briefly). */
  fishPulling: boolean;
  /** Remaining bite reaction window 0..1. */
  biteWindow: number;
  /** Last caught fish (when phase === "caught"). */
  lastCatch: {
    species: FishSpecies;
    cm: number;
    kg: number;
    coins: number;
    baitId: string;
  } | null;
}

export interface FishingModeCallbacks {
  onState: (snap: FishingSnapshot) => void;
  onCatch: (result: { species: FishSpecies; cm: number; kg: number; coins: number; baitId: string }) => void;
  onExit: () => void;
}

interface BubbleParticle {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  age: number;
  life: number;
  speed: number;
}

interface RippleRing {
  mesh: THREE.Mesh;
  age: number;
  life: number;
}

const LINE_POINTS = 18;
const BUBBLE_COUNT = 12;
const RIPPLE_COUNT = 4;

/** Sent with the figure while fishing, so the friends see the rod. */
export const ANGLER_TAG = "ANGELT";

/** The rod on its turning point at the right hand. */
function rodParts(): THREE.Mesh[] {
  const rodMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
  const gripMat = new THREE.MeshLambertMaterial({ color: 0x2f9c9c });
  const reelMat = new THREE.MeshLambertMaterial({ color: 0xd9d2c5 });
  const blank = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.036, 3.1, 6), rodMat);
  blank.position.set(0, 0.72, 1.38);
  blank.rotation.x = 1.08;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.45, 6), gripMat);
  grip.position.set(0, 0.06, 0.14);
  grip.rotation.x = 1.08;
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8), reelMat);
  reel.position.set(0, 0.14, 0.36);
  reel.rotation.z = Math.PI / 2;
  return [blank, grip, reel];
}

/** Arms and rod of somebody fishing. */
export function holdRod(rig: THREE.Group): THREE.Group {
  const rod = new THREE.Group();
  rod.add(...rodParts());
  rod.position.set(0.32, 1.12, 0.28);
  rig.add(rod);
  return rod;
}

export class FishingMode {
  private readonly root = new THREE.Group();
  readonly group = this.root;
  private rig: THREE.Group | null = null;
  private rodPivot = new THREE.Group();
  private rodTipLocal = new THREE.Vector3(0, 1.55, 2.75);
  private lineGeo: THREE.BufferGeometry;
  private lineMesh: THREE.Line;
  private bobberGroup = new THREE.Group();
  private shadowMesh: THREE.Mesh;
  private fishGroup = new THREE.Group();
  private fishBodyMat: THREE.MeshLambertMaterial;
  private fishFinMat: THREE.MeshLambertMaterial;
  private bubbles: BubbleParticle[] = [];
  private ripples: RippleRing[] = [];

  private scene: THREE.Scene | null = null;
  private cb: FishingModeCallbacks | null = null;

  active = false;
  phase: FishingPhase = "idle";
  private origin: FishingOrigin | null = null;
  private targetX = 0;
  private targetZ = 0;
  private waterY = 0.06;
  private habitat: Exclude<FishHabitat, "any"> = "coast";
  private baitId = DEFAULT_BAIT_ID;
  private totalCatches = 0;

  private phaseTime = 0;
  private waitTarget = 2.4;
  private bubblesDuration = 1.9;
  private biteDuration = 3.2;
  private reelProgress = 0;
  private tension = 0;
  private fishPulling = false;
  private pullTimer = 0;
  private holdingReel = false;
  private pendingCatch: { species: FishSpecies; cm: number; kg: number; coins: number } | null = null;
  private lastCatch: FishingSnapshot["lastCatch"] = null;
  private elapsed = 0;
  private lastEmit = 0;

  // Camera orbit offset (player can gently pan around if desired)
  private camYawOffset = 0.34;
  private readonly tmpTip = new THREE.Vector3();
  private readonly tmpBob = new THREE.Vector3();
  private readonly tmpTarget = new THREE.Vector3();

  constructor() {
    this.root.name = "player-fishing-mode";
    this.root.visible = false;

    this.rodPivot.add(...rodParts());

    // Fishing line
    const pos = new Float32Array(LINE_POINTS * 3);
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfaf6ee, transparent: true, opacity: 0.9 });
    this.lineMesh = new THREE.Line(this.lineGeo, lineMat);
    this.lineMesh.frustumCulled = false;
    this.root.add(this.lineMesh);

    // Floating red-and-white bobber (Schwimmer)
    const bobTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshLambertMaterial({ color: 0xd9482c }),
    );
    const bobBot = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      new THREE.MeshLambertMaterial({ color: 0xfaf6ee }),
    );
    const bobStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6),
      new THREE.MeshLambertMaterial({ color: 0xf5b83a }),
    );
    bobStem.position.y = 0.24;
    this.bobberGroup.add(bobTop, bobBot, bobStem);
    this.root.add(this.bobberGroup);

    // Underwater fish shadow
    this.shadowMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.14, 1.35, 6),
      new THREE.MeshBasicMaterial({ color: 0x163242, transparent: true, opacity: 0.52 }),
    );
    this.shadowMesh.rotation.x = Math.PI / 2;
    this.shadowMesh.scale.set(1, 1, 0.25);
    this.shadowMesh.visible = false;
    this.root.add(this.shadowMesh);

    // Leaping 3D fish on catch
    this.fishBodyMat = new THREE.MeshLambertMaterial({ color: 0x2f9c9c });
    this.fishFinMat = new THREE.MeshLambertMaterial({ color: 0xd9482c });
    // 0.303.47: low-poly fish instead of boxes – faceted body, forked tail, dorsal and side fins.
    this.fishBodyMat.flatShading = true;
    this.fishFinMat.flatShading = true;
    this.fishFinMat.side = THREE.DoubleSide;
    const bodyGeo = new THREE.SphereGeometry(0.5, 8, 5);
    {
      const pos = bodyGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        const z = pos.getZ(i) * 1.5; // nose at +0.75, tail root near -0.62
        const t = z / 0.75;
        const taper = t < 0 ? 1 + t * 0.72 : 1 - t * t * 0.55;
        pos.setXYZ(i, pos.getX(i) * 0.34 * taper, pos.getY(i) * 0.5 * taper, z);
      }
      bodyGeo.computeVertexNormals();
    }
    const body = new THREE.Mesh(bodyGeo, this.fishBodyMat);
    const finShape = (pts: [number, number][], thickness: number): THREE.BufferGeometry => {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0]![0], pts[0]![1]);
      for (const [a, b] of pts.slice(1)) shape.lineTo(a, b);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
      g.translate(0, 0, -thickness / 2);
      return g;
    };
    // Tail: shape in the z/y plane, thin across x. Forked.
    const tailGeo = finShape([[-0.55, 0], [-0.98, 0.34], [-0.84, 0.04], [-0.84, -0.04], [-0.98, -0.34]], 0.05);
    tailGeo.rotateY(-Math.PI / 2);
    const tail = new THREE.Mesh(tailGeo, this.fishFinMat);
    // Dorsal fin
    const dorsalGeo = finShape([[0.22, 0.16], [-0.02, 0.46], [-0.3, 0.14]], 0.045);
    dorsalGeo.rotateY(-Math.PI / 2);
    const dorsal = new THREE.Mesh(dorsalGeo, this.fishFinMat);
    // Side fins
    const sideGeo = finShape([[0.2, 0], [-0.08, -0.05], [-0.02, -0.2]], 0.03);
    const sideL = new THREE.Mesh(sideGeo, this.fishFinMat);
    sideL.position.set(0.1, -0.06, 0.1);
    sideL.rotation.y = -0.55;
    const sideR = new THREE.Mesh(sideGeo, this.fishFinMat);
    sideR.position.set(-0.1, -0.06, 0.1);
    sideR.rotation.y = Math.PI + 0.55;
    // Belly in cream, a flat low-poly underside
    const bellyGeo = new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38);
    {
      const pos = bellyGeo.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 1) {
        const z = pos.getZ(i) * 1.5;
        const t = z / 0.75;
        const taper = t < 0 ? 1 + t * 0.72 : 1 - t * t * 0.55;
        pos.setXYZ(i, pos.getX(i) * 0.345 * taper, pos.getY(i) * 0.505 * taper, z);
      }
      bellyGeo.computeVertexNormals();
    }
    const belly = new THREE.Mesh(bellyGeo, new THREE.MeshLambertMaterial({ color: 0xf6ebd9, flatShading: true }));
    // Eyes: small dark dots with a light point is too fine; simple plum dots.
    const eyeGeo = new THREE.SphereGeometry(0.035, 6, 4);
    const eyeMat = new THREE.MeshLambertMaterial({ color: 0x3b2f38, flatShading: true });
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(0.1, 0.07, 0.5);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(-0.1, 0.07, 0.5);
    this.fishGroup.add(body, belly, tail, dorsal, sideL, sideR, eyeL, eyeR);
    this.fishGroup.visible = false;
    this.root.add(this.fishGroup);

    // Air bubbles (Luftblasen)
    const bubbleGeo = new THREE.SphereGeometry(0.11, 7, 6);
    const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < BUBBLE_COUNT; i += 1) {
      const mesh = new THREE.Mesh(bubbleGeo, bubbleMat);
      mesh.visible = false;
      this.root.add(mesh);
      this.bubbles.push({
        mesh,
        angle: (i / BUBBLE_COUNT) * Math.PI * 2,
        radius: 0.35 + (i % 3) * 0.35,
        age: (i / BUBBLE_COUNT) * 1.4,
        life: 0.9 + (i % 4) * 0.22,
        speed: 0.65 + (i % 3) * 0.2,
      });
    }

    // Water ripple rings
    const ringGeo = new THREE.RingGeometry(0.25, 0.38, 18);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < RIPPLE_COUNT; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xeef9ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.ripples.push({ mesh, age: (i / RIPPLE_COUNT) * 1.2, life: 1.2 });
    }
  }

  setCallbacks(callbacks: FishingModeCallbacks): void { this.cb = callbacks; }

  attach(scene: THREE.Scene, callbacks: FishingModeCallbacks): void {
    if (this.scene !== scene) {
      this.scene?.remove(this.root);
      scene.add(this.root);
      this.scene = scene;
    }
    this.cb = callbacks;
  }

  /** Start or re-cast fishing at the given origin and target water spot. */
  start(params: {
    origin: FishingOrigin;
    targetX: number;
    targetZ: number;
    habitat: Exclude<FishHabitat, "any">;
    baitId: string;
    totalCatches: number;
    avatar?: AvatarConfig | null;
  }): void {
    this.origin = params.origin;
    this.targetX = params.targetX;
    this.targetZ = params.targetZ;
    this.habitat = params.habitat;
    this.baitId = params.baitId;
    this.totalCatches = params.totalCatches;
    this.active = true;
    this.cameraCacheKey = "";
    this.cameraSnap = true;
    this.root.visible = true;
    this.holdingReel = false;
    this.lastCatch = null;
    this.pendingCatch = null;
    this.fishGroup.visible = false;

    // Build / refresh the real resident character model
    if (this.rig) {
      this.root.remove(this.rig);
      this.rig = null;
    }
    const cfg = params.avatar ?? defaultAvatarForSeed("player-angler");
    this.rig = buildAvatarRig(cfg);
    this.rig.position.set(params.origin.x, params.origin.y, params.origin.z);
    this.rig.rotation.y = params.origin.yaw;
    // Angler pose: right arm raised holding the rod. The resident rig stores arms as rightArm/leftArm.
    const armR = this.rig.userData.rightArm as THREE.Object3D | undefined;
    const armL = this.rig.userData.leftArm as THREE.Object3D | undefined;
    if (armR) armR.rotation.x = -0.85;
    if (armL) armL.rotation.x = -0.45;
    this.rodPivot.position.set(0.32, 1.12, 0.28);
    this.rodPivot.rotation.set(0, 0, 0);
    this.rig.add(this.rodPivot);
    this.root.add(this.rig);

    this.beginCast();
  }

  /** Where the angler stands, for the friends. */
  get stand(): { x: number; y: number; z: number; yaw: number } | null {
    const o = this.origin;
    return this.active && o ? { x: o.x, y: o.y, z: o.z, yaw: o.yaw } : null;
  }

  /** Re-cast with a (possibly new) bait from the same standing spot. */
  recast(baitId: string, totalCatches: number): void {
    if (!this.active || !this.origin) return;
    this.baitId = baitId;
    this.totalCatches = totalCatches;
    this.holdingReel = false;
    this.lastCatch = null;
    this.pendingCatch = null;
    this.fishGroup.visible = false;
    this.beginCast();
  }

  private beginCast(): void {
    this.phase = "casting";
    this.phaseTime = 0;
    this.reelProgress = 0;
    this.tension = 0;
    this.fishPulling = false;
    this.pullTimer = 0;
    this.waitTarget = biteDelaySec(this.totalCatches, this.baitId);
    this.bubblesDuration = 1.6 + Math.random() * 1.1;
    this.biteDuration = 3.2;
    this.shadowMesh.visible = false;
    for (const b of this.bubbles) b.mesh.visible = false;
    for (const r of this.ripples) r.mesh.visible = false;
    playSfx("whoosh");
    this.emit(true);
  }

  /** Press/hold the Reel button (or Space). */
  setReelHeld(held: boolean): void {
    if (!this.active) return;
    this.holdingReel = held;
    if (held && this.phase === "bite") {
      this.hookFish();
    } else if (held && this.phase === "bubbles") {
      // Early hook during strong bubbles is allowed too if close to bite — makes it feel forgiving & responsive!
      if (this.phaseTime >= this.bubblesDuration * 0.65) this.hookFish();
    }
  }

  /** Tap the Reel button (works great for rapid tapping on phone!). */
  tapReel(): void {
    if (!this.active) return;
    if (this.phase === "bite" || (this.phase === "bubbles" && this.phaseTime >= this.bubblesDuration * 0.55)) {
      this.hookFish();
      return;
    }
    if (this.phase === "reeling") {
      const gain = this.fishPulling ? 0.04 : 0.11;
      this.reelProgress = Math.min(1, this.reelProgress + gain);
      this.tension = Math.min(1, this.tension + (this.fishPulling ? 0.14 : 0.04));
      playSfx("click");
      if (this.reelProgress >= 1) this.completeCatch();
      else this.emit(true);
    }
  }

  private hookFish(): void {
    this.pendingCatch = rollFishCatch(this.habitat, this.baitId);
    this.phase = "reeling";
    this.phaseTime = 0;
    this.reelProgress = 0.18;
    this.tension = 0.15;
    this.fishPulling = false;
    this.pullTimer = 1.1 + Math.random() * 0.7;
    playSfx("splash");
    this.emit(true);
  }

  /** E2E only: finish the current cast with a catch, so the caught fish can be checked. */
  debugCatch(): boolean {
    if (!this.active || this.phase === "caught") return false;
    if (!this.pendingCatch) this.pendingCatch = rollFishCatch(this.habitat, this.baitId);
    this.completeCatch();
    this.emit(true);
    return true;
  }

  private completeCatch(): void {
    const caught = this.pendingCatch ?? rollFishCatch(this.habitat, this.baitId);
    this.pendingCatch = null;
    this.holdingReel = false;
    this.phase = "caught";
    this.phaseTime = 0;
    this.reelProgress = 1;
    this.tension = 0;
    this.fishPulling = false;
    this.shadowMesh.visible = false;
    for (const b of this.bubbles) b.mesh.visible = false;

    // Color & size the leaping 3D fish
    this.fishBodyMat.color.setHex(caught.species.color);
    this.fishFinMat.color.setHex(caught.species.accent);
    const scale = Math.max(0.65, Math.min(2.0, caught.cm / 75));
    this.fishGroup.scale.setScalar(scale);
    this.fishGroup.visible = true;

    this.lastCatch = { ...caught, baitId: this.baitId };
    this.totalCatches += 1;
    playSfx("splash");
    playSfx("achievement");
    this.cb?.onCatch(this.lastCatch);
    this.emit(true);
  }

  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.phase = "idle";
    this.holdingReel = false;
    this.root.visible = false;
    this.cb?.onExit();
  }

  private cameraCacheKey = "";
  private readonly cameraDesired = new THREE.Vector3();
  private cameraSnap = true;

  /** Compute an attractive over-the-shoulder camera framing both angler and bobber. */
  cameraView(camera: THREE.PerspectiveCamera, dt: number, groundAt?: (x: number, z: number) => number): void {
    if (!this.active || !this.origin) return;
    const o = this.origin;
    const dx = this.targetX - o.x;
    const dz = this.targetZ - o.z;
    const dist = Math.max(6, Math.hypot(dx, dz));
    const nx = dx / dist;
    const nz = dz / dist;
    const rx = nz;
    const rz = -nx;
    const portrait = camera.aspect < 0.8;
    const key = [o.x, o.y, o.z, this.targetX, this.targetZ, portrait].join(",");

    if (key !== this.cameraCacheKey) {
      this.cameraCacheKey = key;
      const back = portrait ? 8.8 : 7.6;
      const side = portrait ? 1.5 : 3.4 * Math.sin(this.camYawOffset) + 1.2;
      let bestScore = Infinity;
      // Prefer behind the angler; turn sideways if a slope blocks the view.
      for (const angle of [0, 0.55, -0.55, 1.05, -1.05, 1.45, -1.45]) {
        const sx = side * Math.cos(angle) + back * Math.sin(angle);
        const sz = -side * Math.sin(angle) + back * Math.cos(angle);
        const x = o.x + rx * sx - nx * sz;
        const z = o.z + rz * sx - nz * sz;
        let y = o.y + (portrait ? 6.2 : 5.7) + Math.min(2.5, dist * 0.04);
        let needed = y;
        if (groundAt) {
          const headY = o.y + 1.6;
          for (let i = 1; i <= 8; i++) {
            const t = i / 8;
            const px = o.x + (x - o.x) * t;
            const pz = o.z + (z - o.z) * t;
            const ground = Math.max(0, groundAt(px, pz)) + 2.8;
            needed = Math.max(needed, headY + (ground - headY) / t);
          }
        }
        const score = Math.max(0, needed - y) + Math.abs(angle) * 2;
        if (score < bestScore) {
          bestScore = score;
          y = needed;
          this.cameraDesired.set(x, y, z);
        }
      }
    }

    const lookT = this.phase === "caught" ? 0.16 : this.phase === "bubbles" || this.phase === "bite" || this.phase === "reeling" ? 0.42 : 0.34;
    const lx = o.x + dx * lookT;
    const ly = Math.max(this.waterY, o.y * 0.5) + 0.3;
    const lz = o.z + dz * lookT;

    const k = this.cameraSnap ? 1 : Math.min(1, dt * 5.5);
    this.cameraSnap = false;
    camera.position.lerp(this.tmpTarget.copy(this.cameraDesired), k);
    camera.lookAt(lx, ly, lz);
    camera.updateMatrixWorld();
  }

  update(dt: number, waterLevelAt?: (x: number, z: number) => number): void {
    if (!this.active || !this.origin || !this.rig) return;
    const step = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += step;
    this.phaseTime += step;
    this.waterY = waterLevelAt ? waterLevelAt(this.targetX, this.targetZ) : 0.06;

    const o = this.origin;
    // Rod tip world position
    this.rodPivot.updateWorldMatrix(true, false);
    this.tmpTip.copy(this.rodTipLocal).applyMatrix4(this.rodPivot.matrixWorld);

    let bobX = this.targetX;
    let bobY = this.waterY;
    let bobZ = this.targetZ;
    let sag = Math.min(0.65, o.dist * 0.018);

    if (this.phase === "casting") {
      const dur = 0.62;
      const t = Math.min(1, this.phaseTime / dur);
      // Rod swings back then forward
      this.rodPivot.rotation.x = t < 0.35 ? -0.45 * (t / 0.35) : -0.45 + 0.65 * ((t - 0.35) / 0.65);
      // Bobber flies in a parabolic arc from rod tip to water target
      const arc = Math.sin(t * Math.PI) * Math.min(9, 2.5 + o.dist * 0.14);
      bobX = this.tmpTip.x + (this.targetX - this.tmpTip.x) * t;
      bobZ = this.tmpTip.z + (this.targetZ - this.tmpTip.z) * t;
      bobY = this.tmpTip.y + (this.waterY - this.tmpTip.y) * t + arc;
      sag = 0.25;
      if (t >= 1) {
        this.phase = "waiting";
        this.phaseTime = 0;
        this.rodPivot.rotation.x = 0.04;
        playSfx("splash");
        this.emit(true);
      }
    } else if (this.phase === "waiting") {
      this.rodPivot.rotation.x = Math.sin(this.elapsed * 1.4) * 0.025;
      bobY = this.waterY + Math.sin(this.elapsed * 2.8) * 0.06;
      if (this.phaseTime >= this.waitTarget) {
        this.phase = "bubbles";
        this.phaseTime = 0;
        this.shadowMesh.visible = true;
        playSfx("sonarBlip");
        this.emit(true);
      }
    } else if (this.phase === "bubbles") {
      // Fish approaching! Rising bubbles, water ripples, circling shadow, gentle bobber nibbles
      this.rodPivot.rotation.x = Math.sin(this.elapsed * 4.5) * 0.04;
      bobY = this.waterY - Math.abs(Math.sin(this.elapsed * 6.0)) * 0.11;
      const orbitA = this.elapsed * 2.2;
      const orbitR = Math.max(0.45, 2.1 * (1 - this.phaseTime / this.bubblesDuration));
      this.shadowMesh.position.set(
        this.targetX + Math.cos(orbitA) * orbitR,
        this.waterY - 0.12,
        this.targetZ + Math.sin(orbitA) * orbitR,
      );
      this.shadowMesh.rotation.y = -orbitA;
      this.updateBubblesAndRipples(step, bobX, bobZ, true);
      if (this.phaseTime >= this.bubblesDuration) {
        this.phase = "bite";
        this.phaseTime = 0;
        playSfx("bell");
        playSfx("splash");
        this.emit(true);
      }
    } else if (this.phase === "bite") {
      // Bobber plunges down and shakes!
      this.rodPivot.rotation.x = 0.24 + Math.sin(this.elapsed * 18) * 0.06;
      bobY = this.waterY - 0.28 + Math.sin(this.elapsed * 22) * 0.08;
      this.shadowMesh.position.set(this.targetX, this.waterY - 0.14, this.targetZ);
      this.updateBubblesAndRipples(step, bobX, bobZ, true);
      if (this.phaseTime >= this.biteDuration) {
        // Missed the bite — automatically cast again after brief note!
        this.phase = "escaped";
        this.phaseTime = 0;
        this.shadowMesh.visible = false;
        playSfx("reject");
        this.emit(true);
      }
    } else if (this.phase === "reeling") {
      // Pull bobber gradually from water target toward angler
      const pullT = Math.max(0, Math.min(0.88, this.reelProgress * 0.88));
      bobX = this.targetX + (o.x - this.targetX) * pullT;
      bobZ = this.targetZ + (o.z - this.targetZ) * pullT;
      const wiggle = Math.sin(this.elapsed * 14) * (this.fishPulling ? 0.55 : 0.2);
      const nx = (o.z - this.targetZ) / Math.max(1, o.dist);
      const nz = -(o.x - this.targetX) / Math.max(1, o.dist);
      bobX += nx * wiggle;
      bobZ += nz * wiggle;
      bobY = this.waterY - 0.14 + Math.sin(this.elapsed * 16) * 0.12;
      sag = 0.05;

      // Rare/legendary fish occasionally pull briefly (0.65s burst)
      const rarity = this.pendingCatch?.species.rarity ?? "common";
      if (rarity === "rare" || rarity === "legendary") {
        this.pullTimer -= step;
        if (this.pullTimer <= 0) {
          this.fishPulling = !this.fishPulling;
          this.pullTimer = this.fishPulling ? 0.65 : 1.35 + Math.random() * 0.6;
        }
      } else {
        this.fishPulling = false;
      }

      // Rod bends dramatically under load
      this.rodPivot.rotation.x = 0.34 + this.tension * 0.25 + Math.sin(this.elapsed * 14) * 0.05;

      if (this.holdingReel) {
        const speed = rarity === "legendary" ? 0.28 : rarity === "rare" ? 0.34 : rarity === "uncommon" ? 0.42 : 0.52;
        this.reelProgress += step * (this.fishPulling ? speed * 0.35 : speed);
        this.tension = Math.min(1, this.tension + step * (this.fishPulling ? 0.58 : 0.14));
      } else {
        // Slight back-drift when not reeling, tension drops quickly
        this.reelProgress = Math.max(0.05, this.reelProgress - step * (this.fishPulling ? 0.09 : 0.04));
        this.tension = Math.max(0, this.tension - step * 0.72);
      }

      this.shadowMesh.visible = true;
      this.shadowMesh.position.set(bobX, this.waterY - 0.12, bobZ);
      this.updateBubblesAndRipples(step, bobX, bobZ, true);

      if (this.tension >= 0.99) {
        // Line snapped if player held nonstop through heavy pull
        this.phase = "escaped";
        this.phaseTime = 0;
        this.holdingReel = false;
        this.shadowMesh.visible = false;
        playSfx("reject");
        this.emit(true);
      } else if (this.reelProgress >= 1) {
        this.completeCatch();
      }
    } else if (this.phase === "caught") {
      // Leaping fish arc from water up in front of angler!
      this.rodPivot.rotation.x = -0.18;
      const t = Math.min(1, this.phaseTime / 0.85);
      const startX = o.x + (this.targetX - o.x) * 0.2;
      const startZ = o.z + (this.targetZ - o.z) * 0.2;
      const endX = o.x + Math.sin(o.yaw) * 1.4;
      const endZ = o.z + Math.cos(o.yaw) * 1.4;
      const fx = startX + (endX - startX) * t;
      const fz = startZ + (endZ - startZ) * t;
      const fy = this.waterY + (o.y + 1.4 - this.waterY) * t + Math.sin(t * Math.PI) * 2.1;
      this.fishGroup.position.set(fx, fy, fz);
      this.fishGroup.rotation.y = o.yaw + Math.PI * 0.5 + Math.sin(this.elapsed * 10) * 0.35;
      this.fishGroup.rotation.z = Math.sin(this.elapsed * 12) * 0.22;
      bobX = fx;
      bobY = fy + 0.25;
      bobZ = fz;
      sag = 0.04;
      this.updateBubblesAndRipples(step, startX, startZ, false);
    } else if (this.phase === "escaped") {
      this.rodPivot.rotation.x = 0;
      this.updateBubblesAndRipples(step, bobX, bobZ, false);
    }

    // Update bobber & curved fishing line
    this.bobberGroup.position.set(bobX, bobY, bobZ);
    this.bobberGroup.visible = this.phase !== "caught" && this.phase !== "escaped";
    this.tmpBob.set(bobX, bobY + 0.22, bobZ);
    this.updateLine(this.tmpTip, this.tmpBob, sag);

    if (this.elapsed - this.lastEmit >= 0.06) this.emit(false);
  }

  private updateBubblesAndRipples(dt: number, cx: number, cz: number, spawn: boolean): void {
    for (const b of this.bubbles) {
      b.age += dt;
      if (b.age >= b.life) {
        if (!spawn) {
          b.mesh.visible = false;
          continue;
        }
        b.age = 0;
        b.angle = Math.random() * Math.PI * 2;
        b.radius = 0.25 + Math.random() * 1.1;
      }
      if (!spawn && !b.mesh.visible) continue;
      b.mesh.visible = true;
      const p = b.age / b.life;
      const bx = cx + Math.cos(b.angle) * b.radius * (1 - p * 0.25);
      const bz = cz + Math.sin(b.angle) * b.radius * (1 - p * 0.25);
      const by = this.waterY - 0.15 + p * 0.55;
      b.mesh.position.set(bx, by, bz);
      const sc = Math.sin(p * Math.PI) * 1.25;
      b.mesh.scale.setScalar(Math.max(0.05, sc));
    }

    for (const r of this.ripples) {
      r.age += dt;
      if (r.age >= r.life) {
        if (!spawn) {
          r.mesh.visible = false;
          continue;
        }
        r.age = 0;
      }
      if (!spawn && !r.mesh.visible) continue;
      r.mesh.visible = true;
      const p = r.age / r.life;
      r.mesh.position.set(cx, this.waterY + 0.03, cz);
      const sc = 0.6 + p * 3.8;
      r.mesh.scale.setScalar(sc);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.65;
    }
  }

  private updateLine(a: THREE.Vector3, b: THREE.Vector3, sag: number): void {
    const attr = this.lineGeo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < LINE_POINTS; i += 1) {
      const t = i / (LINE_POINTS - 1);
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * sag;
      attr.setXYZ(i, x, y, z);
    }
    attr.needsUpdate = true;
  }

  private emit(force: boolean): void {
    if (!this.origin || !this.cb) return;
    if (!force && this.phase === "waiting") return;
    this.lastEmit = this.elapsed;
    this.cb.onState({
      phase: this.phase,
      baitId: this.baitId,
      origin: this.origin,
      targetX: this.targetX,
      targetZ: this.targetZ,
      habitat: this.habitat,
      reelProgress: this.reelProgress,
      tension: this.tension,
      fishPulling: this.fishPulling,
      biteWindow: this.phase === "bite" ? Math.max(0, 1 - this.phaseTime / this.biteDuration) : 0,
      lastCatch: this.lastCatch,
    });
  }
}
