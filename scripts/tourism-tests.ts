/**
 * Tourismuszentrum: assign residents, train them, park reserve, job postings,
 * old saves keep existing staff, fire returns to reserve, ranger is reserve-only.
 *   npx tsx scripts/tourism-tests.ts
 */
import {
  ACT_INFO, COST, DAY_TICKS, GRID_SIZE, JANITOR, MAX_ACTS, POST_SLOTS, ServiceKind, Zone,
  TOURISM_JOBS, TOURISM_POST_TICKS, TOURISM_ROLE_NAME, TOURISM_TRAIN_TICKS,
  applyCommand, cloneProgress, cloneTourism, createCity, employeesAt, ensureProgress,
  ensureTourism, grantReserve, hireAction, isTourism, isWorkplace, jobOpenings, listAdults, listStaff,
  parseCommand, parseZooOp, parkIndex, postingFor, reserveByRole, reserveCount,
  startPosting, stepZoo, unemployedAdults, zooOf,
  type CityState, type TourismRole, type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}

const idx = (x: number, y: number) => y * GRID_SIZE + x;
/** Written for the old 40×40 park: its entrance (20, 39) is at (30, 59) today. */
const P = (x: number, y: number) => parkIndex(x + 10, y + 20);
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
const ticks = (city: CityState, n: number) => { for (let k = 0; k < n; k += 1) { city.tick += 1; stepZoo(city); } };

function town(seed = 17): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 200_000;
  const roads: number[] = [];
  for (let x = 4; x <= 18; x += 1) roads.push(idx(x, 10));
  ok(applyCommand(city, { type: "road", cells: roads }).ok, "road");
  const house = idx(8, 9);
  ok(applyCommand(city, { type: "build", kind: "cottage", cells: [house] }).ok, "cottage");
  // A few more houses so postings can find an unemployed adult.
  ok(applyCommand(city, { type: "build", kind: "cottage", cells: [idx(10, 9)] }).ok, "cottage 2");
  ok(applyCommand(city, { type: "build", kind: "cottage", cells: [idx(12, 9)] }).ok, "cottage 3");
  const center = idx(14, 9);
  const placed = applyCommand(city, { type: "service", index: center, kind: ServiceKind.Tourism });
  ok(placed.ok && placed.spent === COST.tourism, `tourismuszentrum costs ${COST.tourism} (spent ${placed.spent})`);
  ok(isTourism(city, center) && isWorkplace(city, center), "centre is a workplace");
  ok(jobOpenings(city, center) === TOURISM_JOBS, `six training seats (${jobOpenings(city, center)})`);
  ensureProgress(city);
  return city;
}

function park(city: CityState): void {
  const gate = 40 * 8 + 8;
  city.services[gate] = ServiceKind.Tierpark;
  ensureProgress(city);
  run(city, { op: "pbuild", kind: "path", cells: Array.from({ length: 17 }, (_, i) => P(20, 8 + i)) });
  run(city, { op: "pbuild", kind: "path", cells: Array.from({ length: 9 }, (_, i) => P(16 + i, 36)) });
}

function firstUnemployed(city: CityState) {
  const adult = unemployedAdults(city)[0];
  ok(adult, "there is an unemployed adult");
  return adult!;
}

{
  const city = town();
  const center = idx(14, 9);
  const adult = firstUnemployed(city);
  const funds = city.funds;
  ok(applyCommand(city, { type: "hire", workplace: center, home: adult.home, slot: adult.slot }).ok, "assign resident to the centre");
  ok(employeesAt(city, center).some((row) => row.home === adult.home && row.slot === adult.slot), "resident is on a training seat");
  ok(jobOpenings(city, center) === TOURISM_JOBS - 1, "one seat taken");
  ok(reserveCount(city, "janitor") === 0, "not yet in reserve");
  ok(applyCommand(city, { type: "tourism", action: "track", home: adult.home, slot: adult.slot, role: "janitor" }).ok, "choose Hausmeister training");
  ok(reserveCount(city, "janitor") === 0, "training is not instant");
  ticks(city, TOURISM_TRAIN_TICKS - 1);
  ok(reserveCount(city, "janitor") === 0, "still training just before the third day ends");
  ticks(city, 2);
  ok(reserveCount(city, "janitor") === 1, "after three days the person is in the reserve");
  ok(city.funds === funds, "training at the centre does not charge park hire fees");
}

