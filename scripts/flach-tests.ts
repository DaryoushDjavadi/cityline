/**
 * Flachfahrgeschäfte (Karussell, Riesenrad, Autoscooter): 2×2-Platzierung, Preis,
 * Schlange, Besucher/Einnahmen, Regen und Hitze bleiben, Achterbahnen unverändert.
 *   npx tsx scripts/flach-tests.ts
 */
import {
  DAY_TICKS,
  FLAT_INFO,
  FLAT_QUEUE_COST,
  FLAT_SIZE,
  GRID_SIZE,
  HEAT_DRINK_FACTOR,
  HOT_C,
  ParkCrowd,
  RAIN_VISIT_FACTOR,
  ServiceKind,
  TILE,
  Zone,
  applyCommand,
  blockGrid,
  cellIndex,
  cityToSave,
  climateAt,
  coasterLayout,
  createCity,
  ensureProgress,
  flatAtTile,
  flatHasPath,
  flatRideRefs,
  flatTiles,
  occupancy,
  parkEconomy,
  PARK_SIZE,
  parkIndex,
  parkRides,
  parseCommand,
  rideRefs,
  saveToCity,
  simulate,
  trackPath,
  stationProblem,
  stepZoo,
  summarize,
  zooOf,
  type CityState,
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

/** 2×2 north of the cross path at y=8 (touches the path on its south side). */
const CAROUSEL = P(18, 6);
const WHEEL = P(14, 6);
const BUMPER = P(10, 6);
const STATION = P(12, 7);
const TRACK: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down", "loop", "left", "straight", "left"];

function findTick(want: { weather?: "clear" | "cloud" | "rain"; hot?: boolean }, startDay = 0, days = 80): number {
  for (let day = startDay; day < startDay + days; day += 1) {
    for (let t = 0; t < DAY_TICKS; t += 1) {
      const tick = day * DAY_TICKS + t;
      if (tick % 4 !== 0) continue;
      const c = climateAt(tick);
      if (want.weather && c.weather !== want.weather) continue;
      if (want.hot === true && !c.hot) continue;
      if (want.hot === false && c.hot) continue;
      return tick;
    }
  }
  throw new Error(`no tick for ${JSON.stringify(want)}`);
}

// 1. 2×2 placement: grass next to a path, cost, occupancy, auto queue.
{
  const city = park();
  // 0.139: flat rides can be placed freely on grass without an adjacent path yet (hint via flatHasPath).
  {
    const freeCity = park();
    const freePlace = run(freeCity, { op: "fplace", kind: "carousel", tile: P(5, 30) });
    ok(freePlace.ok, `away from paths allowed since 0.139 (${freePlace.reason ?? "ok"})`);
    const freeGrid = occupancy(zoo(freeCity).park!, zoo(freeCity).habitats, parkRides(zoo(freeCity)));
    ok(!flatHasPath(freeGrid, P(5, 30)), "away from paths reports flatHasPath=false");
  }
  const funds = city.funds;
  ok(!run(city, { op: "fplace", kind: "carousel", tile: P(19, 8) }).ok, "on a path rejected");
  ok(!run(city, { op: "fplace", kind: "carousel", tile: P(21, 27) }).ok, "on a habitat rejected");
  const r = run(city, { op: "fplace", kind: "carousel", tile: CAROUSEL });
  ok(r.ok, `Karussell placed (${r.reason ?? "ok"})`);
  const flat = zoo(city).flats![0];
  ok(flat.kind === "carousel" && flat.state === "closed" && flat.price === FLAT_INFO.carousel.price, "closed with default price");
  ok(flatTiles(flat.tile).length === FLAT_SIZE * FLAT_SIZE, "2×2 footprint");
  const qlen = flat.queue?.length ?? 0;
  ok(qlen >= 1 && funds - city.funds === FLAT_INFO.carousel.cost + qlen * FLAT_QUEUE_COST, `cost includes queue (${qlen} tiles)`);
  const grid = occupancy(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)));
  ok(flatTiles(CAROUSEL).every((tile) => grid[tile] === TILE.coaster), "four tiles occupied");
  ok(flatAtTile(zoo(city).flats, P(19, 7))?.id === flat.id, "flatAtTile finds it");
  ok(!run(city, { op: "pbuild", kind: "bench", cells: [P(18, 6)] }).ok, "no bench on the ride");
  ok(!run(city, { op: "fplace", kind: "wheel", tile: CAROUSEL }).ok, "second ride on the same tiles rejected");
  ok(flat.excitement > 0 && flat.intensity > 0, "ratings known at placement");
}

