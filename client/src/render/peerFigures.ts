/** The other players in the room as real figures: on foot, on a board, on the pitbike, each with their own look and a name sign. */
import * as THREE from "three";
import { LIFT_PLAYER_SEATS, onSameChair, type LiftModel, type LiftSeat, type SnowboardPosePayload } from "../../../shared/src/index.ts";
import { avatarKey, defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { buildSurferRig } from "../walk/surfRide.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { buildPitbikeGroup, type PitbikeRig } from "./pitbikeModel.ts";
import { RiderAnimator, seatOnLift } from "./riderRig.ts";
import { LIFT_ROPE_ABOVE, friendSeats, playerChair, playerSeat, type RopeLine } from "./skiLiftModels.ts";
import { buildSkateboard, buildSkater, SKATE_RIDER, SKATE_SCALE } from "./skateRider.ts";
import { addWinterGearToRig, SNOW_RIDER, SNOW_RIDER_SCALE } from "./skiResortLayer.ts";

type Gear = "lift" | "snow" | "skate" | "walk" | "surf" | "pitbike";
const TOP: Record<Gear, number> = { lift: 2.7, snow: 2.7, skate: 2.3, walk: 2.1, surf: 2.2, pitbike: 2.2 };
const GONE_MS = 8000;

interface Peer {
  gear: Gear;
  look: string;
  name: string;
  pose: SnowboardPosePayload;
  root: THREE.Group;
  sign: THREE.Sprite;
  animator: RiderAnimator | null;
  bike: PitbikeRig | null;
  walker: THREE.Group | null;
  surfer: THREE.Group | null;
  /** 0 lying on the board, 1 standing. */
  stand: number;
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  airTime: number;
  stride: number;
  pace: number;
  /** On the lift: metres from the valley, shift to the own place on the bench, and the chair itself. */
  along: number;
  side: number;
  chair: THREE.Object3D | null;
  seen: number;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class PeerFigures {
  readonly group = new THREE.Group();
  /** Where the picture is taken from, for the size of the signs. */
  readonly eye = new THREE.Vector3();
  private readonly peers = new Map<string, Peer>();
  private readonly want = new THREE.Vector3();

  constructor(private readonly sign: (name: string) => THREE.Sprite, private readonly liftAt: (cell: number) => { line: RopeLine; model: LiftModel } | null) {}

  /** Everyone on a chairlift, where they are at this moment. */
  liftSeats(): LiftSeat[] {
    const out: LiftSeat[] = [];
    for (const [id, { pose, name, along }] of this.peers) if (pose.lift) out.push({ id, name, cell: pose.lift.cell, along, seat: pose.lift.seat });
    return out;
  }

  get size(): number {
    return this.peers.size;
  }

  has(id: string): boolean {
    return this.peers.has(id);
  }

  place(id: string): THREE.Vector3 | null {
    return this.peers.get(id)?.pos ?? null;
  }

  set(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    const gear: Gear = pose.gear ?? "snow";
    const config = avatar ?? defaultAvatarForSeed(pose.playerId);
    const look = avatarKey(config);
    let peer = this.peers.get(pose.playerId);
    if (peer && (peer.gear !== gear || peer.look !== look || peer.name !== pose.name || peer.pose.lift?.cell !== pose.lift?.cell)) {
      this.remove(pose.playerId);
      peer = undefined;
    }
    if (!peer) {
      peer = this.build(gear, look, config, pose);
      this.peers.set(pose.playerId, peer);
    }
    peer.pose = pose;
    peer.seen = performance.now();
    // Started again somewhere else: jump there instead of flying over the island
    if (peer.pos.distanceToSquared(this.want.set(pose.x, pose.y, pose.z)) > 900) peer.pos.copy(this.want);
  }

  remove(id: string): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.group.remove(peer.root);
    peer.sign.material.map?.dispose();
    peer.sign.material.dispose();
    peer.root.remove(peer.sign);
    disposeObject3D(peer.root);
    this.peers.delete(id);
  }

  /** Whoever left the room is gone at once. */
  keep(living: ReadonlySet<string>): void {
    for (const id of [...this.peers.keys()]) if (!living.has(id)) this.remove(id);
  }

  private build(gear: Gear, look: string, config: AvatarConfig, pose: SnowboardPosePayload): Peer {
    const root = new THREE.Group();
    let animator: RiderAnimator | null = null;
    let bike: PitbikeRig | null = null;
    let walker: THREE.Group | null = null;
    let surfer: THREE.Group | null = null;
    let chair: THREE.Object3D | null = null;
    if (gear === "surf") {
      const rig = buildSurferRig(config);
      root.add(rig.root);
      surfer = rig.avatar;
      animator = rig.animator;
    } else if (gear === "pitbike") {
      bike = buildPitbikeGroup(0x2f9c9c, { withRider: true, riderConfig: config });
      root.add(bike.root);
    } else if (gear === "walk") {
      walker = buildAvatarRig(config, { articulated: true });
      walker.scale.setScalar(SKATE_SCALE);
      root.add(walker);
    } else {
      const skate = gear === "skate";
      const rig = skate
        ? buildSkater(config, 0.8)
        : buildAvatarRig({ ...config, shirtStyle: "jacket", accessory: config.accessory === "none" ? "beanie" : config.accessory }, { articulated: true });
      const figure = skate ? new THREE.Group() : addWinterGearToRig(rig, 0x2e86c1, true);
      if (skate) figure.add(rig, buildSkateboard());
      if (gear === "lift") {
        seatOnLift(rig, figure.children[0] ?? null);
        chair = playerChair(this.liftAt(pose.lift!.cell)?.model.id ?? 0);
        root.add(chair);
      }
      figure.scale.setScalar(skate ? SKATE_SCALE : SNOW_RIDER_SCALE);
      root.add(figure);
      animator = new RiderAnimator(rig, skate ? SKATE_RIDER : SNOW_RIDER);
    }
    const sign = this.sign(pose.name);
    sign.position.y = TOP[gear];
    root.add(sign);
    this.group.add(root);
    return {
      gear, look, name: pose.name, pose, root, sign, animator, bike, walker, surfer, stand: pose.trick === "PADDELT" ? 0 : 1,
      pos: new THREE.Vector3(pose.x, pose.y, pose.z), yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll,
      airTime: 0, stride: 0, pace: 0, along: pose.lift?.along ?? 0, side: 0, chair, seen: performance.now(),
    };
  }

  private lastUpdate = 0;

  /** In real time: friends move on while the city is paused or runs faster. */
  update(): void {
    friendSeats.length = 0;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastUpdate) / 1000);
    this.lastUpdate = now;
    if (this.peers.size === 0) return;
    const blend = 1 - Math.exp(-dt * 11);
    for (const [id, peer] of this.peers) {
      if (now - peer.seen > GONE_MS) {
        this.remove(id);
        continue;
      }
      const { pose, pos, root } = peer;
      const fromX = pos.x;
      const fromZ = pos.z;
      const seated = pose.lift ? this.sit(peer, dt, now) : false;
      if (!seated) pos.lerp(this.want.set(pose.x, pose.y, pose.z), blend);
      const turned = wrap(pose.yaw - peer.yaw) * blend;
      peer.yaw = wrap(peer.yaw + turned);
      peer.pitch = wrap(peer.pitch + wrap(pose.pitch - peer.pitch) * blend);
      peer.roll = wrap(peer.roll + wrap(pose.roll - peer.roll) * blend);
      root.position.copy(pos);
      // Standing on the same spot nobody wants to look at the inside of the other head
      root.visible = Math.hypot(this.eye.x - pos.x, this.eye.z - pos.z) > 0.8 || Math.abs(this.eye.y - pos.y) > 3;
      if (!seated) root.rotation.set(peer.pitch, peer.yaw, peer.roll, "YXZ");
      // The sign stays upright above the head and readable from everywhere
      const far = this.eye.distanceTo(pos);
      const size = Math.min(9, Math.max(Math.min(0.34, far * 0.07), far * 0.034));
      const ratio = peer.sign.userData.ratio as number;
      peer.sign.scale.set(size * ratio, size, 1);
      this.want.set(0, TOP[peer.gear] + size * 0.6, 0).applyQuaternion(root.quaternion.clone().invert());
      peer.sign.position.copy(this.want);
      peer.airTime = pose.airborne ? peer.airTime + dt : 0;
      const speed = Math.hypot(pos.x - fromX, pos.z - fromZ) / Math.max(dt, 0.001);
      if (peer.walker) this.walk(peer, speed, dt);
      else if (peer.bike) {
        peer.bike.frontWheel.rotation.x += pose.speed * dt * 3.1;
        peer.bike.rearWheel.rotation.x += pose.speed * dt * 3.4;
      } else {
        const lying = pose.trick === "PADDELT";
        if (peer.surfer) {
          peer.stand += ((lying ? 0 : 1) - peer.stand) * Math.min(1, dt * 7);
          const s = peer.stand;
          peer.surfer.position.set(0, 0.24 - 0.15 * s, -0.48 + 0.38 * s);
          peer.surfer.rotation.set(Math.PI * 0.44 * (1 - s), -Math.PI * 0.5 * s, 0);
          peer.stride += dt * 3.4;
        }
        peer.animator!.update(dt, {
          ...(peer.surfer ? { stand: peer.stand, paddle: peer.stride, paddling: lying && speed > 0.4 } : {}),
          mode: pose.lift ? "seated" : pose.trick === "STURZ" ? "crash" : "ride",
          boardY: pos.y,
          lean: Math.max(-1, Math.min(1, -peer.roll / 0.62)),
          roll: peer.roll,
          speed: Math.min(1, pose.speed / (peer.gear === "snow" ? 30 : 14)),
          airborne: pose.airborne,
          airTime: peer.airTime,
          spinRate: pose.airborne ? Math.max(-9, Math.min(9, turned / Math.max(dt, 0.001))) : 0,
          flip: pose.trick === "BACKFLIP" ? 0.5 : 0,
          grab: /grab/i.test(pose.trick) ? "indy" : "none",
          grinding: pose.grinding,
        });
      }
    }
  }

  private readonly spot = { x: 0, y: 0, z: 0, yaw: 0 };

  /** On the rope like every other chair, not from message to message; on the own chair right beside the player. */
  private sit(peer: Peer, dt: number, now: number): boolean {
    const { cell, along, seat } = peer.pose.lift!;
    const lift = this.liftAt(cell);
    if (!lift) return false;
    const speed = peer.pose.speed;
    peer.along += speed * dt;
    peer.along += (Math.min(lift.line.length, along + (speed * Math.min(1000, now - peer.seen)) / 1000) - peer.along) * Math.min(1, dt * 3);
    const mates = onSameChair(this.liftSeats(), cell, peer.along).filter((mate) => mate.id !== peer.pose.playerId);
    const own = playerSeat.cell === cell && playerSeat.mates.includes(peer.pose.playerId) ? playerSeat.root : null;
    peer.side += ((own || mates.length > 0 ? LIFT_PLAYER_SEATS[lift.model.id]![seat] ?? 0 : 0) - peer.side) * Math.min(1, dt * 4);
    // One chair for all who sit on it
    peer.chair!.visible = !own && !mates.some((mate) => mate.seat < seat);
    peer.chair!.position.x = -peer.side;
    if (own) {
      peer.root.quaternion.copy(own.quaternion);
      peer.pos.copy(own.position);
    } else {
      const first = mates.reduce((low, mate) => (mate.seat < low.seat ? mate : low), { seat, along: peer.along });
      lift.line.place(Math.min(lift.line.length * 0.9999, first.along), this.spot);
      peer.pos.set(this.spot.x, this.spot.y - LIFT_ROPE_ABOVE, this.spot.z);
      peer.root.rotation.set(Math.sin(first.along * 0.18) * 0.035, this.spot.yaw, 0, "XYZ");
      friendSeats.push({ cell, along: first.along });
    }
    peer.pos.add(this.want.set(peer.side, 0, 0).applyQuaternion(peer.root.quaternion));
    return true;
  }

  /** Arms and legs swing with the way that was really walked. */
  private walk(peer: Peer, speed: number, dt: number): void {
    const joints = peer.walker!.userData as Record<string, THREE.Object3D | undefined>;
    peer.pace += (Math.min(1, speed / 4.5) - peer.pace) * Math.min(1, dt * 8);
    const k = peer.pace;
    peer.stride += dt * (4 + Math.min(10, speed * 1.5));
    const breath = Math.sin(performance.now() / 600) * 0.02;
    joints.spine?.rotation.set(0.1 * k + breath * 0.4, 0, 0);
    for (const [side, s] of [["left", -1], ["right", 1]] as const) {
      const step = peer.stride + (s === 1 ? 0 : Math.PI);
      const swing = Math.sin(step) * 0.62 * k;
      const back = (0.12 + Math.max(0, Math.cos(step)) * 0.85) * k;
      joints[`${side}Leg`]?.rotation.set(-swing, 0, s * 0.035);
      joints[`${side}Knee`]?.rotation.set(back, 0, 0);
      joints[`${side}Ankle`]?.rotation.set((swing - back) * 0.4, 0, -s * 0.035);
      joints[`${side}Arm`]?.rotation.set(-0.04 + swing * 0.9, 0, s * (0.15 + breath));
      joints[`${side}Elbow`]?.rotation.set(-0.26 - 0.5 * k, 0, -s * 0.05);
    }
    peer.walker!.position.y = Math.abs(Math.sin(peer.stride)) * 0.035 * k;
  }
}
