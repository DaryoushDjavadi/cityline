/** Spraying on walls: finding a place, the picture appearing under the can, and the policeman who may come by. */
import * as THREE from "three";
import { ART_SIZE } from "../../../shared/src/art.ts";
import { cellCoords, cellIndex, cellToWorld, CELL_SIZE, cityBlocked, policeStations, ServiceKind, worldToCell, type CityState, type WallTag } from "../../../shared/src/index.ts";
import { loopSound, playSfx, playSound } from "../audio/sfx.ts";
import { artTexture, artTint, whenArt } from "../render/artTextures.ts";
import { Officer, type OfficerAct } from "../render/officer.ts";
import { streetY } from "../render/roadTiles.ts";
import { fitTag, hangTag, tagMesh, wallHit, type TagSpot, type WallTags } from "../render/wallTags.ts";
import type { SolidMesh } from "./citySolids.ts";
import { beatPast, Patrol } from "./patrol.ts";

export interface GraffitiHost {
  city(): CityState;
  scene: THREE.Object3D;
  tags: WallTags;
  meshes(): readonly SolidMesh[];
  lift(x: number, z: number): number;
  night(): boolean;
  say(text: string): void;
  flash(text: string): void;
  save(tag: WallTag): boolean;
  drop(id: number): void;
  me(): string;
  /** For the friends; null = nobody is after us any more. */
  tell(cop: { x: number; z: number; yaw: number; act: OfficerAct } | null): void;
  /** Caught: off to the station. */
  caught(station: number): void;
}

export interface Walker { x: number; z: number; /** Feet. */ y: number; yaw: number }

/** The part of the picture that has paint on it, 0…1. */
function painted(from: HTMLCanvasElement): readonly [number, number, number, number] {
  const [w, h] = [48, 29];
  const small = document.createElement("canvas");
  [small.width, small.height] = [w, h];
  const g = small.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(from, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (data[(y * w + x) * 4 + 3]! > 12) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  return x1 > x0 ? [x0 / w, y0 / h, x1 / w, y1 / h] : [0, 0, 1, 1];
}

let cloud: THREE.CanvasTexture | null = null;
function soft(): THREE.CanvasTexture {
  if (cloud) return cloud;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const g = canvas.getContext("2d")!;
  const glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, "#fff");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, 32, 32);
  return (cloud = new THREE.CanvasTexture(canvas));
}

const REACH = 3.4;
const TIME = 5;
/** Size of a figure in the city. */
export const OFFICER_TALL = 1.86;

export class Graffiti {
  private spot: (TagSpot & { cell: number }) | null = null;
  private old: WallTag | null = null;
  private job: { art: string; spot: TagSpot & { cell: number }; done: number; mesh: ReturnType<typeof tagMesh>; canvas: HTMLCanvasElement; from: HTMLCanvasElement; map: THREE.CanvasTexture; drawn: number; area: readonly [number, number, number, number] } | null = null;
  private mist: THREE.Points | null = null;
  private patrol: Patrol | null = null;
  private officer: Officer | null = null;
  private told = 0;
  private hot = 0;
  private lastTag: { x: number; z: number; art: string } | null = null;
  /** To be washed off, once the city knows it. */
  private wash: { x: number; z: number; art: string; wait: number } | null = null;
  private heard = false;

  constructor(private readonly host: GraffitiHost) {}

  get spraying(): boolean { return this.job !== null; }
  get hunted(): boolean { return this.patrol?.state === "chase" || this.patrol?.state === "startle"; }
  get wall(): boolean { return this.spot !== null; }
  /** The picture right in front. */
  get here(): WallTag | null { return this.old && this.host.city().progress?.tags?.some((tag) => tag.id === this.old!.id) ? this.old : null; }

  /** What the button says at this place, null without a wall. Asked four times a second. */
  offer(who: Walker): string | null {
    if (this.job) return "Aufhören";
    this.spot = null;
    this.old = null;
    if (this.hunted) return null;
    const [dx, dz] = [-Math.sin(who.yaw), -Math.cos(who.yaw)];
    const y = who.y + 1.5;
    const hit = wallHit(this.host.meshes(), who.x, y, who.z, dx, dz, REACH);
    if (!hit || -(hit.nx * dx + hit.nz * dz) < 0.45) return null;
    this.old = this.host.tags.at(hit.x, y, hit.z);
    if (this.old) return "Graffiti";
    const cell = this.building(hit.x - hit.nx, hit.z - hit.nz) ?? this.building(hit.ox, hit.oz);
    if (cell === null) return null;
    const spot = fitTag(this.host.meshes(), hit, who.y);
    if (!spot) return null;
    this.spot = { ...spot, cell };
    return "Graffiti sprühen";
  }

  private building(x: number, z: number): number | null {
    const city = this.host.city();
    const at = worldToCell(city, x, z);
    if (!at) return null;
    const cell = cellIndex(city, at.x, at.y);
    return city.services[cell] !== ServiceKind.None || city.levels[cell]! > 0 ? cell : null;
  }

