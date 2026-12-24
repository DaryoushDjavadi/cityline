/**
 * Fotopunkte, Pannen und Mechaniker im Erlebnispark. Only draws what the sim decided (zoo state):
 * the camera posts beside the track of rides with a Fotopunkt (they flash when a train passes), a
 * red warning sign over broken rides, a sign over habitats with a running Schaufütterung and the
 * mechanics walking to a ride, working on it and walking home (zoo.jobs). Nothing feeds back.
 */
import { staffFigureParts } from "./staffFigure.ts";
import * as THREE from "three";
import {
  FLAT_INFO,
  PARK_SIZE,
  PARK_TILE,
  findPath,
  flatTiles,
  isBroken,
  jobPhase,
  parkRides,
  summarize,
  trackPath,
  type Coaster,
  type FlatRide,
  type MechJob,
  type ZooState,
} from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl } from "./models.ts";
import { SIGN_ASPECT, makeSign } from "./staffLayer.ts";

const HALF = (PARK_SIZE * PARK_TILE) / 2;
const WALK_Y = 0.08;
/** One sim tick is half a second. */
const TICK_SECONDS = 0.5;

const tileCenter = (tile: number): { x: number; z: number } => ({ x: ((tile % PARK_SIZE) + 0.5) * PARK_TILE - HALF, z: (Math.floor(tile / PARK_SIZE) + 0.5) * PARK_TILE - HALF });

interface PhotoCam {
  key: string;
  group: THREE.Group;
  flash: THREE.Mesh;
  ride: number;
  coaster: boolean;
  /** Arc position of the camera on the track (coasters) or the lap offset (flat rides). */
  s: number;
  flashLeft: number;
  lastS: number;
  clock: number;
  lap: number;
  running: boolean;
}

interface Marker {
  sprite: THREE.Sprite;
  x: number;
  y: number;
  z: number;
  phase: number;
}

interface Mechanic {
  group: THREE.Group;
  sign: THREE.Sprite;
  name: string;
  tool: THREE.Object3D;
}

interface RoutePlan {
  key: string;
  points: { x: number; z: number }[];
}

let warnTexture: THREE.CanvasTexture | null = null;
function warnSign(): THREE.CanvasTexture {
  if (warnTexture) return warnTexture;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, size, size);
  g.lineJoin = "round";
  g.fillStyle = "#16261f";
  g.strokeStyle = "#16261f";
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(128, 30);
  g.lineTo(226, 208);
  g.lineTo(30, 208);
  g.closePath();
  g.stroke();
  g.fill();
  g.strokeStyle = "#f4e8cf";
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(128, 46);
  g.lineTo(212, 198);
  g.lineTo(44, 198);
  g.closePath();
  g.stroke();
  g.fillStyle = "#f2c230";
  g.beginPath();
  g.moveTo(128, 56);
  g.lineTo(202, 192);
  g.lineTo(54, 192);
  g.closePath();
  g.fill();
  g.fillStyle = "#16261f";
  g.beginPath();
  g.roundRect(117, 94, 22, 56, 10);
  g.fill();
  g.beginPath();
  g.arc(128, 170, 12, 0, Math.PI * 2);
  g.fill();
  warnTexture = new THREE.CanvasTexture(canvas);
  warnTexture.colorSpace = THREE.SRGBColorSpace;
  warnTexture.anisotropy = 4;
  return warnTexture;
}

