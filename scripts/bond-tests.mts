/** Friendship with residents, moving in, and what the housemates do at home. */
import assert from "node:assert/strict";
import { DOING_TIME, doingAt, HomeWays, placeAt } from "../client/src/walk/folkMind.ts";
import {
  answerTo, applyCommand, BONDS_EACH, changeBonds, cleanBond, TALK_ROUNDS, talkedRounds, cleanBonds, createCity, freshHome, freshPieces, HEARTS, HOUSEMATES, homeBlocked, homeProblem, NATURES, natureOf, parseCommand, talkGain, TOPICS, topicsFor, type Bond, type HomePiece, type Topic,
} from "../shared/src/index.ts";

let checks = 0;
const ok = (value: unknown, text: string): void => { checks += 1; assert.ok(value, text); };
const bond = (more: Partial<Bond> = {}): Bond => ({ owner: "p1", by: "Ada", id: "ped-12-0-1", name: "Mara Berger", hearts: 40, lives: -1, talked: 3, gave: -1, ate: -1, ...more });

ok(cleanBond(bond())?.hearts === 40, "a bond passes");
ok(cleanBond(bond({ hearts: 900 }))?.hearts === 100 && cleanBond(bond({ hearts: -4 }))?.hearts === 0, "hearts stay in range");
ok(cleanBond(bond({ lives: 1 }))?.lives === -1 && cleanBond(bond({ lives: 1, hearts: HEARTS.move }))?.lives === 1, "only close friends move in");
for (const bad of [null, 3, {}, bond({ id: "x" }), bond({ owner: "a b" }), bond({ name: "<>" })]) ok(cleanBond(bad) === null, "nonsense is dropped");
ok(cleanBonds([bond(), bond({ hearts: 2 }), 4]).length === 1, "everybody once");
{
  let list: Bond[] = [];
  for (let i = 0; i < BONDS_EACH + 4; i += 1) list = changeBonds(list, bond({ id: `ped-${i}-0-0`, hearts: i + 1 }))!;
  ok(list.length === BONDS_EACH && !list.some((one) => one.hearts <= 4), "new faces push out the ones hardly known");
  const close = (i: number, owner = "p1"): Bond => bond({ id: `ped-9${i}-0-0`, hearts: 80, lives: 0, owner });
  list = [];
  for (let i = 0; i < HOUSEMATES; i += 1) list = changeBonds(list, close(i))!;
  ok(changeBonds(list, close(9)) === null, "the house is full");
  ok(changeBonds(list, close(0, "p2")) === null, "nobody lives with two players");
  ok(changeBonds(list, { ...close(0), lives: -1 })!.filter((one) => one.lives >= 0).length === HOUSEMATES - 1, "and may leave again");
}
{
  const city = createCity(24, 24, {});
  const command = parseCommand(JSON.parse(JSON.stringify({ type: "bond", bond: bond() })));
  ok(command?.type === "bond" && applyCommand(city, command).ok && city.progress?.bonds?.length === 1, "the city keeps it");
  ok(!applyCommand(city, { type: "bond", bond: bond({ hearts: 90, lives: 0 }) }).ok, "no moving in without a house");
  city.progress!.homes = [freshHome("p1", "Ada", 5)];
  ok(applyCommand(city, { type: "bond", bond: bond({ hearts: 90, lives: 0 }) }).ok && city.progress?.bonds?.[0]?.lives === 0, "with a house it works");
  ok(parseCommand({ type: "bond", bond: { owner: "p1" } }) === null, "a broken one is refused");
}
{
  const met = new Set<string>();
  for (let i = 0; i < 300; i += 1) {
    const id = `ped-${i * 7}-${i % 3}-${i % 2}`;
    met.add(natureOf(id).id);
    for (let round = 0; round < 3; round += 1) {
      const topics = topicsFor(id, i, round);
      assert.ok(new Set(topics).size === 3 && topics.some((topic) => talkGain(id, topic) === 5), "three different topics, one fits");
      for (const topic of topics) assert.ok(answerTo(id, topic, i).length > 3);
    }
  }
  ok(met.size === NATURES.length, "all sorts of people");
  ok((Object.keys(TOPICS) as Topic[]).every((topic) => TOPICS[topic].length > 4), "topics have words");
}
{
  const pieces: HomePiece[] = freshPieces();
  const ways = new HomeWays();
  ways.learn(pieces);
  let found = 0;
  let walks = 0;
  const what = new Set<string>();
  for (let who = 0; who < 3; who += 1) {
    let at = { x: 0.4, z: 6.4 };
    for (let slot = 0; slot < 260; slot += 1) {
      const doing = doingAt(slot, who, pieces, new Set(), slot % 9 === 8, slot % 4 === 3);
      what.add(doing.what);
      assert.deepEqual(doingAt(slot, who, pieces, new Set(), slot % 9 === 8, slot % 4 === 3), doing);
      if (!doing.seat) assert.ok(!homeBlocked(doing.x, doing.z, pieces, 0.2), `free place for ${doing.what}`);
      const path = ways.path(at.x, at.z, doing.x, doing.z);
      walks += 1;
      if (path) {
        found += 1;
        let from = path[0]!;
        // Everything but the last step onto the sofa is on free ground
        for (const next of path.slice(1, -1)) {
          for (let k = 0; k <= 10; k += 1) assert.ok(!homeBlocked(from.x + ((next.x - from.x) * k) / 10, from.z + ((next.z - from.z) * k) / 10, pieces, 0.02), "never through a wall");
          from = next;
        }
        const long = path.reduce((sum, one, i) => sum + (i ? Math.hypot(one.x - path[i - 1]!.x, one.z - path[i - 1]!.z) : 0), 0);
        assert.ok(long / 1.25 < DOING_TIME, "arrives in time");
      }
      at = { x: doing.x, z: doing.z };
    }
  }
  ok(found / walks > 0.98, `ways are found (${found}/${walks})`);
  ok(["seat", "cook", "water", "dance", "stand"].every((one) => what.has(one)), `varied days: ${[...what]}`);
  ok(placeAt(pieces.find((piece) => piece.k === "kueche")!, pieces) !== null, "somebody can stand at the stove");
  ok(homeProblem({ k: "hund", x: -8, z: 3, r: 0, c: 0 }, pieces) === null || homeProblem({ k: "hund", x: 2, z: 1.75, r: 0, c: 0 }, pieces) === null, "a basket fits in");
}
console.log(`bond-tests: ${checks} ok`);

// #311: closing after 1-2 rounds must not reset daily talk limit
const partial = cleanBond(bond({ talked: 5, rounds: 2 }));
assert.equal(partial?.rounds, 2);
assert.equal(talkedRounds(partial, 5), 2);
assert.equal(talkedRounds(partial, 6), 0);
assert.equal(talkedRounds(cleanBond(bond({ talked: 5 })), 5), TALK_ROUNDS);
console.log("bond-tests #311: 4 ok");
