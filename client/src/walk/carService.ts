/**
 * Everything around the own car but the driving: petrol gauge, filling up, canister, tow truck,
 * and the motocross bike that comes off the pickup and goes on again.
 */
import "./carService.css";
import * as THREE from "three";
import { CANISTER_LITRES, cellCoords, cellToWorld, cityBlocked, cityGroundY, fuelCost, nextStation, TANK_LITRES, type CityState } from "../../../shared/src/index.ts";
import { loopSound, playSfx, playSound } from "../audio/sfx.ts";
import { fleetObject } from "../render/cityFleet.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { BIKE_OUT, bikeFigure, fuelCan, stepBikeFigure, type LandCraft } from "../render/landCraft.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { roadCellNear, roadNeighbours } from "./chase.ts";
import { FuelTank } from "./fuelTank.ts";
import type { LandBody } from "./landPhysics.ts";

export type FuelAct = "pump" | "tow";
export interface CarServiceHost {
  city: () => CityState;
  scene: THREE.Scene;
  avatar: AvatarConfig;
  body: LandBody;
  craft: () => LandCraft;
  /** Takes the euros from the city. */
  pay: (act: FuelAct, cell: number, litres: number) => void;
  /** The bike stands on the ground behind the pickup. */
  unloaded: () => void;
  say: (text: string, tone?: "" | "good" | "bad", seconds?: number) => void;
  /** The car was put down somewhere else. */
  moved: () => void;
}

const NEAR = 13;
const SECONDS = { pump: 2.2, can: 2.4, tow: 5.2, unload: 4.2, load: 3.6 } as const;
type Job = keyof typeof SECONDS;
const euros = (n: number): string => (n > 0 ? `${n.toLocaleString("de-DE")} €` : "geschenkt");
const PUMP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M7 7h5v4H7zM15 11h2a2 2 0 0 1 2 2v4a1.500 1.500 0 0 0 3 0V9l-3-3"/></svg>';

const tank = new FuelTank(typeof localStorage === "undefined" ? null : localStorage);

export class CarService {
  private job: { kind: Job; time: number; from: number; litres: number; spot: { x: number; z: number; yaw: number } | null } | null = null;
  private readonly gauge = document.createElement("div");
  private readonly acts = document.createElement("div");
  private readonly shade = document.createElement("div");
  private looked = 0;
  private painted = "";
  private near: ReturnType<typeof nextStation> = null;
  private warned = false;
  private prop: THREE.Object3D | null = null;
  /** Where the tow truck picked the car up. */
  private origin: { x: number; z: number } | null = null;

