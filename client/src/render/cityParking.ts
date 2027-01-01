/**
 * 0.137: client-side parking search for city cars. Every now and then a car wants to park:
 * it takes a free bay on a Parkplatz nearby (and stands there for a while), otherwise it
 * circles with a warning icon above it and honks now and then. Deterministic enough for a
 * view, nothing here touches the shared simulation.
 */
import * as THREE from "three";
import { playSfx } from "../audio/sfx.ts";
import { PARKING_BAYS } from "./parkingModel.ts";

export interface ParkingLot {
  index: number;
  x: number;
  y: number;
  z: number;
  /** Turn of the whole lot around its middle. */
  yaw: number;
  bays: (string | null)[];
}

interface CarPark {
  mode: "drive" | "parked" | "search";
  timer: number;
  lot: number;
  bay: number;
  leftAt?: number;
}

const REACH = 75; // world units (~7 cells)
const MAX_ICONS = 14;

/** Who stands where, as one player tells the others: every client would otherwise fill the bays its own way. */
export interface ParkingNews {
  lots: [index: number, bays: (string | null)[]][];
  search: string[];
  misses: number;
}
/** After this long without news a client runs its own bays again. */
const LED_FOR = 14;

function rand(seed: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function warningTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.arc(32, 32, 29, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2f6fd0";
    g.beginPath();
    g.arc(32, 32, 25, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ffffff";
    g.font = "bold 36px system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("P", 32, 34);
    g.strokeStyle = "#e0342c";
    g.lineWidth = 7;
    g.beginPath();
    g.arc(32, 32, 25, 0, Math.PI * 2);
    g.moveTo(14, 14);
    g.lineTo(50, 50);
    g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class CityParking {
  private lots: ParkingLot[] = [];
  private cars = new Map<string, CarPark>();
  private honkCooldown = 4;
  private icons: THREE.Sprite[] = [];
  private material: THREE.SpriteMaterial | null = null;
  private time = 0;
  private ledUntil = -1;
  /** Cars that gave up without a bay (for hints). */
  misses = 0;

  constructor(private readonly scene: THREE.Scene) {}

  setLots(lots: { index: number; x: number; y: number; z: number; yaw: number }[]): void {
    const old = new Map(this.lots.map((lot) => [lot.index, lot]));
    this.lots = lots.map((lot) => {
      const prev = old.get(lot.index);
      return { ...lot, bays: prev ? prev.bays : PARKING_BAYS.map(() => null) };
    });
    // Cars parked on a lot that was torn down drive off.
    const alive = new Set(this.lots.map((lot) => lot.index));
    for (const [id, car] of this.cars) {
      if (car.mode === "parked" && !alive.has(car.lot)) this.cars.set(id, { mode: "drive", timer: 20, lot: -1, bay: -1 });
    }
  }

  /** True while another player says who parks where. */
  get led(): boolean {
    return this.time < this.ledUntil;
  }

  news(): ParkingNews {
    const search: string[] = [];
    for (const [id, car] of this.cars) if (car.mode === "search" && search.length < MAX_ICONS) search.push(id);
    return { lots: this.lots.map((lot) => [lot.index, lot.bays.slice()]), search, misses: this.misses };
  }

  /** Same bays, same searching cars, same count as with the player who leads. */
  adopt(news: ParkingNews): void {
    this.ledUntil = this.time + LED_FOR;
    this.misses = news.misses;
    const told = new Map(news.lots);
    const parked = new Set<string>();
    for (const lot of this.lots) for (const id of told.get(lot.index) ?? []) if (id) parked.add(id);
    for (const [id, car] of this.cars) if (car.mode === "parked" && !parked.has(id)) this.leave(id, car);
    for (const lot of this.lots) {
      const bays = told.get(lot.index);
      if (!bays) continue;
      lot.bays = lot.bays.map((_, bay) => bays[bay] ?? null);
      lot.bays.forEach((id, bay) => {
        if (!id) return;
        const car = this.cars.get(id);
        if (car?.mode === "parked" && car.lot === lot.index && car.bay === bay) return;
        this.cars.set(id, { mode: "parked", timer: 20 + rand(id, 3) * 30, lot: lot.index, bay });
      });
    }
    const search = new Set(news.search);
    for (const [id, car] of this.cars) {
      if (car.mode === "parked") continue;
      if (search.has(id)) car.mode = "search";
      else if (car.mode === "search") {
        car.mode = "drive";
        car.timer = 20;
      }
    }
  }

  occupancy(index: number): { used: number; total: number } | null {
    const lot = this.lots.find((entry) => entry.index === index);
    if (!lot) return null;
    return { used: lot.bays.filter((bay) => bay !== null).length, total: lot.bays.length };
  }

  /** 0.138: city index of the lot a car is parked on, −1 when it is not parked. */
  parkedLot(id: string): number {
    const car = this.cars.get(id);
    return car && car.mode === "parked" ? car.lot : -1;
  }

  /** 0.138.1 (tests): what the parking search is doing. */
  debug(): { lots: number; bays: number; used: number; drive: number; parked: number; search: number; misses: number; time: number; minTimer: number } {
    let drive = 0, parked = 0, search = 0, minTimer = Infinity;
    for (const car of this.cars.values()) {
      if (car.mode === "drive") { drive += 1; minTimer = Math.min(minTimer, car.timer); } else if (car.mode === "parked") parked += 1; else search += 1;
    }
    const bays = this.lots.reduce((n, lot) => n + lot.bays.length, 0);
    const used = this.lots.reduce((n, lot) => n + lot.bays.filter((bay) => bay !== null).length, 0);
    return { lots: this.lots.length, bays, used, drive, parked, search, misses: this.misses, time: Math.round(this.time), minTimer: Math.round(minTimer) };
  }

  /** 0.138.1: parked, or pulled out moments ago (so it visibly drives off before the roster drops it). */
  isHeld(id: string): boolean {
    const car = this.cars.get(id);
    return !!car && (car.mode === "parked" || (car.leftAt !== undefined && this.time - car.leftAt < 8));
  }

  isParked(id: string): boolean {
    return this.cars.get(id)?.mode === "parked";
  }

  isSearching(id: string): boolean {
    return this.cars.get(id)?.mode === "search";
  }

  /** World pose of a parked car's bay. */
  bayPose(id: string): { x: number; y: number; z: number; rot: number } | null {
    const car = this.cars.get(id);
    if (!car || car.mode !== "parked") return null;
    const lot = this.lots.find((entry) => entry.index === car.lot);
    const bay = PARKING_BAYS[car.bay];
    if (!lot || !bay) return null;
    const [sin, cos] = [Math.sin(lot.yaw), Math.cos(lot.yaw)];
    return { x: lot.x + bay.x * cos + bay.z * sin, y: lot.y, z: lot.z + bay.z * cos - bay.x * sin, rot: bay.rot + lot.yaw };
  }

  /**
   * Advance the parking wishes. `enabled` is false for very small towns (no searching yet).
   * `walkers` are the live city cars (x/z already placed); `focus` is the camera target for honks.
   */
  step(dt: number, walkers: readonly { id: string; x: number; z: number }[], focus: { x: number; z: number }, enabled: boolean): void {
    this.time += dt;
    if (dt <= 0) return;
    const live = new Set<string>();
    let searchingNear = 0;
    const led = this.led;
    for (const walker of walkers) {
      live.add(walker.id);
      let car = this.cars.get(walker.id);
      if (!car) {
        // 0.138.1: a roster car only drives ~10–20 s before the roster swaps it, so it has to look
        // for a bay soon (it used to wait 15–65 s and was always gone first, so nobody ever parked).
        car = { mode: "drive", timer: 2 + rand(walker.id, 1) * 10, lot: -1, bay: -1 };
        this.cars.set(walker.id, car);
      }
      if (led) {
        if (car.mode === "search" && Math.hypot(walker.x - focus.x, walker.z - focus.z) < 140) searchingNear += 1;
        continue;
      }
      car.timer -= dt;
      if (car.mode === "parked") {
        if (car.timer <= 0) this.leave(walker.id, car);
        continue;
      }
      if (car.mode === "drive") {
        if (car.timer > 0 || !enabled) continue;
        if (!this.tryPark(walker, car)) {
          car.mode = "search";
          car.timer = 10 + rand(walker.id, Math.floor(this.time)) * 8;
        }
        continue;
      }
      // Searching: a bay may free up meanwhile.
      if (this.tryPark(walker, car)) continue;
      if (Math.hypot(walker.x - focus.x, walker.z - focus.z) < 140) searchingNear += 1;
      if (car.timer <= 0) {
        this.misses += 1;
        car.mode = "drive";
        car.timer = 35 + rand(walker.id, Math.floor(this.time) + 7) * 45;
      }
    }
    for (const [id, car] of this.cars) {
      if (live.has(id)) continue;
      if (car.mode === "parked") this.release(car);
      this.cars.delete(id);
    }
    this.honkCooldown -= dt;
    if (searchingNear > 0 && this.honkCooldown <= 0) {
      playSfx("honk");
      this.honkCooldown = Math.max(4, 14 - searchingNear * 1.5) + Math.random() * 5;
    }
  }

  /** Warning icons above searching cars. */
  paint(walkers: readonly { id: string; x: number; z: number }[], heightAt: (walker: { id: string; x: number; z: number }) => number, visible: boolean): void {
    let used = 0;
    if (visible) {
      for (const walker of walkers) {
        if (used >= MAX_ICONS) break;
        if (this.cars.get(walker.id)?.mode !== "search") continue;
        const sprite = this.icon(used);
        const bob = Math.sin(this.time * 3 + used) * 0.25;
        sprite.position.set(walker.x, heightAt(walker) + 3.6 + bob, walker.z);
        sprite.visible = true;
        used += 1;
      }
    }
    for (let i = used; i < this.icons.length; i += 1) this.icons[i].visible = false;
  }

  dispose(): void {
    for (const sprite of this.icons) this.scene.remove(sprite);
    this.icons = [];
    this.material?.map?.dispose();
    this.material?.dispose();
    this.material = null;
  }

  private icon(slot: number): THREE.Sprite {
    if (!this.material) this.material = new THREE.SpriteMaterial({ map: warningTexture(), depthTest: false, transparent: true });
    while (this.icons.length <= slot) {
      const sprite = new THREE.Sprite(this.material);
      sprite.scale.set(2.6, 2.6, 1);
      sprite.renderOrder = 9;
      sprite.visible = false;
      this.scene.add(sprite);
      this.icons.push(sprite);
    }
    return this.icons[slot];
  }

  private tryPark(walker: { id: string; x: number; z: number }, car: CarPark): boolean {
    let best: ParkingLot | null = null;
    let bestDist = REACH;
    for (const lot of this.lots) {
      const d = Math.hypot(lot.x - walker.x, lot.z - walker.z);
      if (d >= bestDist || !lot.bays.includes(null)) continue;
      best = lot;
      bestDist = d;
    }
    if (!best) return false;
    const bay = best.bays.indexOf(null);
    best.bays[bay] = walker.id;
    car.mode = "parked";
    car.lot = best.index;
    car.bay = bay;
    car.timer = 18 + rand(walker.id, Math.floor(this.time) + 3) * 30;
    return true;
  }

  private leave(id: string, car: CarPark): void {
    this.release(car);
    car.leftAt = this.time;
    car.mode = "drive";
    car.timer = 30 + rand(id, Math.floor(this.time) + 11) * 50;
    car.lot = -1;
    car.bay = -1;
  }

  private release(car: CarPark): void {
    const lot = this.lots.find((entry) => entry.index === car.lot);
    if (lot && lot.bays[car.bay] !== undefined) lot.bays[car.bay] = null;
  }
}
