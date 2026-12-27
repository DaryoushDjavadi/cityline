import compression from "compression";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { networkInterfaces } from "node:os";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { storageInfo } from "./persist.ts";
import { attachCityServer } from "./rooms.ts";
import { attachRoutes } from "./routes.ts";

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

attachRoutes(app, city);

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
