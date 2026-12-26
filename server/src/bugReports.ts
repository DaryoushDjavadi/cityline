/** Bug reports from the settings menu: text, who, when, optional place/category/severity and a snapshot of the game. */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Express, Request } from "express";
import { cleanBugReport, type BugReport } from "../../shared/src/bugReport.ts";

const KEEP_REPORTS = 300;
/** Snapshots hold a whole city (~20 kB packed) and a picture: keep only the newest. */
const KEEP_SNAPSHOTS = 60;

interface Options {
  directory: string;
  allow: (request: Request) => boolean;
  /** Pass the report on (signed webhook of the test checklist), without the snapshot. */
  forward: (report: BugReport) => Promise<void>;
}

export function attachBugReports(app: Express, options: Options): void {
  // A sub-directory, so reports never show up between the city saves
  const directory = path.join(options.directory, "bug-reports");
  const listFile = path.join(directory, "reports.json");
  const snapshotFile = (id: string) => path.join(directory, `${id}.snap.gz`);

  const write = (file: string, data: string | Buffer): void => {
    mkdirSync(directory, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
    writeFileSync(tmp, data);
    renameSync(tmp, file);
  };

  let reports: BugReport[] = [];
  try {
    if (existsSync(listFile)) reports = JSON.parse(readFileSync(listFile, "utf8")) as BugReport[];
    if (!Array.isArray(reports)) reports = [];
  } catch (error) {
    // Keep the unreadable file instead of overwriting it with an empty list
    console.warn("[bugs] list unreadable, starting a new one", error);
    try { renameSync(listFile, `${listFile}.broken-${Date.now()}`); } catch { /* ignore */ }
    reports = [];
  }

  const prune = (): void => {
    reports = reports.slice(0, KEEP_REPORTS);
    const keep = new Set(reports.filter((r) => r.snapshot).slice(0, KEEP_SNAPSHOTS).map((r) => `${r.id}.snap.gz`));
    for (const report of reports) if (report.snapshot && !keep.has(`${report.id}.snap.gz`)) report.snapshot = false;
    for (const name of readdirSync(directory)) {
      if (name.endsWith(".snap.gz") && !keep.has(name)) rmSync(path.join(directory, name), { force: true });
    }
  };

  app.get("/api/bugs", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, reports });
  });

  app.post("/api/bugs", (request, response) => {
    if (!options.allow(request)) {
      response.status(429).json({ ok: false, reason: "rate_limited" });
      return;
    }
    const report = cleanBugReport(request.body, randomUUID(), new Date().toISOString());
    if (!report) {
      response.status(400).json({ ok: false, reason: "bad_report" });
      return;
    }
    const snapshot = (request.body as { snapshot?: unknown }).snapshot;
    try {
      if (snapshot && typeof snapshot === "object") {
        write(snapshotFile(report.id), gzipSync(JSON.stringify(snapshot)));
        report.snapshot = true;
      }
      reports.unshift(report);
      prune();
      write(listFile, JSON.stringify(reports, null, 1));
    } catch (error) {
      console.warn("[bugs] report could not be saved", error);
      reports = reports.filter((r) => r.id !== report.id);
      response.status(500).json({ ok: false, reason: "not_saved" });
      return;
    }
    response.json({ ok: true, report });
    void options.forward(report);
  });

  app.get("/api/bugs/:id/snapshot", (request, response) => {
    const report = reports.find((r) => r.id === request.params.id);
    if (!report?.snapshot || !existsSync(snapshotFile(report.id))) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    try {
      response.setHeader("Cache-Control", "no-store");
      response.type("application/json").send(gunzipSync(readFileSync(snapshotFile(report.id))));
    } catch {
      response.status(500).json({ ok: false, reason: "unreadable" });
    }
  });

  app.post("/api/bugs/:id/done", (request, response) => {
    const report = reports.find((r) => r.id === request.params.id);
    if (!report) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    if (!options.allow(request)) {
      response.status(429).json({ ok: false, reason: "rate_limited" });
      return;
    }
    const before = report.done;
    report.done = (request.body as { done?: unknown } | undefined)?.done !== false;
    try {
      write(listFile, JSON.stringify(reports, null, 1));
    } catch {
      report.done = before;
      response.status(500).json({ ok: false, reason: "not_saved" });
      return;
    }
    response.json({ ok: true, report });
  });
}
