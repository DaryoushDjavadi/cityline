/**
 * Profiles on every device (0.222): two devices, one real HTTP server, no browser.
 *   npx tsx scripts/profile-cloud-tests.mts
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import {
  OPEN_PROFILES, type OpenProfile, GRID_SIZE, MemoryStore, applyCommand, cellIndex, cityToSave, cleanCloudCode, createCity, deleteCitySlot, ensureMoneytownSlot, listCitySlots,
  loadCityAuth, loadCitySlot, markCoopJoined, newCloudCode, showCloudCode, stepSimulation, writeCityAuth, writeCitySlotResult, type CityState,
} from "../shared/src/index.ts";
import { attachProfiles } from "../server/src/profiles.ts";
import { CloudProfile } from "../client/src/game/cloudProfile.ts";
import { createProfile, listProfiles, updateProfileAvatar } from "../client/src/ui/profiles.ts";
import { loadUnlockedLevel, unlockAfterWin } from "../client/src/ui/levelProgress.ts";
import { defaultAvatarForSeed } from "../client/src/ui/avatarConfig.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}

const dir = mkdtempSync(path.join(tmpdir(), "cityline-profile-"));
const app = express();
app.use(express.json({ limit: "2mb" }));
attachProfiles(app, dir);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const call = async (route: string, body: unknown) => {
  const response = await fetch(base + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

class Device {
  readonly store = new MemoryStore();
  online = true;
  playing: string | null = null;
  rooms: string[] = [];
  requests: string[] = [];
  status = "";
  readonly cloud = new CloudProfile(this.store, {
    changed: () => undefined,
    status: (status) => { this.status = status; },
    inUse: () => this.playing,
    shared: (id) => this.rooms.includes(id),
    post: async (route, body) => {
      if (!this.online) throw new Error("offline");
      this.requests.push(route);
      return (await call(route, body)).body;
    },
  });
  /** The campaign level lives in the global localStorage. */
  on<T>(work: () => T): T {
    (globalThis as { localStorage?: unknown }).localStorage = this.store;
    return work();
  }
  sync(id: string): Promise<boolean> { return this.on(() => this.cloud.sync(id)); }
  save(id: string, city: CityState, profile: string, name = id): void {
    clock += 1000;
    const save = { ...cityToSave(city, name, id), savedAt: new Date(clock).toISOString() };
    ok(writeCitySlotResult(id, save, this.store, profile) === "ok", `save ${id}`);
  }
}
let clock = Date.parse("2026-01-01T10:00:00Z");
function island(seed: number, roads: number): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.funds = 900_000;
  city.wood = 900;
  applyCommand(city, { type: "road", cells: Array.from({ length: roads }, (_, k) => cellIndex(city, 40 + (k % 40), 60 + Math.floor(k / 40))) });
  stepSimulation(city);
  return city;
}
const roadsIn = (device: Device, id: string) => {
  const save = loadCitySlot(id, device.store);
  return save ? Number(save.meta.revision) : -1;
};

