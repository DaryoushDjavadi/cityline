/** Shaping a ski run: drag its points, put new ones on the line, raise them. Every change is laid out in snow at once. */
import { cleanRunPoints, RUN_MAX_POINTS, RUN_MAX_UP, RUN_MIN_UP, runPath, type RunPoints } from "../../../shared/src/index.ts";

export interface RunView { length: number; mean: number; steepest: number }

export interface RunBuilderHost {
  canvas: HTMLCanvasElement;
  /** Ground under a screen position. */
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Where point `i` lies when it is dragged under this place of the screen: moves over the slope without jumping behind the next ridge. */
  follow: (points: RunPoints, i: number, clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Can one ride along here? Not when the line turns on the spot or runs into itself. */
  smooth: (points: RunPoints) => boolean;
  /** Where point `i` and the places of the line lie on the screen; null = behind the camera. */
  screen: (points: RunPoints) => { knobs: ({ x: number; y: number } | null)[]; line: ({ x: number; y: number; after: number } | null)[]; metre: number };
  show: (points: RunPoints | null, chosen: number) => void;
  /** Lays the run; null brings back the automatic one. Returns what stands there now, or null when it was refused. */
  save: (points: RunPoints | null) => RunPoints | null;
  /** May this end of the run lie here? Stations keep it close. */
  hold: (end: "start" | "goal", x: number, z: number) => { x: number; z: number };
  measure: () => RunView;
  /** The drawn line is done: build it. False when it was refused. */
  build: (points: RunPoints) => boolean;
  ride: () => void;
  close: () => void;
  /** All runs of the city: which one this is, and going on to another. */
  lifts: { name: string }[];
  at: number;
  go: (at: number) => void;
  /** Not built yet: taps on the slope string points together, only then the snow comes. */
  draft: boolean;
  /** New lift not built yet: the automatic piste is shown with all its points and shaped before "Bauen". */
  pendingLift?: boolean;
  /** Is there room for snow here: no water, road or house? */
  land: (x: number, z: number) => boolean;
  /** An additional run can go away again, the first one belongs to the lift. */
  remove: (() => void) | null;
  /** Another run under this place of the ground (place in the list, -1 = none). */
  other: (x: number, z: number) => number;
}

/** Pixels between a point and the arrow for its height above it. */
export const ARROW_UP = 52;
const GRAB = 30;
/** A finger trembles: only from here on it drags. */
const START = { mouse: 5, touch: 12 };

export class RunBuilder {
  active = false;
  private host: RunBuilderHost | null = null;
  private points: RunPoints = [];
  private before: RunPoints = [];
  private history: RunPoints[] = [];
  private chosen = -1;
  private root: HTMLDivElement | null = null;
  private drag: { id: number; what: "move" | "lift"; i: number; dx: number; dy: number; y: number; up: number; metre: number; moved: boolean; from: RunPoints } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Set<number>();

