/**
 * Achterbahnen und Preise: Stationsbau, Strecke Stück für Stück, Rückgängig, Rundkurs
 * schließen, Physik/Bewertung, Zustände, Fahrgäste und Einnahmen, Preiselastizität,
 * Stand- und Ticketpreise, Abriss, Protokoll und Spielstand-Rundreise (auch alte Stände).
 *   npx tsx scripts/coaster-tests.ts
 */
import {
  GRID_SIZE,
  PARK_INFO,
  PRICE_MAX,
  ParkCrowd,
  ENTRY_DEFAULT,
  entryFactor,
  entryFair,
  ServiceKind,
  STATION_COST,
  QUEUE_COST,
  BLUEPRINTS,
  blueprintCost,
  coasterCost,
  blueprintProblem,
  blueprintStats,
  blueprintById,
  CLIMB,
  DESCENT,
  PIECE_KINDS,
  LOOP_R,
  LOOP_TOP,
  LOOP_CROSS,
  LOOP_FOOT,
  LOOP_WEAVE,
  LOOP_PROFILE,
  TRACK_Y,
  LEVEL_H,
  MAX_LEVEL,
  PARK_TILE,
  openRun,
  pieceProblem,
  splashSpots,
  softenLifts,
  TILE,
  Zone,
  applyCommand,
  cellIndex,
  cityToSave,
  cleanCoasters,
  CAR_COST,
  CARS_MAX,
  CARS_START,
  CLEAR_LEVEL,
  closeRoute,
  blockGrid,
  coasterAtTile,
  coasterCars,
  findSupportFoot,
  loopIntendedFeet,
  loopSupportFeet,
  stationProblem,
  supportGroundOk,
  coasterLayout,
  createCity,
  ensureProgress,
  occupancy,
  parkEconomy,
  PARK_SIZE,
  parkIndex,
  parseCommand,
  priceFactor,
  priceMood,
  rateCoaster,
  rideFair,
  rideRefs,
  saveToCity,
  simulate,
  stepZoo,
  summarize,
  trackPath,
  walkable,
  zooOf,
  type CityState,
  type Coaster,
  type CrowdEvent,
  type PieceKind,
  type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}
const P = parkIndex;
const zoo = (city: CityState) => zooOf(city)!;
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });
const ticks = (city: CityState, n: number) => { for (let k = 0; k < n; k += 1) { city.tick += 1; stepZoo(city); } };
const line = (x0: number, y0: number, x1: number, y1: number) => {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
};

/** Town with a Tierpark, paths along y = 8 and x = 20, one savanne with zebras and two stands. */
function park(seed = 7): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 500_000;
  // Seit 0.82 (Bergwerk) brauchen Station und Schienen Stahl; der Startvorrat von 40 reicht für diese Teststrecke mit Looping nicht.
  city.steel = 160;
  ensureProgress(city);
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => cellIndex(city, x + 2, 10)) }).ok, "road");
  for (let x = 2; x < 14; x += 1) { const i = cellIndex(city, x, 12); city.zones[i] = Zone.Residential; city.levels[i] = 2; }
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 20, 12), kind: ServiceKind.Tierpark }).ok, "Tierpark");
  const mid = PARK_SIZE >> 1;
  ok(run(city, { op: "pbuild", kind: "path", cells: [...line(20, 4, 20, PARK_SIZE - 3), ...line(20, PARK_SIZE - 3, mid, PARK_SIZE - 3), ...line(mid, PARK_SIZE - 5, mid, PARK_SIZE - 2)] }).ok, "main path");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(8, 8, 32, 8) }).ok, "cross path");
  ok(run(city, { op: "pbuild", kind: "savanne", cells: [P(21, 27)] }).ok, "savanne");
  for (const species of ["zebra", "zebra", "giraffe"]) ok(run(city, { op: "buy", cell: P(21, 27), species, origin: "breeder" }).ok, `buy ${species}`);
  ok(run(city, { op: "pbuild", kind: "food", cells: [P(19, 20)] }).ok, "food stand");
  ok(run(city, { op: "pbuild", kind: "drink", cells: [P(19, 22)] }).ok, "drink stand");
  ticks(city, 4);
  return city;
}

const STATION = P(12, 7);
const TRACK: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down", "loop", "left", "straight", "left"];

/** Station + track + closed + tested + open. Returns the coaster. */
function coaster(city: CityState): Coaster {
  ok(run(city, { op: "cstation", tile: STATION, dir: 1 }).ok, "station");
  const c = zoo(city).coasters!.at(-1)!;
  for (const piece of TRACK) ok(run(city, { op: "cpiece", coaster: c.id, piece }).ok, `piece ${piece}`);
  ok(run(city, { op: "cclose", coaster: c.id }).ok, "close");
  ok(run(city, { op: "cstate", coaster: c.id, state: "test" }).ok, "test run");
  ok(run(city, { op: "cstate", coaster: c.id, state: "open" }).ok, "open");
  return c;
}

// 1. Station: free grass is enough (path may come later), costs money, occupies tiles.
{
  const city = park();
  const far = run(city, { op: "cstation", tile: P(5, 30), dir: 1 });
  ok(far.ok, `station away from paths allowed (${far.reason ?? "ok"})`);
  ok((zoo(city).coasters![0].queue?.length ?? 0) === 0, "no auto-queue without a nearby path");
  ok(run(city, { op: "cdelete", coaster: zoo(city).coasters![0].id }).ok, "remove far station");
  ok(!run(city, { op: "cstation", tile: P(19, 7), dir: 1 }).ok, "station over a path rejected");
  const funds = city.funds;
  ok(run(city, { op: "cstation", tile: STATION, dir: 1 }).ok, "station next to the path");
  const qlen = zoo(city).coasters![0].queue?.length ?? 0;
  ok(qlen >= 3 && funds - city.funds === STATION_COST + qlen * QUEUE_COST, `station cost incl. queue line (${qlen} tiles)`);
  const c = zoo(city).coasters![0];
  ok(c.state === "closed" && c.pieces.length === 0, "new coaster closed, empty");
  const grid = occupancy(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters));
  ok([P(12, 7), P(13, 7), P(14, 7)].every((t) => grid[t] === TILE.coaster), "station tiles occupied");
  ok(coasterAtTile(zoo(city).coasters, P(13, 7))?.id === c.id, "coasterAtTile finds it");
  ok(!run(city, { op: "pbuild", kind: "bench", cells: [P(13, 7)] }).ok, "no bench on the station");
  ok(c.cars === CARS_START && coasterCars(c) === 1, "new station starts with one small car");
}

// 1b. Train upgrades: start small, buy trailers for more seats.
{
  const city = park();
  ok(run(city, { op: "cstation", tile: STATION, dir: 1 }).ok, "station for train upgrade");
  const c = zoo(city).coasters![0];
  ok(coasterCars(c) === CARS_START, "starts with one car");
  const funds = city.funds;
  ok(run(city, { op: "cstyle", coaster: c.id, cars: 2 }).ok, "buy first trailer");
  ok(coasterCars(c) === 2 && funds - city.funds === CAR_COST, `trailer costs ${CAR_COST}`);
  ok(run(city, { op: "cstyle", coaster: c.id, cars: CARS_MAX }).ok, "grow to max train");
  ok(coasterCars(c) === CARS_MAX && rideRefs(zoo(city).coasters)[0].cars === CARS_MAX, "max cars reached");
  const afterBuy = city.funds;
  ok(run(city, { op: "cstyle", coaster: c.id, cars: 1 }).ok, "uncouple back to one car");
  ok(coasterCars(c) === 1 && city.funds === afterBuy, "removing cars is free");
}

// 2. Building piece by piece, undo refunds, impossible pieces are rejected.
{
  const city = park();
  run(city, { op: "cstation", tile: STATION, dir: 1 });
  const id = zoo(city).coasters![0].id;
  const r = run(city, { op: "cpiece", coaster: id, piece: "down" });
  ok(!r.ok, `drop at ground level rejected (${r.reason})`);
  const before = city.funds;
  ok(run(city, { op: "cpiece", coaster: id, piece: "straight" }).ok && run(city, { op: "cpiece", coaster: id, piece: "up" }).ok, "straight + lift");
  ok(before - city.funds === 60 + 120, "piece costs");
  const lay = coasterLayout(zoo(city).coasters![0]);
  ok(lay.cursor.h === 1 && !lay.closed && lay.valid === 2, `cursor one level up (${JSON.stringify(lay.cursor)})`);
  ok(run(city, { op: "cundo", coaster: id }).ok && city.funds === before - 60, "undo refunds the last piece in full");
  // Turning south runs into the cross path at ground level.
  ok(run(city, { op: "cpiece", coaster: id, piece: "right" }).ok, "right turn (south)");
  const blocked = run(city, { op: "cpiece", coaster: id, piece: "straight" });
  ok(!blocked.ok, `low track over a path rejected (${blocked.reason})`);
  ok(!run(city, { op: "cstate", coaster: id, state: "test" }).ok, "no test run on an open circuit");
}

