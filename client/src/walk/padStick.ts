/** Round touch stick: x -1 left … 1 right, y -1 bottom … 1 top. The knob follows by the CSS variables --x and --y. */
export class PadStick {
  x = 0;
  y = 0;
  private id: number | null = null;

  constructor(private readonly el: HTMLElement, private readonly moved: () => void) {
    el.addEventListener("pointerdown", this.down);
    el.addEventListener("pointermove", this.move);
    el.addEventListener("pointerup", this.up);
    el.addEventListener("pointercancel", this.up);
    el.addEventListener("lostpointercapture", this.up);
  }

  private readonly down = (e: PointerEvent): void => {
    if (this.id !== null) return;
    e.preventDefault();
    this.id = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    this.read(e);
  };

  private readonly move = (e: PointerEvent): void => {
    if (this.id !== e.pointerId) return;
    // Quick flicks come in several steps per picture
    for (const step of e.getCoalescedEvents?.() ?? []) this.read(step);
    this.read(e);
  };

  private readonly up = (e: PointerEvent): void => {
    if (this.id !== e.pointerId) return;
    this.id = null;
    this.set(0, 0);
  };

  private read(e: PointerEvent): void {
    const box = this.el.getBoundingClientRect();
    const reach = box.width * 0.4;
    const x = (e.clientX - box.left - box.width / 2) / reach;
    const y = -(e.clientY - box.top - box.height / 2) / reach;
    const r = Math.max(1, Math.hypot(x, y));
    this.set(x / r, y / r);
  }

  private set(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.el.style.setProperty("--x", x.toFixed(3));
    this.el.style.setProperty("--y", (-y).toFixed(3));
    this.moved();
  }
}
