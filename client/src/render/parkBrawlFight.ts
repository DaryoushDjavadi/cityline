import * as THREE from "three";
import type { BrawlEvent, BrawlFighterState, BrawlMatchState, BrawlSide } from "../../../shared/src/brawl.ts";
import { otherSide } from "../../../shared/src/brawl.ts";
import { buildOpponentRig, buildOwnArm, type OpponentRig } from "./fightFigure.ts";

const WALK_Y = 0.08;
/** 0.197: Balanced boxing distance & eye-level framing so opponent's head, torso & fists stay centered on portrait phones and desktop. */
const FIGHTER_DIST = 2.65;
const EYE_HEIGHT = 1.32;
const LOOK_AT_Y = 1.16;
const LOOK_AT_KO_Y = 0.78;
const FOV_PORTRAIT = 60;
const FOV_LANDSCAPE = 52;
const FIGHT_NEAR = 0.12;

export interface BrawlCameraFraming {
  fighterDist: number;
  eyeY: number;
  lookAtY: number;
  fov: number;
  near: number;
}

/** Pure camera framing helper for First-Person Brawl mode (portrait & landscape). */
export function computeBrawlCameraFraming(aspect: number, oppKo = false): BrawlCameraFraming {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return {
    fighterDist: FIGHTER_DIST,
    eyeY: WALK_Y + EYE_HEIGHT,
    lookAtY: WALK_Y + (oppKo ? LOOK_AT_KO_Y : LOOK_AT_Y),
    fov: safeAspect < 1 ? FOV_PORTRAIT : FOV_LANDSCAPE,
    near: FIGHT_NEAR,
  };
}

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  spin: number;
  size: number;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

/** Haltung des Gegners: Winkel aller Gelenke, dahin gleitet die Figur. Paare: [links, rechts]. */
interface Stance {
  arm: [number, number];
  spread: [number, number];
  elbow: [number, number];
  leg: [number, number];
  splay: number;
  knee: [number, number];
  hips: number;
  bend: number;
  twist: number;
  lean: number;
  head: [number, number, number];
  y: number;
  side: number;
  back: number;
}

/**
 * 0.183: Upgraded First-Person 3D Park-Prügelei fight renderer.
 * Wide portrait-safe camera & dynamic FOV (cleanly restored on exit), articulated 3D boxer animations
 * with expressive facial reactions, hit-stop freeze frames, impact shockwaves, and punch-tilt camera.
 */
export class ParkBrawlFightRenderer {
  readonly group = new THREE.Group();
  private readonly sparkGeo = new THREE.OctahedronGeometry(0.068, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.08, 0.15, 20);
  private readonly fpRoot = new THREE.Group();
  private fpLeft: THREE.Group | null = null;
  private fpRight: THREE.Group | null = null;
  private opp: OpponentRig | null = null;
  private sparks: Spark[] = [];
  private rings: ImpactRing[] = [];

