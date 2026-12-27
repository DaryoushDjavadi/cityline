/**
 * Staff name signs: hire assigns a unique "Rolle Vorname", names live in the park state,
 * old saves get stable names on load (not re-rolled each tick), fire/rehire may get a new name.
 *   npx tsx scripts/staff-names-tests.ts
 */
import {
  JANITOR, MAX_ACTS, STAFF_FIRST_NAMES, STAFF_ROLE, GRID_SIZE, ServiceKind, Zone,
  applyCommand, grantReserve, assignMissingStaffNames, cellIndex, cloneZoo, createCity, ensureProgress,
  parkIndex, pickStaffFirstName, staffLabel, stepZoo, zooOf,
  type CityState, type ZooOp,
} from "../shared/src/index.ts";
import { clampSignRect, ownerOnScreen, signWouldMislead } from "../client/src/render/staffSignClip.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
/** Written for the old 40×40 park: its entrance (20, 39) is at (30, 59) today. */
const P = (x: number, y: number) => parkIndex(x + 10, y + 20);
const zoo = (city: CityState) => zooOf(city)!;
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
const ticks = (city: CityState, n: number) => { for (let k = 0; k < n; k += 1) { city.tick += 1; stepZoo(city); } };
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};

function park(seed = 11): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  ensureProgress(city);
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => cellIndex(city, x + 2, 10)) }).ok, "road");
  for (let x = 2; x < 14; x += 1) { const i = cellIndex(city, x, 12); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 20, 12), kind: ServiceKind.Tierpark }).ok, "Tierpark");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(20, 4, 20, 39) }).ok, "path");
  ticks(city, 4);
  return city;
}

{
  ok(STAFF_FIRST_NAMES[0] === "Rudi" && STAFF_FIRST_NAMES[1] === "Bernd", "pool starts with Rudi, Bernd");
  ok(staffLabel("janitor", "Rudi") === "Hausmeister Rudi", "janitor label");
  ok(staffLabel("artist", "Lena") === "Straßenkünstler Lena", "artist label");
  ok(staffLabel("mascot", "Anna") === "Maskottchen Anna", "mascot label");
  ok(STAFF_ROLE.janitor === "Hausmeister" && STAFF_FIRST_NAMES.length >= 14, "enough first names for a full crew");
  const a = pickStaffFirstName([], 0);
  const b = pickStaffFirstName([a], 1);
  ok(a === "Rudi" && b === "Bernd" && a !== b, "first two unused names are Rudi and Bernd");
  ok(pickStaffFirstName([], 0) === "Rudi", "pick is deterministic");
}

{
  const city = park();
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  ok(run(city, { op: "janitor", hire: true }).ok && run(city, { op: "janitor", hire: true }).ok, "hire two janitors");
  const names = zoo(city).janitorNames ?? [];
  ok(names.length === 2 && names[0] !== names[1], `two different first names (${names.join(", ")})`);
  ok(names.every((n) => STAFF_FIRST_NAMES.includes(n as typeof STAFF_FIRST_NAMES[number])), "names come from the German pool");
  const before = [...names];
  ticks(city, 20);
  ok(JSON.stringify(zoo(city).janitorNames) === JSON.stringify(before), "names do not change every tick");
  const saved = JSON.parse(JSON.stringify(zoo(city)));
  const loaded = cloneZoo(saved)!;
  ok(JSON.stringify(loaded.janitorNames) === JSON.stringify(before), "names survive a save round trip");
  ok(run(city, { op: "act", tile: P(20, 15), kind: "artist" }).ok, "hire artist");
  ok(run(city, { op: "act", tile: P(20, 18), kind: "mascot" }).ok, "hire mascot");
  const artist = zoo(city).acts!.find((a) => a.kind === "artist")!;
  const mascot = zoo(city).acts!.find((a) => a.kind === "mascot")!;
  ok(!!artist.name && !!mascot.name && artist.name !== mascot.name, `acts have distinct names (${artist.name}, ${mascot.name})`);
  const all = [...zoo(city).janitorNames!, ...zoo(city).acts!.map((a) => a.name)];
  ok(new Set(all).size === all.length, "all staff first names are unique");
  const again = cloneZoo(JSON.parse(JSON.stringify(zoo(city))))!;
  ok(again.acts!.find((a) => a.kind === "artist")!.name === artist.name && again.acts!.find((a) => a.kind === "mascot")!.name === mascot.name, "act names survive a reload");
}

