/** People skating in the skate park the camera looks at. Same body as the player's, only the head is different. */
import * as THREE from "three";
import { skateHeight, skateLines, type SkateSite } from "../../../shared/src/index.ts";
import { SkateBody, type SkateInput, type SkateWorld } from "../walk/skatePhysics.ts";
import { SkateFigure } from "../walk/skateFigure.ts";
import { SKATE_TRICKS, type SkateTrickId } from "../walk/skateTricks.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { disposeObject3D } from "./dispose3d.ts";

/** Nobody is drawn farther away than this. */
const NEAR = 210;
const TRICKS: SkateTrickId[] = ["kickflip", "heelflip", "shove", "varial"];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, k: number): number => Math.max(-k, Math.min(k, v));

/** Paths from one ramp to the one facing it, as [turned a quarter, position across]. */
export function skateLanes(site: SkateSite): [boolean, number][] {
  const out: [boolean, number][] = [];
  const ramps = site.pieces.filter((p) => p.k === "quarter" || p.k === "vert");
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

  constructor(world: SkateWorld, private readonly lanes: [boolean, number][], private lane: number, seed: number) {
    this.body = new SkateBody(world);
    const way = lanes[lane];
    const [x, z] = way ? (way[0] ? [seed % 7 - 3, way[1]] : [way[1], seed % 7 - 3]) : [seed % 11 - 5, seed % 7 - 3];
    this.body.place(x, z, way?.[0] ? Math.PI / 2 : 0);
    this.figure = new SkateFigure(defaultAvatarForSeed(`skater-${seed}`), 0, 0.5);
    this.wait = 1 + (seed % 4);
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

  private tries = 0;
  private here = { x: 0, z: 0, since: 0 };

  /** What somebody does who knows the park. */
  think(dt: number): SkateInput {
    const b = this.body;
    // Landed behind a ramp where there is no way out: carries the board back in
    if (Math.hypot(b.x - this.here.x, b.z - this.here.z) > 2) this.here = { x: b.x, z: b.z, since: 0 };
    else if ((this.here.since += dt) > 4 && b.mode === "ground") {
      const way = this.lanes[this.lane];
      b.place(way ? (way[0] ? 0 : way[1]) : 0, way?.[0] ? way[1] : 0, way?.[0] ? Math.PI / 2 : 0);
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
    const way = this.lanes[this.lane];
    let want: number;
    if (way) {
      const [turned, across] = way;
      const on = turned ? Math.sin(b.yaw) >= 0 : Math.cos(b.yaw) >= 0;
      const off = clamp((across - (turned ? b.z : b.x)) * 0.35, 0.5);
      want = turned ? Math.atan2(on ? 1 : -1, off) : Math.atan2(off, on ? 1 : -1);
    } else {
      this.aim.left -= dt;
      if (this.aim.left < 0 || Math.hypot(this.aim.x - b.x, this.aim.z - b.z) < 3) this.aim = { x: (Math.random() - 0.5) * 28, z: (Math.random() - 0.5) * 28, left: 7 };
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

export class SkateCrowd {
  readonly group = new THREE.Group();
  private at: SkateSite | null = null;
  private skaters: Skater[] = [];
  private look = 0;

  get busy(): boolean {
    return this.at !== null;
  }

  /** sites: all parks of the city; camera null = nobody looks. */
  update(dt: number, sites: () => readonly SkateSite[], camera: THREE.Camera | null, held: boolean): void {
    if ((this.look -= dt) <= 0) {
      this.look = 0.5;
      let near: SkateSite | null = null;
      let best = NEAR;
      if (camera && !held) for (const site of sites()) {
        const d = Math.hypot(site.x - camera.position.x, site.y - camera.position.y, site.z - camera.position.z);
        if (d < best) [best, near] = [d, site];
      }
      if (!same(near, this.at)) this.move(near);
    }
    if (!this.at) return;
    const step = Math.min(dt, 0.1);
    for (const skater of this.skaters) {
      const { body, figure } = skater;
      const input = skater.think(step);
      figure.step(step, body, input);
      body.events.length = 0;
      figure.update(step, body, input, false, body.world.height(body.x, body.z));
    }
  }

  private move(site: SkateSite | null): void {
    for (const s of this.skaters) {
      this.group.remove(s.figure.root);
      disposeObject3D(s.figure.root);
    }
    this.skaters = [];
    this.at = site;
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
