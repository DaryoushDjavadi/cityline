/**
 * Weather never switches over: whatever sky, sun, fog, sea and clouds should look like, the picture gets there
 * over some seconds. `aim` takes the finished look as the new goal, `step` moves the picture towards it.
 */
import type * as THREE from "three";

interface Channel { get(): number; set(v: number): void; shown: number; goal: number; flash: number }

/** Seconds until about two thirds of a change are done. */
const SOFT = 3.5;

export class LookFade {
  private readonly channels: Channel[] = [];
  private moving = false;
  private ready = false;
  private flashed = false;

  /** `flash` is added to the red, green and blue part while lightning lights up the scene. */
  color(c: THREE.Color, flash = 0): void {
    for (const part of ["r", "g", "b"] as const) this.add(() => c[part], (v) => { c[part] = v; }, flash);
  }

  number<K extends string>(owner: Record<K, number>, key: K, flash = 0): void {
    this.add(() => owner[key], (v) => { owner[key] = v; }, flash);
  }

  add(get: () => number, set: (v: number) => void, flash = 0): void {
    this.channels.push({ get, set, shown: 0, goal: 0, flash });
  }

  /** The objects hold the new look: remember it as the goal. `jump` shows it at once (first picture, other time of day). */
  aim(jump: boolean): void {
    for (const c of this.channels) {
      c.goal = c.get();
      if (jump || !this.ready) c.shown = c.goal;
    }
    this.ready = true;
    this.moving = true;
  }

  step(dt: number, flash: number): void {
    const bright = flash > 0.02;
    if (!this.moving && !bright && !this.flashed) return;
    const k = 1 - Math.exp(-dt / SOFT);
    let far = false;
    for (const c of this.channels) {
      const gap = c.goal - c.shown;
      if (Math.abs(gap) > 0.0015 * Math.max(1, Math.abs(c.goal))) {
        c.shown += gap * k;
        far = true;
      } else c.shown = c.goal;
      c.set(c.shown + (bright ? c.flash * flash : 0));
    }
    this.moving = far;
    this.flashed = bright;
  }
}
