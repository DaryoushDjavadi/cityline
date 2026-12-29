/** What a player left behind, and what changed since. */
import { changesSince, leaveBehind, leftBehind } from "../client/src/ui/comeBack.ts";
import { cleanSticks } from "../client/src/ui/stickLook.ts";
import { MemoryStore } from "../shared/src/index.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) { passed += 1; return; }
  failed += 1;
  console.error(`FEHLER ${name}`, more);
};

const store = new MemoryStore();
const old = { at: 1000, pop: 100, funds: 5000, rank: 1, ach: 0b11 };
check("nichts da", leftBehind(store, "a") === null);
leaveBehind(store, "a", old);
check("gemerkt", JSON.stringify(leftBehind(store, "a")) === JSON.stringify(old));
for (let i = 0; i < 40; i += 1) leaveBehind(store, `c${i}`, { ...old, at: 2000 + i });
check("die ältesten fallen raus", leftBehind(store, "a") === null && leftBehind(store, "c39") !== null && Object.keys(JSON.parse(store.getItem("cityline-zuletzt")!)).length === 30);
store.setItem("cityline-zuletzt", "{kaputt");
check("kaputt ist leer", leftBehind(store, "c39") === null);
store.setItem("cityline-zuletzt", '{"x":{"at":"nie"}}');
check("unvollständig ist leer", leftBehind(store, "x") === null);

check("gleich geblieben", changesSince(old, { ...old, at: 9 }).length === 0);
const rows = changesSince(old, { at: 9, pop: 1340, funds: 3500, rank: 2, ach: 0b10111 });
check("Änderungen", rows.map((row) => `${row.label} ${row.value} ${row.tone}`).join("|") === "Einwohner +1.240 good|Stadtkasse −1.500 € bad|Neue Erfolge 2 good", rows);

check("Sticks: Unsinn wird normal", JSON.stringify(cleanSticks({ size: 9, lift: "x", swap: 1 })) === JSON.stringify(cleanSticks(null)));
check("Sticks: bleibt", JSON.stringify(cleanSticks({ size: 2, lift: 1, ink: 0, swap: true })) === '{"size":2,"lift":1,"ink":0,"swap":true}');

console.log(`come-back-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
