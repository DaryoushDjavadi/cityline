import compression from "compression";
import express from "express";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { isLevelRoom } from "../../shared/src/levels.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";
import { saveToCity } from "../../shared/src/save.ts";
import { attachBugReports } from "./bugReports.ts";
import { storageInfo } from "./persist.ts";
import { attachCityServer } from "./rooms.ts";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CLIENT_DIST = path.join(REPO_ROOT, "client", "dist");
const PORT = Number(process.env.PORT ?? 8787);
const CLIENT_PORT = Number(process.env.CLIENT_PORT ?? 5173);
const app = express();
const httpServer = createServer(app);

app.use((request, response, next) => {
  response.setHeader("Access-Control-Allow-Origin", request.headers.origin ?? "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Owner-Key");
  if (request.method === "OPTIONS") {
    response.end();
    return;
  }
  next();
});

// gzip/deflate for JS, CSS, JSON and the GLB models (skipped for tiny bodies). Socket.IO traffic is handled by its own server.
app.use(
  compression({
    threshold: 1024,
    filter: (request, response) => {
      const type = String(response.getHeader("Content-Type") ?? "");
      if (/model\/gltf-binary|application\/octet-stream/.test(type)) return true;
      return compression.filter(request, response);
    },
  }),
);

app.use(express.json({ limit: "2mb" }));

// The 64×64 city snapshot is ~110 kB raw and goes out twice a second per player; deflate shrinks it to a few kB.
// Level 1 + no context takeover keeps CPU and per-socket memory low on the small Render instance.
const io = new Server(httpServer, {
  cors: { origin: true },
  perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 }, serverNoContextTakeover: true, clientNoContextTakeover: true },
});
const city = attachCityServer(io);

app.get("/health", (request, response) => {
  response.json({ ok: true, service: "cityline", path: request.path });
});

app.get("/api/rooms", (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json(city.listRooms());
});

app.get("/api/players", (_request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.json(city.listPlayers());
});

const REJECT_STATUS = { in_use: 409, stale: 409, forbidden: 403, bad_city: 400 } as const;

app.post("/api/cities", (request, response) => {
  const body = request.body as { name?: unknown; id?: unknown; ownerKey?: unknown; rev?: unknown; thumb?: unknown } | undefined;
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
  response.json({ ok: true, code });
});

// 0.200 / 0.202: Shared persistent test-checklist feedback status + optional signed webhook forwarding.
interface FeedbackStatusItem {
  tested: boolean;
  submitted: boolean;
  playerName?: string;
  updatedAt: string;
}
type FeedbackStatusMap = Record<string, FeedbackStatusItem>;

const FEEDBACK_DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(REPO_ROOT, "data", "rooms");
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

function feedbackClientKey(request: express.Request): string {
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

app.post("/api/feedback", express.json({ limit: "16kb" }), async (request, response) => {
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

app.get("/api/host", (_request, response) => {
  const urls: string[] = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.internal || entry.family !== "IPv4") continue;
      urls.push(`http://${entry.address}:${CLIENT_PORT}`);
    }
  }
  response.json({ urls });
});

if (existsSync(path.join(CLIENT_DIST, "index.html"))) {
  app.use(
    express.static(CLIENT_DIST, {
      index: "index.html",
      setHeaders: (response, filePath) => {
        const rel = path.relative(CLIENT_DIST, filePath).split(path.sep).join("/");
        if (rel.startsWith("assets/")) {
          // Vite content-hashes everything in /assets: safe to cache for a year.
          response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else if (rel.startsWith("models/")) {
          // Stable file names: cache a day, then revalidate cheaply via ETag.
          response.setHeader("Cache-Control", "public, max-age=86400");
        } else {
          response.setHeader("Cache-Control", "no-cache");
        }
      },
    }),
  );
  // SPA fallback: everything that is not an API route or a real file gets index.html.
  app.get("*", (request, response, next) => {
    if (request.path.startsWith("/api/") || request.path.startsWith("/socket.io/")) {
      next();
      return;
    }
    response.setHeader("Cache-Control", "no-cache");
    response.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
  console.log(`Cityline-Client wird aus ${CLIENT_DIST} ausgeliefert`);
}

httpServer.listen(PORT, "0.0.0.0", () => {
  const info = storageInfo();
  console.log(`Cityline-Server hört auf http://0.0.0.0:${PORT}`);
  console.log(`Speicherordner: ${info.directory} (${info.roomCount} Städte gefunden, DATA_DIR=${info.envConfigured ? "gesetzt" : "NICHT gesetzt"})`);
  if ((process.env.RENDER === "true" || process.env.NODE_ENV === "production") && !info.envConfigured) {
    console.warn("WARNUNG: DATA_DIR ist in Produktion nicht gesetzt! Städte liegen auf flüchtigem Speicher und gehen beim nächsten Deploy/Neustart verloren.");
  }
});

let shuttingDown = false;
for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const saved = city.saveAll();
    console.log(`Cityline-Server beendet (${sig}) — ${saved} offene Städte gespeichert.`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  });
}
