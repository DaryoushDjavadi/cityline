/** Trick list: names used by the rides are found, sticks and texts are complete, a trick counts once. */
import { GoalBook, type Sport } from "../client/src/walk/sportGoals.ts";
import { howHtml, TRICKS, tricksCalled } from "../client/src/walk/trickList.ts";
import { SKATE_TRICKS, TrickStick } from "../client/src/walk/skateTricks.ts";
import { sportLevel } from "../client/src/walk/sportLevel.ts";
import { judgeFlipLanding, judgeSpinLanding } from "../client/src/walk/boardSpin.ts";
import { grindName } from "../client/src/walk/boardStick.ts";
import { WATER_KINDS } from "../client/src/walk/waterPhysics.ts";

let checks = 0;
const ok = (fine: boolean, what: string): void => {
  checks += 1;
  if (!fine) throw new Error(`✗ ${what}`);
};
for (const sport of Object.keys(TRICKS) as Sport[]) {
  const all = TRICKS[sport];
  ok(new Set(all.map((trick) => trick.id)).size === all.length, `${sport}: ids`);
  for (const trick of all) {
    ok(!/undefined|NaN/.test(howHtml(trick)) && howHtml(trick).length > 10, `${sport}: ${trick.name}`);
  }
}
const has = (sport: Sport, name: string, id = ""): void => ok(tricksCalled(sport, name).some((trick) => !id || trick.id === id), `${sport}: ${name}`);
for (const trick of Object.values(SKATE_TRICKS)) if (trick.id !== "double") has("skate", trick.name);
for (const name of ["Ollie", "Nollie", "Indy Grab", "Shifty", "Manual", "180°", "540°", "Spine Transfer"]) has("skate", name);
for (const turn of [0, 0.7, Math.PI / 2]) for (const weight of [-1, 0, 1]) for (const tail of [true, false]) {
  has("skate", grindName(turn, weight, tail, true));
  if (turn !== 0.7) for (const sport of ["snow", "wake", "surf"] as const) if (sport === "snow" || grindName(turn, weight, tail, false) !== "50-50") has(sport, grindName(turn, weight, tail, false));
}
for (const kind of Object.values(WATER_KINDS)) if (kind.grab) has("water", kind.grab);
for (const name of ["Sprung", "Riesensprung 7 m", "360", "Backflip", "Doppelter Frontflip", "Wende", "Halse", "Wellenritt", "Volle Fahrt"]) has("water", name);
has("surf", "50-50", "lippen-grind");
ok(tricksCalled("snow", "2× Backflip").length === 2 && tricksCalled("snow", "Backflip").length === 1, "a double one is a single one too");
ok(tricksCalled("snow", "0°").length === 0 && tricksCalled("skate", "1800°").length === 0, "no accidental hit");

// The drawing really does the trick on the stick
const AT: Record<string, [number, number]> = { u: [0, 1], d: [0, -1], l: [-1, 0], r: [1, 0], ul: [-0.75, 0.75], ur: [0.75, 0.75], dl: [-0.72, -0.8], dr: [0.72, -0.8] };
for (const trick of TRICKS.skate) {
  const move = /^R:(\w+)>(\w+)$/.exec(trick.how[0]!);
  if (!move || trick.how.length > 1) continue;
  const stick = new TrickStick();
  const [from, to] = [AT[move[1]!]!, AT[move[2]!]!];
  let made: string | undefined;
  let now = 1;
  stick.move(0, 0, now);
  for (let i = 0; i <= 10; i += 1) stick.move(from[0] * i / 10, from[1] * i / 10, (now += 0.2));
  for (let i = 0; i < 12; i += 1) stick.move(from[0], from[1], (now += 0.03));
  for (let i = 1; i <= 8 && !made; i += 1) {
    // Bent through the middle, as drawn
    const [a, b] = [(1 - i / 8) ** 2, (i / 8) ** 2];
    const f = stick.move(from[0] * a + to[0] * b, from[1] * a + to[1] * b, (now += 0.012));
    if (f) made = f.trick?.name ?? (f.nollie ? "Nollie" : "Ollie");
  }
  ok(made === trick.name, `stick for ${trick.name} gives ${made}`);
}

const book = new GoalBook("skate");
book.aim = "kickflip";
ok(book.land(["Kickflip", "360°"]).length === 2 && book.aim === "" && book.land(["Kickflip"]).length === 0, "once");
book.aim = "laserflip";
const again = new GoalBook("skate", book.save());
ok(again.tricks.size === 2 && again.aim === "laserflip", "kept");
ok(new GoalBook("skate", '{"done":[],"count":{},"tricks":["weg"],"aim":"weg"}').tricks.size === 0, "unknown ones dropped");
console.log(`trick-list-tests: ${checks} ok`);

// Difficulty
{
  const deg = Math.PI / 180;
  const grades = [0, 1, 2].map((level) => {
    sportLevel.pick(level);
    return [judgeSpinLanding(50 * deg).grade, judgeFlipLanding(60 * deg).grade, judgeSpinLanding(Math.PI + 70 * deg).halfTurns];
  });
  sportLevel.pick(1);
  ok(JSON.stringify(grades) === JSON.stringify([["shaky", "shaky", 1], ["shaky", "shaky", 1], ["crash", "crash", 1]]), `levels ${JSON.stringify(grades)}`);
  sportLevel.pick(0);
  ok(judgeSpinLanding(40 * deg).grade === "clean" && judgeSpinLanding(80 * deg).grade === "shaky", "beginners stand it");
  sportLevel.pick(99);
  ok(sportLevel.index === 1 && sportLevel.ease === 1, "unknown level is normal");
}
console.log(`trick-list-tests: ${checks} ok with levels`);
