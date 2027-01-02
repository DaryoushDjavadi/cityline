/** The own research boat on the water: get out at the shore with a jump, leave it floating there, get in again. Friends see it too. */
import * as THREE from "three";
import { cellIndex, cityBlocked, cityGroundY, inBounds, isWater, worldToCell, type CityState } from "../../../shared/src/index.ts";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import type { ShownCar } from "../render/callLayer.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { BOAT_DECK, emptyBoat } from "../render/waterCraft.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { coastPlan } from "../render/coastPlan.ts";

export interface BoatSpot { x: number; z: number; yaw: number }
/** Kind of a moored boat on the wire, above those of pickups and chases. */
export const BOAT_KIND = 900;
const REACH = 13;
/** From the shore one may come back to the boat from a bit further. */
const BACK = REACH + 3;
const HOP_TIME = 1.25;
const AGAIN = 15;

const isLand = (city: CityState, x: number, z: number): boolean => {
  const c = worldToCell(city, x, z);
  return Boolean(c && inBounds(city, c.x, c.y)) && !isWater(city, cellIndex(city, c!.x, c!.y));
};

/** In one of the big rocks on the shore: nobody gets out into stone, or jumps over it. */
function inCliff(city: CityState, x: number, z: number): boolean {
  return coastPlan(city).spots.some((spot) => {
    if (spot.kind !== "cliff") return false;
    const [dx, dz] = [x - spot.x, z - spot.z];
    if (Math.abs(dx) > 12 || Math.abs(dz) > 12) return false;
    const [c, s] = [Math.cos(spot.yaw), Math.sin(spot.yaw)];
    return Math.abs(dx * c - dz * s) < 7 * spot.size + 0.6 && Math.abs(dx * s + dz * c) < 3.6 * spot.size + 0.6;
  });
}

/** Closest free place on the shore to get out at, the side of the bow first. */
export function landingAt(city: CityState, boat: BoatSpot, water: number, reach = REACH): { x: number; z: number } | null {
  for (let r = 3; r <= reach; r += 1) for (let i = 0; i < 24; i += 1) {
    const a = boat.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    const [x, z] = [boat.x + dx * r, boat.z + dz * r];
    if (!isLand(city, x, z) || cityBlocked(city, x, z, 0.5)) continue;
    const y = cityGroundY(city, x, z);
    if (y < water - 0.3 || y > water + 4.5) continue;
    if (inCliff(city, x, z) || inCliff(city, x - dx * 1.5, z - dz * 1.5)) continue;
    return { x, z };
  }
  return null;
}

/** Where a visitor comes in from the sea: some way off a shore one can land at, looking at it. */
export function arrivalSpot(city: CityState, free: (x: number, z: number) => boolean, water: number): BoatSpot | null {
  const far = Math.max(city.width, city.height) * 5 + 60;
  for (let i = 0; i < 24; i += 1) {
    // The side that faces the usual view first
    const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    let r = far;
    if (!free(dx * r, dz * r)) continue;
    while (r > 20 && free(dx * (r - 3), dz * (r - 3))) r -= 3;
    const shore = { x: dx * r, z: dz * r, yaw: a + Math.PI };
    if (r <= 20 || !landingAt(city, shore, water)) continue;
    const back = Math.min(far, r + 46);
    return { x: dx * back, z: dz * back, yaw: shore.yaw };
  }
  return null;
}

interface Hop { out: boolean; from: THREE.Vector3; to: THREE.Vector3; yaw: number; t: number; figure: THREE.Group; splash: boolean }

export interface BoatVisitHost {
  city(): CityState;
  /** Changes with the city and the player. */
  key(): string;
  scene(): THREE.Scene;
  water(x: number, z: number): number;
  avatar(): AvatarConfig;
  /** Boat that is being driven right now. */
  driving(): (BoatSpot & { speed: number }) | null;
  /** Player on foot in the city. */
  onFoot(): { x: number; z: number } | null;
  /** Ends driving or walking before the jump. */
  leave(): void;
  walk(at: BoatSpot): void;
  drive(at: BoatSpot): void;
  look(x: number, y: number, z: number, yaw: number, pitch: number): void;
  sound(name: "splash" | "whoosh" | "click"): void;
  tell(): boolean;
  changed(): void;
}