  /** Spray here; over an old picture the new one takes its place. */
  start(art: string): boolean {
    const old = this.here;
    const spot = this.spot ?? (old ? { ...old, ox: old.x, oz: old.z } : null);
    if (!spot || this.job) return false;
    const [w, h] = ART_SIZE.tag;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = tagMesh(map);
    mesh.material.polygonOffsetFactor = -4;
    hangTag(mesh, spot);
    this.host.scene.add(mesh);
    this.job = { art, spot, done: 0, mesh, canvas, from: artTexture(art, "tag")!.image as HTMLCanvasElement, map, drawn: 0, area: [0, 0, 1, 1] };
    this.heard = false;
    whenArt(art, "tag", () => {
      if (this.job) this.job.area = painted(this.job.from);
      this.puff(artTint(art), spot);
    });
    if (!this.patrol) this.send(spot);
    return true;
  }

  private puff(color: number, spot: TagSpot): void {
    if (!this.job) return;
    this.mist?.removeFromParent();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
    this.mist = new THREE.Points(geometry, new THREE.PointsMaterial({ color, map: soft(), size: 0.34, transparent: true, opacity: 0.22, depthWrite: false }));
    this.mist.frustumCulled = false;
    this.mist.position.set(spot.x, spot.y, spot.z);
    this.mist.rotation.y = spot.yaw;
    this.host.scene.add(this.mist);
  }

  /** Is there a station, somebody may be on his beat around here. */
  private send(spot: { x: number; z: number }): void {
    const city = this.host.city();
    const at = worldToCell(city, spot.x, spot.z);
    const stations = policeStations(city);
    if (!at || stations.length === 0) return;
    const near = Math.min(...stations.map((cell) => { const c = cellCoords(city, cell); return Math.hypot(c.x - at.x, c.y - at.y); }));
    if (Math.random() > (near < 12 ? 0.8 : near < 30 ? 0.6 : 0.4)) return;
    let road = -1;
    let best = 4;
    for (let y = at.y - 3; y <= at.y + 3; y += 1) for (let x = at.x - 3; x <= at.x + 3; x += 1) {
      if (x < 0 || y < 0 || x >= city.width || y >= city.height) continue;
      const cell = cellIndex(city, x, y);
      const d = Math.hypot(x - at.x, y - at.y);
      if (city.roads[cell] && d < best) [road, best] = [cell, d];
    }
    if (road < 0) return;
    const way = beatPast(city.roads, city.width, road, 4 + Math.floor(Math.random() * 3), Math.random);
    if (!way || way.length < 3) return;
    // On the pavement, always on his right
    const points = way.map((cell, i) => {
      const c = cellCoords(city, cell);
      const p = cellToWorld(city, c.x, c.y);
      const n = cellCoords(city, way[Math.min(i + 1, way.length - 1)]!);
      const l = cellCoords(city, way[Math.max(0, i - 1)]!);
      const [dx, dz] = [Math.sign(n.x - l.x), Math.sign(n.y - l.y)];
      const side = CELL_SIZE * 0.36;
      const spotAt = { x: p.x - dz * side, z: p.z + dx * side };
      return cityBlocked(city, spotAt.x, spotAt.z) ? p : spotAt;
    });
    this.patrol = new Patrol({ blocked: (x, z) => cityBlocked(this.host.city(), x, z), ground: (x, z) => streetY(this.host.city(), x, z), night: () => this.host.night() }, points);
    this.officer = new Officer(OFFICER_TALL);
    this.host.scene.add(this.officer.root);
  }

  stop(): void {
    const job = this.job;
    if (!job) return;
    this.job = null;
    job.mesh.removeFromParent();
    job.mesh.material.dispose();
    job.map.dispose();
    this.mist?.removeFromParent();
    this.mist?.geometry.dispose();
    this.mist = null;
  }

  /** Not on foot any more, or in another city. */
  leave(): void {
    this.stop();
    this.spot = null;
    this.old = null;
    this.away();
  }

  private away(): void {
    if (!this.patrol) return;
    this.officer?.dispose();
    this.officer = null;
    this.patrol = null;
    this.hot = 0;
    this.host.tell(null);
  }

  step(dt: number, who: Walker): void {
    this.hot = Math.max(0, this.hot - dt);
    if (this.job) this.spray(dt, who);
    if (this.wash) this.scrub(this.wash, dt);
    if (this.patrol) this.watch(dt, who);
  }