// 3. Closing the circuit, physics and ratings, states.
{
  const city = park();
  run(city, { op: "cstation", tile: STATION, dir: 1 });
  const id = zoo(city).coasters![0].id;
  for (const piece of TRACK) run(city, { op: "cpiece", coaster: id, piece });
  const c = zoo(city).coasters![0];
  const grid = blockGrid(zoo(city).park!, zoo(city).habitats, zoo(city).coasters!, id);
  const route = closeRoute(c, grid);
  ok(route && route.length > 0, `closeRoute finds a way back (${route?.length})`);
  ok(run(city, { op: "cstate", coaster: id, state: "open" }).reason === "coaster_open", "cannot open an unclosed track");
  ok(run(city, { op: "cclose", coaster: id }).ok, "cclose");
  ok(coasterLayout(c).closed, "circuit closed");
  ok(run(city, { op: "cclose", coaster: id }).reason === "coaster_closed", "closing twice is rejected");
  ok(run(city, { op: "cstate", coaster: id, state: "open" }).reason === "coaster_untested", "open needs a test run");
  const path = trackPath(c);
  ok(path.closed && path.length > 20, `track path closed (${path.length.toFixed(1)})`);
  const ride = simulate(path);
  const kmh = Math.max(...ride.speed) * 1.8 * 3.6;
  ok(ride.ok && kmh > 25 && kmh < 110 && ride.lapSec > 5, `train completes the lap (${kmh.toFixed(0)} km/h, ${ride.lapSec.toFixed(1)} s)`);
  ok(run(city, { op: "cstate", coaster: id, state: "test" }).ok, "test run");
  const stats = c.stats!;
  ok(stats.excitement > 2 && stats.excitement <= 10 && stats.intensity > 2 && stats.intensity <= 10 && stats.nausea > 0 && stats.nausea <= 10, `ratings in range (E ${stats.excitement} I ${stats.intensity} N ${stats.nausea})`);
  ok(stats.loops === 1, "one loop counted");
  const bare = rateCoaster(c, 0)!;
  const pretty = rateCoaster(c, 12)!;
  ok(pretty.excitement > bare.excitement && pretty.intensity === bare.intensity, `scenery raises excitement only (${bare.excitement} → ${pretty.excitement})`);
  const flat = rateCoaster({ station: STATION, dir: 1, pieces: c.pieces.map((p): PieceKind => (p === "loop" ? "straight" : p)) }, 0);
  ok(!flat || flat.intensity < bare.intensity, "a loop makes it more intense");
  ok(run(city, { op: "cstate", coaster: id, state: "open" }).ok && c.state === "open", "opened");
  // Editing the track closes it and drops the rating.
  ok(run(city, { op: "cundo", coaster: id }).ok && c.state === "closed" && !c.stats, "edit → closed, untested");
}

// 4. A loop right after the station stalls (no speed) → the test run fails.
{
  const city = park();
  run(city, { op: "cstation", tile: STATION, dir: 1 });
  const id = zoo(city).coasters![0].id;
  const early = run(city, { op: "cpiece", coaster: id, piece: "loop" });
  ok(!early.ok && early.reason === "coaster_slow", `building a loop with no speed is refused (${early.reason})`);
  // Old saves can still hold such a track: the test run catches it.
  zoo(city).coasters![0].pieces = ["loop", "left", "straight", "left"];
  run(city, { op: "cclose", coaster: id });
  const c = zoo(city).coasters![0];
  if (coasterLayout(c).closed) {
    const r = run(city, { op: "cstate", coaster: id, state: "test" });
    ok(!r.ok && r.reason === "coaster_stall", `stall detected (${r.reason})`);
  } else ok(true, "stall track could not be closed here (skipped)");
}

// 5. Price elasticity.
{
  ok(priceFactor(4, 4) === 1, "fair price → factor 1");
  ok(priceFactor(2, 4) > 1 && priceFactor(2, 4) < 1.25, "cheap → a few more buyers");
  ok(priceFactor(6, 4) < 0.5 && priceFactor(8, 4) === 0, "overpriced → fewer, 2× → nobody");
  ok(priceMood(3, 4) === "cheap" && priceMood(4, 4) === "fair" && priceMood(5.5, 4) === "pricey" && priceMood(8, 4) === "rip", "price moods");
  let best = 0;
  let bestPrice = 0;
  for (let p = 1; p <= 10; p += 1) { const revenue = p * priceFactor(p, 4); if (revenue > best) { best = revenue; bestPrice = p; } }
  ok(bestPrice >= 4 && bestPrice <= 5, `revenue peaks near the fair price (${bestPrice} €)`);
  ok(rideFair(0) === 1 && rideFair(5) === 6 && rideFair(10) === 10, "fair ride price grows with excitement");
  const city = park();
  const z = zoo(city);
  const summary = summarize(z.park!, z.habitats);
  const fair = parkEconomy(summary, 30, 80, 2);
  const food = summary.spots.food[0].tile;
  const rip = parkEconomy(summary, 30, 80, 2, { [food]: 12 });
  const cheap = parkEconomy(summary, 30, 80, 2, { [food]: 2 });
  const ripFood = rip.stands.find((s) => s.tile === food)!;
  ok(ripFood.customers === 0 && ripFood.mood === "rip", "12 € fries: nobody buys");
  ok(rip.satisfaction < fair.satisfaction, `rip-off lowers satisfaction (${fair.satisfaction} → ${rip.satisfaction})`);
  ok(cheap.satisfaction >= fair.satisfaction, "bargains do not hurt satisfaction");
  ok(cheap.stands.find((s) => s.tile === food)!.customers > fair.stands.find((s) => s.tile === food)!.customers, "cheap → more customers");
}

// 6. Price commands: stands and tickets, clamped, default removes the override.
{
  const city = park();
  const z = zoo(city);
  ok(run(city, { op: "sprice", tile: P(19, 20), price: 7 }).ok && z.prices?.[P(19, 20)] === 7, "stand price set");
  ok(!run(city, { op: "sprice", tile: P(18, 20), price: 7 }).ok, "price only on stands");
  ok(run(city, { op: "sprice", tile: P(19, 20), price: PARK_INFO.food.price }).ok && z.prices?.[P(19, 20)] === undefined, "default price removes the override");
  ok(parseCommand({ type: "zoo", zoo: { op: "sprice", tile: P(19, 20), price: PRICE_MAX + 1 } }) === null, "price above max rejected by the protocol");
  const c = coaster(city);
  ok(run(city, { op: "cprice", coaster: c.id, price: 9 }).ok && c.price === 9, "ticket price set");
  ok(c.state === "open", "price change keeps the ride open");
  // Removing a stand drops its price.
  run(city, { op: "sprice", tile: P(19, 22), price: 1 });
  run(city, { op: "pclear", cells: [P(19, 22)] });
  ticks(city, 1);
  ok(z.prices?.[P(19, 22)] === undefined || summarize(z.park!, z.habitats).spots.drink.length === 0, "cleared stand: price no longer used");
}

// 7. Riders and revenue; closed rides earn nothing; overpriced rides lose riders.
{
  const city = park();
  const z = zoo(city);
  const c = coaster(city);
  ticks(city, 30);
  ok(c.riders > 0 && c.revenue > 0 && (z.rideSales ?? 0) > 0, `riders ${c.riders.toFixed(0)}, revenue ${c.revenue.toFixed(0)} €`);
  ok(z.income >= (z.rideSales ?? 0), "ride sales count as income");
  const riders = c.riders;
  run(city, { op: "cprice", coaster: c.id, price: PRICE_MAX });
  ticks(city, 10);
  ok(c.riders - riders < 1, "nobody pays 30 € for a small coaster");
  run(city, { op: "cstate", coaster: c.id, state: "closed" });
  const r2 = c.riders;
  ticks(city, 10);
  ok(c.riders === r2 && (z.rideSales ?? 0) === 0, "closed ride: no riders");
}

