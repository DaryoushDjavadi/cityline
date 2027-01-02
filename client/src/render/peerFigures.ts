/** The other players in the room as real figures: on foot, on a board, on the pitbike, each with their own look and a name sign. */
import { snowKit } from "../../../shared/src/snowKits.ts";
import { gestureOf, gesturePose } from "../walk/gestures.ts";
import * as THREE from "three";
import { buildWakeboardRiderRig } from "../walk/wakeboardRide.ts";
import type { MatePlace } from "../walk/mateCam.ts";
import { LIFT_PLAYER_SEATS, onSameChair, type LiftModel, type LiftSeat, type SnowboardPosePayload } from "../../../shared/src/index.ts";
import { avatarKey, avatarSkinNumber, avatarShirtNum, defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { buildSurferRig } from "../walk/surfRide.ts";
import { parkourPose, walkGait } from "../walk/walkBody.ts";
import type { ParkourMode } from "../walk/parkour.ts";
import { AirFigure } from "./airFigure.ts";
import { AngelFigure } from "./angelFigure.ts";
import { ANGLER_TAG, holdRod } from "../walk/fishingMode.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { DiverFigure } from "./diverFigure.ts";
import { CRAFT_SIZE, WaterCraft } from "./waterCraft.ts";
import { buildPitbikeGroup, type PitbikeRig } from "./pitbikeModel.ts";
import { RiderAnimator, seatOnLift } from "./riderRig.ts";
import { LIFT_ROPE_ABOVE, friendSeats, playerChair, playerSeat, type RopeLine } from "./skiLiftModels.ts";
import { buildSkateboard, buildSkater, SKATE_RIDER, SKATE_SCALE } from "./skateRider.ts";
import { WATER_KINDS, type WaterKind } from "../walk/waterPhysics.ts";
import { LAND_KINDS, type LandKind } from "../walk/landPhysics.ts";
import type { GuestSeat } from "../walk/landGuestRide.ts";
import { GUEST_ROOM, LAND_SIZE, LandCraft, LandGuest } from "./landCraft.ts";
import { makeTowSled, placeSled, sledHook, type TowFriend } from "../walk/snowTow.ts";
import { TowLine } from "./towLine.ts";
import { jetHook, type JetLead } from "../walk/jetTow.ts";
import { knownDesign, wearBike, wearBoard } from "../walk/boardStyles.ts";
import { addWinterGearToRig, snowRider, SNOW_RIDER_SCALE } from "./skiResortLayer.ts";

type Gear = "lift" | "snow" | "skate" | "walk" | "surf" | "pitbike" | "angel" | "dive" | "air" | "guest" | "cable" | LandKind | WaterKind;
const TOP: Record<Gear, number> = { lift: 2.7, snow: 2.7, skate: 2.3, walk: 2.1, surf: 2.2, pitbike: 2.2, angel: 1.1, dive: 0.7, air: 1.9, guest: 1.8, cable: 2.2, car: LAND_SIZE.car.top, bmx: LAND_SIZE.bmx.top, sled: LAND_SIZE.sled.top, jetski: CRAFT_SIZE.jetski.top, dolphin: CRAFT_SIZE.dolphin.top, kite: CRAFT_SIZE.kite.top, sail: CRAFT_SIZE.sail.top, boat: CRAFT_SIZE.boat.top };
/** Eyes above the feet, the board or the seat. */
const EYE: Record<Gear, number> = { lift: 1.75, snow: 1.75, skate: 1.5, walk: 1.55, surf: 1.5, pitbike: 1.6, angel: 1, dive: 0.3, air: 1.5, guest: 1.2, cable: 1.6, car: LAND_SIZE.car.eye + 0.3, bmx: LAND_SIZE.bmx.eye, sled: LAND_SIZE.sled.eye, jetski: CRAFT_SIZE.jetski.eye, dolphin: CRAFT_SIZE.dolphin.eye, kite: CRAFT_SIZE.kite.eye, sail: CRAFT_SIZE.sail.eye, boat: CRAFT_SIZE.boat.eye };
const GONE_MS = 8000;
/** Figure of a ride that was recorded in a race. */
export const GHOST_ID = "geist";
/** The own figure in a slow-motion replay. */
export const REPLAY_ID = "zeitlupe";
const PARKOUR: readonly ParkourMode[] = ["air", "climb", "hang", "mantle", "wall", "roll", "crash"];
/** Same first look as the bike of the player. */
const BIKE_PAINT = 0xd94b26;

interface Peer {
  /** In the hands of somebody fishing. */
  rod?: THREE.Group;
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
  angel: AngelFigure | null;
  diver: DiverFigure | null;
  air: AirFigure | null;
  craft: WaterCraft | null;
  land: LandCraft | null;
  guest: LandGuest | null;
  /** On the rope of a snowmobile: the rope, and the sled if no friend drives it. */
  tow: { rope: TowLine; sled: LandCraft | null; x: number; z: number; yaw: number; hand: THREE.Vector3 } | null;
  /** Seconds since the fall. */
  fallen: number;
  whip: number;
  bar: number;
  /** Metres per second between the last two messages: planes are too fast to follow from message to message. */
  drift: THREE.Vector3;
  /** Design on the board or bike. */
  board: number;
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
  /** Parkour: what the figure does besides walking. */
  doing: string;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class PeerFigures {
  readonly group = new THREE.Group();
  /** In photos: no names above the heads. */
  nameless = false;
  /** Where the picture is taken from, for the size of the signs. */
  readonly eye = new THREE.Vector3();
  private readonly peers = new Map<string, Peer>();
  private readonly want = new THREE.Vector3();

  constructor(private readonly sign: (name: string) => THREE.Sprite, private readonly liftAt: (cell: number) => { line: RopeLine; model: LiftModel; paint: number | null } | null) {}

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

  /** Friends around a spot, from their last message; whoever only looks down from above does not count. */
  near(x: number, z: number, range: number): { id: string; name: string; x: number; y: number; z: number }[] {
    const now = performance.now();
    const out: { id: string; name: string; x: number; y: number; z: number }[] = [];
    for (const [id, { pose, name, gear, seen }] of this.peers) {
      if (id !== GHOST_ID && id !== REPLAY_ID && gear !== "angel" && now - seen < 4000 && Math.hypot(pose.x - x, pose.z - z) < range) out.push({ id, name, x: pose.x, y: pose.y, z: pose.z });
    }
    return out;
  }

  /** Friends on a surfboard or behind the boat right now. */
  onWater(out: { x: number; z: number }[]): void {
    for (const peer of this.peers.values()) if ((peer.gear === "surf" || peer.craft) && peer.root.visible) out.push({ x: peer.root.position.x, z: peer.root.position.z });
  }

  /** The jetski of a friend close by, to hold on to. */
  jetski(x: number, z: number, reach = 20): JetLead | null {
    let best: JetLead | null = null;
    let dist = reach;
    const now = performance.now();
    for (const [id, { gear, pos, seen }] of this.peers) {
      const d = Math.hypot(pos.x - x, pos.z - z);
      if (gear !== "jetski" || id === GHOST_ID || id === REPLAY_ID || d > dist || now - seen > 3000) continue;
      dist = d;
      best = this.jet(id);
    }
    return best;
  }

  /** The jetski of the player while on one. */
  ownJet: { x: number; y: number; z: number; yaw: number; speed: number } | null = null;

  /** The jetski of somebody, the player included. */
  jet(id: string): JetLead | null {
    if (id === this.ownId) return this.ownJet && { id, name: "", ...this.ownJet };
    const peer = this.peers.get(id);
    return peer?.gear === "jetski" ? { id, name: peer.name, x: peer.pos.x, y: peer.pos.y, z: peer.pos.z, yaw: peer.yaw, speed: peer.pose.speed } : null;
  }

  /** Surfers who hang on somebody's jetski. */
  onJet(host: string): string[] {
    return [...this.peers.values()].filter(({ gear, pose }) => gear === "surf" && pose.tow?.host === host).map(({ name }) => name);
  }

  /** The rope from a jetski to a surfer. */
  private pullSurfer(peer: Peer): void {
    const host = peer.pose.tow?.host;
    const lead = host ? this.jet(host) : null;
    if (!lead) return this.dropTow(peer);
    const { rope, hand } = (peer.tow ??= this.takeTow(null, lead));
    jetHook(lead, this.hook);
    hand.set(peer.pos.x + Math.sin(peer.yaw) * 0.45, peer.pos.y + 1.15, peer.pos.z + Math.cos(peer.yaw) * 0.45);
    rope.set(this.hook, hand, 0.25, () => -99);
  }

  /** The snowmobile of a friend close by, to hold on to. */
  sled(x: number, z: number, reach: number): TowFriend | null {
    let best: TowFriend | null = null;
    let dist = reach;
    const now = performance.now();
    for (const [id, { pos, name, yaw, land, pose, seen }] of this.peers) {
      const d = Math.hypot(pos.x - x, pos.z - z);
      if (land?.kind !== "sled" || id === GHOST_ID || id === REPLAY_ID || d > dist || now - seen > 3000) continue;
      dist = d;
      best = { id, name, x: pos.x, y: pos.y, z: pos.z, yaw, speed: pose.speed };
    }
    return best;
  }

  /** How many hang on the snowmobile of this one with a board of their own. */
  towed(host: string): number {
    let n = 0;
    for (const { pose } of this.peers.values()) if (pose.tow?.host === host) n += 1;
    return n;
  }

  private readonly hook = new THREE.Vector3();

  private pullPeer(peer: Peer, dt: number): THREE.Vector3 | null {
    const want = peer.pose.tow;
    const craft = want?.host ? this.hostOf(want.host)?.craft ?? null : null;
    if (!want || (want.host && craft?.kind !== "sled")) {
      if (peer.tow) this.dropTow(peer);
      return null;
    }
    if (peer.tow && (peer.tow.sled === null) !== Boolean(want.host)) this.dropTow(peer);
    const tow = (peer.tow ??= this.takeTow(want.host ? null : makeTowSled(), want));
    const { sled } = tow;
    if (sled) {
      const k = 1 - Math.exp(-dt * 11);
      const [x, z] = [tow.x, tow.z];
      if (Math.hypot(want.x - x, want.z - z) > 30) Object.assign(tow, { x: want.x, z: want.z, yaw: want.yaw });
      tow.x += (want.x - tow.x) * k;
      tow.z += (want.z - tow.z) * k;
      const turned = wrap(want.yaw - tow.yaw) * k;
      tow.yaw += turned;
      const speed = Math.min(25, Math.hypot(tow.x - x, tow.z - z) / Math.max(dt, 0.001));
      placeSled(sled, { x: tow.x, z: tow.z, yaw: tow.yaw, speed }, this.groundAt, dt, Math.max(-1, Math.min(1, (-turned / Math.max(dt, 0.001)) * 0.6)));
    }
    sledHook(sled ?? craft!, this.hook);
    const { hand } = tow;
    hand.copy(peer.pos).setY(peer.pos.y + 1.02);
    hand.lerp(this.hook, Math.min(1, 0.62 / (hand.distanceTo(this.hook) || 1)));
    tow.rope.set(this.hook, hand, Math.max(0, Math.min(0.7, (8 - hand.distanceTo(this.hook)) * 0.25)), this.groundAt);
    return this.want.copy(hand);
  }

  private takeTow(sled: LandCraft | null, { x, z, yaw }: { x: number; z: number; yaw: number }): NonNullable<Peer["tow"]> {
    const rope = new TowLine();
    this.group.add(rope.line);
    if (sled) this.group.add(sled.root);
    return { rope, sled, x, z, yaw, hand: new THREE.Vector3() };
  }

  private dropTow(peer: Peer): void {
    if (!peer.tow) return;
    const { rope, sled } = peer.tow;
    this.group.remove(rope.line);
    rope.dispose();
    if (sled) {
      this.group.remove(sled.root);
      sled.dispose();
      disposeObject3D(sled.root);
    }
    peer.tow = null;
  }

  /** Whose head the camera sits in: not drawn. */
  hidden: string | null = null;

  /** Where a camera that follows this friend belongs; null while they only look down from above or swim. */
  watch(id: string): MatePlace | null {
    const peer = this.peers.get(id);
    if (!peer || peer.gear === "angel" || peer.gear === "dive") return null;
    const plane = peer.gear === "air" && !peer.air?.person;
    return { pos: peer.pos, yaw: peer.yaw, pitch: peer.pitch, roll: peer.roll, eye: plane ? 1.9 : EYE[peer.gear], size: plane ? 2.6 : peer.gear === "air" ? 1.6 : 1, airborne: peer.pose.airborne };
  }

  /** Friend under the finger: the nearest figure or its sign on the screen. */
  pick(camera: THREE.Camera, x: number, y: number, rect: DOMRect, reach: number): string | null {
    let best: string | null = null;
    let near = reach;
    for (const [id, peer] of this.peers) {
      if (!peer.root.visible) continue;
      const top = peer.sign.position.length();
      for (const up of [0, 0.5, 1]) {
        this.want.copy(peer.root.position);
        this.want.y += top * up;
        this.want.project(camera);
        if (this.want.z > 1) continue;
        const wide = up === 1 ? 2.2 : 1;
        const d = Math.hypot(((this.want.x + 1) / 2) * rect.width + rect.left - x, ((1 - this.want.y) / 2) * rect.height + rect.top - y) / wide;
        if (d < near) [near, best] = [d, id];
      }
    }
    return best;
  }

  place(id: string): THREE.Vector3 | null {
    return this.peers.get(id)?.pos ?? null;
  }

  set(pose: SnowboardPosePayload, avatar: AvatarConfig | null): void {
    const gear: Gear = pose.gear ?? "snow";
    const config = avatar ?? defaultAvatarForSeed(pose.playerId);
    const look = avatarKey(config);
    let peer = this.peers.get(pose.playerId);
    if (peer && (peer.gear !== gear || (gear === "air" && peer.pose.trick !== pose.trick) || peer.look !== look || peer.name !== pose.name || (peer.guest && (peer.pose.host !== pose.host || peer.guest.kind !== (this.hostOf(pose.host)?.craft.kind ?? peer.guest.kind))) || peer.pose.lift?.cell !== pose.lift?.cell || (peer.pose.kit ?? 0) !== (pose.kit ?? 0))) {
      this.remove(pose.playerId);
      peer = undefined;
    }
    if (!peer) {
      peer = this.build(gear, look, config, pose);
      if (pose.playerId === GHOST_ID) this.fade(peer.root);
      this.peers.set(pose.playerId, peer);
    }
    const now = performance.now();
    const gap = (now - peer.seen) / 1000;
    if (peer.air && gap > 0.02) {
      this.want.set(pose.x - peer.pose.x, pose.y - peer.pose.y, pose.z - peer.pose.z).divideScalar(gap);
      if (gap > 1 || this.want.length() > 90) peer.drift.set(0, 0, 0);
      else peer.drift.lerp(this.want, 0.35);
    }
    const board = knownDesign(pose.board);
    if (board !== peer.board) {
      peer.board = board;
      const art = config.artBoard ?? "";
      if (peer.craft) peer.craft.wear(board, art);
      else if (peer.land) peer.land.wear(board, art);
      else if (peer.guest) void 0;
      else if (peer.bike) wearBike(peer.root, BIKE_PAINT, board, art);
      else wearBoard(peer.root, board, art);
    }
    peer.pose = pose;
    peer.seen = now;
    // Started again somewhere else: jump there instead of flying over the island
    const jump = gear === "angel" ? 250 : gear === "air" ? 120 : 30;
    if (peer.pos.distanceToSquared(this.want.set(pose.x, pose.y, pose.z)) > jump * jump) peer.pos.copy(this.want);
  }

  remove(id: string): void {
    const peer = this.peers.get(id);
    if (!peer) return;
    this.dropTow(peer);
    this.group.remove(peer.root);
    peer.sign.material.map?.dispose();
    peer.sign.material.dispose();
    peer.root.remove(peer.sign);
    peer.craft?.dispose();
    peer.land?.dispose();
    disposeObject3D(peer.root);
    this.peers.delete(id);
  }

  /** Whoever left the room is gone at once. */
  keep(living: ReadonlySet<string>): void {
    for (const id of [...this.peers.keys()]) if (id !== GHOST_ID && id !== REPLAY_ID && !living.has(id)) this.remove(id);
  }

  /** The ghost of a race can be looked through. */
  private fade(root: THREE.Object3D): void {
    root.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const thin = (material: THREE.Material): THREE.Material => {
        const copy = material.clone();
        copy.transparent = true;
        copy.opacity = 0.45;
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(thin) : thin(node.material as THREE.Material);
      node.castShadow = false;
    });
  }

  /** Friends on a cable park. */
  cableRiders(): { id: string; name: string; x: number; y: number; z: number; speed: number }[] {
    const out: ReturnType<PeerFigures["cableRiders"]> = [];
    for (const [id, peer] of this.peers) if (peer.gear === "cable" && id !== REPLAY_ID && performance.now() - peer.seen < 4000) out.push({ id, name: peer.name, x: peer.root.position.x, y: peer.root.position.y, z: peer.root.position.z, speed: peer.pose.speed });
    return out;
  }

  private build(gear: Gear, look: string, config: AvatarConfig, pose: SnowboardPosePayload): Peer {
    const guest = gear === "guest" ? new LandGuest(this.hostOf(pose.host)?.craft.kind ?? "car", config) : null;
    const root = guest?.root ?? new THREE.Group();
    let land: LandCraft | null = null;
    let animator: RiderAnimator | null = null;
    let bike: PitbikeRig | null = null;
    let walker: THREE.Group | null = null;
    let surfer: THREE.Group | null = null;
    let chair: THREE.Object3D | null = null;
    let angel: AngelFigure | null = null;
    let diver: DiverFigure | null = null;
    let air: AirFigure | null = null;
    let craft: WaterCraft | null = null;
    if (guest) {
      // Sits in or behind the vehicle of the friend, see `ride`
    } else if (gear in LAND_KINDS) {
      land = new LandCraft(gear as LandKind, config, pose.kit ?? 0, pose.board ?? 0);
      root.add(land.root);
    } else if (gear === "surf") {
      const rig = buildSurferRig(config);
      root.add(rig.root);
      surfer = rig.avatar;
      animator = rig.animator;
    } else if (gear === "cable") {
      const rig = buildWakeboardRiderRig(config, pose.kit === 1);
      rig.handleGroup.visible = false;
      root.add(rig.root);
      surfer = rig.avatar;
      animator = rig.animator;
    } else if (gear in WATER_KINDS) {
      craft = new WaterCraft(gear as WaterKind, config, pose.board ?? 0);
      root.add(craft.root);
    } else if (gear === "pitbike") {
      bike = buildPitbikeGroup(BIKE_PAINT, { withRider: true, riderConfig: config });
      root.add(bike.root);
    } else if (gear === "angel") {
      angel = new AngelFigure(config);
      root.add(angel.root);
    } else if (gear === "air") {
      air = new AirFigure(pose.trick, config);
      root.add(air.root);
    } else if (gear === "dive") {
      diver = new DiverFigure(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true }), avatarSkinNumber(config), avatarShirtNum(config));
      root.add(diver.root);
    } else if (gear === "walk") {
      walker = buildAvatarRig(config, { articulated: true });
      walker.scale.setScalar(SKATE_SCALE);
      root.add(walker);
    } else {
      const skate = gear === "skate";
      const rig = skate
        ? buildSkater(config, 0.8)
        : buildAvatarRig({ ...config, shirtStyle: "jacket", accessory: config.accessory === "none" ? "beanie" : config.accessory }, { articulated: true });
      const figure = skate ? new THREE.Group() : addWinterGearToRig(rig, 0xd9452c, snowKit(pose.kit));
      if (skate) figure.add(rig, buildSkateboard());
      if (gear === "lift") {
        seatOnLift(rig, figure.children[0] ?? null);
        chair = playerChair(this.liftAt(pose.lift!.cell)?.model.id ?? 0, this.liftAt(pose.lift!.cell)?.paint ?? null);
        root.add(chair);
      }
      figure.scale.setScalar(skate ? SKATE_SCALE : SNOW_RIDER_SCALE);
      root.add(figure);
      animator = new RiderAnimator(rig, skate ? SKATE_RIDER : snowRider(snowKit(pose.kit)));
    }
    const sign = this.sign(pose.name);
    sign.position.y = TOP[gear];
    root.add(sign);
    this.group.add(root);
    return {
      gear, look, name: pose.name, pose, root, sign, animator, bike, walker, surfer, angel, diver, air, craft, land, guest, tow: null, fallen: 0, whip: 0, bar: 0, drift: new THREE.Vector3(), board: 0, stand: pose.trick === "PADDELT" ? 0 : 1,
      pos: new THREE.Vector3(pose.x, pose.y, pose.z), yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll,
      airTime: 0, stride: 0, pace: 0, along: pose.lift?.along ?? 0, side: 0, chair, seen: performance.now(), doing: "",
    };
  }

  private lastUpdate = 0;

  /** How far the waves lift the water there. */
  waterAt: (x: number, z: number) => number = () => 0;

  /** In real time: friends move on while the city is paused or runs faster. */
  /** Friends on foot with both feet on the ground, for their prints in the sand. */
  walkers(each: (id: string, at: THREE.Vector3) => void): void {
    for (const [id, peer] of this.peers) if (peer.gear === "walk" && peer.root.visible) each(id, peer.root.position);
  }

  update(): void {
    friendSeats.length = 0;
    const now = performance.now();
    const dt = Math.max(0, Math.min(0.1, (now - this.lastUpdate) / 1000));
    this.lastUpdate = now;
    if (this.peers.size === 0) {
      this.seat = null;
      return;
    }
    const blend = 1 - Math.exp(-dt * 11);
    for (const [id, peer] of this.peers) {
      if (now - peer.seen > GONE_MS) {
        this.remove(id);
        continue;
      }
      if (peer.guest) continue;
      const { pose, pos, root } = peer;
      const fromX = pos.x;
      const fromZ = pos.z;
      const fromY = pos.y;
      const seated = pose.lift ? this.sit(peer, dt, now) : false;
      if (peer.air) {
        // Go on at its own pace and only correct what is off
        pos.addScaledVector(peer.drift, dt);
        pos.lerp(this.want.set(pose.x, pose.y, pose.z).addScaledVector(peer.drift, Math.min(0.5, (now - peer.seen) / 1000)), 1 - Math.exp(-dt * 5));
      } else if (!seated) pos.lerp(this.want.set(pose.x, pose.y, pose.z), blend);
      const speed = Math.hypot(pos.x - fromX, pos.z - fromZ) / Math.max(dt, 0.001);
      // An angel looks where it flies, and where its player looks while it floats
      const heading = peer.angel && speed > 6 ? Math.atan2(pos.x - fromX, pos.z - fromZ) : pose.yaw;
      const turned = wrap(heading - peer.yaw) * (peer.angel ? 1 - Math.exp(-dt * 4) : blend);
      peer.yaw = wrap(peer.yaw + turned);
      peer.pitch = wrap(peer.pitch + wrap(pose.pitch - peer.pitch) * blend);
      peer.roll = wrap(peer.roll + wrap(pose.roll - peer.roll) * blend);
      root.position.copy(pos);
      // Standing on the same spot nobody wants to look at the inside of the other head
      root.visible = Math.hypot(this.eye.x - pos.x, this.eye.z - pos.z) > 0.8 || Math.abs(this.eye.y - pos.y) > 3;
      if (id === this.hidden) root.visible = false;
      // On foot a flip turns about the hips, not about the soles
      if (!seated) root.rotation.set(peer.walker ? 0 : peer.pitch, peer.yaw, peer.roll, "YXZ");
      // The sign stays upright above the head and readable from everywhere
      const far = this.eye.distanceTo(pos);
      const size = Math.min(9, Math.max(Math.min(0.34, far * 0.07), far * 0.034));
      peer.sign.visible = !this.nameless;
      const ratio = peer.sign.userData.ratio as number;
      peer.sign.scale.set(size * ratio, size, 1);
      let top = TOP[peer.gear];
      if (peer.angel) {
        // Bigger from far away, or nobody would find it above the whole island
        const grown = Math.min(9, Math.max(1.6, far / 21));
        peer.angel.root.scale.setScalar(grown);
        peer.angel.update(dt, speed / (grown * 1.7));
        top *= grown;
        root.visible = far > grown * 3;
      }
      if (peer.air) {
        const grown = Math.min(5, Math.max(1, far / (peer.air.person ? 30 : 75)));
        peer.air.root.scale.setScalar(grown);
        peer.air.update(dt);
        top = peer.air.top * grown;
        root.visible = far > 3 && id !== this.hidden;
      }
      if (peer.diver) {
        // Down there nobody could see them: for the city they swim right below the surface
        const grown = Math.min(5, Math.max(1.2, far / 24));
        root.position.y = this.waterAt(pos.x, pos.z) - 0.2 + 0.1 * grown + Math.sin(now * 0.0016) * 0.08;
        root.rotation.set(0, 0, 0);
        peer.diver.root.scale.setScalar(grown);
        peer.diver.update(dt, peer.yaw, 0, Math.max(1.6, speed));
        top *= grown;
      }
      this.want.set(0, top + size * 0.6, 0).applyQuaternion(root.quaternion.clone().invert());
      peer.sign.position.copy(this.want);
      peer.airTime = pose.airborne ? peer.airTime + dt : 0;
      if (peer.land) {
        peer.fallen = pose.trick === "STURZ" ? peer.fallen + dt : 0;
        root.updateMatrixWorld();
        peer.bar = pose.trick === "Barspin" ? (peer.bar + dt * 15) % (Math.PI * 2) : 0;
        peer.whip = pose.trick === "Tailwhip" ? (peer.whip + dt * 11.4) % (Math.PI * 2) : 0;
        peer.land.update(dt, { speed: pose.speed, steer: Math.max(-1, Math.min(1, (-turned / Math.max(dt, 0.001)) * 0.6)), airborne: pose.airborne, crash: Math.min(1, peer.fallen / 1.8), grab: pose.trick === "Grab", whip: peer.whip, bar: peer.bar, tilt: pose.trick === "Toothpick" ? 1 : pose.trick === "Icepick" ? -1 : 0, grind: pose.grinding, load: 0, slip: 0 });
        continue;
      }
      if (peer.craft) {
        peer.fallen = pose.trick === "STURZ" ? peer.fallen + dt : 0;
        root.updateMatrixWorld();
        peer.craft.update(dt, { yaw: peer.yaw, speed: pose.speed, airborne: pose.airborne, crash: Math.min(1, peer.fallen / 2), grab: pose.trick === "Grab", steer: Math.max(-1, Math.min(1, peer.roll / 0.5)), load: 0, vy: 0 });
        continue;
      }
      if (peer.walker) {
        const fishes = pose.trick === ANGLER_TAG;
        if (fishes && !peer.rod) peer.rod = holdRod(peer.walker);
        if (peer.rod) peer.rod.visible = fishes;
        const mode = PARKOUR.find((m) => m === pose.trick);
        const gesture = mode ? null : gestureOf(pose.trick);
        const doing = mode ?? gesture ?? "";
        if (doing !== peer.doing) peer.stride = 0;
        peer.doing = doing;
        if (gesture) {
          peer.stride += dt;
          gesturePose(peer.walker, gesture, peer.stride, dt);
        } else if (mode) {
          peer.stride += dt;
          parkourPose(peer.walker, { mode, flip: peer.pitch, time: peer.stride, vy: (pos.y - fromY) / Math.max(dt, 0.001), side: 1, quick: false }, dt);
        } else if (pose.trick === ANGLER_TAG) {
          peer.walker.rotation.set(0, 0, 0);
          peer.walker.position.set(0, 0, 0);
          walkGait(peer.walker, peer, 0, dt);
          const { rightArm, leftArm } = peer.walker.userData as Record<string, THREE.Object3D | undefined>;
          rightArm?.rotation.set(-0.85, 0, 0);
          leftArm?.rotation.set(-0.45, 0, 0);
        } else {
          peer.walker.rotation.set(0, 0, 0);
          peer.walker.position.set(0, 0, 0);
          walkGait(peer.walker, peer, speed, dt);
        }
      }
      else if (peer.angel || peer.diver || peer.air) continue;
      else if (peer.bike) {
        peer.bike.frontWheel.rotation.x += pose.speed * dt * 3.1;
        peer.bike.rearWheel.rotation.x += pose.speed * dt * 3.4;
      } else {
        const lying = pose.trick === "PADDELT";
        if (peer.surfer) {
          peer.stand += ((lying ? 0 : 1) - peer.stand) * Math.min(1, dt * 7);
          const s = peer.stand;
          peer.surfer.position.set(0, 0.075 + 0.015 * s, -0.56 + 0.46 * s);
          peer.surfer.rotation.set(Math.PI * 0.47 * (1 - s), -Math.PI * 0.5 * s, 0);
          peer.stride += dt * 3.4;
        }
        if (peer.surfer) this.pullSurfer(peer);
        const hand = peer.gear === "snow" ? this.pullPeer(peer, dt) : null;
        if (hand) {
          peer.animator!.avatar.updateWorldMatrix(true, false);
          peer.animator!.avatar.worldToLocal(hand);
        }
        peer.animator!.update(dt, {
          handle: hand,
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
    this.ride();
  }

  /** The vehicle the player drives right now, so friends can ride along. */
  ownRide: { craft: LandCraft; speed: number } | null = null;
  ownId = "";
  /** Ground with its snow. */
  groundAt: (x: number, z: number) => number = () => 0;
  /** Where the player sits while a friend drives. */
  seat: GuestSeat | null = null;
  private own: { host: string; guest: LandGuest; config: AvatarConfig } | null = null;

  /** The player gets in with a friend; null = out again. */
  rideWith(host: string | null, config: AvatarConfig): void {
    if (this.own) {
      this.group.remove(this.own.guest.root);
      disposeObject3D(this.own.guest.root);
    }
    this.own = null;
    this.seat = null;
    const car = host ? this.hostOf(host) : null;
    if (!host || !car) return;
    this.own = { host, guest: new LandGuest(car.craft.kind, config), config };
    this.group.add(this.own.guest.root);
  }

  private hostOf(id: string | undefined): { craft: LandCraft; speed: number; name: string } | null {
    if (!id) return null;
    if (id === this.ownId) return this.ownRide && { ...this.ownRide, name: "" };
    const peer = this.peers.get(id);
    return peer?.land ? { craft: peer.land, speed: peer.pose.speed, name: peer.name } : null;
  }

  /** Everybody who rides along with this one, always in the same order for all. */
  private guestsOf(host: string): string[] {
    const out: string[] = [];
    for (const [id, peer] of this.peers) if (peer.guest && peer.pose.host === host) out.push(id);
    if (this.own?.host === host) out.push(this.ownId);
    return out.sort();
  }

  guestCount(host: string): number {
    return this.guestsOf(host).length;
  }

  /** A friend whose vehicle still has room. */
  lift(): { id: string; name: string; kind: LandKind } | null {
    const now = performance.now();
    for (const [id, peer] of this.peers) if (peer.land && now - peer.seen < 3000 && id !== GHOST_ID && id !== REPLAY_ID && this.guestCount(id) < GUEST_ROOM[peer.land.kind]) return { id, name: peer.name, kind: peer.land.kind };
    return null;
  }

  /** Friends in a car or on a tube: after all vehicles got their place. */
  private ride(): void {
    for (const [id, peer] of this.peers) {
      if (!peer.guest) continue;
      const host = this.hostOf(peer.pose.host);
      peer.root.visible = host !== null;
      if (!host) continue;
      peer.guest.update(host.craft.root, host.craft, this.guestsOf(peer.pose.host!).indexOf(id), host.speed, this.groundAt);
      if (id === this.hidden) peer.root.visible = false;
      peer.pos.setFromMatrixPosition(peer.root.matrixWorld.compose(peer.root.position, peer.root.quaternion, peer.root.scale));
      peer.yaw = peer.guest.yaw;
      peer.pose.speed = host.speed;
      const far = this.eye.distanceTo(peer.pos);
      const size = Math.min(9, Math.max(Math.min(0.34, far * 0.07), far * 0.034));
      peer.sign.visible = !this.nameless;
      peer.sign.scale.set(size * (peer.sign.userData.ratio as number), size, 1);
      peer.sign.position.set(0, TOP.guest + size * 0.6, 0);
    }
    if (!this.own) return;
    const { host: id, guest } = this.own;
    const host = this.hostOf(id);
    if (!host) {
      this.seat = null;
      guest.root.visible = false;
      return;
    }
    if (host.craft.kind !== guest.kind) return this.rideWith(id, this.own.config);
    guest.root.visible = true;
    guest.update(host.craft.root, host.craft, this.guestsOf(id).indexOf(this.ownId), host.speed, this.groundAt);
    this.seat = { at: guest.root.position, yaw: guest.yaw, figure: guest.rig, host: this.peers.get(id)!.pos, kind: guest.kind, speed: host.speed, name: host.name };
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
}