  private spray(dt: number, who: Walker): void {
    const job = this.job!;
    if (Math.hypot(job.spot.x - who.x, job.spot.z - who.z) > REACH + 1.4) {
      this.stop();
      this.host.say("Zu weit weg von der Wand. Das Graffiti ist nicht fertig.");
      return;
    }
    job.done = Math.min(1, job.done + dt / TIME);
    this.hot = 1.5;
    loopSound("spray", 0.8, 0.5 + 0.5 * Math.sin(job.done * 60));
    // The can goes back and forth from top to bottom
    const [w, h] = ART_SIZE.tag;
    const g = job.canvas.getContext("2d")!;
    const steps = 210;
    const until = Math.floor(job.done * steps);
    if (until > job.drawn) {
      for (; job.drawn < until; job.drawn += 1) {
        const [x, y] = this.can(job.drawn / steps);
        g.save();
        g.beginPath();
        g.arc(x * w, y * h, h * 0.045 + ((job.area[3] - job.area[1]) * h) / 8.5, 0, 7);
        g.clip();
        g.drawImage(job.from, 0, 0, w, h);
        g.restore();
      }
      job.map.needsUpdate = true;
    }
    if (this.mist) {
      const [x, y] = this.can(job.done);
      const pos = this.mist.geometry.getAttribute("position") as THREE.BufferAttribute;
      const wide = job.spot.w;
      for (let i = 0; i < pos.count; i += 1) {
        const a = Math.random() * 7;
        const r = Math.random() * 0.17;
        pos.setXYZ(i, (x - 0.5) * wide + Math.cos(a) * r, (0.5 - y) * wide * 0.6 + Math.sin(a) * r, 0.05 + Math.random() * 0.3);
      }
      pos.needsUpdate = true;
    }
    if (job.done < 1) {
      if (!this.heard) this.host.say(`Sprüht … ${Math.ceil((1 - job.done) * TIME)}`);
      return;
    }
    const { x, y, z, yaw, w: wide, cell } = job.spot;
    const saved = this.host.save({ id: 0, art: job.art, cell, x, y, z, yaw, w: wide, by: this.host.me() });
    this.stop();
    this.lastTag = saved ? { x, z, art: job.art } : null;
    if (saved) playSfx("place");
    this.host.say(saved ? this.patrol?.state === "beat" ? "Fertig! Jetzt schnell weg, bevor die Streife etwas merkt." : "Fertig! Alle in der Stadt sehen es." : "Das hat an dieser Wand nicht geklappt.");
  }

  private scrub(wash: { x: number; z: number; art: string; wait: number }, dt: number): void {
    const tag = this.host.city().progress?.tags?.find((one) => one.art === wash.art && Math.hypot(one.x - wash.x, one.z - wash.z) < 0.3);
    if (tag) this.host.drop(tag.id);
    // An older state may bring it back for a moment
    wash.wait -= tag ? 0 : dt;
    if (wash.wait < 6) this.wash = null;
  }

  private can(t: number): [number, number] {
    const rows = 5;
    const row = Math.min(rows - 1, Math.floor(t * rows));
    const along = Math.min(1, t * rows - row);
    const [x0, y0, x1, y1] = this.job!.area;
    return [x0 + (x1 - x0) * (row % 2 ? 1 - along : along), y0 + ((y1 - y0) * (row + 0.5)) / rows];
  }

  private watch(dt: number, who: Walker): void {
    const cop = this.patrol!;
    const before = cop.state;
    cop.step(dt, { ...who, guilty: this.hot > 0 });
    const act: OfficerAct = cop.state === "startle" || cop.state === "gaveUp" ? "stand" : cop.state === "chase" ? (cop.speed > 0.5 ? "run" : "stand") : "walk";
    this.officer!.pose(dt, cop.x, streetY(this.host.city(), cop.x, cop.z) + this.host.lift(cop.x, cop.z), cop.z, cop.yaw, cop.speed, act);
    this.told -= dt;
    if (this.told <= 0) {
      this.told = 0.16;
      this.host.tell({ x: cop.x, z: cop.z, yaw: cop.yaw, act });
    }
    const near = Math.hypot(cop.x - who.x, cop.z - who.z);
    if (this.job && !this.heard && cop.state === "beat" && near < 36) {
      this.heard = true;
      this.host.say("Schritte! Eine Streife kommt.");
    }
    if (cop.state === before) return;
    if (cop.state === "startle") {
      if (this.job) this.lastTag = null;
      this.stop();
      playSound("whistle", 1, 0);
      this.host.flash("Halt, Polizei! Lauf weg oder kletter aufs Dach!");
      this.host.say("Laufen: Umschalt halten. Auf ein Dach kommt er nicht hinterher.");
    } else if (cop.state === "gaveUp") {
      playSfx("achievement");
      this.host.flash("Abgehängt! Die Polizei gibt auf.");
      this.host.say("");
      this.lastTag = null;
    } else if (cop.state === "gone") this.away();
    else if (cop.state === "caught") {
      const last = this.lastTag;
      const city = this.host.city();
      this.lastTag = null;
      if (last) this.wash = { ...last, wait: 12 };
      this.away();
      playSfx("lose");
      this.host.say("");
      let best = -1;
      let bestD = Infinity;
      for (const cell of policeStations(city)) {
        const c = cellCoords(city, cell);
        const p = cellToWorld(city, c.x, c.y);
        const d = Math.hypot(p.x - who.x, p.z - who.z);
        if (d < bestD) [best, bestD] = [cell, d];
      }
      this.host.flash(last ? "Erwischt! Dein Graffiti wird weggeputzt und du stehst vor der Wache." : "Erwischt! Du stehst vor der Wache.");
      if (best >= 0) this.host.caught(best);
    }
  }
}
