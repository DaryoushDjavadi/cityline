/**
 * Draws the people on the water: surfers, the jetski that pulls one of them, a wakeboard boat with its rider.
 * Close to the camera they are full figures, further away one frozen shape per pose, and out of sight nothing moves.
 */
import * as THREE from "three";
import { type CityState } from "../../../shared/src/index.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { buildWakeboardBoatRig, findOpenWaterLoop } from "../walk/wakeboardBoat.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { buildBoardModel } from "./boardModel.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { jetskiShape } from "./jetskiModel.ts";
import { SurfCrew, type NpcSurfer } from "./npcSurf.ts";
import { WakeCrew } from "./npcWake.ts";
import { routeLoop } from "../walk/wakeCourse.ts";
import { buildLifeVest } from "./riderGear.ts";
import { RiderAnimator } from "./riderRig.ts";
import { bakeFigure } from "./skiLiftModels.ts";
import { PointPool, type SurfWavesLayer } from "./surfWaves.ts";

/** Nobody further away than this moves. */
const NEAR = 560;
/** Full figures up to here, at most `ACTORS` at once. */
const CLOSE = 85;
const ACTORS = 4;
const LOOKS = 3;
const SCALE = 0.92;
const BOARDS = [
  { base: "#f4e7c9", a: "#e2452b", b: "#f2b33d", ink: "#3a343d" },
  { base: "#1f7f8c", a: "#f4e7c9", b: "#f2b33d", ink: "#10201b" },
  { base: "#f2b33d", a: "#5c4a57", b: "#e2452b", ink: "#3a343d" },
] as const;

interface Actor { root: THREE.Group; pivot: THREE.Group; avatar: THREE.Group; animator: RiderAnimator; surf: boolean; look: number; owner: object | null }

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function buildActor(look: number, surf: boolean): Actor {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const board = buildBoardModel(surf
    ? { length: 2.1, width: 0.55, thickness: 0.05, rocker: 0.16, flat: 0.4, sidecut: -0.04, print: "waves", colors: BOARDS[look % LOOKS]! }
    : { length: 1.76, width: 0.52, thickness: 0.04, rocker: 0.13, flat: 0, sidecut: 0.04, print: "waves", colors: BOARDS[(look + 1) % LOOKS]! });
  board.position.y = 0.02;
  pivot.add(board);
  const avatar = buildAvatarRig({ ...defaultAvatarForSeed(`water-${surf ? "s" : "w"}${look}`), bottomStyle: "shorts", shirtStyle: "tee" }, { articulated: true, detail: 0.5 });
  avatar.scale.setScalar(SCALE);
  avatar.position.set(0, 0.07, 0);
  avatar.rotation.y = -Math.PI / 2;
  if (!surf) ((avatar.userData.body as THREE.Group | undefined) ?? avatar).add(buildLifeVest(0xf2b33d, 0xf7ecd2));
  pivot.add(avatar);
  return { root, pivot, avatar, surf, look, owner: null, animator: new RiderAnimator(avatar, { front: 1, footY: surf ? 0.015 : 0.03, stance: surf ? 0.33 : 0.28, scale: SCALE }) };
}

/** Lying on the board and standing on it are two places of the same figure. */
function layDown(actor: Actor, stand: number): void {
  if (!actor.surf) return;
  actor.avatar.position.set(0, lerp(0.075, 0.09, stand), lerp(-0.56, -0.1, stand));
  actor.avatar.rotation.set(lerp(Math.PI * 0.47, 0, stand), lerp(0, -Math.PI / 2, stand), 0);
}

const frozen = new Map<string, THREE.BufferGeometry>();
function farShape(look: number, stand: boolean): THREE.BufferGeometry {
  const key = `${look}${stand}`;
  let shape = frozen.get(key);
  if (!shape) {
    const actor = buildActor(look, true);
    layDown(actor, stand ? 1 : 0);
    for (let i = 0; i < 30; i += 1) actor.animator.update(1 / 30, { mode: "ride", boardY: 0, lean: 0.3, roll: 0, speed: 0.5, airborne: false, stand: stand ? 1 : 0, paddle: 0.8, paddling: false });
    shape = bakeFigure(actor.root);
    disposeObject3D(actor.root);
    frozen.set(key, shape);
  }
  return shape;
}

let boatShape: THREE.BufferGeometry | null = null;

