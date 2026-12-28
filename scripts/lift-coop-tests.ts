import assert from "node:assert/strict";
import { cleanLiftSeat, freeLiftSeat, liftChairToJoin, onSameChair, type LiftSeat } from "../shared/src/index.ts";

const at = (id: string, along: number, seat = 0, cell = 7): LiftSeat => ({ id, name: id, cell, along, seat });

// Nobody has to press at the same second: a friend halfway up is still joined
assert.deepEqual(liftChairToJoin(0, 200, 7, [at("a", 100)]), { along: 100, seat: 1, mates: [at("a", 100)] });
assert.equal(liftChairToJoin(0, 200, 7, [at("a", 195)]), null, "not right before the summit");
assert.equal(liftChairToJoin(0, 200, 8, [at("a", 100)]), null, "only on the same lift");
assert.equal(liftChairToJoin(0, 200, 7, [at("a", 100), at("b", 100.4, 1)]), null, "two seats are two seats");
assert.equal(liftChairToJoin(1, 200, 7, [at("a", 100), at("b", 100.4, 1)])!.seat, 2, "the four seater takes more");
assert.equal(liftChairToJoin(0, 200, 7, [at("a", 100), at("b", 100, 1), at("c", 60)])!.along, 60, "the next chair with a free place");
assert.equal(freeLiftSeat(0, [at("b", 0, 1)]), 0);
assert.equal(onSameChair([at("a", 10), at("b", 12), at("c", 20)], 7, 11).length, 2);
assert.deepEqual(cleanLiftSeat({ cell: 7, along: 12.5, seat: 1, x: 1 }), { cell: 7, along: 12.5, seat: 1 });
for (const bad of [null, {}, { cell: -1, along: 1, seat: 0 }, { cell: 1, along: Number.NaN, seat: 0 }, { cell: 1, along: 1, seat: 9 }]) assert.equal(cleanLiftSeat(bad), null);
console.log("lift-coop-tests ok");
