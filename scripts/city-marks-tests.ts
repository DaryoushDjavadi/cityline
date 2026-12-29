/** Records of the city: rules, server answer without keys, three places, one per person. */
import assert from "node:assert/strict";
import { raceRequest, riderId } from "../server/src/races.ts";
import { MARK_KINDS, cleanMark, enterMarks, markText, type MarkBook } from "../shared/src/index.ts";

const book: MarkBook = {};
const who = (n: number) => ({ who: String(n).repeat(40), name: `Spieler ${n}` });
assert.deepEqual(enterMarks(book, who(1), { "skate-points": 500.4, "bike-wheelie": 3.26, unknown: 9 }, 1), { "skate-points": 1, "bike-wheelie": 1 });
assert.deepEqual(book["bike-wheelie"]![0]!.score, 3.3);
assert.deepEqual(enterMarks(book, who(1), { "skate-points": 400 }, 2), {}, "worse than the own best");
assert.deepEqual(enterMarks(book, who(2), { "skate-points": 900 }, 3), { "skate-points": 1 });
assert.deepEqual(enterMarks(book, who(3), { "skate-points": 700 }, 4), { "skate-points": 2 });
assert.deepEqual(enterMarks(book, who(4), { "skate-points": 100 }, 5), {}, "the board is full of better ones");
assert.deepEqual(enterMarks(book, who(1), { "skate-points": 1000 }, 6), { "skate-points": 1 });
assert.deepEqual(book["skate-points"]!.map((entry) => entry.score), [1000, 900, 700]);
for (const bad of [-1, 0, Number.NaN, Infinity, 1e12, "5", null]) assert.equal(cleanMark("skate-points", bad), null);
assert.equal(new Set(MARK_KINDS.map((kind) => kind.id)).size, MARK_KINDS.length);
assert.equal(markText("skate-points", 12345), "12.345 Punkte");
assert.equal(markText("bike-wheelie", 3), "3,0 s");

let file: string | null = null;
let writes = 0;
const desk = { read: () => file, write: (_city: string, text: string) => { file = text; writes += 1; }, take: () => true, pay: () => undefined };
const key = "a".repeat(40);
const answer = raceRequest(desk, "stadt", key, "Mila", { op: "marks", values: { "surf-points": 4200 } }, 1000) as { marks: MarkBook; places: object; you: string };
assert.deepEqual(answer.places, { "surf-points": 1 });
assert.equal(answer.marks["surf-points"]![0]!.who, riderId(key));
assert.equal(answer.you, riderId(key));
assert(!JSON.stringify(answer).includes(key), "no key leaves the server");
raceRequest(desk, "stadt", key, "Mila", { op: "marks", values: { "surf-points": 10 } }, 2000);
assert.equal(writes, 1, "nothing new, nothing written");
console.log("city-marks-tests: ok");