export class RideCareLayer {
  private readonly root = new THREE.Group();
  private cams: PhotoCam[] = [];
  private camKey = "";
  private markers: Marker[] = [];
  private markerKey = "";
  private shows: { sprite: THREE.Sprite; x: number; z: number }[] = [];
  private showKey = "";
  private readonly mechanics: Mechanic[] = [];
  private jobs: MechJob[] = [];
  private zoo: ZooState | null = null;
  private grid: Uint8Array = new Uint8Array(0);
  private tick = 0;
  private tickAt = 0;
  private clock = 0;
  private readonly plans = new Map<string, RoutePlan>();
  private readonly camGeometry: THREE.BufferGeometry;
  private readonly flashMaterial = new THREE.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.95, depthWrite: false });
  private readonly scratch = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, private readonly material: THREE.MeshStandardMaterial, private readonly low: boolean) {
    this.camGeometry = compose([
      cyl(0, 0.5, 0, 0.06, 1, 0x6a7078),
      box(0, 1.1, 0, 0.5, 0.34, 0.34, 0x2a2e36),
      cyl(0, 1.1, 0.26, 0.11, 0.2, 0x9cc4f2, { rx: Math.PI / 2 }),
      box(0, 1.38, 0, 0.32, 0.1, 0.18, 0xf2c22e),
      box(0.18, 1.26, 0.06, 0.1, 0.08, 0.1, 0xe24a32),
    ]);
    scene.add(this.root);
  }

  /** Take the sim state. Cheap when nothing relevant changed. */
  setState(zoo: ZooState, grid: Uint8Array, tick: number): void {
    if (tick !== this.tick) {
      this.tick = tick;
      this.tickAt = this.clock;
    }
    this.zoo = zoo;
    this.grid = grid;
    this.syncCams(zoo);
    this.syncMarkers(zoo);
    this.syncShows(zoo, tick);
    this.syncMechanics(zoo);
  }

  private syncCams(zoo: ZooState): void {
    const rides: { id: number; coaster?: Coaster; flat?: FlatRide; at: number; open: boolean }[] = [];
    for (const c of zoo.coasters ?? []) if (c.photo) rides.push({ id: c.id, coaster: c, at: c.photo.at, open: c.state === "open" && !isBroken(c) });
    for (const f of zoo.flats ?? []) if (f.photo) rides.push({ id: f.id, flat: f, at: 0, open: f.state === "open" && !isBroken(f) });
    const key = rides.map((r) => `${r.id}:${r.coaster ? `${r.coaster.station}.${r.coaster.dir}.${r.coaster.pieces.join("")}` : r.flat!.tile}:${r.at}`).join("|");
    if (key !== this.camKey) {
      this.camKey = key;
      for (const cam of this.cams) this.root.remove(cam.group);
      this.cams = [];
      for (const r of rides) this.addCam(r);
    }
    for (const r of rides) {
      const cam = this.cams.find((entry) => entry.ride === r.id);
      if (cam) cam.running = r.open;
    }
  }

  private addCam(r: { id: number; coaster?: Coaster; flat?: FlatRide; at: number }): void {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.camGeometry, this.material);
    body.castShadow = !this.low;
    group.add(body);
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), this.flashMaterial);
    flash.position.set(0, 1.1, 0.42);
    flash.visible = false;
    group.add(flash);
    let s = 0;
    let lap = 30;
    if (r.coaster) {
      const points = trackPath(r.coaster).points.filter((p) => p.piece === r.at);
      const p = points[Math.floor(points.length / 2)] ?? trackPath(r.coaster).points[0];
      if (!p) return;
      s = p.s;
      // Beside the track, on the right of the driving direction, looking at it.
      const lx = p.t[2];
      const lz = -p.t[0];
      const len = Math.hypot(lx, lz) || 1;
      const px = p.x + (lx / len) * 1.25;
      const pz = p.z + (lz / len) * 1.25;
      group.position.set(px, 0, pz);
      group.rotation.y = Math.atan2(-lx, -lz);
      const raise = Math.max(0, Math.min(9, p.y - 0.9));
      body.position.y = raise;
      flash.position.y += raise;
      if (raise > 0.5) {
        const post = new THREE.Mesh(compose([cyl(0, raise / 2, 0, 0.07, raise, 0x6a7078)]), this.material);
        group.add(post);
      }
    } else if (r.flat) {
      const tiles = flatTiles(r.flat.tile);
      const a = tileCenter(tiles[0]);
      const b = tileCenter(tiles[3] ?? tiles[0]);
      lap = FLAT_INFO[r.flat.kind].lap;
      // At the south-east corner, looking at the middle of the ride.
      const cx = (a.x + b.x) / 2;
      const cz = (a.z + b.z) / 2;
      group.position.set(cx + 2.35, 0, cz + 2.35);
      group.rotation.y = Math.atan2(-2.35, -2.35);
    }
    this.root.add(group);
    this.cams.push({ key: String(r.id), group, flash, ride: r.id, coaster: !!r.coaster, s, flashLeft: 0, lastS: -1, clock: r.id * 1.7, lap, running: false });
  }

  private syncMarkers(zoo: ZooState): void {
    const items: { x: number; y: number; z: number; id: number }[] = [];
    for (const c of zoo.coasters ?? []) {
      if (!isBroken(c)) continue;
      const p = trackPath(c).points[0];
      const at = p ? { x: p.x, z: p.z } : tileCenter(c.station);
      items.push({ ...at, y: 3.6, id: c.id });
    }
    for (const f of zoo.flats ?? []) {
      if (!isBroken(f)) continue;
      const tiles = flatTiles(f.tile);
      const a = tileCenter(tiles[0]);
      const b = tileCenter(tiles[3] ?? tiles[0]);
      items.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: f.kind === "tower" ? 11.4 : f.kind === "wheel" ? 6.2 : 4.4, id: f.id });
    }
    const key = items.map((item) => `${item.id}:${item.x.toFixed(1)}:${item.z.toFixed(1)}`).join("|");
    if (key === this.markerKey) return;
    this.markerKey = key;
    for (const m of this.markers) {
      this.root.remove(m.sprite);
      m.sprite.material.dispose();
    }
    this.markers = items.map((item) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: warnSign(), transparent: true, depthTest: false, depthWrite: false }));
      sprite.center.set(0.5, 0);
      sprite.renderOrder = 11;
      sprite.scale.set(1.5, 1.5, 1);
      this.root.add(sprite);
      return { sprite, x: item.x, y: item.y, z: item.z, phase: item.id * 0.7 };
    });
  }

  private syncShows(zoo: ZooState, tick: number): void {
    const running = zoo.habitats.filter((h) => typeof h.show === "number" && h.show > tick);
    const key = running.map((h) => h.cell).join(",");
    if (key === this.showKey) return;
    this.showKey = key;
    for (const s of this.shows) {
      this.root.remove(s.sprite);
      s.sprite.material.dispose();
    }
    this.shows = running.map((h) => {
      const sprite = makeSign("Schaufütterung");
      this.root.add(sprite);
      const c = tileCenter(h.cell);
      // Habitat is 5×5 tiles: its middle is two tiles further along both axes.
      return { sprite, x: c.x + PARK_TILE * 2, z: c.z + PARK_TILE * 2 };
    });
  }

  private mechanicFigure(): Mechanic {
    const group = new THREE.Group();
    // 0.143: real little figure — navy work trousers, orange shirt, yellow hard hat, tool belt with pouches.
    // 0.167: Unverwechselbarer Techniker/Mechaniker — kräftig blau-oranger Arbeitsanzug, Werkzeuggürtel,
    // leuchtend gelber Schutzhelm (Hardhat), großer Schraubenschlüssel rechts & roter Werkzeugkoffer links.
    const body = new THREE.Mesh(compose(staffFigureParts({
      trousers: 0x1e4d8c,
      shirt: 0xf07822,
      hat: { kind: "helmet", color: 0xffcc22 },
      belt: 0x4b321e,
      extra: [
        // Blaue Arbeits-Latzhose über dem orangen Hemd + Reflexstreifen
        box(0, 0.88, 0.02, 0.45, 0.32, 0.27, 0x1e4d8c),
        box(-0.15, 1.08, 0.14, 0.06, 0.24, 0.025, 0x1e4d8c),
        box(0.15, 1.08, 0.14, 0.06, 0.24, 0.025, 0x1e4d8c),
        box(0, 1.12, 0.145, 0.46, 0.055, 0.02, 0xfff2c2),
        // Leder-Werkzeuggürtel mit Taschen
        box(-0.2, 0.71, 0.12, 0.12, 0.14, 0.08, 0x6e4828),
        box(0.2, 0.71, 0.12, 0.12, 0.14, 0.08, 0x6e4828),
      ],
    })), this.material);
    body.castShadow = !this.low;
    group.add(body);
    // Großer metallischer Schraubenschlüssel rechts & roter Werkzeugkoffer links
    const tool = new THREE.Group();
    tool.add(new THREE.Mesh(compose([
      box(0, 0, 0, 0.085, 0.06, 0.64, 0xc2ccd6),
      box(0, 0, -0.18, 0.11, 0.08, 0.2, 0xd83b32),
      cyl(0, 0, 0.36, 0.12, 0.07, 0xc2ccd6, { rx: Math.PI / 2 }),
      box(0, 0, 0.45, 0.075, 0.08, 0.1, 0x2c2420),
    ]), this.material));
    tool.position.set(0.46, 0.8, 0.2);
    group.add(tool);
    group.add(new THREE.Mesh(compose([
      box(-0.42, 0.48, 0.06, 0.36, 0.22, 0.19, 0xdc362e),
      box(-0.42, 0.6, 0.06, 0.38, 0.035, 0.2, 0xa8251e),
      box(-0.42, 0.67, 0.06, 0.045, 0.09, 0.045, 0x2c2420),
      box(-0.42, 0.72, 0.06, 0.18, 0.035, 0.045, 0x2c2420),
      box(-0.42, 0.48, 0.16, 0.08, 0.05, 0.015, 0xf2c848),
    ]), this.material));
    group.scale.setScalar(1.12);
    group.visible = false;
    this.root.add(group);
    const sign = makeSign("Mechaniker");
    sign.visible = false;
    this.root.add(sign);
    return { group, sign, name: "", tool };
  }

  private syncMechanics(zoo: ZooState): void {
    const names = zoo.mechanics ?? [];
    this.jobs = zoo.jobs ?? [];
    while (this.mechanics.length > names.length) {
      const m = this.mechanics.pop()!;
      this.root.remove(m.group);
      this.root.remove(m.sign);
      m.sign.material.dispose();
    }
    while (this.mechanics.length < names.length) this.mechanics.push(this.mechanicFigure());
    for (let i = 0; i < names.length; i += 1) {
      const m = this.mechanics[i];
      if (m.name === names[i]) continue;
      m.name = names[i];
      m.sign.userData.text = "";
    }
  }

  /** Path (world points) from the gate to the ride's nearest access tile, cached per ride and layout. */
  private plan(job: MechJob): RoutePlan | null {
    const zoo = this.zoo;
    if (!zoo?.park) return null;
    const key = `${job.ride}:${this.grid.length}:${zoo.park.entrance}:${this.gridSum()}`;
    const hit = this.plans.get(String(job.ride));
    if (hit && hit.key === key) return hit;
    const summary = summarize(zoo.park, zoo.habitats, parkRides(zoo));
    const spot = summary.rides.find((ride) => ride.id === job.ride);
    let target = -1;
    let best = Infinity;
    for (const tile of spot?.access ?? []) {
      const d = summary.dist[tile];
      if (d >= 0 && d < best) {
        best = d;
        target = tile;
      }
    }
    if (target < 0) return null;
    const route = findPath(summary.grid, zoo.park.entrance, target);
    if (!route) return null;
    const plan: RoutePlan = { key, points: route.map((tile) => tileCenter(tile)) };
    this.plans.set(String(job.ride), plan);
    return plan;
  }

  private gridSum(): number {
    let sum = 0;
    for (let i = 0; i < this.grid.length; i += 7) sum = (sum * 31 + this.grid[i]) | 0;
    return sum;
  }

  /** Time in ticks including the part of the current tick that already passed. */
  private tickNow(): number {
    return this.tick + Math.max(0, Math.min(1, (this.clock - this.tickAt) / TICK_SECONDS));
  }

  update(dt: number, camera: THREE.PerspectiveCamera | undefined, trainS: (id: number) => number): void {
    this.clock += dt;
    // Photo flashes: the train passes the camera (coasters), or every few seconds on a running flat ride.
    for (const cam of this.cams) {
      cam.flashLeft = Math.max(0, cam.flashLeft - dt);
      if (cam.running) {
        if (cam.coaster) {
          const s = trainS(cam.ride);
          if (s >= 0 && cam.lastS >= 0 && cam.lastS <= cam.s && s >= cam.s && s - cam.lastS < 6) cam.flashLeft = 0.22;
          cam.lastS = s;
        } else {
          cam.clock += dt;
          if (cam.clock >= cam.lap * 0.5) {
            cam.clock = 0;
            cam.flashLeft = 0.22;
          }
        }
      }
      cam.flash.visible = cam.flashLeft > 0;
    }
    for (const m of this.markers) {
      m.sprite.position.set(m.x, m.y + Math.abs(Math.sin(this.clock * 3 + m.phase)) * 0.35, m.z);
      const k = this.scale(camera, m.x, m.y, m.z, 1.4);
      m.sprite.scale.set(k, k, 1);
    }
    for (const s of this.shows) {
      s.sprite.position.set(s.x, 4.2, s.z);
      const h = this.scale(camera, s.x, 4.2, s.z, 1.1);
      s.sprite.scale.set(h * SIGN_ASPECT * 0.5, h * 0.5, 1);
    }
    const now = this.tickNow();
    const byMech = new Map<number, MechJob>();
    for (const job of this.jobs) byMech.set(job.mech, job);
    this.mechanics.forEach((m, i) => {
      const job = byMech.get(i);
      const plan = job ? this.plan(job) : null;
      if (!job || !plan || plan.points.length === 0) {
        m.group.visible = false;
        m.sign.visible = false;
        return;
      }
      const t = now - job.start;
      let along = 0;
      let working = false;
      if (t < job.travel) along = t / job.travel;
      else if (t < job.travel + job.work) {
        along = 1;
        working = true;
      } else along = Math.max(0, 1 - (t - job.travel - job.work) / job.travel);
      if (jobPhase(job, Math.floor(now)) === "over") {
        m.group.visible = false;
        m.sign.visible = false;
        return;
      }
      const pts = plan.points;
      const f = along * (pts.length - 1);
      const k = Math.min(pts.length - 2, Math.floor(f));
      const a = pts[Math.max(0, k)];
      const b = pts[Math.min(pts.length - 1, k + 1)] ?? a;
      const u = pts.length > 1 ? f - k : 0;
      const x = a.x + (b.x - a.x) * u;
      const z = a.z + (b.z - a.z) * u;
      m.group.visible = true;
      const stepping = !working;
      const cadence = 7.6 + ((i * 1.19) % 1.4);
      const mPhase = i * 2.31;
      const stepBob = stepping ? Math.abs(Math.sin(this.clock * cadence + mPhase)) * 0.07 : Math.sin(this.clock * 2.2 + mPhase) * 0.012;
      m.group.position.set(x, WALK_Y + stepBob, z);
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const home = t >= job.travel + job.work;
      const way = home ? -1 : 1;
      const baseYaw = Math.abs(dx) + Math.abs(dz) > 1e-4 ? Math.atan2(way * dx, way * dz) : m.group.rotation.y;
      const workCycle = (this.clock * 0.65 + mPhase) % 3.2;
      const wrenching = working && workCycle < 2.2;
      const inspectYaw = working && !wrenching ? Math.sin(this.clock * 2.1 + mPhase) * 0.35 : 0;
      const leanX = wrenching ? 0.14 + Math.sin(this.clock * 9.5 + mPhase) * 0.04 : 0;
      const rollZ = stepping ? Math.sin(this.clock * cadence + mPhase) * 0.045 : 0;
      m.group.rotation.order = "YXZ";
      m.group.rotation.set(leanX, baseYaw + inspectYaw, rollZ);
      m.tool.rotation.z = wrenching ? Math.sin(this.clock * 10.5 + mPhase) * 0.72 : working ? -0.15 : -0.3 + Math.sin(this.clock * cadence + mPhase) * 0.12;
      m.tool.rotation.x = wrenching ? Math.sin(this.clock * 10.5 + mPhase + 1) * 0.32 : 0;
      const label = m.name ? `Mechaniker ${m.name}` : "";
      m.sign.visible = label.length > 0;
      if (label && m.sign.userData.text !== label) {
        const fresh = makeSign(label);
        m.sign.material.map = fresh.material.map;
        m.sign.material.needsUpdate = true;
        m.sign.userData.text = label;
        fresh.material.dispose();
      }
      m.sign.position.set(x, 2.2, z);
      const h = this.scale(camera, x, 2.2, z, 0.5);
      m.sign.scale.set(h * SIGN_ASPECT, h, 1);
    });
  }

  /** World size that looks about the same on screen at any zoom. */
  private scale(camera: THREE.PerspectiveCamera | undefined, x: number, y: number, z: number, base: number): number {
    if (!camera) return base;
    const dist = camera.position.distanceTo(this.scratch.set(x, y, z));
    return Math.max(0.6, Math.min(2.6, dist * 0.022)) * base * 0.8;
  }

  /** World positions of the working mechanics (tests). */
  mechanicSpots(): { name: string; x: number; z: number }[] {
    return this.mechanics.filter((m) => m.group.visible).map((m) => ({ name: m.name, x: m.group.position.x, z: m.group.position.z }));
  }

  stats(): { cams: number; markers: number; shows: number; mechanics: number } {
    return { cams: this.cams.length, markers: this.markers.length, shows: this.shows.length, mechanics: this.mechanics.filter((m) => m.group.visible).length };
  }

  dispose(): void {
    this.scene.remove(this.root);
    this.camGeometry.dispose();
    this.flashMaterial.dispose();
    for (const m of this.markers) m.sprite.material.dispose();
    for (const s of this.shows) s.sprite.material.dispose();
    for (const m of this.mechanics) m.sign.material.dispose();
  }
}