// 8. Crowd: open rides draw visitors, reactions include moods; overpricing → "pricey".
{
  const city = park();
  const z = zoo(city);
  const c = coaster(city);
  const crowd = new ParkCrowd(3);
  crowd.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices);
  const events: CrowdEvent[] = [];
  for (let k = 0; k < 6000; k += 1) events.push(...crowd.update(0.05, 30));
  const rides = events.filter((e) => e.type === "ride");
  ok(rides.length > 3, `visitors ride (${rides.length})`);
  run(city, { op: "cprice", coaster: c.id, price: 25 });
  const crowd2 = new ParkCrowd(3);
  crowd2.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices);
  const pricey: CrowdEvent[] = [];
  for (let k = 0; k < 6000; k += 1) pricey.push(...crowd2.update(0.05, 30));
  const moods = pricey.filter((e) => e.type === "ride").map((e) => (e as Extract<CrowdEvent, { type: "ride" }>).mood);
  ok(moods.length > 0 && moods.every((m) => m === "pricey"), `25 € ticket: "Zu teuer" (${moods.length})`);
  // Stand refusals.
  run(city, { op: "sprice", tile: P(19, 20), price: 14 });
  const crowd3 = new ParkCrowd(5);
  crowd3.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices);
  const buys: CrowdEvent[] = [];
  for (let k = 0; k < 6000; k += 1) buys.push(...crowd3.update(0.05, 30));
  const food = buys.filter((e) => e.type === "buy" && e.tile === P(19, 20)) as Extract<CrowdEvent, { type: "buy" }>[];
  ok(food.length === 0 || food.every((e) => e.refused), `14 € food: refused (${food.length})`);
}

// 9. Delete: half refund, tiles free; pclear on the station removes the coaster.
{
  const city = park();
  const c = coaster(city);
  const funds = city.funds;
  ok(run(city, { op: "cdelete", coaster: c.id }).ok, "delete");
  ok(city.funds > funds && zoo(city).coasters!.length === 0, "half refund, coaster gone");
  ok(walkable(occupancy(zoo(city).park!, zoo(city).habitats, [])[P(19, 8)]) && occupancy(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters))[P(13, 7)] !== TILE.coaster, "tiles free again");
  coaster(city);
  ok(run(city, { op: "pclear", cells: [P(13, 7)] }).ok && zoo(city).coasters!.length === 0, "bulldozing the station removes the coaster");
}

// 10. Protocol.
{
  const parse = (zoo: unknown) => parseCommand({ type: "zoo", zoo });
  ok(parse({ op: "cstation", tile: STATION, dir: 1 }) !== null && parse({ op: "cstation", tile: STATION, dir: 4 }) === null, "cstation parse");
  ok(parse({ op: "cpiece", coaster: 1, piece: "loop" }) !== null && parse({ op: "cpiece", coaster: 1, piece: "corkscrew" }) === null, "cpiece parse");
  ok(parse({ op: "cstate", coaster: 1, state: "open" }) !== null && parse({ op: "cstate", coaster: 1, state: "broken" }) === null, "cstate parse");
  ok(parse({ op: "cprice", coaster: 1, price: 3.5 }) === null && parse({ op: "cprice", coaster: 1, price: -1 }) === null, "cprice parse");
  ok(["cundo", "cclose", "cdelete"].every((op) => parse({ op, coaster: 2 }) !== null && parse({ op, coaster: "x" }) === null), "coaster op parse");
}

// 11. Save round trip, old saves, sanitizing.
{
  const city = park();
  const c = coaster(city);
  run(city, { op: "cprice", coaster: c.id, price: 7 });
  run(city, { op: "sprice", tile: P(19, 20), price: 3 });
  ticks(city, 5);
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Bahn"))))!;
  const lz = zoo(loaded);
  const lc = lz.coasters![0];
  ok(lc && lc.id === c.id && lc.pieces.join() === c.pieces.join() && lc.state === "open" && lc.price === 7, "coaster survives save/load");
  ok(lc.stats && Math.abs(lc.stats.excitement - c.stats!.excitement) < 1e-9, "ratings survive");
  ok(lz.prices?.[P(19, 20)] === 3, "stand price survives");
  ok(run(loaded, { op: "cprice", coaster: lc.id, price: 6 }).ok && lc.price === 6, "loaded coaster still accepts commands");
  // Old save without coasters/prices.
  const plain = park(9);
  const old = JSON.parse(JSON.stringify(cityToSave(plain, "Alt")));
  const raw = old.progress?.zoo ?? old.zoo;
  if (raw) { delete raw.coasters; delete raw.coasterSeq; delete raw.prices; delete raw.rideSales; }
  const oldCity = saveToCity(old)!;
  ok(oldCity && (zoo(oldCity).coasters ?? []).length === 0, "old save loads without coasters");
  ticks(oldCity, 3);
  ok(zoo(oldCity).visitors >= 0, "old save keeps running");
  // Garbage is cleaned.
  const z = zoo(city);
  const junk = cleanCoasters([{ id: 9, station: STATION, dir: 7, pieces: ["x"] }, { id: "a" }, null, { id: 3, station: P(30, 30), dir: 1, pieces: ["straight", "loop", "bogus"], state: "open", price: 999 }], z.park, z.habitats);
  ok(junk.every((c) => c.price <= PRICE_MAX && c.pieces.every((p) => ["straight", "left", "right", "up", "down", "loop"].includes(p))), `junk coasters sanitized (${junk.length} kept)`);
  ok(junk.every((c) => c.state === "closed" || !!c.stats), "an untested coaster is never open after load");
}

// 12. Queue line: survives the whole build, save round trip, cqueue ops, rejections.
{
  const city = park();
  const c = coaster(city);
  const q = zoo(city).coasters![0].queue ?? [];
  ok(q.length >= 3, `queue survives building, closing and opening (${q.length} tiles)`);
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Schlange"))))!;
  ok(zoo(loaded).coasters![0].queue?.join() === q.join(), "queue survives save/load");
  const funds = city.funds;
  ok(run(city, { op: "cqueue", coaster: c.id, tiles: [] }).ok && !zoo(city).coasters![0].queue && city.funds === funds + q.length * QUEUE_COST, "cqueue [] removes it and refunds");
  ok(run(city, { op: "cqueue", coaster: c.id }).ok && (zoo(city).coasters![0].queue?.length ?? 0) >= 3, "cqueue auto rebuilds it");
  const bad = run(city, { op: "cqueue", coaster: c.id, tiles: [P(30, 30), P(31, 30)] });
  ok(!bad.ok, `a queue far from the station is rejected (${bad.reason})`);
  ok(!run(city, { op: "cqueue", coaster: 999 }).ok, "cqueue on unknown coaster rejected");
  ok(parseCommand({ type: "zoo", zoo: { op: "cqueue", coaster: 1, tiles: Array.from({ length: 40 }, (_, k) => k) } }) === null, "an over-long queue is not parsed");
}

// 13. Crowd queue: visitors line up, board in batches, ride and get off; stand queues form.
{
  const city = park();
  const c = coaster(city);
  const z = zoo(city);
  const crowd = new ParkCrowd(3);
  crowd.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices);
  let rides = 0, maxq = 0, maxr = 0;
  for (let k = 0; k < 5000; k += 1) {
    for (const e of crowd.update(0.05, 30)) if (e.type === "ride" && e.mood !== "pricey") rides += 1;
    maxq = Math.max(maxq, crowd.queueLength(c.id));
    maxr = Math.max(maxr, crowd.riding(c.id));
  }
  ok(maxq >= 3, `visitors queue up (max ${maxq})`);
  ok(maxr >= 2 && maxr <= 16, `a batch boards the cars (max ${maxr} seated)`);
  ok(rides > 5, `riders get off and react (${rides} rides)`);
  ok(crowd.hasQueue(c.id), "ride has a queue line");
  // Removing the queue line while people stand in it must not crash and releases them.
  ok(run(city, { op: "cqueue", coaster: c.id, tiles: [] }).ok, "queue removed live");
  crowd.setLayout(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters), zoo(city).prices);
  for (let k = 0; k < 200; k += 1) crowd.update(0.05, 30);
  ok(crowd.queueLength(c.id) === 0, "people leave a removed queue line");
  // Closing the ride frees everybody.
  ok(run(city, { op: "cstate", coaster: c.id, state: "closed" }).ok, "close ride");
  crowd.setLayout(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters), zoo(city).prices);
  for (let k = 0; k < 40; k += 1) crowd.update(0.05, 30);
  ok(crowd.queueLength(c.id) === 0 && crowd.riding(c.id) === 0, "closing the ride empties queue and cars");
}