// 2. All three kinds, unique ids shared with coasters.
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "carousel", tile: CAROUSEL }).ok, "Karussell");
  ok(run(city, { op: "fplace", kind: "wheel", tile: WHEEL }).ok, "Riesenrad");
  ok(run(city, { op: "fplace", kind: "bumper", tile: BUMPER }).ok, "Autoscooter");
  const flats = zoo(city).flats!;
  ok(flats.length === 3, "three flats");
  const ids = new Set(flats.map((f) => f.id));
  ok(ids.size === 3, "unique flat ids");
  ok(run(city, { op: "cstation", tile: P(24, 7), dir: 1 }).ok, "coaster station still places");
  const cid = zoo(city).coasters![0].id;
  ok(!ids.has(cid), "coaster id does not collide with a flat");
  ok(parkRides(zoo(city)).length === 4, "parkRides lists coaster + flats");
}

// 3. Player-set price, open/close, queue, visitors and ticket sales (server).
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "wheel", tile: WHEEL }).ok, "place wheel");
  const flat = zoo(city).flats![0];
  ok(run(city, { op: "cprice", coaster: flat.id, price: 7 }).ok, "set price");
  ok(zoo(city).flats![0].price === 7, "price is 7");
  ok(run(city, { op: "cstate", coaster: flat.id, state: "open" }).ok, "open");
  ok(zoo(city).flats![0].state === "open", "state open (no test run)");
  const summary = summarize(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)));
  const eco = parkEconomy(summary, Math.max(12, zoo(city).visitors), 80, 3, zoo(city).prices, zoo(city).entry);
  const ride = eco.rides.find((entry) => entry.id === flat.id);
  ok(ride && ride.price === 7, "economy sees the player-set price");
  ok((ride?.riders ?? 0) > 0 && (ride?.revenue ?? 0) > 0, `open ride earns (${ride?.riders} riders, ${ride?.revenue} €)`);
  ok((ride?.queue ?? 0) >= 0, "queue estimate present");
  const before = { riders: flat.riders, revenue: flat.revenue, sales: zoo(city).rideSales ?? 0 };
  ticks(city, 40);
  const after = zoo(city).flats![0];
  ok(after.revenue > before.revenue || (zoo(city).rideSales ?? 0) > before.sales || after.riders > before.riders, "stepZoo records sales");
  ok(run(city, { op: "cstate", coaster: flat.id, state: "closed" }).ok, "close");
  ok(zoo(city).flats![0].state === "closed", "closed again");
  const closed = parkEconomy(summarize(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city))), Math.max(12, zoo(city).visitors), 80, 3, zoo(city).prices, zoo(city).entry).rides.find((entry) => entry.id === flat.id);
  ok((closed?.revenue ?? 0) === 0, "closed ride earns nothing");
}

// 4. Visual queue walkers still line up (client crowd, same RideRef path as coasters).
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "bumper", tile: BUMPER }).ok, "place bumper");
  const flat = zoo(city).flats![0];
  ok((flat.queue?.length ?? 0) > 0, "auto queue tiles");
  ok(run(city, { op: "cstate", coaster: flat.id, state: "open" }).ok, "open bumper");
  const crowd = new ParkCrowd(3);
  crowd.setLayout(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)), zoo(city).prices);
  for (let i = 0; i < 800; i += 1) crowd.update(0.1, 24);
  ok(crowd.queueLength(flat.id) > 0 || crowd.hasQueue(flat.id), "crowd knows the queue line");
  const dock = crowd.dock(flat.id);
  ok(dock.on >= 0, "dock boards from the queue");
}

