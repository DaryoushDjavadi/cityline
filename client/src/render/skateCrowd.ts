/** People skating in the skate park or at the free ramps the camera looks at, and those who watch. Same body as the player's, only the head is different. */
import * as THREE from "three";
import { pieceTurn, skateHeight, skateLines, type SkatePiece, type SkateSite } from "../../../shared/src/index.ts";
import { SkateBody, type SkateInput, type SkateWorld } from "../walk/skatePhysics.ts";
import { SkateFigure } from "../walk/skateFigure.ts";
import { gesturePose } from "../walk/gestures.ts";
import { SKATE_TRICKS, type SkateTrickId } from "../walk/skateTricks.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { SKATE_SCALE } from "./skateRider.ts";

/** Nobody is drawn farther away than this. */
const NEAR = 210;
const TRICKS: SkateTrickId[] = ["kickflip", "heelflip", "shove", "varial"];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, k: number): number => Math.max(-k, Math.min(k, v));

/** Ramps, rails and boxes standing together in the street. Unlike in a park, all numbers are metres of the world. */
export interface StreetSpot {
  pieces: readonly SkatePiece[];
  x: number;
  z: number;
  bounds: SkateSite["bounds"];
}

/** The group of free pieces around the one closest to a point. */
export function streetSpot(pieces: readonly SkatePiece[], x: number, z: number): StreetSpot | null {
  let first: SkatePiece | null = null;
  let best = Infinity;
  for (const p of pieces) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < best) [best, first] = [d, p];
  }
  if (!first) return null;
  const group = pieces.filter((p) => Math.hypot(p.x - first.x, p.z - first.z) < 20);
  const xs = group.map((p) => p.x);
  const zs = group.map((p) => p.z);
  const bounds = { x0: Math.min(...xs) - 9, x1: Math.max(...xs) + 9, z0: Math.min(...zs) - 9, z1: Math.max(...zs) + 9 };
  return { pieces: group, x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2, bounds };
}

/** Paths from one ramp to the one facing it, as [turned a quarter, position across]. */
export function skateLanes(site: SkateSite): [boolean, number][] {
  const out: [boolean, number][] = [];
  const ramps = site.pieces.filter((p) => p.k === "quarter" || p.k === "vert" || p.k.startsWith("mini_"));
  for (const [up, down, turned] of [[0, 4, false], [2, 6, true]] as const) {
    for (const p of ramps) {
      const across = turned ? p.z : p.x;
      if (p.r !== up || !ramps.some((q) => q.r === down && Math.abs((turned ? q.z : q.x) - across) < 1.5)) continue;
      // Stairs and boxes in the way are only fun for the player
      let free = true;
      let last = 0;
      for (let v = -13; v <= 13 && free; v += 0.2) {
        const h = turned ? skateHeight(site.pieces, v, across) : skateHeight(site.pieces, across, v);
        if (Math.abs(h - last) > 0.24) free = false;
        last = h;
      }
      if (free) out.push([turned, across]);
    }
  }
  return out;
}

/** A city that comes fresh from the server has new lists with the same pieces in them. */
const same = (a: SkateSite | null, b: SkateSite | null): boolean =>
  a === b || (a !== null && b !== null && a.cell === b.cell && a.y === b.y && a.ext.join() === b.ext.join() && (a.pieces === b.pieces || JSON.stringify(a.pieces) === JSON.stringify(b.pieces)));

const SIDES = [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]] as const;

class Skater {
  readonly body: SkateBody;
  readonly figure: SkateFigure;
  private plan: "stall" | "grab" | "spin" | "flip" | "none" = "none";
  private wait = 2;
  private aim = { x: 0, z: 0, left: 0 };
  private wasAir = false;
  /** Way out after a wall: heading and seconds left. */
  private out = { yaw: 0, left: 0 };
  private spot = { x: 0, z: 0, since: 0 };

  /** Did something worth a hand. */
  shone = false;

