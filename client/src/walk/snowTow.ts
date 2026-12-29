/** Snowmobile in front of the snowboarder: the one of a friend, or a driver from the resort who comes when called. */
import * as THREE from "three";
import type { SkiRunRoute, SnowboardPosePayload } from "../../../shared/src/index.ts";
import { loopSound, playSfx } from "../audio/sfx.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { LandCraft } from "../render/landCraft.ts";
import { TowLine } from "../render/towLine.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";
import { TOW_HOOK, TOW_REACH, TowDriver, TowRope, type TowGoal, type TowSled, type Towed } from "./snowTowPhysics.ts";

export interface TowFriend extends TowSled { id: string; name: string; y: number; speed: number }

export interface TowWorld {
  height(x: number, z: number): number;
  snow(x: number, z: number): boolean;
  friend(x: number, z: number, reach: number): TowFriend | null;
}

/** Looks of the driver from the resort. */
export const TOW_DRIVER = "pistendienst";
export const makeTowSled = (): LandCraft => new LandCraft("sled", defaultAvatarForSeed(TOW_DRIVER));

/** Lays a snowmobile on the snow. */
export function placeSled(craft: LandCraft, sled: TowSled & { speed: number }, height: (x: number, z: number) => number, dt: number, steer = 0): void {
  const [sx, sz] = [Math.sin(sled.yaw), Math.cos(sled.yaw)];
  const front = height(sled.x + sx * 1.2, sled.z + sz * 1.2);
  const back = height(sled.x - sx * 1.2, sled.z - sz * 1.2);
  const { root } = craft;
  root.position.set(sled.x, Math.max(height(sled.x, sled.z), (front + back) / 2) + 0.03, sled.z);
  root.rotation.set(Math.atan2(back - front, 2.4), sled.yaw, 0, "YXZ");
  root.updateMatrixWorld();
  craft.update(dt, { speed: sled.speed, steer, airborne: false, crash: 0, grab: false, whip: 0, load: 0, slip: 0 });
}

export class SnowTow {
  /** Holding the rope. */
  on = false;
  /** The driver of the resort is on the way or leaving again. */
  called = false;
  private readonly rope = new TowRope();
  private readonly line = new TowLine();
  private driver: TowDriver | null = null;
  private craft: LandCraft | null = null;
  private host = "";
  private lost = 0;
  private waited = 0;
  private readonly hook = new THREE.Vector3();
  private scene: THREE.Scene | null = null;
  private world: TowWorld | null = null;
  /** Metres on the rope since taking hold. */
  way = 0;

  begin(scene: THREE.Scene, world: TowWorld): void {
    this.end();
    this.scene = scene;
    this.world = world;
    this.line.line.visible = false;
    scene.add(this.line.line);
  }

  /** The friend one could hold on to right now. */
  friend(x: number, z: number): TowFriend | null {
    return this.on ? null : this.world?.friend(x, z, TOW_REACH) ?? null;
  }

  /** Told where to go; a friend drives wherever they like. */
  goal: TowGoal = "up";
  get hired(): boolean { return this.called; }
  steer(goal: TowGoal): void {
    this.goal = goal;
    this.driver?.steer(goal);
  }

  call(route: SkiRunRoute, me: Towed, goal: TowGoal): void {
    if (!this.scene || this.on) return;
    this.driver = new TowDriver(route, this.world!.snow, me, goal);
    this.goal = goal;
    this.called = true;
    this.waited = 0;
    if (!this.craft) {
      this.craft = makeTowSled();
      this.scene.add(this.craft.root);
    }
    playSfx("click");
  }

  grab(friend: TowFriend, me: Towed): void {
    this.send();
    this.host = friend.id;
    this.hold(friend, me);
  }

  private hold(sled: TowSled, me: Towed): void {
    this.on = true;
    this.way = 0;
    this.lost = 0;
    this.rope.take(sled, me);
    playSfx("click");
  }

  /** Hands off the rope; the driver goes on and is gone after a while. */
  release(): void {
    if (!this.on) return;
    this.on = false;
    this.called = false;
    this.host = "";
    this.line.line.visible = false;
  }

