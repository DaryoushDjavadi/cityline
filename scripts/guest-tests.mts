/** Visiting by boat: a guest looks around, may not build or change anything, asks, and builds once somebody allowed it. npx tsx scripts/guest-tests.mts */
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { cellIndex, createCity, GRID_SIZE, guestMay, type PublicPlayer } from "../shared/src/index.ts";

const dir = mkdtempSync(path.join(tmpdir(), "cityline-guest-"));
process.env.DATA_DIR = dir;
process.env.CITYLINE_TICK_MS = "600000";
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const { saveCity } = await import("../server/src/persist.ts");

const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 23, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 } as never);
city.terrain.fill(0);
city.funds = 200_000;
saveCity("insel", city, "Insel");
const http = createServer();
attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const join = async (name: string, guest: boolean) => {
  const socket = io(url, { transports: ["websocket"] });
  const asks: string[] = [];
  let players: PublicPlayer[] = [];
  let funds = -1;
  socket.on("state", (state: { meta: { funds: number } }) => { funds = state.meta.funds; });
  socket.on("players", (payload: { players: PublicPlayer[] }) => { players = payload.players; });
  socket.on("guestAsks", (payload: { id: string }) => asks.push(payload.id));
  socket.on("connect", () => socket.emit("join", { room: "insel", name, clientId: `client-${name}`, guest }));
  for (let i = 0; i < 100 && players.length === 0; i += 1) await wait(50);
  const build = (x: number) => new Promise<{ ok: boolean; reason?: string }>((done) => {
    const id = String(Math.random());
    const answer = (result: { id: string; ok: boolean; reason?: string }) => {
      if (result.id !== id) return;
      socket.off("commandResult", answer);
      done(result);
    };
    socket.on("commandResult", answer);
    socket.emit("command", { id, command: { type: "road", cells: [cellIndex(city, x, 10), cellIndex(city, x + 1, 10)] } });
  });
  return { socket, asks, build, players: () => players, funds: () => funds };
};

const host = await join("Anna", false);
const guest = await join("Ben", true);
const ben = () => host.players().find((player) => player.name === "Ben")!;
await wait(100);
assert.equal(ben().guest, true, "everybody sees who is a guest");
assert.equal(host.players().find((player) => player.name === "Anna")!.guest, undefined);
const before = host.funds();
assert.deepEqual([(await guest.build(4)).reason, host.funds()], ["guest", before], "a guest does not build");
guest.socket.emit("letBuild", { id: ben().id });
await wait(100);
assert.equal(ben().guest, true, "nobody allows it to themselves");
guest.socket.emit("askBuild");
guest.socket.emit("askBuild");
await wait(100);
assert.deepEqual(host.asks, [ben().id], "asked, and only once in a while");
host.socket.emit("letBuild", { id: ben().id });
await wait(100);
assert.equal(ben().guest, undefined);
assert.equal((await guest.build(4)).ok, true, "allowed now");
guest.socket.disconnect();
await wait(200);
const back = await join("Ben", true);
assert.equal((await back.build(8)).ok, true, "still allowed after a short gap");
const plain = await join("Cora", false);
assert.equal((await plain.build(12)).ok, true, "joining from the menu works as ever");

assert.equal(guestMay({ type: "hunting", op: "state" } as never), true);
assert.equal(guestMay({ type: "sea", sea: { op: "scrap", boat: 1 } }), false);
assert.equal(guestMay({ type: "bulldoze", cells: [1] }), false);
for (const one of [host, back, plain]) one.socket.disconnect();
rmSync(dir, { recursive: true, force: true });
console.log("guest-tests ok");
process.exit(0);
