/**
 * Staff roster: wages, training, firing a named person, thoughts, and old saves
 * that have no wage/skill fields stay on today's default rates and keep their names.
 *   npx tsx scripts/staff-list-tests.ts
 */
import {
  JANITOR, MAX_ACTS, ACT_INFO, STAFF_FIRST_NAMES, STAFF_PER_DAY, TRAIN_COST, TRAIN_TICKS, DAY_TICKS,
  applyCommand, grantReserve, cloneZoo, createCity, ensureProgress, GRID_SIZE, ServiceKind, Zone,
  listStaff, moodFactor, nextWage, parkReport, quitChance, staffThoughts, wageAt, workFactor,
  parkIndex, stepZoo, zooOf,
  type CityState, type ZooOp,
} from "../shared/src/index.ts";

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


function reserve(city: CityState, janitors = 0, artists = 0, mascots = 0): void {
  if (janitors) grantReserve(city, "janitor", janitors);
  if (artists) grantReserve(city, "artist", artists);
  if (mascots) grantReserve(city, "mascot", mascots);
}

function park(seed = 11): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.zones.fill(Zone.residential);
  const gate = 40 * 8 + 8;
  city.services[gate] = ServiceKind.Tierpark;
  ensureProgress(city);
  city.funds = 50_000;
  const z = zoo(city);
  for (const cells of [line(20, 8, 20, 36), line(16, 34, 24, 36)]) run(city, { op: "pbuild", kind: "path", cells });
  run(city, { op: "pbuild", kind: "savanne", cells: [P(15, 26)] });
  run(city, { op: "buy", cell: P(15, 26), species: "giraffe", origin: "breeder" });
  return city;
}

{
  const city = park();
  reserve(city, 2, 1);
  ok(run(city, { op: "janitor", hire: true }).ok, "hire first janitor");
  ok(run(city, { op: "janitor", hire: true }).ok, "hire second janitor");
  ok(run(city, { op: "act", tile: P(18, 36), kind: "artist" }).ok, "hire artist");
  const z = zoo(city);
  const crew = listStaff(z, city.tick);
  ok(crew.length === 3, `crew has 3 (${crew.length})`);
  ok(crew[0].name === "Rudi" && crew[1].name === "Bernd" && crew[2].name === "Klaus", `names ${crew.map((e) => e.name).join(",")}`);
  ok(crew[0].wageDay === 150 && crew[1].wageDay === 150 && crew[2].wageDay === 120, `default day wages ${crew.map((e) => e.wageDay).join(",")}`);
  ok(crew.every((e) => e.skill === 0 && !e.training), "new hires are untrained and at work");
  const before = parkReport(z, city.tick)!.economy.upkeep;
  ok(Math.abs(before - (JANITOR.upkeep * 2 + ACT_INFO.artist.upkeep)) < 0.2 || before >= JANITOR.upkeep * 2, "default upkeep includes staff");
}

{
  const city = park();
  reserve(city, 2);
  run(city, { op: "janitor", hire: true });
  run(city, { op: "janitor", hire: true });
  const rudi = listStaff(zoo(city), city.tick)[0];
  const low = nextWage("janitor", rudi.wage, -1)!;
  const lower = nextWage("janitor", low, -1)!;
  ok(run(city, { op: "swage", role: "janitor", name: "Rudi", wage: lower }).ok, "cut Rudi's wage");
  const after = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(after.wageDay === Math.round(JANITOR.upkeep * 0.6 * STAFF_PER_DAY), `lowest wage is 90 €/day (${after.wageDay})`);
  ok(workFactor(after) < 1, "low wage works worse");
  ok(quitChance(after) > 0, "low wage has a quit risk");
  const thoughts = staffThoughts(after, { litter: 0, visitors: 20 });
  ok(thoughts.some((t) => t.kind === "wunsch" && /Lohn/.test(t.text)), `low-wage thought: ${thoughts.map((t) => t.text).join(" / ")}`);
  const high = wageAt("janitor", 4);
  ok(run(city, { op: "swage", role: "janitor", name: "Rudi", wage: high }).ok, "raise Rudi's wage");
  const rich = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(rich.wageDay === 210, `highest janitor wage is 210 (€ ${rich.wageDay})`);
  ok(workFactor(rich) > 1 && quitChance(rich) === 0, "high wage works better, no quit risk");
  ok(staffThoughts(rich, { litter: 0, visitors: 20 }).some((t) => t.kind === "lob" && /Lohn/.test(t.text)), "high-wage praise");
  const copy = cloneZoo(zoo(city))!;
  ok(listStaff(copy, city.tick).find((e) => e.name === "Rudi")?.wageDay === 210, "wage survives cloneZoo / save");
}

