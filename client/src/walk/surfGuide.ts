/**
 * Surf guide: tells a paddling surfer where the next wave comes from, when it arrives and what to do now.
 * `readSurfGuide` is pure (unit tests), `SurfGuideMarks` draws the answer on the water.
 */
import * as THREE from "three";
import { faceWidth, type SurfWaveSim } from "../render/surfWaves.ts";
import { STYLE } from "../render/modelStyle.ts";
import { disposeObject3D } from "../render/dispose3d.ts";

export type SurfGuidePhase =
  /** Far away from the break. */
  | "far"
  /** On the way to the take-off spot. */
  | "go"
  /** In the right place, the wave is still out there. */
  | "wait"
  /** Now paddle for the beach. */
  | "paddle"
  /** The wave is under the board. */
  | "up"
  /** White water rolls in: go under. */
  | "dive";

export interface SurfGuide {
  phase: SurfGuidePhase;
  /** Seconds until the wave is here, -1 = unknown. */
  eta: number;
  /** Slot of the wave that counts, -1 = none yet. */
  wave: number;
  /** Unit direction to paddle in. */
  goX: number;
  goZ: number;
  /** Take-off spot and how far away it is. */
  spotX: number;
  spotZ: number;
  dist: number;
}

/** Seconds before the wave when paddling has to start. */
const PADDLE_LEAD = 2;
const PADDLE_SPEED = 5;
/** The face starts to lift this far in front of the crest. */
const FACE = 3;
/** And here the surfer begins to feel it. */
export const LIFT = 4.3;
/** White water reaches further ahead. */
const FOAM = 5.6;
/** Share of a wave's way where the take-off spot lies: just when it starts to break. */
const TAKEOFF = 0.2;

export function makeSurfGuide(): SurfGuide {
  return { phase: "far", eta: -1, wave: -1, goX: 0, goZ: 1, spotX: 0, spotZ: 0, dist: 0 };
}

export function readSurfGuide(out: SurfGuide, sim: SurfWaveSim, x: number, z: number, onFace: boolean): SurfGuide {
  const { spot } = sim;
  const me = sim.worldToLocal(x, z);
  const last = out.phase === "paddle" || out.phase === "up" ? out.wave : -1;
  const beachX = spot.shoreDirX * 0.8 + spot.alongDirX * spot.peelDir * 0.6;
  const beachZ = spot.shoreDirZ * 0.8 + spot.alongDirZ * spot.peelDir * 0.6;

  // The wave that matters where the surfer is right now
  let hit = -1;
  let hitEta = Infinity;
  let hitGood = false;
  // The first wave the surfer can still meet at the take-off spot
  let next = -1;
  let nextEta = Infinity;
  for (let i = 0; i < sim.waves.length; i += 1) {
    const w = sim.waves[i]!;
    if (!w.active) continue;
    const gap = me.depth - sim.crestDepth(w, me.along);
    const wide = Math.max(1, faceWidth(w.peakHeight) / 1.4);
    const at = w.progress + (gap - LIFT * wide) / spot.zoneDepth;
    let eta = sim.secondsTo(w, at);
    if (gap > -1 && eta < hitEta && at > -0.04 && at < 0.86) {
      const ahead = (me.along - sim.peelAt(w, at)) * spot.peelDir;
      const inside = Math.abs(me.along) < spot.zoneLength * 0.5;
      const good = ahead > -0.6 && ahead < 15 && at > 0.1 && at < 0.62 && inside;
      // Far out on the shoulder nothing happens, that wave just passes by
      if (good || (ahead <= -0.6 && inside)) {
        if (!good) eta = sim.secondsTo(w, w.progress + (gap - FOAM * wide) / spot.zoneDepth);
        hit = i;
        hitEta = eta;
        hitGood = good;
      }
    }
    const spotEta = sim.secondsTo(w, TAKEOFF);
    if (spotEta < nextEta) {
      const s = takeoff(sim, i);
      if (spotEta > Math.hypot(s.x - x, s.z - z) / PADDLE_SPEED - 0.5) {
        next = i;
        nextEta = spotEta;
      }
    }
  }

  const s = takeoff(sim, next);
  out.spotX = s.x;
  out.spotZ = s.z;
  out.dist = Math.hypot(s.x - x, s.z - z);
  const away = Math.hypot(spot.originX - x, spot.originZ - z);
  if (onFace && hitGood) {
    out.phase = "up";
  } else if (away > spot.zoneLength * 0.9) {
    out.phase = "far";
    hit = next;
    hitEta = -1;
  } else if (hit >= 0 && !hitGood && hitEta < 2.4) {
    out.phase = "dive";
  } else if (hit >= 0 && hitGood) {
    // Once it says "paddle" it stays with that wave
    out.phase = hitEta > PADDLE_LEAD && !(last === hit && hitEta < PADDLE_LEAD + 1.5) ? "wait" : "paddle";
  } else {
    out.phase = "go";
    hit = next;
    hitEta = next >= 0 ? nextEta : -1;
  }
  out.wave = hit;
  out.eta = Math.max(hitEta === -1 ? -1 : 0, Number.isFinite(hitEta) ? hitEta : -1);
  if (out.phase === "go" || out.phase === "far") {
    // From the far end the straight line runs through all the white water: paddle out first, then along behind the break
    const goal = sim.worldToLocal(s.x, s.z);
    const outside = -spot.zoneDepth * 0.56;
    const detour = me.along * spot.peelDir > spot.zoneLength * 0.3 && me.depth > outside;
    const to = detour ? sim.localToWorld(me.along + (goal.along - me.along) * 0.12, outside - 8) : s;
    const d = Math.max(0.001, Math.hypot(to.x - x, to.z - z));
    out.goX = (to.x - x) / d;
    out.goZ = (to.z - z) / d;
  } else if (out.phase === "dive") {
    out.goX = -spot.shoreDirX;
    out.goZ = -spot.shoreDirZ;
  } else {
    out.goX = beachX;
    out.goZ = beachZ;
  }
  return out;
}

