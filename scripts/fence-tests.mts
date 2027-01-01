/** Zäune und Mauern: ziehen, zahlen, Tore, Hindernisse auf dem Weg, speichern und laden, alte Stände. */
import assert from "node:assert/strict";
import { applyCommand, cellIndex, cellToWorld, changeFences, cityToSave, cleanFences, commandCells, createCity, FENCE_GATE, FENCE_GATE_COST, FENCE_KINDS, FENCE_LINE, fenceAt, fenceCost, fenceId, fenceLine, fencePoint, fenceProblem, nearestFence, nearestFencePoint, parseCommand, saveToCity } from "../shared/src/index.ts";
import { BUILD_MENU } from "../client/src/ui/buildMenu.ts";
import { fenceGate, fencePost, fenceRun, fenceTower } from "../client/src/render/fenceModels.ts";
import { modelOutline } from "../client/src/walk/citySolids.ts";
import { existsSync } from "node:fs";

const fresh = () => {
  const city = createCity();
  city.terrain.fill(0);
  city.funds = 50_000;
  return city;
};
const city = fresh();
const build = (set: number[]) => {
  const command = parseCommand({ type: "fence", set });
  assert.ok(command, "Befehl wird verstanden");
  assert.deepEqual(commandCells(command), []);
  return applyCommand(city, command);
};
const all = (ids: number[], value: number) => ids.flatMap((id) => [id, value]);

// Linie mit einer Ecke, lange Seite zuerst, zusammenhängend
const line = fenceLine(city, 20, 20, 26, 23);
assert.equal(line.length, 9);
assert.deepEqual(fenceAt(city, line[0]!), { gx: 20, gy: 20, dir: 0 });
assert.deepEqual(fenceAt(city, line[8]!), { gx: 26, gy: 22, dir: 1 });
assert.deepEqual([...fenceLine(city, 26, 20, 20, 20)].sort(), [...fenceLine(city, 20, 20, 26, 20)].sort(), "egal in welche Richtung gezogen");
assert.equal(fenceLine(city, 0, 0, city.width * 2, city.height * 2).length, Math.min(FENCE_LINE, city.width * 4));
const at = fencePoint(city, 20, 20);
assert.deepEqual(nearestFencePoint(city, at.x + 1, at.z - 1), { gx: 20, gy: 20 });
assert.equal(nearestFence(city, at.x + 2.5, at.z + 0.4), fenceId(city, 20, 20, 0));
assert.equal(nearestFence(city, at.x + 0.3, at.z + 2.5), fenceId(city, 20, 20, 1));

// Bauen kostet, dasselbe noch einmal nicht, Umbau nur den Unterschied, Abriss gibt alles zurück
assert.equal(build(all(line, 0)).spent, 9 * 20);
assert.equal(city.funds, 50_000 - 180);
assert.equal(build(all(line, 0)).ok, false);
assert.equal(build(all(line, 8)).spent, 9 * 70);
assert.equal(build([line[2]!, 8 + FENCE_GATE]).spent, FENCE_GATE_COST);
assert.equal(city.progress!.fences![line[2]!], 8 + FENCE_GATE);

// Speichern und laden, auch ohne Zäune
const back = saveToCity(JSON.parse(JSON.stringify(cityToSave(city))));
assert.deepEqual(back.progress!.fences, city.progress!.fences);
const old = JSON.parse(JSON.stringify(cityToSave(fresh())));
assert.equal(saveToCity(old).progress?.fences, undefined);
assert.equal(cleanFences({ 5: 99, x: 1, "-3": 0, 7: "0" }), null);

build(all(line, -1));
assert.equal(city.funds, 50_000, "alles zurück");
assert.equal(city.progress!.fences, undefined);

// Straßen bleiben frei, daneben geht es; im Wasser und durch Häuser nicht
for (let y = 0; y < 30; y += 1) city.roads[cellIndex(city, 12, y)] = 16;
const across = fenceLine(city, 20, 20, 30, 20);
assert.match(fenceProblem(city, fenceId(city, 24, 20, 0))!, /Straße/);
assert.equal(fenceProblem(city, fenceId(city, 24, 20, 1)), null, "am Rand der Straße entlang");
assert.equal(changeFences(city, all(across, 2)).changed, 8, "über die Straße bleibt eine Lücke");
city.terrain[cellIndex(city, 20, 20)] = 1;
assert.match(fenceProblem(city, fenceId(city, 40, 40, 0))!, /Wasser/);
city.zones[cellIndex(city, 15, 15)] = 1;
assert.ok(fenceProblem(city, fenceId(city, 31, 30, 1)), "nicht mitten durchs Haus");
assert.equal(fenceProblem(city, fenceId(city, 30, 30, 1)), null, "am Grundstück entlang");
assert.ok(fenceProblem(city, fenceId(city, 0, 0, 0)), "nicht am äußersten Rand");

// Später gebaute Häuser verschlucken das Stück nur, abreißen geht weiter
build([fenceId(city, 41, 50, 1), 3]);
city.zones[cellIndex(city, 20, 25)] = 1;
assert.ok(city.progress!.fences![fenceId(city, 41, 50, 1)] !== undefined);
assert.ok(build([fenceId(city, 41, 50, 1), -1]).ok);

// Kein Geld, falsche Befehle
city.funds = 30;
const poor = build(all(fenceLine(city, 60, 60, 66, 60), 8));
assert.equal(poor.ok, false);
assert.equal(poor.reason, "funds");
assert.equal(city.funds, 30);
for (const set of [[], [1], [1, 15], [1, -2], [-1, 0], [1.5, 0], ["1", 0], Array.from({ length: FENCE_LINE * 2 + 2 }, () => 0)]) assert.equal(parseCommand({ type: "fence", set }), null);

// Jede Art steht im Menü, hat ein Bild, und ein Tor lässt Leute durch
const items = BUILD_MENU.flatMap((category) => category.items);
FENCE_KINDS.forEach((kind, i) => {
  const item = items.find((entry) => entry.tool === `fence_${kind.id}`);
  assert.equal(item?.cost, fenceCost(i), kind.name);
  assert.ok(existsSync(`client/public/karten/fence_${kind.id}.webp`), `Bild ${kind.id}`);
  for (const geometry of [fenceRun(i), fencePost(i)]) assert.ok(geometry.getAttribute("position").count < 2600, `${kind.name}: schlank genug`);
  const stops = (geometry: Parameters<typeof modelOutline>[0], x: number): boolean => {
    const outline = modelOutline(geometry);
    const col = Math.floor((x - outline.x0) / outline.size);
    for (let row = 0; row < outline.rows; row += 1) if (outline.top[row * outline.cols + col]! > 0.5) return true;
    return false;
  };
  assert.ok(stops(fenceRun(i), 0.05), `${kind.name} hält auf`);
  for (const x of [-0.6, 0, 0.6]) assert.equal(stops(fenceGate(i), x), false, `${kind.name}: Tor ist offen`);
  assert.ok(stops(fenceGate(i), 2), `${kind.name}: neben dem Tor nicht`);
});
assert.ok(fenceTower().getAttribute("position").count > 0);
console.log("Zäune und Mauern ok");