// 14. Queue economy and entrance price elasticity.
{
  const city = park();
  coaster(city);
  const base = parkEconomy(summarize(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters)), 60, 60, 3);
  ok(base.entry.price === ENTRY_DEFAULT && Math.abs(base.entry.factor - 1) < 1e-9, "default entrance price is neutral");
  const fair = entryFair(summarize(zoo(city).park!, zoo(city).habitats, rideRefs(zoo(city).coasters)), 3);
  ok(fair > ENTRY_DEFAULT - 1 && fair <= 24, `fair price grows with park attractiveness (${fair} €)`);
  ok(entryFactor(30, 6) < entryFactor(4, 6) && entryFactor(1, 6) >= entryFactor(4, 6), "expensive lowers, cheap raises demand");
  ticks(city, 20);
  const normal = zoo(city).visitors;
  ok(run(city, { op: "eprice", price: 24 }).ok && zoo(city).entry === 24, "eprice set");
  ticks(city, 20);
  const dear = zoo(city).visitors;
  ok(dear < normal, `expensive entrance → fewer visitors (${normal} → ${dear})`);
  ok(run(city, { op: "eprice", price: 1 }).ok, "cheap");
  ticks(city, 20);
  ok(zoo(city).visitors > dear, `cheap entrance → more visitors (${dear} → ${zoo(city).visitors})`);
  ok(parseCommand({ type: "zoo", zoo: { op: "eprice", price: -3 } }) === null && parseCommand({ type: "zoo", zoo: { op: "eprice", price: PRICE_MAX + 1 } }) === null, "invalid prices are not parsed");
  ok(parseCommand({ type: "zoo", zoo: { op: "eprice", price: "x" } }) === null, "garbage price not parsed");
  {
    const z = zoo(city);
    const sm = summarize(z.park!, z.habitats, rideRefs(z.coasters));
    const gates = (price: number) => {
      const crowd = new ParkCrowd(11);
      crowd.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices, { price, fair: 6 });
      let refused = 0, entered = 0;
      for (let k = 0; k < 6000; k += 1) for (const e of crowd.update(0.05, 40)) if (e.type === "gate") refused += 1;
      entered = crowd.walkers.length;
      return { refused, entered };
    };
    const dearGate = gates(24), fairGate = gates(6);
    ok(sm && dearGate.refused > fairGate.refused + 3, `crowd turns people away at an expensive gate (${dearGate.refused} vs ${fairGate.refused})`);
  }
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Eintritt"))))!;
  ok(zoo(loaded).entry === 1, "entrance price survives save/load");
  ok(run(city, { op: "eprice", price: ENTRY_DEFAULT }).ok && zoo(city).entry === undefined, "default price clears the field");
  const old = JSON.parse(JSON.stringify(cityToSave(park(9), "Alt")));
  const raw = old.progress?.zoo ?? old.zoo;
  if (raw) delete raw.entry;
  ok(zoo(saveToCity(old)!).entry === undefined, "old save without entry loads");
}

// 15. Wide path: a two-tile avenue stays walkable for the crowd.
{
  const city = park();
  ok(run(city, { op: "pbuild", kind: "path", cells: [...line(9, 15, 31, 15), ...line(9, 16, 31, 16)] }).ok, "2-wide avenue");
  for (const [kind, cell] of [["food", P(9, 14)], ["drink", P(31, 17)], ["souvenir", P(31, 14)], ["toilet", P(9, 17)]] as const) ok(run(city, { op: "pbuild", kind, cells: [cell] }).ok, `${kind} at the avenue`);
  const z = zoo(city);
  const crowd = new ParkCrowd(5);
  crowd.setLayout(z.park!, z.habitats, rideRefs(z.coasters), z.prices);
  const seen = new Set<number>();
  for (let k = 0; k < 9000; k += 1) {
    crowd.update(0.05, 80);
    for (const w of crowd.walkers) {
      const t = Math.floor(w.y);
      if (t === 15 || t === 16) seen.add(t);
    }
  }
  ok(seen.size === 2, `walkers use both lanes of a wide path (${[...seen]})`);
}

// 16. Ready-made coasters (Vorlagen): five proven circuits, placed whole with rotation.
{
  ok(BLUEPRINTS.length >= 3 && BLUEPRINTS.length <= 7, `3-7 layouts (${BLUEPRINTS.length})`);
  ok(new Set(BLUEPRINTS.map((bp) => bp.name)).size === BLUEPRINTS.length && new Set(BLUEPRINTS.map((bp) => bp.id)).size === BLUEPRINTS.length, "unique names and ids");
  const empty = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.grass);
  const seenStats = new Set<string>();
  for (const bp of BLUEPRINTS) {
    const stats = blueprintStats(bp);
    ok(stats && stats.excitement > 0 && stats.nausea >= 0 && stats.intensity > 0, `${bp.name}: ratings`);
    seenStats.add(`${stats!.excitement}/${stats!.intensity}/${stats!.nausea}`);
    ok(blueprintCost(bp) === coasterCost(bp), `${bp.name}: cost = station + pieces`);
    for (let dir = 0; dir < 4; dir += 1) {
      const where = P(20, 20);
      const lay = coasterLayout({ station: where, dir, pieces: bp.pieces }, empty);
      ok(lay.closed && !lay.error && lay.valid === bp.pieces.length, `${bp.name} closes in every rotation (${dir})`);
      const rated = rateCoaster({ station: where, dir, pieces: bp.pieces }, 0);
      ok(rated && rated.excitement === stats!.excitement, `${bp.name}: same ratings rotated (${dir})`);
    }
    ok(blueprintProblem(empty, P(0, 0), 3, bp) !== null, `${bp.name}: edge rejected`);
  }
  ok(seenStats.size === BLUEPRINTS.length, "layouts differ in their ratings");

  const city = park(11);
  const z = zoo(city);
  const bp = blueprintById("familie")!;
  // Property: wherever the command is accepted the whole circuit stands on free ground; wherever it is refused nothing changed.
  const before = city.funds;
  const grid = blockGrid(z.park!, z.habitats, z.coasters ?? []);
  const raw = JSON.stringify(cityToSave(city, "Klon"));
  let placed = 0;
  let refused = 0;
  for (let tile = 0; tile < 1600; tile += 3) {
    for (let dir = 0; dir < 4; dir += 1) {
      const copy = saveToCity(JSON.parse(raw))!;
      const problem = blueprintProblem(grid, tile, dir, bp);
      const res = run(copy, { op: "cblueprint", bp: bp.id, tile, dir });
      ok(res.ok === (problem === null), `command agrees with the preview check at ${tile}/${dir}`);
      if (res.ok) {
        placed += 1;
        const c = zoo(copy).coasters!.at(-1)!;
        const lay = coasterLayout(c, grid);
        ok(lay.closed && lay.valid === c.pieces.length, "placed circuit is closed and fits the free ground");
        ok(lay.tiles.every((t) => grid[t.tile] === TILE.grass || (grid[t.tile] === TILE.path && t.low >= 2)), "no habitat, object or stand under the track");
        ok(copy.funds < before && c.state === "closed" && c.stats, "paid and rated, still closed");
      } else {
        refused += 1;
        ok(copy.funds === before && (zoo(copy).coasters?.length ?? 0) === 0, "refused: nothing built, nothing paid");
      }
    }
  }
  ok(placed >= 5 && refused > 20, `both outcomes happen (${placed} placed, ${refused} refused)`);

  // Concrete: next to the cross path, then open without a test run.
  const spot = P(10, 9);
  ok(blueprintProblem(grid, spot, 1, bp) === null, "spot beside the path fits");
  const funds = city.funds;
  ok(run(city, { op: "cblueprint", bp: "familie", tile: spot, dir: 1 }).ok, "place Familienflitzer");
  const made = zoo(city).coasters!.at(-1)!;
  ok(made.name === "Familienflitzer" && made.pieces.join() === bp.pieces.join() && made.dir === 1 && made.station === spot, "name, pieces, rotation");
  ok(funds - city.funds >= blueprintCost(bp) && funds - city.funds <= blueprintCost(bp) + 12 * QUEUE_COST, `cost charged (${funds - city.funds})`);
  ok(run(city, { op: "cstate", coaster: made.id, state: "open" }).ok, "opens straight away");
  ok(!run(city, { op: "cblueprint", bp: "familie", tile: spot, dir: 1 }).ok, "same place twice refused");
  // Overlapping an existing habitat is refused.
  const hab = z.habitats[0];
  ok(hab && !run(city, { op: "cblueprint", bp: "looping", tile: hab.anchor + P(1, 1), dir: 1 }).ok, "inside a habitat refused");
  // Poor: refused, nothing charged.
  const poor = park(12);
  poor.funds = 1000;
  ok(!run(poor, { op: "cblueprint", bp: "berg", tile: spot, dir: 1 }).ok && poor.funds === 1000, "too poor refused");
  // Save round trip and protocol.
  const loaded = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Vorlage"))))!;
  const back = zoo(loaded).coasters!.find((c) => c.name === "Familienflitzer")!;
  ok(back && back.pieces.join() === made.pieces.join() && back.state === "open" && back.stats && back.stats.excitement === made.stats!.excitement, "save keeps pieces, state and ratings");
  ok(parseCommand({ type: "zoo", zoo: { op: "cblueprint", bp: "familie", tile: 5, dir: 2 } }) !== null, "cblueprint parses");
  for (const bad of [{ bp: "nope", tile: 5, dir: 2 }, { bp: "familie", tile: 5, dir: 4 }, { bp: "familie", tile: PARK_SIZE * PARK_SIZE, dir: 0 }, { bp: 3, tile: 5, dir: 0 }, { tile: 5, dir: 0 }]) {
    ok(parseCommand({ type: "zoo", zoo: { op: "cblueprint", ...bad } }) === null, `bad cblueprint rejected ${JSON.stringify(bad)}`);
  }
}

