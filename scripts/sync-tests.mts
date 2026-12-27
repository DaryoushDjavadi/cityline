/** Map changes instead of whole maps, and remembered power/water: must always equal the full calculation. npx tsx scripts/sync-tests.ts */
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyCellDiff, diffCells } from "../shared/src/cellDelta.ts";
import { createMoneytownCity } from "../shared/src/moneytown.ts";
import { buildMeta, refreshUtilities, stepSimulation } from "../shared/src/sim.ts";
import { createCity } from "../shared/src/city.ts";
import { packCells, ServiceKind, writeCity, Zone } from "../shared/src/types.ts";

let checks = 0;
function ok(label: string, condition: unknown, detail?: unknown): void {
  checks += 1;
  if (!condition) throw new Error(`FAIL ${label}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
}
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
let seed = 7;
const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;

// Remembered supply equals a fresh calculation after random building
const city = createMoneytownCity();
const land = [...city.terrain.keys()].filter((i) => city.terrain[i] === 0);
for (let round = 0; round < 40; round += 1) {
  const at = land[rnd(land.length)]!;
  const kind = rnd(6);
  if (kind === 0) city.services[at] = ServiceKind.Power;
  else if (kind === 1) city.lines[at] = city.pipes[at] = 16;
  else if (kind === 2) { city.zones[at] = Zone.Residential; city.levels[at] = 1 + rnd(3); }
  else if (kind === 3) city.roads[at] = 1;
  else if (kind === 4) city.budget[at] = 50 + rnd(100);
  if (round % 3 !== 2) refreshUtilities(city);
  city.utility.fill(0);
  refreshUtilities(city);
  const fresh = createCity(city.width, city.height);
  writeCity(fresh, packCells(city), buildMeta(city));
  refreshUtilities(fresh);
  ok("supply " + round, same(city.utility, fresh.utility));
}

// Differences rebuild the map exactly
let before = packCells(city);
const mirror = before.slice();
for (let i = 0; i < 25; i += 1) {
  stepSimulation(city);
  const after = packCells(city);
  const bytes = diffCells(before, after);
  ok("one step is a small difference", bytes !== null && bytes.length < 60_000, bytes?.length);
  ok("patch fits", applyCellDiff(mirror, bytes!));
  ok("map is identical", same(mirror, after));
  before = after;
}
ok("everything different = whole map", diffCells(new Uint8Array(9000), new Uint8Array(9000).fill(3)) === null);
ok("other size = whole map", diffCells(new Uint8Array(10), new Uint8Array(12)) === null);
ok("offset outside is refused", !applyCellDiff(new Uint8Array(4), new Uint8Array([9, 0, 0, 1])));

// Real server, one new and one old client: both end with the same map
const dir = mkdtempSync(path.join(tmpdir(), "cityline-sync-"));
process.env.DATA_DIR = dir;
process.env.CITYLINE_TICK_MS = "60";
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const http = createServer();
const server = new Server(http);
attachCityServer(server);
await new Promise<void>((done) => http.listen(0, done));
const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
type State = { cells?: Uint8Array; seq?: number; patch?: { seq: number; base: number; bytes: Uint8Array } };
const open = (patches: boolean, id: string) => {
  const socket = io(url, { transports: ["websocket"] });
  const seen = { full: 0, patches: 0, bytes: 0, maps: new Map<number, Uint8Array>(), cells: null as Uint8Array | null, seq: -1 };
  socket.on("connect", () => socket.emit("join", { room: "synctest", name: id, clientId: id, ...(patches ? { patches: true } : {}) }));
  socket.on("state", (s: State) => {
    if (s.cells) { seen.full += 1; seen.cells = new Uint8Array(s.cells); seen.seq = s.seq!; }
    else {
      seen.patches += 1; seen.bytes += s.patch!.bytes.length;
      ok("patch follows the last map", s.patch!.base === seen.seq);
      applyCellDiff(seen.cells!, new Uint8Array(s.patch!.bytes)); seen.seq = s.patch!.seq;
    }
    seen.maps.set(seen.seq, seen.cells!.slice());
  });
  return { socket, seen };
};
const fresh = open(true, "neu");
const old = open(false, "alt");
await new Promise((r) => setTimeout(r, 1500));
fresh.socket.emit("resync");
await new Promise((r) => setTimeout(r, 700));
fresh.socket.close();
old.socket.close();
ok("new client gets changes", fresh.seen.patches > 5, [fresh.seen.full, fresh.seen.patches]);
ok("whole map only at the start and after a gap", fresh.seen.full >= 2 && fresh.seen.full <= 4, fresh.seen.full);
ok("old tab always gets the whole map", old.seen.patches === 0 && old.seen.full > 5);
let compared = 0;
for (const [seq, map] of old.seen.maps) {
  const other = fresh.seen.maps.get(seq);
  if (!other) continue;
  compared += 1;
  ok("both see the same map " + seq, same(map, other));
}
ok("compared some", compared > 5, compared);
console.log(`sync-tests: ${checks} checks ok (${Math.round(fresh.seen.bytes / fresh.seen.patches)} bytes per change instead of ${old.seen.cells!.length})`);
rmSync(dir, { recursive: true, force: true });
process.exit(0);
