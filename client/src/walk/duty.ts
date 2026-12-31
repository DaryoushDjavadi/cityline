/**
 * Driving a call oneself: fire engine, ambulance, patrol car, or away from the police.
 * The rules of the city are in shared/src/calls.ts, the cars that flee and follow in chase.ts, their looks in render/callLayer.ts.
 */
import * as THREE from "three";
import { CALL_INFO, cellCoords, cellToWorld, cityGroundY, HOSE_MAX, isRoad, type CallKind, type CallOp, type CityCall, type CityState } from "../../../shared/src/index.ts";
import { playSfx, playSound } from "../audio/sfx.ts";
import { facadeOf, FLAMES, flameAt, patientSpot, type CallLayer, type Facade, type ShownCar } from "../render/callLayer.ts";
import { carNamed } from "../render/landCraft.ts";
import { Hunt, roadCellNear, roadNeighbours, roadWay, Runaway } from "./chase.ts";
import type { LandRide } from "./landRide.ts";
import "./duty.css";

export type DutyKind = CallKind | "flee";
const CAR: Readonly<Record<CallKind, string>> = { fire: "feuer", rescue: "rtw", thief: "streife" };
const COINS: Readonly<Record<DutyKind, number>> = { fire: 50, rescue: 50, thief: 60, flee: 60 };
/** Top speed of the car in landPhysics.ts. */
const TOP = 25;
const START_CELLS = 16;

export interface DutyHost {
  city(): CityState;
  layer: CallLayer;
  ride: LandRide;
  camera(): THREE.PerspectiveCamera;
  /** Gets into the car there; `duty` = index in LAND_CARS. */
  drive(at: { x: number; z: number; yaw: number }, duty?: number): void;
  send(op: CallOp): boolean;
  /** Coins for the player; says how many there really were. */
  pay(amount: number): number;
  flash(text: string): void;
  /** Friends see the cars too. */
  tell(cars: readonly ShownCar[]): void;
  jailed(): void;
}

interface Job {
  kind: DutyKind;
  call: CityCall | null;
  time: number;
  busy: number;
  thief: Runaway | null;
  hunt: Hunt | null;
  /** The injured person: 100 … 0, and whether on board. */
  health: number;
  aboard: boolean;
  halt: number;
  face: Facade | null;
  flames: number[];
  water: number;
  pump: number;
}

const middle = (city: CityState, cell: number): { x: number; z: number } => {
  const { x, y } = cellCoords(city, cell);
  return cellToWorld(city, x, y);
};

/** A road cell some streets away from the call, on the way from the station if there is one. */
export function dutyStart(city: CityState, call: Pick<CityCall, "kind" | "cell">): { x: number; z: number; yaw: number } | null {
  const spot = middle(city, call.cell);
  const goal = isRoad(city, call.cell) ? call.cell : roadCellNear(city, spot.x, spot.z, 2);
  if (goal < 0) return null;
  const station = city.services.indexOf(CALL_INFO[call.kind].crew);
  const out = station < 0 ? -1 : roadCellNear(city, middle(city, station).x, middle(city, station).z, 2);
  let way = out >= 0 ? roadWay(city, out, goal) : null;
  if (!way || way.length < 5) {
    // No station, or next door: from somewhere up the road
    const from = new Map([[goal, -1]]);
    const queue = [goal];
    for (let head = 0; head < queue.length && from.size < 260; head += 1) for (const next of roadNeighbours(city, queue[head]!)) if (!from.has(next)) { from.set(next, queue[head]!); queue.push(next); }
    way = [];
    for (let at = queue[queue.length - 1]!; at >= 0; at = from.get(at)!) way.push(at);
  }
  way = way.slice(-START_CELLS);
  const a = middle(city, way[0]!);
  const b = middle(city, way[1] ?? way[0]!);
  // `yaw` as for walking: 0 looks along −Z
  return { ...a, yaw: Math.atan2(b.x - a.x, b.z - a.z) - Math.PI };
}

export class Duty {
  private job: Job | null = null;
  private card: HTMLElement | null = null;
  private screen: HTMLElement | null = null;
  private readonly shown: Record<string, string> = {};
  private told = 0;
  private after = 0;
  private readonly aim = { u: 0, v: 0.5, on: false };
  private readonly keys = new Set<string>();
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane();
  private readonly spot = new THREE.Vector3();
  private readonly pointer = new THREE.Vector2();

