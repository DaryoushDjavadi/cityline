/** Verhalten der Leute auf der Straße und im Park: Gruppe bleibt stabil, jeder hat ein Ziel, niemand springt. */
import { createMoneytownCity } from "../shared/src/moneytown.ts";
import { beachVisitors, isWorkplace, listAdults, streetPedestrians } from "../shared/src/people.ts";
import { POST_SLOTS } from "../shared/src/types.ts";
import { ParkCrowd } from "../shared/src/park.ts";
import { parkRides } from "../shared/src/flat.ts";
import { zooOf } from "../shared/src/zoo.ts";
import { buildShowPark } from "../shared/src/showPark.ts";
import { DAY_TICKS } from "../shared/src/climate.ts";

let ok = 0;
const fails: string[] = [];
const check = (cond: boolean, what: string) => { if (cond) ok += 1; else fails.push(what); };

const city = createMoneytownCity();
// Jobs verteilen (in der Beispielstadt sind noch keine vergeben).
const jobs: number[] = [];
for (let i = 0; i < city.levels.length; i += 1) if (isWorkplace(city, i)) for (let k = 0; k < 4; k += 1) jobs.push(i);
let nextJob = 0;
for (let i = 0; i < city.levels.length; i += 1) for (const adult of listAdults(city, i)) if (adult.slot >= 0 && adult.slot < POST_SLOTS && (i + adult.slot) % 4 !== 0 && jobs.length) city.posts[i * POST_SLOTS + adult.slot] = jobs[(nextJob += 1) % jobs.length]! + 1;
const base = city.tick - (city.tick % DAY_TICKS);
let kept = 0;
let total = 0;
const purposes = new Map<string, number>();
for (const hour of [7.5, 10, 13, 15, 18, 21, 2]) {
  city.tick = base + Math.round((hour / 24) * DAY_TICKS);
  const a = streetPedestrians(city, 56);
  const ids = new Set(a.map((p) => p.id));
  check(ids.size === a.length, `keine doppelten Leute um ${hour}`);
  for (const p of a) {
    purposes.set(p.purpose!, (purposes.get(p.purpose!) ?? 0) + 1);
    if (p.with) check(ids.has(p.with), `Begleitung ${p.id} hat jemanden, mit dem sie geht`);
    if (p.with) check(a.find((q) => q.id === p.with)!.with === undefined, `keine Kette bei ${p.id}`);
    if (p.purpose === "work") check(p.workplace !== undefined, `Pendler ${p.id} kennt seinen Arbeitsplatz`);
  }
  city.tick += 20; // 10 Sekunden später
  const b = new Set(streetPedestrians(city, 56).map((p) => p.id));
  if (hour !== 18 && hour !== 21) for (const p of a) { total += 1; if (b.has(p.id)) kept += 1; } // abends gehen wirklich viele heim
  console.log(`${hour} Uhr: ${a.length} Leute, ${a.filter((p) => p.with).length} in Begleitung, nach 10 s noch da: ${a.filter((p) => b.has(p.id)).length}`);
}
console.log("Ziele:", Object.fromEntries(purposes));
check(kept / total > 0.8, `nach 10 Sekunden sind noch fast alle unterwegs (${kept}/${total})`);
check((purposes.get("work") ?? 0) > 0, "es gibt Pendler");
city.tick = base + Math.round((14 / 24) * DAY_TICKS);
const beach = beachVisitors(city, 36);
const later = (city.tick += 14, new Set(beachVisitors(city, 36).map((v) => v.id)));
if (beach.length > 4) check(beach.filter((v) => later.has(v.id)).length / beach.length > 0.75, "am Strand bleibt man liegen");

// ---------------------------------------------------------------- Park
const built = buildShowPark(city);
check(built.missing.length === 0, `Vorzeige-Park vollständig: ${built.missing.join(", ")}`);
const zoo = zooOf(city)!;
const park = zoo.park!;
const crowd = new ParkCrowd(7);
crowd.setLayout(park, zoo.habitats, parkRides(zoo), zoo.prices, { price: 4, fair: 6 });
crowd.setActs(zoo.acts ?? []);
const seen = { toilet: 0, act: 0, photo: 0, bin: 0, picnic: 0, again: 0 };
const last = new Map<number, { x: number; y: number; state: string }>();
let jumps = 0;
const example: string[] = [];
let apart = 0;
let pairs = 0;
const dt = 1 / 30;
for (let f = 0; f < 30 * 420; f += 1) {
  crowd.update(dt, 60);
  if (f === 30 * 330) crowd.setRain(true);
  const byId = new Map(crowd.walkers.map((w) => [w.id, w]));
  for (const w of crowd.walkers) {
    if (w.state === "gone") continue;
    const p = last.get(w.id);
    if (p && p.state !== "ride" && w.state !== "ride") {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d > 0.75) { jumps += 1; if (example.length < 6) example.push(`${p.state}->${w.state} ${d.toFixed(2)} ${w.goals[0]?.kind}`); }
    }
    last.set(w.id, { x: w.x, y: w.y, state: w.state });
    if (f % 30 !== 0) continue;
    if (w.inside) seen.toilet += 1;
    if (w.watching) seen.act += 1;
    if ((w.snapUntil ?? 0) > crowd.time) seen.photo += 1;
    if (w.goals[0]?.kind === "bin" && w.snack !== undefined) seen.bin += 1;
    if (w.state === "sit" && w.snack !== undefined) seen.picnic += 1;
    if (w.say?.text.includes("noch eine Runde")) seen.again += 1;
    check(!(w.snackUntil !== undefined && crowd.time - w.snackUntil > 150), `Snack wird aufgegessen (${w.name})`);
    const lead = w.lead !== undefined ? byId.get(w.lead) : undefined;
    if (lead && lead.state === "walk" && w.state === "walk" && w.age > 12) { pairs += 1; if (Math.hypot(lead.x - w.x, lead.y - w.y) > 5) apart += 1; }
  }
}
console.log("Park:", crowd.walkers.filter((w) => w.state !== "gone").length, "Besucher,", JSON.stringify(seen), "getrennt", apart, "von", pairs, "Sprünge", jumps, example);
check(jumps < 8, `Besucher springen nicht (${jumps})`);
check(apart < pairs * 0.12, `Gruppen bleiben zusammen (${apart}/${pairs})`);
for (const [what, n] of Object.entries(seen)) check(n > 0 || what === "again", `kommt vor: ${what}`);

console.log(fails.length ? `FEHLER ${fails.length}\n${fails.slice(0, 12).join("\n")}` : `npc-tests: ${ok} Prüfungen ok`);
if (fails.length) process.exit(1);
