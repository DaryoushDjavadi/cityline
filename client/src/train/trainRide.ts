/** Going by train: as a passenger, or at the controls. Whoever stops exactly at the mark earns the most. */
import * as THREE from "three";
import { CAR_ROOM, TRAIN_DWELL, TRAIN_MODELS, trainPose, type TrainTrack } from "../../../shared/src/index.ts";
import type { DrivenTrain, MonorailLayer } from "../render/monorailLayer.ts";
import { rideButtonInner, setRideButton } from "../walk/rideButtons.ts";

export interface TrainRideHost {
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  layer: MonorailLayer;
  track: () => TrainTrack | null;
  /** Is a friend at the controls of this line? */
  taken: () => boolean;
  /** The own train as the others should see it, null = given back to the timetable. */
  tell: (train: DrivenTrain | null) => void;
  earn: (amount: number) => void;
  sound: (name: "bell" | "good" | "bad") => void;
  hum: (speed: number) => void;
  /** Got off near this stop; `aside` = something else begins right away. */
  onStop: (stop: number, x: number, z: number, aside: boolean) => void;
}

/** Metres off the mark: up to where, what it is called, what it brings. */
const MARKS: readonly (readonly [off: number, text: string, coins: number])[] = [
  [0.35, "Punktlandung!", 14],
  [1, "Sehr genau", 9],
  [2.2, "Gut gehalten", 5],
  [4, "Gerade noch", 2],
];
const NEAR = 4;
const PULL = 1.7;
const BRAKE = 2.9;
const BOARDING = 4.5;

export class TrainRide {
  active = false;
  driving = false;
  /** Metres along the line, speed and direction of the own train. */
  s = 0;
  speed = 0;
  dir: 1 | -1 = 1;
  id = 0;
  private n = 0;
  private host!: TrainRideHost;
  private hud: HTMLElement | null = null;
  private cab = false;
  private lookYaw = 0;
  private lookPitch = 0;
  private far = 26;
  private readonly keys = new Set<string>();
  private readonly held = { gas: false, brake: false };
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private halt = 0;
  private stop = -1;
  private goal = 0;
  private toldAt = 0;
  private sayUntil = 0;
  private sum = 0;
  private stopsMade = 0;
  private readonly aim = new THREE.Vector3();
  private fresh = true;
  private clock = 0;

  begin(id: number, stop: number, drive: boolean, host: TrainRideHost): boolean {
    this.end();
    this.host = host;
    const track = host.track();
    if (!track || track.trains === 0) return false;
    Object.assign(this, { active: true, driving: false, id, n: 0, speed: 0, sum: 0, stopsMade: 0, lookYaw: 0.5, lookPitch: 0.32, fresh: true, cab: false, stop: -1, clock: 0 });
    this.keys.clear();
    this.held.gas = this.held.brake = false;
    this.fingers.clear();
    this.mount();
    if (drive) this.takeOver(Math.max(0, stop));
    else if (stop >= 0) this.n = this.nextAt(track, stop);
    this.listen(true);
    this.paint();
    return true;
  }

  /** The train that comes to this stop first. */
  private nextAt(track: TrainTrack, stop: number): number {
    const now = this.host.layer.now;
    let best = 0;
    let soon = Infinity;
    for (let n = 0; n < track.trains; n += 1) for (const leg of track.legs) {
      if (leg.stop !== stop) continue;
      const wait = (((leg.start + TRAIN_DWELL - (now + (track.period * n) / track.trains)) % track.period) + track.period) % track.period;
      if (wait < soon) [soon, best] = [wait, n];
    }
    return best;
  }

