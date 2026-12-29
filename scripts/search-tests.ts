/** Search and wheel: words find what is meant, near before far, and the wheel reads the finger right. */
import assert from "node:assert/strict";
import { completion, nearly, personHits, placeHits, plain, search, helpHits, buildHits, type SearchHit } from "../client/src/game/searchIndex.ts";
import { wheelField, wheelPlace } from "../client/src/game/wheelMath.ts";
import { BUILD_MENU } from "../client/src/ui/buildMenu.ts";
import { ServiceKind, cellToWorld, createShowTown } from "../shared/src/index.ts";

assert.equal(plain("Müllhäuschen Straße"), "muellhaeuschen strasse");
assert.ok(nearly("rathuas", "rathaus") && nearly("schle", "schule") && !nearly("hafen", "schule"));

const city = createShowTown("schau-siebeninseln");
const tools = new Map<number, string>([[ServiceKind.CityHall, "cityhall"]]);
const t0 = performance.now();
const places = placeHits(city, tools, { x: 0, z: 0 });
const people = personHits(city, { x: 0, z: 0 });
const ms = performance.now() - t0;
const all: SearchHit[] = [...places, ...buildHits(BUILD_MENU, () => null), ...people, ...helpHits()];
console.log(places.length, "Gebäude", people.length, "Leute", ms.toFixed(0), "ms");
assert.ok(places.length > 50 && people.length > 200 && ms < 1500);

const first = (q: string) => search(all, q, null).hits[0]?.title ?? "";
for (const q of ["Rathaus", "rath", "RATHUAS"]) assert.equal(first(q), "Rathaus", q);
for (const [q, want] of [["schule", "Schule"], ["krankenhaus", "Klinik"], ["mull", ""], ["olli", "Ollie springen"], ["laden", "Laden"], ["strasse", "Straße bauen"], ["haus bauen", "Kleines Haus bauen"]] as const) if (want) assert.equal(first(q), want, `${q}: ${first(q)}`);
assert.equal(search(all, "xqzw", null).hits.length, 0);
assert.equal(search(all, "  ", null).hits.length, 0);

const houses = search(all, "haus", "place").hits;
assert.ok(houses.length > 5 && houses.every((h) => h.kind === "place"));
const same = houses.filter((h) => h.title === "Hochhaus");
for (let i = 1; i < same.length; i += 1) assert.ok(same[i]!.far! >= same[i - 1]!.far!, "near before far");
const mixed = search(all, "haus", null);
assert.ok(mixed.hits.some((h) => h.kind === "build") && mixed.count.place > 30, "houses leave room for the rest");
for (const hit of places) { const w = cellToWorld(city, hit.cell! % city.width, Math.floor(hit.cell! / city.width)); assert.ok(Math.abs(Math.hypot(w.x, w.z) - hit.far!) < 0.01); }
const t1 = performance.now();
for (const q of ["s", "sc", "sch", "schu", "schul"]) search(all, q, null);
const per = (performance.now() - t1) / 5;
console.log("je Buchstabe", per.toFixed(1), "ms");
assert.ok(per < 60);
assert.equal(completion("Rath", search(all, "Rath", null).hits), "aus");

// Six fields: up is the first, then clockwise; the hole and far away are nothing
assert.deepEqual([[0, -80], [70, -40], [70, 40], [0, 80], [-70, 40], [-70, -40]].map(([x, y]) => wheelField(x!, y!, 100, 6)), [0, 1, 2, 3, 4, 5]);
assert.equal(wheelField(0, -20, 100, 6), -1);
assert.equal(wheelField(0, -200, 100, 6), -1);
assert.deepEqual([wheelPlace(5, 170, 390), wheelPlace(200, 170, 390), wheelPlace(385, 170, 390), wheelPlace(10, 170, 340)], [178, 200, 212, 170]);
console.log("search-tests ok");
