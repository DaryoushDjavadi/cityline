/** Pool, table football and the arcade machine of the home: they end, stay inside the table and travel to the friend. */
import assert from "node:assert/strict";
import { Arcade } from "../client/src/ui/arcade.ts";
import { Pool, TABLE } from "../client/src/walk/billiards.ts";
import { FIELD, Kicker } from "../client/src/walk/kicker.ts";
import { cleanHomeGame, HOME_ACTS } from "../shared/src/index.ts";

let checks = 0;
const ok = (value: unknown, text: string): void => { checks += 1; assert.ok(value, text); };
let seed = 5;
const rand = (): number => ((seed = (seed * 16807) % 2147483647) & 0xffff) / 0x10000;

for (let game = 0; game < 12; game += 1) {
  const pool = new Pool();
  const friend = new Pool();
  let shots = 0;
  while (pool.winner === null && shots < 150) {
    const { angle, power } = pool.think(0.7, rand);
    pool.shoot(angle, power);
    pool.settle();
    shots += 1;
    assert.ok(!pool.moving, "every shot comes to rest");
    for (const ball of pool.balls) assert.ok(ball.in || (Math.abs(ball.x) < TABLE.x + 0.02 && Math.abs(ball.z) < TABLE.z + 0.03), "balls stay on the table");
    assert.ok(friend.unpack(pool.pack()), "the table travels");
    assert.ok(cleanHomeGame({ piece: 1, t: "set", d: pool.pack() }), "and passes the server");
  }
  ok(pool.winner !== null, `game ${game} ends`);
  ok(friend.winner === pool.winner && friend.balls.every((ball, n) => ball.in === pool.balls[n]!.in), "the friend sees the same end");
}
{
  // Same shot, same table on both sides
  const [a, b] = [new Pool(), new Pool()];
  for (const pool of [a, b]) { pool.shoot(0.012, 0.9); pool.settle(); }
  ok(a.pack().join() === b.pack().join(), "a shot runs alike everywhere");
  const pool = new Pool();
  const at = pool.aim(0);
  ok(at.hit > 0 && at.to !== null, "aiming finds the first ball");
  pool.shoot(Math.PI, 0.1);
  pool.settle();
  ok(pool.turn === 1 && pool.word === "Nichts getroffen", "hitting nothing passes the cue");
  ok(!pool.unpack([1, 2, 3]), "wrong numbers are ignored");
}
const wins = [0, 0];
for (let game = 0; game < 8; game += 1) {
  const kicker = new Kicker(rand);
  const guest = new Kicker(rand);
  let time = 0;
  while (kicker.winner === null && time < 900) {
    kicker.play(0, 1 / 60, 0.8);
    kicker.play(1, 1 / 60, 0.5);
    kicker.step(1 / 60);
    time += 1 / 60;
    assert.ok(Math.abs(kicker.x) < FIELD.x + 0.06 && Math.abs(kicker.z) < FIELD.z, "the ball stays inside");
  }
  ok(kicker.winner !== null, "the match ends");
  wins[kicker.winner!]! += 1;
  ok(guest.unpack(kicker.pack()) && guest.score.join() === kicker.score.join() && cleanHomeGame({ piece: 0, t: "k", d: kicker.pack() }), "the score travels");
}
ok(wins[0]! > wins[1]!, "the better one wins more often");
{
  const arcade = new Arcade(rand);
  arcade.start();
  for (let i = 0; i < 60 * 240 && arcade.state === "play"; i += 1) arcade.step(1 / 60, { left: false, right: false, fire: true, to: arcade.birds[0] ? arcade.birds[0].x / 168 : null });
  ok(arcade.state === "over" && arcade.score > 200 && arcade.best === arcade.score, "the gulls win in the end");
  arcade.start();
  ok(arcade.score === 0 && arcade.lives === 3, "and again from the start");
}
ok(HOME_ACTS.has("game"), "the server knows the act");
for (const bad of [null, {}, { piece: -1, t: "k", d: [] }, { piece: 1, t: "K!", d: [] }, { piece: 1, t: "k", d: ["x"] }, { piece: 1, t: "k", d: [Infinity] }, { piece: 1, t: "k", d: new Array(60).fill(0) }]) ok(cleanHomeGame(bad) === null, "nonsense is dropped");
console.log(`home-games-tests: ${checks} ok`);
