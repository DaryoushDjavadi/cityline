/** The last trick, or the last few seconds, again: the own rider and equipment, seen by a free camera. */
import type * as THREE from "three";
import type { SnowboardPosePayload } from "../../../shared/src/index.ts";
import { ReplayModels } from "./replayModels.ts";
import { typing } from "./slowRide.ts";
import "../ui/mateArrows.css";

export type RidePose = Omit<SnowboardPosePayload, "playerId" | "name" | "active">;
interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  trick: string;
  action: boolean;
}

const GAP = 1 / 15;
const CAP = 12 * 15 + 2;
const PACES = [["Automatisch", 0], ["0,3× Zeitlupe", 0.3], ["1× Normal", 1]] as const;

export interface ReplayHost {
  figure: (pose: RidePose | null) => void;
  floor: (x: number, z: number) => number;
  /** Hides the real rider while a fallback replay runs. */
  curtain: (closed: boolean) => void;
}

const action = (p: RidePose): boolean =>
  p.airborne || p.grinding || (!!p.trick && p.trick !== "PADDELT");

export class RideReplay {
  private readonly ring: Sample[] = Array.from({ length: CAP }, () => ({ t: 0, x: 0, y: 0, z: 0, yaw: 0, trick: "", action: false }));
  private head = 0;
  private count = 0;
  private clock = 0;
  private scanned = 0;
  private playing = false;
  private first = 0;
  private lastIndex = 0;
  private from = 0;
  private until = 0;
  private at = 0;
  private bar: HTMLElement | null = null;
  private running = true;
  private pace = 0;
  private slider: HTMLInputElement | null = null;
  private cameraStarted = false;
  private offerUntil = -1;
  private actionFrom = -1;
  private readonly button = document.createElement("button");
  readonly models = new ReplayModels(CAP);
  /** Position of the rider in the replay. */
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;

  entered: (() => void) | null = null;
  left: (() => void) | null = null;
  camera: ((camera: THREE.PerspectiveCamera, pose: RideReplay, reset: boolean) => void) | null = null;
  resetCamera: (() => void) | null = null;
  slow = false;

