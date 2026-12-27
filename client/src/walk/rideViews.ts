/** Camera choices of a ride: a named list, one drag and zoom setting per choice, the last choice is remembered. */
import { RideCam, type RideCamLimits } from "./rideCam.ts";

export interface RideView<V extends string> {
  id: V;
  name: string;
  limits?: Partial<RideCamLimits>;
}

export class RideViews<V extends string> {
  private at: RideView<V>;
  private readonly cams = new Map<V, RideCam>();
  private on = false;

  constructor(private readonly key: string, readonly all: readonly RideView<V>[]) {
    let kept: string | null = null;
    try {
      kept = localStorage.getItem(key);
    } catch {
      // storage blocked
    }
    this.at = all.find((view) => view.id === kept) ?? all[0]!;
  }

  get id(): V {
    return this.at.id;
  }

  get name(): string {
    return this.at.name;
  }

  /** Drag and zoom of the current choice. */
  get cam(): RideCam {
    let cam = this.cams.get(this.at.id);
    if (!cam) this.cams.set(this.at.id, (cam = new RideCam(this.key + "-" + this.at.id, this.at.limits)));
    return cam;
  }

  attach(): void {
    this.on = true;
    this.cam.attach();
  }

  detach(): void {
    if (this.on) this.cam.detach();
    this.on = false;
  }

  /** Without an id: the next one in the list. */
  pick(id?: V): void {
    const next = id === undefined ? this.all[(this.all.indexOf(this.at) + 1) % this.all.length]! : this.all.find((view) => view.id === id);
    if (!next || next === this.at) return;
    const on = this.on;
    this.detach();
    this.at = next;
    if (on) this.attach();
    try {
      localStorage.setItem(this.key, next.id);
    } catch {
      // storage full or blocked
    }
  }
}