  constructor(world: SkateWorld, private readonly lanes: [boolean, number][], private lane: number, seed: number, private readonly spot0: StreetSpot | null = null) {
    this.body = new SkateBody(world);
    if (spot0) {
      const at = this.freeSpot(seed);
      this.body.place(at.x, at.z, at.yaw);
      this.figure = new SkateFigure(defaultAvatarForSeed(`skater-${seed}`), at.yaw, 0.5);
      this.wait = 1 + (seed % 4);
      return;
    }
    const way = lanes[lane];
    const [x, z] = way ? (way[0] ? [seed % 7 - 3, way[1]] : [way[1], seed % 7 - 3]) : [seed % 11 - 5, seed % 7 - 3];
    this.body.place(x, z, way?.[0] ? Math.PI / 2 : 0);
    this.figure = new SkateFigure(defaultAvatarForSeed(`skater-${seed}`), 0, 0.5);
    this.wait = 1 + (seed % 4);
  }

  /** Bare ground between the pieces, with the way to the closest one ahead. */
  private freeSpot(seed: number): { x: number; z: number; yaw: number } {
    const s = this.spot0!;
    for (let n = 0; n < 40; n += 1) {
      const a = (seed + n) * 2.4;
      const r = 3 + ((seed * 7 + n * 3) % 9);
      const x = s.x + Math.sin(a) * r;
      const z = s.z + Math.cos(a) * r;
      if (!this.body.world.blocked(x, z) && s.pieces.every((p) => Math.hypot(p.x - x, p.z - z) > 3.2)) return { x, z, yaw: Math.atan2(s.x - x, s.z - z) };
    }
    return { x: s.x, z: s.z, yaw: 0 };
  }

  /** Next thing to ride to: run up in front of a piece, then right over it; now and then just somewhere. */
  private through: { x: number; z: number } | null = null;
  private nextAim(): void {
    const s = this.spot0;
    if (!s) {
      this.aim = { x: (Math.random() - 0.5) * 28, z: (Math.random() - 0.5) * 28, left: 7 };
      return;
    }
    if (this.through) {
      this.aim = { ...this.through, left: 5 };
      this.through = null;
      return;
    }
    const { bounds: b } = s;
    const p = Math.random() < 0.75 ? s.pieces[Math.floor(Math.random() * s.pieces.length)] : undefined;
    if (!p) {
      this.aim = { x: b.x0 + 2 + Math.random() * (b.x1 - b.x0 - 4), z: b.z0 + 2 + Math.random() * (b.z1 - b.z0 - 4), left: 7 };
      return;
    }
    // Ramps rise towards their far side
    const { sin, cos } = pieceTurn(p);
    this.aim = { x: p.x - sin * 7.5, z: p.z - cos * 7.5, left: 7 };
    this.through = { x: p.x + sin * 7, z: p.z + cos * 7 };
  }

  /** Metres of free way in a direction; ramps are free, their side walls, stairs and the fence are not. */
  private room(yaw: number): number {
    const { x, z, world } = this.body;
    const sin = Math.sin(yaw) * 0.25;
    const cos = Math.cos(yaw) * 0.25;
    let last = world.height(x, z);
    for (let k = 1; k <= 24; k += 1) {
      const px = x + sin * k;
      const pz = z + cos * k;
      const h = world.height(px, pz);
      if (h - last > 0.45 || world.blocked(px, pz)) return (k - 1) * 0.25;
      last = h;
    }
    return 6;
  }

  /** Shoulders stay out of the upright side of a ramp: steps aside when one is within reach. */
  private keepClear(dt: number): void {
    const b = this.body;
    let dx = 0;
    let dz = 0;
    for (const [x, z] of SIDES) {
      if (b.world.height(b.x + x, b.z + z) - b.y < 0.9) continue;
      dx -= x;
      dz -= z;
    }
    if (dx === 0 && dz === 0) return;
    const step = Math.min(dt, 0.05) * 1.6 / Math.hypot(dx, dz);
    const x = b.x + dx * step;
    const z = b.z + dz * step;
    if (b.world.blocked(x, z) || Math.abs(b.world.height(x, z) - b.y) > 0.1) return;
    b.x = x;
    b.z = z;
  }

  private tries = 0;
  private here = { x: 0, z: 0, since: 0 };