export class WaterPeopleLayer {
  readonly group = new THREE.Group();
  crews: SurfCrew[] = [];
  wake: WakeCrew | null = null;
  /** The player on the water: others keep out of the way. */
  player: { x: number; z: number } | null = null;
  /** The player wakeboards: that boat is enough. */
  playerWakes = false;
  /** Where people are, for the jetskis that cruise around. */
  readonly places: { x: number; z: number }[] = [];
  private surf: SurfWavesLayer | null = null;
  private key = "";
  private loopKey = "";
  private loop: { x: number; z: number }[] = [];
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  private readonly far = new Map<string, THREE.InstancedMesh>();
  private skis: THREE.InstancedMesh | null = null;
  private boat: THREE.Mesh | null = null;
  private readonly actors: Actor[] = [];
  private readonly drops = new PointPool(420, 0.4, 0.8, 8.5, 0.6);
  private readonly ropes: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly ropePos = new Float32Array(8 * 6);
  private readonly dummy = new THREE.Object3D();
  private readonly ball = new THREE.Sphere(new THREE.Vector3(), 3);
  private readonly frustum = new THREE.Frustum();
  private readonly viewProj = new THREE.Matrix4();
  private readonly hand = new THREE.Vector3();

  constructor() {
    this.group.name = "water-people";
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.ropePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.ropes = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf4e7c9 }));
    this.ropes.frustumCulled = false;
    this.group.add(this.drops.points, this.ropes);
    this.group.visible = false;
  }

  /** Who is out there. A bigger town has more of them. */
  sync(city: CityState, surf: SurfWavesLayer, people: number): void {
    this.surf = surf;
    const breaks = surf.sims.filter((sim) => !sim.calm);
    const size = people < 20 ? 0 : people < 150 ? 1 : people < 600 ? 2 : 3;
    const land = `${city.gen?.seed ?? 0}:${city.width}x${city.height}`;
    const route = city.progress?.routes?.[0];
    const way = `${land}|${route?.points.join() ?? ""}`;
    const key = `${way}|${size}|${breaks.map((sim) => Math.round(sim.spot.originX) + (sim.monster ? "m" : "") + (sim.pierSpan ? "p" : "")).join()}`;
    if (key === this.key && breaks.every((sim) => (size === 0 && !sim.pierSpan) || this.crews.some((crew) => crew.sim === sim))) return;
    this.key = key;
    for (const actor of this.actors) this.release(actor);
    // The giants run too fast for paddling alone: the jetski pulls there
    const towed = breaks.find((sim) => sim.monster) ?? breaks[0];
    this.crews = breaks.flatMap((sim, i) => {
      const n = sim.pierSpan ? Math.max(4, size) : i === 0 ? size : Math.min(2, size);
      return n > 0 ? [new SurfCrew(sim, n, sim === towed && size >= 2)] : [];
    });
    if (size >= 2) {
      // They like the round the players laid
      if (way !== this.loopKey) this.loop = route ? routeLoop(route) : findOpenWaterLoop(city, -1);
      this.loopKey = way;
      if (this.wake) this.group.remove(this.wake.trail.mesh);
      this.wake = new WakeCrew(this.loop, (x, z) => this.surf?.swellAt(x, z) ?? 0);
      this.wake.trail.mesh.visible = false;
      this.group.add(this.wake.trail.mesh);
    } else if (this.wake) {
      this.group.remove(this.wake.trail.mesh);
      this.wake = null;
    }
  }

  private release(actor: Actor): void {
    actor.owner = null;
    actor.root.visible = false;
  }

  /** The figure that belongs to this person, or a free one. */
  private actorFor(owner: object, look: number, surf: boolean): Actor | null {
    const mine = this.actors.find((a) => a.owner === owner);
    if (mine) return mine;
    let free = this.actors.find((a) => a.owner === null && a.surf === surf && a.look === look) ?? null;
    if (!free && this.actors.length < ACTORS + LOOKS) {
      free = buildActor(look, surf);
      this.actors.push(free);
      this.group.add(free.root);
    }
    if (free) {
      free.owner = owner;
      free.root.visible = true;
    }
    return free;
  }

  update(dt: number, night: number, camera?: THREE.Camera): void {
    const show = (this.crews.length > 0 || this.wake !== null) && night < 0.6;
    this.group.visible = show;
    this.places.length = 0;
    if (!show || !camera) return;
    const eye = camera.position;
    const move = Math.min(dt, 0.05);
    this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const mesh of this.far.values()) mesh.count = 0;
    if (this.skis) this.skis.count = 0;
    let ropes = 0;
    const rope = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
      if (ropes < 8) this.ropePos.set([ax, ay, az, bx, by, bz], ropes++ * 6);
    };
    const people: { s: NpcSurfer; away: number; look: number }[] = [];
    for (const crew of this.crews) {
      const { spot } = crew.sim;
      const away = Math.hypot(spot.originX - eye.x, eye.y, spot.originZ - eye.z);
      if (away > NEAR) continue;
      if (move > 0) crew.step(move, this.player);
      for (const s of crew.surfers) {
        people.push({ s, away: Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z), look: s.slot % LOOKS });
        this.places.push(s);
      }
      if (crew.ski) {
        this.drawSki(crew.ski);
        this.places.push(crew.ski);
        const s = crew.surfers[crew.surfers.length - 1]!;
        if (s.state === "towIn" || s.state === "towOut") {
          const k = crew.ski;
          rope(k.x - Math.sin(k.yaw) * 1.2, k.y + 0.55, k.z - Math.cos(k.yaw) * 1.2, s.x + Math.sin(s.yaw) * 0.45, s.y + 0.35 + s.stand * 0.6, s.z + Math.cos(s.yaw) * 0.45);
        }
      }
    }
    people.sort((a, b) => a.away - b.away);
    const full = new Set<object>();
    people.forEach((p, i) => { if (i < ACTORS && p.away < CLOSE) full.add(p.s); });
    if (this.wake) full.add(this.wake);
    for (const actor of this.actors) if (actor.owner && !full.has(actor.owner)) this.release(actor);
    for (const { s, away, look } of people) {
      if (s.splash > 0 && away < 220) this.splash(s.x, s.y, s.z, s.splash);
      else if (s.state === "ride" && !s.air && away < 160 && Math.random() < move * 26) {
        this.drops.emit(s.x - Math.sin(s.yaw) * 0.8, s.y + 0.1, s.z - Math.cos(s.yaw) * 0.8, (Math.random() - 0.5) * 2, 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 2, 0.6);
      }
      this.ball.center.set(s.x, s.y, s.z);
      const seen = this.frustum.intersectsSphere(this.ball);
      const actor = full.has(s) ? this.actorFor(s, look, true) : null;
      if (actor) {
        actor.root.visible = seen;
        if (seen) this.poseSurfer(actor, s, move);
      } else if (seen) this.drawFar(s, look);
    }
    this.updateWake(move, eye, rope);
    for (const mesh of this.far.values()) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.skis) {
      this.skis.visible = this.skis.count > 0;
      if (this.skis.visible) this.skis.instanceMatrix.needsUpdate = true;
    }
    this.ropes.visible = ropes > 0;
    if (ropes > 0) {
      this.ropes.geometry.setDrawRange(0, ropes * 2);
      this.ropes.geometry.getAttribute("position").needsUpdate = true;
    }
    this.drops.mat.color.setScalar(1 - night * 0.6);
    if (dt > 0) this.drops.update(dt);
  }

  private poseSurfer(actor: Actor, s: NpcSurfer, dt: number): void {
    actor.root.position.set(s.x, s.y, s.z);
    actor.root.rotation.set(0, s.yaw + s.spin, 0);
    const roll = s.state === "crash" ? Math.sin(s.timer * 5) * 1.4 * Math.exp(-s.timer * 0.8) : s.lean * -0.42 * s.stand;
    actor.pivot.rotation.set(s.pitch, 0, roll);
    layDown(actor, s.stand);
    actor.animator.update(Math.max(0.001, dt), {
      mode: s.state === "crash" ? "crash" : "ride", boardY: s.y, lean: s.lean, roll, speed: Math.min(1, s.speed / 11), airborne: s.air, airTime: s.airTime, vy: s.vy,
      spinRate: s.air ? 6.4 : 0, grab: s.air && s.slot % 2 === 1 ? "indy" : "none", stand: s.state === "crash" ? 1 : s.stand, paddle: s.stroke, paddling: s.state === "paddle" || s.state === "back",
    });
  }

  private drawFar(s: NpcSurfer, look: number): void {
    const stand = s.stand > 0.5 && s.state !== "crash";
    const key = `${look}${stand}`;
    let mesh = this.far.get(key);
    if (!mesh) {
      mesh = new THREE.InstancedMesh(farShape(look, stand), this.solid, 16);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.far.set(key, mesh);
      this.group.add(mesh);
    }
    if (mesh.count >= 16) return;
    const o = this.dummy;
    o.position.set(s.x, s.y, s.z);
    o.rotation.set(s.pitch, s.yaw + s.spin, s.lean * -0.42 * s.stand, "YXZ");
    o.scale.setScalar(1);
    o.updateMatrix();
    mesh.setMatrixAt(mesh.count++, o.matrix);
  }

  private drawSki(ski: { x: number; y: number; z: number; yaw: number; pitch: number; lean: number; speed: number }): void {
    if (!this.skis) {
      this.skis = new THREE.InstancedMesh(jetskiShape(1), this.solid, 4);
      this.skis.frustumCulled = false;
      this.group.add(this.skis);
    }
    const o = this.dummy;
    o.position.set(ski.x, ski.y, ski.z);
    o.rotation.set(ski.pitch, ski.yaw, ski.lean, "YXZ");
    o.scale.setScalar(1.12);
    o.updateMatrix();
    this.skis.setMatrixAt(this.skis.count++, o.matrix);
    if (ski.speed > 5 && Math.random() < 0.5) this.drops.emit(ski.x - Math.sin(ski.yaw) * 1.6, ski.y + 0.15, ski.z - Math.cos(ski.yaw) * 1.6, (Math.random() - 0.5) * 2, 2.4 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.7);
  }

  private updateWake(dt: number, eye: THREE.Vector3, rope: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => void): void {
    const { wake } = this;
    const away = wake ? Math.hypot(wake.state.x - eye.x, eye.y, wake.state.z - eye.z) : Infinity;
    const on = wake !== null && !this.playerWakes && away < 330;
    if (this.boat) this.boat.visible = on;
    if (wake) wake.trail.mesh.visible = on;
    const actor = wake && this.actors.find((a) => a.owner === wake);
    if (!wake || !on) {
      if (actor) this.release(actor);
      return;
    }
    if (dt > 0) wake.step(dt);
    if (!this.boat) {
      if (!boatShape) {
        const rig = buildWakeboardBoatRig();
        boatShape = bakeFigure(rig.root);
        disposeObject3D(rig.root);
      }
      this.boat = new THREE.Mesh(boatShape, this.solid);
      this.boat.rotation.order = "YXZ";
      this.group.add(this.boat);
    }
    const b = wake.state;
    this.boat.position.set(b.x, b.y, b.z);
    this.boat.rotation.set(-b.pitch - wake.hull.tilt, b.yaw, b.roll);
    this.places.push(b, wake.rider);
    const r = wake.rider;
    if (r.splash > 0 && away < 260) this.splash(r.x, r.y, r.z, r.splash);
    const figure = away < 200 ? this.actorFor(wake, 0, false) : null;
    if (!figure) return;
    figure.root.visible = true;
    figure.root.position.set(r.x, r.y - (r.down ? 0.15 : 0), r.z);
    figure.root.rotation.set(0, r.yaw + r.spin, 0);
    const roll = -r.lean * 0.45;
    figure.pivot.rotation.set(r.down ? -1 : -r.flip * Math.PI * 2, 0, roll);
    // The turning point of a backflip is the belly, not the board
    figure.pivot.position.y = r.flip > 0 ? 0.9 * (1 - Math.cos(r.flip * Math.PI * 2)) : 0;
    figure.animator.update(Math.max(0.001, dt), { mode: r.down ? "crash" : "ride", boardY: r.y, lean: r.lean, roll, speed: 0.7, airborne: r.air, airTime: r.airTime, vy: r.vy, spinRate: r.spinRate, flip: r.flip, grab: r.grab ? "indy" : "none", handle: r.down ? null : this.hand.set(0.32, 0.95, 0.24) });
    if (!r.down) rope(b.towerWorld.x, b.towerWorld.y, b.towerWorld.z, r.x + Math.sin(r.yaw) * 0.4, r.y + 0.95, r.z + Math.cos(r.yaw) * 0.4);
  }

  private splash(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const power = 1.6 + Math.random() * 1.6;
      this.drops.emit(x + Math.sin(a) * 0.5, y + 0.1, z + Math.cos(a) * 0.5, Math.sin(a) * power, power * 1.4, Math.cos(a) * power, 0.9);
    }
  }
}