export class BoatVisit {
  /** Where the boat waits without its captain. */
  spot: BoatSpot | null = null;
  private root: THREE.Group | null = null;
  private hop: Hop | null = null;
  private key = "";
  private wait = 0;
  private tellIn = 0;
  private time = 0;
  private card: HTMLButtonElement | null = null;
  private shown = "";
  private landing: { x: number; z: number } | null = null;

  constructor(private readonly host: BoatVisitHost) {}

  get hopping(): boolean {
    return this.hop !== null;
  }

  /** The jump as friends see it. */
  get figure(): { x: number; y: number; z: number; yaw: number } | null {
    return this.hop && { x: this.hop.figure.position.x, y: this.hop.figure.position.y, z: this.hop.figure.position.z, yaw: this.hop.yaw };
  }

  get car(): ShownCar | null {
    return this.spot && { ...this.spot, kind: BOAT_KIND };
  }

  moor(spot: BoatSpot): void {
    this.take();
    this.spot = { ...spot };
    this.key = this.host.key();
    this.root = emptyBoat();
    this.host.scene().add(this.root);
    this.tellIn = 0;
    this.rock();
    this.host.changed();
  }

  /** Away with the waiting boat: somebody drives it, or the visit is over. */
  take(): void {
    if (!this.spot) return;
    this.root!.removeFromParent();
    disposeObject3D(this.root!);
    this.root = this.spot = null;
    this.host.tell();
    this.host.changed();
  }

  /** Another way of moving starts in the middle of the jump. */
  stopHop(): void {
    if (!this.hop) return;
    document.body.classList.remove("skate-mode", "boat-hop");
    this.hop.figure.removeFromParent();
    disposeObject3D(this.hop.figure);
    this.hop = null;
  }

  private rock(): void {
    const { spot, root } = this;
    if (!spot || !root) return;
    root.position.set(spot.x, this.host.water(spot.x, spot.z), spot.z);
    root.rotation.set(Math.sin(this.time * 1.1) * 0.025, spot.yaw, Math.sin(this.time * 1.4) * 0.04, "YXZ");
  }

  step(dt: number): void {
    this.time += dt;
    if (this.spot && this.key !== this.host.key()) this.take();
    this.rock();
    if (this.spot && (this.tellIn -= dt) < 0) this.tellIn = this.host.tell() ? AGAIN : 2;
    if (this.hop) return this.fly(dt);
    // Gone over to something else
    if (this.shown === "Aussteigen" && !this.host.driving()) this.offer("");
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    const boat = this.host.driving();
    if (boat) {
      this.landing = boat.speed < 5 ? landingAt(this.host.city(), boat, this.host.water(boat.x, boat.z)) : null;
      return this.offer(this.landing ? "Aussteigen" : "");
    }
    const me = this.host.onFoot();
    this.offer(me && this.spot && Math.hypot(me.x - this.spot.x, me.z - this.spot.z) < BACK ? "Einsteigen" : "");
  }

  press(code: string): boolean {
    if (code !== "KeyF" || !this.card) return false;
    this.card.click();
    return true;
  }

  private act(): void {
    if (this.shown === "Aussteigen") this.getOut();
    else if (this.shown === "Einsteigen") this.getIn();
  }

  private getOut(): void {
    const boat = this.host.driving();
    // Drifted on a little since the button came up
    const land = boat && (landingAt(this.host.city(), boat, this.host.water(boat.x, boat.z)) ?? this.landing);
    if (!boat || !land) return;
    this.host.leave();
    this.moor({ x: boat.x, z: boat.z, yaw: boat.yaw });
    this.jump(true, land);
  }

  private getIn(): void {
    const me = this.host.onFoot();
    if (!me || !this.spot) return;
    this.host.leave();
    this.jump(false, me);
  }