  /** What somebody does who knows the park. */
  think(dt: number): SkateInput {
    const b = this.body;
    // Landed behind a ramp where there is no way out: carries the board back in
    if (Math.hypot(b.x - this.here.x, b.z - this.here.z) > 2) this.here = { x: b.x, z: b.z, since: 0 };
    else if ((this.here.since += dt) > 4 && b.mode !== "crash") {
      const way = this.lanes[this.lane];
      const home = this.spot0 ? this.freeSpot(Math.floor(Math.random() * 99)) : null;
      if (home) b.place(home.x, home.z, home.yaw);
      else b.place(way ? (way[0] ? 0 : way[1]) : 0, way?.[0] ? way[1] : 0, way?.[0] ? Math.PI / 2 : 0);
      this.here.since = 0;
    }
    const out: SkateInput = { steer: 0, push: 0.5, crouch: true, grab: false, hold: false };
    if (b.mode === "air") {
      if (!this.wasAir && b.vert) this.plan = (["grab", "spin", "flip", "stall", "none", "stall"] as const)[Math.floor(Math.random() * 6)]!;
      this.wasAir = true;
      const time = b.vert?.time ?? 0;
      if (this.plan === "grab") out.grab = time > 0.7 && b.airTime > 0.12 && b.airTime < time * 0.68;
      else if (this.plan === "stall") out.push = 1;
      else if (this.plan === "spin") out.steer = time > 0.9 && Math.abs(b.spin.angle) < 2.75 ? 1 : 0;
      else if (this.plan === "flip" && time > 0.8 && !b.flip && b.airTime > 0.1 && b.airTime < 0.2) b.pop(1, SKATE_TRICKS.kickflip, false);
      return out;
    }
    if (b.mode === "grind") {
      out.push = 1;
      out.steer = clamp(-b.balance * 3, 1);
      return out;
    }
    if (this.wasAir) {
      this.wasAir = false;
      this.plan = "none";
      if (this.lanes.length > 1 && Math.random() < 0.25) this.lane = Math.floor(Math.random() * this.lanes.length);
    }
    if (b.mode !== "ground" || Math.abs(b.rise) > 0.3) return out;
    this.keepClear(dt);
    const way = this.lanes[this.lane];
    let want: number;
    if (way) {
      const [turned, across] = way;
      const on = turned ? Math.sin(b.yaw) >= 0 : Math.cos(b.yaw) >= 0;
      const off = clamp((across - (turned ? b.z : b.x)) * 0.35, 0.5);
      want = turned ? Math.atan2(on ? 1 : -1, off) : Math.atan2(off, on ? 1 : -1);
    } else {
      this.aim.left -= dt;
      if (this.aim.left < 0 || Math.hypot(this.aim.x - b.x, this.aim.z - b.z) < 3) this.nextAim();
      want = Math.atan2(this.aim.x - b.x, this.aim.z - b.z);
    }
    // Hardly moved for a while, or a wall ahead: turn to where there is most room
    if (Math.hypot(b.x - this.spot.x, b.z - this.spot.z) > 1.6) this.spot = { x: b.x, z: b.z, since: 0 };
    else this.spot.since += dt;
    this.out.left -= dt;
    const lazy = this.spot.since > 1.3;
    const ahead = this.room(b.yaw);
    if (this.out.left <= 0 && (lazy || (ahead < 1.2 + b.speed * 0.6 && (this.room(want) < 5 || Math.abs(wrap(want - b.yaw)) < 0.5)))) {
      let most = -1;
      for (let k = 0; k < 16; k += 1) {
        const yaw = b.yaw + (k / 16) * Math.PI * 2;
        const room = Math.min(this.room(yaw), this.room(yaw + 0.2), this.room(yaw - 0.2)) - Math.abs(wrap(yaw - b.yaw)) * 0.5;
        if (room > most) [most, this.out.yaw] = [room, wrap(yaw)];
      }
      // Every further try in the same place holds the way out longer, otherwise it ends in small circles
      this.tries = lazy ? this.tries + 1 : 0;
      this.out.left = 0.9 + Math.min(this.tries, 4) * 0.45;
      this.aim.left = 0;
      if (lazy) this.spot.since = 0.4;
    }
    if (this.out.left > 0) want = this.out.yaw;
    const off = wrap(want - b.yaw);
    out.steer = clamp(-off * 1.7, 1);
    // Tight turn: slowly
    if (Math.abs(off) > 1 && b.speed > 2.5) out.push = -0.5;
    if (b.speed > 1.4 && ahead < 0.5 + b.speed * 0.45) out.push = -1;
    this.wait -= dt;
    if (this.wait < 0 && ahead >= 6 && b.speed > 3.5 && Math.abs(out.steer) < 0.2) {
      this.wait = 2.5 + Math.random() * 5;
      const flat = [1.5, 3, 4.5, 6].every((d) => Math.abs(b.world.height(b.x + Math.sin(b.yaw) * d, b.z + Math.cos(b.yaw) * d) - b.y) < 0.02);
      if (flat && b.pop(0.8, Math.random() < 0.75 ? SKATE_TRICKS[TRICKS[Math.floor(Math.random() * TRICKS.length)]!] : null, false)) this.figure.pop();
    }
    return out;
  }
}