  constructor(private readonly host: DutyHost) {}

  get active(): boolean { return this.job !== null; }
  get kind(): DutyKind | null { return this.job?.kind ?? null; }
  get hosing(): boolean { return this.screen !== null; }
  /** The call one drives oneself right now. */
  get callId(): number | null { return this.job?.call?.id ?? null; }

  /** A place to head for, for the arrow in the picture. */
  get target(): { name: string; x: number; z: number } | null {
    const { job } = this;
    if (!job || this.hosing) return null;
    const city = this.host.city();
    if (job.thief) return { name: "Dieb", x: job.thief.car.x, z: job.thief.car.z };
    if (job.kind === "fire" && job.face) return { name: "Brand", x: job.face.x, z: job.face.z };
    if (job.kind === "rescue" && job.call) {
      if (!job.aboard) return { name: "Verletzt", ...patientSpot(city, job.call.cell) };
      const clinic = this.clinic(city);
      return clinic ? { name: "Klinik", x: clinic.x, z: clinic.z } : null;
    }
    return null;
  }

  /** Cars nobody drives through. */
  carAt(x: number, z: number): { x: number; z: number } | null {
    for (const { car } of this.job?.hunt?.patrols ?? []) if (Math.hypot(car.x - x, car.z - z) < 3) return car;
    return null;
  }

  take(call: CityCall): boolean {
    const at = dutyStart(this.host.city(), call);
    if (!at) return false;
    this.stop();
    this.host.drive(at, carNamed(CAR[call.kind]));
    if (!this.host.ride.active) return false;
    this.begin(call.kind, call);
    return true;
  }

  /** The police are after the player; from the road, or in the middle of a ride. */
  flee(): void {
    if (this.job) return;
    this.begin("flee", null);
    playSound("siren", 0.8);
  }

  private begin(kind: DutyKind, call: CityCall | null): void {
    const city = this.host.city();
    this.after = 0;
    this.job = {
      kind, call, time: 0, busy: 0, health: 100, aboard: false, halt: 0, water: 0, pump: 0,
      thief: kind === "thief" ? new Runaway(call!.cell, city, TOP) : null,
      hunt: kind === "flee" ? new Hunt(TOP) : null,
      face: kind === "fire" ? facadeOf(city, call!.cell) : null,
      flames: FLAMES.map((_, i) => Math.max(0, Math.min(1, ((call?.left ?? 0) / 100) * FLAMES.length - i))),
    };
    if (call) this.host.send({ act: "busy", id: call.id });
    this.mount();
  }

  /** Off the job without an end; the cars and the card go. */
  stop(): void {
    this.dry();
    if (this.job?.call) this.host.layer.own.delete(this.job.call.id);
    if (this.job) {
      this.host.layer.show("", []);
      this.host.tell([]);
    }
    this.job = null;
    this.after = 0;
    this.card?.remove();
    this.card = null;
    document.body.classList.remove("on-duty");
  }

