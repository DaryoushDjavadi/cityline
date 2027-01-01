/** A Schlepplift drags its guests over the ground: without snow on the whole track nobody is taken up. */
import { applyCommand, createCity } from "../shared/src/city.ts";
import { CELL_SIZE, ServiceKind } from "../shared/src/index.ts";
import {
  computeSkiRunRoute, isSkiLiftStationFree, liftLineSegments, liftQueueInfo, liftTrackOpen, localSnowDepthMeters,
  orderSkiLiftStations, seasonSnowKeep, skiLiftIncome, skiResortIncome, suggestSkiLiftPartner,
} from "../shared/src/ski.ts";
import { sampleLiveTerrainHeight } from "../shared/src/terraforming.ts";

let checks = 0;
function ok(cond: boolean, label: string): void {
  if (!cond) throw new Error(`✗ ${label}`);
  checks += 1;
}

const city = createCity(undefined, undefined, { v: 2, biome: "alpine", seed: 77 });
const heightOf = (i: number): number => sampleLiveTerrainHeight(city, ((i % city.width) + 0.5 - city.width / 2) * CELL_SIZE, (Math.floor(i / city.width) + 0.5 - city.height / 2) * CELL_SIZE);
let top = -1;
for (let i = 0; i < city.terrain.length; i += 1) if (isSkiLiftStationFree(city, i) && (top < 0 || heightOf(i) > heightOf(top))) top = i;
const { valley, summit } = orderSkiLiftStations(city, top, suggestSkiLiftPartner(city, top)!);
city.funds = 1e6;
ok(applyCommand(city, { type: "service", index: valley, kind: ServiceKind.SkiLift, summitCell: summit, liftModel: 3 }).ok, "a Schlepplift stands");

/** Least snow on the track away from the stations, measured apart from the rule. */
function thinnest(): number {
  const route = computeSkiRunRoute(city, valley);
  let low = Infinity;
  for (const { x0, z0, x1, z1 } of liftLineSegments(route)) for (let k = 0; k <= 200; k += 1) {
    const x = x0 + ((x1 - x0) * k) / 200;
    const z = z0 + ((z1 - z0) * k) / 200;
    if ([route.valley, route.summit].some((end) => Math.hypot(end.x - x, end.z - z) < 7)) continue;
    low = Math.min(low, localSnowDepthMeters(city, x, z));
  }
  return low;
}

/** Goes through a year until the season leaves that much snow in the valley. */
function season(keep: number): void {
  for (let i = 0; i < 4000; i += 1) {
    if (seasonSnowKeep(city) === keep) return;
    city.tick += 24;
  }
  throw new Error("season not found");
}

season(0);
city.snowDepth = 0;
const bare = thinnest();
// Green from the valley up: lower the line of snow to nothing by hand, no matter how high this lift starts
const gen = city.gen!;
const line = gen.snow;
if (bare >= 0.05) gen.snow = 0;
ok(thinnest() < 0.05, "in summer there is grass on the track");
ok(!liftTrackOpen(city, valley), "then the Schlepplift takes nobody");
const empty = liftQueueInfo(city, valley);
ok(empty.closed === true && empty.waiting === 0, "nobody queues");
ok(skiLiftIncome(city, valley) === 0 && skiResortIncome(city) === 0, "and nobody pays");

const span = city.progress!.skiLifts![valley]!;
span.model = 0;
ok(liftTrackOpen(city, valley) && liftQueueInfo(city, valley).waiting > 0 && skiLiftIncome(city, valley) > 0, "a chairlift hangs above the grass and keeps running");
span.model = 3;

gen.snow = line;
season(1);
city.snowDepth = 100;
const deltas = (city.terrainDeltas ??= { h: {}, rev: 0 });
deltas.s ??= {};
for (let i = 0; i < (city.width * 2 + 1) * (city.height * 2 + 1); i += 1) deltas.s[i] = Math.max(deltas.s[i] ?? 0, 6);
ok(thinnest() >= 0.05, "now the whole track is white");
const busy = liftQueueInfo(city, valley);
ok(liftTrackOpen(city, valley) && !busy.closed && busy.waiting > 0 && skiLiftIncome(city, valley) > 0, "the Schlepplift is running again");

console.log(`✓ ${checks} Schlepplift-Prüfungen bestanden`);
