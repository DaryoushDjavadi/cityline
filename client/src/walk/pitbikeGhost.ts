/** Best lap on a pitbike track, kept on this device: its time and the way it was ridden. No three.js here. */

export interface LapPose { x: number; y: number; z: number; yaw: number; pitch: number }

const STEP = 0.1;
const FIELDS = 5;
const KEY = "cityline-pitbike-geister";
const KEEP = 8;

export interface BestLap { sec: number; data: number[] }

/** Changes with every rebuild, so an old ghost never rides through a new track. */
export function trackKey(samples: readonly { x: number; y: number; z: number }[]): string {
  let hash = 7;
  for (const s of samples) for (const v of [s.x, s.y, s.z]) hash = (Math.imul(hash, 31) + Math.round(v * 50)) | 0;
  return samples.length + ":" + (hash >>> 0).toString(36);
}

export class LapRecorder {
  private data: number[] = [];

  reset(): void {
    this.data = [];
  }

  add(sec: number, p: LapPose): void {
    // Nobody rides three minutes for a lap
    while (this.data.length / FIELDS <= sec / STEP && this.data.length < FIELDS * 1800) {
      this.data.push(round(p.x), round(p.y), round(p.z), round(p.yaw), round(p.pitch));
    }
  }

  take(sec: number): BestLap {
    const lap = { sec, data: this.data };
    this.data = [];
    return lap;
  }
}

const round = (v: number): number => Math.round(v * 100) / 100;

export function ghostAt(lap: BestLap, sec: number, out: LapPose): LapPose {
  const count = lap.data.length / FIELDS;
  const at = Math.max(0, Math.min(count - 1, sec / STEP));
  const i = Math.min(Math.floor(at), Math.max(0, count - 2));
  const f = count > 1 ? at - i : 0;
  const v = (k: number): number => {
    const a = lap.data[i * FIELDS + k] ?? 0;
    const b = lap.data[(i + 1) * FIELDS + k] ?? a;
    return k < 3 ? a + (b - a) * f : a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
  };
  out.x = v(0);
  out.y = v(1);
  out.z = v(2);
  out.yaw = v(3);
  out.pitch = v(4);
  return out;
}

function readAll(): Record<string, BestLap> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return all && typeof all === "object" ? (all as Record<string, BestLap>) : {};
  } catch {
    return {};
  }
}

export function loadBestLap(key: string): BestLap | null {
  const lap = readAll()[key];
  return lap && lap.sec > 0 && Array.isArray(lap.data) && lap.data.length >= FIELDS * 2 ? lap : null;
}

export function saveBestLap(key: string, lap: BestLap): void {
  const all = readAll();
  delete all[key];
  all[key] = lap;
  const keys = Object.keys(all);
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP))) delete all[old];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage full: the ghost lives until the page is closed
  }
}