// 17. RCT-style building: slopes, banking, momentum, reasons, auto-complete.
{
  const parse = (zoo: unknown) => parseCommand({ type: "zoo", zoo });
  const base = { station: P(12, 7), dir: 1, pieces: [] as PieceKind[] };
  const withP = (pieces: PieceKind[]) => ({ ...base, pieces });
  const empty = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.grass);
  ok(PIECE_KINDS.length === 18 && PIECE_KINDS.slice(0, 6).join() === "straight,left,right,up,down,loop" && PIECE_KINDS.slice(12).join() === "rleft,rright,fleft,fright,uleft,uright", "old piece kinds keep their place, sloped curves follow");
  // Geometry: levels per piece.
  const levels = (pieces: PieceKind[]) => coasterLayout(withP(pieces)).cursor.h;
  ok(levels(["up", "up", "up", "up", "up", "up"]) === 6 && levels(["up", "up", "rise2", "rise"]) === 5, "climbs add 1 / 2 / 1 levels");
  ok(levels(["up", "up", "up", "up", "up", "up", "fall"]) === 5 && levels(["up", "up", "up", "up", "up", "up", "down"]) === 4 && levels(["up", "up", "up", "up", "up", "up", "plunge"]) === 3, "falls remove 1 / 2 / 3 levels");
  ok(coasterLayout(withP(["plunge"])).error === "coaster_low" && coasterLayout(withP([...Array.from({ length: MAX_LEVEL }, () => "up" as const), "rise"])).error === "coaster_high", "no fall at the ground, no climb above the highest level");
  // Banking: same tiles, less lateral force.
  ok(coasterLayout(withP(["bleft", "bright"])).tiles.map((t) => t.tile).join() === coasterLayout(withP(["left", "right"])).tiles.map((t) => t.tile).join(), "banked curves cover the same tiles");
  const lat = (pieces: PieceKind[]) => rateCoaster(withP(pieces), 0)?.latG ?? -1;
  const plain: PieceKind[] = [...blueprintById("berg")!.pieces];
  const banked = plain.map((p): PieceKind => (p === "right" ? "bright" : p));
  ok(coasterLayout(withP(plain)).closed && coasterLayout(withP(banked)).closed, "both circuits close");
  ok(lat(banked) < lat(plain), `banking lowers lateral g (${lat(plain)} → ${lat(banked)})`);
  // Momentum: an unpowered climb needs speed.
  ok(pieceProblem(withP([]), "rise", empty) === "coaster_slow", "hill right behind the station: too little speed");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down", "straight"]), "rise", empty) === null, "hill after a drop works");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down", "straight"]), "rise2", empty) === null, "steep hill after a drop works");
  const run1 = openRun(trackPath(withP(["up", "up", "up", "up", "down", "down", "straight"])));
  ok(run1.stallAt < 0 && run1.end > 3.1, `speed after the drop ${run1.end.toFixed(1)}`);
  let hills = 0;
  const long: PieceKind[] = ["up", "up", "up", "up", "down", "down", "straight"];
  while (pieceProblem(withP([...long, ...Array<PieceKind>(hills).fill("rise")]), "rise", empty) === null && hills < 8) hills += 1;
  ok(hills >= 1 && hills < 8, `climbing without a drop eventually stalls (${hills} hills in a row)`);
  // Chain lifts only where they belong.
  ok(pieceProblem(withP([]), "up", empty) === null && pieceProblem(withP(["up", "up"]), "up", empty) === null, "chain lift fine at the start");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down", "straight"]), "up", empty) === "coaster_chain", "no chain lift when the train has speed");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down"]), "rise", empty) === "coaster_steep", "valley kink after a steep drop refused");
  ok(pieceProblem(withP(["up", "up", "up", "up", "fall"]), "rise", empty) === null, "gentle fall then climb is fine");
  // Sloped and chain-lift curves: same footprint as a level curve, height like rise/fall/up, chain pulls on lift curves.
  ok(coasterLayout(withP(["rleft"])).cursor.h === 1 && coasterLayout(withP(["uleft"])).cursor.h === 1, "rise and lift curves climb one level");
  ok(coasterLayout(withP(["up", "up", "fleft"])).cursor.h === 1, "fall curve drops one level");
  ok(coasterLayout(withP(["left"])).cursor.dir === coasterLayout(withP(["rleft"])).cursor.dir && coasterLayout(withP(["left"])).cursor.dir === coasterLayout(withP(["uleft"])).cursor.dir, "sloped curves turn like a level curve");
  ok(coasterLayout(withP(["left"])).tiles.map((t) => t.tile).join() === coasterLayout(withP(["uleft"])).tiles.map((t) => t.tile).join(), "lift curve covers the same tiles as a level curve");
  ok(pieceProblem(withP([]), "rleft", empty) === "coaster_slow", "unpowered rise curve behind the station is too slow");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down", "straight"]), "rleft", empty) === null, "rise curve after a drop works");
  ok(pieceProblem(withP([]), "uleft", empty) === null && pieceProblem(withP(["up", "up"]), "uright", empty) === null, "chain-lift curve fine at the start");
  ok(pieceProblem(withP(["up", "up", "up", "up", "down", "down", "straight"]), "uleft", empty) === "coaster_chain", "no chain-lift curve when the train has speed");
  const liftCurve = trackPath(withP(["uleft"])).points.filter((p) => p.piece === 0);
  ok(liftCurve.some((p) => p.lift) && liftCurve.filter((p) => p.lift).length >= 4, "chain-lift curve samples have lift flags for the train and the chain mesh");
  const ys = liftCurve.map((p) => p.y);
  ok(ys[ys.length - 1] - ys[0] > 0.8, "chain-lift curve actually climbs");
  ok(parse({ op: "cpiece", coaster: 1, piece: "uleft" }) !== null && parse({ op: "cpiece", coaster: 1, piece: "rleft" }) !== null && parse({ op: "cpiece", coaster: 1, piece: "fright" }) !== null, "server accepts sloped and lift curve pieces");
  ok(pieceProblem(withP([]), "straight", new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.habitat)) === "coaster_habitat", "habitat reason");
  ok(pieceProblem({ station: P(0, 7), dir: 1, pieces: [] }, "left", empty) === null && pieceProblem({ station: P(PARK_SIZE - 3, 0), dir: 1, pieces: [] }, "straight", empty) === "coaster_edge", "park edge reason");
  ok(pieceProblem(withP(Array.from({ length: MAX_LEVEL }, () => "up" as const)), "up", empty) === "coaster_high", "too high reason");
  // Server agrees with the rules, nothing is built or paid on refusal.
  const city = park(21);
  ok(run(city, { op: "cstation", tile: P(12, 7), dir: 1 }).ok, "station for the rules test");
  const ride = zoo(city).coasters!.at(-1)!;
  const before = city.funds;
  const refused = run(city, { op: "cpiece", coaster: ride.id, piece: "rise" });
  ok(!refused.ok && refused.reason === "coaster_slow" && city.funds === before && ride.pieces.length === 0, "server refuses the starved hill without charging");
  for (const piece of ["up", "up", "up", "up", "straight", "straight", "down", "down", "straight", "rise", "fall", "bleft", "bright", "straight"] as PieceKind[]) {
    const r = run(city, { op: "cpiece", coaster: ride.id, piece });
    ok(r.ok, `server builds ${piece} (${r.reason ?? "ok"})`);
  }
  ok(ride.pieces.length === 14, "14 pieces stand");
  // Auto-complete: closes, and uses chain lifts only when needed.
  const closed = run(city, { op: "cclose", coaster: ride.id });
  ok(closed.ok && coasterLayout(ride).closed, `auto-complete closes the circuit (${closed.reason ?? "ok"})`);
  const lifts = ride.pieces.slice(14).filter((p) => p === "up").length;
  const risers = ride.pieces.slice(14).filter((p) => p === "rise").length;
  ok(lifts + risers === ride.pieces.slice(14).filter((p) => CLIMB[p]).length, `auto-complete climbs: ${lifts} chain, ${risers} unpowered`);
  ok(run(city, { op: "cstate", coaster: ride.id, state: "test" }).ok, "auto-completed track passes the test run");
  ok(softenLifts(withP(["up", "up", "up", "up", "down", "down"]), ["straight"]).join() === "straight", "softenLifts leaves routes without chain alone");
  // Save compatibility: new pieces round-trip; unknown pieces from the future are dropped, old saves unchanged.
  const saved = JSON.parse(JSON.stringify(cityToSave(city, "RCT")));
  const back = zoo(saveToCity(saved)!).coasters!.find((c) => c.id === ride.id)!;
  ok(back.pieces.join() === ride.pieces.join() && back.stats && back.state === "test", "new pieces survive save/load");
  const old = JSON.parse(JSON.stringify(cityToSave(park(22), "Alt")));
  const rawZoo = old.meta?.progress?.zoo ?? old.progress?.zoo ?? old.zoo;
  rawZoo.coasters = [{ id: 1, name: "Alt", station: P(12, 7), dir: 1, pieces: ["straight", "up", "banana", "loop"], state: "closed", price: 5, riders: 0, revenue: 0 }];
  const loadedOld = zoo(saveToCity(old)!).coasters![0];
  ok(loadedOld.pieces.join() === "straight,up,loop", `unknown piece kinds are cleaned (${loadedOld.pieces})`);
  for (const piece of PIECE_KINDS) ok(parse({ op: "cpiece", coaster: 1, piece }) !== null, `parse ${piece}`);
  ok(parse({ op: "cpiece", coaster: 1, piece: "corkscrew" }) === null, "parse rejects unknown piece");
  ok(Object.keys(DESCENT).length === 5, "five fall variants (including sloped curves)");
}


