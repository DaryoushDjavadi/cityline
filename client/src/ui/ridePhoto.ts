/** The souvenir photo of a coaster lap: taken on the first steep fast drop, shown as a print. A tap saves it. Nothing leaves the device. */
import type { ParkScene } from "../render/parkScene.ts";

const DEFAULT_MS = 7000;

export class RidePhoto {
  private readonly el: HTMLAnchorElement;
  private taken = false;
  private lastS = -1;
  private timer = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement("a");
    this.el.className = "ride-photo";
    this.el.hidden = true;
    this.el.setAttribute("aria-label", "Foto speichern");
    parent.append(this.el);
    this.el.addEventListener("click", () => this.hide());
  }

  /** Per frame while riding: once a lap, when the train dives. */
  step(scene: ParkScene, seat: { s: number; length: number }, name: string): void {
    if (seat.s < this.lastS - seat.length / 2) this.taken = false;
    this.lastS = seat.s;
    if (this.taken || scene.speedKmh < 26) return;
    const front = scene.coasters.frame(scene.ridingId, 0);
    if (!front || front.forward.y > -0.42) return;
    this.taken = true;
    const kmh = scene.speedKmh;
    scene.requestRidePhoto((shot) => {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.show(shot, name, kmh), 1500);
    });
  }

  private show(shot: HTMLCanvasElement, name: string, kmh: number): void {
    const text = document.createElement("span");
    text.textContent = name;
    const small = document.createElement("small");
    small.textContent = `${kmh} km/h · Tippen zum Speichern`;
    text.append(small);
    this.el.replaceChildren(shot, text);
    this.el.download = "achterbahn-foto.jpg";
    this.el.href = shot.toDataURL("image/jpeg", 0.88);
    this.el.hidden = false;
    this.timer = window.setTimeout(() => this.hide(), DEFAULT_MS);
  }

  private hide(): void {
    window.clearTimeout(this.timer);
    this.el.hidden = true;
    // Let the browser start the download first
    window.setTimeout(() => { if (this.el.hidden) this.el.removeAttribute("href"); }, 500);
  }

  end(): void {
    this.taken = false;
    this.lastS = -1;
    this.hide();
  }
}
