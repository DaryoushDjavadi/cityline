/** The photo album of each city: a short list and one file per picture. */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request } from "express";
import { isLevelRoom } from "../../shared/src/levels.ts";
import { ALBUM_MAX, ALBUM_PHOTO_CHARS, type AlbumPhoto } from "../../shared/src/places.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";

const MAX_PER_HOUR = 120;

interface Options {
  directory: string;
  /** Only cities that are there get an album. */
  exists: (code: string) => boolean;
}

/** Returns what empties the album of a city that was deleted. */
export function attachAlbum(app: Express, { directory, exists }: Options): (code: string) => void {
  const folder = path.join(directory, "album");
  const listFile = (code: string): string => path.join(folder, `${code}.list`);
  const photoFile = (code: string, id: string): string => path.join(folder, `${code}.${id}.jpg`);
  let fresh: number[] = [];

  const read = (code: string): AlbumPhoto[] => {
    try {
      const list = existsSync(listFile(code)) ? JSON.parse(readFileSync(listFile(code), "utf8")) as unknown : [];
      return Array.isArray(list) ? list as AlbumPhoto[] : [];
    } catch (error) {
      console.error("[album]", code, error);
      return [];
    }
  };
  const codeOf = (request: Request): string | null => {
    const code = cleanRoom(String(request.params.code));
    return code && !isLevelRoom(code) ? code : null;
  };
  const line = (value: unknown, most: number): string => (typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, most) : "");

  app.get("/api/album/:code", (request, response) => {
    const code = codeOf(request);
    response.setHeader("Cache-Control", "no-store");
    response.json({ ok: true, photos: code ? read(code) : [] });
  });

  app.get("/api/album/:code/:id", (request, response) => {
    const code = codeOf(request);
    const id = String(request.params.id);
    if (!code || !/^[0-9a-f]{12}$/.test(id) || !existsSync(photoFile(code, id))) {
      response.status(404).json({ ok: false, reason: "missing" });
      return;
    }
    response.setHeader("Content-Type", "image/jpeg");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    response.send(readFileSync(photoFile(code, id)));
  });

  app.post("/api/album/:code", (request, response) => {
    const bad = (status: number, reason: string): void => { response.status(status).json({ ok: false, reason }); };
    const code = codeOf(request);
    if (!code || !exists(code)) return bad(404, "missing");
    const body = (request.body ?? {}) as { drop?: unknown; image?: unknown; text?: unknown; by?: unknown };
    const photos = read(code);
    if (typeof body.drop === "string") {
      if (!photos.some((photo) => photo.id === body.drop)) return bad(404, "missing");
      rmSync(photoFile(code, body.drop), { force: true });
      const left = photos.filter((photo) => photo.id !== body.drop);
      writeFileSync(listFile(code), JSON.stringify(left));
      response.json({ ok: true, photos: left });
      return;
    }
    const now = Date.now();
    fresh = fresh.filter((at) => now - at < 3_600_000);
    if (fresh.length >= MAX_PER_HOUR) return bad(429, "busy");
    if (photos.length >= ALBUM_MAX) return bad(409, "full");
    const shot = typeof body.image === "string" && body.image.length <= ALBUM_PHOTO_CHARS ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(body.image) : null;
    const data = shot ? Buffer.from(shot[1]!, "base64") : null;
    if (!data || data.length < 200 || data[0] !== 0xff || data[1] !== 0xd8) return bad(400, "bad_photo");
    fresh.push(now);
    const id = randomBytes(6).toString("hex");
    mkdirSync(folder, { recursive: true });
    writeFileSync(photoFile(code, id), data);
    const list = [{ id, text: line(body.text, 60), by: line(body.by, 24), at: new Date(now).toISOString() }, ...photos];
    writeFileSync(listFile(code), JSON.stringify(list));
    response.json({ ok: true, photos: list });
  });

  return (code) => {
    if (!existsSync(listFile(code))) return;
    for (const { id } of read(code)) rmSync(photoFile(code, id), { force: true });
    rmSync(listFile(code), { force: true });
  };
}