// 18. Looping: teardrop in the vertical plane of the track, empty ring, inverted top, rails never touch.
{
  const HALF = (PARK_SIZE * PARK_TILE) / 2;
  const base = { station: P(12, 7), dir: 1, pieces: [] as PieceKind[] };
  const withP = (pieces: PieceKind[]) => ({ ...base, pieces });
  const grass = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.grass);
  // "down" drops two levels, so 4 ups + 2 downs land at height 0; 6 ups + 2 downs land at 2.
  const groundApproach: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down"];
  const highApproach: PieceKind[] = ["straight", "up", "up", "up", "up", "up", "up", "straight", "down", "down"];
  ok(pieceProblem(withP(groundApproach), "loop", grass) === null, "ground loop still places on open grass");
  ok(pieceProblem(withP(highApproach), "loop", grass) === null, "loop at height 2 still places on open grass");
  const ride = withP([...groundApproach, "loop"]);
  const layout = coasterLayout(ride);
  ok(layout.error === null && layout.valid === groundApproach.length + 1, "layout accepts the ground loop");
  ok(layout.cursor.h === 0 && layout.cursor.dir === 1, `loop exit keeps height and heading (${layout.cursor.h}, dir ${layout.cursor.dir})`);
  // Station at (12,7) dir 1 covers x=12,13,14; cursor starts at (15,7). Eight approach pieces then the loop.
  const start = { x: 15 + groundApproach.length, y: 7 };
  const loopTiles = layout.tiles.filter((entry) => entry.piece === groundApproach.length);
  ok(loopTiles.length === 2 && loopTiles[0].tile === P(start.x, 7) && loopTiles[1].tile === P(start.x + 1, 7), `loop still occupies two tiles (${loopTiles.map((e) => e.tile)})`);
  ok(layout.cursor.x === start.x + 2 && layout.cursor.y === 7, `loop exit is the entry of the tile after the two loop tiles (${layout.cursor.x},${layout.cursor.y})`);

  const path = trackPath(ride);
  const pts = path.points.filter((p) => p.piece === groundApproach.length);
  const h0 = TRACK_Y;
  const L = 2 * PARK_TILE;
  const mid = L / 2;
  const entryX = start.x * PARK_TILE - HALF;
  const first = pts[0];
  const last = pts[pts.length - 1];
  ok(pts.length > 60, `loop has a detailed centre line (${pts.length} points)`);
  ok(Math.abs(first.x - entryX) < 1e-6 && Math.abs(first.y - h0) < 1e-6, `loop starts at the piece entry edge at h0 (${first.x.toFixed(3)}, ${first.y.toFixed(3)})`);
  // The open end of the track adds the exact end point (entry of the next tile); the run-out before it stays level.
  ok(Math.abs(last.x - (entryX + L)) < 1e-6 && Math.abs(last.y - h0) < 1e-6, `path ends at the entry of the tile after the two loop tiles (${(last.x - entryX).toFixed(3)} of ${L})`);
  const out = pts[pts.length - 2];
  ok(out.x > entryX + mid + LOOP_FOOT - 1e-6 && entryX + L - out.x < 0.6 && Math.abs(out.y - h0) < 1e-6, `level run-out reaches to within 0.6 of the next tile (${(out.x - entryX).toFixed(3)})`);
  ok(last.t[0] > 0.97 && Math.abs(last.t[1]) < 0.02 && last.up[1] > 0.999 && out.t[0] > 0.97 && Math.abs(out.t[1]) < 0.02 && Math.abs(last.z - first.z) < 1e-9, "loop ends on the track line, heading forward, level, upright");
  const run = pts[1];
  ok(run.t[0] > 0.97 && Math.abs(run.t[1]) < 0.02 && run.up[1] > 0.999, "run-up is level, forward, upright");
  ok(LOOP_PROFILE[0].y === 0 && Math.abs(LOOP_PROFILE.at(-1)!.y) < 1e-9 && Math.abs(LOOP_PROFILE[0].a + LOOP_PROFILE.at(-1)!.a) < 1e-9, "loop profile leaves and rejoins the level track symmetrically");

  // Inverted top.
  const top = pts.reduce((best, p) => (p.y > best.y ? p : best), pts[0]);
  ok(Math.abs(top.y - (h0 + LOOP_TOP)) < 0.03, `top is at h0+${LOOP_TOP} (${(top.y - h0).toFixed(3)})`);
  ok(top.up[1] < -0.98, `up.y is negative at the top (up.y=${top.up[1].toFixed(2)}, inverted)`);
  ok(top.t[0] * 1 < -0.98, `heading reverses at the top (t.x=${top.t[0].toFixed(2)})`);
  ok(Math.abs(top.x - (entryX + mid)) < 0.15, "the top sits over the middle of the two tiles");
  // Every point's "up" is perpendicular to its tangent (follows the track, never flipped against it).
  ok(pts.every((p) => Math.abs(p.up[0] * p.t[0] + p.up[1] * p.t[1] + p.up[2] * p.t[2]) < 1e-6), "up follows the track at every loop point");
  // Camera/train continuity: neighbouring "up" vectors never jump (no flip anywhere, crossing included; the join with the previous piece is not part of the loop).
  let maxTurn = 0;
  for (let i = 2; i < pts.length - 1; i += 1) maxTurn = Math.max(maxTurn, Math.acos(Math.min(1, pts[i].up[0] * pts[i - 1].up[0] + pts[i].up[1] * pts[i - 1].up[1] + pts[i].up[2] * pts[i - 1].up[2])));
  ok(maxTurn < 0.25, `up turns smoothly along the loop (max ${maxTurn.toFixed(3)} rad per step)`);

  // Seen from the side the climbing and the falling strand cross once (at about 90 degrees) at the middle,
  // LOOP_CROSS above the level - but they are 2 * LOOP_WEAVE apart sideways there, so no two rails touch.
  const cx = entryX + mid;
  const cy = h0 + LOOP_CROSS;
  const latOf = (p: (typeof pts)[number]) => p.z - first.z;
  const levelPts = pts.filter((p) => Math.abs(p.y - h0) < 1e-6);
  const X = pts.filter((p) => Math.hypot(p.x - cx, p.y - cy) < 0.08);
  ok(X.length >= 2 && X.some((p) => p.t[1] > 0.5) && X.some((p) => p.t[1] < -0.5), `side view: the two strands cross once at (mid, h0+${LOOP_CROSS.toFixed(2)}), one climbing, one falling (${X.length} points)`);
  const climb = X.find((p) => p.t[1] > 0.5)!;
  const fall = X.find((p) => p.t[1] < -0.5)!;
  ok(Math.abs(climb.t[0] * fall.t[0] + climb.t[1] * fall.t[1]) < 0.4, "the strands cross at a wide angle in the side view");
  ok(Math.abs(latOf(climb) - latOf(fall)) > 2 * LOOP_WEAVE - 0.05, `at the crossing the strands are ${Math.abs(latOf(climb) - latOf(fall)).toFixed(2)} m apart sideways (cars and camera clear)`);
  ok(Math.abs(Math.abs(latOf(climb)) - LOOP_WEAVE) < 0.02 && Math.abs(Math.abs(latOf(fall)) - LOOP_WEAVE) < 0.02, `each strand is about LOOP_WEAVE (${LOOP_WEAVE}) off the centre line at the X`);

  // Sideways the piece is one gentle sway: centre line at entry, top and exit, widest at the crossing, no wiggle.
  ok(Math.abs(latOf(top)) < 1e-9, "the top has lat = 0");
  ok(Math.abs(LOOP_PROFILE[0].lat) < 1e-12 && Math.abs(LOOP_PROFILE.at(-1)!.lat) < 1e-12, "the profile enters and leaves on the centre line");
  const lats = pts.map(latOf);
  let sways = 0;
  let sway = 0;
  let steepest = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const d = lats[i] - lats[i - 1];
    steepest = Math.max(steepest, Math.abs(d) / (pts[i].s - pts[i - 1].s));
    if (Math.abs(d) < 1e-6) continue;
    if (sway && Math.sign(d) !== sway) sways += 1;
    sway = Math.sign(d);
  }
  ok(sways === 2, `the track sways out, across and back without wiggles (${sways} turns)`);
  ok(steepest < 0.4, `the sideways lean stays gentle (max ${steepest.toFixed(2)} per metre)`);
  ok(Math.max(...lats.map(Math.abs)) <= LOOP_WEAVE + 1e-9, "never farther out than LOOP_WEAVE");
  // The bend tightens and opens smoothly: no jump in curvature like between straight and circle.
  let jerk = 0;
  const bend = LOOP_PROFILE.slice(1).map((q, i) => (q.phi - LOOP_PROFILE[i].phi) / Math.hypot(q.a - LOOP_PROFILE[i].a, q.y - LOOP_PROFILE[i].y));
  for (let i = 1; i < bend.length; i += 1) jerk = Math.max(jerk, Math.abs(bend[i] - bend[i - 1]));
  ok(jerk < 0.25, `curvature changes smoothly along the loop (max step ${jerk.toFixed(2)})`);
  const ringC = { x: cx, y: h0 + LOOP_TOP - LOOP_R };
  ok(Math.abs(first.z - last.z) < 1e-9, "entry and exit stay on the same track line");

  // Distances: any two points of the centre line that are at least 1.0 m apart along the track are more
  // than 0.8 m apart in space (rail width ~0.6). No 1.7 m exemption around the lower half.
  let minFar = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    for (let j = i + 1; j < pts.length; j += 1) {
      if (pts[j].s - pts[i].s < 1.0) continue;
      minFar = Math.min(minFar, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z));
    }
  }
  ok(minFar > 0.8, `centre lines never come within 0.8 m of each other, no exemption (min ${minFar.toFixed(3)} m)`);

  // The ring is empty: nothing inside the circle, and nothing on the axis between the crossing and the top.
  const inside = pts.filter((p) => Math.hypot(p.x - ringC.x, p.y - ringC.y) < LOOP_R - 0.35);
  ok(inside.length === 0, `no track inside the ring (${inside.length} points within R-0.35 of the ring centre)`);
  const axis = pts.filter((p) => Math.abs(p.x - cx) < 0.35 && p.y > cy + 0.4 && p.y < h0 + LOOP_TOP - 0.4);
  ok(axis.length === 0, `no track between the crossing and the top (${axis.length})`);
  // Level run-up and run-out stay outside the loop's footprint beneath the ring.
  ok(levelPts.every((p) => Math.abs(p.x - cx) >= LOOP_FOOT - 1e-6), "level track only before and after the loop, never under the ring");
  ok(LOOP_FOOT + 0.2 < mid && cx - LOOP_R > entryX && cx + LOOP_R < entryX + L, "the whole loop fits inside its two tiles");

  // Existing layout sequences with a loop still simulate (TRACK: 4 chain lifts, 2 drops, then a loop).
  const city = park(18);
  const built = coaster(city);
  ok(built.pieces.includes("loop") && built.stats && zoo(city).coasters![0].state === "open", "typical TRACK with a loop still builds, closes and tests");
  const closed = trackPath(built);
  const sim = simulate(closed);
  ok(sim.ok, `typical layout with a loop still simulates (${sim.reason ?? "ok"})`);
  console.log(`  loop: excitement ${built.stats?.excitement}, top ${LOOP_TOP}, crossing ${LOOP_CROSS.toFixed(3)}, min centre-line distance (no exemption) ${minFar.toFixed(3)}`);
  const loopPts = closed.points.filter((p) => p.piece >= 0 && built.pieces[p.piece] === "loop");
  const loopTop = loopPts.reduce((best, p) => (p.y > best.y ? p : best), loopPts[0]);
  ok(loopTop && loopTop.up[1] < -0.98, "built typical loop is inverted at the top");
  // The same approach at height 2 (6 ups, straight, 2 downs) also takes the loop.
  const hi = trackPath(withP([...highApproach, "loop"]));
  ok(openRun(hi).stallAt < 0, "lift-and-drop to a height-2 loop does not stall");
}