{
  const city = town();
  park(city);
  const adult = firstUnemployed(city);
  applyCommand(city, { type: "hire", workplace: idx(14, 9), home: adult.home, slot: adult.slot });
  applyCommand(city, { type: "tourism", action: "track", home: adult.home, slot: adult.slot, role: "janitor" });
  ticks(city, TOURISM_TRAIN_TICKS + 2);
  const funds = city.funds;
  const hired = run(city, { op: "janitor", hire: true });
  ok(hired.ok && hired.spent === 0 && city.funds === funds, "hire from reserve is free");
  ok((zooOf(city)?.janitors ?? 0) === 1, "janitor is on the park roster");
  ok(reserveCount(city, "janitor") === 0, "reserve consumed");
  const crew = listStaff(zooOf(city)!, city.tick);
  ok(crew.length === 1 && crew[0].role === "janitor" && crew[0].name === adult.name.split(/\s+/)[0], `hired name is the resident (${crew[0]?.name} / ${adult.name})`);
  ok(!run(city, { op: "janitor", hire: true }).ok && run(city, { op: "janitor", hire: true }).reason === "no_reserve", "no second hire without reserve");
}

{
  const city = town();
  park(city);
  ok(!run(city, { op: "janitor", hire: true }).ok && run(city, { op: "act", tile: P(18, 36), kind: "artist" }).reason === "no_reserve", "instant hire from thin air is gone");
  const funds = city.funds;
  ok(applyCommand(city, { type: "tourism", action: "post", role: "janitor" }).ok, "start posting");
  ok(postingFor(city, "janitor")?.status === "waiting", "posting is waiting");
  ok(reserveCount(city, "janitor") === 0, "posting does not deliver someone immediately");
  ticks(city, TOURISM_POST_TICKS - 1);
  ok(postingFor(city, "janitor")?.status === "waiting" && reserveCount(city, "janitor") === 0, "still waiting before three days are up");
  ticks(city, 2);
  const post = postingFor(city, "janitor");
  ok(post?.status === "applied" && reserveCount(city, "janitor") === 1, `application after three days (status ${post?.status}, reserve ${reserveCount(city, "janitor")})`);
  ok(post?.applicant?.name, "applicant has a name");
  ok(city.funds === funds, "posting is free");
  ok(run(city, { op: "janitor", hire: true }).ok, "hire the applicant");
  ok((zooOf(city)?.janitors ?? 0) === 1, "applicant is now staff");
}

{
  // Old save: hired staff stay; new hires need reserve or a posting.
  const city = town();
  park(city);
  const z = zooOf(city)!;
  z.janitors = 2;
  z.janitorNames = ["Rudi", "Bernd"];
  const crew = listStaff(z, city.tick);
  ok(crew.length === 2 && crew[0].name === "Rudi" && crew[1].name === "Bernd", "old staff remain");
  ok(reserveCount(city, "janitor") === 0, "old staff are not a reserve");
  ok(!run(city, { op: "janitor", hire: true }).ok, "new hire still needs reserve");
  ok(run(city, { op: "sfire", role: "janitor", name: "Rudi" }).ok, "fire Rudi");
  ok(listStaff(zooOf(city)!, city.tick).every((row) => row.name !== "Rudi"), "Rudi left the roster");
  ok(reserveCount(city, "janitor") === 1, "fired person returns to the reserve");
  ok(run(city, { op: "janitor", hire: true }).ok, "rehire from that reserve");
  ok(listStaff(zooOf(city)!, city.tick).some((row) => row.name === "Rudi"), "Rudi can be hired again");
}

{
  const city = town();
  park(city);
  const adult = firstUnemployed(city);
  applyCommand(city, { type: "hire", workplace: idx(14, 9), home: adult.home, slot: adult.slot });
  applyCommand(city, { type: "tourism", action: "track", home: adult.home, slot: adult.slot, role: "ranger" });
  ticks(city, TOURISM_TRAIN_TICKS + 2);
  ok(reserveCount(city, "ranger") === 1, "ranger reserve after training");
  const action = hireAction(city, "ranger", 0, 0);
  ok(action.kind === "ranger" && /folgt/i.test(action.title), "UI says park duty comes later");
  ok(!action.enabled, "ranger cannot be hired into the park in this version");
  ok(/Einsatz folgt/.test(action.label) && /Reserve 1/.test(action.label) && !/ausschreiben/i.test(action.label), "ranger label shows reserve, not a posting");
  ok(!startPosting(city, "ranger").ok && startPosting(city, "ranger").reason === "ranger_later", "ranger posting is refused");
  ok(!run(city, { op: "spost", role: "ranger" }).ok, "spost ranger does not start a posting");
  ok(!postingFor(city, "ranger"), "no ranger posting after spost");
  const copy = cloneTourism(city.progress?.tourism);
  ok(copy && copy.trainees.length + copy.pool.length >= 1, "tourism state clones");
  const progress = cloneProgress(city.progress);
  ok(progress?.tourism && reserveByRole({ ...city, progress } as CityState).ranger === 1, "cloneProgress keeps the ranger reserve");
}


