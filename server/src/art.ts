/** Pictures painted by the players: one file per picture for all cities, and a short list for the studio of each city. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request } from "express";
import { ART_CHARS, ART_MAX, ART_SIZE, isArtId, isArtKind, type ArtEntry } from "../../shared/src/art.ts";
import { isLevelRoom } from "../../shared/src/levels.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";

const MAX_PER_HOUR = 240;
/** More pictures than this are not kept: the oldest go first. */
const KEPT = 1500;

interface Options {
  directory: string;
  /** Only cities that are there get a studio. */
  exists: (code: string) => boolean;
}

/** Returns what empties the studio of a city that was deleted. The pictures stay: players wear them elsewhere. */
export function attachArt(app: Express, { directory, exists }: Options): (code: string) => void {
  const folder = path.join(directory, "art");
  const all = path.join(folder, "all.list");
  const listFile = (code: string): string => path.join(folder, `${code}.city`);
  const picture = (id: string): string => path.join(folder, `${id}.png`);
  let fresh: number[] = [];

  const read = <T>(file: string): T[] => {
    try {
      const list = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as unknown : [];
      return Array.isArray(list) ? list as T[] : [];
    } catch (error) {
      console.error("[art]", file, error);
      return [];
    }
  };
  const codeOf = (request: Request): string | null => {
    const code = cleanRoom(String(request.params.code));
    return code && !isLevelRoom(code) ? code : null;
  };

  app.get("/api/art/:id", (request, response) => {
    const id = String(request.params.id);
    if (!isArtId(id) || !existsSync(picture(id))) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    response.setHeader("Content-Type", "image/png");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    response.send(readFileSync(picture(id)));
  });

  app.get("/api/arts/:code", (request, response) => {
    const code = codeOf(request);
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, arts: code ? read<ArtEntry>(listFile(code)) : [] });
  });

  app.post("/api/arts/:code", (request, response) => {
    const bad = (status: number, reason: string): void => { response.status(status).json({ ok: false, reason }); };
    const code = codeOf(request);
    if (!code || !exists(code)) return bad(404, "missing");
    const body = (request.body ?? {}) as { drop?: unknown; image?: unknown; kind?: unknown; by?: unknown };
    const arts = read<ArtEntry>(listFile(code));
    if (body.drop !== undefined) {
      const left = arts.filter((art) => art.id !== body.drop);
      if (left.length === arts.length) return bad(404, "missing");
      writeFileSync(listFile(code), JSON.stringify(left));
      response.json({ ok: true, arts: left });
      return;
    }
    const now = Date.now();
    fresh = fresh.filter((at) => now - at < 3_600_000);
    if (fresh.length >= MAX_PER_HOUR) return bad(429, "busy");
    const shot = typeof body.image === "string" && body.image.length <= ART_CHARS ? /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(body.image) : null;
    const data = shot ? Buffer.from(shot[1]!, "base64") : null;
    if (!isArtKind(body.kind) || !data || data.length < 60 || data.readUInt32BE(0) !== 0x89504e47 || data.readUInt32BE(12) !== 0x49484452) return bad(400, "bad_art");
    const [width, height] = ART_SIZE[body.kind];
    if (data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height) return bad(400, "bad_art");
    fresh.push(now);
    const id = createHash("sha256").update(data).digest("hex").slice(0, 12);
    mkdirSync(folder, { recursive: true });
    if (!existsSync(picture(id))) {
      writeFileSync(picture(id), data);
      const known = [...read<string>(all).filter((entry) => entry !== id), id];
      for (const old of known.splice(0, Math.max(0, known.length - KEPT))) rmSync(picture(old), { force: true });
      writeFileSync(all, JSON.stringify(known));
    }
    const by = typeof body.by === "string" ? body.by.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 24) : "";
    const list: ArtEntry[] = [{ id, kind: body.kind, by, at: new Date(now).toISOString() }, ...arts.filter((art) => art.id !== id)].slice(0, ART_MAX);
    writeFileSync(listFile(code), JSON.stringify(list));
    response.json({ ok: true, id, arts: list });
  });

  return (code) => rmSync(listFile(code), { force: true });
}