/** Stands at the edge, follows the skaters with the eyes and claps for a good one. */
class Watcher {
  readonly rig: THREE.Group;
  private clap = 0;
  private time = 0;
  private yaw = 0;

  constructor(seed: number, readonly x: number, y: number, readonly z: number) {
    this.rig = buildAvatarRig(defaultAvatarForSeed(`zuschauer-${seed}`), { articulated: true, detail: 0.4 });
    this.rig.scale.setScalar(SKATE_SCALE);
    this.rig.position.set(x, y, z);
    this.time = seed % 5;
  }

  update(dt: number, star: { x: number; z: number }, shone: boolean): void {
    if (shone && this.clap <= 0) this.clap = 2.2 + Math.random() * 1.6;
    this.clap -= dt;
    this.time += dt;
    this.yaw += wrap(Math.atan2(star.x - this.x, star.z - this.z) - this.yaw) * Math.min(1, dt * 4);
    this.rig.rotation.y = this.yaw;
    if (this.clap > 0) gesturePose(this.rig, "clap", this.time, dt);
    else {
      // Back to standing, weight from one leg to the other
      const k = Math.min(1, dt * 7);
      for (const name of ["leftArm", "rightArm", "leftElbow", "rightElbow", "leftLeg", "rightLeg", "leftKnee", "rightKnee", "spine"]) {
        const r = (this.rig.userData[name] as THREE.Object3D | undefined)?.rotation;
        if (!r) continue;
        const arm = name.endsWith("Arm") ? 0.12 : 0;
        r.x += ((name.endsWith("Elbow") ? -0.3 : 0) - r.x) * k;
        r.y -= r.y * k;
        r.z += ((name.startsWith("left") ? -arm : arm) + (name === "spine" ? Math.sin(this.time * 0.9) * 0.03 : 0) - r.z) * k;
      }
    }
  }
}

export class SkateCrowd {
  readonly group = new THREE.Group();
  private at: SkateSite | null = null;
  private skaters: Skater[] = [];
  private watchers: Watcher[] = [];
  private star = 0;
  private look = 0;
  private spot = "";

  get busy(): boolean {
    return this.at !== null || this.spot !== "";
  }