  private takeOver(stop = -1): void {
    const track = this.host.track();
    if (!track || this.host.taken()) return this.say("Diese Linie fährt gerade jemand anders.");
    if (stop < 0) {
      // From the seat straight to the controls: the train stays where it is
      const pose = trainPose(track, this.host.layer.now, this.n);
      this.s = pose.s;
      this.dir = pose.dir;
      this.speed = pose.stopped >= 0 ? 0 : TRAIN_MODELS[track.line.model]!.speed * 0.7;
      this.stop = -1;
      this.goal = pose.stopped >= 0 ? pose.stopped : this.ahead(track);
      if (pose.stopped >= 0) this.arrive(track, false);
    } else {
      this.s = track.stops[stop]!;
      this.dir = !track.line.loop && stop === track.stops.length - 1 ? -1 : 1;
      this.speed = 0;
      this.goal = stop;
      this.arrive(track, false);
    }
    this.driving = true;
    this.send(true);
    this.paint();
    this.say("Halte genau an der Markierung!");
  }

  /** First stop in front of the train. */
  private ahead(track: TrainTrack): number {
    let best = -1;
    let near = Infinity;
    track.stops.forEach((at, i) => {
      const d = this.way(track, at);
      if (d > -NEAR && d < near) [near, best] = [d, i];
    });
    if (best >= 0) return best;
    this.dir = this.dir === 1 ? -1 : 1;
    return this.dir === 1 ? 0 : track.stops.length - 1;
  }

  /** Metres still to go to a place, below zero = behind the train. */
  private way(track: TrainTrack, at: number): number {
    const d = (at - this.s) * this.dir;
    if (!track.line.loop) return d;
    const l = track.path.length;
    const round = ((d % l) + l) % l;
    return round > l - NEAR * 2 ? round - l : round;
  }

  private next(track: TrainTrack): void {
    const n = track.stops.length;
    if (track.line.loop) this.goal = (this.goal + this.dir + n) % n;
    else {
      if (this.goal + this.dir < 0 || this.goal + this.dir >= n) this.dir = this.dir === 1 ? -1 : 1;
      this.goal += this.dir;
    }
  }

  private arrive(track: TrainTrack, judged: boolean): void {
    const off = Math.abs(this.way(track, track.stops[this.goal]!));
    this.stop = this.goal;
    this.halt = 0;
    this.speed = 0;
    if (judged) {
      const mark = MARKS.find(([most]) => off <= most) ?? MARKS[MARKS.length - 1]!;
      this.sum += mark[2];
      this.stopsMade += 1;
      this.host.earn(mark[2]);
      this.host.sound(mark[2] > 4 ? "good" : "bell");
      this.say(`${mark[1]} ${off < 0.1 ? "Genau auf der Marke" : `${off.toFixed(1).replace(".", ",")} m daneben`}`);
    }
    this.send(true);
  }

  step(dt: number): void {
    if (!this.active) return;
    const track = this.host.track();
    if (!track || track.trains === 0) return this.end();
    this.clock += dt;
    if (this.driving) this.drive(track, dt);
    else {
      const other = this.host.layer.driven.get(this.id);
      const now = this.host.layer.now;
      if (other) {
        this.s = other.s + other.dir * other.speed * Math.min(1.5, Math.max(0, now - other.at));
        this.dir = other.dir;
        this.stop = other.stop;
      } else {
        const pose = trainPose(track, now, this.n);
        this.speed = Math.abs(pose.s - this.s) / Math.max(1e-3, dt);
        this.s = pose.s;
        this.dir = pose.dir;
        this.stop = pose.stopped;
      }
    }
    this.host.hum(this.driving ? this.speed : this.stop >= 0 ? 0 : 9);
    this.look(track, dt);
    this.show(track);
  }

