/**
 * Stadt-Feedback-Tafel: Kommentare aus dem echten Stadtzustand, deterministisch.
 *   npx tsx scripts/city-feedback-tests.ts
 */
import {
  ServiceKind,
  Zone,
  applyCommand,
  cellIndex,
  cityFeedback,
  cityFeedbackDetail,
  cityNoticeSpot,
  createCity,
  refreshUtilities,
  type CityState,
} from "../shared/src/index.ts";

let checks = 0;
function ok(condition: unknown, message: string): void {
  checks += 1;
  if (!condition) throw new Error(`✗ ${message}`);
}

function town(): CityState {
  const city = createCity(48, 48, { seed: 11, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  city.terrain.fill(0);
  city.funds = 200_000;
  const road: number[] = [];
  for (let x = 4; x <= 30; x += 1) road.push(cellIndex(city, x, 12));
  ok(applyCommand(city, { type: "road", cells: road }).ok, "road");
  for (let x = 6; x <= 18; x += 1) {
    const i = cellIndex(city, x, 14);
    city.zones[i] = Zone.Residential;
    city.levels[i] = 2;
  }
  refreshUtilities(city);
  return city;
}

{
  const bare = createCity(48, 48, { seed: 2, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  bare.terrain.fill(0);
  const empty = cityFeedback(bare);
  ok(empty.visitors === 0 && empty.comments.length === 0, "no residents → empty board");
  ok(cityNoticeSpot(bare) === null, "no road → no notice spot");
}

{
  const city = town();
  const a = cityFeedback(city);
  const b = cityFeedback(city);
  ok(JSON.stringify(a) === JSON.stringify(b), "deterministic report");
  ok(a.visitors > 0 && a.comments.length >= 2, `comments exist (${a.comments.length})`);
  ok(a.comments.some((c) => c.topic === "power" && c.category === "beschwerde"), "no power → complaint");
  ok(a.topics.length >= 1, "topics exist");
  const spot = cityNoticeSpot(city);
  ok(spot !== null, "notice spot beside road/homes");
  const detail = cityFeedbackDetail(city, { open: "comment", id: a.comments[0].id });
  ok(detail && detail.text.length > 4, "detail for first comment");
}

{
  const city = town();
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 10, 11), kind: ServiceKind.Power }).ok, "power");
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 14, 11), kind: ServiceKind.Water }).ok, "water");
  ok(applyCommand(city, { type: "service", index: cellIndex(city, 22, 11), kind: ServiceKind.Park }).ok, "park");
  refreshUtilities(city);
  const r = cityFeedback(city);
  ok(r.comments.some((c) => c.topic === "park" && c.category === "lob"), "park → praise");
  ok(r.comments.some((c) => c.topic === "power" && c.category === "lob") || r.counts.lob > 0, "some praise after utilities");
  const again = cityFeedback(city);
  ok(again.comments.map((c) => c.name).join() === r.comments.map((c) => c.name).join(), "names stable");
}

console.log(`city-feedback-tests ok (${checks} checks)`);