/** Where the green shoulder is when this wave starts to break; without a wave the usual place. */
function takeoff(sim: SurfWaveSim, slot: number): { x: number; z: number } {
  const w = sim.waves[slot];
  if (!w) return { x: sim.spot.lineupX, z: sim.spot.lineupZ };
  const along = sim.peelAt(w, TAKEOFF) + 5 * sim.spot.peelDir;
  return sim.localToWorld(along, sim.crestDepth(w, along) + (TAKEOFF - w.progress) * sim.spot.zoneDepth + FACE * Math.max(1, faceWidth(w.peakHeight) / 1.4));
}

const GUIDE_TEXT: Record<SurfGuidePhase, string> = {
  far: "Zur Welle paddeln",
  go: "Zum Startpunkt paddeln",
  wait: "Hier warten",
  paddle: "Jetzt paddeln!",
  up: "Take-off!",
  dive: "Duckdive!",
};

export function surfGuideText(g: SurfGuide): { title: string; note: string } {
  const s = Math.max(1, Math.ceil(g.eta));
  const m = Math.max(1, Math.round(g.dist));
  const note = {
    far: `Noch ${m} m`,
    go: g.eta >= 0 ? `${m} m · Welle in ${s} s` : `Noch ${m} m`,
    wait: `Welle in ${s} s`,
    paddle: "Zum Strand, die Welle ist gleich da",
    up: "Die Welle trägt dich",
    dive: window.matchMedia?.("(pointer: coarse)").matches ? "Rechten Stick nach unten halten" : "Umschalt halten",
  }[g.phase];
  return { title: GUIDE_TEXT[g.phase], note };
}

/** Chevrons in the lane, their distance in metres, and how far ahead the lane is drawn. */
const LANE = 14;
const LANE_STEP = 2.5;
/** The ring starts to fill this many seconds before the wave. */
const CLOCK = 12;
const ARC = 60;

/** A running lane from the board to the take-off spot, a ring there that fills up until the wave comes. */
export class SurfGuideMarks {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Group;
  /** Fills up until the wave is here. */
  private readonly clock: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Chevrons that run from the board to where it has to go. */
  private readonly lane: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly put = new THREE.Object3D();
  private time = 0;
  private shown = 0;

