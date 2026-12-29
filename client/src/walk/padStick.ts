/** A long press must not mark text under the finger: the phone would take the touch away in the middle of a ride. */
export function keepTouch(el: HTMLElement): void {
  el.addEventListener("touchstart", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}

/** Round touch stick: x -1 left … 1 right, y -1 bottom … 1 top. The knob follows by the CSS variables --x and --y. */
export class PadStick {
  x = 0;
  y = 0;
  private id: number | null = null;
  /** Middle and reach, measured once per touch: asking the page on every move makes it lay out again each time. */
  private mid = { x: 0, y: 0, reach: 1 };

  constructor(private readonly el: HTMLElement, private readonly moved: () => void) {
    el.addEventListener("pointerdown", this.down);
    el.addEventListener("pointermove", this.move);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(type, this.up);
    keepTouch(el);
    // Phones sometimes swallow the end of a touch when several fingers are down
    for (const type of ["touchend", "touchcancel"] as const) el.addEventListener(type, this.lifted);
  }

  private readonly down = (e: PointerEvent): void => {
    e.preventDefault();
    // A new finger always takes the stick: the old one may be long gone without a word
    this.id = e.pointerId;
    const box = this.el.getBoundingClientRect();
    this.mid = { x: box.left + box.width / 2, y: box.top + box.height / 2, reach: Math.max(1, box.width * 0.4) };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // finger already off again
    }
    this.read(e);
    this.paint();
  };

  private readonly move = (e: PointerEvent): void => {
    if (this.id !== e.pointerId) return;
    // Quick flicks come in several steps per picture
    for (const step of e.getCoalescedEvents?.() ?? []) this.read(step);
    this.read(e);
    this.paint();
  };

  private readonly up = (e: PointerEvent): void => {
    if (this.id === e.pointerId) this.release();
  };

  private readonly lifted = (e: TouchEvent): void => {
    if (this.id !== null && e.targetTouches.length === 0) this.release();
  };

  private release(): void {
    this.id = null;
    this.x = this.y = 0;
    this.moved();
    this.paint();
  }

  private read(e: PointerEvent): void {
    const x = (e.clientX - this.mid.x) / this.mid.reach;
    const y = -(e.clientY - this.mid.y) / this.mid.reach;
    const r = Math.max(1, Math.hypot(x, y));
    this.x = x / r;
    this.y = y / r;
    this.moved();
  }

  private paint(): void {
    this.el.style.setProperty("--x", this.x.toFixed(3));
    this.el.style.setProperty("--y", (-this.y).toFixed(3));
  }
}
