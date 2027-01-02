/** "Performance aufzeichnen": untrusted input, parcels of one recording, limits, old recordings go. */
import assert from "node:assert/strict";
import express from "express";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { attachPerfLog } from "../server/src/perfLog.ts";
import { cleanPerfRun, PERF_PARCEL, type PerfRun } from "../shared/src/perfLog.ts";

const sample = { at: 15, doing: "Stadt", fps: 58.26, ms: 17, slow: 24, worst: 80, jank: 2, people: 1200, level: "low", name: "geheim" };
assert.equal(cleanPerfRun(null, "t"), null);
assert.equal(cleanPerfRun({ id: "../../x", samples: [sample] }, "t"), null, "no paths as an id");
assert.equal(cleanPerfRun({ id: "abcdefgh12", samples: [{ fps: Infinity }] }, "t"), null, "nothing measured, nothing kept");
const clean = cleanPerfRun({ id: "abcdefgh12", player: "Wer", samples: Array(30).fill(sample) }, "t")!;
assert.equal(clean.samples.length, PERF_PARCEL);
assert.equal(clean.samples[0]!.fps, 58.3);
assert.ok(!JSON.stringify(clean).includes("geheim") && !JSON.stringify(clean).includes("Wer"), "no names are kept");

const directory = mkdtempSync(path.join(tmpdir(), "cityline-perf-"));
let time = Date.parse("2027-01-02T12:00:00Z");
let allowed = true;
const app = express();
app.use(express.json());
attachPerfLog(app, { directory, allow: () => allowed, now: () => time });
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/perf`;
const post = async (id: string, count = 1) => (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, device: "Test", samples: Array(count).fill(sample) }) })).status;
const runs = async () => ((await (await fetch(url)).json()) as { runs: PerfRun[] }).runs;
try {
  assert.deepEqual(await runs(), []);
  assert.equal(await post("aaaaaaaa", 3), 200);
  time += 60_000;
  assert.equal(await post("aaaaaaaa", 2), 200);
  const [one] = await runs();
  assert.equal(one!.samples.length, 5, "parcels of one recording come together");
  assert.ok(one!.last > one!.first);
  assert.equal(await post("x"), 400);
  allowed = false;
  assert.equal(await post("bbbbbbbb"), 429);
  allowed = true;
  for (let i = 0; i < 125; i += 1) { time += 1000; await post(`run${String(i).padStart(6, "0")}`); }
  const kept = await runs();
  assert.equal(kept.length, 60);
  assert.equal(kept[0]!.id, "run000124", "newest first");
  time += 61 * 86_400_000;
  await post("cccccccc");
  assert.deepEqual((await runs()).map((run) => run.id), ["cccccccc"], "old recordings go");
} finally {
  server.closeAllConnections();
  server.close();
  rmSync(directory, { recursive: true, force: true });
}
console.log("perf-log-tests: ok");
