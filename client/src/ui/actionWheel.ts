/** Wheel that opens under the finger (long press) or the right mouse button: slide onto a field and let go, or tap it. Few big fields, the rest in groups. */
import { BASE_URL } from "../base.ts";
import { HOLE, wheelField, wheelPlace } from "../game/wheelMath.ts";
import "./actionWheel.css";

export interface WheelItem {
  id: string;
  label: string;
  /** Picture in karten/rad_….webp, or karten/tf_….webp for the terrain brushes. */
  image: string;
  /** Shown in the middle while the finger is on the field. */
  note?: string;
  /** Reason why it does not work here; the field is grey then. */
  off?: string;
  onPick?: () => void;
  /** A group: opens these fields in the same wheel. */
  items?: readonly WheelItem[];
}

export interface WheelView {
  title: string;
  note?: string;
  items: readonly WheelItem[];
  /** The finger that is still down from the long press. */
  pointerId?: number;
  onClose?: () => void;
}

export class ActionWheel {
  private readonly el = document.createElement("div");
  private view: WheelView | null = null;
  private radius = 0;
  private cx = 0;
  private cy = 0;
  private field = -1;
  private slide = -1;
  private downX = 0;
  private downY = 0;
  private slid = false;
  /** The groups that are open, one inside the other; empty = first level. */
  private path: WheelItem[] = [];

  constructor(private readonly sound: () => void) {
    this.el.id = "action-wheel";
    this.el.hidden = true;
    this.el.setAttribute("role", "menu");
    this.el.addEventListener("contextmenu", (event) => event.preventDefault());
    document.body.append(this.el);
  }

  get open(): boolean {
    return this.view !== null;
  }

  private get group(): WheelItem | null {
    return this.path[this.path.length - 1] ?? null;
  }

  private get items(): readonly WheelItem[] {
    return this.group?.items ?? this.view?.items ?? [];
  }

  show(x: number, y: number, view: WheelView): void {
    this.hide();
    this.view = view;
    this.path = [];
    this.radius = Math.floor(Math.min(innerWidth - 16, innerHeight - 16, 348) / 2);
    this.cx = wheelPlace(x, this.radius, innerWidth);
    this.cy = wheelPlace(y, this.radius, innerHeight);
    this.downX = x;
    this.downY = y;
    this.slid = false;
    this.slide = view.pointerId ?? -1;
    this.el.style.cssText = `left:${this.cx - this.radius}px;top:${this.cy - this.radius}px;width:${this.radius * 2}px;height:${this.radius * 2}px;transform-origin:${x - this.cx + this.radius}px ${y - this.cy + this.radius}px`;
    this.draw();
    this.el.hidden = false;
    for (const type of ["pointermove", "pointerup", "pointerdown", "pointercancel"] as const) window.addEventListener(type, this.onPointer, true);
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("resize", this.onResize);
  }

  /** The fields of the level that is open. */
  private draw(): void {
    const { items, radius: R } = this;
    const n = items.length;
    const inner = R * HOLE + 5;
    const at = (r: number, turn: number): string => `${(R + Math.sin(turn) * r).toFixed(1)} ${(R - Math.cos(turn) * r).toFixed(1)}`;
    const fields = items.map((item, i) => {
      const a = ((i - 0.5) / n) * Math.PI * 2;
      const b = ((i + 0.5) / n) * Math.PI * 2;
      const ga = n > 1 ? 4 / inner : 0.001;
      const gb = n > 1 ? 4 / R : 0.001;
      const big = n === 1 ? 1 : (b - a) > Math.PI ? 1 : 0;
      return `<path data-i="${i}" class="aw-field${item.off ? " off" : ""}" d="M${at(inner, a + ga)} L${at(R - 3, a + gb)} A${R - 3} ${R - 3} 0 ${big} 1 ${at(R - 3, b - gb)} L${at(inner, b - ga)} A${inner} ${inner} 0 ${big} 0 ${at(inner, a + ga)}Z"/>`;
    });
    // As large as the field allows
    const chord = n < 3 ? R : 2 * R * 0.685 * Math.sin(Math.PI / n);
    const size = Math.round(Math.max(44, Math.min(78, chord * 0.68)));
    this.el.innerHTML = `<svg viewBox="0 0 ${R * 2} ${R * 2}" aria-hidden="true">${fields.join("")}</svg>${items.map((item, i) => {
      const turn = (i / n) * Math.PI * 2;
      const r = R * 0.685;
      return `<button type="button" role="menuitem" class="aw-item${item.off ? " off" : ""}" data-i="${i}" style="left:${(R + Math.sin(turn) * r).toFixed(1)}px;top:${(R - Math.cos(turn) * r - Math.max(0, -Math.cos(turn)) * 11).toFixed(1)}px;--n:${i}"><img src="${BASE_URL}karten/${item.image.startsWith("tf_") ? "" : "rad_"}${item.image}.webp" alt="" style="width:${size}px;height:${size}px" draggable="false"><span style="max-width:${Math.round(Math.min(130, chord - 8))}px">${item.label.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}${item.items ? "<b aria-hidden=\"true\"> ›</b>" : ""}</span></button>`;
    }).join("")}<button type="button" class="aw-mid" aria-label="${this.group ? "Zurück" : "Schließen"}" style="width:${R * HOLE * 2 - 6}px;height:${R * HOLE * 2 - 6}px"><strong></strong><span></span></button>`;
    this.mark(-1, true);
  }