  /** sites: all parks of the city; camera null = nobody looks. */
  update(dt: number, sites: () => readonly SkateSite[], camera: THREE.Camera | null, held: boolean, street: { pieces: readonly SkatePiece[]; world: () => SkateWorld } | null = null): void {
    if ((this.look -= dt) <= 0) {
      this.look = 0.5;
      let near: SkateSite | null = null;
      let best = NEAR;
      if (camera && !held) for (const site of sites()) {
        const d = Math.hypot(site.x - camera.position.x, site.y - camera.position.y, site.z - camera.position.z);
        if (d < best) [best, near] = [d, site];
      }
      // Without a park in sight the ramps in the street are next
      const free = camera && !near && street && street.pieces.length > 0 ? streetSpot(street.pieces, camera.position.x, camera.position.z) : null;
      const sign = free && Math.hypot(free.x - camera!.position.x, camera!.position.y, free.z - camera!.position.z) < NEAR ? JSON.stringify(free.pieces) : "";
      if (sign !== this.spot || !same(near, this.at)) {
        this.spot = sign;
        const world = sign ? street!.world() : null;
        // On a steep slope the ramps are left to the player
        const heights = world ? free!.pieces.map((p) => world.height(p.x + 4, p.z + 4)) : [0];
        const flat = Math.max(...heights) - Math.min(...heights) < 3;
        this.move(near, world && flat ? free : null, world);
      }
    }
    if (!this.busy) return;
    const step = Math.min(dt, 0.1);
    for (const skater of this.skaters) {
      const { body, figure } = skater;
      const input = skater.think(step);
      figure.step(step, body, input);
      for (const event of body.events) if (event.type === "grind" || (event.type === "trick" && event.points > 90)) skater.shone = true;
      body.events.length = 0;
      figure.update(step, body, input, false, body.world.height(body.x, body.z));
    }
    const best = this.skaters.findIndex((skater) => skater.shone);
    if (best >= 0) this.star = best;
    const star = this.skaters[this.star] ?? this.skaters[0];
    if (star) for (const watcher of this.watchers) watcher.update(step, star.body, best >= 0);
    for (const skater of this.skaters) skater.shone = false;
  }

  private watch(world: SkateWorld, bounds: SkateSite["bounds"], out: number, seed: number): void {
    const mid = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 };
    // Around the edge, the first free places
    for (let n = 0; n < 16 && this.watchers.length < 3; n += 1) {
      const k = (n * 5 + seed) % 16;
      const along = ((k % 4) + 0.5) / 4;
      const side = Math.floor(k / 4);
      const x = side < 2 ? bounds.x0 + (bounds.x1 - bounds.x0) * along : side === 2 ? bounds.x0 - out : bounds.x1 + out;
      const z = side < 2 ? (side === 0 ? bounds.z0 - out : bounds.z1 + out) : bounds.z0 + (bounds.z1 - bounds.z0) * along;
      if (world.blocked(x, z) || !world.rough(x, z)) continue;
      const watcher = new Watcher(seed + k, x, world.height(x, z), z);
      watcher.rig.rotation.y = Math.atan2(mid.x - x, mid.z - z);
      this.watchers.push(watcher);
      this.group.add(watcher.rig);
    }
  }

  private move(site: SkateSite | null, spot: StreetSpot | null, ground: SkateWorld | null): void {
    for (const watcher of this.watchers) {
      this.group.remove(watcher.rig);
      disposeObject3D(watcher.rig);
    }
    this.watchers = [];
    for (const s of this.skaters) {
      this.group.remove(s.figure.root);
      disposeObject3D(s.figure.root);
    }
    this.skaters = [];
    this.at = site;
    if (spot && ground) {
      this.group.position.set(0, 0, 0);
      const { bounds } = spot;
      const world: SkateWorld = {
        height: (x, z) => ground.height(x, z),
        rough: () => false,
        blocked: (x, z) => x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1 || ground.blocked(x, z),
        lines: ground.lines,
      };
      const seed = Math.abs(Math.round(spot.x * 3 + spot.z)) % 97;
      for (let i = 0; i < Math.min(3, 1 + Math.floor(spot.pieces.length / 2)); i += 1) {
        const skater = new Skater(world, [], 0, seed + i * 13, spot);
        this.skaters.push(skater);
        this.group.add(skater.figure.root);
      }
      this.watch(ground, bounds, -1.5, seed);
      return;
    }
    if (!site) return;
    this.group.position.set(site.x, site.y, site.z);
    const lanes = skateLanes(site);
    const world: SkateWorld = {
      height: (x, z) => skateHeight(site.pieces, x, z),
      rough: () => false,
      blocked: (x, z) => x < site.bounds.x0 + 0.4 || x > site.bounds.x1 - 0.4 || z < site.bounds.z0 + 0.4 || z > site.bounds.z1 - 0.4,
      lines: skateLines(site.pieces),
    };
    for (let i = 0; i < 3; i += 1) {
      const skater = new Skater(world, lanes, lanes.length ? Math.floor((i * lanes.length) / 3) : 0, (site.cell % 97) + i * 13);
      this.skaters.push(skater);
      this.group.add(skater.figure.root);
    }
  }
}