  constructor() {
    const flat = (geometry: THREE.BufferGeometry, color: number, opacity: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      mesh.renderOrder = 7;
      return mesh;
    };
    this.ring = new THREE.Group();
    const outer = new THREE.RingGeometry(2.55, 3.05, ARC, 1, Math.PI / 2, -Math.PI * 2).rotateX(-Math.PI / 2);
    this.clock = flat(outer, STYLE.yellow, 1);
    const inner = new THREE.CircleGeometry(2.5, 40).rotateX(-Math.PI / 2);
    // A post with a flag, so the spot can also be seen from low cameras
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.4, 6).translate(0, 2.2, 0), new THREE.MeshBasicMaterial({ color: STYLE.cream }));
    const flagShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.9, 0.55), new THREE.Vector2(0, 1.15)]);
    const flag = new THREE.Mesh(new THREE.ShapeGeometry(flagShape).translate(0.05, 3.2, 0), new THREE.MeshBasicMaterial({ color: STYLE.brick, side: THREE.DoubleSide }));
    flag.name = "flag";
    this.ring.add(flat(outer.clone(), STYLE.cream, 0.4), flat(inner, STYLE.yellow, 0.14), post, flag, this.clock);

    // One chevron of the lane, lies flat and points along +Z
    const mark = new THREE.Shape([
      new THREE.Vector2(-0.72, 0), new THREE.Vector2(0, 0.62), new THREE.Vector2(0.72, 0),
      new THREE.Vector2(0.72, 0.42), new THREE.Vector2(0, 1.04), new THREE.Vector2(-0.72, 0.42),
    ]);
    this.lane = new THREE.InstancedMesh(new THREE.ShapeGeometry(mark).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), LANE);
    this.lane.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lane.frustumCulled = false;
    this.lane.renderOrder = 7;
    this.group.add(this.ring, this.lane);
  }

  /** `g` = null hides everything (standing on the wave, wipeout). */
  update(dt: number, sim: SurfWaveSim, g: SurfGuide | null, x: number, z: number, yaw: number, camera: THREE.Camera): void {
    this.time += dt;
    this.shown += ((g ? 1 : 0) - this.shown) * Math.min(1, dt * 7);
    this.group.visible = this.shown > 0.03;
    if (!g || !this.group.visible) {
      this.group.visible = false;
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
    this.ring.visible = g.phase === "go" || g.phase === "far" || g.phase === "wait";
    if (this.ring.visible) {
      const y = sim.heightAt(g.spotX, g.spotZ);
      this.ring.position.set(g.spotX, y + 0.12, g.spotZ);
      this.ring.scale.setScalar(1 + pulse * 0.05);
      const full = g.eta < 0 ? 0 : 1 - Math.min(1, g.eta / CLOCK);
      this.clock.geometry.setDrawRange(0, Math.round(full * ARC) * 6);
      this.clock.material.color.setHex(g.eta >= 0 && g.eta < 3 ? STYLE.brick : STYLE.yellow);
      const flag = this.ring.children[3]!;
      // Right there the post would only stand in the way
      flag.visible = this.ring.children[2]!.visible = g.dist > 6;
      flag.rotation.y = Math.atan2(camera.matrixWorld.elements[8]!, camera.matrixWorld.elements[10]!);
    }
    this.drawLane(sim, g, x, z, yaw);
  }

  /** To the spot in a soft curve; when it is time to paddle or dive, straight ahead in red. */
  private drawLane(sim: SurfWaveSim, g: SurfGuide, x: number, z: number, yaw: number): void {
    const toSpot = g.phase === "go" || g.phase === "far";
    const reach = toSpot ? g.dist - 3 : 12;
    this.lane.visible = g.phase !== "up" && g.phase !== "wait" && reach > 2;
    if (!this.lane.visible) return;
    this.lane.material.color.setHex(toSpot ? STYLE.yellow : STYLE.brick);
    const [ex, ez] = toSpot ? [g.spotX, g.spotZ] : [x + g.goX * 14, z + g.goZ * 14];
    const whole = Math.hypot(ex - x, ez - z);
    // Sets off the way the board points and bends round to the goal, so a turn shows as a turn
    const lead = Math.min(6, whole * 0.45);
    const cx = x + Math.sin(yaw) * lead;
    const cz = z + Math.cos(yaw) * lead;
    const flow = (this.time * (toSpot ? 1.1 : 2.2)) % 1;
    const length = Math.min(LANE, Math.floor(reach / LANE_STEP));
    const { put } = this;
    for (let i = 0; i < LANE; i += 1) {
      const far = 1.6 + (i + flow) * LANE_STEP;
      const t = far / Math.max(1, whole);
      // Grows out of the board and thins out at the far end
      const size = i >= length || t > 1 ? 0 : Math.min(1, (i + flow) * 0.9 + 0.1, (length - i - flow) * 0.6 + 0.1) * (toSpot ? 1 : 1.25);
      const k = 1 - t;
      const px = k * k * x + 2 * k * t * cx + t * t * ex;
      const pz = k * k * z + 2 * k * t * cz + t * t * ez;
      const dx = k * (cx - x) + t * (ex - cx);
      const dz = k * (cz - z) + t * (ez - cz);
      const d = Math.hypot(dx, dz) || 1;
      const y = size > 0 ? sim.heightAt(px, pz) : 0;
      const ahead = size > 0 ? sim.heightAt(px + dx / d, pz + dz / d) : 0;
      put.position.set(px, y + 0.22, pz);
      put.rotation.set(-Math.atan(ahead - y), Math.atan2(dx, dz), 0, "YXZ");
      put.scale.setScalar(Math.max(0.0001, size * this.shown));
      put.updateMatrix();
      this.lane.setMatrixAt(i, put.matrix);
    }
    this.lane.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    disposeObject3D(this.group);
  }
}

/** Direction in the picture, clockwise from "up": 0 = into the picture, 90° = right. */
export function pictureAngle(camera: THREE.Camera, dx: number, dz: number): number {
  const m = camera.matrixWorld.elements;
  // Camera looks along -Z of its own matrix; looking straight down its "up" axis takes over
  let fx = -m[8]!;
  let fz = -m[10]!;
  if (Math.hypot(fx, fz) < 0.2) {
    fx = m[4]!;
    fz = m[6]!;
  }
  const flat = Math.max(0.001, Math.hypot(fx, fz));
  return Math.atan2((dz * fx - dx * fz) / flat, (dx * fx + dz * fz) / flat);
}
