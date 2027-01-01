/**
 * Phones send "resize" while they are still turning, with the old or a halfway size, and nothing after that.
 * Then the picture stays stretched. This watches the real box of the canvas instead.
 */
export class CanvasSize {
  private dirty = false;
  private told = false;
  /** Last measured size. Asking the page itself makes it lay out everything again, far too slow for every frame. */
  width = 0;
  height = 0;
  private observer: ResizeObserver | null = null;

  constructor(private readonly canvas: HTMLElement) {
    this.width = canvas.clientWidth;
    this.height = canvas.clientHeight;
    if (typeof ResizeObserver !== "undefined") {
      this.observer = new ResizeObserver(() => { this.dirty = true; });
      this.observer.observe(canvas);
    }
  }

  stop(): void {
    this.observer?.disconnect();
  }

  /** Call at the start of a frame: the new size once it changed, otherwise null (costs nothing). */
  take(): { width: number; height: number } | null {
    if (!this.dirty) return null;
    this.dirty = false;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width < 1 || height < 1 || (this.told && width === this.width && height === this.height)) return null;
    this.told = true;
    this.width = width;
    this.height = height;
    return { width, height };
  }
}