  step(dt: number): void {
    const { job, host } = this;
    if (this.after > 0 && (this.after -= dt) <= 0 && !job) this.stop();
    if (!job) return;
    if (!host.ride.active) return this.stop();
    const city = host.city();
    job.time += dt;
    const me = host.ride.body;
    if (job.call) {
      const now = city.progress?.calls?.list.find((call) => call.id === job.call!.id);
      if (!now) {
        const last = city.progress?.calls?.last;
        const own = last?.id === job.call.id && last.how === "player";
        return this.finish(own, own ? "" : "Die Kollegen haben es schon erledigt.");
      }
      job.call = now;
      if ((job.busy -= dt) <= 0) {
        job.busy = 9;
        host.send({ act: "busy", id: now.id });
      }
    }
    if (job.kind === "fire") this.fire(dt, job, city);
    else if (job.kind === "rescue") this.rescue(dt, job);
    else if (job.thief) {
      const news = job.thief.step(dt, city, me);
      if (news === "bump") { playSound("liftMast", 0.9); host.ride.say("Gerammt!", "good"); }
      this.paint("Dieb stoppen", "Bleib dicht dran oder ramm ihn", job.thief.held);
      const { x, z, yaw } = job.thief.car;
      this.cars(dt, [{ x, z, yaw, kind: 0 }]);
      if (news === "caught") return this.done(job);
    } else if (job.hunt) {
      const news = job.hunt.step(dt, city, me);
      if (news === "bump") playSound("liftMast", 0.8);
      const held = job.hunt.caught > 0.02;
      this.paint(held ? "Gib Gas!" : "Häng die Polizei ab", held ? "Gleich haben sie dich" : job.hunt.away > 0.02 ? "Sie sehen dich nicht mehr" : `${job.hunt.patrols.length === 1 ? "Eine Streife" : `${job.hunt.patrols.length} Streifen`} hinter dir`, held ? job.hunt.caught : job.hunt.away, held);
      this.cars(dt, job.hunt.patrols.map(({ car }) => ({ x: car.x, z: car.z, yaw: car.yaw, kind: 1 })));
      if (job.hunt.near < 90 && Math.floor(job.time / 1.4) !== Math.floor((job.time - dt) / 1.4)) playSound("siren", Math.max(0.15, 0.7 - job.hunt.near / 130));
      if (news === "away") return this.finish(true, "");
      if (news === "caught") {
        this.stop();
        playSfx("event");
        host.jailed();
      }
    }
  }

  private cars(dt: number, list: readonly ShownCar[]): void {
    this.host.layer.show("", list);
    if ((this.told -= dt) > 0) return;
    this.told = 0.15;
    this.host.tell(list);
  }

  /** Somebody rammed something in the ambulance. */
  bumped(hard: number): void {
    if (this.job?.kind !== "rescue" || !this.job.aboard || hard < 0.2) return;
    this.job.health = Math.max(0, this.job.health - 22 * hard);
    this.host.ride.say("Vorsichtig!", "bad");
  }

  private rescue(dt: number, job: Job): void {
    const me = this.host.ride.body;
    const goal = this.target;
    if (!goal) return this.finish(false, "Die Klinik gibt es nicht mehr.");
    const far = Math.hypot(goal.x - me.x, goal.z - me.z);
    const near = far < (job.aboard ? 13 : 8.5) && Math.abs(me.speed) < 3;
    job.halt = near ? job.halt + dt : 0;
    if (!job.aboard) {
      this.paint("Zum Notruf", far < 30 ? "Halt neben der verletzten Person" : "Folge dem Pfeil", near ? job.halt / 0.9 : 0);
      if (job.halt < 0.9) return;
      job.aboard = true;
      job.halt = 0;
      this.host.layer.dropPatient();
      playSfx("place");
      this.host.ride.say("Eingeladen, ab in die Klinik!", "good", 2);
      return;
    }
    job.health -= dt * 0.75;
    if (job.health <= 0) return this.finish(false, "Zu ruppig: Ein anderer Wagen hat übernommen.");
    this.paint("Ab in die Klinik", "Schnell, aber ohne Rempler", job.health / 100, job.health < 35);
    if (job.halt > 0.5) this.done(job);
  }

  private clinic(city: CityState): { x: number; z: number } | null {
    const at = city.services.indexOf(CALL_INFO.rescue.crew);
    if (at < 0) return null;
    const mid = middle(city, at);
    const road = roadCellNear(city, mid.x, mid.z, 2);
    return road < 0 ? mid : middle(city, road);
  }

  private done(job: Job): void {
    this.host.send({ act: "done", id: job.call!.id });
    this.finish(true, "");
  }

  private finish(won: boolean, why: string): void {
    const kind = this.job!.kind;
    this.stop();
    const coins = won ? this.host.pay(COINS[kind]) : 0;
    playSfx(won ? "achievement" : "event");
    const text = won ? { fire: "Feuer gelöscht!", rescue: "In guten Händen!", thief: "Dieb gestellt!", flee: "Abgehängt!" }[kind] : why;
    this.mount();
    this.paint(text, won ? (coins > 0 ? `+${coins} Taler` : "Gut gemacht") : "", won ? 1 : 0);
    this.after = 4;
  }

  // ---------------------------------------------------------------- water