  private jump(out: boolean, land: { x: number; z: number }): void {
    const { spot } = this;
    this.offer("");
    const shore = new THREE.Vector3(land.x, cityGroundY(this.host.city(), land.x, land.z), land.z);
    // From the railing that is closer to the shore
    const side = Math.sign(Math.cos(spot!.yaw) * (land.x - spot!.x) - Math.sin(spot!.yaw) * (land.z - spot!.z)) || 1;
    const deck = new THREE.Vector3(side * 0.8, BOAT_DECK, -1.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), spot!.yaw);
    deck.add(new THREE.Vector3(spot!.x, this.host.water(spot!.x, spot!.z), spot!.z));
    const [from, to] = out ? [deck, shore] : [shore, deck];
    const figure = buildAvatarRig(this.host.avatar(), { articulated: true });
    figure.traverse((node) => { if ((node as THREE.Mesh).isMesh) node.castShadow = true; });
    this.hop = { out, from, to, yaw: Math.atan2(to.x - from.x, to.z - from.z), t: 0, figure, splash: false };
    this.host.scene().add(figure);
    document.body.classList.add("skate-mode", "boat-hop");
    this.host.sound("whoosh");
    this.fly(0);
  }

  private fly(dt: number): void {
    const hop = this.hop!;
    hop.t += dt / HOP_TIME;
    // Crouch, jump, land
    const k = Math.max(0, Math.min(1, (hop.t - 0.2) / 0.6));
    const bent = hop.t < 0.2 ? Math.sin((hop.t / 0.2) * Math.PI) : hop.t > 0.8 ? Math.sin(Math.min(1, (hop.t - 0.8) / 0.2) * Math.PI) : 0;
    const wide = hop.from.distanceTo(hop.to);
    const { figure } = hop;
    figure.position.lerpVectors(hop.from, hop.to, k);
    figure.position.y += Math.sin(k * Math.PI) * (0.9 + wide * 0.14) - bent * 0.12;
    figure.rotation.set(bent * 0.18, hop.yaw, 0, "YXZ");
    const air = Math.sin(k * Math.PI);
    const { rightArm, leftArm, rightLeg, leftLeg } = figure.userData as Record<string, THREE.Object3D | undefined>;
    rightArm?.rotation.set(-1.7 * air, 0, 0.35 * air);
    leftArm?.rotation.set(-1.3 * air, 0, -0.35 * air);
    rightLeg?.rotation.set(-0.8 * air, 0, 0);
    leftLeg?.rotation.set(0.55 * air, 0, 0);
    this.watch(hop);
    if (hop.t < 1) return;
    this.stopHop();
    const { spot } = this;
    if (hop.out) this.host.walk({ x: hop.to.x, z: hop.to.z, yaw: hop.yaw + Math.PI });
    else if (spot) {
      this.take();
      this.host.drive(spot);
      this.host.sound("splash");
    }
  }

  /** From the side, so boat and shore are both in the picture. */
  private watch(hop: Hop): void {
    const mid = new THREE.Vector3().lerpVectors(hop.from, hop.to, 0.5);
    const far = 6.5 + hop.from.distanceTo(hop.to) * 0.45;
    const side = new THREE.Vector3(Math.cos(hop.yaw), 0, -Math.sin(hop.yaw));
    // The side with the lower ground looks over nothing
    const ground = (s: number): number => cityGroundY(this.host.city(), mid.x + side.x * far * s, mid.z + side.z * far * s);
    const s = ground(1) <= ground(-1) ? 1 : -1;
    const [x, z] = [mid.x + side.x * far * s, mid.z + side.z * far * s];
    const y = Math.max(mid.y + 2.6, ground(s) + 1.6);
    const [dx, dy, dz] = [hop.figure.position.x - x, hop.figure.position.y + 0.9 - y, hop.figure.position.z - z];
    this.host.look(x, y, z, Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
  }

  private offer(text: string): void {
    if (text === this.shown) return;
    this.shown = text;
    this.card?.parentElement?.remove();
    this.card = null;
    if (!text) return;
    const box = document.createElement("div");
    box.className = "pt-card boat-card";
    this.card = document.createElement("button");
    this.card.type = "button";
    this.card.innerHTML = `<b>${text}<kbd>F</kbd></b>`;
    this.card.addEventListener("click", () => {
      this.host.sound("click");
      this.act();
    });
    box.append(this.card);
    document.body.append(box);
  }
}