  constructor(private readonly host: ReplayHost) {
    this.button.type = "button";
    this.button.id = "replay-offer";
    this.button.hidden = true;
    this.button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.600-5.900"/><path d="M4 4v4.500h4.500M10.500 9v6l4.500-3Z"/></svg><span>Wiederholung</span><kbd>B</kbd>';
    this.button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.play();
    });
    window.addEventListener("keydown", (event) => {
      if (typing(event.target)) return;
      if (this.playing) {
        if (event.code === "KeyC") return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.code === "ArrowLeft" || event.code === "KeyA") this.jumpBy(-0.5);
        else if (event.code === "ArrowRight" || event.code === "KeyD") this.jumpBy(0.5);
        else if (event.repeat) return;
        else if (event.code === "Space") this.toggle();
        else if (["KeyB", "Escape", "Enter"].includes(event.code)) this.end();
      } else if (event.code === "KeyB" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) this.play();
    }, true);
    document.body.append(this.button);
  }

  get active(): boolean { return this.playing; }

  private atIndex(i: number): number { return (this.head + i) % CAP; }

  get ready(): boolean {
    return this.count >= 3 && this.ring[this.atIndex(this.count - 1)]!.t - this.ring[this.head]!.t >= 0.5;
  }

  /** The live ride gets its own model back before it moves again. */
  beforeUpdate(): void {
    this.models.restore();
  }

  /** Per frame while riding; null = no ride. dt is the time of the ride itself. */
  record(pose: RidePose | null, dt: number, roots?: readonly THREE.Object3D[]): void {
    if (this.playing) return;
    if (!pose) {
      if (this.count > 0 || this.models.bound) this.forget();
      return;
    }
    this.clock += dt;
    const doing = action(pose);
    let last = this.count ? this.ring[this.atIndex(this.count - 1)]! : null;
    const jumped = !!last && Math.hypot(pose.x - last.x, pose.y - last.y, pose.z - last.z) > Math.max(25, Math.abs(pose.speed) * dt * 4);
    if (jumped) {
      this.forget();
      last = null;
    }
    this.scanned += dt;
    if (last && this.clock - last.t < GAP - 1e-6) return;

    if (roots) {
      const check = this.scanned >= 1;
      if (check) this.scanned = 0;
      if (this.models.bind(roots, check) && this.count > 0) {
        this.head = 0;
        this.count = 0;
        this.actionFrom = -1;
        last = null;
      }
    }
    let slot: number;
    if (this.count < CAP) {
      slot = this.atIndex(this.count);
      this.count += 1;
    } else {
      slot = this.head;
      this.head = (this.head + 1) % CAP;
    }
    const s = this.ring[slot]!;
    s.t = this.clock;
    s.x = pose.x; s.y = pose.y; s.z = pose.z; s.yaw = pose.yaw;
    s.trick = pose.trick;
    s.action = doing;
    this.models.record(slot);

    if (doing) {
      if (this.actionFrom < 0) this.actionFrom = this.clock;
    } else if (this.actionFrom >= 0) {
      if (this.clock - this.actionFrom >= 0.75) this.offerUntil = this.clock + 4;
      this.actionFrom = -1;
    }
  }

  offer(show: boolean): void {
    const hidden = !show || !this.ready || this.playing || this.clock >= this.offerUntil;
    if (this.button.hidden !== hidden) this.button.hidden = hidden;
  }

  forget(): void {
    this.head = 0;
    this.count = 0;
    this.actionFrom = -1;
    this.offerUntil = -1;
    this.button.hidden = true;
    this.models.clear();
  }

  play(): void {
    if (this.playing || !this.ready) return;
    const lastIndex = this.count - 1;
    const end = this.ring[this.atIndex(lastIndex)]!.t;
    let from = Math.max(this.ring[this.head]!.t, end - 5);
    let until = end;
    let title = "Letzte Sekunden";

    // The latest action, including short gaps between landing and the next trick
    let lastAction = -1;
    for (let i = lastIndex; i >= 0; i -= 1) {
      const s = this.ring[this.atIndex(i)]!;
      if (end - s.t > 6) break;
      if (s.action) { lastAction = i; break; }
    }
    if (lastAction >= 0) {
      const lastT = this.ring[this.atIndex(lastAction)]!.t;
      let start = lastT;
      let name = "";
      for (let i = lastAction; i >= 0; i -= 1) {
        const s = this.ring[this.atIndex(i)]!;
        if (start - s.t > 0.4 || lastT - s.t > 5) break;
        if (s.action) {
          start = s.t;
          if (!name && s.trick && s.trick !== "PADDELT") name = s.trick;
        }
      }
      if (lastT - start >= 0.2 || name) {
        from = Math.max(this.ring[this.head]!.t, start - 1);
        until = Math.min(end, lastT + 1.2);
        title = name || "Letzter Trick";
      }
    }

    this.first = 0;
    while (this.first < lastIndex - 1 && this.ring[this.atIndex(this.first + 1)]!.t <= from) this.first += 1;
    this.lastIndex = lastIndex;
    while (this.lastIndex > this.first + 1 && this.ring[this.atIndex(this.lastIndex - 1)]!.t >= until) this.lastIndex -= 1;
    this.from = from;
    this.until = until;
    this.at = from;
    this.playing = true;
    this.running = true;
    this.cameraStarted = false;
    if (this.slow) this.pace = 1;
    this.button.hidden = true;
    this.offerUntil = -1;
    this.models.begin();
    if (!this.models.bound) this.host.curtain(true);
    this.entered?.();
    document.body.classList.add("replaying");

    const bar = document.createElement("div");
    bar.id = "replay-bar";
    const long = Math.max(0.01, until - from);
    bar.innerHTML = '<div class="rp-top"><span>Wiederholung</span><button type="button" data-rp="camera">Kamera zurücksetzen</button><button type="button" data-rp="end">Weiterfahren</button></div>' +
      '<div class="rp-bottom">' +
      '<button type="button" data-rp="run" aria-label="Pause"></button>' +
      '<div class="rp-track"><input type="range" min="0" max="' + long.toFixed(2) + '" step="0.01" value="0" aria-label="Zeit"></div>' +
      '<output></output>' +
      '<button type="button" data-rp="pace"></button>' +
      '</div>';
    bar.querySelector(".rp-top span")!.textContent = "Wiederholung · " + title;
    for (const kind of ["pointerdown", "pointermove", "touchstart", "touchmove", "mousedown", "wheel", "contextmenu"]) bar.addEventListener(kind, (event) => event.stopPropagation());
    bar.addEventListener("click", (event) => {
      event.stopPropagation();
      const act = (event.target as HTMLElement).closest<HTMLElement>("[data-rp]")?.dataset.rp;
      if (act === "end") this.end();
      else if (act === "run") this.toggle();
      else if (act === "camera") this.resetCamera?.();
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
    if (!this.playing) return;
    this.running = !this.running;
    if (this.running && this.at >= this.until - 0.05) this.at = this.from;
    this.paint();
  }

  private jumpBy(seconds: number): void {
    if (this.playing) this.at = Math.max(this.from, Math.min(this.until, this.at + seconds));
  }

  private paint(): void {
    const { bar } = this;
    if (!bar) return;
    const run = bar.querySelector<HTMLElement>('[data-rp="run"]')!;
    run.innerHTML = this.running ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7Z"/></svg>';
    run.setAttribute("aria-label", this.running ? "Pause" : "Abspielen");
    bar.querySelector('[data-rp="pace"]')!.textContent = PACES[this.pace]![0];
  }

  /** After the ride has set its own camera. */
  step(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.playing) return;
    let lo = this.first + 1;
    let hi = this.lastIndex;
    const find = (): void => {
      lo = this.first + 1;
      hi = this.lastIndex;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.ring[this.atIndex(mid)]!.t < this.at) lo = mid + 1; else hi = mid;
      }
    };
    if (this.running) {
      find();
      const current = this.ring[this.atIndex(lo)]!;
      this.at += dt * (PACES[this.pace]![1] || (current.action ? 0.4 : 0.9));
      if (this.at >= this.until) {
        this.at = this.until;
        this.running = false;
        this.paint();
      }
    }
    find();
    const ia = this.atIndex(lo - 1);
    const ib = this.atIndex(lo);
    const a = this.ring[ia]!;
    const b = this.ring[ib]!;
    const k = Math.min(1, Math.max(0, (this.at - a.t) / Math.max(1e-4, b.t - a.t)));
    this.x = a.x + (b.x - a.x) * k;
    this.y = a.y + (b.y - a.y) * k;
    this.z = a.z + (b.z - a.z) * k;
    this.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * k;
    if (this.models.bound) this.models.show(ia, ib, k);
    else {
      const s = k < 0.5 ? a : b;
      this.host.figure({ x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: 0, roll: 0, speed: 0, trick: s.trick, grinding: false, airborne: s.action, lookSeed: 1 });
    }
    this.camera?.(camera, this, !this.cameraStarted);
    this.cameraStarted = true;
    if (this.slider && this.running) this.slider.value = (this.at - this.from).toFixed(2);
    const text = "−" + (this.until - this.at).toFixed(1).replace(".", ",") + " s";
    const out = this.bar?.querySelector("output");
    if (out && out.textContent !== text) out.textContent = text;
  }

  end(): void {
    if (!this.playing) return;
    this.playing = false;
    this.bar?.remove();
    this.bar = null;
    this.slider = null;
    document.body.classList.remove("replaying");
    this.models.restore();
    if (!this.models.bound) {
      this.host.figure(null);
      this.host.curtain(false);
    }
    this.left?.();
  }
}
