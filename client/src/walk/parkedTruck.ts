/** The own pickup at the roadside while one rides the motocross bike or walks, and what to do beside it. Friends see it too. */
import * as THREE from "three";
import { cityBlocked, cityGroundY, type CityState } from "../../../shared/src/index.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { BIKE_OUT, LAND_CARS, parkedTruck } from "../render/landCraft.ts";
import type { ShownCar } from "../render/callLayer.ts";

export interface TruckSpot { x: number; z: number; yaw: number; model: number; design: number; /** Bikes still in the bed. */ bikes: number; /** Gate and ramp are down. */ open: boolean }
export interface ParkedTruckHost {
  city: () => CityState;
  /** Changes with the city and the player. */
  key: () => string;
  scene: () => THREE.Scene;
  /** Player on foot or on the motocross bike, null = busy with something else. */
  me: () => { x: number; z: number; bike: boolean; speed: number } | null;
  drive: (spot: TruckSpot, then?: "unload" | "load") => void;
  bike: (at: { x: number; z: number; yaw: number }) => void;
  /** Pickups of friends, and telling them about the own one; false = nobody there. */
  others: () => { x: number; z: number; yaw: number; bikes: number }[];
  tell: (cars: readonly ShownCar[]) => boolean;
}

const CLOSE = 5.5;
const AGAIN = 15;
/** Kinds of parked pickups on the wire, above those of a chase. */
export const TRUCK_KIND = 100;
export const truckKind = (spot: Pick<TruckSpot, "model" | "bikes" | "open">): number => TRUCK_KIND + spot.model * 10 + (spot.open ? 5 : 0) + spot.bikes;
export const readTruckKind = (kind: number): { model: number; open: boolean; bikes: number } | null => {
  const n = Math.round(kind) - TRUCK_KIND;
  const model = Math.floor(n / 10);
  return n >= 0 && LAND_CARS[model]?.truck ? { model, open: n % 10 >= 5, bikes: Math.min(2, n % 5) } : null;
};

/** Lies on the ground the way it stands there. */
export function putOnGround(city: CityState, root: THREE.Object3D, x: number, z: number, yaw: number): void {
  const [sx, sz] = [Math.sin(yaw) * 1.4, Math.cos(yaw) * 1.4];
  const [front, rear] = [cityGroundY(city, x + sx, z + sz), cityGroundY(city, x - sx, z - sz)];
  root.position.set(x, (front + rear) / 2, z);
  root.rotation.set(Math.atan2(rear - front, 2.8), yaw, 0, "YXZ");
}

/** Where the bike stands behind a pickup, looking away from it (yaw as for walking). */
export const behindTruck = (at: { x: number; z: number; yaw: number }): { x: number; z: number; yaw: number } => ({ x: at.x + Math.sin(at.yaw) * BIKE_OUT, z: at.z + Math.cos(at.yaw) * BIKE_OUT, yaw: at.yaw });

export class ParkedTruck {
  spot: TruckSpot | null = null;
  private root: THREE.Group | null = null;
  private key = "";
  private wait = 0;
  private tellIn = 0;
  private card: HTMLElement | null = null;
  private shown = "";

  constructor(private readonly host: ParkedTruckHost) {}

  park(spot: TruckSpot): void {
    this.clear();
    this.spot = spot;
    this.key = this.host.key();
    this.root = parkedTruck(spot.model, spot.design, spot.bikes, spot.open);
    putOnGround(this.host.city(), this.root, spot.x, spot.z, spot.yaw);
    this.host.scene().add(this.root);
    this.wait = 0;
    this.tellIn = 0;
  }

  clear(): void {
    if (!this.spot) return;
    this.root!.removeFromParent();
    disposeObject3D(this.root!);
    this.root = this.spot = null;
    this.host.tell([]);
    this.offer("", []);
  }

  /** Nobody walks through it. */
  covers(x: number, z: number): boolean {
    if (!this.spot) return false;
    const [dx, dz] = [x - this.spot.x, z - this.spot.z];
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) return false;
    const [s, c] = [Math.sin(this.spot.yaw), Math.cos(this.spot.yaw)];
    return Math.abs(dx * c - dz * s) < 1.05 && Math.abs(dx * s + dz * c) < 2.9;
  }

  step(dt: number): void {
    if (this.spot && (this.tellIn -= dt) < 0) {
      const told = this.host.tell([{ x: this.spot.x, z: this.spot.z, yaw: this.spot.yaw, kind: truckKind(this.spot) }]);
      this.tellIn = told ? AGAIN : 2;
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.3;
    if (this.spot && this.key !== this.host.key()) this.clear();
    // Something was built where it stands
    if (this.spot && this.root) {
      const at = this.spot;
      this.spot = null;
      const blocked = cityBlocked(this.host.city(), at.x, at.z, 0.2);
      this.spot = at;
      if (blocked) this.clear();
    }
    const me = this.host.me();
    if (!me) return this.offer("", []);
    const near = (at: { x: number; z: number }, reach = CLOSE): boolean => Math.hypot(at.x - me.x, at.z - me.z) < reach;
    const { spot } = this;
    if (spot && near(spot, me.bike ? CLOSE + 3 : CLOSE)) {
      if (me.bike) return this.offer("load", me.speed < 4 && spot.open ? [["Aufladen", () => this.go("load")]] : []);
      return this.offer(`own${spot.bikes}${spot.open}`, [["Einsteigen", () => this.go()], ...(!spot.open && spot.bikes > 0 ? [["Motocross abladen", () => this.go("unload")] as [string, () => void]] : [])]);
    }
    const other = me.bike ? undefined : this.host.others().find((truck) => truck.bikes > 0 && near(truck));
    this.offer(other ? "other" : "", other ? [["Motocross nehmen", () => this.host.bike(behindTruck(other))]] : []);
  }

  private go(then?: "unload" | "load"): void {
    const { spot } = this;
    if (!spot) return;
    this.clear();
    this.host.drive(spot, then);
  }

  press(code: string): boolean {
    const first = code === "KeyF" ? this.card?.querySelector<HTMLButtonElement>("button") : null;
    first?.click();
    return Boolean(first);
  }

  private offer(key: string, acts: readonly (readonly [string, () => void])[]): void {
    const now = acts.length > 0 ? key : "";
    if (now === this.shown) return;
    this.shown = now;
    this.card?.remove();
    this.card = null;
    if (!now) return;
    this.card = document.createElement("div");
    this.card.className = "pt-card";
    acts.forEach(([text, run], i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `<b>${text}${i === 0 ? "<kbd>F</kbd>" : ""}</b>`;
      button.addEventListener("click", () => {
        button.blur();
        run();
      });
      this.card!.append(button);
    });
    document.body.append(this.card);
  }
}
