/** Getting married: who may, where, and what is kept of it. */
import assert from "node:assert/strict";
import {
  applyCommand, cleanCouple, cleanCouples, cleanFests, cleanWoo, closeFest, coupleOf, createCity, festProblem, freshHome, HEARTS_WED, partnerOf, parseCommand, vows, wedPlaces, wedProblem, type Bond, type Couple,
} from "../shared/src/index.ts";

let checks = 0;
const ok = (value: unknown, text: string): void => { checks += 1; assert.ok(value, text); };
const pair = (more: Partial<Couple> = {}): Couple => ({ a: "p-ada", an: "Ada", al: { skin: 2, hairStyle: "bun" }, b: "ped-12-0-1", bn: "Mara Berger", bl: null, day: 0, fest: 0, ...more });
const bond = (hearts: number): Bond => ({ owner: "p-ada", by: "Ada", id: "ped-12-0-1", name: "Mara Berger", hearts, lives: -1, talked: -1, gave: -1, ate: -1 });

ok(cleanCouple(pair())?.al?.hairStyle === "bun", "a pair passes with its clothes");
for (const bad of [null, {}, pair({ a: "ped-1-1-1" }), pair({ b: "p-ada" }), pair({ an: "" }), pair({ b: "a b" })]) ok(cleanCouple(bad) === null, "nonsense is dropped");
ok(cleanCouple(pair({ al: { bad: "<script>", ok: 1 } as never }))?.al?.bad === undefined, "no markup in the clothes");
ok(cleanCouples([pair(), pair({ a: "p-bob" }), pair({ a: "p-eva", b: "p-max" })]).length === 2, "nobody is married twice");
ok(cleanWoo({ to: "abc", who: "p-ada" }) && !cleanWoo({ to: "", who: "p-ada" }) && !cleanWoo({ to: "abc", who: "ped-1-1-1" }), "the question on its way");

const city = createCity(48, 48, {});
city.terrain.fill(0);
const send = (raw: object) => {
  const command = parseCommand(JSON.parse(JSON.stringify(raw)));
  return command ? applyCommand(city, command) : { ok: false };
};
ok(!send({ type: "wed", pair: pair(), x: 5, z: 5 }).ok, "a stranger says no");
applyCommand(city, { type: "bond", bond: bond(HEARTS_WED - 1) });
ok(wedProblem(city, pair()) !== null, "almost is not enough");
applyCommand(city, { type: "bond", bond: bond(HEARTS_WED) });
const places = wedPlaces(city, [{ name: "Eins", x: 0, z: 0 }, { name: "Daneben", x: 4, z: 0 }, { name: "Weiter", x: 120, z: 60 }]);
ok(places.length === 2 && places[0]!.name === "Eins", "the same meadow only once");
ok(send({ type: "wed", pair: pair(), x: places[0]!.x, z: places[0]!.z }).ok, "yes");
const fest = city.progress!.fests!.find((one) => one.kind === "wedding")!;
ok(fest && coupleOf(city.progress!.couples, "p-ada")?.fest === fest.id, "the feast belongs to the pair");
ok(cleanFests(city.progress!.fests).length === 1, "and is kept");
ok(!send({ type: "wed", pair: pair({ a: "p-eva", b: "p-max", bn: "Max" }), x: 120, z: 60 }).ok, "one wedding at a time");
ok(festProblem(city, "party", 0, 0) !== "Gerade läuft: Hochzeit.", "it does not block the other feasts");
ok(festProblem(city, "wedding", 0, 0) !== null, "not without two people");
closeFest(city, fest.id);
ok(!send({ type: "wed", pair: pair({ b: "p-max", bn: "Max" }), x: 120, z: 60 }).ok, "not a second time");
ok(send({ type: "wed", pair: pair({ a: "p-eva", an: "Eva", b: "p-max", bn: "Max" }), x: 120, z: 60 }).ok, "two players marry for fun");
ok(partnerOf(coupleOf(city.progress!.couples, "p-max")!, "p-max").name === "Eva", "each finds the other");
city.progress!.homes = [freshHome("p-ada", "Ada", 7)];
ok(send({ type: "part", who: "p-max" }).ok && city.progress!.couples!.length === 1 && !send({ type: "part", who: "p-max" }).ok, "and may part again");
for (const one of [pair(), pair({ a: "p-eva", b: "p-max", bn: "Max" })]) {
  const lines = vows(one);
  ok(lines.length === 7 && lines.every((line, i) => !line.text.includes("{") && (i === 0 || line.at > lines[i - 1]!.at)), "words for everybody");
}
console.log(`wedding-tests: ${checks} ok`);
