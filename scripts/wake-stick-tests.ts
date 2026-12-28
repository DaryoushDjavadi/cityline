/** Wakeboard stick: a flick up jumps, slow pushing and touching the top do not. */
import assert from "node:assert/strict";
import { FlickStick } from "../client/src/walk/flickStick.ts";

const run = (way: Array<[number, number]>): Array<number | null> => {
  const stick = new FlickStick();
  return way.map(([y, at]) => stick.move(y, at)).filter((hit) => hit !== null);
};
assert.deepEqual(run([[0, 0], [0.5, 2], [1, 2.06]]), [0.35], "resting in the middle first is fine");
assert.deepEqual(run([[0, 0], [-1, 0.2], [0, 0.5], [1, 0.58]]), [1], "out of the knees");
assert.deepEqual(run([[-1, 0], [1, 0.05]]), [1], "one single jump of the finger");
assert.deepEqual(run([[0, 0], [0.5, 0.1], [0.6, 0.5], [1, 0.9]]), [], "slow");
assert.deepEqual(run([[1, 0], [0.9, 0.1]]), [], "touched at the top");
assert.deepEqual(run([[0, 0], [1, 0.05], [0.8, 0.1], [1, 0.12], [0, 0.4], [1, 0.45]]).length, 2, "once per flick");
assert.deepEqual(run([[0.1, 0], [0.1, 1], [0.45, 1.05], [0.85, 1.1]]), [0.35], "held to the side, then pulled up");
assert.deepEqual(run([[0.4, 0], [0.4, 1], [0.8, 1.06], [1.2, 1.12]]), [0.35], "held to the upper side, then pulled up over the rim");
assert.deepEqual(run([[-0.2, 0], [0, 0.3], [0.2, 0.6], [0.5, 1]]), [], "slowly up while steering");
assert.deepEqual(run([[-1, 0], [-1, 0.5], [-0.3, 0.55], [0.05, 0.6]]), [], "letting the knees go");
console.log("wake-stick-tests: ok");
