/** "Rückgängig" in the Erlebnispark: the server gives the whole price back, once, and only for one's own last build. npx tsx scripts/park-undo-tests.mts */
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyCommand, cellIndex, createCity, ensureProgress, FLAT_INFO, GRID_SIZE, parkIndex, ServiceKind, stepZoo, Zone, type ZooState } from "../shared/src/index.ts";

const dir = mkdtempSync(path.join(tmpdir(), "cityline-undo-"));
process.env.DATA_DIR = dir;
// No simulation step in between: money only moves through commands
process.env.CITYLINE_TICK_MS = "600000";
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const { saveCity } = await import("../server/src/persist.ts");

const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 23, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 } as never);
city.terrain.fill(0);
city.funds = 200_000;
ensureProgress(city);
applyCommand(city, { type: "road", cells: Array.from({ length: 16 }, (_, x) => cellIndex(city, x + 2, 10)) });
for (let x = 2; x < 14; x += 1) {
  city.zones[cellIndex(city, x, 12)] = Zone.Residential;
  city.levels[cellIndex(city, x, 12)] = 2;
}
const gate = applyCommand(city, { type: "service", index: cellIndex(city, 16, 12), kind: ServiceKind.Tierpark });
assert.ok(gate.ok, gate.reason);
city.tick += 1;
stepZoo(city);
saveCity("undotest", city, "Undotest");

const http = createServer();
attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
type Meta = { funds: number; progress?: { zoo?: ZooState } };
const join = async (name: string) => {
  const socket = io(url, { transports: ["websocket"] });
  let meta: Meta | null = null;
  socket.on("state", (state: { meta: Meta }) => { meta = state.meta; });
  socket.on("connect", () => socket.emit("join", { room: "undotest", name, clientId: name }));
  for (let i = 0; i < 100 && !meta; i += 1) {
    await new Promise((r) => setTimeout(r, 50));
    if (i === 20 && !meta) socket.emit("resync");
  }
  const send = async (zoo: object, undo = false) => {
    const id = String(Math.random());
    // The answer to this very command, then the state that follows it
    const seen = new Promise((done) => {
      const answer = (result: { id: string }) => {
        if (result.id !== id) return;
        socket.off("commandResult", answer);
        socket.once("state", done);
      };
      socket.on("commandResult", answer);
    });
    socket.emit("command", { id, command: { type: "zoo", zoo }, ...(undo ? { undo: true } : {}) });
    await seen;
    return meta!;
  };
  return { socket, send, meta: () => meta! };
};
const anna = await join("Anna");
const ben = await join("Ben");
const start = anna.meta().funds;
const park = () => anna.meta().progress!.zoo!;
const clean = park().park!.tiles;
const trees = [parkIndex(8, 8), parkIndex(9, 8), parkIndex(10, 8)];

assert.ok((await anna.send({ op: "pbuild", kind: "tree", cells: trees })).funds < start, "trees cost money");
await anna.send({ op: "pclear", cells: trees }, true);
assert.equal(anna.meta().funds, start, "undo gives everything back");
assert.equal(park().park!.tiles, clean);
await anna.send({ op: "pclear", cells: trees }, true);
assert.equal(anna.meta().funds, start, "only once");

const flat = parkIndex(12, 12);
await anna.send({ op: "fplace", kind: "carousel", tile: flat });
assert.equal(park().flats!.length, 1);
await anna.send({ op: "pclear", cells: [flat] }, true);
assert.equal(anna.meta().funds, start, "a ride as well, not just the half");
assert.equal(park().flats!.length, 0);

await anna.send({ op: "fplace", kind: "carousel", tile: flat });
const built = anna.meta().funds;
await ben.send({ op: "pclear", cells: [flat] }, true);
assert.equal(ben.meta().funds, built + Math.round(FLAT_INFO.carousel.cost / 2), "somebody else's ride: the usual half");
// Lanterns stand by themselves: taken away, put back, and forgotten where something else is built
const lamps = [parkIndex(5, 5), parkIndex(6, 5)];
await anna.send({ op: "plamp", cells: lamps });
assert.deepEqual(park().park!.bare, lamps);
for (let i = 0; i < 40 && !ben.meta().progress?.zoo?.park?.bare; i += 1) await new Promise((next) => setTimeout(next, 25));
assert.deepEqual(ben.meta().progress!.zoo!.park!.bare, lamps, "the friend sees it too");
await anna.send({ op: "plamp", cells: [lamps[0]!], on: true });
assert.deepEqual(park().park!.bare, [lamps[1]]);
await anna.send({ op: "pbuild", kind: "tree", cells: [lamps[1]!] });
assert.equal(park().park!.bare, undefined);
console.log("park-undo-tests: ok");
rmSync(dir, { recursive: true, force: true });
process.exit(0);