// 19. Elevated track over habitats; supports stay on grass.
{
  const base = { station: P(12, 7), dir: 1, pieces: [] as PieceKind[] };
  const withP = (pieces: PieceKind[]) => ({ ...base, pieces });
  const grass = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.grass);
  const hab = grass.slice();
  // Habitat starts at x=18, y=7 so there is room for station (12–14) and two climbs (15–16) plus one high grass tile (17).
  for (let y = 5; y < 12; y += 1) for (let x = 18; x < 24; x += 1) hab[P(x, y)] = TILE.habitat;
  ok(stationProblem(hab, P(18, 7), 1) === "coaster_blocked", "station on a habitat is still refused");
  ok(pieceProblem(withP(["straight", "straight", "straight"]), "straight", hab) === "coaster_habitat", "ground piece over a habitat is still refused");
  ok(pieceProblem(withP(["up", "up", "straight"]), "straight", hab) === null, "elevated piece over a habitat is allowed");
  ok(pieceProblem(withP(["up", "straight", "straight"]), "straight", hab) === "coaster_habitat", "track at height 1 over a habitat is still too low");
  const over = P(18, 7);
  const foot = findSupportFoot(hab, over);
  ok(foot !== null && foot !== over && supportGroundOk(hab[foot!]), "support beside a habitat stands on grass, not in the habitat");
  const path = grass.slice();
  path[P(10, 10)] = TILE.path;
  ok(findSupportFoot(path, P(10, 10)) !== P(10, 10) && supportGroundOk(path[findSupportFoot(path, P(10, 10))!]), "support steps off a path onto grass");
  const built = grass.slice();
  built[P(10, 10)] = TILE.food;
  ok(findSupportFoot(built, P(10, 10)) !== P(10, 10) && supportGroundOk(built[findSupportFoot(built, P(10, 10))!]), "support is not planted on a building");
  ok(!supportGroundOk(TILE.habitat) && !supportGroundOk(TILE.path) && !supportGroundOk(TILE.food) && !supportGroundOk(TILE.toilet) && supportGroundOk(TILE.grass), "legal support ground is grass only");
  const sea = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.habitat);
  for (const tile of [P(12, 7), P(13, 7), P(14, 7), P(15, 7), P(16, 7), P(17, 7)]) sea[tile] = TILE.grass;
  ok(findSupportFoot(sea, P(21, 7)) === null, "no support foot when grass is farther than SUPPORT_SPAN");
  ok(pieceProblem(withP(["up", "up", "straight", "straight", "straight", "straight"]), "straight", sea) === "coaster_support", "elevated piece without a legal support foot is refused");
  ok(CLEAR_LEVEL === 2, "clearance is still two levels");

  // Full park: animals in the savanne, elevated track over them, supports not in the habitat.
  const city = park(31);
  ok(!run(city, { op: "cstation", tile: P(21, 27), dir: 1 }).ok, "station over the savanne is refused");
  ok(run(city, { op: "cstation", tile: P(19, 33), dir: 0 }).ok, "station south of the savanne, beside the path");
  const ride = zoo(city).coasters!.at(-1)!;
  for (const piece of ["up", "up", "right", "straight"] as PieceKind[]) {
    const r = run(city, { op: "cpiece", coaster: ride.id, piece });
    ok(r.ok, `approach ${piece} (${r.reason ?? "ok"})`);
  }
  const funds = city.funds;
  const overHab = run(city, { op: "cpiece", coaster: ride.id, piece: "straight" });
  ok(overHab.ok && city.funds < funds, "server accepts elevated track over the inhabited savanne and charges for it");
  const layout = coasterLayout(ride, blockGrid(zoo(city).park!, zoo(city).habitats, zoo(city).coasters ?? [], ride.id));
  const habitatTiles = new Set<number>();
  for (let y = 27; y < 32; y += 1) for (let x = 21; x < 26; x += 1) habitatTiles.add(P(x, y));
  ok(layout.tiles.some((entry) => habitatTiles.has(entry.tile) && entry.low >= CLEAR_LEVEL), "a built piece actually sits over the habitat");
  const grid = blockGrid(zoo(city).park!, zoo(city).habitats, zoo(city).coasters ?? [], ride.id);
  for (const entry of layout.tiles) {
    if (entry.low < CLEAR_LEVEL) continue;
    const foot = findSupportFoot(grid, entry.tile);
    ok(foot !== null && !habitatTiles.has(foot) && supportGroundOk(grid[foot]), `support for tile ${entry.tile} is on legal ground (${foot})`);
  }
  ok((zoo(city).animals ?? []).some((animal) => animal.cell === P(21, 27)), "animals in the savanne are still there");
  const low = park(32);
  ok(run(low, { op: "cstation", tile: P(19, 33), dir: 0 }).ok, "second station for the ground check");
  const lowRide = zoo(low).coasters!.at(-1)!;
  ok(run(low, { op: "cpiece", coaster: lowRide.id, piece: "right" }).ok, "turn toward the savanne at ground level");
  const ground = run(low, { op: "cpiece", coaster: lowRide.id, piece: "straight" });
  ok(!ground.ok && (ground.reason === "coaster_habitat" || ground.reason === "coaster_path_low"), `ground-level piece toward the savanne is refused (${ground.reason})`);
}


