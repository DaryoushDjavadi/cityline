/** Same display name, different profiles: both stay. Same profile id replaces the old seat. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Socket } from "socket.io-client";

const dir = mkdtempSync(path.join(tmpdir(), "cityline-join-"));
process.env.DATA_DIR = dir;
process.env.CITYLINE_TICK_MS = "200";

const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");

const http = createServer();
attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;

type Welcome = { slot: number; players: { name: string }[] };

function open(opts: { room: string; name: string; clientId: string; profileId?: string }): Promise<{
  socket: Socket;
  welcome: Welcome;
  replaced: boolean;
}> {
  return new Promise((resolve, reject) => {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    const timer = setTimeout(() => reject(new Error(`join timeout ${opts.clientId}`)), 5000);
    let replaced = false;
    socket.on("replaced", () => { replaced = true; });
    socket.on("joinError", (payload) => {
      clearTimeout(timer);
      reject(new Error(`joinError ${JSON.stringify(payload)}`));
    });
    socket.on("welcome", (welcome: Welcome) => {
      clearTimeout(timer);
      resolve({ socket, welcome, replaced });
    });
    socket.on("connect", () => socket.emit("join", { ...opts, patches: true }));
  });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

{
  const a = await open({ room: "maxstadt", name: "Max", clientId: "client-max-aa", profileId: "p-profilaaaa" });
  const b = await open({ room: "maxstadt", name: "Max", clientId: "client-max-bb", profileId: "p-profilbbbb" });
  await wait(200);
  assert.equal(a.replaced, false, "first Max stays");
  assert.equal(b.replaced, false, "second Max stays");
  assert.equal(a.socket.connected, true);
  assert.equal(b.socket.connected, true);
  assert.ok(b.welcome.players.length === 2, `both in room: ${b.welcome.players.length}`);
  a.socket.close();
  b.socket.close();
}

{
  const a = await open({ room: "annastadt", name: "Anna", clientId: "client-anna-aa", profileId: "p-annaprofil" });
  const b = await open({ room: "annastadt", name: "Anna", clientId: "client-anna-bb", profileId: "p-annaprofil" });
  await wait(200);
  assert.equal(a.socket.connected, false, "same profile replaces the old seat");
  assert.equal(b.socket.connected, true);
  assert.equal(b.welcome.players.length, 1);
  b.socket.close();
}

{
  const a = await open({ room: "stadt-eins", name: "Max", clientId: "client-one-aa", profileId: "p-einsprofil" });
  const b = await open({ room: "stadt-zwei", name: "Max", clientId: "client-two-bb", profileId: "p-zweiprofil" });
  await wait(200);
  assert.equal(a.socket.connected, true, "same name in another city stays");
  assert.equal(b.socket.connected, true);
  a.socket.close();
  b.socket.close();
}

http.close();
rmSync(dir, { recursive: true, force: true });
console.log("join-profile-tests: ok");
process.exit(0);
