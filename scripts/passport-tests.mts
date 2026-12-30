/** The explorer's passport: stamps come once, after doing it long enough, for each player in each city. */
import { existsSync } from "node:fs";
import { applyCommand, cleanPasses, cityToSave, createCity, parseCommand, saveToCity, STAMP_IDS, type CityState } from "../shared/src/index.ts";
import { Passport, STAMPS } from "../client/src/ui/passport.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean): void => {
  if (ok) passed += 1;
  else { failed += 1; console.error(`FEHLER ${name}`); }
};
const seen: string[] = [];
let full = 0;
let who = "";
let where = "eins";
let slow = false;
const cities: Record<string, CityState> = { eins: createCity(), zwei: createCity() };
const pass = new Passport({
  key: () => (who ? `${who}|${where}` : ""),
  got: () => cities[where]!.progress?.passes?.find((one) => one.who === who)?.got ?? [],
  add: (id) => { if (!slow) applyCommand(cities[where]!, { type: "stamp", who, id }); },
  stamped: (stamp, all) => { seen.push(stamp.id); if (all) full += 1; },
});
pass.did("photo");
check("ohne Profil nichts", seen.length === 0);
who = "a";
check("der erste ist zu Fuß", pass.next?.id === "walk");
for (let i = 0; i < 11; i += 1) pass.did("walk", 1);
check("noch nicht lange genug", !pass.has("walk"));
pass.did("walk", 1);
pass.did("walk", 60);
check("einmal gestempelt", seen.join() === "walk" && pass.count === 1);
pass.did("photo");
pass.did("quatsch", 99);
check("sofort", pass.has("photo") && pass.count === 2);
who = "b";
check("jeder hat einen eigenen", pass.count === 0);
who = "a";
where = "zwei";
check("jede Stadt hat einen eigenen", pass.count === 0);
pass.did("walk", 12);
check("dort noch einmal stempeln", pass.count === 1 && seen.length === 3);
where = "eins";
check("bleibt in der Stadt", pass.count === 2 && pass.has("walk"));
slow = true;
pass.did("car", 100);
pass.did("car", 100);
check("nie doppelt, auch wenn die Stadt es noch nicht weiß", pass.has("car") && seen.filter((id) => id === "car").length === 1);
slow = false;
applyCommand(cities.eins!, { type: "stamp", who: "a", id: "car" });
check("die Stadt nimmt ihn nur einmal", !applyCommand(cities.eins!, { type: "stamp", who: "a", id: "car" }).ok);
for (const stamp of STAMPS) pass.did(stamp.id, 100);
check("voll genau einmal", full === 1 && pass.next === null);
const again = saveToCity(JSON.parse(JSON.stringify(cityToSave(cities.eins!, "x"))))!;
check("auch nach dem Neuladen", again.progress?.passes?.find((one) => one.who === "a")?.got.length === STAMPS.length);
check("Unsinn fällt weg", parseCommand({ type: "stamp", who: "a b", id: "walk" }) === null && parseCommand({ type: "stamp", who: "a", id: "x" }) === null && cleanPasses([4, null, { who: "a", got: ["walk", "walk", "x"] }, { who: "a", got: ["car"] }]).map((one) => one.got.join()).join("|") === "walk");
check("Stadt und Pass kennen dieselben Stempel", STAMPS.map((stamp) => stamp.id).join() === STAMP_IDS.join());
check("Bilder da", STAMPS.every((stamp) => existsSync(new URL(`../client/public/karten/${stamp.picture}.webp`, import.meta.url))));
console.log(`passport-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
