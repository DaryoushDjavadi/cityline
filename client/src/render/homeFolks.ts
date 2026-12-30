/** The housemates in the home: they sit, cook, water the plants and walk around the furniture. Everybody sees the same (folkMind.ts). */
import * as THREE from "three";
import type { HomePiece } from "../../../shared/src/index.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { DOING_TIME, doingAt, HomeWays, type Doing } from "../walk/folkMind.ts";
import { gesturePose, type GestureId } from "../walk/gestures.ts";
import { walkGait, type Gait } from "../walk/walkBody.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { SKATE_SCALE } from "./skateRider.ts";

export interface Housemate { id: string; name: string; look: AvatarConfig; /** Married to whoever lives here. */ dear?: boolean }
interface Folk {
  mate: Housemate;
  root: THREE.Group;
  rig: THREE.Group;
  sign: THREE.Sprite;
  wide: number;
  tall: number;
  gait: Gait;
  doing: Doing | null;
  way: { x: number; z: number }[];
  time: number;
  /** Turned to somebody who talks. */
  talk: number;
}
const POSE: Record<Doing["what"], GestureId | null> = { seat: null, cook: "stir", water: "stir", stand: null, dance: "dance", music: "clap", warm: "warm" };
const SPEED = 1.25;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class HomeFolks {
  readonly group = new THREE.Group();
  private readonly folks: Folk[] = [];
  private readonly ways = new HomeWays();
  private pieces: readonly HomePiece[] = [];
  private slot = -1;
  private fresh = true;

  constructor(private readonly sign: (name: string) => THREE.Sprite) {}

  get list(): readonly { mate: Housemate; x: number; z: number; doing: Doing | null }[] {
    return this.folks.map(({ mate, root, doing }) => ({ mate, x: root.position.x, z: root.position.z, doing }));
  }

  set(mates: readonly Housemate[], pieces: readonly HomePiece[]): void {
    this.pieces = pieces;
    this.ways.learn(pieces);
    for (const folk of this.folks.filter((one) => !mates.some((mate) => mate.id === one.mate.id && !mate.dear === !one.mate.dear))) {
      this.folks.splice(this.folks.indexOf(folk), 1);
      this.drop(folk);
    }
    for (const mate of mates) {
      if (this.folks.some((one) => one.mate.id === mate.id)) continue;
      const root = new THREE.Group();
      const rig = buildAvatarRig(mate.look, { articulated: true });
      rig.scale.setScalar(SKATE_SCALE);
      const sign = this.sign(`${mate.name.split(" ")[0]!}${mate.dear ? " ♥" : ""}`);
      sign.position.y = 1.98;
      root.add(rig, sign);
      this.group.add(root);
      this.folks.push({ mate, root, rig, sign, wide: sign.scale.x, tall: sign.scale.y, gait: { stride: 0, pace: 0 }, doing: null, way: [], time: 0, talk: 0 });
    }
    this.folks.sort((a, b) => (a.mate.id < b.mate.id ? -1 : 1));
    // Furniture moved: everybody looks for something new
    this.slot = -1;
  }

  /** Stands still for a moment and looks at whoever talks. */
  talkTo(id: string, seconds: number): void {
    const folk = this.folks.find((one) => one.mate.id === id);
    if (folk) folk.talk = seconds;
  }

  update(dt: number, party: boolean, night: boolean, me: { x: number; z: number }): void {
    if (!this.folks.length) return;
    const slot = Math.floor(Date.now() / 1000 / DOING_TIME) + (party ? 1e6 : 0);
    if (slot !== this.slot) {
      this.slot = slot;
      const taken = new Set<HomePiece>();
      this.folks.forEach((folk, i) => {
        const doing = doingAt(slot, i, this.pieces, taken, party, night);
        if (doing.piece) taken.add(doing.piece);
        const { x, z } = folk.root.position;
        folk.doing = doing;
        folk.time = 0;
        // Coming in one finds them already there
        const way = this.fresh ? null : this.ways.path(x, z, doing.x, doing.z);
        folk.way = way ?? [];
        if (!way) {
          folk.root.position.set(doing.x, 0, doing.z);
          folk.root.rotation.y = doing.yaw;
        }
      });
      this.fresh = false;
    }
    for (const folk of this.folks) this.step(folk, dt, me);
  }

  private step(folk: Folk, dt: number, me: { x: number; z: number }): void {
    const { root, rig, doing } = folk;
    const { position } = root;
    folk.time += dt;
    // The same size on the screen from up close, away from afar
    const apart = Math.hypot(me.x - position.x, me.z - position.z);
    const size = Math.max(0.05, Math.min(1, apart / 3.4)) * 0.24;
    folk.sign.visible = apart < 5.5;
    folk.sign.scale.set(folk.wide * size, folk.tall * size, 1);
    folk.talk = Math.max(0, folk.talk - dt);
    // Shown on the talk card meanwhile
    folk.root.visible = folk.talk <= 0;
    const turnTo = (yaw: number, pace: number): void => { root.rotation.y += wrap(yaw - root.rotation.y) * (1 - Math.exp(-dt * pace)); };
    const next = folk.way[0];
    if (next && folk.talk <= 0) {
      const [dx, dz] = [next.x - position.x, next.z - position.z];
      const left = Math.hypot(dx, dz);
      // Waits for whoever stands in the way
      const ahead = ((me.x - position.x) * dx + (me.z - position.z) * dz) / (left * apart || 1);
      const speed = apart < 0.9 && ahead > 0.4 && folk.time < DOING_TIME * 0.6 ? 0 : SPEED;
      const step = Math.min(left, speed * dt);
      if (left > 1e-4) {
        position.x += (dx / left) * step;
        position.z += (dz / left) * step;
        turnTo(Math.atan2(dx, dz), 9);
      }
      if (left - step < 0.05) folk.way.shift();
      position.y += -position.y * Math.min(1, dt * 8);
      rig.rotation.set(0, 0, 0);
      rig.position.set(0, 0, 0);
      walkGait(rig, folk.gait, speed, dt);
      if (!folk.way.length) folk.time = 0;
      return;
    }
    // Somebody else was faster: it stands beside the sofa
    const seat = folk.way.length || (doing?.seat && Math.hypot(me.x - doing.seat.x, me.z - doing.seat.z) < 0.35) ? undefined : doing?.seat;
    if (seat) {
      position.x += (seat.x - position.x) * Math.min(1, dt * 6);
      position.z += (seat.z - position.z) * Math.min(1, dt * 6);
      position.y += (seat.y - position.y) * Math.min(1, dt * 6);
      turnTo(seat.yaw, 8);
      return gesturePose(rig, seat.pose, folk.time, dt);
    }
    position.y += -position.y * Math.min(1, dt * 8);
    if (folk.talk > 0) {
      turnTo(Math.atan2(me.x - position.x, me.z - position.z), 8);
      return gesturePose(rig, "talk", folk.time, dt);
    }
    if (doing) turnTo(doing.what === "dance" ? doing.yaw + Math.sin(folk.time * 0.4) * 0.6 : doing.yaw, 6);
    const pose = doing && POSE[doing.what];
    if (pose) return gesturePose(rig, pose, folk.time, dt);
    rig.rotation.set(0, 0, 0);
    rig.position.set(0, 0, 0);
    walkGait(rig, folk.gait, 0, dt);
  }

  dispose(): void {
    for (const folk of this.folks.splice(0)) this.drop(folk);
  }

  private drop({ root, sign }: Folk): void {
    root.removeFromParent();
    disposeObject3D(root);
    sign.material.map?.dispose();
    sign.material.dispose();
  }
}