  private drive(track: TrainTrack, dt: number): void {
    const top = TRAIN_MODELS[track.line.model]!.speed * 1.2;
    const gas = this.held.gas || this.keys.has("KeyW") || this.keys.has("ArrowUp");
    const brake = this.held.brake || this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.keys.has("Space");
    if (this.stop >= 0) {
      this.halt += dt;
      if (this.halt >= BOARDING && gas) {
        this.stop = -1;
        this.next(track);
        this.host.sound("bell");
        this.send(true);
      }
    } else {
      // The harder it already goes, the less it pulls
      if (gas) this.speed += PULL * (1 - (this.speed / top) ** 2) * dt;
      if (brake) this.speed -= BRAKE * dt;
      if (!gas && !brake) this.speed -= 0.1 * dt;
      this.speed = Math.max(0, Math.min(top, this.speed));
      this.s += this.dir * this.speed * dt;
      if (track.line.loop) this.s = ((this.s % track.path.length) + track.path.length) % track.path.length;
      const left = this.way(track, track.stops[this.goal]!);
      if (this.speed < 0.04 && Math.abs(left) <= NEAR) this.arrive(track, true);
      else if (left < -NEAR) {
        const last = !track.line.loop && (this.goal === 0 || this.goal === track.stops.length - 1);
        this.host.sound("bad");
        this.say(last ? "Prellbock! Bitte sanfter." : "Vorbeigefahren. Die Leute schauen dir nach.");
        if (last) {
          this.s = track.stops[this.goal]!;
          this.arrive(track, false);
        } else this.next(track);
      }
    }
    const now = this.host.layer.now;
    const since = this.stop >= 0 ? now - this.halt : 0;
    this.host.layer.driven.set(this.id, { s: this.s, dir: this.dir, speed: this.speed, stop: this.stop, since, at: now });
    this.send(false);
  }

  private send(now: boolean): void {
    if (!this.driving) return;
    const time = performance.now();
    if (!now && time - this.toldAt < (this.stop >= 0 ? 900 : 220)) return;
    this.toldAt = time;
    this.host.tell({ s: this.s, dir: this.dir, speed: this.speed, stop: this.stop, since: 0, at: 0 });
  }

  private look(track: TrainTrack, dt: number): void {
    const { camera, layer } = this.host;
    const model = TRAIN_MODELS[track.line.model]!;
    const half = ((model.cars - 1) / 2) * CAR_ROOM;
    const nose = track.line.model === 2 ? 5 : 3.7;
    const p = layer.at(this.id, this.s + (this.cab ? this.dir * (half + nose) : 0));
    if (!p) return;
    const yaw = p.yaw + (this.dir < 0 ? Math.PI : 0);
    if (this.cab) {
      camera.position.set(p.x, p.y + 1.55, p.z);
      const turn = yaw + this.lookYaw;
      const tilt = this.lookPitch - 0.12 + Math.atan(p.slope) * this.dir;
      this.aim.set(p.x + Math.sin(turn) * Math.cos(tilt) * 10, p.y + 1.55 + Math.sin(tilt) * 10, p.z + Math.cos(turn) * Math.cos(tilt) * 10);
    } else {
      const turn = yaw + this.lookYaw;
      const want = { x: p.x - Math.sin(turn) * Math.cos(this.lookPitch) * this.far, y: p.y + 2 + Math.sin(this.lookPitch) * this.far, z: p.z - Math.cos(turn) * Math.cos(this.lookPitch) * this.far };
      const k = this.fresh ? 1 : 1 - Math.exp(-dt * 7);
      camera.position.x += (want.x - camera.position.x) * k;
      camera.position.y += (want.y - camera.position.y) * k;
      camera.position.z += (want.z - camera.position.z) * k;
      this.aim.set(p.x, p.y + 1.5, p.z);
    }
    this.fresh = false;
    camera.up.set(0, 1, 0);
    camera.lookAt(this.aim);
    camera.updateMatrixWorld();
  }

  end(aside = false): void {
    if (!this.active) return;
    this.active = false;
    const track = this.host.track();
    if (this.driving) {
      this.host.layer.driven.delete(this.id);
      this.host.tell(null);
    }
    this.driving = false;
    this.listen(false);
    this.host.hum(0);
    this.hud?.remove();
    this.hud = null;
    let near = 0;
    track?.stops.forEach((at, i) => { if (Math.abs(at - this.s) < Math.abs(track.stops[near]! - this.s)) near = i; });
    const p = this.host.layer.at(this.id, this.s);
    this.host.onStop(near, p?.x ?? 0, p?.z ?? 0, aside);
  }

  /* ---------------------------------------------------------------- display */

