/** "Performance aufzeichnen" in the dev menu: measures every picture, sums up 15 seconds at a time and sends them in parcels. Nothing runs while the tick is off. */
import { apiUrl } from "./serverUrl.ts";
import { PERF_PARCEL, type PerfSample } from "../../../shared/src/perfLog.ts";
import { VERSION } from "../version.ts";

const STRETCH = 15_000;

/** What the game adds to the measured times. */
export type PerfScene = Omit<PerfSample, "at" | "fps" | "ms" | "slow" | "worst" | "jank" | "memory">;

/** Middle, slow 5 % and slowest of the times between two pictures. */
export function sumUp(times: readonly number[]): Pick<PerfSample, "fps" | "ms" | "slow" | "worst" | "jank"> {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (part: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? 0;
  const all = sorted.reduce((sum, t) => sum + t, 0);
  return { fps: all > 0 ? (sorted.length * 1000) / all : 0, ms: at(0.5), slow: at(0.95), worst: at(1), jank: sorted.filter((t) => t > 50).length };
}

export class PerfRecorder {
  private id = "";
  private began = 0;
  private last = 0;
  private since = 0;
  private times: number[] = [];
  private waiting: PerfSample[] = [];

  constructor(private readonly scene: () => PerfScene, private readonly gpu: () => string) {
    // A hidden page draws nothing: that is no stutter, and it may never come back
    document.addEventListener("visibilitychange", () => {
      this.last = 0;
      if (document.hidden) this.send(true);
    });
  }

  /** Once per picture. */
  frame(now: number, on: boolean): void {
    if (!on) {
      if (this.id) this.stop();
      return;
    }
    if (!this.id) {
      this.id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16);
      this.began = now;
    }
    if (this.last && now > this.last) this.times.push(now - this.last);
    else this.since = now;
    this.last = now;
    if (now - this.since < STRETCH || this.times.length < 2) return;
    this.close(now);
    if (this.waiting.length >= PERF_PARCEL) this.send(false);
  }

  private close(now: number): void {
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    this.waiting.push({ at: (now - this.began) / 1000, ...sumUp(this.times), memory: memory ? memory.usedJSHeapSize / 1048576 : 0, ...this.scene() });
    // Without a connection only the newest parcel waits
    this.waiting = this.waiting.slice(-PERF_PARCEL);
    this.times = [];
    this.since = now;
  }

  private stop(): void {
    if (this.times.length > 30) this.close(this.last);
    this.send(false);
    this.id = "";
    this.last = 0;
    this.times = [];
    this.waiting = [];
  }

  private send(leaving: boolean): void {
    if (!this.id || !this.waiting.length) return;
    const samples = this.waiting;
    this.waiting = [];
    const body = JSON.stringify({
      id: this.id, version: VERSION, device: navigator.userAgent, gpu: this.gpu(), cores: navigator.hardwareConcurrency ?? 0, touch: navigator.maxTouchPoints > 0,
      screen: `${innerWidth}×${innerHeight} @${devicePixelRatio}`, samples,
    });
    void fetch(apiUrl("/api/perf"), { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: leaving }).catch(() => {
      this.waiting = [...samples, ...this.waiting].slice(-PERF_PARCEL);
    });
  }
}
