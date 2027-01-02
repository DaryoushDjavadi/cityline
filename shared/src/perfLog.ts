/** What the tick "Performance aufzeichnen" of the dev menu sends: how smoothly the game ran on a device, without name or city code. */

/** One stretch of play of about 15 seconds. */
export interface PerfSample {
  /** Seconds since the recording began. */
  at: number;
  /** What was going on: "Stadt", "Zu Fuß", "Surfen" … */
  doing: string;
  /** Seen pictures a second, and the time between two of them in ms: middle, the slow 5 %, the slowest. */
  fps: number;
  ms: number;
  slow: number;
  worst: number;
  /** Pictures that took longer than 50 ms. */
  jank: number;
  /** Own work of the last picture and of the last change of the city, ms. */
  draw: number;
  update: number;
  calls: number;
  triangles: number;
  /** MB of script memory, 0 where the browser does not tell. */
  memory: number;
  people: number;
  money: number;
  buildings: number;
  roads: number;
  cars: number;
  walkers: number;
  players: number;
  /** Camera distance in metres. */
  far: number;
  hour: number;
  level: string;
}

export interface PerfRun {
  /** Made up anew for each recording. */
  id: string;
  /** Server clock, ISO. */
  first: string;
  last: string;
  version: string;
  device: string;
  gpu: string;
  screen: string;
  cores: number;
  touch: boolean;
  samples: PerfSample[];
}

/** Samples in one parcel, and in one recording (the newest hour). */
export const PERF_PARCEL = 8;
export const PERF_SAMPLES = 240;

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").trim().slice(0, max) : "");
const num = (v: unknown, max = 1e9): number => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.max(-max, Math.min(max, v)) * 10) / 10 : 0);

const NUMBERS = ["at", "fps", "ms", "slow", "worst", "jank", "draw", "update", "calls", "triangles", "memory", "people", "money", "buildings", "roads", "cars", "walkers", "players", "far", "hour"] as const;

/** Untrusted input to a clean parcel, null when there is nothing to keep. */
export function cleanPerfRun(body: unknown, now: string): PerfRun | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const id = text(raw.id, 24);
  if (!/^[a-z0-9]{8,24}$/.test(id) || !Array.isArray(raw.samples)) return null;
  const samples = raw.samples.slice(0, PERF_PARCEL).flatMap((one: unknown): PerfSample[] => {
    if (!one || typeof one !== "object") return [];
    const from = one as Record<string, unknown>;
    const sample = { doing: text(from.doing, 40), level: text(from.level, 12) } as PerfSample;
    for (const key of NUMBERS) sample[key] = num(from[key]);
    return sample.fps > 0 ? [sample] : [];
  });
  if (!samples.length) return null;
  return { id, first: now, last: now, version: text(raw.version, 20), device: text(raw.device, 200), gpu: text(raw.gpu, 120), screen: text(raw.screen, 40), cores: num(raw.cores, 512), touch: raw.touch === true, samples };
}
