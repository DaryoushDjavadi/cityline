/** Laying out a race on the map: tap for the next gate, drag to move it, name it, choose the sport. */
import { cleanTrack, RACE_MAX_GATES, RACE_MODES, RACE_SPORTS, trackLength, type RaceMode, type RaceSport, type RaceTrack } from "../../../shared/src/index.ts";
import { MODE_NAMES, SPORT_NAMES } from "./raceCards.ts";

export interface RaceBuilderHost {
  canvas: HTMLCanvasElement;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Can this sport go here? */
  fits: (sport: RaceSport, x: number, z: number) => boolean;
  /** Where the gates lie on the screen; null = behind the camera. */
  screen: (points: readonly number[]) => ({ x: number; y: number } | null)[];
  show: (points: readonly number[] | null, chosen: number) => void;
  save: (track: Omit<RaceTrack, "id">) => Promise<boolean>;
  close: () => void;
}

const GRAB = 32;
const START = { mouse: 5, touch: 12 };

export class RaceBuilder {
  active = false;
  private host: RaceBuilderHost | null = null;
  private points: number[] = [];
  private history: number[][] = [];
  private sport: RaceSport = "skate";
  private mode: RaceMode = "race";
  private chosen = -1;
  private root: HTMLElement | null = null;
  private drag: { id: number; i: number; x: number; y: number; dx: number; dy: number; moved: boolean; from: number[] } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Set<number>();
  private busy = false;