try {
  // Codes
  const code = newCloudCode();
  ok(cleanCloudCode(code) === code && cleanCloudCode(` ${showCloudCode(code).toLowerCase()} `) === code, "a code survives typing it with dashes and small letters");
  ok(cleanCloudCode("ABCD") === null && cleanCloudCode(null) === null && cleanCloudCode("ABCD-EFGH-IL01") === null, "no code");
  ok(new Set(Array.from({ length: 500 }, () => newCloudCode())).size === 500, "codes differ");

  // Device A: profile, look, level, two cities; Moneytown untouched
  const a = new Device();
  const me = createProfile(a.store, "Kim", defaultAvatarForSeed("Kim"))!;
  a.on(() => unlockAfterWin(3, me.id));
  ensureMoneytownSlot(a.store, me.id);
  a.save("seeblick", island(11, 40), me.id, "Seeblick");
  a.save("waldheim", island(12, 60), me.id, "Waldheim");
  writeCityAuth("seeblick", { key: "geheim", rev: "7" }, a.store);
  ok(await a.sync(me.id), "first sync");
  ok(a.status === "ok", "status ok");
  const files = readdirSync(path.join(dir, "profiles"));
  ok(files.length === 3 && !files.some((file) => file.includes("moneytown")), `profile + 2 cities on the server, no untouched Moneytown (${files.length})`);
  const mine = a.cloud.code(me.id);
  ok(!files.some((file) => file.includes(mine)) && !files.some((file) => readFileSync(path.join(dir, "profiles", file), "utf8").includes(mine)), "the code itself is stored nowhere");
  a.requests = [];
  await a.sync(me.id);
  ok(a.requests.join() === "/api/profile/sync", "nothing new: one small request");

  // Device B: gets everything
  const b = new Device();
  ok(await b.cloud.adopt("falsch") === "bad_code" && await b.cloud.adopt(newCloudCode()) === "missing", "wrong codes are said so");
  const there = await b.on(() => b.cloud.adopt(showCloudCode(mine).toLowerCase()));
  ok(typeof there !== "string" && there.id === me.id && there.name === "Kim", "profile arrives");
  ensureMoneytownSlot(b.store, me.id);
  ok(await b.sync(me.id), "B syncs");
  ok(listCitySlots(b.store, me.id).map((slot) => slot.name).sort().join() === "Moneytown,Seeblick,Waldheim", "both cities are there");
  ok(loadCitySlot("seeblick", b.store)!.cells === loadCitySlot("seeblick", a.store)!.cells, "the same city");
  ok(loadCityAuth("seeblick", b.store)?.key === "geheim", "still the owner of the co-op city");
  ok(b.on(() => loadUnlockedLevel(me.id)) === 4, "campaign level");

  // B builds on, A gets it
  b.save("seeblick", island(11, 90), me.id, "Seeblick");
  await b.sync(me.id);
  await a.sync(me.id);
  ok(loadCitySlot("seeblick", a.store)!.cells === loadCitySlot("seeblick", b.store)!.cells, "A has what B built");

  // Never replaced while it is being played
  b.save("seeblick", island(11, 100), me.id, "Seeblick");
  await b.sync(me.id);
  a.playing = "seeblick";
  const before = loadCitySlot("seeblick", a.store)!.savedAt;
  await a.sync(me.id);
  ok(loadCitySlot("seeblick", a.store)!.savedAt === before, "the city on screen stays");
  a.playing = null;
  await a.sync(me.id);

  // Both built apart: nothing gets lost
  a.save("waldheim", island(12, 120), me.id, "Waldheim");
  b.save("waldheim", island(12, 160), me.id, "Waldheim");
  const cellsA = loadCitySlot("waldheim", a.store)!.cells;
  const cellsB = loadCitySlot("waldheim", b.store)!.cells;
  await b.sync(me.id);
  await a.sync(me.id);
  await b.sync(me.id);
  for (const device of [a, b]) {
    const all = listCitySlots(device.store, me.id).map((slot) => loadCitySlot(slot.id, device.store)!.cells);
    ok(all.includes(cellsA) && all.includes(cellsB), "both versions exist on both devices");
  }
  ok(listCitySlots(a.store, me.id).length === 4, `one extra city, not more (${listCitySlots(a.store, me.id).map((s) => s.name)})`);

  // Co-op city: both are snapshots of one room, the later one counts and there is no second city
  for (const device of [a, b]) markCoopJoined("seeblick", device.store);
  a.save("seeblick", island(11, 130), me.id, "Seeblick");
  b.save("seeblick", island(11, 170), me.id, "Seeblick");
  await b.sync(me.id);
  await a.sync(me.id);
  await b.sync(me.id);
  ok(roadsIn(a, "seeblick") === roadsIn(b, "seeblick") && loadCitySlot("seeblick", a.store)!.cells === loadCitySlot("seeblick", b.store)!.cells, "co-op city: later version on both");
  a.save("seeblick", island(11, 180), me.id, "Seeblick");
  await a.sync(me.id);
  b.save("seeblick", island(11, 200), me.id, "Seeblick");
  await b.sync(me.id);
  await a.sync(me.id);
  ok(loadCitySlot("seeblick", a.store)!.cells === loadCitySlot("seeblick", b.store)!.cells && listCitySlots(a.store, me.id).length === 4, "also when the later one is on this device");

  // Offline: goes on, catches up later
  a.online = false;
  a.save("seeblick", island(11, 240), me.id, "Seeblick");
  ok(!(await a.sync(me.id)) && a.status === "offline", "offline is said so");
  a.online = true;
  await a.sync(me.id);
  await b.sync(me.id);
  ok(loadCitySlot("seeblick", b.store)!.cells === loadCitySlot("seeblick", a.store)!.cells, "caught up after being offline");

  // Deleting: everywhere, but not what was built on since
  deleteCitySlot("seeblick", a.store, me.id);
  a.on(() => a.cloud.cityDeleted(me.id, "seeblick"));
  await a.sync(me.id);
  await b.sync(me.id);
  ok(!loadCitySlot("seeblick", b.store) && !loadCitySlot("seeblick", a.store), "deleted on both");
  deleteCitySlot("waldheim", a.store, me.id);
  a.on(() => a.cloud.cityDeleted(me.id, "waldheim"));
  b.save("waldheim", island(12, 300), me.id, "Waldheim");
  await a.sync(me.id);
  await b.sync(me.id);
  ok(loadCitySlot("waldheim", b.store), "built on since: stays");
  await a.sync(me.id);
  ok(loadCitySlot("waldheim", a.store), "and comes back");

  // New look travels, the other way round too
  await new Promise((resolve) => setTimeout(resolve, 5));
  updateProfileAvatar(b.store, me.id, defaultAvatarForSeed("ganz anders"));
  b.on(() => b.cloud.touchProfile(me.id));
  await b.sync(me.id);
  await a.sync(me.id);
  ok(JSON.stringify(listProfiles(a.store)[0]) === JSON.stringify(listProfiles(b.store)[0]), "same look on both");

  // A device without room for more
  const small = new Device();
  (small as { store: MemoryStore }).store = new MemoryStore(150_000);
  const tight = new CloudProfile(small.store, { changed: () => undefined, status: (s) => { small.status = s; }, inUse: () => null, shared: () => false, post: async (route, body) => (await call(route, body)).body });
  ok(typeof (await small.on(() => tight.adopt(mine))) !== "string", "profile fits");
  await small.on(() => tight.sync(me.id));
  ok(["full", "ok"].includes(small.status), `full storage is said so (${small.status})`);
  await a.sync(me.id);
  ok(loadCitySlot("waldheim", a.store), "and deletes nothing elsewhere");

  // The server looks at what it gets
  ok((await call("/api/profile/sync", { code: "x" })).status === 400, "bad code");
  ok((await call("/api/profile/city/put", { code: mine, save: { id: "x", cells: "kaputt" } })).status === 400, "broken city refused");
  ok((await call("/api/profile/city/put", { code: mine, save: loadCitySlot("waldheim", a.store), base: "alt" })).status === 409, "older base refused");
  ok((await call("/api/profile/city/get", { code: mine, id: "../../etc" })).status === 404, "no way out of the folder");
  ok((await call("/api/profile/city/get", { code: mine, id: "__proto__" })).status === 404, "no odd names");
  ok((await call("/api/profile/city/get", { code: newCloudCode(), id: "waldheim" })).status === 404, "other codes see nothing");

  // Open for everybody: the list, playing without a code, and taking a profile out of it
  const open = async () => (await (await fetch(`${base}/api/profiles`)).json()) as OpenProfile[];
  ok(OPEN_PROFILES, "open during early development");
  const entry = (await open()).find((row) => row.profile.name === "Kim")!;
  ok(entry && entry.cities === 2 && entry.unlocked === 4 && /^[0-9a-f]{40}$/.test(entry.key), `Kim is in the list (${JSON.stringify({ ...entry, profile: 0 })})`);
  ok(!JSON.stringify(await open()).includes(mine), "the list does not give away the code");
  const guest = new Device();
  guest.rooms = ["waldheim"];
  const asKim = await guest.on(() => guest.cloud.adopt(entry.key));
  ok(typeof asKim !== "string" && asKim.id === me.id && !guest.on(() => guest.cloud.isOwn(me.id)) && a.on(() => a.cloud.isOwn(me.id)), "anyone can play it, only A owns it");
  await guest.sync(me.id);
  ok(!loadCitySlot("waldheim", guest.store) && listCitySlots(guest.store, me.id).length === 1, "a city that is on the server anyway takes no space here");
  ok(!("auth" in ((await call("/api/profile/city/get", { code: entry.key, id: "waldheim" })).body.city as object)), "the owner key of a city stays private");
  guest.save("neuland", island(13, 50), me.id, "Neuland");
  await guest.sync(me.id);
  await a.sync(me.id);
  ok(loadCitySlot("neuland", a.store), "what the guest builds for Kim is there for A");
  ok((await call("/api/profile/hide", { code: entry.key })).status === 403, "a guest cannot take it out of the list");
  ok((await call("/api/profile/sync", { code: "f".repeat(40), create: true })).status === 404, "no profile without a code");
  const seen = async () => (await (await fetch(`${base}/api/seen`)).json()) as { name: string; seen: { at: number; city: string } | null }[];
  ok(((await seen())[0]?.seen?.at ?? 0) > 0, "who never told when they played is dated by their newest city");
  ok((await call("/api/profile/seen", { code: mine, city: "  Wald   heim " })).status === 200, "played just now");
  ok(Date.now() - ((await seen())[0]?.seen?.at ?? 0) < 5000 && (await seen())[0]?.seen?.city === "Wald heim", "the friends see when and where");
  ok((await call("/api/profile/seen", { code: newCloudCode(), city: "x" })).status === 404, "only for profiles that exist");
  await a.on(() => a.cloud.hide(me.id));
  ok((await open()).length === 0 && (await call("/api/profile/city/get", { code: mine, id: "waldheim" })).status === 200, "out of the list, nothing deleted");

  console.log(`profile-cloud-tests: ${checks} checks ok`);
} finally {
  server.close();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(0);