  private fire(dt: number, job: Job, city: CityState): void {
    const me = this.host.ride.body;
    const face = job.face!;
    const far = Math.hypot(face.x - me.x, face.z - me.z);
    if (!this.hosing) {
      const near = far < 17 && Math.abs(me.speed) < 3.5;
      this.paint("Zum Brand", far < 34 ? "Halt direkt vor dem Haus" : "Folge dem Pfeil", 0);
      if (near) this.wet();
      return;
    }
    const all = job.flames.reduce((sum, one) => sum + one, 0);
    this.paint("Feuer löschen", "Halt den Strahl auf die Flammen", 1 - all / FLAMES.length);
    // A friend helps: the strongest flames give way
    const known = (job.call!.left / 100) * FLAMES.length;
    if (all > known + 0.6) job.flames[job.flames.indexOf(Math.max(...job.flames))]! -= Math.min(0.5, all - known);
    this.host.layer.own.set(job.call!.id, job.flames);
    const move = (a: string, b: string): number => Number(this.keys.has(a) || this.keys.has(b));
    this.aim.u += (move("KeyD", "ArrowRight") - move("KeyA", "ArrowLeft")) * dt * 1.1;
    this.aim.v += (move("KeyW", "ArrowUp") - move("KeyS", "ArrowDown")) * dt * 0.8;
    this.aim.u = Math.max(-1.6, Math.min(1.6, this.aim.u));
    this.aim.v = Math.max(0, Math.min(1.35, this.aim.v));
    if (this.aim.on || this.keys.has("Space")) this.spray(dt, job, face, city);
    if ((job.pump -= dt) < 0 || all <= 0.001) {
      job.pump = 0.4;
      if (job.water > 0.05 || all <= 0.001) {
        const amount = all <= 0.001 ? HOSE_MAX : Math.min(HOSE_MAX, job.water);
        job.water = Math.max(0, job.water - amount);
        this.host.send({ act: "hose", id: job.call!.id, amount });
      }
    }
  }

  private spray(dt: number, job: Job, face: Facade, city: CityState): void {
    const { layer, ride } = this.host;
    const me = ride.body;
    const tx = face.x - face.nz * this.aim.u * face.wide * 0.5;
    const tz = face.z + face.nx * this.aim.u * face.wide * 0.5;
    const ty = face.y + face.high * this.aim.v * 0.92 + 0.5;
    const [sx, sy, sz] = [me.x, cityGroundY(city, me.x, me.z) + 3, me.z];
    const fly = Math.max(0.35, Math.hypot(tx - sx, ty - sy, tz - sz) / 21);
    for (let n = Math.floor(dt * 230 + Math.random()); n > 0; n -= 1) {
      const j = (): number => (Math.random() - 0.5) * 0.9;
      layer.water.emit(sx, sy, sz, (tx - sx) / fly + j(), (ty - sy) / fly + 4.9 * fly + j(), (tz - sz) / fly + j(), fly * (0.92 + Math.random() * 0.12));
    }
    if (Math.floor(job.time / 0.45) !== Math.floor((job.time - dt) / 0.45)) playSound("squirt", 0.7);
    job.flames.forEach((size, i) => {
      if (size <= 0) return;
      const [u, v] = FLAMES[i]!;
      const off = Math.hypot((this.aim.u - u) * face.wide * 0.5, (this.aim.v - v) * face.high * 0.92);
      if (off > 1.5) return;
      const less = Math.min(size, dt / 1.5 * (1 - off / 3));
      job.flames[i] = size - less;
      job.water += (less * 100) / FLAMES.length;
      if (Math.random() < dt * 16) {
        const at = flameAt(face, i, 0.9);
        layer.steam.emit(at.x, at.y + 0.6, at.z, (Math.random() - 0.5) * 1.5, 1.6, (Math.random() - 0.5) * 1.5, 1.3);
      }
      if (job.flames[i]! <= 0) { playSfx("click"); this.buzz(20); }
    });
  }

  private buzz(ms: number): void {
    if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(ms);
  }

