/** Whoever marries or wants to watch sees the ceremony as a short film; the place itself stands in the city (render/weddingScene.ts). */
import { CEREMONY, vows, type CityState, type Couple } from "../../../shared/src/index.ts";
import { playSfx } from "../audio/sfx.ts";
import type { FestLayer } from "../render/festLayer.ts";
import "../ui/weddingCover.css";

export interface WeddingHost {
  fests(): FestLayer;
  city(): CityState;
  /** Own profile. */
  me(): string | null;
  playing(): boolean;
  /** In a place where the city stands still, e.g. at home. */
  away(): boolean;
  /** Leaves whatever is going on right now. */
  clear(): void;
  pose(x: number, y: number, z: number, yaw: number, pitch: number, fov: number): void;
  ground(x: number, z: number): number;
  end(x: number, z: number): void;
  song(on: boolean): void;
  /** The low sun of the evening, whatever the clock says. */
  light(on: boolean): void;
}

export class WeddingShow {
  /** Feast that is being watched, −1 = none. */
  private on = -1;
  /** Already seen or put away. */
  private readonly told = new Set<number>();
  private cover: HTMLElement | null = null;
  private line = -1;
  private bells = 0;
  private readonly key = (event: KeyboardEvent): void => {
    if (event.code !== "Escape") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.stop();
  };

  constructor(private readonly host: WeddingHost) {}

  get active(): boolean { return this.on >= 0; }

  private pair(id: number): Couple | null { return this.host.city().progress?.couples?.find((one) => one.fest === id) ?? null; }

  /** A ceremony of others that can be watched. */
  invite(): { id: number; text: string } | null {
    if (this.active) return null;
    const fest = this.host.city().progress?.fests?.find((one) => one.kind === "wedding");
    const pair = fest && this.pair(fest.id);
    const now = fest && this.host.fests().ceremony(fest.id);
    if (!fest || !pair || !now || now.age > CEREMONY - 8 || this.told.has(fest.id)) return null;
    return { id: fest.id, text: `${pair.an} und ${pair.bn} heiraten!` };
  }

  /** Whoever says yes at home, in the mine or in the park has to come out for it. */
  call(): void {
    const { host } = this;
    if (this.active || !host.away()) return;
    const city = host.city();
    const me = host.me();
    const fest = city.progress?.fests?.find((one) => one.kind === "wedding");
    if (!me || !fest || this.told.has(fest.id) || city.tick - fest.from > 24) return;
    const pair = this.pair(fest.id);
    if (pair && (pair.a === me || pair.b === me)) host.clear();
  }

  watch(id: number): void {
    if (this.active || !this.host.fests().ceremony(id)) return;
    this.told.add(id);
    this.host.clear();
    this.on = id;
    this.line = -1;
    this.bells = 0;
    const cover = document.createElement("div");
    cover.id = "wedding-cover";
    cover.innerHTML = '<button type="button">Überspringen</button><p aria-live="polite"></p>';
    cover.querySelector("button")!.addEventListener("click", () => this.stop());
    document.body.append(cover);
    document.body.classList.add("on-wedding");
    window.addEventListener("keydown", this.key, true);
    this.cover = cover;
    if (document.pointerLockElement) document.exitPointerLock();
    this.host.song(true);
    this.host.light(true);
    this.step();
  }

  /** Every picture, before the camera of the map. */
  step(): void {
    const { host } = this;
    if (!this.active) {
      const me = host.me();
      const fest = me && host.playing() ? host.city().progress?.fests?.find((one) => one.kind === "wedding") : undefined;
      if (!fest || this.told.has(fest.id)) return;
      const pair = this.pair(fest.id);
      const now = pair && (pair.a === me || pair.b === me) ? host.fests().ceremony(fest.id) : null;
      if (now && now.age < 26) this.watch(fest.id);
      return;
    }
    const now = host.fests().ceremony(this.on);
    const pair = this.pair(this.on);
    if (!now || !pair || !host.playing()) return this.stop();
    // Somebody else in the room may turn the clock meanwhile
    host.light(true);
    const { eye, to, age, fov } = now;
    // On a tall screen a wider view so that both are in the picture; a step back would end among the guests
    const wide = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * Math.max(1, 1.15 / (window.innerWidth / window.innerHeight))) * (180 / Math.PI);
    const { x, z } = eye;
    // Never inside a slope
    const y = Math.max(eye.y, host.ground(x, z) + 0.7);
    host.pose(x, y, z, Math.atan2(x - to.x, z - to.z), Math.atan2(to.y - y, Math.hypot(to.x - x, to.z - z)), Math.min(74, wide));
    const lines = vows(pair);
    let line = -1;
    lines.forEach(({ at }, i) => { if (age >= at) line = i; });
    if (line !== this.line && this.cover) {
      this.line = line;
      const { who, text } = lines[line] ?? { who: "", text: "" };
      const box = this.cover.querySelector("p")!;
      box.replaceChildren(...(who ? [Object.assign(document.createElement("b"), { textContent: who })] : []), text);
    }
    if (age > 21 + this.bells * 2.2 && this.bells < 5) {
      this.bells += 1;
      playSfx(this.bells === 1 ? "win" : "achievement");
    }
  }

  stop(): void {
    if (!this.active) return;
    const fest = this.host.city().progress?.fests?.find((one) => one.id === this.on);
    this.on = -1;
    this.cover?.remove();
    this.cover = null;
    document.body.classList.remove("on-wedding");
    window.removeEventListener("keydown", this.key, true);
    this.host.song(false);
    this.host.light(false);
    this.host.end(fest?.x ?? 0, fest?.z ?? 0);
  }
}