  private active = false;
  private center = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, -1); // direction from local fighter toward opponent
  private startCamPos = new THREE.Vector3();
  private startCamLook = new THREE.Vector3();
  private savedFov = 45;
  private savedNear = 0.5;
  private cameraRef: THREE.PerspectiveCamera | null = null;

  private entryBlend = 0;
  private shake = 0;
  private hitStop = 0;
  private punchTilt = 0;
  private oppRecoilZ = 0;
  private oppKoBlend = 0;
  private stance: Stance | null = null;
  private oppBlockPulse = 0;
  private time = 0;
  private lastEventSeq = 0;
  private localShirt = 0xd45a3c;
  private oppShirt = 0x2f7d9a;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpCurLook = new THREE.Vector3();
  private readonly tmpOppBase = new THREE.Vector3();

  constructor() {
    this.group.visible = false;
    this.group.add(this.fpRoot);
  }

  isActive(): boolean {
    return this.active;
  }

  brawlCenter(): { x: number; z: number } | null {
    return this.active ? { x: this.center.x, z: this.center.z } : null;
  }

  start(opts: {
    x: number;
    z: number;
    localSide: BrawlSide;
    localShirt: number;
    oppShirt: number;
    /** Blickrichtung von Kämpfer A (Einheitsvektor), am besten den Weg entlang. */
    facing?: { x: number; z: number };
    camera: THREE.PerspectiveCamera;
    camTarget: THREE.Vector3;
  }): void {
    this.clearRigs();
    this.active = true;
    this.group.visible = true;
    this.center.set(opts.x, WALK_Y, opts.z);
    // Beide stehen sich auf demselben Wegstück gegenüber
    const facing = opts.facing ?? { x: 0, z: -1 };
    this.axis.set(facing.x, 0, facing.z).multiplyScalar(opts.localSide === "A" ? 1 : -1);
    this.startCamPos.copy(opts.camera.position);
    this.startCamLook.copy(opts.camTarget);
    this.savedFov = opts.camera.fov;
    this.savedNear = opts.camera.near;
    this.cameraRef = opts.camera;
    // 0.197: Clear any park UI view offset immediately so the fight horizon is never shifted upward.
    opts.camera.clearViewOffset();
    opts.camera.updateProjectionMatrix();

    this.entryBlend = 0;
    this.shake = 0;
    this.hitStop = 0;
    this.punchTilt = 0;
    this.oppRecoilZ = 0;
    this.oppKoBlend = 0;
    this.oppBlockPulse = 0;
    this.time = 0;
    this.lastEventSeq = 0;
    this.localShirt = opts.localShirt;
    this.oppShirt = opts.oppShirt;

    this.fpLeft = buildOwnArm(-1, this.localShirt);
    this.fpRight = buildOwnArm(1, this.localShirt);
    this.fpRoot.add(this.fpLeft, this.fpRight);

    this.opp = buildOpponentRig(this.oppShirt, Math.round(opts.x * 7 + opts.z * 13) + this.oppShirt);
    const oppPos = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    this.opp.root.position.set(oppPos.x, WALK_Y, oppPos.z);
    // Face back toward local fighter
    this.opp.root.rotation.y = Math.atan2(-this.axis.x, -this.axis.z);
    this.group.add(this.opp.root, this.opp.telegraph);
    this.stance = null;
  }

  stop(): void {
    if (this.cameraRef) {
      this.cameraRef.fov = this.savedFov;
      this.cameraRef.near = this.savedNear;
      this.cameraRef.updateProjectionMatrix();
      this.cameraRef = null;
    }
    this.active = false;
    this.group.visible = false;
    this.clearRigs();
  }

  private clearRigs(): void {
    const disposeRig = (root: THREE.Object3D) => {
      const seen = new Set<THREE.BufferGeometry>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry && mesh.geometry !== this.sparkGeo && mesh.geometry !== this.ringGeo && !seen.has(mesh.geometry)) {
          seen.add(mesh.geometry);
          mesh.geometry.dispose();
        }
      });
    };
    if (this.fpLeft) { this.fpRoot.remove(this.fpLeft); disposeRig(this.fpLeft); this.fpLeft = null; }
    if (this.fpRight) { this.fpRoot.remove(this.fpRight); disposeRig(this.fpRight); this.fpRight = null; }
    if (this.opp) { this.group.remove(this.opp.root, this.opp.telegraph); disposeRig(this.opp.root); disposeRig(this.opp.telegraph); this.opp = null; }
    for (const s of this.sparks) {
      this.group.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    this.sparks = [];
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings = [];
  }

  private spawnImpact(kind: BrawlEvent["kind"], onOpponent: boolean): void {
    const color =
      kind === "counterHit" || kind === "ko" ? 0xffd23f
      : kind === "heavyHit" || kind === "guardBreak" ? 0xff6b35
      : kind === "block" ? 0x9ed9ff
      : 0xfff3c4;
    const isBig = kind === "ko" || kind === "counterHit" || kind === "heavyHit" || kind === "guardBreak";
    const count = kind === "ko" ? 24 : isBig ? 16 : 10;
    const base = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, onOpponent ? FIGHTER_DIST * 0.42 : -FIGHTER_DIST * 0.25);
    base.y = WALK_Y + 1.24;

    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(
        this.sparkGeo,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
      );
      m.position.copy(base);
      const ang = Math.random() * Math.PI * 2;
      const spd = (isBig ? 2.1 : 1.4) + Math.random() * (isBig ? 3.2 : 2.3);
      m.scale.setScalar(onOpponent ? 1.5 : 0.33);
      this.group.add(m);
      this.sparks.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 0.9 + Math.random() * (isBig ? 2.8 : 2.0),
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.26,
        spin: (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 7),
        // Treffer am eigenen Kopf: winzig, sonst verdecken die Splitter das ganze Bild
        size: onOpponent ? 1 : 0.22,
      });
    }

    // Expanding shockwave ring on heavy / counter / guardBreak / KO / block
    if (isBig || kind === "block") {
      const rm = new THREE.Mesh(
        this.ringGeo,
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false }),
      );
      rm.position.copy(base);
      rm.rotation.y = Math.atan2(-this.axis.x, -this.axis.z);
      this.group.add(rm);
      this.rings.push({
        mesh: rm,
        life: 0,
        maxLife: isBig ? 0.28 : 0.2,
        maxScale: kind === "ko" ? 5.2 : isBig ? 3.8 : 2.3,
      });
    }
  }

  update(dt: number, match: BrawlMatchState, localSide: BrawlSide, camera: THREE.PerspectiveCamera): void {
    if (!this.active) return;

    const local = match.fighters[localSide];
    const oppSide = otherSide(localSide);
    const opp = match.fighters[oppSide];

    // React to new combat events (sparks + camera shake + brief hit-stop)
    if (match.lastEvent && match.lastEvent.seq !== this.lastEventSeq) {
      this.lastEventSeq = match.lastEvent.seq;
      const ev = match.lastEvent;
      if (ev.kind === "hit" || ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "block" || ev.kind === "guardBreak" || ev.kind === "ko") {
        const hitOpp = ev.target === oppSide;
        this.spawnImpact(ev.kind, hitOpp);
        const big = ev.kind === "heavyHit" || ev.kind === "counterHit" || ev.kind === "guardBreak" || ev.kind === "ko";
        if (big) {
          this.hitStop = Math.max(this.hitStop, ev.kind === "ko" ? 0.065 : 0.052);
        }
        if (hitOpp) {
          if (ev.kind === "block") {
            this.oppBlockPulse = 1;
            this.shake = Math.max(this.shake, 0.22);
          } else {
            this.oppRecoilZ = Math.min(0.65, this.oppRecoilZ + (big ? 0.42 : 0.2));
            this.shake = Math.max(this.shake, big ? 0.56 : 0.24);
          }
        } else {
          this.shake = Math.max(this.shake, big ? 1.1 : ev.kind === "block" ? 0.36 : 0.65);
        }
      }
    }

    // Brief hit-stop freeze for heavy / counter / KO punchiness (visual motion pauses ~50 ms while sparks & shake live)
    const animDt = this.hitStop > 0 ? dt * 0.08 : dt;
    this.hitStop = Math.max(0, this.hitStop - dt);
    this.time += animDt;
    this.entryBlend = Math.min(1, this.entryBlend + dt / 0.34);
    this.shake = Math.max(0, this.shake - dt * 4.2);
    this.oppRecoilZ = Math.max(0, this.oppRecoilZ - animDt * 1.45);
    this.oppBlockPulse = Math.max(0, this.oppBlockPulse - animDt * 5.5);

    // Subtle camera roll/tilt during local punches & dodges
    let targetTilt = 0;
    if (local.phase === "strike" && local.move === "jabL") targetTilt = 0.032;
    else if (local.phase === "strike" && local.move === "jabR") targetTilt = -0.032;
    else if (local.phase === "strike" && local.move === "heavy") targetTilt = -0.065;
    else if (local.phase === "windup" && local.move === "heavy") targetTilt = 0.045;
    this.punchTilt += (targetTilt - this.punchTilt) * Math.min(1, dt * 16);

    // Compute lateral dodge offset & roll for local camera
    let dodgeOffset = 0;
    let dodgeRoll = 0;
    if (local.phase === "dodgeL" || local.phase === "dodgeR") {
      const p = local.stateDur > 0 ? Math.min(1, local.stateTime / local.stateDur) : 0;
      const curve = Math.sin(p * Math.PI);
      const dir = local.phase === "dodgeL" ? -1 : 1;
      dodgeOffset = dir * 0.52 * curve;
      dodgeRoll = -dir * 0.14 * curve;
    }

    // 0.197: Ensure park viewOffset stays cleared and blend into calibrated portrait/landscape framing.
    const ease = 1 - Math.pow(1 - this.entryBlend, 3);
    const framing = computeBrawlCameraFraming(camera.aspect, opp.phase === "ko");
    const desiredFov = this.savedFov + (framing.fov - this.savedFov) * ease;
    const hasViewOffset = Boolean(camera.view && camera.view.enabled);
    if (hasViewOffset || Math.abs(camera.fov - desiredFov) > 0.05 || Math.abs(camera.near - framing.near) > 0.005) {
      if (hasViewOffset) camera.clearViewOffset();
      camera.fov = desiredFov;
      camera.near = framing.near;
      camera.updateProjectionMatrix();
    }

    // Right vector perpendicular to axis
    this.tmpRight.crossVectors(this.axis, this.tmpUp).normalize();

    const eyePos = this.tmpPos
      .copy(this.center)
      .addScaledVector(this.axis, -framing.fighterDist * 0.5)
      .addScaledVector(this.tmpRight, dodgeOffset);
    eyePos.y = framing.eyeY + Math.sin(this.time * 3.6) * 0.016;
    if (local.phase === "ko") {
      eyePos.y = WALK_Y + 0.62;
    }

    // Add punch shake
    if (this.shake > 0.01) {
      const s = this.shake * 0.1;
      eyePos.x += (Math.random() - 0.5) * s;
      eyePos.y += (Math.random() - 0.5) * s;
      eyePos.z += (Math.random() - 0.5) * s;
    }

    const lookAt = this.tmpLook
      .copy(this.center)
      .addScaledVector(this.axis, framing.fighterDist * 0.5);
    lookAt.y = framing.lookAtY;

    camera.position.lerpVectors(this.startCamPos, eyePos, ease);
    const curLook = this.tmpCurLook.lerpVectors(this.startCamLook, lookAt, ease);
    camera.lookAt(curLook);
    const totalRoll = (dodgeRoll + this.punchTilt) * ease;
    if (Math.abs(totalRoll) > 0.001) {
      camera.rotateZ(totalRoll);
    }

    // Position first-person hands right in front of camera
    this.fpRoot.position.copy(camera.position);
    this.fpRoot.quaternion.copy(camera.quaternion);
    this.fpRoot.visible = ease > 0.45 && local.phase !== "ko";
    this.animateFirstPersonHands(local);

    // Animate 3D opponent
    if (this.opp) {
      this.animateOpponent(this.opp, opp, animDt);
    }

    // Update 3D hit sparks
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const sp = this.sparks[i]!;
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.group.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy -= 6.8 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
      sp.mesh.rotation.x += dt * sp.spin;
      sp.mesh.rotation.y += dt * (sp.spin * 0.75);
      const frac = 1 - sp.life / sp.maxLife;
      sp.mesh.scale.setScalar((0.45 + frac * 1.05) * sp.size);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
    }

    // Update expanding impact shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const f = r.life / r.maxLife;
      const easeOut = 1 - (1 - f) * (1 - f);
      r.mesh.scale.setScalar(0.8 + easeOut * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - f) * 0.88;
    }
  }

  private animateFirstPersonHands(f: BrawlFighterState): void {
    if (!this.fpLeft || !this.fpRight) return;
    const breath = Math.sin(this.time * 3.4);
    const bounce = Math.abs(Math.sin(this.time * 3.4));
    const bobX = breath * 0.015;
    const bobY = bounce * 0.014;

    // Base boxer guard pose in camera space (+X right, +Y up, -Z forward)
    let lx = -0.27 + bobX;
    let ly = -0.21 + bobY;
    let lz = -0.39;
    let lrx = 0.3;
    let lry = -0.22;
    let lrz = -0.08;

    let rx = 0.27 - bobX;
    let ry = -0.21 + bobY * 0.85;
    let rz = -0.39;
    let rrx = 0.3;
    let rry = 0.22;
    let rrz = 0.08;

    const p = f.stateDur > 0 ? Math.min(1, f.stateTime / f.stateDur) : 0;

    if (f.phase === "block") {
      // Crisp raised double-guard
      const jitter = f.hitFlash > 0.05 ? Math.sin(this.time * 60) * 0.018 * f.hitFlash : 0;
      lx = -0.11 + jitter; ly = -0.07; lz = -0.32 + f.hitFlash * 0.04; lrx = 0.62; lry = -0.52; lrz = -0.34;
      rx = 0.11 - jitter; ry = -0.07; rz = -0.32 + f.hitFlash * 0.04; rrx = 0.62; rry = 0.52; rrz = 0.34;
    } else if (f.phase === "dodgeL" || f.phase === "dodgeR") {
      const curve = Math.sin(p * Math.PI);
      const dir = f.phase === "dodgeL" ? -1 : 1;
      lx += dir * 0.06 * curve;
      rx += dir * 0.06 * curve;
      ly -= 0.04 * curve;
      ry -= 0.04 * curve;
      lrz -= dir * 0.24 * curve;
      rrz -= dir * 0.24 * curve;
    } else if (f.phase === "stunned") {
      const wob = Math.sin(this.time * 20) * 0.04;
      lx = -0.36 + wob; ly = -0.38; lz = -0.33; lrx = -0.32; lrz = 0.25;
      rx = 0.36 - wob; ry = -0.38; rz = -0.33; rrx = -0.32; rrz = -0.25;
    } else if (f.move === "jabL") {
      const ext = f.phase === "windup" ? -0.16 * p : f.phase === "strike" ? 1 : 1 - p;
      lx = -0.27 + ext * 0.24;
      ly = -0.24 + ext * 0.15;
      lz = -0.39 - ext * 0.5;
      lrx = 0.3 - ext * 0.24;
      lry = -0.22 + ext * 0.2;
      lrz = -0.08 - ext * 0.35;
      // Right guard tucks slightly back for natural boxing posture
      rx = 0.29 + ext * 0.03;
      lz -= 0.02 * ext;
    } else if (f.move === "jabR") {
      const ext = f.phase === "windup" ? -0.16 * p : f.phase === "strike" ? 1 : 1 - p;
      rx = 0.27 - ext * 0.24;
      ry = -0.24 + ext * 0.15;
      rz = -0.39 - ext * 0.5;
      rrx = 0.3 - ext * 0.24;
      rry = 0.22 - ext * 0.2;
      rrz = 0.08 + ext * 0.35;
      lx = -0.29 - ext * 0.03;
    } else if (f.move === "heavy") {
      if (f.phase === "windup") {
        // Big cocked right hook windup
        rx = 0.27 + p * 0.24;
        ry = -0.24 - p * 0.09;
        rz = -0.39 + p * 0.16;
        rry = 0.22 - p * 0.65;
        rrz = 0.08 - p * 0.35;
        lx = -0.27 - p * 0.05;
      } else if (f.phase === "strike") {
        // Sweeping power hook across center
        const arc = Math.sin(p * Math.PI);
        rx = 0.45 - p * 0.68;
        ry = -0.24 + arc * 0.2;
        rz = -0.24 - arc * 0.58;
        rry = -0.45 + p * 1.35;
        rrz = -0.25 + p * 0.85;
      } else if (f.phase === "recover") {
        rx = -0.22 + p * 0.49;
        ry = -0.22;
        rz = -0.52 + p * 0.13;
        rry = 0.72 - p * 0.5;
        rrz = 0.5 - p * 0.42;
      }
    }

    this.fpLeft.position.set(lx, ly, lz);
    this.fpLeft.rotation.set(lrx, lry, lrz);
    this.fpRight.position.set(rx, ry, rz);
    this.fpRight.rotation.set(rrx, rry, rrz);
  }

  private animateOpponent(rig: OpponentRig, opp: BrawlFighterState, dt: number): void {
    const p = opp.stateDur > 0 ? Math.min(1, opp.stateTime / opp.stateDur) : 0;
    const isKo = opp.phase === "ko";
    const isHit = !isKo && (opp.phase === "stunned" || opp.hitFlash > 0.12);
    rig.out.visible = isKo;
    rig.hit.visible = isHit;
    rig.angry.visible = !isKo && !isHit;
    for (const eye of rig.eyes) eye.visible = rig.angry.visible;
    rig.koStars.visible = isKo;
    this.oppKoBlend = isKo ? Math.min(1, this.oppKoBlend + dt / 0.42) : 0;

    // Grundhaltung: Fäuste vor dem Kinn, Knie weich, von Fuß zu Fuß
    const step = this.time * 5.2;
    const sway = Math.sin(step * 0.5);
    const s: Stance = {
      arm: [-0.86 + Math.sin(step) * 0.07, -0.7 - Math.sin(step) * 0.07],
      spread: [0.12, 0.16],
      elbow: [-1.62, -1.86],
      leg: [-0.34 + Math.sin(step) * 0.08, 0.04 - Math.sin(step) * 0.08],
      splay: 0.13,
      knee: [0.42, 0.5],
      hips: 0,
      bend: 0.1,
      twist: -0.24 + sway * 0.12,
      lean: 0,
      head: [0.06, 0.18 - sway * 0.1, 0],
      y: -0.035 + Math.abs(Math.sin(step)) * 0.035,
      side: sway * 0.09,
      back: this.oppRecoilZ,
    };

    if (isKo) {
      // Plumpst auf den Hosenboden und sieht Sterne
      const k = 1 - Math.pow(1 - this.oppKoBlend, 3);
      Object.assign(s, {
        arm: [0.62 * k, 0.62 * k], spread: [-0.42, -0.42], elbow: [-0.12, -0.12],
        leg: [-1.36 * k, -1.36 * k], splay: 0.3, knee: [0.3, 0.12],
        bend: -0.3 * k, twist: 0, lean: 0, y: -0.47 * k, side: 0, back: 0.18 * k,
        head: [0.2 + Math.sin(this.time * 2.8) * 0.08, Math.sin(this.time * 1.9) * 0.16, Math.sin(this.time * 2.8) * 0.2],
      });
      rig.koStars.rotation.y = this.time * 3.6;
    } else if (opp.phase === "block") {
      const push = this.oppBlockPulse;
      Object.assign(s, { arm: [-1.02 + push * 0.14, -1.02 + push * 0.14], spread: [0.3, 0.3], elbow: [-1.92, -1.92], bend: 0.2 - push * 0.12, twist: 0, y: -0.07, side: 0, head: [0.24, 0, 0] });
      s.back += push * 0.12;
    } else if (opp.phase === "dodgeL" || opp.phase === "dodgeR") {
      const curve = Math.sin(p * Math.PI);
      const dir = opp.phase === "dodgeL" ? 1 : -1;
      Object.assign(s, { side: dir * 0.56 * curve, lean: -dir * 0.3 * curve, twist: -dir * 0.32 * curve, y: -0.035 - 0.08 * curve, knee: [0.42 + 0.4 * curve, 0.5 + 0.4 * curve], leg: [-0.34 - 0.2 * curve, 0.04 - 0.2 * curve], head: [0.06, 0, dir * 0.12 * curve] });
    } else if (opp.phase === "stunned") {
      const wobble = Math.sin(this.time * 18);
      Object.assign(s, { bend: -0.3 * Math.sin(p * Math.PI), lean: wobble * 0.09, twist: wobble * 0.18, arm: [-0.5, -0.4], spread: [-0.5, -0.55], elbow: [-0.95, -0.85], head: [-0.3, wobble * 0.26, 0.1] });
    } else if (opp.phase === "windup") {
      if (opp.move === "heavy") {
        // Holt weit aus: Oberkörper dreht weg, Faust geht nach hinten außen
        s.twist = -0.75 * p;
        s.bend = 0.1 - 0.14 * p;
        s.arm[1] = -0.7 + 0.8 * p;
        s.spread[1] = 0.16 - 1.0 * p;
        s.elbow[1] = -1.86 + 0.2 * p;
        s.y = -0.035 - 0.05 * p;
        s.head[1] = 0.2 + 0.45 * p;
      } else {
        const k = opp.move === "jabL" ? 0 : 1;
        s.twist = k === 0 ? -0.38 * p : 0.28 * p;
        s.arm[k] = -0.35;
        s.elbow[k] = -2.0;
        s.head[1] = k === 0 ? 0.2 : -0.15;
      }
    } else if (opp.phase === "strike") {
      if (opp.move === "heavy") {
        const swing = Math.sin(p * Math.PI);
        Object.assign(s, { twist: -0.4 + p * 1.2, bend: 0.28, y: -0.06, head: [0.1, -0.2, 0] });
        s.arm[1] = -1.46;
        s.spread[1] = -0.2 + p * 0.6;
        s.elbow[1] = -0.75;
        s.back -= 0.3 * swing;
      } else {
        const k = opp.move === "jabL" ? 0 : 1;
        Object.assign(s, { twist: k === 0 ? 0.4 : -0.46, bend: 0.16, head: [0.06, k === 0 ? -0.2 : 0.22, 0] });
        s.arm[k] = -1.5;
        s.spread[k] = 0.2;
        s.elbow[k] = -0.1;
        s.back -= 0.18;
      }
    }
    if (!isKo && opp.hitFlash > 0.05) {
      s.bend -= opp.hitFlash * 0.3;
      s.head[0] -= opp.hitFlash * 0.42;
      s.head[1] += Math.sin(this.time * 38) * opp.hitFlash * 0.28;
    }

    // Weich in die neue Haltung gleiten statt umzuspringen (Schläge fast sofort)
    const now = this.stance ?? s;
    const k = this.stance ? 1 - Math.exp(-dt * (opp.phase === "strike" ? 60 : 24)) : 1;
    for (const key of Object.keys(s) as (keyof Stance)[]) {
      const to = s[key];
      const from = now[key];
      if (typeof to === "number") (s as unknown as Record<string, number>)[key] = (from as number) + (to - (from as number)) * k;
      else for (let i = 0; i < to.length; i += 1) to[i] = (from as number[])[i]! + (to[i]! - (from as number[])[i]!) * k;
    }
    this.stance = s;

    const base = this.tmpOppBase.copy(this.center).addScaledVector(this.axis, FIGHTER_DIST * 0.5);
    rig.root.position.set(base.x + this.tmpRight.x * s.side + this.axis.x * s.back, WALK_Y + s.y, base.z + this.tmpRight.z * s.side + this.axis.z * s.back);
    rig.root.rotation.z = s.lean;
    rig.hips.rotation.x = s.hips;
    rig.spine.rotation.set(s.bend, s.twist, 0);
    rig.head.rotation.set(s.head[0], s.head[1], s.head[2]);
    for (const i of [0, 1] as const) {
      const out = i === 0 ? -1 : 1;
      rig.arms[i].rotation.set(s.arm[i], 0, -out * s.spread[i]);
      rig.elbows[i].rotation.set(s.elbow[i], 0, 0);
      rig.legs[i].rotation.set(s.leg[i], 0, out * s.splay);
      rig.knees[i].rotation.set(s.knee[i], 0, 0);
      rig.ankles[i].rotation.set(isKo ? 0.1 : -s.leg[i] - s.knee[i], 0, isKo ? 0 : -out * s.splay);
    }

    // Warnring um die Faust, immer zur Kamera gedreht
    rig.telegraph.visible = opp.phase === "windup" && opp.move === "heavy";
    if (rig.telegraph.visible && this.cameraRef) {
      rig.root.updateMatrixWorld(true);
      this.group.worldToLocal(rig.fist.getWorldPosition(rig.telegraph.position));
      rig.telegraph.quaternion.copy(this.cameraRef.quaternion);
      rig.telegraph.scale.setScalar(0.9 + Math.sin(this.time * 32) * 0.18);
    }
  }

  dispose(): void {
    this.stop();
    this.sparkGeo.dispose();
    this.ringGeo.dispose();
  }
}
