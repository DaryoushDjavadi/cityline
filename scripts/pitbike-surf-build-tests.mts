/** Dirt track, rebuilt reefs and the preview of somebody building in the street, over the real server with two players. */
import { strict as assert } from "node:assert";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyCommand, cellToWorld, cloneProgress, cleanStreetPieces, createShowTown, DIRT_KINDS, findSurfSpots, parseCommand, REEF_COST, SKATE_KINDS, SKATE_SHAPES, shapeHeight, STREET_CELL, STREET_KINDS, streetProblem, type CityState, type SkatePiece } from "../shared/src/index.ts";
import { pieceGeometry } from "../client/src/render/skateModels.ts";

// Shapes: earth has no walls, and the bike never meets a step
assert.equal(DIRT_KINDS.length, 7);
assert.ok(DIRT_KINDS.every((k) => !SKATE_KINDS.includes(k) && !STREET_KINDS.includes(k)));
for (const k of DIRT_KINDS) {
  const { w, d } = SKATE_SHAPES[k];
  let step = 0;
  for (let u = -w / 2 + 0.05; u < w / 2 - 0.05; u += 0.1) for (let v = -d / 2 + 0.05; v < d / 2 - 0.15; v += 0.1) step = Math.max(step, Math.abs(shapeHeight(k, u, v + 0.1) - shapeHeight(k, u, v)));
  assert.ok(step < 0.62, `${k}: step ${step.toFixed(2)}`);
  const geometry = pieceGeometry(k, 0);
  const at = geometry.getAttribute("position").array;
  assert.ok(at.length > 0 && at.every(Number.isFinite), k);
  assert.ok(at.length / 9 < 2600, `${k}: ${at.length / 9} triangles`);
}

const dir = mkdtempSync(path.join(tmpdir(), "cityline-build-"));
process.env.DATA_DIR = dir;
process.env.CITYLINE_TICK_MS = "600000";
const { Server } = await import("socket.io");
const { io } = await import("socket.io-client");
const { attachCityServer } = await import("../server/src/rooms.ts");
const { saveCity } = await import("../server/src/persist.ts");
const city = createShowTown("kokosbucht");
city.funds = 100_000;
saveCity("bautest", city, "Bautest");

const http = createServer();
attachCityServer(new Server(http));
await new Promise<void>((done) => http.listen(0, done));
const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
type Meta = { funds: number; progress?: CityState["progress"] };
const join = async (name: string) => {
  const socket = io(url, { transports: ["websocket"] });
  let meta: Meta | null = null;
  const drafts: { cell: number; draft: { fresh: SkatePiece[] } | null }[] = [];
  socket.on("state", (state: { meta: Meta }) => { meta = state.meta; });
  socket.on("peer", (body: { k: string; cell: number; draft: never }) => { if (body.k === "s") drafts.push(body); });
  socket.on("connect", () => socket.emit("join", { room: "bautest", name, clientId: name }));
  for (let i = 0; i < 200 && !meta; i += 1) {
    await new Promise((r) => setTimeout(r, 50));
    if (i % 20 === 19 && !meta) socket.emit("resync");
  }
  const send = (command: object) => new Promise<{ ok: boolean; spent: number }>((done) => {
    const id = String(Math.random());
    const answer = (result: { id: string; ok: boolean; spent: number }) => {
      if (result.id !== id) return;
      socket.off("commandResult", answer);
      if (result.ok) socket.once("state", () => done(result));
      else done(result);
    };
    socket.on("commandResult", answer);
    socket.emit("command", { id, command });
  });
  return { socket, send, drafts, meta: () => meta! };
};
const anna = await join("Anna");
const ben = await join("Ben");

// Reefs
const spot = findSurfSpots(city)[0]!;
const reef = (kind: number) => ({ type: "reef", x: spot.originX, z: spot.originZ, kind });
const start = anna.meta().funds;
assert.ok((await anna.send(reef(1))).ok);
assert.equal(anna.meta().funds, start - REEF_COST);
assert.equal(anna.meta().progress!.reefs![0]!.kind, 1);
assert.equal((await ben.send(reef(1))).ok, false, "is like that already");
assert.ok((await ben.send(reef(4))).ok);
assert.deepEqual(ben.meta().progress!.reefs!.map((r) => r.kind), [4]);
assert.equal(cloneProgress(JSON.parse(JSON.stringify(ben.meta().progress)))!.reefs!.length, 1, "in the saved city");
const before = ben.meta().funds;
assert.ok((await ben.send(reef(-1))).ok);
assert.equal(ben.meta().funds, before, "back to nature is free");
assert.equal(ben.meta().progress!.reefs?.length ?? 0, 0);
assert.equal(parseCommand({ ...reef(9) }), null);
assert.equal(parseCommand({ ...reef(1.5) }), null);
assert.equal(parseCommand({ ...reef(1), x: NaN }), null);
assert.equal(applyCommand(city, { type: "reef", x: 0, z: 0, kind: 1 }).ok, false, "no beach there");

// A table on a meadow
let table: SkatePiece | null = null;
for (let y = 20; y < 110 && !table; y += 1) for (let x = 20; x < 110 && !table; x += 1) {
  const at = cellToWorld(city, x, y);
  const want: SkatePiece = { k: "dirttable", x: at.x, z: at.z, r: 0, c: 1 };
  if (streetProblem(city, want) === null) table = want;
}
assert.ok(table, "no meadow for a table");
assert.ok((await anna.send({ type: "street", gone: [], fresh: [table] })).ok);
for (let i = 0; i < 80 && !ben.meta().progress!.street; i += 1) await new Promise((r) => setTimeout(r, 25));
assert.equal(ben.meta().progress!.street!.some((p) => p.k === "dirttable"), true);
assert.equal(cleanStreetPieces([{ ...table, k: "bowl" }]).length, 0, "no bowl in the street");

// Somebody building: the others see it, metres of the whole city stay what they are
anna.socket.emit("peer", { k: "s", cell: STREET_CELL, draft: { gone: [], fresh: [table], ext: null } });
for (let i = 0; i < 60 && ben.drafts.length === 0; i += 1) await new Promise((r) => setTimeout(r, 25));
assert.equal(ben.drafts[0]!.cell, STREET_CELL);
assert.ok(Math.abs(ben.drafts[0]!.draft!.fresh[0]!.x - table.x) < 0.1, "not squeezed into a park");
console.log("pitbike-surf-build-tests: ok");
rmSync(dir, { recursive: true, force: true });
process.exit(0);
