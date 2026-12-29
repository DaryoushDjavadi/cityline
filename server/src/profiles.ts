/** 0.222: profiles and their cities on the server, so they are there on every device. See docs/PROFILE.md. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Express, Request, Response } from "express";
import { isReadyMade } from "../../shared/src/showTowns.ts";
import { OPEN_PROFILES, cleanCloudCode, cleanOpenKey, type CloudCity, type CloudDoc, type LastPlayed, type OpenProfile } from "../../shared/src/cloudCode.ts";
import { applyWallet, cleanWallet, cleanWalletOps, type Wallet } from "../../shared/src/wallet.ts";
import { raceRequest } from "./races.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";
import { saveToCity, type CitySave } from "../../shared/src/save.ts";

const MAX_CITIES = 40;
const MAX_PROFILE_CHARS = 12_000;
const MAX_CITY_CHARS = 1_600_000;
/** New profiles per hour for the whole server: far more than ever needed, but no one can fill the storage. */
const MAX_NEW_PER_HOUR = 200;

export function attachProfiles(app: Express, dataDir: string, giveToCity: (code: string, euros: number) => boolean = () => false): (city: string) => void {
  const dir = path.join(dataDir, "profiles");
  let created: number[] = [];

  // The code itself is never stored: a copy of the files would not let anybody in.
  const keyOf = (code: string): string => createHash("sha256").update(`cityline:${code}`).digest("hex").slice(0, 40);
  const docFile = (key: string): string => path.join(dir, `${key}.json`);
  const cityFile = (key: string, id: string): string => path.join(dir, `${key}.${id}.city.json`);

  const walletFile = (key: string): string => path.join(dir, `${key}.geld.json`);

  /** When and where this player was in the game last. */
  const seenFile = (key: string): string => path.join(dir, `${key}.da.json`);
  const readSeen = (key: string, doc: CloudDoc): LastPlayed["seen"] => {
    try {
      const { at, city } = JSON.parse(readFileSync(seenFile(key), "utf8")) as { at?: unknown; city?: unknown };
      if (typeof at === "number" && at > 0) return { at, city: typeof city === "string" ? city : "" };
    } catch {
      // never told us: the newest own city says about as much
    }
    let best: LastPlayed["seen"] = null;
    for (const [code, city] of Object.entries(doc.cities)) {
      const at = Date.parse(city.savedAt) || 0;
      if (!city.gone && !isReadyMade(code) && at > (best?.at ?? 0)) best = { at, city: city.name };
    }
    return best;
  };

  const raceFile = (city: string): string => path.join(dataDir, "races", `${city}.json`);
  const readWallet = (key: string): Wallet => cleanWallet(existsSync(walletFile(key)) ? JSON.parse(readFileSync(walletFile(key), "utf8")) : null);

  const write = (file: string, text: string): void => {
    mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, text, "utf8");
    renameSync(tmp, file);
  };
  const read = (key: string): CloudDoc | null => {
    if (!existsSync(docFile(key))) return null;
    const doc = JSON.parse(readFileSync(docFile(key), "utf8")) as CloudDoc;
    return { profile: doc.profile ?? null, profileAt: Number(doc.profileAt) || 0, unlocked: Number(doc.unlocked) || 1, cities: doc.cities ?? {}, ...(doc.hidden ? { hidden: true } : {}) };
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
      const key = code ? keyOf(code) : cleanOpenKey(body.code);
      if (!key) return bad(response, 400, "bad_code");
      try {
        work(body, key, response);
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
      if (body.create !== true || !cleanCloudCode(body.code)) return bad(response, 404, "missing");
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
    doc.cities[id] = { name: String(save.name || id).slice(0, 48), savedAt, population, funds: Number(save.meta?.funds) || 0 };
    write(docFile(key), JSON.stringify(doc));
    response.json({ ok: true, savedAt });
  });

  route("city/get", (body, key, response) => {
    const id = cleanRoom(body.id);
    if (!id || !existsSync(cityFile(key, id))) return bad(response, 404, "missing");
    const text = readFileSync(cityFile(key, id), "utf8");
    if (cleanCloudCode(body.code)) {
      response.type("application/json").send(`{"ok":true,"city":${text}}`);
      return;
    }
    // Through the open list: the city, but not the key that proves who owns it
    const { save } = JSON.parse(text) as { save: CitySave };
    response.json({ ok: true, city: { save } });
  });

  route("hide", (body, key, response) => {
    const doc = read(key);
    if (!doc) return bad(response, 404, "missing");
    // Only the device that made the profile knows its code
    if (!cleanCloudCode(body.code)) return bad(response, 403, "forbidden");
    doc.hidden = true;
    write(docFile(key), JSON.stringify(doc));
    response.json({ ok: true });
  });

  /** Sent every other minute while somebody plays. */
  route("seen", (body, key, response) => {
    if (!existsSync(docFile(key))) return bad(response, 404, "missing");
    const city = typeof body.city === "string" ? body.city.replace(/\s+/g, " ").trim().slice(0, 48) : "";
    write(seenFile(key), JSON.stringify({ at: Date.now(), city }));
    response.json({ ok: true });
  });

  app.get("/api/seen", (_request: Request, response: Response) => {
    response.setHeader("Cache-Control", "no-store");
    const list: LastPlayed[] = [];
    for (const file of OPEN_PROFILES && existsSync(dir) ? readdirSync(dir).map(String) : []) {
      if (!/^[0-9a-f]{40}\.json$/.test(file)) continue;
      const key = file.slice(0, 40);
      try {
        const doc = read(key);
        const { id, name, color } = doc?.profile ?? {};
        if (!doc || doc.hidden || typeof name !== "string" || typeof id !== "string") continue;
        list.push({ id: id.slice(0, 64), name: name.slice(0, 24), color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : "#2f9c9c", seen: readSeen(key, doc) });
      } catch (error) {
        console.error("[profiles] seen", file, error);
      }
    }
    list.sort((a, b) => (b.seen?.at ?? 0) - (a.seen?.at ?? 0));
    response.json(list.slice(0, 60));
  });

  /** The player's own money: the device sends what happened, the server decides what it was worth. */
  route("wallet", (body, key, response) => {
    if (!existsSync(docFile(key))) return bad(response, 404, "missing");
    const device = typeof body.device === "string" && /^[a-z0-9]{4,16}$/.test(body.device) ? body.device : null;
    if (!device) return bad(response, 400, "bad_device");
    const wallet = readWallet(key);
    const ops = cleanWalletOps(body.ops);
    for (const op of ops) applyWallet(wallet, op, device, Date.now(), (code, euros) => giveToCity(cleanRoom(code) ?? "", euros));
    if (ops.length > 0) write(walletFile(key), JSON.stringify(wallet));
    response.json({ ok: true, wallet });
  });

  /** Races of a city, with stakes from the wallets. */
  route("race", (body, key, response) => {
    const doc = existsSync(docFile(key)) ? read(key) : null;
    if (!doc) return bad(response, 404, "missing");
    const city = cleanRoom(body.city);
    if (!city) return bad(response, 400, "bad_city");
    const file = raceFile(city);
    const name = typeof doc.profile?.name === "string" && doc.profile.name.trim() ? doc.profile.name.trim().slice(0, 24) : "Spieler";
    response.json(raceRequest({
      read: () => (existsSync(file) ? readFileSync(file, "utf8") : null),
      write: (_city, text) => {
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(`${file}.tmp`, text, "utf8");
        renameSync(`${file}.tmp`, file);
      },
      take: (who, amount) => {
        const wallet = readWallet(who);
        if (wallet.coins < amount) return false;
        wallet.coins -= amount;
        write(walletFile(who), JSON.stringify(wallet));
        return true;
      },
      pay: (who, amount) => {
        const wallet = readWallet(who);
        wallet.coins += amount;
        write(walletFile(who), JSON.stringify(wallet));
      },
    }, city, key, name, body, Date.now()));
  });

  app.get("/api/profiles", (_request: Request, response: Response) => {
    response.setHeader("Cache-Control", "no-store");
    const list: (OpenProfile & { at: number })[] = [];
    const files = OPEN_PROFILES && existsSync(dir) ? readdirSync(dir).map(String).filter((file) => /^[0-9a-f]{40}\.json$/.test(file)) : [];
    for (const file of files) {
      const key = file.slice(0, 40);
      try {
        const doc = read(key);
        if (!doc?.profile || doc.hidden) continue;
        // Ready-made towns would lift every new profile to a high level
        const cities = Object.entries(doc.cities).filter(([code, city]) => !city.gone && !isReadyMade(code)).map(([, city]) => city);
        const biggest = cities.reduce<CloudCity | null>((best, city) => (city.population > (best?.population ?? 0) ? city : best), null);
        list.push({
          key,
          profile: doc.profile,
          unlocked: doc.unlocked,
          cities: cities.length,
          population: cities.reduce((sum, city) => sum + city.population, 0),
          funds: cities.reduce((sum, city) => sum + (city.funds ?? 0), 0),
          biggest: biggest?.name ?? null,
          at: Math.max(doc.profileAt, ...cities.map((city) => Date.parse(city.savedAt) || 0)),
        });
      } catch (error) {
        console.error("[profiles] list", file, error);
      }
    }
    list.sort((a, b) => b.at - a.at);
    response.json(list.slice(0, 60).map(({ at: _at, ...entry }) => entry));
  });

  // The city is gone: its races as well. Open stakes stay in the file and go back when anybody asks again.
  return (city) => {
    const file = raceFile(city);
    try {
      if (!existsSync(file)) return;
      const book = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
      writeFileSync(file, JSON.stringify({ ...book, races: [], ghosts: {}, marks: {} }), "utf8");
    } catch (error) {
      console.error("[races]", city, error);
    }
  };
}
