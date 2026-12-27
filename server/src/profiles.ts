/** 0.222: profiles and their cities on the server, so they are there on every device. See docs/PROFILE.md. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request, Response } from "express";
import { cleanCloudCode, type CloudCity, type CloudDoc } from "../../shared/src/cloudCode.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";
import { saveToCity, type CitySave } from "../../shared/src/save.ts";

const MAX_CITIES = 40;
const MAX_PROFILE_CHARS = 12_000;
const MAX_CITY_CHARS = 1_600_000;
/** New profiles per hour for the whole server: far more than ever needed, but no one can fill the storage. */
const MAX_NEW_PER_HOUR = 200;

export function attachProfiles(app: Express, dataDir: string): void {
  const dir = path.join(dataDir, "profiles");
  let created: number[] = [];

  // The code itself is never stored: a copy of the files would not let anybody in.
  const keyOf = (code: string): string => createHash("sha256").update(`cityline:${code}`).digest("hex").slice(0, 40);
  const docFile = (key: string): string => path.join(dir, `${key}.json`);
  const cityFile = (key: string, id: string): string => path.join(dir, `${key}.${id}.city.json`);

  const write = (file: string, text: string): void => {
    mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, text, "utf8");
    renameSync(tmp, file);
  };
  const read = (key: string): CloudDoc | null => {
    if (!existsSync(docFile(key))) return null;
    const doc = JSON.parse(readFileSync(docFile(key), "utf8")) as CloudDoc;
    return { profile: doc.profile ?? null, profileAt: Number(doc.profileAt) || 0, unlocked: Number(doc.unlocked) || 1, cities: doc.cities ?? {} };
  };
  const bad = (response: Response, status: number, reason: string, more: object = {}): void => {
    response.status(status).json({ ok: false, reason, ...more });
  };
  /** Runs `work` with the caller's profile; every error becomes an answer instead of a hanging request. */
  const route = (name: string, work: (body: Record<string, unknown>, key: string, response: Response) => void): void => {
    app.post(`/api/profile/${name}`, (request: Request, response: Response) => {
      response.setHeader("Cache-Control", "no-store");
      const body = (request.body ?? {}) as Record<string, unknown>;
      const code = cleanCloudCode(body.code);
      if (!code) return bad(response, 400, "bad_code");
      try {
        work(body, keyOf(code), response);
      } catch (error) {
        console.error("[profiles]", name, error);
        bad(response, 500, "storage");
      }
    });
  };

  route("sync", (body, key, response) => {
    let doc = read(key);
    let changed = false;
    if (!doc) {
      if (body.create !== true) return bad(response, 404, "missing");
      const now = Date.now();
      created = created.filter((at) => now - at < 3_600_000);
      if (created.length >= MAX_NEW_PER_HOUR) return bad(response, 429, "busy");
      created.push(now);
      doc = { profile: null, profileAt: 0, unlocked: 1, cities: {} };
      changed = true;
    }
    const profileAt = Number(body.profileAt) || 0;
    if (body.profile && typeof body.profile === "object" && !Array.isArray(body.profile) && (profileAt > doc.profileAt || !doc.profile)) {
      if (JSON.stringify(body.profile).length > MAX_PROFILE_CHARS) return bad(response, 413, "too_large");
      doc.profile = body.profile as Record<string, unknown>;
      // A clock that runs ahead must not lock out later changes
      doc.profileAt = Math.min(profileAt, Date.now());
      changed = true;
    }
    const unlocked = Math.min(99, Math.floor(Number(body.unlocked) || 1));
    if (unlocked > doc.unlocked) {
      doc.unlocked = unlocked;
      changed = true;
    }
    for (const raw of Array.isArray(body.gone) ? body.gone.slice(0, MAX_CITIES) : []) {
      const id = cleanRoom(raw);
      const city = id && Object.hasOwn(doc.cities, id) ? doc.cities[id] : undefined;
      if (!id || !city || city.gone) continue;
      city.gone = new Date().toISOString();
      rmSync(cityFile(key, id), { force: true });
      changed = true;
    }
    if (changed) write(docFile(key), JSON.stringify(doc));
    response.json({ ok: true, doc });
  });

  route("city/put", (body, key, response) => {
    const doc = read(key);
    if (!doc) return bad(response, 404, "missing");
    const save = body.save as CitySave | undefined;
    const id = cleanRoom(save?.id);
    const city = saveToCity(save);
    if (!id || !save || !city) return bad(response, 400, "bad_city");
    const known: CloudCity | undefined = Object.hasOwn(doc.cities, id) ? doc.cities[id] : undefined;
    // Another device saved in the meantime: the caller has to look at that version first.
    if (known && !known.gone && known.savedAt !== body.base) return bad(response, 409, "newer", { savedAt: known.savedAt });
    const alive = Object.values(doc.cities).filter((entry) => !entry.gone).length;
    if ((!known || known.gone) && alive >= MAX_CITIES) return bad(response, 409, "full");
    const auth = body.auth && typeof body.auth === "object" ? body.auth as { key?: unknown; rev?: unknown } : null;
    const text = JSON.stringify({
      save,
      ...(typeof auth?.key === "string" && typeof auth.rev === "string" ? { auth: { key: auth.key.slice(0, 128), rev: auth.rev.slice(0, 64) } } : {}),
    });
    if (text.length > MAX_CITY_CHARS) return bad(response, 413, "too_large");
    const population = Number(save.meta?.stats?.population) || 0;
    const savedAt = typeof save.savedAt === "string" ? save.savedAt.slice(0, 40) : new Date().toISOString();
    write(cityFile(key, id), text);
    doc.cities[id] = { name: String(save.name || id).slice(0, 48), savedAt, population };
    write(docFile(key), JSON.stringify(doc));
    response.json({ ok: true, savedAt });
  });

  route("city/get", (body, key, response) => {
    const id = cleanRoom(body.id);
    if (!id || !existsSync(cityFile(key, id))) return bad(response, 404, "missing");
    response.type("application/json").send(`{"ok":true,"city":${readFileSync(cityFile(key, id), "utf8")}}`);
  });
}