  /** Opens a group, null = one level back. */
  private enter(group: WheelItem | null): void {
    if (group) this.path.push(group);
    else this.path.pop();
    this.draw();
    // Each level pops up over the one before, out of the middle
    this.el.style.transformOrigin = "50% 50%";
    this.el.style.animation = "none";
    void this.el.offsetWidth;
    this.el.style.animation = "";
  }

  hide(): void {
    const view = this.view;
    if (!view) return;
    this.view = null;
    this.el.hidden = true;
    this.el.replaceChildren();
    for (const type of ["pointermove", "pointerup", "pointerdown", "pointercancel"] as const) window.removeEventListener(type, this.onPointer, true);
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("resize", this.onResize);
    view.onClose?.();
  }

  private readonly onResize = (): void => this.hide();

  private readonly onKey = (event: KeyboardEvent): void => {
    if (!this.view) return;
    const n = this.items.length;
    if (event.code === "Escape") this.group ? this.enter(null) : this.hide();
    else if (event.code === "ArrowRight" || event.code === "ArrowDown") this.mark((this.field + 1) % n);
    else if (event.code === "ArrowLeft" || event.code === "ArrowUp") this.mark((this.field + n - 1 + (this.field < 0 ? 1 : 0)) % n);
    else if (event.code === "Enter" && this.field >= 0) this.pick(this.field);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  private readonly onPointer = (event: PointerEvent): void => {
    if (!this.view) return;
    const holding = event.pointerId === this.slide;
    const over = wheelField(event.clientX - this.cx, event.clientY - this.cy, this.radius, this.items.length, holding ? 1.5 : 1.03);
    if (event.type === "pointermove") {
      if (holding && !this.slid) {
        if (Math.hypot(event.clientX - this.downX, event.clientY - this.downY) < 22) return;
        this.slid = true;
      }
      if (holding || event.pointerType === "mouse") this.mark(over);
      return;
    }
    if (event.type === "pointercancel") {
      if (holding) this.slide = -1;
      return;
    }
    if (event.type === "pointerup") {
      // The finger of the long press: only counts after sliding onto a field. The game sees the release as well.
      if (holding) {
        this.slide = -1;
        if (this.slid && over >= 0) this.pick(over);
        return;
      }
      if (over >= 0 && this.field === over) {
        event.preventDefault();
        event.stopPropagation();
        this.pick(over);
      }
      return;
    }
    // A new touch: on a field it marks it, in the middle or outside it closes
    event.preventDefault();
    event.stopPropagation();
    if (over >= 0) this.mark(over);
    else if (this.group && Math.hypot(event.clientX - this.cx, event.clientY - this.cy) < this.radius) this.enter(null);
    else this.hide();
  };

  private mark(field: number, first = false): void {
    if (!this.view || (field === this.field && !first)) return;
    this.field = field;
    for (const el of this.el.querySelectorAll<HTMLElement | SVGElement>("[data-i]")) el.classList.toggle("on", Number(el.getAttribute("data-i")) === field);
    const item = this.items[field];
    const mid = this.el.querySelector(".aw-mid")!;
    mid.querySelector("strong")!.textContent = item ? item.label : this.group ? this.group.label : this.view.title;
    mid.querySelector("span")!.textContent = (item ? item.off ?? item.note : this.group ? "‹ Zurück" : this.view.note) ?? "";
    mid.classList.toggle("off", Boolean(item?.off));
    if (item && !first) {
      try { navigator.vibrate?.(6); } catch { /* not allowed */ }
    }
  }

  private pick(field: number): void {
    const item = this.items[field];
    if (!item) return;
    this.mark(field);
    // Stays open and tells why it does not work here
    if (item.off) return;
    this.sound();
    if (item.items) return this.enter(item);
    this.hide();
    item.onPick?.();
  }
}