{
  // Old save: only a janitor count, no names. Load twice and after many ticks — same names.
  const city = park(21);
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  ok(run(city, { op: "janitor", hire: true }).ok && run(city, { op: "janitor", hire: true }).ok, "hire for snapshot");
  const raw = JSON.parse(JSON.stringify(zoo(city))) as { janitors?: number; janitorNames?: string[]; acts?: unknown; staffSeq?: number };
  delete raw.janitorNames;
  delete raw.staffSeq;
  raw.janitors = 2;
  const first = cloneZoo(raw)!;
  const second = cloneZoo(raw)!;
  ok(first.janitorNames?.length === 2, "old save gets two names on load");
  ok(first.janitorNames![0] === "Rudi" && first.janitorNames![1] === "Bernd", "old two-janitor save becomes Rudi and Bernd");
  ok(JSON.stringify(first.janitorNames) === JSON.stringify(second.janitorNames), "two loads of the same nameless save agree");
  const city2 = park(21);
  grantReserve(city2, "janitor", 6);
  grantReserve(city2, "artist", 8);
  grantReserve(city2, "mascot", 8);
  // Put the nameless staff onto a live city via a cloned zoo... we check assignMissing + ticks on a loaded zoo.
  const loaded = cloneZoo(raw)!;
  const afterTicks = cloneZoo(JSON.parse(JSON.stringify(loaded)))!;
  // Simulate "a later tick" by assigning again (stepZoo keeps names already stored).
  const again = assignMissingStaffNames(loaded.janitors ?? 0, loaded.janitorNames, loaded.acts ?? []);
  ok(JSON.stringify(again.janitorNames) === JSON.stringify(loaded.janitorNames), "assigning again keeps stored names");
  ok(JSON.stringify(afterTicks.janitorNames) === JSON.stringify(loaded.janitorNames), "reload of already-named zoo is unchanged");
  // Acts without names.
  const namelessAct = { janitors: 0, acts: [{ tile: P(20, 15), kind: "artist" as const }] };
  const a1 = assignMissingStaffNames(0, undefined, namelessAct.acts);
  const a2 = assignMissingStaffNames(0, undefined, namelessAct.acts);
  ok(!!a1.acts[0].name && a1.acts[0].name === a2.acts[0].name, `nameless act gets a stable name (${a1.acts[0].name})`);
}

{
  const city = park(5);
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  ok(run(city, { op: "janitor", hire: true }).ok, "hire one");
  const first = zoo(city).janitorNames![0];
  ok(run(city, { op: "janitor", hire: false }).ok, "fire");
  ok(!zoo(city).janitorNames && !zoo(city).janitors, "firing the last janitor drops the names list");
  ok(run(city, { op: "janitor", hire: true }).ok, "rehire");
  const again = zoo(city).janitorNames![0];
  ok(!!again && STAFF_FIRST_NAMES.includes(again as typeof STAFF_FIRST_NAMES[number]), `rehire gets a pool name (${again})`);
  // May or may not equal the first; both are allowed. After firing one of two, the remaining name stays.
  ok(run(city, { op: "janitor", hire: true }).ok, "hire second");
  const pair = [...(zoo(city).janitorNames ?? [])];
  ok(pair.length === 2 && pair[0] === again, "the remaining janitor keeps their name");
  ok(run(city, { op: "janitor", hire: false }).ok, "fire last hired");
  ok(JSON.stringify(zoo(city).janitorNames) === JSON.stringify([pair[0]]), "LIFO fire pops the last name");
}

{
  const city = park(9);
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  for (let k = 0; k < JANITOR.max; k += 1) ok(run(city, { op: "janitor", hire: true }).ok, "hire to max");
  const tiles = [15, 16, 17, 18, 19, 21, 22, 23].map((y) => P(20, y));
  for (let i = 0; i < MAX_ACTS; i += 1) ok(run(city, { op: "act", tile: tiles[i], kind: i % 2 ? "mascot" : "artist" }).ok, "act");
  const all = [...zoo(city).janitorNames!, ...zoo(city).acts!.map((a) => a.name)];
  ok(all.length === JANITOR.max + MAX_ACTS && new Set(all).size === all.length, "full crew still has unique first names");
}

{
  const inset = { top: 80, bottom: 120 };
  const kept = clampSignRect(400, 300, 120, 28, 800, 600, inset);
  ok(kept.x === 400 && kept.y === 300, "sign already in the park gap stays put");
  const under = clampSignRect(400, 90, 120, 28, 800, 600, inset);
  ok(Math.abs(under.y - (80 + 6 + 28)) < 0.01, `sign under the header is pushed down (y=${under.y})`);
  ok(under.x === 400, "pushing down does not move the sign sideways");
  const offLeft = clampSignRect(20, 300, 120, 28, 800, 600, inset);
  ok(Math.abs(offLeft.x - (6 + 60)) < 0.01, `sign off the left edge is pulled in (x=${offLeft.x})`);
  const offRight = clampSignRect(790, 300, 120, 28, 800, 600, inset);
  ok(Math.abs(offRight.x - (800 - 6 - 60)) < 0.01, `sign off the right edge is pulled in (x=${offRight.x})`);
  const overBar = clampSignRect(400, 590, 120, 28, 800, 600, inset);
  ok(overBar.y <= 600 - 120 - 6, "sign in the build bar is pushed up");
  const wide = clampSignRect(400, 300, 900, 28, 800, 600, inset);
  ok(Math.abs(wide.x - 400) < 0.01, "a sign wider than the gap is centred");
  ok(ownerOnScreen(400, 300, 800, 600, inset), "owner in the gap is on screen");
  ok(!ownerOnScreen(-80, 300, 800, 600, inset), "owner far off the left is off screen");
  ok(!signWouldMislead(400, 300, 28, 400, 330, [{ x: 520, y: 330 }]), "sign still closer to its own figure is fine");
  ok(signWouldMislead(500, 300, 28, 400, 330, [{ x: 510, y: 320 }]), "sign closer to someone else is misleading");
}

console.log(`staff-names-tests: ${checks} checks ok`);
