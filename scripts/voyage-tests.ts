/** Sea map: steady islands, landing and coming back, the gang at the treasure, and nothing of it in the save. */
import assert from "node:assert/strict";
import { ISLAND_REACH, IslandShape, neighbours, PirateCrew, PIRATES, readLog, SITE, VoyageBoat, writeLog } from "../client/src/walk/voyage.ts";

for (let seed = 0; seed < 300; seed += 1) {
  const around = neighbours(seed);
  assert.deepEqual(around, neighbours(seed), "the same city has the same neighbours");
  assert.deepEqual(around.map((n) => n.kind).sort(), ["pirates", "village", "wild"]);
  for (let i = 0; i < 3; i += 1) for (let k = 0; k < i; k += 1) {
    const d = Math.abs(around[i]!.angle - around[k]!.angle);
    assert.ok(Math.min(d, Math.PI * 2 - d) > 1, "no two lie on top of each other on the map");
  }
}
for (let seed = 1; seed < 60; seed += 1) for (const kind of ["village", "pirates", "wild"] as const) {
  const shape = new IslandShape(kind, seed * 977);
  for (let a = 0; a < 6.3; a += 0.1) {
    assert.ok(shape.shore(a) < ISLAND_REACH - 8 && shape.shore(a) > 45, "the shore lies inside the modelled ground");
  }
  const levels = [0, 1, 2, 3, 4, 5].map((i) => shape.height(SITE.x + Math.cos(i) * 12, SITE.z + Math.sin(i) * 12));
  assert.ok(Math.max(...levels) - Math.min(...levels) < 0.6, "the clearing is flat");
  const boat = new VoyageBoat(shape);
  assert.equal(boat.landing(), null, "out at sea nobody gets off");
  for (let t = 0; t < 30; t += 1 / 30) boat.step(1 / 30, 0, 1);
  assert.ok(shape.height(boat.x, boat.z) < 0, "the boat stays in the water");
  const at = boat.landing();
  assert.ok(at && shape.height(at.x, at.z) > 0.3, "full ahead brings it to the beach");
  // From the landing to the clearing on foot: never too steep
  let last = shape.height(at!.x, at!.z);
  for (let k = 0; k <= 1; k += 0.01) {
    const y = shape.height(at!.x + (SITE.x - at!.x) * k, at!.z + (SITE.z - at!.z) * k);
    assert.ok(y > 0 && Math.abs(y - last) < 1.1, "a way leads to the clearing");
    last = y;
  }
}
{
  const shape = new IslandShape("pirates", 5);
  const crew = new PirateCrew(shape, 5);
  const open = (): boolean => false;
  crew.step(1 / 30, { x: 0, y: 1, z: 70 }, open);
  assert.ok(crew.pirates.every((p) => p.state === "guard"), "from afar nobody notices");
  let won = false;
  let thrown = 0;
  for (let t = 0; t < 90 && !won; t += 1 / 30) {
    const me = { x: 0, y: shape.height(0, 14), z: 14 };
    const near = crew.pirates.filter((p) => p.state === "guard" || p.state === "chase").sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]!;
    if (Math.round(t * 30) % 24 === 0) {
      crew.throwAt(me.x, me.y + 1.5, me.z, Math.atan2(-(near.x - me.x), -(near.z - me.z)), 0);
      thrown += 1;
    }
    for (const one of crew.step(1 / 30, me, open)) won ||= !!one.won;
  }
  assert.ok(won && thrown >= PIRATES.count * PIRATES.hits, "the gang can be driven off");
  assert.equal(crew.left, 0);
  for (let t = 0; t < 60; t += 1 / 30) crew.step(1 / 30, null, open);
  assert.ok(crew.pirates.every((p) => p.state === "gone"), "and runs off the island");

  const other = new PirateCrew(shape, 8);
  let hits = 0;
  for (let t = 0; t < 60 && hits < 3; t += 1 / 30) for (const one of other.step(1 / 30, { x: 0, y: shape.height(0, 6), z: 6 }, open)) hits += one.hitMe ? 1 : 0;
  assert.equal(hits, 3, "standing still gets hit");
  assert.equal(other.lives, 0);
  other.again();
  assert.ok(other.lives === PIRATES.lives && other.left === PIRATES.count);
}
{
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  assert.deepEqual(readLog(3, storage), { seen: [], paid: {} });
  writeLog(3, { seen: [1], paid: { 1: "2027-01-02" } }, storage);
  assert.deepEqual(readLog(3, storage), { seen: [1], paid: { 1: "2027-01-02" } });
  kept.set("cityline.voyage.4", "{kaputt");
  assert.deepEqual(readLog(4, storage), { seen: [], paid: {} }, "a broken note does no harm");
}
console.log("voyage-tests: ok");
