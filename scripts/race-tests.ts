/** Races and duels: laying a track, best times, stakes, who wins, money back. npx tsx scripts/race-tests.ts */
import { cleanTrack, formatScore, lettersFor, RIDE_LIMIT_MS, type Duel, type Race } from "../shared/src/index.ts";
import { raceRequest, riderId, type RaceDesk } from "../server/src/races.ts";

let checks = 0;
const ok = (condition: unknown, message: string): void => {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
};

const A = "a".repeat(40);
const B = "b".repeat(40);
const C = "c".repeat(40);
const money: Record<string, number> = { [A]: 300, [B]: 300, [C]: 10 };
const files: Record<string, string> = {};
const desk: RaceDesk = {
  read: (city) => files[city] ?? null,
  write: (city, text) => { files[city] = text; },
  take: (key, amount) => { if (money[key]! < amount) return false; money[key]! -= amount; return true; },
  pay: (key, amount) => { money[key]! += amount; },
};
let now = 1_800_000_000_000;
type Answer = { ok: boolean; reason?: string; id: string; you: string; races: Race[]; duels: Duel[]; place?: number; record?: boolean; counted?: boolean; ghost?: number[] };
const ask = (key: string, body: Record<string, unknown>): Answer => raceRequest(desk, "stadt", key, { [A]: "Ana", [B]: "Bo", [C]: "Cem" }[key]!, body, now) as unknown as Answer;
const track = { name: "Hafenrunde", sport: "skate", mode: "race", points: [0, 0, 100, 0, 100, 100] };

// ---- tracks
ok(cleanTrack(track)?.points.length === 6, "clean track");
ok(!cleanTrack({ ...track, points: [0, 0] }) && !cleanTrack({ ...track, name: " " }) && !cleanTrack({ ...track, sport: "x" }) && !cleanTrack({ ...track, points: [0, 0, 2, 0] }), "bad ones are refused");
ok(!cleanTrack({ ...track, mode: "tricks", sport: "foot" }) && cleanTrack({ ...track, mode: "points" })?.points.length === 2, "one spot is enough for points");
const race = ask(A, { op: "save", track }).id;
ok(ask(B, { op: "list" }).races[0]!.name === "Hafenrunde", "friends see it");
ok(!files.stadt!.includes(riderId(A)) && !JSON.stringify(ask(B, { op: "list" })).includes(A), "keys stay on the server");

// ---- best times
ok(ask(A, { op: "ride", id: race, score: 900 }).reason === "bad", "faster than anything drives");
let r = ask(A, { op: "ride", id: race, score: 30_000, ghost: [1, 2, 3, 4] });
ok(r.record && r.place === 0, "first ride is the record");
r = ask(B, { op: "ride", id: race, score: 28_000, ghost: [5, 6, 7, 8] });
ok(r.record && r.races[0]!.best.map((b) => b.name).join() === "Bo,Ana", "faster goes first");
ok(ask(A, { op: "ride", id: race, score: 31_000 }).races[0]!.best[1]!.score === 30_000, "a slower one changes nothing");
ok(ask(A, { op: "ghost", id: race, who: riderId(B) }).ghost?.join() === "5,6,7,8", "ghost of the best");

// ---- duel with a stake, one after the other
r = ask(A, { op: "open", id: race, stake: 100 });
const duel = r.id;
ok(r.ok && money[A] === 200, "stake is taken");
ok(ask(A, { op: "open", id: race, stake: 100 }).reason === "busy", "one at a time");
ok(ask(A, { op: "open", id: race, stake: 77 }).reason === "bad", "only known stakes");
ok(ask(C, { op: "join", id: duel }).reason === "poor" && money[C] === 10, "not enough money");
ok(ask(A, { op: "join", id: duel }).reason === "own", "not against oneself");
ask(A, { op: "ride", id: race, score: 29_000, duel, ghost: [9, 9, 9, 9] });
now += 3_600_000;
ok(ask(B, { op: "join", id: duel }).ok && money[B] === 200, "a friend comes later");
ok(ask(B, { op: "ghost", id: duel, who: riderId(A) }).ghost?.length === 4, "against the ghost of that ride");
r = ask(B, { op: "ride", id: race, score: 29_500, duel });
ok(r.counted && r.duels[0]!.done?.winner === riderId(A) && r.duels[0]!.done.pot === 200, "decided");
ok(money[A] === 400 && money[B] === 200, "the winner has it all");
ok(!ask(B, { op: "ride", id: race, score: 25_000, duel }).counted, "no second try");

// ---- nobody comes, somebody does not come back, a draw
r = ask(A, { op: "open", id: race, stake: 25 });
now += 8 * 86_400_000;
ask(B, { op: "list" });
ok(money[A] === 400, "never ridden: the stake goes back");
r = ask(A, { op: "open", id: race, stake: 25 });
ask(A, { op: "ride", id: race, score: 40_000, duel: r.id });
ask(B, { op: "join", id: r.id });
now += RIDE_LIMIT_MS + 1;
r = ask(C, { op: "list" });
ok(r.duels.at(-1)!.done?.winner === riderId(A) && money[A] === 425 && money[B] === 175, "whoever leaves loses");
r = ask(A, { op: "open", id: race, stake: 25 });
const even = r.id;
ask(B, { op: "join", id: even });
ask(A, { op: "ride", id: race, score: 33_000, duel: even });
ok(!ask(A, { op: "list" }).duels.at(-1)!.done, "waits for the other");
ask(B, { op: "ride", id: race, score: 33_000, duel: even });
ok(money[A] === 425 && money[B] === 175, "a draw gives the stakes back");

r = ask(A, { op: "open", id: race, stake: 25 });
ask(A, { op: "quit", id: r.id });
ok(money[A] === 425 && !ask(A, { op: "list" }).duels.some((duel) => duel.id === r.id), "given up before anybody came: nothing lost");

// ---- S.K.A.T.E.
const spot = ask(A, { op: "save", track: { name: "Am Rathaus", sport: "skate", mode: "tricks", points: [5, 5] } }).id;
const game = ask(A, { op: "open", id: spot, stake: 25 }).id;
ok(ask(B, { op: "join", id: game }).reason === "busy", "first somebody has to show tricks");
ask(A, { op: "ride", id: spot, score: 5, duel: game, tricks: ["Ollie", "Kickflip", "Heelflip", "Nollie", "360 Flip"] });
ok(ask(B, { op: "join", id: game }).duels.at(-1)!.tricks?.length === 5, "the tricks to repeat");
ask(B, { op: "ride", id: spot, score: 3, duel: game });
ok(money[B] === 200, "three of five win");
ok(lettersFor(3) === "S.K.A" && lettersFor(0) === "", "letters");

// ---- changing and taking away
r = ask(A, { op: "open", id: race, stake: 25 });
ok(ask(A, { op: "save", id: race, track: { ...track, points: [0, 0, 50, 0] } }).reason === "busy", "not while somebody waits");
ok(ask(A, { op: "save", id: race, track: { ...track, name: "Neu" } }).races[0]!.best.length > 0, "a new name keeps the times");
const had = money[A]!;
r = ask(B, { op: "drop", id: race });
ok(!r.races.some((entry) => entry.id === race) && money[A] === had + 25, "gone, stake is back");
ok(formatScore("race", 65_430) === "1:05,4" && formatScore("points", 1200) === "1.200 P", "numbers");
console.log(`race-tests: ALLES BESTANDEN (${checks})`);