  constructor(private readonly host: CarServiceHost, hud: HTMLElement, model: number) {
    tank.enter(model);
    this.gauge.className = "fu-gauge";
    this.gauge.innerHTML = `${PUMP}<i><b></b></i><span></span>`;
    this.gauge.setAttribute("role", "meter");
    this.gauge.setAttribute("aria-label", "Tank");
    this.acts.className = "fu-acts";
    this.shade.className = "fu-shade";
    hud.querySelector(".wr-left")!.append(this.gauge);
    hud.append(this.acts, this.shade);
    document.body.classList.add("has-tank");
    this.acts.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      button?.blur();
      if (button) this.act(button.dataset.f as Job);
    });
  }

  /** Another car was picked. */
  enter(model: number): void {
    this.drop();
    tank.enter(model);
    this.warned = false;
    this.looked = 0;
  }

  /** How fast the car still goes: 1, or a crawl with an empty tank. */
  get pace(): number { return tank.empty ? 0.15 : 1; }
  get busy(): boolean { return this.job !== null; }
  /** The camera steps aside: 1 while the bike comes off or goes on. */
  get aside(): number { return this.job?.kind === "unload" || this.job?.kind === "load" ? 1 : 0; }

  /** Next station once it is needed, for the arrow. */
  get target(): { name: string; x: number; z: number } | null {
    return tank.low && !this.job && this.near && this.near.far > NEAR ? { name: "Tankstelle", x: this.near.x, z: this.near.z } : null;
  }

  /** Straight on with it: from the parked pickup. */
  begin(kind: "unload" | "load"): void {
    this.job = null;
    this.start(kind);
  }

  key(code: string): boolean {
    if (code !== "KeyF") return false;
    this.acts.querySelector<HTMLButtonElement>("button")?.click();
    return true;
  }

  private act(kind: Job): void {
    if (this.job || Math.abs(this.host.body.speed) > 1.5) return;
    if (kind === "unload" && !this.roomBehind()) return this.host.say("Hinter dem Wagen ist kein Platz", "bad", 1.8);
    this.start(kind);
  }

  private roomBehind(): boolean {
    const { x, z, yaw } = this.host.body;
    for (let d = 3.4; d <= -BIKE_OUT + 0.8; d += 0.8) if (cityBlocked(this.host.city(), x - Math.sin(yaw) * d, z - Math.cos(yaw) * d, 0.5)) return false;
    return true;
  }

  private start(kind: Job): void {
    const { host } = this;
    this.job = { kind, time: 0, from: tank.level, litres: tank.room, spot: null };
    this.looked = 0;
    host.body.speed = 0;
    const craft = host.craft();
    if (kind === "pump") host.pay("pump", this.near?.cell ?? 0, tank.room);
    else if (kind === "can") {
      this.prop = new THREE.Group();
      this.prop.add(bikeFigure(host.avatar), fuelCan());
      this.prop.position.set(-1.75, 0, -1.25);
      this.prop.rotation.y = Math.PI / 2;
      craft.root.add(this.prop);
    } else if (kind === "tow") {
      const city = host.city();
      const road = this.near ? roadCellNear(city, this.near.x, this.near.z, 2) : -1;
      if (road >= 0) {
        const at = cellCoords(city, road);
        const here = cellToWorld(city, at.x, at.y);
        const next = roadNeighbours(city, road)[0];
        const there = next === undefined ? null : cellToWorld(city, cellCoords(city, next).x, cellCoords(city, next).y);
        this.job.spot = { ...here, yaw: there ? Math.atan2(there.x - here.x, there.z - here.z) : host.body.yaw };
      }
      host.pay("tow", this.near?.cell ?? 0, tank.room);
      this.prop = fleetObject("abschlepp", 0xe8652d) ?? new THREE.Group();
      host.scene.add(this.prop);
      playSound("horn", 0.5);
    } else {
      if (kind === "load") craft.load(craft.truck?.bikes.length ?? 0);
      this.prop = bikeFigure(host.avatar);
      craft.root.add(this.prop);
      craft.rider.visible = false;
      playSfx("click");
    }
  }

  /** Puts everything away that a job left standing. */
  private drop(): void {
    if (this.prop) {
      this.prop.removeFromParent();
      // The tow truck belongs to the traffic
      if (this.job?.kind !== "tow") disposeObject3D(this.prop);
      this.prop = null;
    }
    this.shade.style.opacity = "0";
    this.job = null;
  }

  dispose(): void {
    this.drop();
    document.body.classList.remove("has-tank");
    tank.save();
  }

  /** Before the car moves; true = it stands still meanwhile. */
  step(dt: number): boolean {
    const { job, host } = this;
    if (!job) return false;
    job.time += dt;
    const k = Math.min(1, job.time / SECONDS[job.kind]);
    const craft = host.craft();
    if (job.kind === "pump") {
      tank.fill(job.from + (1 - job.from) * k);
      loopSound("rollStreet", 0.25, 0.3 + k * 0.5);
    } else if (job.kind === "can") {
      // Up to the filler neck, tipping, and away again
      const up = Math.min(1, k * 4, (1 - k) * 5);
      const can = this.prop!.children[1]!;
      can.position.set(0, 0.5 + up * 0.25, 0.42);
      can.rotation.set(0, -Math.PI / 2, -1.15 * Math.min(1, Math.max(0, (up - 0.5) * 2)));
      craft.rider.visible = false;
    } else if (job.kind === "tow") this.tow(k);
    else {
      const way = job.kind === "unload" ? k : 1 - k;
      craft.unloading(way);
      craft.rider.visible = false;
      stepBikeFigure(this.prop!, craft, way, job.time);
    }
    if (k < 1) return true;
    const { kind } = job;
    this.drop();
    craft.rider.visible = true;
    this.looked = 0;
    if (kind === "pump" || kind === "tow") {
      tank.fill();
      this.warned = false;
      playSfx("cash");
      host.say("Vollgetankt", "good", 1.6);
    } else if (kind === "can") {
      tank.pour();
      host.say(`${CANISTER_LITRES} Liter aus dem Kanister`, "good", 1.8);
    } else if (kind === "load") {
      craft.load(craft.truck?.bikes.length ?? 0);
      host.say("Aufgeladen und festgezurrt", "good", 1.6);
    } else host.unloaded();
    return true;
  }

  /** The tow truck backs up, takes the car along, and leaves it at the station. */
  private tow(k: number): void {
    const { host, prop } = this;
    const job = this.job!;
    const { body } = host;
    const hook = 5.6;
    let ahead = hook;
    if (k < 0.3) ahead = hook + (1 - k / 0.3) ** 2 * 26;
    else if (k < 0.62) {
      const d = ((k - 0.3) / 0.32) ** 2 * 14;
      this.pull(d);
    } else {
      if (job.from !== -1) {
        job.from = -1;
        this.pull(0);
        if (job.spot) Object.assign(body, { x: job.spot.x, z: job.spot.z, yaw: job.spot.yaw, way: job.spot.yaw, speed: 0 });
        host.moved();
      }
      ahead = hook + (Math.max(0, k - 0.74) / 0.26) ** 2 * 34;
    }
    const [fx, fz] = [Math.sin(body.yaw), Math.cos(body.yaw)];
    const [x, z] = [body.x + fx * ahead, body.z + fz * ahead];
    const city = host.city();
    prop!.position.set(x, cityGroundY(city, x, z), z);
    prop!.rotation.set(Math.atan2(cityGroundY(city, x - fx * 1.6, z - fz * 1.6) - cityGroundY(city, x + fx * 1.6, z + fz * 1.6), 3.2), body.yaw, 0, "YXZ");
    this.shade.style.opacity = String(Math.max(0, Math.min(1, (k - 0.5) * 11, (0.76 - k) * 11)).toFixed(2));
  }

  private pull(d: number): void {
    const { body } = this.host;
    this.origin ??= { x: body.x, z: body.z };
    body.x = this.origin.x + Math.sin(body.yaw) * d;
    body.z = this.origin.z + Math.cos(body.yaw) * d;
    if (d === 0) this.origin = null;
  }

  /** After the car moved. */
  after(dt: number, gas: number): void {
    const { host } = this;
    const { body } = host;
    if (!this.job && body.mode !== "crash") tank.use(Math.abs(body.speed) * dt, gas);
    if ((this.looked -= dt) > 0) return;
    this.looked = 0.25;
    const city = host.city();
    this.near = nextStation(city, body.x, body.z);
    if (tank.low && !this.warned && !this.job) {
      this.warned = true;
      playSfx("reject");
      host.say(tank.empty ? "Tank leer" : this.near ? "Ab zur Tankstelle" : "Tank fast leer", "bad", 2.4);
    }
    this.paint(city);
  }

  private paint(city: CityState): void {
    const { body } = this.host;
    const still = !this.job && body.mode === "ground" && Math.abs(body.speed) < 1.5;
    const at = this.near && this.near.far <= NEAR;
    const cell = this.near?.cell ?? -1;
    const litres = Math.ceil(tank.room);
    const buttons: [Job, string, string][] = [];
    if (still && at && tank.level < 0.96) buttons.push(["pump", "Volltanken", `${euros(fuelCost(city, "pump", cell, tank.room))} aus der Stadtkasse`]);
    else if (still && tank.empty) {
      if (tank.can) buttons.push(["can", "Kanister", `${CANISTER_LITRES} Liter`]);
      buttons.push(["tow", this.near ? "Abschleppen" : "Pannendienst", `${euros(fuelCost(city, "tow", cell, tank.room))} aus der Stadtkasse`]);
    }
    if (still && !tank.empty && this.host.craft().bikes > 0) buttons.push(["unload", "Motocross abladen", ""]);
    const far = tank.low && !at ? (this.near ? `Tankstelle ${Math.round(this.near.far / 10) * 10} m` : "Keine Tankstelle in der Stadt") : at && tank.level < 0.96 ? "Zapfsäule" : "";
    const key = `${litres}|${far}|${buttons.join(";")}|${tank.empty}`;
    if (key === this.painted) return;
    this.painted = key;
    this.gauge.classList.toggle("low", tank.low);
    this.gauge.setAttribute("aria-valuenow", String(Math.round(tank.level * 100)));
    this.gauge.querySelector("b")!.style.transform = `scaleX(${tank.level.toFixed(3)})`;
    this.gauge.querySelector("span")!.textContent = far || (tank.empty ? "Leer" : `${TANK_LITRES - litres} l`);
    this.acts.innerHTML = buttons.map(([id, title, note], i) => `<button type="button" data-f="${id}"><b>${title}${i === 0 ? "<kbd>F</kbd>" : ""}</b>${note ? `<small>${note}</small>` : ""}</button>`).join("");
  }
}
