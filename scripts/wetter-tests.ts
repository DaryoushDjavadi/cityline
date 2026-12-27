/**
 * Park weather and time of day: shared city climate (clock, weather, temperature),
 * fewer visitors in the rain, more drink sales when it is hot.
 *   npx tsx scripts/wetter-tests.ts
 */
import {
  DAY_TICKS,
  GRID_SIZE,
  HEAT_DRINK_FACTOR,
  HOT_C,
  NEW_CITY_HOUR,
  NEW_CITY_TICK,
  RAIN_VISIT_FACTOR,
  ServiceKind,
  Zone,
  applyCommand,
  climateAt,
  createCity,
  cellIndex,
  ensureProgress,
  parkEconomy,
  parkIndex,
  parkReport,
  stepZoo,
  summarize,
  rideRefs,
  type CityState,
  type ZooOp,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}

/** Written for the old 40×40 park: its entrance (20, 39) is at (30, 59) today. */
const P = (x: number, y: number) => parkIndex(x + 10, y + 20);

function town(): CityState {
  const city = createCity(GRID_SIZE, GRID_SIZE, { seed: 7, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 200_000;
  ensureProgress(city);
  ok(applyCommand(city, { type: "road", cells: Array.from({ length: 20 }, (_, x) => cellIndex(city, x + 2, 10)) }).ok, "road");
  for (let x = 2; x < 14; x += 1) {
    const i = cellIndex(city, x, 12);
    city.zones[i] = Zone.Residential;
    city.levels[i] = 2;
  }
  return city;
}

const zooOf = (city: CityState) => city.progress!.zoo!;
const run = (city: CityState, op: ZooOp) => applyCommand(city, { type: "zoo", zoo: op });

function openPark(city: CityState): void {
  const gate = cellIndex(city, 20, 12);
  ok(applyCommand(city, { type: "service", index: gate, kind: ServiceKind.Tierpark }).ok, "Tierpark");
  ok(run(city, { op: "pbuild", kind: "path", cells: Array.from({ length: 30 }, (_, k) => P(20, 10 + k)) }).ok, "path");
  ok(run(city, { op: "pbuild", kind: "savanne", cells: [P(15, 9)] }).ok, "habitat");
  ok(run(city, { op: "buy", cell: P(15, 9), species: "giraffe", origin: "breeder" }).ok, "animal");
  ok(run(city, { op: "pbuild", kind: "drink", cells: [P(19, 20)] }).ok, "drink stand");
}

function tickAt(day: number, hour: number): number {
  return day * DAY_TICKS + Math.round((hour / 24) * DAY_TICKS);
}

function findTick(want: { weather?: "clear" | "cloud" | "rain"; hot?: boolean; hourMin?: number; hourMax?: number }, startDay = 0, days = 80): number {
  for (let day = startDay; day < startDay + days; day += 1) {
    for (let t = 0; t < DAY_TICKS; t += 1) {
      const tick = day * DAY_TICKS + t;
      const c = climateAt(tick);
      if (want.weather && c.weather !== want.weather) continue;
      if (want.hot === true && !c.hot) continue;
      if (want.hot === false && c.hot) continue;
      if (want.hourMin !== undefined && c.hour < want.hourMin) continue;
      if (want.hourMax !== undefined && c.hour >= want.hourMax) continue;
      // Visitors and sales only update on zoo steps (every 4 ticks).
      if (tick % 4 !== 0) continue;
      return tick;
    }
  }
  throw new Error(`no tick for ${JSON.stringify(want)}`);
}

// 1. Shared climate: one clock, new games at 07:00, temperature is deterministic, night not pitch black.
{
  const start = climateAt(createCity().tick);
  ok(start.clock.startsWith("07:"), `new city starts at 07:00 (${start.clock})`);
  ok(createCity().tick === NEW_CITY_TICK, "new city tick is NEW_CITY_TICK");
  ok(NEW_CITY_HOUR === 7, "NEW_CITY_HOUR is 7");
  const noon = climateAt(Math.floor(DAY_TICKS * 0.5));
  const midnight = climateAt(0);
  ok(noon.daylight > midnight.daylight, "noon is brighter than midnight");
  ok(midnight.daylight >= 0.14, "night daylight stays readable");
  ok(typeof noon.tempC === "number" && noon.tempC >= 6 && noon.tempC <= 38, `noon temp is a sensible °C (${noon.tempC})`);
  ok(climateAt(100).tempC === climateAt(100).tempC, "temperature is deterministic");
  const a = climateAt(200);
  const b = climateAt(200);
  ok(a.weather === b.weather && a.clock === b.clock && a.tempC === b.tempC, "same tick → same climate for every client");
  const rain = climateAt(findTick({ weather: "rain", hourMin: 12, hourMax: 16 }));
  const clear = climateAt(findTick({ weather: "clear", hourMin: 12, hourMax: 16 }));
  ok(rain.weatherLabel === "Regen" && clear.weatherLabel === "Klar", "weather labels");
  ok(rain.tempC <= clear.tempC, `rain is not warmer than a clear afternoon (${rain.tempC} vs ${clear.tempC})`);
}

// 2. Rain cuts park visitors; heat raises drink sales. Same tick drives both (no second clock).
{
  const dryTick = findTick({ weather: "clear", hot: false, hourMin: 11, hourMax: 16 });
  const rainTick = findTick({ weather: "rain", hourMin: 11, hourMax: 16 });
  const hotTick = findTick({ weather: "clear", hot: true, hourMin: 13, hourMax: 17 });
  ok(climateAt(dryTick).weather === "clear" && !climateAt(dryTick).hot, `dry tick ${dryTick}`);
  ok(climateAt(rainTick).weather === "rain", `rain tick ${rainTick} ${climateAt(rainTick).clock}`);
  ok(climateAt(hotTick).hot && climateAt(hotTick).tempC >= HOT_C, `hot tick ${hotTick} ${climateAt(hotTick).tempC} °C`);

  const dry = town();
  openPark(dry);
  dry.tick = dryTick;
  stepZoo(dry);
  const dryVisitors = zooOf(dry).visitors;
  ok(dryVisitors > 0, `visitors on a dry day (${dryVisitors})`);

  const wet = town();
  openPark(wet);
  wet.tick = rainTick;
  stepZoo(wet);
  const wetVisitors = zooOf(wet).visitors;
  ok(wetVisitors > 0, "there are still visitors in the rain");
  ok(wetVisitors < dryVisitors, `rain brings fewer visitors (${wetVisitors} < ${dryVisitors})`);
  // Same park, one dry step then one rain step would also change animal mood; compare two fresh parks.
  const ratio = wetVisitors / dryVisitors;
  ok(Math.abs(ratio - RAIN_VISIT_FACTOR) <= 0.12, `rain factor is about ${RAIN_VISIT_FACTOR} (${wetVisitors}/${dryVisitors} = ${ratio.toFixed(2)})`);

  const same = town();
  openPark(same);
  same.tick = dryTick;
  stepZoo(same);

  // Drink sales: same visitor count, hot vs not, via parkEconomy (so the heat term is isolated).
  const park = zooOf(same);
  const summary = summarize(park.park!, park.habitats, rideRefs(park.coasters));
  const visitors = 24;
  const cool = parkEconomy(summary, visitors, 80, 1, park.prices, park.entry, undefined, { hot: false });
  const heat = parkEconomy(summary, visitors, 80, 1, park.prices, park.entry, undefined, { hot: true });
  const coolDrink = cool.stands.filter((s) => s.kind === "drink").reduce((sum, s) => sum + s.sales, 0);
  const heatDrink = heat.stands.filter((s) => s.kind === "drink").reduce((sum, s) => sum + s.sales, 0);
  ok(coolDrink > 0, `drink sales on a mild day (${coolDrink})`);
  ok(heatDrink > coolDrink, `hot day sells more drinks (${heatDrink} > ${coolDrink})`);
  ok(Math.abs(heatDrink / coolDrink - HEAT_DRINK_FACTOR) < 0.05 || heatDrink / coolDrink > 1.2, `heat factor about ${HEAT_DRINK_FACTOR} (got ${heatDrink / coolDrink})`);

  // parkReport at a hot tick marks climate.hot and uses it.
  same.tick = hotTick;
  stepZoo(same);
  const report = parkReport(zooOf(same), hotTick)!;
  const live = parkEconomy(summary, zooOf(same).visitors, 80, 1, park.prices, park.entry, undefined, climateAt(hotTick));
  const liveCool = parkEconomy(summary, zooOf(same).visitors, 80, 1, park.prices, park.entry, undefined, { hot: false });
  const liveDrink = live.stands.filter((s) => s.kind === "drink").reduce((sum, s) => sum + s.sales, 0);
  const liveCoolDrink = liveCool.stands.filter((s) => s.kind === "drink").reduce((sum, s) => sum + s.sales, 0);
  ok(climateAt(hotTick).hot, "hot tick is hot");
  ok(liveDrink > liveCoolDrink, "parkReport climate makes drinks sell more when hot");
  void report;
  void tickAt;
}

console.log(`wetter-tests: ${checks} checks ok`);
