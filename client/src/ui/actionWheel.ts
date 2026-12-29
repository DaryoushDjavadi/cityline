/** Wheel that opens under the finger (long press) or the right mouse button: slide onto a field and let go, or tap it. */
import { BASE_URL } from "../base.ts";
import { HOLE, wheelField, wheelPlace } from "../game/wheelMath.ts";
import "./actionWheel.css";

export interface WheelItem {
  id: string;
  label: string;
  /** Picture in karten/rad_….webp. */
  image: string;
  /** Shown in the middle while the finger is on the field. */
  note?: string;
  /** Reason why it does not work here; the field is grey then. */
  off?: string;
  onPick: () => void;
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

  show(x: number, y: number, view: WheelView): void {
    this.hide();
    this.view = view;
    this.radius = Math.floor(Math.min(innerWidth - 16, innerHeight - 16, 348) / 2);
    this.cx = wheelPlace(x, this.radius, innerWidth);
    this.cy = wheelPlace(y, this.radius, innerHeight);
    this.downX = x;
    this.downY = y;
    this.slid = false;
    this.slide = view.pointerId ?? -1;
    const R = this.radius;
    const n = view.items.length;
    const inner = R * HOLE + 5;
    const at = (r: number, turn: number): string => `${(R + Math.sin(turn) * r).toFixed(1)} ${(R - Math.cos(turn) * r).toFixed(1)}`;
    const fields = view.items.map((item, i) => {
      const a = ((i - 0.5) / n) * Math.PI * 2;
      const b = ((i + 0.5) / n) * Math.PI * 2;
      const ga = 2.5 / inner;
      const gb = 2.5 / R;
      const big = n === 1 ? 1 : (b - a) > Math.PI ? 1 : 0;
      return `<path data-i="${i}" class="aw-field${item.off ? " off" : ""}" d="M${at(inner, a + ga)} L${at(R - 3, a + gb)} A${R - 3} ${R - 3} 0 ${big} 1 ${at(R - 3, b - gb)} L${at(inner, b - ga)} A${inner} ${inner} 0 ${big} 0 ${at(inner, a + ga)}Z"/>`;
    });
    this.el.style.cssText = `left:${this.cx - R}px;top:${this.cy - R}px;width:${R * 2}px;height:${R * 2}px;transform-origin:${x - this.cx + R}px ${y - this.cy + R}px`;
    this.el.innerHTML = `<svg viewBox="0 0 ${R * 2} ${R * 2}" aria-hidden="true">${fields.join("")}</svg>${view.items.map((item, i) => {
      const turn = (i / n) * Math.PI * 2;
      const r = R * 0.685;
      return `<button type="button" role="menuitem" class="aw-item${item.off ? " off" : ""}" data-i="${i}" style="left:${(R + Math.sin(turn) * r).toFixed(1)}px;top:${(R - Math.cos(turn) * r).toFixed(1)}px;--n:${i}"><img src="${BASE_URL}karten/rad_${item.image}.webp" alt="" width="62" height="62" draggable="false"><span>${item.label}</span></button>`;
    }).join("")}<button type="button" class="aw-mid" aria-label="Schließen" style="width:${R * HOLE * 2 - 6}px;height:${R * HOLE * 2 - 6}px"><strong></strong><span></span></button>`;
    this.el.hidden = false;
    this.mark(-1, true);
    for (const type of ["pointermove", "pointerup", "pointerdown", "pointercancel"] as const) window.addEventListener(type, this.onPointer, true);
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("resize", this.onResize);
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
    const n = this.view.items.length;
    if (event.code === "Escape") this.hide();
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
    const over = wheelField(event.clientX - this.cx, event.clientY - this.cy, this.radius, this.view.items.length, holding ? 1.5 : 1.03);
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
    else this.hide();
  };

  private mark(field: number, first = false): void {
    if (!this.view || (field === this.field && !first)) return;
    this.field = field;
    for (const el of this.el.querySelectorAll<HTMLElement | SVGElement>("[data-i]")) el.classList.toggle("on", Number(el.getAttribute("data-i")) === field);
    const item = this.view.items[field];
    const mid = this.el.querySelector(".aw-mid")!;
    mid.querySelector("strong")!.textContent = item ? item.label : this.view.title;
    mid.querySelector("span")!.textContent = (item ? item.off ?? item.note : this.view.note) ?? "";
    mid.classList.toggle("off", Boolean(item?.off));
    if (item && !first) {
      try { navigator.vibrate?.(6); } catch { /* not allowed */ }
    }
  }

  private pick(field: number): void {
    const item = this.view?.items[field];
    if (!item) return;
    this.mark(field);
    // Stays open and tells why it does not work here
    if (item.off) return;
    this.sound();
    this.hide();
    item.onPick();
  }
}
