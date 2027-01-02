/** HTTP routes of the game server. The same code runs on Node (Express) and on Cloudflare (cf/miniApp.ts). */
import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request } from "express";
import { isLevelRoom } from "../../shared/src/levels.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";
import { saveToCity } from "../../shared/src/save.ts";
import { attachAlbum } from "./album.ts";
import { attachArt } from "./art.ts";
import { attachHearts } from "./hearts.ts";
import { attachMarket } from "./market.ts";
import { attachUpdates } from "./updates.ts";
import { attachBugReports } from "./bugReports.ts";
import { attachPerfLog } from "./perfLog.ts";
import { storageInfo } from "./persist.ts";
import { attachProfiles } from "./profiles.ts";
import type { attachCityServer } from "./rooms.ts";

const REJECT_STATUS = { in_use: 409, stale: 409, forbidden: 403, bad_city: 400, deleted: 410 } as const;

// 0.200 / 0.202: Shared persistent test-checklist feedback status + optional signed webhook forwarding.
interface FeedbackStatusItem {
  tested: boolean;
  submitted: boolean;
  playerName?: string;
  updatedAt: string;
}
type FeedbackStatusMap = Record<string, FeedbackStatusItem>;

export function attachRoutes(app: Express, city: ReturnType<typeof attachCityServer>): void {
  app.get("/health", (request, response) => {
    response.json({ ok: true, service: "cityline", path: request.path });
  });

  app.get("/api/rooms", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(city.listRooms());
  });

  app.get("/api/thumb/:code", (request, response) => {
    const code = cleanRoom(request.params.code);
    const shot = code && !isLevelRoom(code) ? /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(city.thumbOf(code) ?? "") : null;
    if (!shot) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    response.setHeader("Content-Type", `image/${shot[1]}`);
    response.setHeader("X-Content-Type-Options", "nosniff");
    // The address changes with the photo
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    response.send(Buffer.from(shot[2]!, "base64"));
  });

  app.get("/api/isle/:code", (request, response) => {
    const code = cleanRoom(request.params.code);
    const outline = code && !isLevelRoom(code) ? city.outlineOf(code) : null;
    if (!outline) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    response.setHeader("Cache-Control", "public, max-age=600");
    response.json(outline);
  });

  app.get("/api/players", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(city.listPlayers());
  });

  app.post("/api/cities", (request, response) => {
    const body = request.body as { name?: unknown; id?: unknown; ownerKey?: unknown; rev?: unknown; thumb?: unknown; shared?: unknown } | undefined;
    const loaded = saveToCity(request.body);
    const code = cleanRoom(body?.id) ?? cleanRoom(body?.name);
    if (!code || !loaded || isLevelRoom(code)) {
      response.status(400).json({ ok: false, reason: "bad_city" });
      return;
    }
    const label = typeof body?.name === "string" && body.name.trim() ? body.name.trim().slice(0, 48) : code;
    const result = city.importCity(code, loaded, label, {
      key: typeof body?.ownerKey === "string" ? body.ownerKey.slice(0, 128) : undefined,
      rev: typeof body?.rev === "string" ? body.rev.slice(0, 64) : undefined,
      thumb: typeof body?.thumb === "string" ? body.thumb : undefined,
      shared: body?.shared === true,
    });
    if (!result.ok) {
      response.status(REJECT_STATUS[result.reason]).json({ ok: false, reason: result.reason, code });
      return;
    }
    response.json({ ok: true, code, rev: result.rev, ...(result.key ? { key: result.key } : {}) });
  });

  app.delete("/api/cities/:code", (request, response) => {
    const code = cleanRoom(request.params.code);
    if (!code) {
      response.status(400).json({ ok: false, reason: "bad_city" });
      return;
    }
    const keyHeader = request.headers["x-owner-key"];
    const ownerKey =
      typeof keyHeader === "string"
        ? keyHeader.slice(0, 128)
        : typeof request.query.ownerKey === "string"
          ? request.query.ownerKey.slice(0, 128)
          : undefined;
    const result = city.removeCity(code, ownerKey);
    if (result === "forbidden") {
      response.status(403).json({ ok: false, reason: "forbidden" });
      return;
    }
    if (result === "in_use") {
      response.status(409).json({ ok: false, reason: "in_use" });
      return;
    }
    if (result === "missing") {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    clearRaces(code);
    clearAlbum(code);
    clearArt(code);
    clearMarket(code);
    clearHearts(code);
    response.json({ ok: true, code });
  });

  const FEEDBACK_DATA_DIR = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : storageInfo().directory;
  const clearRaces = attachProfiles(app, FEEDBACK_DATA_DIR, (code, euros) => city.donate(code, euros));
  const clearAlbum = attachAlbum(app, { directory: FEEDBACK_DATA_DIR, exists: (code) => city.listRooms().some((entry) => entry.code === code) });
  const clearMarket = attachMarket(app, city.market);
  const clearHearts = attachHearts(app, city.hearts);
  attachUpdates(app, city);
  const clearArt = attachArt(app, { directory: FEEDBACK_DATA_DIR, exists: (code) => city.listRooms().some((entry) => entry.code === code) });
  const FEEDBACK_STATUS_FILE = path.join(FEEDBACK_DATA_DIR, "feedback-status.json");

  function loadFeedbackStatus(): FeedbackStatusMap {
    try {
      if (!existsSync(FEEDBACK_STATUS_FILE)) return {};
      const parsed = JSON.parse(readFileSync(FEEDBACK_STATUS_FILE, "utf8")) as { items?: FeedbackStatusMap };
      if (!parsed || typeof parsed !== "object" || !parsed.items || typeof parsed.items !== "object") return {};
      const out: FeedbackStatusMap = {};
      for (const [id, entry] of Object.entries(parsed.items)) {
        if (!entry || typeof entry !== "object") continue;
        out[id] = {
          tested: Boolean(entry.tested),
          submitted: Boolean(entry.submitted),
          ...(typeof entry.playerName === "string" && entry.playerName ? { playerName: entry.playerName.slice(0, 64) } : {}),
          updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : new Date().toISOString(),
        };
      }
      return out;
    } catch {
      return {};
    }
  }

  const feedbackStatus: FeedbackStatusMap = loadFeedbackStatus();

  function saveFeedbackStatus(): void {
    try {
      mkdirSync(FEEDBACK_DATA_DIR, { recursive: true });
      const tmp = `${FEEDBACK_STATUS_FILE}.tmp-${process.pid}-${Date.now()}`;
      writeFileSync(tmp, JSON.stringify({ version: 1, items: feedbackStatus }, null, 2), "utf8");
      renameSync(tmp, FEEDBACK_STATUS_FILE);
    } catch (error) {
      console.warn("[feedback] failed to persist status", error);
    }
  }

  app.get("/api/feedback/status", (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, items: feedbackStatus });
  });

  const feedbackRateHits = new Map<string, number[]>();
  const FEEDBACK_WINDOW_MS = 5 * 60 * 1000;
  const FEEDBACK_MAX_PER_WINDOW = 30;

  function feedbackClientKey(request: Request): string {
    const fwd = request.headers["x-forwarded-for"];
    const first = typeof fwd === "string" ? fwd.split(",")[0]?.trim() : Array.isArray(fwd) ? fwd[0]?.trim() : "";
    return first || request.socket.remoteAddress || "unknown";
  }

  function allowFeedbackHit(ip: string, now: number): boolean {
    const prev = feedbackRateHits.get(ip) ?? [];
    const fresh = prev.filter((t) => now - t < FEEDBACK_WINDOW_MS);
    if (fresh.length >= FEEDBACK_MAX_PER_WINDOW) {
      feedbackRateHits.set(ip, fresh);
      return false;
    }
    fresh.push(now);
    feedbackRateHits.set(ip, fresh);
    if (feedbackRateHits.size > 500) {
      for (const [k, hits] of feedbackRateHits) {
        const kept = hits.filter((t) => now - t < FEEDBACK_WINDOW_MS);
        if (kept.length === 0) feedbackRateHits.delete(k);
        else feedbackRateHits.set(k, kept);
      }
    }
    return true;
  }

  /** Send feedback to the configured bot webhook. False when there is none or it did not take the message. */
  async function forwardFeedback(payload: Record<string, unknown>): Promise<boolean> {
    const webhookUrl = process.env.CITYLINE_FEEDBACK_WEBHOOK_URL?.trim();
    if (!webhookUrl) return false;
    const rawBody = JSON.stringify(payload);
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const secret = process.env.CITYLINE_FEEDBACK_WEBHOOK_SECRET?.trim();
    if (secret) {
      const ts = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
      headers["X-Cityline-Signature"] = `t=${ts},v1=${sig}`;
    }
    try {
      const res = await fetch(webhookUrl, { method: "POST", headers, body: rawBody, signal: AbortSignal.timeout(8000) });
      if (!res.ok) console.warn(`[feedback] webhook responded with HTTP ${res.status}`);
      return res.ok;
    } catch (error) {
      console.warn("[feedback] webhook forward failed", error);
      return false;
    }
  }

  attachPerfLog(app, { directory: FEEDBACK_DATA_DIR, allow: (request) => allowFeedbackHit(feedbackClientKey(request), Date.now()) });

  attachBugReports(app, {
    directory: FEEDBACK_DATA_DIR,
    allow: (request) => allowFeedbackHit(feedbackClientKey(request), Date.now()),
    forward: async (report) => {
      await forwardFeedback({
        featureId: `bug:${report.id}`,
        featureTitle: `Bug: ${report.text.split("\n")[0]!.slice(0, 120)}`,
        version: report.version ?? "",
        tested: false,
        note: [report.text, report.place && `Wo: ${report.place}`, report.severity && `Wichtigkeit: ${report.severity}`, report.category && `Kategorie: ${report.category}`, report.scene, report.snapshot && `Spielstand: /api/bugs/${report.id}/snapshot`].filter(Boolean).join("\n").slice(0, 2400),
        playerName: report.player,
        appVersion: report.version ?? "",
        sentAt: report.sentAt,
      });
    },
  });

  app.post("/api/feedback", async (request, response) => {
    const now = Date.now();
    if (!allowFeedbackHit(feedbackClientKey(request), now)) {
      response.status(429).json({ ok: false, reason: "rate_limited" });
      return;
    }
    const body = request.body as Record<string, unknown> | undefined;
    const featureId = typeof body?.featureId === "string" ? body.featureId.trim().slice(0, 80) : "";
    const featureTitle = typeof body?.featureTitle === "string" ? body.featureTitle.trim().slice(0, 140) : "";
    if (!featureId || !featureTitle) {
      response.status(400).json({ ok: false, reason: "bad_feedback" });
      return;
    }
    const payload = {
      featureId,
      featureTitle,
      version: typeof body?.version === "string" ? body.version.trim().slice(0, 32) : "",
      tested: Boolean(body?.tested),
      note: typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "",
      playerName: typeof body?.playerName === "string" ? body.playerName.trim().slice(0, 64) : "",
      appVersion: typeof body?.appVersion === "string" ? body.appVersion.trim().slice(0, 32) : "",
      sentAt: typeof body?.sentAt === "string" ? body.sentAt.trim().slice(0, 64) : new Date(now).toISOString(),
    };

    // 0.202: Synchronize submitted/tested checklist status across all players & devices.
    const isDone = payload.tested || payload.note.length > 0 || Boolean(body?.submitted);
    if (isDone) {
      feedbackStatus[featureId] = {
        tested: true,
        submitted: true,
        ...(payload.playerName ? { playerName: payload.playerName } : {}),
        updatedAt: payload.sentAt,
      };
      saveFeedbackStatus();
    } else if (body?.tested === false && !payload.note) {
      delete feedbackStatus[featureId];
      saveFeedbackStatus();
    }

    const forwarded = await forwardFeedback(payload);
    response.json({ ok: true, forwarded, status: feedbackStatus[featureId] ?? null });
  });
}