  open(points: RunPoints, host: RunBuilderHost): void {
    this.close(false);
    this.active = true;
    this.host = host;
    this.points = [...points];
    this.before = [...points];
    this.history = [];
    this.chosen = -1;
    document.body.classList.add("skate-build");
    const root = document.createElement("div");
    root.className = "sk-build run-build";
    root.innerHTML = `
      <div class="sk-build-top">
        <div class="sk-build-title"><b>${host.pendingLift ? "Piste zum neuen Lift" : host.draft ? "Neue Piste" : "Piste formen"}</b><span data-r="hint"></span></div>
        <div class="run-pick" role="group" aria-label="Piste wechseln" data-r="pick" hidden>
          <button type="button" class="sk-btn" data-a="prev" aria-label="Vorige Piste">‹</button>
          <b data-r="lift" aria-live="polite"></b>
          <button type="button" class="sk-btn" data-a="next" aria-label="Nächste Piste">›</button>
        </div>
        <button type="button" class="sk-btn" data-a="undo">Rückgängig</button>
        <button type="button" class="sk-btn sk-exit" data-a="cancel">Verwerfen</button>
      </div>
      <div class="sk-build-low">
        <div class="sk-piece" data-r="piece" hidden>
          <div class="sk-piece-name"><b data-r="name"></b><span data-r="note"></span></div>
          <div class="run-up" role="group" aria-label="Schneehöhe an diesem Punkt">
            <button type="button" class="sk-tool" data-a="down" aria-label="Schnee abtragen">−</button>
            <output data-r="up"></output>
            <button type="button" class="sk-tool" data-a="up" aria-label="Schnee aufschütten">+</button>
          </div>
          <div class="sk-piece-acts">
            <button type="button" class="sk-tool sk-bad" data-a="remove">Entfernen</button>
            <button type="button" class="sk-tool sk-ok" data-a="done">Fertig</button>
          </div>
        </div>
        <div class="sk-build-bar">
          <button type="button" class="sk-tool" data-a="add">Punkt dazu</button>
          ${host.draft ? "" : host.remove ? `<button type="button" class="sk-tool sk-bad" data-a="drop">Piste löschen</button>` : `<button type="button" class="sk-tool" data-a="auto">Automatisch</button>`}
          <p data-r="sum"></p>
          ${host.draft || host.pendingLift ? "" : `<button type="button" class="sk-tool" data-a="ride">Probe fahren</button>`}
          ${host.pendingLift ? "" : `<button type="button" class="sk-tool sk-ok" data-a="save">${host.draft ? "Piste bauen" : "Fertig"}</button>`}
        </div>
      </div>`;
    document.body.append(root);
    this.root = root;
    if (host.pendingLift) {
      root.dataset.pendingLift = "1";
      // The shared confirmation bar names the build and cancels it. Keep the view at the top free.
      const top = root.querySelector<HTMLElement>(".sk-build-top")!;
      const undo = top.querySelector<HTMLElement>('[data-a="undo"]')!;
      undo.className = "sk-tool";
      root.querySelector<HTMLElement>(".sk-build-low .sk-build-bar")!.append(undo);
      top.hidden = true;
    }
    this.part("pick").hidden = host.draft || host.lifts.length < 2;
    this.part("lift").textContent = host.lifts[host.at]?.name ?? "";
    root.addEventListener("click", this.onClick);
    host.canvas.addEventListener("pointerdown", this.onDown, true);
    host.canvas.addEventListener("contextmenu", this.onContextMenu, true);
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
    host.canvas.removeEventListener("contextmenu", this.onContextMenu, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    window.removeEventListener("keydown", this.onKey, true);
    this.drag = null;
    this.tap = null;
    this.fingers.clear();
    host.show(null, -1);
    this.host = null;
    if (tell) host.close();
  }

  private part(name: string): HTMLElement {
    return this.root!.querySelector<HTMLElement>(`[data-r="${name}"]`)!;
  }

  private get count(): number {
    return this.points.length / 3;
  }

  private at(i: number): { x: number; z: number; up: number } {
    return { x: this.points[i * 3]!, z: this.points[i * 3 + 1]!, up: this.points[i * 3 + 2]! };
  }

  private with(i: number, change: Partial<{ x: number; z: number; up: number }>): RunPoints {
    const next = [...this.points];
    const p = { ...this.at(i), ...change };
    next[i * 3] = p.x;
    next[i * 3 + 1] = p.z;
    next[i * 3 + 2] = Math.round(Math.max(RUN_MIN_UP, Math.min(RUN_MAX_UP, p.up)) * 2) / 2;
    return next;
  }

  /** Lays a new line. A refused one jumps back. */
  private lay(next: RunPoints | null, from = this.points): void {
    const laid = this.host!.draft ? next && cleanRunPoints(next) : this.host!.save(next && cleanRunPoints(next));
    if (laid) {
      this.history.push([...from]);
      if (this.history.length > 60) this.history.shift();
      this.points = [...laid];
    } else this.points = [...from];
    if (this.chosen >= this.count) this.chosen = -1;
    this.paint();
  }

  /** New point on the line behind point `after` (halfway, or at the given place). */
  private insert(after: number, place?: { x: number; z: number }): void {
    if (this.count >= RUN_MAX_POINTS) return;
    const a = this.at(after);
    const b = this.at(after + 1);
    const spot = place ?? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const next = [...this.points];
    next.splice((after + 1) * 3, 0, spot.x, spot.z, Math.round(a.up + b.up) / 2);
    const count = this.count;
    this.chosen = after + 1;
    this.lay(next);
    if (this.count === count) this.chosen = after;
    this.paint();
  }

  private act(name: string): void {
    const host = this.host;
    if (!host) return;
    const i = this.chosen;
    if (name === "prev" || name === "next") {
      const count = host.lifts.length;
      if (count > 1) host.go((host.at + (name === "next" ? 1 : count - 1)) % count);
    } else if (name === "undo") {
      const last = this.history.pop();
      if (!last) return;
      this.points = [...(host.draft ? last : host.save(last) ?? this.points)];
      if (this.chosen >= this.count) this.chosen = -1;
      this.paint();
    } else if (name === "cancel") {
      if (this.history.length > 0 && !host.draft) host.save(this.before);
      this.close();
    } else if (name === "save") {
      if (!host.draft) this.close();
      else if (this.count > 2) host.build(this.points);
    } else if (name === "drop") {
      // Asks once more on the button itself
      const button = this.root!.querySelector<HTMLButtonElement>('[data-a="drop"]')!;
      if (button.dataset.sure) {
        this.close(false);
        host.remove?.();
      } else {
        button.dataset.sure = "1";
        button.textContent = "Wirklich löschen?";
      }
    }
    else if (name === "ride") {
      this.close(false);
      host.ride();
    } else if (name === "auto") {
      this.chosen = -1;
      this.lay(null);
    } else if (name === "done") {
      this.chosen = -1;
      this.paint();
    } else if (name === "add") {
      // Behind the chosen point, otherwise where the gap is widest
      let after = i >= 0 ? Math.min(i, this.count - 2) : 0;
      if (i < 0) {
        let wide = 0;
        for (let k = 0; k < this.count - 1; k += 1) {
          const gap = Math.hypot(this.at(k).x - this.at(k + 1).x, this.at(k).z - this.at(k + 1).z);
          if (gap > wide) [wide, after] = [gap, k];
        }
      }
      this.insert(after);
    } else if (name === "remove") {
      if (i <= 0 || i >= this.count - 1) return;
      const next = [...this.points];
      next.splice(i * 3, 3);
      this.chosen = -1;
      this.lay(next);
    } else if ((name === "up" || name === "down") && i >= 0) this.lay(this.with(i, { up: this.at(i).up + (name === "up" ? 1 : -1) }));
  }

  private readonly onClick = (e: MouseEvent): void => {
    const button = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (button) this.act(button.dataset.a!);
  };

  private readonly onDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the line stays as it is
      if (this.drag) this.points = this.drag.from;
      this.drag = null;
      this.tap = null;
      this.paint();
      return;
    }
    if (e.button !== 0 || !this.host) return;
    this.tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const { knobs, metre } = this.host.screen(this.points);
    let i = -1;
    let what: "move" | "lift" = "move";
    let near = GRAB;
    knobs.forEach((k, n) => {
      const d = k ? Math.hypot(k.x - e.clientX, k.y - e.clientY) : Infinity;
      if (d < near) [near, i] = [d, n];
    });
    const own = knobs[this.chosen];
    if (own && Math.hypot(own.x - e.clientX, own.y - ARROW_UP - e.clientY) < Math.min(near, GRAB)) [i, what] = [this.chosen, "lift"];
    if (i < 0) return;
    const at = knobs[i]!;
    this.drag = { id: e.pointerId, what, i, dx: e.clientX - at.x, dy: e.clientY - at.y, y: e.clientY, up: this.at(i).up, metre, moved: false, from: [...this.points] };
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
    if (!d.moved) {
      if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < (e.pointerType === "mouse" ? START.mouse : START.touch)) return;
      // From here, so that it does not start with a jump
      d.dx += e.clientX - (this.tap?.x ?? e.clientX);
      d.dy += e.clientY - (this.tap?.y ?? e.clientY);
      d.y = e.clientY;
      d.moved = true;
    }
    if (d.what === "lift") this.points = this.with(d.i, { up: d.up + (d.y - e.clientY) / Math.max(1, d.metre) });
    else {
      let spot = this.host.follow(this.points, d.i, e.clientX - d.dx, e.clientY - d.dy);
      if (!spot) return;
      if (d.i === 0 || d.i === this.count - 1) spot = this.host.hold(d.i === 0 ? "start" : "goal", spot.x, spot.z);
      // Where the line would fold up the point stays behind, or goes as far as it can
      const was = this.at(d.i);
      const free = !this.host.smooth(d.from);
      const to = [1, 0.5, 0.2].map((k) => this.with(d.i, { x: was.x + (spot.x - was.x) * k, z: was.z + (spot.z - was.z) * k })).find((next) => free || this.host!.smooth(next));
      if (!to) return;
      this.points = to;
    }
    this.host.show(this.points, this.chosen);
    this.paintPoint();
  };

  private readonly onUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    const d = this.drag;
    if (d?.id === e.pointerId) {
      this.drag = null;
      e.stopPropagation();
      if (d.moved) this.lay(this.points, d.from);
    } else if (this.tap?.id === e.pointerId && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < 10 && this.host) {
      // A tap on the line puts a point there, anywhere else it lets go
      const { line } = this.host.screen(this.points);
      let best: { after: number } | null = null;
      let near = 24;
      for (const k of line) {
        const dist = k ? Math.hypot(k.x - e.clientX, k.y - e.clientY) : Infinity;
        if (dist < near) [near, best] = [dist, k];
      }
      const spot = this.host.pick(e.clientX, e.clientY);
      const other = !this.host.draft && !best && this.chosen < 0 && spot ? this.host.other(spot.x, spot.z) : -1;
      // While drawing every tap goes on from the last point, only the goal stays at the end
      if (this.host.draft && spot && !this.host.land(spot.x, spot.z)) this.part("hint").textContent = "Hier hält kein Schnee. Tippe auf den freien Hang.";
      else if (this.host.draft && spot && this.count < RUN_MAX_POINTS) {
        this.insert(this.count === 2 || !best ? this.count - 2 : best.after, spot);
        this.chosen = -1;
        this.paint();
      } else if (best && spot) this.insert(best.after, spot);
      else if (other >= 0) this.host.go(other);
      else if (this.chosen >= 0) {
        this.chosen = -1;
        this.paint();
      }
    }
    if (this.tap?.id === e.pointerId) this.tap = null;
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (!this.active || !this.host?.pendingLift) return;
    e.preventDefault();
    e.stopPropagation();
    this.close();
  };

  /** The line as it stands, for building the lift together with this piste. */
  current(): RunPoints {
    return [...this.points];
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    const keys: Record<string, string> = { Escape: this.chosen >= 0 ? "done" : this.host?.draft || this.host?.pendingLift ? "cancel" : "save", Delete: "remove", Backspace: "remove", ArrowUp: "up", ArrowDown: "down" };
    const act = e.code === "KeyZ" && (e.ctrlKey || e.metaKey) ? "undo" : keys[e.code];
    if (!act) return;
    this.act(act);
    e.preventDefault();
    e.stopPropagation();
  };

  private paintPoint(): void {
    if (!this.root || this.chosen < 0) return;
    const { up } = this.at(this.chosen);
    this.part("up").textContent = `${up > 0 ? "+" : ""}${up.toLocaleString("de-DE")} m`;
  }

  private paint(): void {
    if (!this.root || !this.host) return;
    this.host.show(this.points, this.chosen);
    const i = this.chosen;
    const last = this.count - 1;
    this.part("piece").hidden = i < 0;
    const abort = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches ? "✕ bricht ab." : "Rechtsklick oder Esc bricht ab.";
    this.part("hint").textContent = this.host.pendingLift && i < 0 ? `Punkte ziehen und Schnee aufschütten. Bauen stellt Lift und Piste hin. ${abort}` : this.host.draft && i < 0 ? (this.count < 3 ? "Tippe von oben nach unten auf den Hang, wo die Piste langgehen soll." : "Weiter tippen oder Punkte ziehen. Dann „Piste bauen“.") : i < 0 ? "Punkt ziehen verschiebt ihn. Auf die Linie tippen setzt einen neuen." + (this.host.lifts.length > 1 ? " Andere Piste antippen wechselt." : "") : "Am Pfeil ziehen schüttet Schnee auf.";
    if (i >= 0) {
      this.part("name").textContent = i === 0 ? "Start" : i === last ? "Ziel" : `Punkt ${i}`;
      this.part("note").textContent = i === 0 || i === last ? "Bleibt in der Nähe der Liftstation." : "Unter und neben dem Punkt wächst der Schnee mit.";
      this.root.querySelector<HTMLButtonElement>('[data-a="remove"]')!.disabled = i === 0 || i === last;
      this.root.querySelector<HTMLButtonElement>('[data-a="down"]')!.disabled = this.at(i).up <= RUN_MIN_UP;
      this.root.querySelector<HTMLButtonElement>('[data-a="up"]')!.disabled = this.at(i).up >= RUN_MAX_UP;
      this.paintPoint();
    }
    this.root.querySelector<HTMLButtonElement>('[data-a="undo"]')!.disabled = this.history.length === 0;
    this.root.querySelector<HTMLButtonElement>('[data-a="add"]')!.disabled = this.count >= RUN_MAX_POINTS;
    if (this.host.draft) {
      this.root.querySelector<HTMLButtonElement>('[data-a="save"]')!.disabled = this.count < 3;
      this.part("sum").textContent = `${Math.round(runPath(this.points).length)} m lang`;
      return;
    }
    const { length, mean, steepest } = this.host.measure();
    const level = steepest <= 0.36 ? ["Leicht", "blau"] : steepest <= 0.55 ? ["Mittel", "rot"] : ["Schwer", "schwarz"];
    const sum = this.part("sum");
    sum.dataset.level = level[1];
    sum.innerHTML = `<b>${level[0]}</b> ${Math.round(length)} m lang, Gefälle ${Math.round(mean * 100)} %, höchstens ${Math.round(steepest * 100)} %`;
  }
}
