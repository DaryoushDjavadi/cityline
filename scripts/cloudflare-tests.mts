/**
 * Co-op against a running Cloudflare server (npm run cloudflare, or a URL as argument): two players in one room see
 * each other and the same city, and the city is on the server afterwards.
 */
import { strict as assert } from "node:assert";
import { decodeMessage, encodeMessage } from "../shared/src/wire.ts";

const origin = process.argv[2] ?? "http://127.0.0.1:8790";
const code = `probe${Math.floor(Math.random() * 1e6)}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Player {
  readonly got: { event: string; payload: any }[] = [];
  bytes = 0;
  constructor(readonly name: string, private readonly ws: WebSocket) {
    ws.addEventListener("message", (event) => {
      this.bytes += typeof event.data === "string" ? event.data.length : event.data.byteLength;
      const message = decodeMessage(event.data);
      if (message) this.got.push(message);
    });
  }
  static async open(name: string): Promise<Player> {
    const ws = new WebSocket(`${origin.replace(/^http/, "ws")}/ws`);
    ws.binaryType = "arraybuffer";
    await new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", () => reject(new Error("no connection"))); });
    const player = new Player(name, ws);
    player.send("join", { room: code, name, clientId: `${name.toLowerCase()}-0123456789`, patches: true });
    return player;
  }
  send(event: string, payload: unknown): void { this.ws.send(encodeMessage(event, payload)); }
  close(): void { this.ws.close(); }
  last(event: string): any { return this.got.filter((m) => m.event === event).at(-1)?.payload; }
}

const round = decodeMessage((encodeMessage("x", { a: new Uint8Array([1, 2]), b: [{ c: new Uint8Array(0) }, new Uint8Array([9])] }) as Uint8Array).buffer as ArrayBuffer)!;
assert.deepEqual(round, { event: "x", payload: { a: new Uint8Array([1, 2]), b: [{ c: new Uint8Array(0) }, new Uint8Array([9])] } });

const a = await Player.open("Ada");
const b = await Player.open("Bo");
await wait(2500);
assert.ok(a.last("welcome") && b.last("welcome"), "both are welcomed");
assert.equal(a.last("players").players.length, 2, "both are listed");
const first = a.got.find((m) => m.event === "state")!.payload;
assert.ok(first.cells instanceof Uint8Array && first.cells.length > 10_000, "the city arrives in bytes");
assert.ok(a.got.some((m) => m.event === "state" && m.payload.patch), "then only the changes");

a.send("chat", { text: "Hallo Bo" });
b.send("snowboard", { x: 5, y: 1, z: 6, yaw: 1, speed: 3, gear: "lift", lift: { cell: 9, along: 12.5, seat: 1 }, active: true });
await wait(700);
assert.deepEqual(a.last("snowboard")?.lift, { cell: 9, along: 12.5, seat: 1 }, "the place on the chairlift arrives");
b.send("snowboard", { x: 5, y: 40, z: 6, yaw: 1, gear: "angel", active: true });
await wait(300);
assert.equal(a.last("snowboard")?.gear, "angel", "who looks from above floats over the city for the others");
b.send("snowboard", { x: 5, y: 80, z: 6, yaw: 1, gear: "air", trick: "balloon:16777215", active: true });
await wait(300);
assert.deepEqual([a.last("snowboard")?.gear, a.last("snowboard")?.trick], ["air", "balloon:16777215"], "the friend's plane or balloon arrives");
a.send("mine", { cell: 12, act: "fuse", passage: 3 });
b.send("mine", { cell: 12, x: 1, z: -2, yaw: 0.5 });
await wait(400);
assert.equal(b.last("mine")?.act, "fuse", "the lit fuse in the mine arrives");
assert.equal(a.last("mine")?.z, -2, "the friend in the mine arrives");
a.send("dive", { p: [1, -4, 2, 0, 0], fish: ["s1:2"] });
await wait(300);
assert.deepEqual(b.last("dive")?.fish, ["s1:2"], "what a diver catches arrives");
a.send("peer", { k: "v", cars: [[-25, -175, 1.57, 176]] });
await wait(300);
assert.deepEqual(b.last("peer")?.cars, [[-25, -175, 1.57, 176]], "the pickup a friend left at the roadside arrives");
assert.ok(JSON.stringify(b.last("chat")).includes("Hallo Bo"), "chat arrives");

// Ada builds a road: Bo gets the same city
a.send("command", { id: "probe-1", command: { type: "road", cells: Array.from({ length: 6 }, (_, i) => 64 * 128 + 60 + i) } });
await wait(1500);
const built = a.last("commandResult");
assert.ok(built, "the server answers the command");
assert.ok(built.ok, `road built: ${JSON.stringify(built)}`);

const online = await (await fetch(`${origin}/api/players`)).json() as { name: string }[];
assert.ok(online.some((p) => p.name === "Ada") && online.some((p) => p.name === "Bo"), "both are online");

const ticks = a.got.filter((m) => m.event === "state").length;
const bytes = a.bytes;
await wait(10_000);
const rate = (a.got.filter((m) => m.event === "state").length - ticks) / 10;
assert.ok(rate > 1.6 && rate < 3, `two states per second, got ${rate}`);
console.log(`cloudflare-tests: ok, room ${code}, ${rate} states/s, ${((a.bytes - bytes) / 10240).toFixed(1)} KB/s per player before compression`);
a.close();
b.close();
await wait(500);
const kept = await (await fetch(`${origin}/api/rooms`)).json() as { code: string; players: number }[];
assert.ok(kept.some((room) => room.code === code && room.players === 0), "the city stays on the server when all have left");

// Deleting: from any device, at once, and a leftover copy elsewhere does not bring the city back by itself
const push = async (extra: object): Promise<{ ok: boolean; reason?: string }> => {
  const { cityToSave, createCity } = await import("../shared/src/index.ts");
  const city = createCity();
  for (let i = 0; i < 30; i += 1) city.roads[64 * 128 + 40 + i] = 1;
  const reply = await fetch(`${origin}/api/cities`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...cityToSave(city, "Weg", `${code}weg`), ...extra }) });
  return await reply.json() as { ok: boolean; reason?: string };
};
assert.ok((await push({ shared: true })).ok, "a city from one device is shared");
assert.deepEqual(await (await fetch(`${origin}/api/album/${code}weg`)).json(), { ok: true, photos: [] }, "the album answers");
const gone = await (await fetch(`${origin}/api/cities/${code}weg`, { method: "DELETE" })).json() as { ok: boolean };
assert.ok(gone.ok, "another device without the key deletes it");
assert.equal((await push({ shared: true })).reason, "deleted", "it does not come back by itself");
assert.ok((await push({})).ok, "saving on purpose brings it back");
await fetch(`${origin}/api/cities/${code}weg`, { method: "DELETE" });
const c2 = await Player.open("Cem");
await wait(800);
const busy = await (await fetch(`${origin}/api/cities/${code}`, { method: "DELETE" })).json() as { reason?: string };
assert.equal(busy.reason, "in_use", "nobody loses the city under the feet");
c2.close();
await wait(600);
assert.ok((await (await fetch(`${origin}/api/cities/${code}`, { method: "DELETE" })).json() as { ok: boolean }).ok, "right after leaving it can go");
assert.ok(!(await (await fetch(`${origin}/api/rooms`)).json() as { code: string }[]).some((room) => room.code === code), "and is gone from the list");
console.log("cloudflare-tests: deleting ok");
