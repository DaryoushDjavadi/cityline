/** The right stick of all board sports: ollie, nollie, turning the board, names of grinds. */
import assert from "node:assert/strict";
import { BoardStick, BoardTurn, GrindMoves, grindName } from "../client/src/walk/boardStick.ts";

const play = (points: [number, number, number][]): { power: number; nollie: boolean }[] => {
  const s = new BoardStick();
  const out = [];
  let [t0, x0, y0] = points[0]!;
  for (const [t, x, y] of points.slice(1)) {
    for (let t1 = t0 + 0.016; t1 < t; t1 += 0.016) {
      const k = (t1 - t0) / (t - t0);
      const pop = s.move(x0 + (x - x0) * k, y0 + (y - y0) * k, t1);
      if (pop) out.push(pop);
    }
    const pop = s.move(x, y, t);
    if (pop) out.push(pop);
    [t0, x0, y0] = [t, x, y];
  }
  return out;
};
assert.deepEqual(play([[0, 0, 0], [0.1, 0, -1], [0.5, 0, -1], [0.6, 0, 1]]), [{ power: 1, nollie: false }], "down and up is an ollie");
assert.deepEqual(play([[0, 0, 0], [0.1, 0, 1], [0.12, 0, 1]]), [{ power: 0.35, nollie: false }], "a quick flick is a small one");
assert.deepEqual(play([[0, 0, 0], [0.8, 0, 1], [1.2, 0, 1], [1.3, 0, -1]]), [{ power: 1, nollie: true }], "slowly up, then down is a nollie");
assert.deepEqual(play([[0, 0, 0], [0.08, 0, -1], [0.5, 0, -1]]), [], "bending the knees does not jump");
assert.deepEqual(play([[0, 0, 0], [0.1, 0, -1], [0.5, 0, -1], [0.6, 0, 1], [1.4, 0, 1], [1.5, 0, -1]]).length, 1, "back into the knees after an ollie does not jump again");
assert.deepEqual(play([[0, 0, 0], [0.2, 1, 0], [0.8, -1, 0], [1.2, 0, 0]]), [], "turning the board does not jump");

const turn = new BoardTurn();
for (let i = 0; i < 60; i += 1) turn.step(1 / 60, 1);
assert.ok(Math.abs(turn.angle + Math.PI / 2) < 0.01, "full stick is 90 degrees");
for (let i = 0; i < 60; i += 1) turn.step(1 / 60, 0.1);
assert.equal(turn.angle, 0, "back to straight");

assert.equal(grindName(0, 0, false, true), "50-50 Grind");
assert.equal(grindName(1.5, 0, false, true), "Boardslide");
assert.equal(grindName(-1.5, 0, true, true), "Lipslide");
assert.equal(grindName(1.5, 1, false, true), "Noseslide");
assert.equal(grindName(1.5, -1, false, false), "Tailslide");
assert.equal(grindName(0, 1, false, false), "Nosepress");
const moves = new GrindMoves();
moves.start("50-50");
assert.equal(moves.step(0.1, "Boardslide"), null, "only passing through");
assert.deepEqual(moves.step(0.1, "Boardslide"), { name: "Boardslide", fresh: true });
moves.step(0.1, "50-50");
assert.deepEqual(moves.step(0.1, "50-50"), { name: "50-50", fresh: false }, "back to an old one is no new trick");
console.log("board-stick-tests ok");