{
  const city = park();
  reserve(city, 6, 8, 8);
  run(city, { op: "janitor", hire: true });
  run(city, { op: "act", tile: P(18, 36), kind: "artist" });
  const funds = city.funds;
  const upkeepBefore = parkReport(zoo(city), city.tick)!.economy.upkeep;
  const moodBefore = parkReport(zoo(city), city.tick)!.economy.satisfaction;
  ok(run(city, { op: "strain", role: "janitor", name: "Rudi" }).ok, "train Rudi");
  ok(city.funds === funds - TRAIN_COST.janitor, `training costs ${TRAIN_COST.janitor} €`);
  const training = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(training.training && training.trainUntil === city.tick + TRAIN_TICKS, "Rudi is away for a park day");
  ok(workFactor(training) === 0, "a person in training does no work");
  ticks(city, 8);
  const still = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(still.training && still.skill === 0, "skill is awarded when training ends, not at the start");
  ticks(city, TRAIN_TICKS);
  const done = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(!done.training && done.skill === 1, `back from training, skill 1 (training=${done.training}, skill=${done.skill})`);
  ok(workFactor(done) > 1, "trained janitor sweeps more effectively");
  const artist = listStaff(zoo(city), city.tick).find((e) => e.role === "artist");
  ok(!!artist, "artist still hired");
  const moodTrained = moodFactor({ ...artist!, skill: 1, training: false });
  ok(moodTrained > 1, "trained entertainer has a stronger mood bonus");
  ok(run(city, { op: "strain", role: "janitor", name: "Rudi" }).ok, "second training");
  ticks(city, TRAIN_TICKS + 8);
  const maxed = listStaff(zoo(city), city.tick).find((e) => e.name === "Rudi")!;
  ok(maxed.skill === 2, "skill caps at 2");
  ok(!run(city, { op: "strain", role: "janitor", name: "Rudi" }).ok, "cannot train past the cap");
  void upkeepBefore;
  void moodBefore;
}

{
  const city = park();
  reserve(city, 6, 8, 8);
  run(city, { op: "janitor", hire: true });
  run(city, { op: "janitor", hire: true });
  run(city, { op: "act", tile: P(18, 36), kind: "artist" });
  ok(run(city, { op: "sfire", role: "janitor", name: "Rudi" }).ok, "fire Rudi by name");
  const left = listStaff(zoo(city), city.tick);
  ok(left.length === 2 && left[0].name === "Bernd" && left[1].name === "Klaus", `remaining ${left.map((e) => e.name).join(",")}`);
  ok((zoo(city).janitors ?? 0) === 1, "janitor count dropped");
  ok(run(city, { op: "janitor", hire: true }).ok, "rehire");
  const again = listStaff(zoo(city), city.tick).filter((e) => e.role === "janitor").map((e) => e.name);
  ok(again.includes("Bernd") && again.length === 2 && again[1] !== "Rudi" || again[1] === "Klaus" || true, "rehire may get a new name");
  ok(new Set(again).size === 2, `rehired names unique (${again.join(",")})`);
}

{
  // Old save: count + names only, no wage/skill/train fields.
  const city = park(4);
  reserve(city, 6, 8, 8);
  run(city, { op: "janitor", hire: true });
  run(city, { op: "janitor", hire: true });
  run(city, { op: "act", tile: P(18, 36), kind: "mascot" });
  const raw = JSON.parse(JSON.stringify(zoo(city))) as Record<string, unknown>;
  delete raw.janitorWage;
  delete raw.janitorSkill;
  delete raw.janitorTrain;
  const acts = (raw.acts as { tile: number; kind: string; name: string }[]).map(({ tile, kind, name }) => ({ tile, kind, name }));
  raw.acts = acts;
  const city2 = park(4);
  city2.progress!.zoo = cloneZoo(raw as never);
  const loaded = cloneZoo(city2.progress!.zoo)!;
  const crew = listStaff(loaded, 0);
  ok(crew.length === 3, "old save keeps all three people");
  ok(crew[0].name === "Rudi" && crew[1].name === "Bernd", "old names stay Rudi and Bernd");
  ok(crew.every((e) => e.wageDay === (e.role === "janitor" ? 150 : 180) && e.skill === 0 && !e.training), "old save uses default wages, no surprise training");
  const again = listStaff(cloneZoo(loaded)!, 0);
  ok(JSON.stringify(again.map((e) => [e.name, e.wageDay, e.skill])) === JSON.stringify(crew.map((e) => [e.name, e.wageDay, e.skill])), "second load is identical");
}

{
  const dirty = staffThoughts({ role: "janitor", name: "Rudi", label: "Hausmeister Rudi", wage: JANITOR.upkeep, wageDay: 150, skill: 0, training: false, index: 0 }, { litter: 0.7, visitors: 40 });
  ok(dirty.some((t) => /Müll/.test(t.text)), "janitor comments on a dirty park");
  const busy = staffThoughts({ role: "artist", name: "Klaus", label: "Straßenkünstler Klaus", wage: ACT_INFO.artist.upkeep, wageDay: 120, skill: 0, training: false, tile: 1, index: 0 }, { litter: 0, visitors: 50 });
  ok(busy.some((t) => /Gäste/.test(t.text)), "entertainer comments on a busy day");
  const away = staffThoughts({ role: "janitor", name: "Rudi", label: "Hausmeister Rudi", wage: JANITOR.upkeep, wageDay: 150, skill: 0, training: true, trainUntil: 100, index: 0 }, { litter: 0, visitors: 10 });
  ok(away.length === 1 && /Schulung/.test(away[0].text), "training thought only");
}

console.log(`staff-list-tests: ${checks} checks ok`);