// 19. Loop A-frame feet stay on grass; a loop on open grass still places.
{
  const base = { station: P(12, 7), dir: 1, pieces: [] as PieceKind[] };
  const withP = (pieces: PieceKind[]) => ({ ...base, pieces });
  const grass = new Uint8Array(PARK_SIZE * PARK_SIZE).fill(TILE.grass);
  const worldTile = (wx: number, wz: number) => P(Math.floor((wx + 40) / 2), Math.floor((wz + 40) / 2));
  // Ground-level loop after the usual lift and drop (same shape as the long-standing test track).
  const groundApproach: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down"];
  ok(pieceProblem(withP(groundApproach), "loop", grass) === null, "loop on open grass still places");
  const onGround = withP([...groundApproach, "loop"]);
  const groundFeet = loopSupportFeet(grass, onGround, groundApproach.length);
  const groundIntended = loopIntendedFeet(onGround, groundApproach.length);
  ok(groundFeet && groundFeet.length === 4 && groundIntended.length === 4, "ground loop has four A-frame feet (two frames, two legs each)");
  ok(groundFeet && groundFeet.every((foot, i) => Math.hypot(foot.x - groundIntended[i].x, foot.z - groundIntended[i].z) < 1e-6), "A-frames on open grass keep their intended foot positions");
  ok(groundFeet && groundFeet.every((foot) => supportGroundOk(grass[foot.tile])), "ground-loop A-frame feet stand on grass");

  // Elevated loop (height 2) after a taller lift — two downs from 6 still leave enough clearance.
  const highApproach: PieceKind[] = ["straight", "up", "up", "up", "up", "up", "up", "straight", "down", "down"];
  ok(pieceProblem(withP(highApproach), "loop", grass) === null, "loop at height 2 on open grass still places");
  const onHigh = withP([...highApproach, "loop"]);
  ok(coasterLayout(onHigh, grass).error === null && coasterLayout(onHigh, grass).cursor.h === 2 && coasterLayout(onHigh, grass).valid === highApproach.length + 1, "elevated grass loop is accepted at height 2");
  const highFeet = loopSupportFeet(grass, onHigh, highApproach.length);
  const highIntended = loopIntendedFeet(onHigh, highApproach.length);
  ok(highFeet && highIntended && highFeet.every((foot, i) => Math.hypot(foot.x - highIntended[i].x, foot.z - highIntended[i].z) < 1e-6 && supportGroundOk(grass[foot.tile])), "elevated A-frame on open grass keeps its intended feet on grass");

  // Habitat under the loop and its one-tile neighbourhood: a foot cannot step aside without crossing the pen.
  const boxed = grass.slice();
  for (let y = 6; y <= 9; y += 1) for (let x = 23; x <= 26; x += 1) boxed[P(x, y)] = TILE.habitat;
  ok(pieceProblem(withP(highApproach), "loop", boxed) === "coaster_support", "loop whose A-frame would stand in a habitat is refused");
  ok(loopSupportFeet(boxed, onHigh, highApproach.length) === null, "no legal A-frame foot in a boxed habitat");

  // Path or a building only under one intended foot: the leg steps onto adjacent grass.
  const rightTile = worldTile(highIntended[3].x, highIntended[3].z);
  const path = grass.slice();
  path[rightTile] = TILE.path;
  ok(pieceProblem(withP(highApproach), "loop", path) === null, "loop beside a path still places when the foot can step onto grass");
  const pathFeet = loopSupportFeet(path, onHigh, highApproach.length);
  ok(pathFeet && pathFeet.every((foot) => supportGroundOk(path[foot.tile]) && foot.tile !== rightTile), "A-frame foot is not planted on a path");
  const built = grass.slice();
  built[rightTile] = TILE.food;
  ok(pieceProblem(withP(highApproach), "loop", built) === null, "loop beside a building still places when the foot can step onto grass");
  const builtFeet = loopSupportFeet(built, onHigh, highApproach.length);
  ok(builtFeet && builtFeet.every((foot) => supportGroundOk(built[foot.tile]) && foot.tile !== rightTile), "A-frame foot is not planted on a building");

  // Narrow habitat only under the two loop tiles: feet step onto the grass beside the track.
  const narrow = grass.slice();
  for (const tile of coasterLayout(onHigh).tiles.filter((entry) => entry.piece === highApproach.length).map((entry) => entry.tile)) narrow[tile] = TILE.habitat;
  ok(pieceProblem(withP(highApproach), "loop", narrow) === null, "loop over a narrow habitat places when both feet find grass beside it");
  const narrowFeet = loopSupportFeet(narrow, onHigh, highApproach.length);
  ok(narrowFeet && narrowFeet.every((foot) => supportGroundOk(narrow[foot.tile])), "A-frame feet beside a narrow habitat stand on grass, not in it");

  // Full park: the usual lift-and-drop loop still builds (the right foot used to sit on the cross path at y=8).
  const city = park(40);
  ok(run(city, { op: "cstation", tile: P(12, 7), dir: 1 }).ok, "station for the grass loop");
  const ride = zoo(city).coasters!.at(-1)!;
  for (const piece of [...groundApproach, "loop"] as PieceKind[]) {
    const r = run(city, { op: "cpiece", coaster: ride.id, piece });
    ok(r.ok, `park loop approach ${piece} (${r.reason ?? "ok"})`);
  }
  const z = zoo(city);
  const grid = blockGrid(z.park!, z.habitats, z.coasters ?? [], ride.id);
  const parkFeet = loopSupportFeet(grid, ride, groundApproach.length);
  ok(parkFeet && parkFeet.every((foot) => supportGroundOk(grid[foot.tile])), "built park loop has all four A-frame feet on grass");
}

// 0.174: Wasserrafting (River Rapids) — no loops allowed, splashdowns detected, save preserves kind.
{
  const raftBp = blueprintById("wildwasser");
  ok(Boolean(raftBp && raftBp.kind === "rafting"), "wildwasser blueprint exists with kind=rafting");
  const raftCoaster = { station: P(20, 20), dir: 0, pieces: ["straight", "up", "up", "down"] as PieceKind[], kind: "rafting" as const };
  ok(pieceProblem(raftCoaster, "loop") === "rafting_no_loop", "rafting rejects loop piece");
  const spots = splashSpots({ station: P(20, 20), dir: 0, pieces: raftBp!.pieces });
  ok(spots.length >= 2, `rafting blueprint has splashdown spots (${spots.length})`);
}

console.log(`coaster-tests: ${checks} checks ok`);
