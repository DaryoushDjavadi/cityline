/** Recordings from the dev menu ("Performance aufzeichnen"): one file per recording, the newest stay. */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request } from "express";
import { cleanPerfRun, PERF_SAMPLES, type PerfRun } from "../../shared/src/perfLog.ts";

const KEEP_RUNS = 60;
const KEEP_DAYS = 60;
const DAY = 86_400_000;

export function attachPerfLog(app: Express, options: { directory: string; allow: (request: Request) => boolean; now?: () => number }): void {
  const directory = path.join(options.directory, "perf-log");
  const now = options.now ?? Date.now;
  const fileOf = (id: string) => path.join(directory, `${id}.json`);

  const read = (file: string): PerfRun | null => {
    try {
      const run = JSON.parse(readFileSync(file, "utf8")) as PerfRun;
      return Array.isArray(run.samples) ? run : null;
    } catch {
      return null;
    }
  };
  const all = (): PerfRun[] => {
    if (!existsSync(directory)) return [];
    return readdirSync(directory).filter((name) => name.endsWith(".json")).flatMap((name) => read(path.join(directory, name)) ?? [])
      .sort((a, b) => b.last.localeCompare(a.last));
  };

  app.get("/api/perf", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, runs: all() });
  });

  app.post("/api/perf", (request, response) => {
    if (!options.allow(request)) {
      response.status(429).json({ ok: false, reason: "rate_limited" });
      return;
    }
    const parcel = cleanPerfRun(request.body, new Date(now()).toISOString());
    if (!parcel) {
      response.status(400).json({ ok: false, reason: "bad_perf" });
      return;
    }
    try {
      mkdirSync(directory, { recursive: true });
      const known = existsSync(fileOf(parcel.id)) ? read(fileOf(parcel.id)) : null;
      const run: PerfRun = known ? { ...known, last: parcel.last, samples: [...known.samples, ...parcel.samples].slice(-PERF_SAMPLES) } : parcel;
      writeFileSync(`${fileOf(run.id)}.tmp`, JSON.stringify(run));
      renameSync(`${fileOf(run.id)}.tmp`, fileOf(run.id));
      // Only a new recording can push an old one out
      if (!known) all().forEach((old, i) => {
        if (i >= KEEP_RUNS || now() - Date.parse(old.last) > KEEP_DAYS * DAY) rmSync(fileOf(old.id), { force: true });
      });
    } catch (error) {
      console.warn("[perf] recording could not be saved", error);
      response.status(500).json({ ok: false, reason: "not_saved" });
      return;
    }
    response.json({ ok: true });
  });
}
