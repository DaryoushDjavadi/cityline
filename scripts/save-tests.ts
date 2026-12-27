/**
 * "Stadt nie leer" tests: local save guard, backups, quota, atomic write, and the server
 * (restart, empty room join, seeding). Fast, no browser.
 *   npx tsx scripts/save-tests.ts
 */
import { mkdtempSync, existsSync, readdirSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { Server } from "socket.io";
import { io as connect } from "socket.io-client";
import {
  MemoryStore,
  applyCommand,
  asUint8Array,
  cellIndex,
  cityBackups,
  citySubstance,
  cityToSave,
  createCity,
  listCitySlots,
  loadCitySlot,
  restoreCityBackup,
  rleDecode,
  rleEncode,
  saveSubstance,
  slotKey,
  writeCitySlotResult,
  writeCity,
  deleteCitySlot,
  dropEmptyShells,
  backupKey,
  bytesToBase64,
  base64ToBytes,
  saveToCity,
  ensureMoneytownSlot,
  EMPTY_SUBSTANCE,
  BACKUP_COUNT,
  type CitySave,
  type CityState,
} from "../shared/src/index.ts";

const dataDir = mkdtempSync(path.join(tmpdir(), "cityline-save-"));
process.env.DATA_DIR = dataDir;
process.env.CITYLINE_TICK_MS = "20";

let checks = 0;
function ok(label: string, condition: unknown, detail?: unknown): void {
  checks += 1;
  if (!condition) throw new Error(`FAIL ${label}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}

function builtCity(roads: number, tick = 500, revision = 10): CityState {
  const city = createCity();
  city.terrain.fill(0);
  city.funds = 10_000_000;
  const cells: number[] = [];
  for (let i = 0; i < roads; i += 1) cells.push(cellIndex(city, 4 + (i % 48), 4 + Math.floor(i / 48) * 2));
  if (roads > 0 && !applyCommand(city, { type: "road", cells }).ok) throw new Error("road setup");
  city.tick = tick;
  city.revision = revision;
  return city;
}

function save(city: CityState, id: string, thumb?: string): CitySave {
  return cityToSave(city, id, id, thumb);
}

function clientTests(): void {
  // RLE round trip
  const sample = Uint8Array.from([0, 0, 0, 5, 5, 9, ...new Array(300).fill(7), 1]);
  ok("rle round trip", rleDecode(rleEncode(sample)).join() === sample.join());

  const full = builtCity(120);
  ok("built city has substance", citySubstance(full) >= 120);
  ok("empty city has none", citySubstance(createCity()) === 0);

  // 1. empty (even with a higher tick) never replaces a built city
  const store = new MemoryStore();
  ok("first write", writeCitySlotResult("alpha", save(full, "alpha"), store, "p-1") === "ok");
  const empty = createCity();
  empty.tick = 99_999;
  empty.revision = 99_999;
  ok("empty over built refused", writeCitySlotResult("alpha", save(empty, "alpha"), store, "p-1") === "shrink");
  ok("slot untouched", saveSubstance(loadCitySlot("alpha", store)) >= 120);
  // much smaller refused, slightly smaller allowed
  ok("shrink to 30% refused", writeCitySlotResult("alpha", save(builtCity(30), "alpha"), store, "p-1") === "shrink");
  ok("shrink to 80% allowed", writeCitySlotResult("alpha", save(builtCity(100, 600, 11), "alpha"), store, "p-1") === "ok");
  // older revision, not bigger
  ok("older revision refused", writeCitySlotResult("alpha", save(builtCity(100, 700, 3), "alpha"), store, "p-1") === "older");
  ok("older but bigger allowed", writeCitySlotResult("alpha", save(builtCity(130, 700, 3), "alpha"), store, "p-1") === "ok");
  // other id refused
  ok("foreign id refused", writeCitySlotResult("beta", { ...save(full, "alpha") }, store, "p-1") === "invalid");

  // 2. backups: rotation, cap, best kept, no thumbs
  const rot = new MemoryStore();
  const big = builtCity(200, 100, 1);
  writeCitySlotResult("rot", save(big, "rot", "data:image/jpeg;base64,AAAA"), rot, "p-1");
  for (let n = 0; n < 6; n += 1) {
    const city = builtCity(150 + n, 200 + n, 2 + n);
    writeCitySlotResult("rot", save(city, "rot"), rot, "p-1");
  }
  const infoNow = cityBackups("rot", rot);
  ok("at most N backups", infoNow.length >= 1 && infoNow.length <= BACKUP_COUNT, infoNow.length);
  ok("backup has no thumb", !(rot.getItem("cityline-backup:rot") ?? "").includes("data:image"));
  // force many snapshots with shrinks to fill rotation
  const shrinky = new MemoryStore();
  let size = 300;
  writeCitySlotResult("shr", save(builtCity(size, 1, 1), "shr"), shrinky, "p-1");
  for (let n = 0; n < 6; n += 1) {
    size = Math.floor(size * 0.7);
    ok(`shrink step ${n} (<50% per step is allowed only in small steps)`, writeCitySlotResult("shr", save(builtCity(size, 2 + n, 2 + n), "shr"), shrinky, "p-1") === "ok");
  }
  const snaps = cityBackups("shr", shrinky);
  ok("N snapshots after shrinks", snaps.length === BACKUP_COUNT, snaps);
  ok("biggest snapshot survives", Math.max(...snaps.map((entry) => entry.substance)) >= 280, snaps);

  // 3. wiped slot (old bug) → restore offered / restored
  const wipe = new MemoryStore();
  writeCitySlotResult("wip", save(builtCity(160), "wip"), wipe, "p-1");
  writeCitySlotResult("wip", save(builtCity(150, 600, 20), "wip"), wipe, "p-1"); // snapshot of 160
  // simulate the old guard-less write straight to storage
  wipe.setItem(slotKey("wip"), JSON.stringify(save(createCity(), "wip")));
  const rows = listCitySlots(wipe, "p-1");
  ok("card is listed with restore offer", rows.some((row) => row.id === "wip" && row.backup), rows);
  const restored = restoreCityBackup("wip", wipe, "p-1");
  ok("restore works", restored !== null && saveSubstance(loadCitySlot("wip", wipe)) >= 150);
  ok("no restore offer afterwards", !listCitySlots(wipe, "p-1").some((row) => row.backup));

  // 4. unreadable main → falls back to tmp / backup, never "missing"
  const broken = new MemoryStore();
  writeCitySlotResult("brk", save(builtCity(100), "brk"), broken, "p-1");
  writeCitySlotResult("brk", save(builtCity(100, 800, 30), "brk"), broken, "p-1");
  broken.setItem(slotKey("brk"), "{\"version\":1,\"truncat");
  ok("garbled main falls back to backup", saveSubstance(loadCitySlot("brk", broken)) >= 100);
  ok("garbled main is kept aside on next write", writeCitySlotResult("brk", save(builtCity(100, 900, 31), "brk"), broken, "p-1") === "ok" && broken.getItem("cityline-corrupt:brk") !== null);
  const half = new MemoryStore();
  writeCitySlotResult("hlf", save(builtCity(90), "hlf"), half, "p-1");
  half.setItem(`${slotKey("hlf")}:tmp`, half.getItem(slotKey("hlf")) ?? "");
  half.removeItem(slotKey("hlf"));
  ok("interrupted swap recovers from :tmp", saveSubstance(loadCitySlot("hlf", half)) >= 90);

  // 5. unknown / future version is not treated as "no city"
  const future = new MemoryStore();
  future.setItem(slotKey("fut"), JSON.stringify({ version: 2, cells: "x" }));
  writeCitySlotResult("fut", save(builtCity(40), "fut"), future, "p-1");
  ok("future-version raw is stashed", (future.getItem("cityline-corrupt:fut") ?? "").includes("\"version\":2"));

  // 6. lost library index → slots re-adopted
  const lost = new MemoryStore();
  writeCitySlotResult("one", save(builtCity(50), "one"), lost, "p-1");
  writeCitySlotResult("two", save(builtCity(60), "two"), lost, "p-1");
  lost.setItem("cityline-library:p-1", "{not json");
  const ids = listCitySlots(lost, "p-1").map((row) => row.id).sort();
  ok("orphan slots come back", ids.join() === "one,two", ids);
  // writing one city with a broken index must not hide the others
  lost.setItem("cityline-library:p-1", "garbage");
  writeCitySlotResult("one", save(builtCity(55, 900, 50), "one"), lost, "p-1");
  ok("others still listed after index repair", listCitySlots(lost, "p-1").length === 2);

  // 7. quota: failure keeps old save; thumb and old backups go first
  const probe = JSON.stringify(save(builtCity(100), "qta")).length;
  const tight = new MemoryStore(Math.floor(probe * 2.6));
  ok("quota: first write", writeCitySlotResult("qta", save(builtCity(100, 1, 1), "qta", `data:image/jpeg;base64,${"A".repeat(40_000)}`), tight, "p-1") === "ok");
  const before = tight.getItem(slotKey("qta"));
  const second = save(builtCity(110, 2, 2), "qta", `data:image/jpeg;base64,${"B".repeat(40_000)}`);
  const result = writeCitySlotResult("qta", second, tight, "p-1");
  ok("quota: write succeeds by dropping thumb/backups", result === "ok", result);
  ok("quota: slot is the new city", saveSubstance(loadCitySlot("qta", tight)) >= 110);
  const hopeless = new MemoryStore(1000);
  hopeless.setItem("x", "y");
  const old = save(builtCity(100), "zed");
  const direct = new MemoryStore();
  direct.setItem(slotKey("zed"), JSON.stringify(old));
  const failing = {
    getItem: (key: string) => direct.getItem(key),
    removeItem: (key: string) => direct.removeItem(key),
    setItem: (key: string, value: string) => {
      if (key === slotKey("zed")) throw new Error("QuotaExceededError");
      direct.setItem(key, value);
    },
  };
  const failed = writeCitySlotResult("zed", save(builtCity(120, 900, 99), "zed"), failing, "p-1");
  ok("quota: hard failure reported", failed === "quota", failed);
  ok("quota: old city intact after failed swap", saveSubstance(loadCitySlot("zed", direct)) >= 100 && direct.getItem(`${slotKey("zed")}:tmp`) === null);
  ok("before unchanged", before !== null);

  // 8. old saves (no revision, no id, no gen) keep loading
  const legacy = JSON.parse(JSON.stringify(save(builtCity(40), "old"))) as Record<string, unknown>;
  delete legacy.id;
  delete (legacy.meta as Record<string, unknown>).revision;
  const oldStore = new MemoryStore();
  oldStore.setItem(slotKey("old"), JSON.stringify(legacy));
  ok("legacy save loads", saveSubstance(loadCitySlot("old", oldStore)) >= 40);
  ok("legacy save can be written over by a bigger one", writeCitySlotResult("old", save(builtCity(60, 900, 5), "old"), oldStore, "p-1") === "ok");

  // 9. delete removes backups
  deleteCitySlot("wip", wipe, "p-1");
  ok("delete clears backups", wipe.getItem("cityline-backup:wip") === null && loadCitySlot("wip", wipe) === null);
}

interface Welcome { room: string; substance?: number; seedable?: boolean }
function join(base: string, room: string, name: string): Promise<{ socket: ReturnType<typeof connect>; welcome: Welcome; city: CityState }> {
  return new Promise((resolve, reject) => {
    const socket = connect(base, { transports: ["websocket"], forceNew: true });
    const timer = setTimeout(() => reject(new Error(`join timeout ${room}`)), 5000);
    let welcome: Welcome | null = null;
    socket.on("welcome", (payload: Welcome) => { welcome = payload; });
    socket.on("state", (state: { meta: Parameters<typeof writeCity>[2]; cells: ArrayBuffer | Uint8Array }) => {
      if (!welcome) return;
      clearTimeout(timer);
      const city = createCity();
      const cells = asUint8Array(state.cells);
      if (!cells) throw new Error("no cells");
      writeCity(city, cells, state.meta);
      resolve({ socket, welcome, city });
    });
    socket.on("connect", () => socket.emit("join", { room, name, clientId: `${name}-client-00` }));
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function nextState(socket: ReturnType<typeof connect>, until: (roads: number) => boolean): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("no seeded state")), 4000);
    socket.on("state", (state: { cells: ArrayBuffer | Uint8Array; meta: Parameters<typeof writeCity>[2] }) => {
      const city = createCity();
      const cells = asUint8Array(state.cells);
      if (!cells) return;
      writeCity(city, cells, state.meta);
      const roads = citySubstance(city);
      if (until(roads)) {
        clearTimeout(timer);
        resolve(roads);
      }
    });
  });
}

/** 0.215.2: snapshots of the old 64×64 map must never come back as an empty island. */
function oldMapTests(): void {
  const COUNT = 64 * 64;
  const cells = new Uint8Array(COUNT * 12 + COUNT * 16);
  for (let i = 0; i < 260; i += 1) cells[(8 * 64 + i) * 12] = 1;
  const now = cityToSave(builtCity(0, 900, 40), "zootown", "zootown");
  const entry = { at: 1, savedAt: now.savedAt, name: "zootown", id: "zootown", sub: 260, population: 3960, tick: 900, revision: 40, meta: now.meta, rle: rleEncode(cells) };
  const oldSave = { ...now, version: 1, gridSize: undefined, cells: bytesToBase64(cells) };

  ok("64×64 cells under the new version are refused", saveToCity({ ...oldSave, version: now.version }) === null);

  // Untouched old snapshot next to a real city of the same name
  const a = new MemoryStore();
  writeCitySlotResult("zootown", save(builtCity(90), "zootown"), a, "p");
  a.setItem(backupKey("zootown"), JSON.stringify({ v: 1, items: [entry] }));
  ok("old-map snapshot is not offered", listCitySlots(a, "p")[0]?.backup === undefined);
  ok("old-map snapshot is not restored", restoreCityBackup("zootown", a, "p") === null);
  ok("the current city stays as it was", saveSubstance(loadCitySlot("zootown", a)) === 90);

  // The empty shell the old button left behind
  const b = new MemoryStore();
  writeCitySlotResult("zootown", save(builtCity(0, 950, 41), "zootown"), b, "p");
  writeCitySlotResult("neu", save(builtCity(0, 3, 1), "neu"), b, "p");
  writeCitySlotResult("echt", save(builtCity(80), "echt"), b, "p");
  b.setItem(backupKey("zootown"), JSON.stringify({ v: 1, items: [entry] }));
  b.setItem(backupKey("neu"), JSON.stringify({ v: 1, items: [{ ...entry, id: "neu" }] }));
  ok("only the empty shell goes", JSON.stringify(dropEmptyShells(b)) === JSON.stringify(["zootown"]));
  ok("fresh and built cities stay", listCitySlots(b, "p").map((row) => row.id).sort().join() === "echt,neu", listCitySlots(b, "p").map((row) => row.id));
  ok("the old snapshot itself is kept", cityBackups("zootown", b).length === 1);
  ok("shells are cleared once only", dropEmptyShells(b).length === 0);

  // A slot of another format leaves the list, its text stays
  const c = new MemoryStore();
  c.setItem(slotKey("alt"), JSON.stringify(oldSave));
  ensureMoneytownSlot(c, "p");
  ok("old slot is not listed", !listCitySlots(c, "p").some((row) => row.id === "alt"));
  ok("old slot is kept, not deleted", c.getItem("cityline-corrupt:alt") === JSON.stringify(oldSave));

  // Today's snapshots still work, with and without the new grid mark
  for (const mark of [true, false]) {
    const d = new MemoryStore();
    writeCitySlotResult("stadt", save(builtCity(120), "stadt"), d, "p");
    writeCitySlotResult("stadt", save(builtCity(0, 600, 20), "stadt"), d, "p", { force: true });
    if (!mark) {
      const raw = JSON.parse(d.getItem(backupKey("stadt"))!) as { items: { grid?: number }[] };
      for (const item of raw.items) delete item.grid;
      d.setItem(backupKey("stadt"), JSON.stringify(raw));
    }
    ok("current snapshot is offered", listCitySlots(d, "p").find((row) => row.id === "stadt")?.backup !== undefined, mark);
    ok("current snapshot comes back in full", saveSubstance(restoreCityBackup("stadt", d, "p")) === 120, mark);
    ok("and is what gets loaded", saveSubstance(loadCitySlot("stadt", d)) === 120 && base64ToBytes(loadCitySlot("stadt", d)!.cells).length > 0);
  }
}

async function serverTests(): Promise<void> {
  const { attachCityServer } = await import("../server/src/rooms.ts");
  const start = async () => {
    const http = createServer();
    const sio = new Server(http, { cors: { origin: true } });
    const api = attachCityServer(sio);
    await new Promise<void>((resolve) => http.listen(0, resolve));
    const port = (http.address() as { port: number }).port;
    return { api, base: `http://127.0.0.1:${port}`, stop: async () => { sio.close(); http.closeAllConnections?.(); } };
  };
  const files = () => readdirSync(dataDir).filter((name) => name.endsWith(".json"));
  const mine = save(builtCity(150, 3000, 40), "wiese");

  // A. joining an unknown room must not write a city file, and offers seeding
  let server = await start();
  const guest = await join(server.base, "wiese", "tester");
  ok("unknown room is empty + seedable", guest.welcome.seedable === true && citySubstance(guest.city) === 0, guest.welcome);
  await wait(500); // ~25 ticks: several save intervals
  ok("pristine room is never written", !files().includes("wiese.json"), files());
  ok("pristine idle room not listed after leaving", (guest.socket.disconnect(), await wait(100), !server.api.listRooms().some((row) => row.code === "wiese")));

  // B. seeding from the local save fills the room and persists it
  const seeder = await join(server.base, "wiese", "tester");
  const seeded = nextState(seeder.socket, (n) => n >= 150);
  const { thumb: _thumb, ...noThumb } = mine;
  seeder.socket.emit("seed", { save: noThumb });
  ok("seed delivers the city", (await seeded) >= 150);
  await wait(100);
  ok("seeded room is saved", files().includes("wiese.json"));
  // C. a seeded (non-empty) room refuses another seed
  const refused = new Promise<{ ok: boolean; reason?: string }>((resolve) => seeder.socket.once("seedResult", resolve));
  seeder.socket.emit("seed", { save: save(builtCity(10), "wiese") });
  const refusal = await refused;
  ok("non-empty room refuses seed", refusal.ok === false && refusal.reason === "not_empty", refusal);
  seeder.socket.disconnect();
  await wait(100);

  // D. restart on an ephemeral disk: files are gone, a returning client re-seeds
  await server.stop();
  for (const name of readdirSync(dataDir)) rmSync(path.join(dataDir, name), { recursive: true, force: true });
  server = await start();
  const back = await join(server.base, "wiese", "tester");
  ok("after restart the room is empty and seedable", back.welcome.seedable === true && citySubstance(back.city) === 0);
  const reseeded = nextState(back.socket, (n) => n >= 150);
  back.socket.emit("seed", { save: noThumb });
  ok("re-seed after restart restores the city", (await reseeded) >= 150);
  back.socket.disconnect();
  await wait(100);

  // E. HTTP-side upload may claim an EMPTY server city (no owner key), but never a built one
  const emptyCity = createCity();
  const created = server.api.importCity("leer", emptyCity, "leer");
  ok("empty city created", created.ok === true);
  const claim = server.api.importCity("leer", builtCity(80), "leer");
  ok("owner-less empty room can be claimed with a real city", claim.ok === true, claim);
  const steal = server.api.importCity("leer", createCity(), "leer");
  ok("empty upload can not replace a built room", steal.ok === false, steal);
  const idle = await join(server.base, "idle-room", "tester");
  idle.socket.disconnect();
  await wait(100);
  const claimIdle = server.api.importCity("idle-room", builtCity(70), "idle-room");
  ok("idle pristine room can be claimed", claimIdle.ok === true, claimIdle);

  // F. corrupt main file falls back to the backup and is never overwritten by an empty map
  const main = path.join(dataDir, "leer.json");
  ok("main exists", existsSync(main));
  const content = readFileSync(main, "utf8");
  writeFileSync(`${main}.bak1`, content);
  writeFileSync(main, content.slice(0, 200));
  const recovered = await join(server.base, "leer", "tester");
  ok("corrupt main loads from backup", citySubstance(recovered.city) >= 80, citySubstance(recovered.city));
  recovered.socket.disconnect();
  await server.stop();
  // G. only a truncated file, no backup: room is empty/seedable but the broken file is kept aside
  rmSync(`${main}.bak1`, { force: true });
  writeFileSync(main, content.slice(0, 200));
  server = await start();
  const orphan = await join(server.base, "leer", "tester");
  ok("unreadable file → seedable empty room", orphan.welcome.seedable === true);
  await wait(300);
  ok("unreadable file is kept aside, not overwritten", readdirSync(dataDir).some((name) => name.startsWith("leer.json.corrupt-")), readdirSync(dataDir));
  orphan.socket.disconnect();
  await server.stop();
}

async function main(): Promise<void> {
  clientTests();
  oldMapTests();
  await serverTests();
  rmSync(dataDir, { recursive: true, force: true });
  console.log(`save-tests: ${checks} checks ok (min substance ${EMPTY_SUBSTANCE})`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
