/**
 * 0.222: keeps the profile in play and its cities in step with the server. The device keeps its own copy (playing works
 * without a connection); a change on both sides never throws one away: the newer one stays, and a city that was built
 * apart without co-op is kept as a second city.
 */
import {
  MONEYTOWN_ID, allocateCityCode, cleanCloudCode, createMoneytownCity, deleteCitySlot, listAllCityIds, listCitySlots, loadCityAuth, loadCitySlot,
  cleanOpenKey, newCloudCode, wasCoopJoined, writeCityAuth, writeCitySlotResult, type CitySave, type CloudDoc, type KeyValueStore,
} from "../../../shared/src/index.ts";
import { MAX_PROFILES, listProfiles, loadProfileIndex, writeProfileIndex, type PlayerProfile } from "../ui/profiles.ts";
import { loadUnlockedLevel, unlockAfterWin } from "../ui/levelProgress.ts";

const PUT_EVERY_MS = 60_000;

interface CloudState {
  code: string;
  /** savedAt of the version both sides had last, per city. */
  base: Record<string, string>;
  /** Deleted here, not yet told to the server. */
  gone: string[];
  profileAt: number;
  /** The server knows this profile. */
  known?: boolean;
}

export type CloudStatus = "ok" | "busy" | "offline" | "full";
type Reply<T> = ({ ok: true } & T) | { ok: false; reason: string; savedAt?: string };

export interface CloudHooks {
  /** Something arrived from the server: repaint the lobby. */
  changed: () => void;
  status: (status: CloudStatus, profileId: string) => void;
  /** The city on screen right now must not be replaced underneath the player. */
  inUse: () => string | null;
  /** The city is on the server for everybody anyway: no need for a copy on this device until it is played. */
  shared: (id: string) => boolean;
  post: (path: string, body: unknown) => Promise<unknown>;
}

export class CloudProfile {
  private queue: Promise<unknown> = Promise.resolve();
  private lastPut = new Map<string, number>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private virgin: number | null = null;

  constructor(private readonly storage: KeyValueStore, private readonly hooks: CloudHooks) {}

  /** The personal code of a profile; made here on first use. */
  code(profileId: string): string {
    return this.state(profileId).code;
  }

  /** The player changed name or look: this version wins over older ones. */
  touchProfile(profileId: string): void {
    this.patch(profileId, (state) => { state.profileAt = Date.now(); });
    void this.sync(profileId);
  }

  cityDeleted(profileId: string, id: string): void {
    this.patch(profileId, (state) => {
      if (state.base[id] !== undefined && !state.gone.includes(id)) state.gone.push(id);
      delete state.base[id];
    });
    void this.sync(profileId);
  }

