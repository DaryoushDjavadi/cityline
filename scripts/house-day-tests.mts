/** Hearts for homes and the house of the day, over the real server, and the wallpaper in the save. npx tsx scripts/house-day-tests.mts */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  cleanBoard, cleanHearts, cleanHome, createCity, ensureProgress, freshHome, gave, HEART_DAYS, HEARTS_A_DAY, houseBoard, ServiceKind, toggleHeart, type Heart,
} from "../shared/src/index.ts";

const dir = mkdtempSync(path.join(tmpdir(), "cityline-hearts-"));
process.env.DATA_DIR = dir;

// ------------------------------------------------------------ rules
const heart = (by: string, cell: number, day = 100): Heart => ({ code: "nord", town: "Nordinsel", cell, name: `Haus${cell}`, kind: 0, by, day });
let list: Heart[] = [];
for (const [by, cell] of [["a", 1], ["b", 1], ["c", 2]] as const) list = toggleHeart(list, heart(by, cell))!;
assert.deepEqual(houseBoard(list, 100).houses.map((house) => [house.cell, house.hearts]), [[1, 2], [2, 1]]);
assert.equal(houseBoard(list, 100).today, true);
list = toggleHeart(list, heart("a", 1))!;
assert.equal(gave(list, { code: "nord", cell: 1 }, "a", 100), false, "a second tap takes it back");
assert.equal(houseBoard(list, 101).today, false, "the next day the last winner stays until a new heart comes");
assert.equal(houseBoard(list, 101).houses.length, 2);
assert.ok(!JSON.stringify(houseBoard(list, 100)).includes('"by"'), "nobody learns who gave a heart");
for (let i = 0; i < HEARTS_A_DAY; i += 1) list = toggleHeart(list, heart("z", 50 + i))!;
assert.equal(toggleHeart(list, heart("z", 99)), null, "a limit for every day");
assert.ok(toggleHeart(list, heart("z", 99, 101)), "and tomorrow again");
assert.ok(toggleHeart(list, heart("z", 99, 100 + HEART_DAYS))!.every((one) => one.day > 100), "old hearts are forgotten");
assert.deepEqual(cleanHearts([null, 4, { code: "x" }, { ...heart("a", 1), cell: -4 }, heart("a", 1)]), [heart("a", 1)]);
assert.deepEqual(cleanBoard({ houses: [{ code: "x" }, null] }), { today: false, houses: [] });
assert.deepEqual(cleanBoard(null), { today: false, houses: [] });

// ------------------------------------------------------------ wallpaper
const plain = freshHome("p-anna", "Anna", 5, 0);
assert.equal(cleanHome(JSON.parse(JSON.stringify(plain)))!.paper, undefined, "old homes stay plain");
assert.equal(cleanHome(JSON.parse(JSON.stringify({ ...plain, paper: 3 })))!.paper, 3);
for (const paper of [-1, 99, "2", 1.5]) assert.equal(cleanHome({ ...plain, paper })!.paper, undefined);

// ------------------------------------------------------------ on the server
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const { saveCity } = await import("../server/src/persist.ts");
const city = createCity();
const cell = 40 * city.width + 40;
city.terrain[cell] = 0;
city.services[cell] = ServiceKind.OwnBungalow;
ensureProgress(city).homes = [freshHome("p-anna1234", "Anna", cell, 0)];
saveCity("nord", city, "Nordinsel");
const http = createServer();
const server = attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
type Answer = { cell: number; n: number; on: boolean; from?: string };
const join = async (name: string, guest: boolean) => {
  const socket = io(url, { transports: ["websocket"] });
  const got: Answer[] = [];
  let here = false;
  socket.on("players", () => { here = true; });
  socket.on("heart", (answer: Answer) => got.push(answer));
  socket.on("connect", () => socket.emit("join", { room: "nord", name, clientId: `client-${name}`, profileId: `p-${name.toLowerCase()}1234`, guest }));
  for (let i = 0; i < 100 && !here; i += 1) await new Promise((done) => setTimeout(done, 50));
  const send = async (body: object): Promise<Answer | undefined> => {
    got.length = 0;
    socket.emit("heart", body);
    for (let i = 0; i < 12 && !got.length; i += 1) await new Promise((done) => setTimeout(done, 40));
    return got[0];
  };
  return { got, send };
};
const anna = await join("Anna", false);
const ben = await join("Ben", true);
assert.deepEqual(await ben.send({ cell, ask: true }), { cell, n: 0, on: false });
assert.deepEqual(await ben.send({ cell }), { cell, n: 1, on: true }, "guests may give a heart");
await new Promise((done) => setTimeout(done, 150));
assert.deepEqual(anna.got, [{ cell, n: 1, on: false, from: "Ben" }], "the owner hears about it");
assert.deepEqual(await anna.send({ cell }), { cell, n: 1, on: false }, "no heart for the own home");
assert.equal(await ben.send({ cell: cell + 1 }), undefined, "only where a home stands");
assert.ok(!JSON.stringify(server.hearts.list()).includes("p-ben"), "no readable profile in the list");
assert.deepEqual(await ben.send({ cell }), { cell, n: 0, on: false }, "taken back");

http.close();
rmSync(dir, { recursive: true, force: true });
console.log("house-day-tests: alles gut");
process.exit(0);
