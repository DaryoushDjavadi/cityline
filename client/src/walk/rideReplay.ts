/** The last jump again in slow motion, seen from beside the track. The figure is drawn like a friend's. */
import * as THREE from "three";
import type { SnowboardPosePayload } from "../../../shared/src/index.ts";
import "../ui/mateArrows.css";

export type RidePose = Omit<SnowboardPosePayload, "playerId" | "name" | "active">;
interface Sample extends RidePose { t: number }

const KEEP = 14;
const GAP = 1 / 45;
/** Jumps shorter than this are not worth it. */
const AIR = 0.75;
const LEAD = 0.9;
const TAIL = 0.8;
const PACE = 0.32;
const OFFER = 6;

export interface ReplayHost {
  figure: (pose: RidePose | null) => void;
  floor: (x: number, z: number) => number;
  /** Hides the real rider while the replay runs. */
  curtain: (closed: boolean) => void;
}

const turnTo = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class RideReplay {
  private samples: Sample[] = [];
  private clock = 0;
  private airFrom = -1;
  private jump: { from: number; to: number } | null = null;
  private offerUntil = -1;
  private readonly button = document.createElement("button");
  private clip: Sample[] | null = null;
  private at = 0;
  private bar: HTMLElement | null = null;
  private readonly eye = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private lens = 40;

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
        if (!event.repeat) this.end();
      } else if (event.code === "KeyB" && !this.button.hidden) this.play();
    }, true);
    document.body.append(this.button);
  }

  get active(): boolean { return this.clip !== null; }

  /** Per frame while riding; null = no ride. */
  record(pose: RidePose | null, dt: number): void {
    if (this.clip) return;
    if (!pose) {
      if (this.samples.length > 0) this.forget();
      return;
    }
    this.clock += dt;
    const { samples, clock } = this;
    const last = samples[samples.length - 1];
    if (last && Math.hypot(pose.x - last.x, pose.y - last.y, pose.z - last.z) > 25) {
      // Put somewhere else: the way there is no jump
      this.forget();
    } else if (last && clock - last.t < GAP) {
      if (last.airborne === pose.airborne) return;
    }
    this.samples.push({ ...pose, t: this.clock });
    while (this.samples[0]!.t < this.clock - KEEP) this.samples.shift();
    if (pose.airborne) {
      if (this.airFrom < 0) this.airFrom = this.clock;
    } else {
      if (this.airFrom >= 0 && this.clock - this.airFrom >= AIR) this.jump = { from: this.airFrom, to: this.clock };
      this.airFrom = -1;
    }
    if (this.jump && this.offerUntil < this.jump.to && this.clock >= this.jump.to + TAIL) this.offerUntil = this.clock + OFFER;
    const offer = this.jump !== null && this.clock < this.offerUntil;
    if (this.button.hidden === offer) this.button.hidden = !offer;
  }

  private forget(): void {
    this.samples = [];
    this.jump = null;
    this.airFrom = -1;
    this.offerUntil = -1;
    this.button.hidden = true;
  }

  play(): void {
    const { jump } = this;
    if (!jump || this.clip) return;
    const clip = this.samples.filter((sample) => sample.t >= jump.from - LEAD && sample.t <= jump.to + TAIL);
    if (clip.length < 8) return;
    this.clip = clip;
    this.at = clip[0]!.t;
    this.button.hidden = true;
    this.offerUntil = this.clock;
    this.place(clip);
    this.host.curtain(true);
    document.body.classList.add("replaying");
    const bar = document.createElement("button");
    bar.type = "button";
    bar.id = "replay-bar";
    bar.setAttribute("aria-label", "Zeitlupe beenden");
    bar.innerHTML = "<span>Zeitlupe</span><b>Tippen: weiterfahren</b><i></i>";
    bar.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.end();
    });
    document.body.append(bar);
    this.bar = bar;
  }

  /** A little ahead of the middle, on the side with the freer view. */
  private place(clip: readonly Sample[]): void {
    const a = clip[0]!;
    const b = clip[clip.length - 1]!;
    const top = clip.reduce((most, sample) => (sample.y > most.y ? sample : most));
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = long > 1 ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw;
    const away = Math.min(15, 5 + long * 0.32);
    let best = -Infinity;
    for (const side of [1, -1]) {
      const x = top.x + Math.sin(yaw) * long * 0.16 + Math.cos(yaw) * side * away;
      const z = top.z + Math.cos(yaw) * long * 0.16 - Math.sin(yaw) * side * away;
      const y = Math.max(this.host.floor(x, z) + 1.1, Math.min(a.y, b.y) + 0.9);
      let free = -Math.abs(y - top.y) * 0.05;
      for (let k = 1; k < 9; k += 1) {
        const t = k / 9;
        if (this.host.floor(x + (top.x - x) * t, z + (top.z - z) * t) < y + (top.y + 0.8 - y) * t) free += 1;
      }
      if (free > best) {
        best = free;
        this.eye.set(x, y, z);
      }
    }
    this.look.set(a.x, a.y + 0.9, a.z);
    this.lens = away > 11 ? 38 : 44;
  }

  /** After the ride has set its own camera. */
  step(dt: number, camera: THREE.PerspectiveCamera): void {
    const { clip } = this;
    if (!clip) return;
    this.at += dt * PACE;
    const end = clip[clip.length - 1]!.t;
    if (this.at >= end) return this.end();
    let i = 1;
    while (clip[i]!.t < this.at) i += 1;
    const a = clip[i - 1]!;
    const b = clip[i]!;
    const k = Math.min(1, Math.max(0, (this.at - a.t) / Math.max(1e-4, b.t - a.t)));
    const pose: RidePose = {
      ...(k < 0.5 ? a : b),
      x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k,
      yaw: turnTo(a.yaw, b.yaw, k), pitch: turnTo(a.pitch, b.pitch, k), roll: turnTo(a.roll, b.roll, k),
    };
    this.host.figure(pose);
    this.look.lerp(new THREE.Vector3(pose.x, pose.y + 0.9, pose.z), 1 - Math.exp(-dt * 7));
    camera.position.copy(this.eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.look);
    camera.fov = camera.aspect < 0.8 ? this.lens + 16 : this.lens;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const line = this.bar?.querySelector<HTMLElement>("i");
    if (line) line.style.transform = `scaleX(${((this.at - clip[0]!.t) / (end - clip[0]!.t)).toFixed(3)})`;
  }

  end(): void {
    if (!this.clip) return;
    this.clip = null;
    this.bar?.remove();
    this.bar = null;
    document.body.classList.remove("replaying");
    this.host.figure(null);
    this.host.curtain(false);
  }
}
