/** The last twenty seconds again in slow motion, seen from beside the track, to wind back and forth. The figure is drawn like a friend's. */
import * as THREE from "three";
import type { SnowboardPosePayload } from "../../../shared/src/index.ts";
import { RideCam } from "./rideCam.ts";
import "../ui/mateArrows.css";

export type RidePose = Omit<SnowboardPosePayload, "playerId" | "name" | "active">;
interface Sample extends RidePose { t: number }
interface Shot { from: number; eye: THREE.Vector3; lens: number }

const KEEP = 20;
const GAP = 1 / 45;
const CAP = Math.ceil(KEEP / GAP) + 8;
/** Jumps shorter than this are not worth it. */
const AIR = 0.75;
const LEAD = 0.9;
const TAIL = 0.8;
const PACE = 0.32;
/** 0 = slow in the jumps, brisk in between. */
const PACES = [["Automatisch", 0], ["Ganz langsam", 0.16], ["Normal", 1]] as const;
const OFFER = 6;

export interface ReplayHost {
  figure: (pose: RidePose | null) => void;
  floor: (x: number, z: number) => number;
  /** Hides the real rider while the replay runs. */
  curtain: (closed: boolean) => void;
}

const turnTo = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class RideReplay {
  private readonly ring: Sample[] = [];
  private head = 0;
  private count = 0;
  private readonly order: Sample[] = [];
  private readonly cam = new RideCam("cityline-replaycam");
  private readonly pivot = new THREE.Vector3();
  /** The camera as the replay last drew it. */
  left: ((camera: THREE.PerspectiveCamera) => void) | null = null;
  private drawn: THREE.PerspectiveCamera | null = null;
  private clock = 0;
  private airFrom = -1;
  private jumps: { from: number; to: number }[] = [];
  private offerUntil = -1;
  private readonly button = document.createElement("button");
  private clip: Sample[] | null = null;
  private at = 0;
  private bar: HTMLElement | null = null;
  private readonly look = new THREE.Vector3();
  private shots: Shot[] = [];
  private shot = -1;
  private running = true;
  private pace = 0;
  private slider: HTMLInputElement | null = null;

  constructor(private readonly host: ReplayHost) {
    this.button.type = "button";
    this.button.id = "replay-offer";
    this.button.hidden = true;
    this.button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.600-5.900"/><path d="M4 4v4.500h4.500M10.500 9v6l4.500-3Z"/></svg><span>Zeitlupe</span><kbd>B</kbd>';
    // The boards steer with touches anywhere on the screen
    this.button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.play();
    });
    window.addEventListener("keydown", (event) => {
      if ((event.target as HTMLElement).closest?.("input, textarea")) return;
      if (this.clip) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.code === "ArrowLeft" || event.code === "KeyA") this.jumpBy(-0.5);
        else if (event.code === "ArrowRight" || event.code === "KeyD") this.jumpBy(0.5);
        else if (event.repeat) return;
        else if (event.code === "Space") this.toggle();
        else if (["KeyB", "Escape", "Enter"].includes(event.code)) this.end();
      } else if (event.code === "KeyB" && !event.repeat) this.play();
    }, true);
    document.body.append(this.button);
  }

  get active(): boolean { return this.clip !== null; }

  private last(): Sample | undefined {
    if (this.count === 0) return undefined;
    return this.ring[(this.head + this.count - 1) % this.ring.length];
  }

  private ordered(): Sample[] {
    this.order.length = 0;
    for (let i = 0; i < this.count; i += 1) this.order.push(this.ring[(this.head + i) % this.ring.length]!);
    return this.order;
  }

  get ready(): boolean {
    const last = this.last();
    return this.count >= 20 && !!last && last.t - this.ring[this.head]!.t >= 2;
  }

  /** Per frame while riding; null = no ride. */
  record(pose: RidePose | null, dt: number): void {
    if (((this as unknown as { n?: number }).n ?? 0) % 60 === 1) console.log("REPLAYDBG rec", (this as unknown as { n?: number }).n, dt, this.clock, this.count, pose ? [pose.x, pose.y, pose.z].map(v=>+v.toFixed(1)).join(",") : null, !!this.clip);
    if (this.clip) return;
    if (!pose) {
      if (this.count > 0) this.forget();
      return;
    }
    this.clock += dt;
    const clock = this.clock;
    const last = this.last();
    if (last && Math.hypot(pose.x - last.x, pose.y - last.y, pose.z - last.z) > 25) {
      // Put somewhere else: the way there is no jump
      this.forget();
    } else if (last && clock - last.t < GAP) {
      if (last.airborne === pose.airborne) return;
    }
    if (this.ring.length < CAP) {
      this.ring.push({ ...pose, t: clock });
      this.count = this.ring.length;
      this.head = 0;
    } else {
      const slot = this.ring[(this.head + this.count) % CAP]!;
      if (this.count === CAP) {
        Object.assign(slot, pose, { t: clock });
        this.head = (this.head + 1) % CAP;
      } else {
        Object.assign(slot, pose, { t: clock });
        this.count += 1;
      }
    }
    while (this.count > 1 && this.ring[this.head]!.t < clock - KEEP) {
      this.head = (this.head + 1) % this.ring.length;
      this.count -= 1;
    }
    if (pose.airborne) {
      if (this.airFrom < 0) this.airFrom = clock;
    } else {
      if (this.airFrom >= 0 && clock - this.airFrom >= AIR) this.jumps.push({ from: this.airFrom, to: clock });
      this.airFrom = -1;
    }
    const oldest = this.ring[this.head]!.t;
    while (this.jumps[0] && this.jumps[0].from < oldest) this.jumps.shift();
    const lately = this.jumps[this.jumps.length - 1];
    if (lately && this.offerUntil < lately.to && clock >= lately.to + TAIL) this.offerUntil = clock + OFFER;
    this.button.hidden = true;
  }

  private forget(): void {
    this.head = 0;
    this.count = 0;
    this.order.length = 0;
    this.jumps = [];
    this.airFrom = -1;
    this.offerUntil = -1;
    this.button.hidden = true;
  }

  /** All that is kept, from the beginning. */
  play(): void {
    const samples = this.ordered();
    if (this.clip || samples.length < 20 || this.clock - samples[0]!.t < 2) return;
    this.clip = samples.map((sample) => ({ ...sample }));
    this.shots = this.cut(this.clip);
    this.shot = -1;
    this.at = this.clip[0]!.t;
    this.running = true;
    this.button.hidden = true;
    this.offerUntil = this.clock;
    this.host.curtain(true);
    this.cam.reset();
    this.cam.attach();
    document.body.classList.add("replaying");
    const bar = document.createElement("div");
    bar.id = "replay-bar";
    const from = this.clip[0]!.t;
    const long = this.clip[this.clip.length - 1]!.t - from;
    bar.innerHTML = `<div class="rp-top"><span>Zeitlupe</span><button type="button" data-rp="end">Weiterfahren</button></div>
      <div class="rp-bottom">
        <button type="button" data-rp="run" aria-label="Pause"></button>
        <div class="rp-track">${this.jumps.filter((jump) => jump.from >= from).map((jump) => `<i style="left:${(((jump.from - from) / long) * 100).toFixed(1)}%;width:${(((jump.to - jump.from) / long) * 100).toFixed(1)}%"></i>`).join("")}<input type="range" min="0" max="${long.toFixed(2)}" step="0.01" value="0" aria-label="Zeit"></div>
        <output></output>
        <button type="button" data-rp="pace"></button>
      </div>`;
    // The rides listen for touches anywhere
    for (const kind of ["pointerdown", "pointermove", "touchstart", "touchmove", "mousedown", "wheel", "contextmenu"]) bar.addEventListener(kind, (event) => event.stopPropagation());
    bar.addEventListener("click", (event) => {
      event.stopPropagation();
      const act = (event.target as HTMLElement).closest<HTMLElement>("[data-rp]")?.dataset.rp;
      if (act === "end") this.end();
      else if (act === "run") this.toggle();
      else if (act === "pace") {
        this.pace = (this.pace + 1) % PACES.length;
        this.paint();
      }
    });
    this.slider = bar.querySelector("input")!;
    this.slider.addEventListener("input", () => {
      this.running = false;
      this.at = from + Number(this.slider!.value);
      this.paint();
    });
    document.body.append(bar);
    this.bar = bar;
    this.paint();
  }

  private toggle(): void {
    const { clip } = this;
    if (!clip) return;
    this.running = !this.running;
    if (this.running && this.at >= clip[clip.length - 1]!.t - 0.05) this.at = clip[0]!.t;
    this.paint();
  }

  private jumpBy(seconds: number): void {
    const { clip } = this;
    if (!clip) return;
    this.at = Math.max(clip[0]!.t, Math.min(clip[clip.length - 1]!.t, this.at + seconds));
  }

  private paint(): void {
    const { bar } = this;
    if (!bar) return;
    const run = bar.querySelector<HTMLElement>('[data-rp="run"]')!;
    run.innerHTML = this.running ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7Z"/></svg>';
    run.setAttribute("aria-label", this.running ? "Pause" : "Abspielen");
    bar.querySelector('[data-rp="pace"]')!.textContent = PACES[this.pace]![0];
  }

  /** Cuts it into shots of a few seconds, each from its own spot beside the track; a jump stays in one piece. */
  private cut(clip: readonly Sample[]): Shot[] {
    const shots: Shot[] = [];
    let start = 0;
    let way = 0;
    for (let i = 1; i < clip.length; i += 1) {
      const a = clip[i - 1]!;
      const b = clip[i]!;
      way += Math.hypot(b.x - a.x, b.z - a.z);
      const lasted = b.t - clip[start]!.t;
      const soon = this.jumps.some((jump) => b.t >= jump.from - LEAD && a.t < jump.from - LEAD);
      const inside = b.airborne || this.jumps.some((jump) => b.t > jump.from - LEAD && b.t < jump.to + TAIL);
      if (i < clip.length - 1 && !(soon && lasted > 0.8) && (inside || (lasted < 3.4 && way < 34))) continue;
      const part = clip.slice(start, i + 1);
      if (part.length > 1) shots.push(this.place(part));
      start = i;
      way = 0;
    }
    return shots;
  }

  /** A little ahead of the middle, on the side with the freer view. */
  private place(clip: readonly Sample[]): Shot {
    const a = clip[0]!;
    const b = clip[clip.length - 1]!;
    const middle = clip[clip.length >> 1]!;
    const high = clip.reduce((most, sample) => (sample.y > most.y ? sample : most));
    const top = clip.some((sample) => sample.airborne) ? high : middle;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = long > 1 ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw;
    const away = Math.min(15, 5 + long * 0.32);
    let best = -Infinity;
    const eye = new THREE.Vector3();
    for (const side of [1, -1]) {
      const x = top.x + Math.sin(yaw) * long * 0.16 + Math.cos(yaw) * side * away;
      const z = top.z + Math.cos(yaw) * long * 0.16 - Math.sin(yaw) * side * away;
      const y = Math.max(this.host.floor(x, z) + 2.5, Math.min(a.y, b.y) + 1.5);
      let free = -Math.abs(y - top.y) * 0.05;
      for (const spot of [a, top, b]) for (let k = 1; k < 9; k += 1) {
        const t = k / 9;
        if (this.host.floor(x + (spot.x - x) * t, z + (spot.z - z) * t) < y + (spot.y + 0.8 - y) * t) free += spot === top ? 1 : 0.5;
      }
      if (free > best) {
        best = free;
        eye.set(x, y, z);
      }
    }
    return { from: a.t, eye, lens: away > 11 ? 38 : 44 };
  }

  /** After the ride has set its own camera. */
  step(dt: number, camera: THREE.PerspectiveCamera): void {
    const { clip } = this;
    if (!clip) return;
    this.drawn = camera;
    const end = clip[clip.length - 1]!.t;
    const from = clip[0]!.t;
    if (this.running) {
      const jump = this.jumps.some((one) => this.at > one.from - 0.35 && this.at < one.to + 0.3);
      this.at += dt * (PACES[this.pace]![1] || (jump ? PACE : 0.9));
      if (this.at >= end) {
        // Stays on the last picture, so one can wind back
        this.at = end;
        this.running = false;
        this.paint();
      }
    }
    let lo = 1;
    let hi = clip.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (clip[mid]!.t < this.at) lo = mid + 1; else hi = mid;
    }
    const a = clip[lo - 1]!;
    const b = clip[lo]!;
    const k = Math.min(1, Math.max(0, (this.at - a.t) / Math.max(1e-4, b.t - a.t)));
    const pose: RidePose = {
      ...(k < 0.5 ? a : b),
      x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k,
      yaw: turnTo(a.yaw, b.yaw, k), pitch: turnTo(a.pitch, b.pitch, k), roll: turnTo(a.roll, b.roll, k),
    };
    this.host.figure(pose);
    let which = this.shots.length - 1;
    while (which > 0 && this.shots[which]!.from > this.at) which -= 1;
    const shot = this.shots[which]!;
    this.look.lerp(new THREE.Vector3(pose.x, pose.y + 0.9, pose.z), which !== this.shot ? 1 : 1 - Math.exp(-dt * 7));
    this.shot = which;
    camera.position.copy(shot.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.look);
    camera.fov = camera.aspect < 0.8 ? shot.lens + 16 : shot.lens;
    this.pivot.set(pose.x, pose.y + 0.9, pose.z);
    this.cam.apply(camera.position, this.look, this.pivot, this.host.floor(camera.position.x, camera.position.z) + 0.4);
    camera.lookAt(this.look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (this.slider && this.running) this.slider.value = (this.at - from).toFixed(2);
    const text = `−${(end - this.at).toFixed(1).replace(".", ",")} s`;
    const out = this.bar?.querySelector("output");
    if (out && out.textContent !== text) out.textContent = text;
  }

  end(): void {
    if (!this.clip) return;
    this.clip = null;
    this.bar?.remove();
    this.bar = null;
    this.slider = null;
    document.body.classList.remove("replaying");
    this.host.figure(null);
    this.host.curtain(false);
    this.cam.detach();
    if (this.drawn) this.left?.(this.drawn);
  }
}