  private send(): void {
    this.driver = null;
    this.called = false;
    if (!this.craft) return;
    this.scene?.remove(this.craft.root);
    this.craft.dispose();
    disposeObject3D(this.craft.root);
    this.craft = null;
  }

  /** Returns what happened to the rope. */
  step(dt: number, me: Towed, steer: number, state: "ground" | "air" | "rail"): "" | "taken" | "torn" | "top" {
    const world = this.world;
    if (!world) return "";
    let sled: (TowSled & { speed: number }) | null = this.driver;
    let news: "" | "taken" | "torn" = "";
    if (this.driver) {
      const d = this.driver;
      const before = d.yaw;
      d.step(dt, me, this.on || !this.called ? this.rope.gap : null, this.rope.tight < 0.5);
      placeSled(this.craft!, d, world.height, dt, Math.max(-1, Math.min(1, (Math.atan2(Math.sin(before - d.yaw), Math.cos(before - d.yaw)) / dt) * 0.6)));
      const far = Math.hypot(d.x - me.x, d.z - me.z);
      loopSound("motorSled", Math.max(0, 0.5 - far * 0.012), Math.min(1, d.speed / 21));
      if (!this.on && this.called) {
        this.waited += dt;
        // The rope is thrown as soon as it stands there, or while both ride and it is in front
        const ahead = (d.x - me.x) * Math.sin(d.yaw) + (d.z - me.z) * Math.cos(d.yaw);
        const apart = Math.hypot(Math.sin(d.yaw) * d.speed - me.vx, Math.cos(d.yaw) * d.speed - me.vz);
        if (far < 14 && (d.speed < 4 || (ahead > 3 && apart < 9))) {
          this.hold(d, me);
          news = "taken";
        } else if (this.waited > 25) this.called = false;
      } else if (!this.on && far > 45) {
        this.send();
        return "";
      }
    }
    if (this.on && !this.host && this.driver?.arrived) {
      this.release();
      return "top";
    }
    if (!this.on) return news;
    if (this.host) {
      const mate = world.friend(me.x, me.z, 60);
      sled = mate?.id === this.host ? mate : null;
      if (!sled) {
        this.lost += dt;
        if (this.lost < 1.5) return news;
        this.release();
        return "torn";
      }
      this.lost = 0;
      loopSound("motorSled", 0.3, Math.min(1, sled.speed / 21));
    }
    const [vx, vz] = [me.vx, me.vz];
    if (!this.rope.pull(dt, sled!, me, state === "ground" ? steer : 1, state === "ground")) {
      this.release();
      return "torn";
    }
    // On a rail the rope only counts its length
    if (state === "rail") [me.vx, me.vz] = [vx, vz];
    this.way += Math.hypot(me.vx, me.vz) * dt;
    this.hook.set(this.rope.hookX, world.height(this.rope.hookX, this.rope.hookZ) + 0.45, this.rope.hookZ);
    return news;
  }

  /** Where the hands hold on, for the arms and the rope. */
  handle(out: THREE.Vector3, x: number, y: number, z: number): THREE.Vector3 {
    const { hook } = this;
    out.set(x, y + 1.02, z);
    const far = out.distanceTo(hook) || 1;
    return out.lerp(hook, Math.min(1, 0.62 / far));
  }

  draw(hand: THREE.Vector3 | null): void {
    this.line.line.visible = this.on && hand !== null;
    if (hand && this.on) this.line.set(this.hook, hand, (1 - this.rope.tight) * 0.7, this.world!.height);
  }

  /** For the friends who watch. */
  get sent(): SnowboardPosePayload["tow"] {
    if (!this.on) return undefined;
    if (this.host) return { host: this.host, x: 0, z: 0, yaw: 0 };
    const { x, z, yaw } = this.driver!;
    return { x, z, yaw };
  }

  end(): void {
    this.release();
    this.send();
    this.scene?.remove(this.line.line);
    this.scene = null;
    this.world = null;
  }
}

/** Hook of a snowmobile that is drawn somewhere. */
export function sledHook(craft: LandCraft, out: THREE.Vector3): THREE.Vector3 {
  return out.set(0, 0.45, -TOW_HOOK).applyMatrix4(craft.root.matrixWorld);
}
