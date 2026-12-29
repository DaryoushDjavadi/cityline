/** The explorer's passport: stamps come once, after doing it long enough, for each player on their own. */
import { existsSync } from "node:fs";
import { MemoryStore } from "../shared/src/index.ts";
import { Passport, STAMPS } from "../client/src/ui/passport.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean): void => {
  if (ok) passed += 1;
  else { failed += 1; console.error(`FEHLER ${name}`); }
};
const store = new MemoryStore();
const seen: string[] = [];
let full = 0;
const make = (): Passport => new Passport(() => store, (stamp, all) => { seen.push(stamp.id); if (all) full += 1; });
const pass = make();
pass.did("photo");
check("ohne Profil nichts", seen.length === 0);
pass.use("a");
check("der erste ist zu Fuß", pass.next?.id === "walk");
for (let i = 0; i < 11; i += 1) pass.did("walk", 1);
check("noch nicht lange genug", !pass.has("walk"));
pass.did("walk", 1);
pass.did("walk", 60);
check("einmal gestempelt", seen.join() === "walk" && pass.count === 1);
pass.did("photo");
pass.did("quatsch", 99);
check("sofort", pass.has("photo") && pass.count === 2);
pass.use("b");
check("jeder hat einen eigenen", pass.count === 0);
pass.use("a");
check("bleibt gespeichert", pass.count === 2 && pass.has("walk"));
for (const stamp of STAMPS) pass.did(stamp.id, 100);
check("voll genau einmal", full === 1 && pass.next === null && seen.length === STAMPS.length);
const later = make();
later.use("a");
check("auch nach dem Neuladen", later.count === STAMPS.length);
store.setItem("cityline-pass:c", "{kaputt");
later.use("c");
check("kaputt ist leer", later.count === 0);
check("Namen einmalig", new Set(STAMPS.map((stamp) => stamp.id)).size === STAMPS.length);
check("Bilder da", STAMPS.every((stamp) => existsSync(new URL(`../client/public/karten/${stamp.picture}.webp`, import.meta.url))));
console.log(`passport-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