  /** The engine stands: out with the hose. */
  private wet(): void {
    const { ride } = this.host;
    ride.setScript({});
    ride.body.speed = 0;
    document.body.classList.add("duty-hose");
    const el = document.createElement("div");
    el.id = "duty-hose";
    el.innerHTML = '<div class="dh-aim"></div><button type="button" class="sk-btn" data-act="off">Weiterfahren</button>';
    const point = (e: PointerEvent): void => {
      // A finger would cover the place: the water goes a little above it
      const up = e.pointerType === "touch" ? 44 : 0;
      this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - ((e.clientY - up) / innerHeight) * 2);
      const face = this.job?.face;
      if (!face) return;
      this.ray.setFromCamera(this.pointer, this.host.camera());
      this.plane.setFromNormalAndCoplanarPoint(this.spot.set(face.nx, 0, face.nz), new THREE.Vector3(face.x, 0, face.z));
      const hit = this.ray.ray.intersectPlane(this.plane, this.spot);
      if (!hit) return;
      this.aim.u = ((hit.z - face.z) * face.nx - (hit.x - face.x) * face.nz) / (face.wide * 0.5);
      this.aim.v = (hit.y - face.y - 0.5) / (face.high * 0.92);
    };
    el.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      e.preventDefault();
      this.aim.on = true;
      try { el.setPointerCapture(e.pointerId); } catch { /* already up again */ }
      point(e);
    });
    el.addEventListener("pointermove", point);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(type, () => { this.aim.on = false; });
    el.addEventListener("touchstart", (e) => { if (e.cancelable && !(e.target as HTMLElement).closest("button")) e.preventDefault(); }, { passive: false });
    el.querySelector("button")!.addEventListener("click", () => this.stop());
    document.body.append(el);
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("keyup", this.onKey, true);
    this.screen = el;
    this.aim.u = 0;
    this.aim.v = 0.3;
    playSfx("toggle");
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.type === "keydown") this.keys.add(e.code);
    else this.keys.delete(e.code);
  };

  private dry(): void {
    if (!this.screen) return;
    this.screen.remove();
    this.screen = null;
    this.keys.clear();
    this.aim.on = false;
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("keyup", this.onKey, true);
    document.body.classList.remove("duty-hose");
    this.host.ride.setScript(null);
  }

  /** While hosing one stands across the street from the fire. Called after the ride moved the camera. */
  view(): void {
    const face = this.job?.face;
    if (!this.screen || !face) return;
    const camera = this.host.camera();
    const city = this.host.city();
    const back = 10.6 + Math.max(0, face.high - 8) * 0.35;
    const [x, z] = [face.x + face.nx * back - face.nz * 1.6, face.z + face.nz * back + face.nx * 1.6];
    camera.position.set(x, cityGroundY(city, x, z) + 3.4 + face.high * 0.16, z);
    camera.lookAt(face.x, face.y + face.high * 0.56, face.z);
    camera.fov = Math.min(84, (camera.aspect < 1 ? 76 : 60) + Math.max(0, face.high - 8) * 2.6);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Where the water goes
    const p = this.spot.set(face.x - face.nz * this.aim.u * face.wide * 0.5, face.y + face.high * this.aim.v * 0.92 + 0.5, face.z + face.nx * this.aim.u * face.wide * 0.5).project(camera);
    this.screen.querySelector<HTMLElement>(".dh-aim")!.style.transform = `translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`;
  }

  // ---------------------------------------------------------------- display

  private mount(): void {
    this.card?.remove();
    for (const key of Object.keys(this.shown)) delete this.shown[key];
    const el = document.createElement("div");
    el.id = "duty-card";
    el.setAttribute("role", "status");
    el.innerHTML = "<b></b><span></span><i><u></u></i>";
    document.body.append(el);
    document.body.classList.add("on-duty");
    this.card = el;
  }

  private paint(title: string, text: string, part: number, bad = false): void {
    const { card, shown } = this;
    if (!card) return;
    if (shown.title !== title) card.children[0]!.textContent = shown.title = title;
    if (shown.text !== text) card.children[1]!.textContent = shown.text = text;
    const wide = part.toFixed(2);
    if (shown.wide !== wide) {
      shown.wide = wide;
      const bar = card.children[2] as HTMLElement;
      bar.hidden = part <= 0;
      (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, part))})`;
    }
    if (shown.bad !== String(bad)) {
      shown.bad = String(bad);
      card.classList.toggle("bad", bad);
    }
  }
}
