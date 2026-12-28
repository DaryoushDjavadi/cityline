/** Floodlight of a ski run: stages, price, save, night income, rules. */
import { applyCommand, cellIndex, cityToSave, cloneProgress, climateAt, createShowTown, liftLight, liftLightCost, LIFT_LIGHTS, parseCommand, saveToCity, ServiceKind, SHOW_TOWNS, skiResortIncome } from "../shared/src/index.ts";
let n = 0;
const fails: string[] = [];
const ok = (yes: boolean, what: string): void => { n += 1; if (!yes) fails.push(what); };
const town = SHOW_TOWNS.map((t) => createShowTown(t.id)!).find((c) => [...c.services].includes(ServiceKind.SkiLift))!;
const lifts = [...town.services].flatMap((s, i) => (s === ServiceKind.SkiLift ? [i] : []));
ok(liftLight(town, lifts[0]!) === 3, "fertige Stadt: Lichtshow am ersten Lift");
ok(lifts.slice(1).every((i) => liftLight(town, i) === 1), "fertige Stadt: Flutlicht an den anderen");
const lift = lifts[0]!;
delete town.progress!.skiLifts![lift]!.light;
let night = 0;
while (!climateAt(night).isNight) night += 1;
let day = night;
while (climateAt(day).isNight) day += 1;
const income = (tick: number): number => { town.tick = tick; return skiResortIncome(town); };
let before = income(night);
const byDay = income(day);
for (const stage of LIFT_LIGHTS) {
  const cost = liftLightCost(town, lift, stage.level);
  town.funds = cost - 1;
  ok(applyCommand(town, { type: "liftLight", index: lift }).reason === "funds" && town.funds === cost - 1, `Stufe ${stage.level}: ohne Geld nichts`);
  town.funds = cost + 5;
  const done = applyCommand(town, { type: "liftLight", index: lift });
  ok(done.ok && done.spent === cost && town.funds === 5 && liftLight(town, lift) === stage.level, `Stufe ${stage.level} für ${cost} €`);
  ok(cost >= 1000 && cost < 60_000, `Preis ${cost}`);
  const now = income(night);
  ok(now > before && income(day) === byDay, `Stufe ${stage.level}: nur nachts mehr (${before} → ${now})`);
  before = now;
}
town.funds = 1e6;
ok(!applyCommand(town, { type: "liftLight", index: lift }).ok && town.funds === 1e6, "mehr als drei Stufen gibt es nicht");
ok(!applyCommand(town, { type: "liftLight", index: cellIndex(town, 0, 0) }).ok, "nur am Lift");
ok(saveToCity(JSON.parse(JSON.stringify(cityToSave(town, "Test", "test"))))?.progress?.skiLifts?.[lift]?.light === 3, "gespeichert");
ok(cloneProgress({ ...town.progress, skiLifts: { 5: { summitCell: 9, light: 99 } } })?.skiLifts?.[5]?.light === undefined, "Unsinn fliegt raus");
ok(JSON.stringify(parseCommand({ type: "liftLight", index: 7, x: 1 })) === '{"type":"liftLight","index":7}' && parseCommand({ type: "liftLight", index: "a" }) === null, "Protokoll");
// A lift from an old save without a stored summit
delete town.progress!.skiLifts![lift];
ok(applyCommand(town, { type: "liftLight", index: lift }).ok && liftLight(town, lift) === 1, "alter Lift");
applyCommand(town, { type: "bulldoze", cells: [lift] });
ok(town.progress?.skiLifts?.[lift] === undefined, "Abriss räumt auf");
for (const f of fails) console.log("FEHLER", f);
console.log(`liftlight-tests: ${n - fails.length} von ${n} ok`);
process.exit(fails.length ? 1 : 0);
