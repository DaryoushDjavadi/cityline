/** Named places, the photo album on the server, the faster boat, photo looks. */
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MiniApp } from "../server/cf/miniApp.ts";
import { attachAlbum } from "../server/src/album.ts";
import { ALBUM_MAX, PLACES_MAX, applyCommand, cleanPlace, cleanPlaces, cloneProgress, createCity, parseCommand, stepSea } from "../shared/src/index.ts";

let count = 0;
const test = async (name: string, run: () => unknown): Promise<void> => {
  await run();
  count += 1;
  console.log(`ok ${name}`);
};

async function main(): Promise<void> {
await test("Orte: anlegen, ändern, löschen, Grenzen", () => {
  const city = createCity();
  const funds = city.funds;
  const place = { id: 1, name: "  Alt<b>stadt  ", kind: 1, x: 12.3456, z: -40, view: [138, 0.7, 1.2] };
  const command = parseCommand({ type: "place", id: 1, place });
  assert(command && command.type === "place");
  assert.equal(command.place!.name, "Altbstadt");
  assert(applyCommand(city, command).ok);
  assert(applyCommand(city, { type: "place", id: 1, place: { ...command.place!, name: "Neustadt" } }).ok);
  assert.deepEqual(city.progress!.places!.map((entry) => entry.name), ["Neustadt"]);
  assert.deepEqual(cloneProgress(city.progress!)!.places, city.progress!.places);
  for (let id = 2; id <= PLACES_MAX; id += 1) assert(applyCommand(city, { type: "place", id, place: { id, name: `Ort ${id}`, kind: 0, x: 0, z: 0 } }).ok);
  assert(!applyCommand(city, { type: "place", id: 999, place: { id: 999, name: "zu viel", kind: 0, x: 0, z: 0 } }).ok);
  assert(applyCommand(city, { type: "place", id: 1, place: null }).ok);
  assert(!applyCommand(city, { type: "place", id: 1, place: null }).ok);
  assert.equal(city.progress!.places!.length, PLACES_MAX - 1);
  assert.equal(city.funds, funds);
  assert.equal(parseCommand({ type: "place", id: 2, place: { ...place, id: 3 } }), null);
  for (const bad of [{ ...place, name: " " }, { ...place, kind: 7 }, { ...place, x: Number.NaN }, { ...place, x: 1e9 }, { ...place, id: 0 }, null]) assert.equal(cleanPlace(bad), null);
  assert.equal(cleanPlaces([place, place]).length, 1);
});

await test("Boot: lange Strecken schneller, kurz vor dem Ziel ruhig, genau am Ziel", () => {
  const sail = (far: number): number => {
    const city = createCity();
    const boat = { id: 1, home: 0, x: 0, z: 0, heading: 0, path: [far / 2, 0, far, 0], divers: [{}], cargo: [] };
    city.progress = { ...(city.progress ?? {}), sea: { boats: [boat], taken: {} } } as never;
    let ticks = 0;
    while (boat.path.length > 0 && ticks < 5000) { stepSea(city); ticks += 1; }
    assert(Math.abs(boat.x - far) < 1e-6);
    return ticks;
  };
  assert.equal(sail(70), 10);
  assert(sail(1000) < 60, `${sail(1000)}`);
});

await test("Album: hinzufügen, zeigen, wegwerfen, voll, mit der Stadt gelöscht", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "album-"));
  const app = new MiniApp();
  const clear = attachAlbum(app.asExpress(), { directory, exists: (code) => code === "teststadt" });
  const ask = (url: string, body?: object) => app.handle(new Request(`http://x${url}`, body ? { method: "POST", body: JSON.stringify(body) } : undefined));
  const bytes = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(400, 7)]);
  const image = `data:image/jpeg;base64,${bytes.toString("base64")}`;
  const added = await (await ask("/api/album/teststadt", { image, text: "<i>Hafen", by: "Mila" })).json() as { photos: { id: string; text: string; by: string }[] };
  assert.equal(added.photos[0]!.text, "iHafen");
  const shot = await ask(`/api/album/teststadt/${added.photos[0]!.id}`);
  assert.equal(shot.headers.get("Content-Type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await shot.arrayBuffer()), bytes);
  assert.equal((await ask("/api/album/andere", { image })).status, 404);
  assert.equal((await ask("/api/album/teststadt/..%2Fx")).status, 404);
  for (const bad of ["data:image/svg+xml;base64,PHN2Zz4=", `data:image/jpeg;base64,${Buffer.alloc(300, 1).toString("base64")}`, `${image}${"A".repeat(500_000)}`, 5]) assert.equal((await ask("/api/album/teststadt", { image: bad })).status, 400);
  for (let i = 1; i < ALBUM_MAX; i += 1) assert.equal((await ask("/api/album/teststadt", { image })).status, 200);
  assert.equal((await ask("/api/album/teststadt", { image })).status, 409);
  assert.equal((await ask("/api/album/teststadt", { drop: added.photos[0]!.id })).status, 200);
  assert.equal((await ask(`/api/album/teststadt/${added.photos[0]!.id}`)).status, 404);
  assert.equal(((await (await ask("/api/album/teststadt")).json()) as { photos: unknown[] }).photos.length, ALBUM_MAX - 1);
  clear("teststadt");
  assert.equal(readdirSync(path.join(directory, "album")).length, 0);
});

console.log(`${count} Prüfungen bestanden`);
}

void main();
