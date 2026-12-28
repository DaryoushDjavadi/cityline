/** Goals of the boards and the bike: three open ones, progress kept, each finished once. */
import { GOALS, GoalBook, goalsFor, rankIndex, rankOf, type Sport } from "../client/src/walk/sportGoals.ts";

let failed = 0;
const check = (name: string, fine: boolean): void => {
  if (!fine) failed += 1;
  console.log(`${fine ? "ok " : "FEHLER"} ${name}`);
};

for (const sport of Object.keys(GOALS) as Sport[]) {
  const all = GOALS[sport];
  check(`${sport}: jedes Ziel hat einen eigenen Namen`, new Set(all.map((g) => g.id)).size === all.length);
  const book = new GoalBook(sport);
  let rounds = 0;
  while (book.open.length > 0 && rounds < 500) {
    for (const goal of [...book.open]) book.hit(goal.on, goal.once ? goal.need : 1);
    rounds += 1;
  }
  check(`${sport}: alle ${all.length} schaffbar`, book.done.size === all.length && rankOf(book.done.size, all.length) === "Legende");
}
for (const all of [12, 14]) {
  check(`${all} Ziele: „noch n“ passt genau zum Rang`, [1, 2, 3].every((rank) => rankIndex(goalsFor(rank, all), all) === rank && rankIndex(goalsFor(rank, all) - 1, all) === rank - 1));
}
const surf = new GoalBook("surf");
check("drei offene Ziele", surf.open.length === 3);
check("Fortschritt zählt", surf.hit("turn", 1).moved?.id === "turn" && surf.count.turn === 1);
const again = new GoalBook("surf", surf.save());
check("Fortschritt bleibt gespeichert", again.count.turn === 1);
again.hit("turn", 1);
check("Ziel geschafft", again.hit("turn", 1).won[0]?.id === "turn");
check("nur einmal", again.hit("turn", 1).won.length === 0);
check("zu wenig Punkte reichen nicht", new GoalBook("snow").hit("points", 999).won.length === 0);
check("kaputter Speicher stört nicht", new GoalBook("bike", "{kaputt").open.length === 3);
const early = new GoalBook("surf");
check("spätere Ziele zählen auch schon", !early.open.some((g) => g.id === "tube") && early.hit("tube", 1).won[0]?.id === "tube" && early.count.tube5 === 1);
if (failed) process.exit(1);
console.log("ALLES BESTANDEN");
