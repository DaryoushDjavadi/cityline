/**
 * Laying something out on the map with points: tap for the next one, drag to move it, tap the line to put one in
 * between. Races, boat routes, cable parks, custom rails and the monorail use it; each brings its own buttons.
 */
export interface PointHost {
  canvas: HTMLCanvasElement;
  pick: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Where the points lie on the screen; null = behind the camera. */
  screen: (points: readonly number[]) => ({ x: number; y: number } | null)[];
  show: (points: readonly number[] | null, chosen: number) => void;
  close: () => void;
}

const GRAB = 32;
const START = { mouse: 5, touch: 12 };

export abstract class PointEditor<H extends PointHost> {
  active = false;
  protected host: H | null = null;
  /** `stride` numbers per point, x and z first. */
  protected points: number[] = [];
  protected history: number[][] = [];
  protected chosen = -1;
  protected root: HTMLElement | null = null;
  protected busy = false;
  /** Keys and what they do. */
  protected readonly keys: Record<string, string> = { Escape: "cancel", Delete: "remove", Backspace: "remove" };
  private drag: { id: number; i: number; x: number; y: number; dx: number; dy: number; moved: boolean; from: number[] } | null = null;
  private tap: { id: number; x: number; y: number } | null = null;
  private readonly fingers = new Set<number>();

  constructor(protected readonly stride: number) {}

  /** Why there can be no point here ("" = say nothing), null = fine. */
  protected abstract refuse(x: number, z: number): string | null;
  protected abstract hint(text?: string): void;
  protected abstract paint(): void;
  protected abstract act(name: string): Promise<void> | void;
  protected abstract clicked(button: HTMLButtonElement): void;
  /** A tap on free ground: the points afterwards, or why not. */
  protected abstract tapped(x: number, z: number, clientX: number, clientY: number): number[] | string;

  /** A point is being dragged. */
  protected moving(): void {}

  protected get count(): number { return this.points.length / this.stride; }

  protected begin(host: H, className: string, html: string, points: readonly number[], name: string): void {
    this.active = true;
    this.host = host;
    this.points = [...points];
    this.history = [];
    this.chosen = -1;
    this.busy = false;
    document.body.classList.add("skate-build");
    const root = document.createElement("div");
    root.className = `sk-build ${className}`;
    root.innerHTML = html;
    document.body.append(root);
    this.root = root;
    const input = root.querySelector<HTMLInputElement>('input[type="text"]');
    if (input) {
      input.value = name;
      input.addEventListener("keydown", (event) => {
        event.stopPropagation();
        if (event.key === "Enter") input.blur();
      });
    }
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

  protected lay(next: number[], from = this.points): void {
    this.history.push([...from]);
    if (this.history.length > 60) this.history.shift();
    this.points = next;
    if (this.chosen >= this.count) this.chosen = -1;
    this.paint();
  }

  protected undo(): void {
    const last = this.history.pop();
    if (last) this.points = last;
    this.chosen = -1;
    this.paint();
  }

  /** Takes the chosen point away, without one the last. */
  protected removePoint(): void {
    const i = this.chosen >= 0 ? this.chosen : this.count - 1;
    if (i < 0) return;
    const next = [...this.points];
    next.splice(i * this.stride, this.stride);
    this.chosen = -1;
    this.lay(next);
  }

  protected able(name: string, on: boolean): void {
    this.root!.querySelector<HTMLButtonElement>(`[data-a="${name}"]`)!.disabled = !on;
  }

  private readonly onClick = (event: MouseEvent): void => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    button.blur();
    if (button.dataset.a) void this.act(button.dataset.a);
    else this.clicked(button);
  };

  private readonly onDown = (e: PointerEvent): void => {
    this.fingers.add(e.pointerId);
    if (this.fingers.size > 1) {
      // Second finger: camera, the points stay as they are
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
    if (!spot || this.refuse(spot.x, spot.z) !== null) return;
    this.points = [...this.points];
    this.points[d.i * this.stride] = spot.x;
    this.points[d.i * this.stride + 1] = spot.z;
    this.host.show(this.points, this.chosen);
    this.moving();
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
    const why = this.refuse(spot.x, spot.z);
    if (why !== null) return this.hint(why);
    const next = this.tapped(spot.x, spot.z, e.clientX, e.clientY);
    if (typeof next === "string") this.hint(next);
    else this.lay(next);
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement) return;
    const act = e.code === "KeyZ" && (e.ctrlKey || e.metaKey) ? "undo" : this.keys[e.code];
    if (!act) return;
    void this.act(act);
    e.preventDefault();
    e.stopPropagation();
  };
}