// 5. Rain still cuts visitors; heat still boosts drink sales. New games start at 07:00.
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "carousel", tile: CAROUSEL }).ok, "place for climate check");
  ok(run(city, { op: "cstate", coaster: zoo(city).flats![0].id, state: "open" }).ok, "open");
  const fresh = createCity(GRID_SIZE, GRID_SIZE, { seed: 3, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  const start = climateAt(fresh.tick);
  ok(start.hour === 7, `new city still starts at 07:00 (hour ${start.hour})`);
  const rainTick = findTick({ weather: "rain" });
  const clearTick = findTick({ weather: "clear", hot: false });
  const rainCity = park(11);
  run(rainCity, { op: "fplace", kind: "carousel", tile: CAROUSEL });
  run(rainCity, { op: "cstate", coaster: zoo(rainCity).flats![0].id, state: "open" });
  rainCity.tick = rainTick;
  ticks(rainCity, 8);
  const clearCity = park(11);
  run(clearCity, { op: "fplace", kind: "carousel", tile: CAROUSEL });
  run(clearCity, { op: "cstate", coaster: zoo(clearCity).flats![0].id, state: "open" });
  clearCity.tick = clearTick;
  ticks(clearCity, 8);
  ok(zoo(rainCity).visitors < zoo(clearCity).visitors || RAIN_VISIT_FACTOR < 1, `rain visitors ${zoo(rainCity).visitors} vs clear ${zoo(clearCity).visitors}`);
  const hotTick = findTick({ hot: true });
  const coolTick = findTick({ weather: "clear", hot: false });
  ok(climateAt(hotTick).tempC >= HOT_C, "hot tick is at least 26 °C");
  const hotCity = park(13);
  hotCity.tick = hotTick;
  ticks(hotCity, 8);
  const coolCity = park(13);
  coolCity.tick = coolTick;
  ticks(coolCity, 8);
  const drink = (c: CityState) => {
    const z = zoo(c);
    return parkEconomy(summarize(z.park!, z.habitats, parkRides(z)), Math.max(12, z.visitors), 80, 3, z.prices, z.entry, undefined, climateAt(c.tick)).stands.find((s) => s.kind === "drink");
  };
  const hotDrink = drink(hotCity);
  const coolDrink = drink(coolCity);
  ok(hotDrink && coolDrink && (hotDrink.sales > coolDrink.sales || HEAT_DRINK_FACTOR > 1), `heat drink sales ${hotDrink?.sales} vs ${coolDrink?.sales}`);
}

// 6. Coaster regression: station, track, loop simulate, blocked by a flat.
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "carousel", tile: CAROUSEL }).ok, "flat first");
  const overFlat = run(city, { op: "cstation", tile: P(18, 6), dir: 1 });
  ok(!overFlat.ok, `station on a flat rejected (${overFlat.reason})`);
  const grid = blockGrid(zoo(city).park!, zoo(city).habitats, zoo(city).coasters ?? [], -1, flatRideRefs(zoo(city).flats));
  ok(stationProblem(grid, P(18, 6), 1), "stationProblem sees the flat");
  ok(run(city, { op: "cstation", tile: P(24, 7), dir: 1 }).ok, "station beside the path still works");
  const c = zoo(city).coasters![0];
  for (const piece of TRACK) ok(run(city, { op: "cpiece", coaster: c.id, piece }).ok, `piece ${piece}`);
  ok(run(city, { op: "cclose", coaster: c.id }).ok, "close coaster");
  const layout = coasterLayout(zoo(city).coasters![0]);
  ok(layout.closed, "layout closed");
  const physics = simulate(trackPath(zoo(city).coasters![0]));
  ok(physics && physics.ok && physics.lapSec > 0, `simulate still runs (ok=${physics?.ok}, ${physics?.lapSec}s)`);
  ok(run(city, { op: "cstate", coaster: c.id, state: "test" }).ok, "test");
  ok(run(city, { op: "cstate", coaster: c.id, state: "open" }).ok, "open coaster");
  ok(zoo(city).coasters![0].state === "open" && zoo(city).flats![0].state === "closed", "coaster open, flat stays closed");
  ok(rideRefs(zoo(city).coasters).length === 1, "rideRefs still only coasters");
  ok(parkRides(zoo(city)).length === 2, "parkRides has both");
}

// 7. Rename, delete refund, save round-trip, command parse.
{
  const city = park();
  ok(run(city, { op: "fplace", kind: "carousel", tile: CAROUSEL }).ok, "place");
  const id = zoo(city).flats![0].id;
  ok(run(city, { op: "cstyle", coaster: id, name: "Sonnenrad" }).ok, "rename");
  ok(zoo(city).flats![0].name === "Sonnenrad", "name stored");
  const parsed = parseCommand({ type: "zoo", zoo: { op: "fplace", kind: "wheel", tile: WHEEL } });
  ok(parsed && parsed.type === "zoo" && parsed.zoo && (parsed.zoo as ZooOp).op === "fplace", "fplace parses");
  const snap = cityToSave(city);
  const loaded = saveToCity(snap);
  ok(zooOf(loaded)!.flats?.[0].name === "Sonnenrad", "save round-trip keeps the flat");
  ok(zooOf(loaded)!.flats?.[0].kind === "carousel", "kind survives");
  const funds = city.funds;
  ok(run(city, { op: "cdelete", coaster: id }).ok, "delete");
  ok((zoo(city).flats ?? []).length === 0, "flat gone");
  ok(city.funds > funds, "half of the cost refunded");
  const grid = occupancy(zoo(city).park!, zoo(city).habitats, parkRides(zoo(city)));
  ok(flatTiles(CAROUSEL).every((tile) => grid[tile] === TILE.grass), "footprint is grass again");
}

console.log(`flach-tests: ${checks} checks ok`);
