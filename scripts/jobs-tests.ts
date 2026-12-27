/**
 * Filling jobs in one go (0.222), landmarks that pay what they promise, parks that live from their rides.
 *   npx tsx scripts/jobs-tests.ts
 */
import {
  GRID_SIZE, SERVICES, ServiceKind, Zone, applyCommand, cellIndex, cityLedger, createCity, ensureProgress, fillJobs, jobMarket, jobOpenings,
  listAdults, parkIndex, parseCommand, refreshUtilities, stepZoo, unemployedAdults, zooOf, type CityState, type Command,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
const at = (city: CityState, x: number, y: number) => cellIndex(city, x, y);
const must = (city: CityState, command: Command) => ok(applyCommand(city, command).ok, JSON.stringify(command).slice(0, 80));

function town(homes: number): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 5, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 1_000_000;
  city.wood = 1000;
  ensureProgress(city);
  must(city, { type: "road", cells: Array.from({ length: 40 }, (_, k) => at(city, 4 + k, 20)) });
  must(city, { type: "line", cells: Array.from({ length: 40 }, (_, k) => at(city, 4 + k, 22)) });
  must(city, { type: "service", index: at(city, 4, 21), kind: ServiceKind.Power });
  must(city, { type: "service", index: at(city, 5, 21), kind: ServiceKind.Water });
  must(city, { type: "build", kind: "apartments", cells: Array.from({ length: homes }, (_, k) => at(city, 8 + k, 21)) });
  must(city, { type: "build", kind: "factory", cells: [at(city, 30, 21)] });
  must(city, { type: "build", kind: "shop", cells: [at(city, 31, 21)] });
  must(city, { type: "build", kind: "farm", cells: [at(city, 32, 21)] });
  refreshUtilities(city);
  return city;
}

// 1. One workplace: every seat filled, nobody has two jobs, nothing is spent.
{
  const city = town(6);
  const factory = at(city, 30, 21);
  const seats = jobOpenings(city, factory);
  const before = unemployedAdults(city).length;
  const funds = city.funds;
  const result = applyCommand(city, { type: "staff", workplace: factory });
  ok(result.ok && result.applied.length === Math.min(seats, before), `all ${seats} seats taken (${result.applied.length})`);
  ok(jobOpenings(city, factory) === seats - result.applied.length, "no more seats than the factory has");
  ok(unemployedAdults(city).length === before - result.applied.length, "each hired person is no longer looking");
  ok(city.funds === funds, "hiring is free, like hiring one by one");
  ok(!applyCommand(city, { type: "staff", workplace: at(city, 8, 21) }).ok, "a house has no seats");
}

// 2. Whole city: everybody gets hands first, then the rest; too few people never overfill.
{
  const city = town(1);
  const market = jobMarket(city);
  const hired = fillJobs(city, -1);
  ok(hired.length === Math.min(market.open, market.seeking), `as many hired as possible (${hired.length} of ${market.open}/${market.seeking})`);
  if (market.seeking >= 3) ok(new Set(hired.map((h) => h.workplace)).size === 3, "every workplace got somebody");
  ok(new Set(hired.map((h) => `${h.home}:${h.slot}`)).size === hired.length, "nobody hired twice");
  const big = town(12);
  ok(applyCommand(big, { type: "staff", workplace: -1 }).ok, "city-wide hiring");
  ok(jobMarket(big).open === 0, "no seat left in a city with enough people");
  ok(!applyCommand(big, { type: "staff", workplace: -1 }).ok, "nothing left to fill is said so");
}

// 3. Educated people go to the shop, not to the farm.
{
  const city = town(6);
  const graduate = at(city, 8, 21);
  city.skills[graduate] = 2;
  const shop = at(city, 31, 21);
  applyCommand(city, { type: "staff", workplace: shop });
  const learned = Math.max(...listAdults(city, graduate).map((adult) => adult.education));
  if (learned > 0) ok(listAdults(city, graduate).some((adult) => adult.workplace === shop), "graduates work in the shop");
}

// 4. The same command gives the same city everywhere (solo worker, co-op server).
{
  const a = town(5);
  const b = town(5);
  fillJobs(a, -1);
  fillJobs(b, -1);
  ok(a.posts.every((post, i) => post === b.posts[i]), "deterministic");
  ok(parseCommand({ type: "staff", workplace: -1 })?.type === "staff" && parseCommand({ type: "staff", workplace: 1.5 }) === null && parseCommand({ type: "staff", workplace: -2 }) === null, "command is checked");
}

// 5. Landmarks pay the fixed sum they promise, also in a big city.
{
  const city = town(12);
  const net = (c: CityState) => { const l = cityLedger(c); return l.income - l.upkeep; };
  const before = net(city);
  city.services[at(city, 34, 24)] = ServiceKind.Wheel;
  city.revision += 1;
  const gain = net(city) - before;
  ok(Math.abs(gain - (70 - SERVICES[ServiceKind.Wheel]!.upkeep)) <= 1, `the Riesenrad brings its 70 € minus upkeep (${gain})`);
}

// 6. A park with an open ride but no animals has visitors; an empty one has none.
{
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 7, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  for (let x = 2; x < 14; x += 1) { city.zones[at(city, x, 12)] = Zone.Residential; city.levels[at(city, x, 12)] = 2; }
  city.services[at(city, 20, 12)] = ServiceKind.Tierpark;
  ensureProgress(city);
  const step = () => { for (let k = 0; k < 40; k += 1) { city.tick += 1; stepZoo(city); } };
  step();
  must(city, { type: "zoo", zoo: { op: "pbuild", kind: "path", cells: Array.from({ length: 30 }, (_, k) => parkIndex(30, 29 + k)) } });
  step();
  ok(zooOf(city)!.visitors === 0, "an empty park has no visitors");
  must(city, { type: "zoo", zoo: { op: "fplace", kind: "tower", tile: parkIndex(31, 45) } });
  const ride = zooOf(city)!.flats!.at(-1)!;
  must(city, { type: "zoo", zoo: { op: "cstate", coaster: ride.id, state: "open" } });
  step();
  ok(zooOf(city)!.visitors > 0, `an open ride draws visitors (${zooOf(city)!.visitors})`);
  ok((zooOf(city)!.rideSales ?? 0) > 0, "and they pay for it");
}

console.log(`jobs-tests: ${checks} checks ok`);