  /** Called after every save of a city; sends it at most once a minute (`now`: when leaving it). */
  citySaved(profileId: string, id: string, now = false): void {
    const key = `${profileId}/${id}`;
    const wait = now ? 0 : Math.max(0, (this.lastPut.get(key) ?? -Infinity) + PUT_EVERY_MS - Date.now());
    if (this.timers.has(key) && !now) return;
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(() => {
      this.timers.delete(key);
      void this.enqueue(async () => {
        if (!this.state(profileId).known) return this.run(profileId);
        await this.put(profileId, id);
      });
    }, wait));
  }

  sync(profileId: string): Promise<boolean> {
    return this.enqueue(() => this.run(profileId));
  }

  /** Bring a profile from another device here. Returns it, or what went wrong. */
  async adopt(raw: string): Promise<PlayerProfile | "bad_code" | "missing" | "full" | "offline"> {
    const code = cleanCloudCode(raw) ?? cleanOpenKey(raw);
    if (!code) return "bad_code";
    const here = listProfiles(this.storage).find((profile) => this.peek(profile.id)?.code === code);
    if (here) return here;
    const reply = await this.post<{ doc: CloudDoc }>("sync", { code });
    if (!reply) return "offline";
    if (!reply.ok) return reply.reason === "missing" || reply.reason === "bad_code" ? "missing" : "offline";
    const wanted = reply.doc.profile as unknown as PlayerProfile | null;
    if (!wanted) return "missing";
    const index = loadProfileIndex(this.storage);
    const known = index.profiles.some((profile) => profile.id === wanted.id);
    if (!known && index.profiles.length >= MAX_PROFILES) return "full";
    writeProfileIndex(this.storage, { ...index, profiles: [...index.profiles.filter((profile) => profile.id !== wanted.id), wanted], active: wanted.id });
    // The index drops entries it cannot read
    const profile = listProfiles(this.storage).find((entry) => entry.id === wanted.id);
    if (!profile) return "missing";
    this.write(profile.id, { code, base: {}, gone: [], profileAt: reply.doc.profileAt, known: true });
    return profile;
  }

  /** The player's own money, see wallet.ts. */
  wallet(profileId: string, body: { device: string; ops: unknown[] }): Promise<unknown> {
    return this.enqueue(() => this.post("wallet", { code: this.state(profileId).code, ...body }));
  }

  /** "I am playing here right now", for the friends. */
  seen(profileId: string, city: string): void {
    void this.post("seen", { code: this.state(profileId).code, city });
  }

  /** Races and duels of a city, see shared/src/race.ts. */
  race(profileId: string, body: Record<string, unknown>): Promise<unknown> {
    return this.enqueue(() => this.post("race", { ...body, code: this.state(profileId).code }));
  }

  /** Made on this device (then it knows the code), not taken from the open list. */
  isOwn(profileId: string): boolean {
    return cleanCloudCode(this.state(profileId).code) !== null;
  }

  /** Takes the profile out of the list for everybody. Nothing is deleted on the server. */
  async hide(profileId: string): Promise<void> {
    if (this.isOwn(profileId)) await this.post("hide", { code: this.state(profileId).code });
  }

  // ---------------------------------------------------------------- one round

  private async run(profileId: string): Promise<boolean> {
    const profile = listProfiles(this.storage).find((entry) => entry.id === profileId);
    if (!profile) return false;
    this.hooks.status("busy", profileId);
    const state = this.state(profileId);
    const gone = [...state.gone];
    const reply = await this.post<{ doc: CloudDoc }>("sync", {
      code: state.code, create: true, profile, profileAt: state.profileAt, unlocked: loadUnlockedLevel(profileId), gone,
    });
    if (!reply?.ok) {
      this.hooks.status("offline", profileId);
      return false;
    }
    const doc = reply.doc;
    this.patch(profileId, (now) => {
      now.known = true;
      now.gone = now.gone.filter((id) => !gone.includes(id));
    });
    let changed = this.takeProfile(profileId, doc);
    let fine = true;
    let full = false;

    // Newest first: if the device runs out of space, the city played last is there.
    const theirs = Object.entries(doc.cities).sort((a, b) => b[1].savedAt.localeCompare(a[1].savedAt));
    for (const [id, city] of theirs) {
      const now = this.state(profileId);
      if (now.gone.includes(id) || this.hooks.inUse() === id) continue;
      const mine = loadCitySlot(id, this.storage);
      if (!mine && !city.gone && this.hooks.shared(id)) continue;
      const base = now.base[id];
      if (city.gone) {
        // Deleted on another device. Only if nothing was built here since.
        if (mine && base !== undefined && mine.savedAt === base) {
          deleteCitySlot(id, this.storage, profileId);
          changed = true;
        }
        this.patch(profileId, (next) => { delete next.base[id]; });
        continue;
      }
      if (city.savedAt === base && mine) continue;
      if (mine && mine.savedAt === city.savedAt) {
        this.patch(profileId, (next) => { next.base[id] = city.savedAt; });
        continue;
      }
      const got = await this.fetchCity(profileId, id, mine);
      if (got === "taken") changed = true;
      else if (got === "full") full = true;
      else if (got === "failed") fine = false;
    }
    for (const slot of listCitySlots(this.storage, profileId)) {
      if (slot.savedAt === this.state(profileId).base[slot.id]) continue;
      const sent = await this.put(profileId, slot.id);
      if (sent === "failed") fine = false;
    }
    if (changed) this.hooks.changed();
    this.hooks.status(full ? "full" : fine ? "ok" : "offline", profileId);
    return fine;
  }

  private takeProfile(profileId: string, doc: CloudDoc): boolean {
    let changed = false;
    const state = this.state(profileId);
    if (doc.profile && doc.profileAt > state.profileAt) {
      const index = loadProfileIndex(this.storage);
      const next = index.profiles.map((entry) => (entry.id === profileId ? { ...entry, ...(doc.profile as Partial<PlayerProfile>), id: profileId } : entry));
      changed = JSON.stringify(next) !== JSON.stringify(index.profiles);
      if (changed) writeProfileIndex(this.storage, { ...index, profiles: next });
      this.patch(profileId, (now) => { now.profileAt = doc.profileAt; });
    }
    if (doc.unlocked > loadUnlockedLevel(profileId)) {
      unlockAfterWin(doc.unlocked - 1, profileId);
      changed = true;
    }
    return changed;
  }

  /** Get the server's version of a city; `mine` is the local one, possibly built on since. */
  private async fetchCity(profileId: string, id: string, mine: CitySave | null): Promise<"taken" | "kept" | "full" | "failed"> {
    const reply = await this.post<{ city: { save: CitySave; auth?: { key: string; rev: string } } }>("city/get", { code: this.state(profileId).code, id });
    if (!reply?.ok) return "failed";
    const { save, auth } = reply.city;
    const base = this.state(profileId).base[id];
    const builtHere = mine !== null && mine.savedAt !== base && !this.untouched(id, mine);
    if (mine && builtHere) {
      const sameIsland = JSON.stringify(mine.gen ?? null) === JSON.stringify(save.gen ?? null);
      if (sameIsland && wasCoopJoined(id, this.storage)) {
        // Both are snapshots of the same co-op room: the later one contains the other.
        if (mine.savedAt > save.savedAt) {
          this.patch(profileId, (next) => { next.base[id] = save.savedAt; });
          return "kept";
        }
      } else {
        const taken = [...listAllCityIds(this.storage, listProfiles(this.storage).map((entry) => entry.id)), id];
        const second = allocateCityCode(id, taken);
        const label = `${mine.name || id} (dieses Gerät)`.slice(0, 48);
        if (!second || writeCitySlotResult(second, { ...mine, id: second, name: label }, this.storage, profileId) !== "ok") return "full";
      }
    }
    // The replaced version goes into the city's rolling backup (writeCitySlotResult)
    if (writeCitySlotResult(id, { ...save, id }, this.storage, profileId, { force: true }) !== "ok") return "full";
    if (auth) writeCityAuth(id, auth, this.storage);
    this.patch(profileId, (next) => { next.base[id] = save.savedAt; });
    return "taken";
  }

  private async put(profileId: string, id: string): Promise<"ok" | "skip" | "failed"> {
    const save = loadCitySlot(id, this.storage);
    const state = this.state(profileId);
    if (!save || save.savedAt === state.base[id] || this.untouched(id, save)) return "skip";
    this.lastPut.set(`${profileId}/${id}`, Date.now());
    const reply = await this.post<{ savedAt: string }>("city/put", { code: state.code, save: { ...save, id }, auth: loadCityAuth(id, this.storage), base: state.base[id] });
    if (reply?.ok) {
      this.patch(profileId, (next) => { if (!next.gone.includes(id)) next.base[id] = reply.savedAt; });
      this.hooks.status("ok", profileId);
      return "ok";
    }
    if (reply?.reason === "newer" && this.hooks.inUse() !== id) {
      const got = await this.fetchCity(profileId, id, save);
      if (got === "taken") this.hooks.changed();
      if (got === "kept") return this.put(profileId, id);
      return got === "failed" || got === "full" ? "failed" : "ok";
    }
    if (reply?.reason !== "newer") this.hooks.status("offline", profileId);
    return "failed";
  }

  /** Moneytown lies ready for everyone; before the first visit it is not worth sending around. */
  private untouched(id: string, save: CitySave): boolean {
    if (id !== MONEYTOWN_ID) return false;
    this.virgin ??= createMoneytownCity().tick;
    return (Number(save.meta?.tick) || 0) <= this.virgin;
  }

  // ---------------------------------------------------------------- plumbing

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async post<T>(route: string, body: unknown): Promise<Reply<T> | null> {
    try {
      return (await this.hooks.post(`/api/profile/${route}`, body)) as Reply<T>;
    } catch {
      return null;
    }
  }

  private key(profileId: string): string {
    return `cityline-cloud:${profileId}`;
  }

  private peek(profileId: string): CloudState | null {
    try {
      const raw = JSON.parse(this.storage.getItem(this.key(profileId)) ?? "null") as CloudState | null;
      if (!raw || !(cleanCloudCode(raw.code) ?? cleanOpenKey(raw.code))) return null;
      return { code: raw.code, base: raw.base ?? {}, gone: Array.isArray(raw.gone) ? raw.gone : [], profileAt: Number(raw.profileAt) || 0, known: raw.known === true };
    } catch {
      return null;
    }
  }

  private state(profileId: string): CloudState {
    const known = this.peek(profileId);
    if (known) return known;
    const fresh: CloudState = { code: newCloudCode(), base: {}, gone: [], profileAt: Date.now() };
    this.write(profileId, fresh);
    return fresh;
  }

  private write(profileId: string, state: CloudState): void {
    this.storage.setItem(this.key(profileId), JSON.stringify(state));
  }

  private patch(profileId: string, change: (state: CloudState) => void): void {
    const state = this.state(profileId);
    change(state);
    try {
      this.write(profileId, state);
    } catch {
      /* storage full: the next round compares again */
    }
  }
}