  private mount(): void {
    const hud = document.createElement("div");
    hud.className = "skate-hud train-hud";
    hud.innerHTML = `
      <div class="sk-top">
        <div class="sk-card"><b data-r="name"></b><span data-r="next"></span></div>
        <div class="sk-actions">
          <button type="button" class="sk-btn th-take" data-a="take">Selbst fahren</button>
          <button type="button" class="sk-btn" data-a="cam">${rideButtonInner("camera", "Kamera: Außen")}</button>
          <button type="button" class="sk-btn sk-exit" data-a="exit" aria-label="Aussteigen">${rideButtonInner("exit", "Aussteigen")}</button>
        </div>
      </div>
      <div class="sk-say" data-r="say" role="status"></div>
      <div class="th-gauge" hidden><p><b data-r="way"></b><span data-r="speed"></span></p><div class="th-rail"><i></i><em></em></div></div>
      <div class="th-pads" hidden><button type="button" class="sk-hold" data-h="brake">Bremsen</button><button type="button" class="sk-hold" data-h="gas">Fahren</button></div>
      <div class="sk-keys" data-r="keys"></div>`;
    document.body.append(hud);
    this.hud = hud;
    hud.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest("button");
      const act = button?.dataset.a;
      button?.blur();
      if (act === "exit") this.end();
      else if (act === "cam") this.turnCamera();
      else if (act === "take") this.takeOver();
    });
    for (const button of hud.querySelectorAll<HTMLButtonElement>("[data-h]")) {
      const which = button.dataset.h as "gas" | "brake";
      const set = (on: boolean) => (event: PointerEvent): void => {
        event.preventDefault();
        this.held[which] = on;
        button.classList.toggle("on", on);
        if (on) button.setPointerCapture(event.pointerId);
      };
      button.addEventListener("pointerdown", set(true));
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) button.addEventListener(type, set(false));
      button.addEventListener("contextmenu", (event) => event.preventDefault());
    }
  }

  private part(name: string): HTMLElement { return this.hud!.querySelector<HTMLElement>(`[data-r="${name}"]`)!; }

  private put(name: string, text: string): void {
    const el = this.part(name);
    if (el.textContent !== text) el.textContent = text;
  }

  private say(text: string): void {
    if (!this.hud) return;
    this.put("say", text);
    this.part("say").classList.add("on");
    this.sayUntil = this.clock + 3.2;
  }

  private turnCamera(): void {
    this.cab = !this.cab;
    this.lookYaw = this.cab ? 0 : 0.5;
    this.lookPitch = this.cab ? 0 : 0.32;
    this.fresh = true;
    setRideButton(this.hud!.querySelector('[data-a="cam"]'), `Kamera: ${this.cab ? "Fahrerplatz" : "Außen"}`);
  }

  private paint(): void {
    if (!this.hud) return;
    const track = this.host.track()!;
    this.put("name", track.line.name);
    this.hud.querySelector<HTMLElement>(".th-gauge")!.hidden = !this.driving;
    this.hud.querySelector<HTMLElement>(".th-pads")!.hidden = !this.driving;
    this.hud.querySelector<HTMLElement>('[data-a="take"]')!.hidden = this.driving;
    this.part("keys").innerHTML = `${this.driving ? "<span><kbd>W</kbd> fahren</span><span><kbd>S</kbd> bremsen</span>" : "<span><kbd>F</kbd> selbst fahren</span>"}<span>Ziehen: umsehen</span><span><kbd>C</kbd> Kamera</span><span><kbd>Esc</kbd> aussteigen</span>`;
  }

  private show(track: TrainTrack): void {
    if (!this.hud) return;
    if (this.sayUntil && this.clock > this.sayUntil) {
      this.sayUntil = 0;
      this.part("say").classList.remove("on");
    }
    const n = track.stops.length;
    if (!this.driving) {
      const other = this.host.layer.driven.has(this.id);
      this.put("next", this.stop >= 0 ? `Haltestelle ${this.stop + 1} von ${n}` : other ? "Ein Freund fährt" : "Unterwegs");
      return;
    }
    const left = this.way(track, track.stops[this.goal]!);
    const boarding = this.stop >= 0 && this.halt < BOARDING;
    this.put("next", this.stopsMade ? `${this.stopsMade} ${this.stopsMade === 1 ? "Halt" : "Halte"}, ${this.sum} Taler` : `${n} Haltestellen`);
    this.put("way", this.stop >= 0 ? (boarding ? "Leute steigen ein" : "Bereit zur Abfahrt") : left > 20 ? `Haltestelle ${this.goal + 1}: noch ${Math.round(left)} m` : `${left.toFixed(1).replace(".", ",").replace("-", "−")} m`);
    this.put("speed", `${Math.round(this.speed * 3.6)} km/h`);
    const rail = this.hud.querySelector<HTMLElement>(".th-rail")!;
    // The last forty metres, the mark sits at the right
    const at = this.stop >= 0 ? this.halt / BOARDING : 1 - Math.max(0, Math.min(40, left)) / 40;
    rail.classList.toggle("board", this.stop >= 0);
    rail.style.setProperty("--at", Math.min(1, at).toFixed(3));
    const brakeAt = (this.speed * this.speed) / (2 * BRAKE);
    rail.classList.toggle("now", this.stop < 0 && this.speed > 0.5 && left > 0 && left < brakeAt + 6);
    this.hud.querySelector('[data-h="gas"]')!.classList.toggle("wait", boarding);
  }

  /* ---------------------------------------------------------------- input */

  private listen(on: boolean): void {
    const act = on ? "addEventListener" : "removeEventListener";
    window[act]("keydown", this.onKey as EventListener, true);
    window[act]("keyup", this.onUpKey as EventListener, true);
    window[act]("blur", this.onBlur);
    this.host.canvas[act]("pointerdown", this.onDown as EventListener, true);
    window[act]("pointermove", this.onMove as EventListener, true);
    window[act]("pointerup", this.onUp as EventListener, true);
    window[act]("pointercancel", this.onUp as EventListener, true);
    this.host.canvas[act]("wheel", this.onWheel as EventListener, { passive: false, capture: true } as AddEventListenerOptions);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey) return;
    if (!["KeyW", "KeyS", "ArrowUp", "ArrowDown", "Space", "KeyC", "KeyF", "Escape"].includes(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    this.keys.add(event.code);
    if (event.repeat) return;
    if (event.code === "KeyC") this.turnCamera();
    else if (event.code === "KeyF" && !this.driving) this.takeOver();
    else if (event.code === "Escape") this.end();
  };
  private readonly onUpKey = (event: KeyboardEvent): void => { this.keys.delete(event.code); };
  private readonly onBlur = (): void => {
    this.keys.clear();
    this.held.gas = this.held.brake = false;
  };
  private readonly onDown = (event: PointerEvent): void => {
    event.stopImmediatePropagation();
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  private readonly onMove = (event: PointerEvent): void => {
    const last = this.fingers.get(event.pointerId);
    if (!last) return;
    event.stopPropagation();
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
    if (this.fingers.size === 2) {
      const other = [...this.fingers].find(([id]) => id !== event.pointerId)![1];
      this.zoom(Math.hypot(last.x - other.x, last.y - other.y) / Math.max(20, Math.hypot(event.clientX - other.x, event.clientY - other.y)));
    } else {
      this.lookYaw -= dx * 0.005;
      this.lookPitch = Math.max(this.cab ? -0.7 : -0.1, Math.min(this.cab ? 0.6 : 1.35, this.lookPitch + dy * (this.cab ? -0.004 : 0.004)));
    }
    last.x = event.clientX;
    last.y = event.clientY;
  };
  private readonly onUp = (event: PointerEvent): void => { this.fingers.delete(event.pointerId); };
  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.zoom(Math.exp(event.deltaY * 0.001));
  };
  private zoom(by: number): void { this.far = Math.max(12, Math.min(70, this.far * by)); }
}