{
  // A leftover ranger posting in an old save must not hire anyone into the park.
  const city = town();
  park(city);
  ensureProgress(city);
  const state = ensureTourism(city);
  state.postings.push({ role: "ranger", started: city.tick, readyAt: city.tick + 4, status: "waiting" });
  const before = reserveCount(city, "ranger");
  ticks(city, TOURISM_POST_TICKS + 8);
  ok(!postingFor(city, "ranger"), "leftover ranger posting is dropped");
  ok(reserveCount(city, "ranger") === before, "ranger posting does not fill the reserve");
  const action = hireAction(city, "ranger", 0, 0);
  ok(action.kind === "ranger" && !action.enabled && !/ausschreiben/i.test(action.label), "ranger stays reserve-only after a leftover posting");
  ok(!(zooOf(city)?.acts ?? []).some((row: { kind?: string }) => row.kind === "ranger") && (zooOf(city)?.janitors ?? 0) === 0, "no ranger appears in the park");
}

{
  // Posting without a centre still needs a city resident.
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 3, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 50_000;
  for (let x = 4; x <= 12; x += 1) applyCommand(city, { type: "road", cells: [idx(x, 10)] });
  applyCommand(city, { type: "build", kind: "cottage", cells: [idx(8, 9)] });
  applyCommand(city, { type: "build", kind: "cottage", cells: [idx(10, 9)] });
  ensureProgress(city);
  park(city);
  ok(unemployedAdults(city).length >= 1, "residents exist without a tourism centre");
  ok(startPosting(city, "artist").ok, "posting works without a centre");
  ticks(city, TOURISM_POST_TICKS + 2);
  ok(reserveCount(city, "artist") === 1 && postingFor(city, "artist")?.status === "applied", "a resident applies after three days");
  ok(run(city, { op: "act", tile: P(18, 36), kind: "artist" }).ok, "hire artist from that posting");
  ok((zooOf(city)?.acts ?? []).length === 1, "artist is in the park");
}

{
  const parsed = parseCommand({ type: "tourism", action: "track", home: 3, slot: 1, role: "mascot" });
  ok(parsed && parsed.type === "tourism" && parsed.action === "track" && parsed.role === "mascot", "parse track command");
  ok(parseZooOp({ op: "spost", role: "ranger" })?.op === "spost", "parse spost still names the role");
  const idle = hireAction(createCity(8, 8, { seed: 1, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 }), "ranger", 0, 0);
  ok(idle.kind === "ranger" && !idle.enabled && idle.label === "Ranger · Einsatz folgt", "idle ranger button is disabled and not a posting");
  ok(parseZooOp({ op: "spost", role: "chef" }) === null, "reject unknown role");
  ok(TOURISM_ROLE_NAME.ranger === "Ranger" && TOURISM_JOBS === 6, "labels and capacity");
  ok(JANITOR.cost === 700 && ACT_INFO.artist.cost === 500, "listed hire fees stay in the catalog but are no longer charged on hire");
  ok(MAX_ACTS === 8, "act cap unchanged");
}

{
  // Deterministic: same city, same ticks, same reserve.
  const a = town(42);
  const adult = unemployedAdults(a)[0]!;
  applyCommand(a, { type: "hire", workplace: idx(14, 9), home: adult.home, slot: adult.slot });
  applyCommand(a, { type: "tourism", action: "track", home: adult.home, slot: adult.slot, role: "mascot" });
  ticks(a, TOURISM_TRAIN_TICKS + 2);
  const b = town(42);
  const adultB = unemployedAdults(b)[0]!;
  applyCommand(b, { type: "hire", workplace: idx(14, 9), home: adultB.home, slot: adultB.slot });
  applyCommand(b, { type: "tourism", action: "track", home: adultB.home, slot: adultB.slot, role: "mascot" });
  ticks(b, TOURISM_TRAIN_TICKS + 2);
  ok(reserveCount(a, "mascot") === 1 && reserveCount(b, "mascot") === 1, "same reserve in two isolated runs");
  ok(JSON.stringify(cloneTourism(a.progress?.tourism)) === JSON.stringify(cloneTourism(b.progress?.tourism)), "tourism state is deterministic");
}

console.log(`tourism-tests: ${checks} checks ok`);
