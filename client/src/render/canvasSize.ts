/**
 * Phones send "resize" while they are still turning, with the old or a halfway size, and nothing after that.
 * Then the picture stays stretched. This watches the real box of the canvas instead.
 */
export class CanvasSize {
  private dirty = false;
  private width = 0;
  private height = 0;
  private observer: ResizeObserver | null = null;

  constructor(private readonly canvas: HTMLElement) {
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
    if (width < 1 || height < 1 || (width === this.width && height === this.height)) return null;
    this.width = width;
    this.height = height;
    return { width, height };
  }
}