  open(race: RaceTrack | null, suggested: { name: string; sport: RaceSport }, host: RaceBuilderHost): void {
    this.close(false);
    this.active = true;
    this.host = host;
    this.points = [...(race?.points ?? [])];
    this.sport = race?.sport ?? suggested.sport;
    this.mode = race?.mode ?? "race";
    this.history = [];
    this.chosen = -1;
    this.busy = false;
    document.body.classList.add("skate-build");
    const root = document.createElement("div");
    root.className = "sk-build race-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${race ? "Strecke ändern" : "Neue Strecke"}</b><span data-r="hint" role="status"></span></div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-build-bar rb-picks">
          <div role="group" aria-label="Sportart">${RACE_SPORTS.map((sport) => `<button type="button" class="sk-tool" data-sport="${sport}">${SPORT_NAMES[sport]}</button>`).join("")}</div>
          <div role="group" aria-label="Spielart">${RACE_MODES.map((mode) => `<button type="button" class="sk-tool" data-mode="${mode}">${MODE_NAMES[mode]}</button>`).join("")}</div>
        </div>
        <div class="sk-build-bar">
          <input type="text" maxlength="28" aria-label="Name der Strecke" autocomplete="off">
          <button type="button" class="sk-tool sk-bad" data-a="remove">Tor entfernen</button>
          <p data-r="sum"></p>
          <button type="button" class="sk-tool sk-ok" data-a="save">Speichern</button>
        </div>
      </div>`;
    document.body.append(root);
    this.root = root;
    const input = root.querySelector("input")!;
    input.value = race?.name ?? suggested.name;
    input.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Enter") input.blur();
    });
    root.addEventListener("click", this.onClick);
    host.canvas.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
    window.addEventListener("keydown", this.onKey, true);
    this.paint();
  }

  close(tell = true): void {
    if (!this.active) return;
    this.active = false;
    const host = this.host!;
    document.body.classList.remove("skate-build");
    this.root?.remove();
    this.root = null;
    host.canvas.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.drag = null;
    this.tap = null;
    this.fingers.clear();
    this.host = null;
    host.show(null, -1);
    if (tell) host.close();
  }

  private get count(): number { return this.points.length / 2; }
  private get most(): number { return this.mode === "race" ? RACE_MAX_GATES : 1; }

  private lay(next: number[], from = this.points): void {
    this.history.push([...from]);
    if (this.history.length > 60) this.history.shift();
    this.points = next;
    if (this.chosen >= this.count) this.chosen = -1;
    this.paint();
  }

  private hint(text = ""): void {
    this.root!.querySelector('[data-r="hint"]')!.textContent = text || (this.chosen >= 0 ? "Ziehen verschiebt das Tor. Daneben tippen lässt es los." : this.mode !== "race" ? (this.count ? "Hier geht es los. Ziehen verschiebt den Platz." : "Tippe dahin, wo es losgehen soll.") : this.count === 0 ? "Tippe auf die Karte: Hier ist der Start." : this.count === 1 ? "Weiter tippen: Jeder Punkt wird ein Tor, der letzte ist das Ziel." : "Weiter tippen oder Tore ziehen.");
  }

  private async act(name: string): Promise<void> {
    const host = this.host;
    if (!host || this.busy) return;
    if (name === "undo") {
      const last = this.history.pop();
      if (last) this.points = last;
      this.chosen = -1;
      this.paint();
    } else if (name === "cancel") this.close();
    else if (name === "remove") {
      const i = this.chosen >= 0 ? this.chosen : this.count - 1;
      if (i < 0) return;
      const next = [...this.points];
      next.splice(i * 2, 2);
      this.chosen = -1;
      this.lay(next);
    } else if (name === "save") {
      const input = this.root!.querySelector("input")!;
      const track = cleanTrack({ name: input.value, sport: this.sport, mode: this.mode, points: this.points });
      if (!track) {
        if (!input.value.trim()) input.focus();
        return this.hint(input.value.trim() ? "Die Tore stehen zu dicht beieinander." : "Die Strecke braucht einen Namen.");
      }
      this.busy = true;
      const done = await host.save(track);
      this.busy = false;
      if (done && this.host === host) this.close(false);
    }
  }

  private readonly onClick = (event: MouseEvent): void => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    button.blur();
    const { a, sport, mode } = button.dataset;
    if (a) return void this.act(a);
    if (sport) this.sport = sport as RaceSport;
    if (mode) this.mode = mode as RaceMode;
    // On foot there is nothing but running
    if (this.sport === "foot" && this.mode !== "race") {
      if (sport) this.mode = "race";
      else this.sport = "skate";
    }
    if (this.count > this.most) this.lay(this.points.slice(0, this.most * 2));
    else this.paint();
  };

  private readonly onDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the track stays as it is
      if (this.drag) this.points = this.drag.from;
      this.drag = null;
      this.tap = null;
      this.paint();
      return;
    }
    if (e.button !== 0 || !this.host) return;
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    let i = -1;
    let near = GRAB;
    const knobs = this.host.screen(this.points);
    knobs.forEach((knob, n) => {
      const d = knob ? Math.hypot(knob.x - e.clientX, knob.y - e.clientY) : Infinity;
      if (d < near) [near, i] = [d, n];
    });
    if (i < 0) return;
    this.drag = { id: e.pointerId, i, x: e.clientX, y: e.clientY, dx: e.clientX - knobs[i]!.x, dy: e.clientY - knobs[i]!.y, moved: false, from: [...this.points] };
    this.chosen = i;
    this.paint();
    // The camera must not move along
    e.stopPropagation();
    e.preventDefault();
    this.host.canvas.setPointerCapture(e.pointerId);
  };

  private readonly onMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || d.id !== e.pointerId || !this.host) return;
    e.stopPropagation();
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < (e.pointerType === "mouse" ? START.mouse : START.touch)) return;
    d.moved = true;
    const spot = this.host.pick(e.clientX - d.dx, e.clientY - d.dy);
    if (!spot || !this.host.fits(this.sport, spot.x, spot.z)) return;
    this.points = [...this.points];
    this.points[d.i * 2] = spot.x;
    this.points[d.i * 2 + 1] = spot.z;
    this.host.show(this.points, this.chosen);
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    const d = this.drag;
    const tapped = this.tap?.id === e.pointerId && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10;
    if (this.tap?.id === e.pointerId) this.tap = null;
    if (d?.id === e.pointerId) {
      this.drag = null;
      e.stopPropagation();
      if (d.moved) this.lay(this.points, d.from);
      return;
    }
    if (!tapped || !this.host || e.type === "pointercancel") return;
    e.stopPropagation();
    if (this.chosen >= 0) {
      this.chosen = -1;
      return this.paint();
    }
    const spot = this.host.pick(e.clientX, e.clientY);
    if (!spot) return;
    if (!this.host.fits(this.sport, spot.x, spot.z)) return this.hint(this.sport === "jetski" ? "Das Jetski braucht tiefes Wasser." : this.sport === "snow" ? "Hier liegt kein Schnee." : "Hier kommt niemand durch.");
    if (this.mode === "race" && this.count >= this.most) return this.hint(`Mehr als ${this.most} Tore gehen nicht.`);
    this.lay(this.mode === "race" ? [...this.points, spot.x, spot.z] : [spot.x, spot.z]);
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    const act = e.code === "KeyZ" && (e.ctrlKey || e.metaKey) ? "undo" : ({ Escape: "cancel", Delete: "remove", Backspace: "remove" } as Record<string, string>)[e.code];
    if (!act) return;
    void this.act(act);
    e.preventDefault();
    e.stopPropagation();
  };

  private paint(): void {
    if (!this.root || !this.host) return;
    this.host.show(this.points, this.chosen);
    this.hint();
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-sport], [data-mode]")) button.setAttribute("aria-pressed", String(button.dataset.sport === this.sport || button.dataset.mode === this.mode));
    const able = (name: string, on: boolean): void => { this.root!.querySelector<HTMLButtonElement>(`[data-a="${name}"]`)!.disabled = !on; };
    able("undo", this.history.length > 0);
    able("remove", this.count > 0);
    able("save", this.count >= (this.mode === "race" ? 2 : 1));
    this.root.querySelector('[data-r="sum"]')!.textContent = this.mode === "race" ? `${Math.round(trackLength(this.points))} m, ${Math.max(0, this.count - 1)} ${this.count === 2 ? "Tor" : "Tore"}` : "";
  }
}
