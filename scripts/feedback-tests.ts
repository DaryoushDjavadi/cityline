/**
 * Feedback-Tafel (shared/src/feedback.ts): Kommentare kommen aus dem echten Parkzustand (Preise, Schlangen,
 * Bewertungen, Gehege, Toiletten, Bänke, Gedränge), sind deterministisch (Koop!), haben gültige Ziele,
 * kein Emoji und lesbaren deutschen Text.
 *   npx tsx scripts/feedback-tests.ts
 */
import {
  GRID_SIZE, ServiceKind, Zone, applyCommand, cellIndex, cloneZoo, createCity, ensureProgress, parkFeedback, parkIndex, stepZoo, zooOf, habitatAtTile, PARK_INFO,
  FB_CATEGORIES, feedbackDetail, fbGoLabel, type CityState, type FbReport, type PieceKind, type ZooOp,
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
  ok(run(city, { op: "pbuild", kind: "path", cells: line(20, 4, 20, 39) }).ok, "main path");
  ok(run(city, { op: "pbuild", kind: "path", cells: line(8, 8, 32, 8) }).ok, "cross path");
  ok(run(city, { op: "pbuild", kind: "savanne", cells: [P(21, 27)] }).ok, "savanne");
  for (const species of ["zebra", "zebra", "giraffe"]) ok(run(city, { op: "buy", cell: P(21, 27), species, origin: "breeder" }).ok, `buy ${species}`);
  ok(run(city, { op: "pbuild", kind: "food", cells: [P(19, 20)] }).ok, "food stand");
  ok(run(city, { op: "pbuild", kind: "drink", cells: [P(19, 22)] }).ok, "drink stand");
  ticks(city, 6);
  return city;
}
const STATION = P(12, 7);
const TRACK: PieceKind[] = ["straight", "up", "up", "up", "up", "straight", "down", "down", "loop", "left", "straight", "left"];
function ride(city: CityState): number {
  ok(run(city, { op: "cstation", tile: STATION, dir: 1 }).ok, "station");
  const c = zoo(city).coasters!.at(-1)!;
  for (const piece of TRACK) ok(run(city, { op: "cpiece", coaster: c.id, piece }).ok, `piece ${piece}`);
  ok(run(city, { op: "cclose", coaster: c.id }).ok, "close");
  ok(run(city, { op: "cstate", coaster: c.id, state: "test" }).ok, "test");
  ok(run(city, { op: "cstate", coaster: c.id, state: "open" }).ok, "open");
  return c.id;
}
const board = (city: CityState): FbReport => parkFeedback(zoo(city))!;
const has = (r: FbReport, topic: string, category?: string) => r.comments.some((c) => c.topic === topic && (!category || c.category === category));
const topic = (r: FbReport, key: string, category?: string) => r.topics.find((t) => t.topic === key && (!category || t.category === category));

// 1. Without a park or visitors: no board / an empty board.
{
  const bare = createCity(GRID_SIZE, GRID_SIZE, { seed: 3, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
  ensureProgress(bare);
  ok(!zooOf(bare)?.park || parkFeedback(zooOf(bare)!) === null, "no park → no board");
  const city = park();
  const z = zoo(city);
  ok(z.visitors > 0, `visitors in the test park (${z.visitors})`);
  z.visitors = 0;
  const empty = parkFeedback(z)!;
  ok(empty.comments.length === 0 && empty.topics.length === 0, "no visitors → empty board");
}

// 2. Derived from the state: the park's gaps show up as complaints and wishes, with targets.
{
  const city = park();
  const r = board(city);
  ok(r.comments.length >= 4, `comments exist (${r.comments.length})`);
  ok(has(r, "toilets", "beschwerde"), "no toilet → complaint about toilets");
  ok(has(r, "benches", "wunsch"), "no bench → wish for benches");
  ok(has(r, "souvenir", "wunsch") || zoo(city).visitors <= 15, "no souvenir shop → wish");
  ok(!has(r, "food"), "food stand exists → no food complaint");
  ok(topic(r, "toilets", "beschwerde")!.count >= 1, "top topic with a count");
  ok(r.topics.every((t, i) => i === 0 || r.topics[i - 1].count >= t.count), "topics sorted by count");
  ok(FB_CATEGORIES.every((cat) => r.counts[cat] >= 0) && r.counts.beschwerde > 0, "category totals");

  // toilets + benches fix the corresponding lines
  ok(run(city, { op: "pbuild", kind: "toilet", cells: [P(19, 24)] }).ok, "toilet");
  ok(run(city, { op: "pbuild", kind: "bench", cells: [P(19, 26)] }).ok, "bench");
  ok(run(city, { op: "pbuild", kind: "bench", cells: [P(19, 28)] }).ok, "bench 2");
  ticks(city, 2);
  const after = board(city);
  ok(!has(after, "toilets", "beschwerde"), "toilet built → complaint gone");
  ok(has(after, "toilets", "lob"), "toilet built → praise");
  ok(has(after, "benches", "lob"), "two benches → praise");
  ok(topic(after, "toilets", "lob")!.target?.kind === "spot", "praise points at the toilet");
}

// 2b. Toilets that exist but have no path: the comment points at that toilet, not at the gate. With a reachable toilet it points there.
{
  const city = park();
  const far = run(city, { op: "pbuild", kind: "toilet", cells: [P(3, 30)] });
  if (far.ok) {
    const lost = topic(board(city), "toilets", "wunsch");
    ok(lost && lost.target?.kind === "spot" && lost.target.tile === P(3, 30), "toilet without a path: comment points at that toilet");
  } else throw new Error(`far toilet refused (${far.reason}): test needs another spot`);
  const near = run(city, { op: "pbuild", kind: "toilet", cells: [P(19, 24)] });
  ok(near.ok, "reachable toilet");
  ticks(city, 2);
  const t = topic(board(city), "toilets");
  ok(!!t && t.target?.kind === "spot" && t.target.tile !== zoo(city).park!.entrance, "toilet comments locate a toilet, not the entrance");
  ok(t?.target?.label === "Toilette", `the button reads "Zeigen: Toilette" (${t?.target?.label})`);
}

// 3. Prices: an overpriced stand and ride are complained about, cheap prices are praised, targets are real.
{
  const city = park();
  const food = P(19, 20);
  const baseline = board(city);
  ok(!has(baseline, "prices-stand", "beschwerde"), "default stand price: no complaint");
  ok(run(city, { op: "sprice", tile: food, price: 12 }).ok, "raise the stand price");
  const pricey = board(city);
  ok(has(pricey, "prices-stand", "beschwerde"), "overpriced stand → complaint");
  const t = topic(pricey, "prices-stand", "beschwerde")!;
  ok(t.target?.kind === "stand" && t.target.tile === food, "complaint points at the stand");
  ok(pricey.comments.some((c) => c.topic === "prices-stand" && /12 €/.test(c.text)), "text names the price");
  ok(run(city, { op: "sprice", tile: food, price: 1 }).ok, "cheap stand price");
  ok(has(board(city), "prices-stand", "lob"), "cheap stand → praise");

  const id = ride(city);
  ticks(city, 4);
  const withRide = board(city);
  ok(!has(withRide, "ride-closed"), "open ride: not 'closed'");
  ok(run(city, { op: "cprice", coaster: id, price: 28 }).ok, "ride price 28");
  const expensive = board(city);
  ok(has(expensive, "prices-ride", "beschwerde"), "overpriced ride → complaint");
  ok(topic(expensive, "prices-ride", "beschwerde")!.target?.id === id, "ride complaint points at the ride");
  ok(run(city, { op: "cprice", coaster: id, price: 1 }).ok, "cheap ride");
  ok(has(board(city), "prices-ride", "lob"), "cheap ride → praise");
  ok(run(city, { op: "eprice", price: 20 }).ok, "entry price");
  ok(has(board(city), "entry", "beschwerde"), "expensive entrance → complaint");
  ok(run(city, { op: "cstate", coaster: id, state: "closed" }).ok, "close the ride");
  ok(has(board(city), "ride-closed", "wunsch"), "closed ride → wish");
}

// 4. Habitats: hungry animals, empty habitat, happy animals.
{
  const city = park();
  const z = zoo(city);
  const habitat = z.habitats[0];
  habitat.fed = false;
  const hungry = board(city);
  const care = topic(hungry, "habitat-care", "beschwerde");
  ok(care && care.target?.kind === "habitat" && care.target.tile === habitat.cell, "hungry animals → complaint pointing at the habitat");
  habitat.fed = true;
  habitat.watered = true;
  for (const a of z.animals) { a.happy = 90; a.health = 95; }
  const happy = board(city);
  ok(has(happy, "habitat-happy", "lob"), "happy animals → praise");
  ok(run(city, { op: "pbuild", kind: "wald", cells: [P(21, 33)] }).ok, "second habitat");
  ok(has(board(city), "habitat-empty", "wunsch"), "empty habitat → wish");
}

// 5. Every comment: valid target, German text without emoji, unique visitor names, stable ids.
{
  const city = park();
  ride(city);
  run(city, { op: "sprice", tile: P(19, 20), price: 14 });
  ticks(city, 4);
  const r = board(city);
  const z = zoo(city);
  const emoji = /\p{Extended_Pictographic}/u;
  const names = new Set<string>();
  for (const c of r.comments) {
    ok(c.text.length >= 12 && c.text.length <= 120, `short sentence (${c.text})`);
    ok(!emoji.test(c.text) && !emoji.test(c.name) && !emoji.test(c.icon), `no emoji in "${c.text}"`);
    ok(/^[A-ZÄÖÜ][a-zäöüß]+ [A-Z]\.$/.test(c.name), `visitor name "${c.name}"`);
    ok(!names.has(c.name), `unique name ${c.name}`);
    names.add(c.name);
    ok(!/undefined|NaN|\{x\}|\[object/.test(c.text), `clean text "${c.text}"`);
    if (c.target?.kind === "habitat") ok(z.habitats.some((h) => h.cell === c.target!.tile), "habitat target exists");
    if (c.target?.kind === "ride") ok(z.coasters!.some((k) => k.id === c.target!.id), "ride target exists");
  }
  ok(new Set(r.comments.map((c) => c.id)).size === r.comments.length, "unique comment ids");
  ok(r.comments.length <= 48, "board capped");
}

// 6. Coop: same state → same board, whatever the clone, tick or call order. Mutating the state changes it.
{
  const city = park();
  ride(city);
  ticks(city, 3);
  const a = board(city);
  const copy = cloneZoo(JSON.parse(JSON.stringify(zoo(city))))!;
  const b = parkFeedback(copy)!;
  ok(JSON.stringify(a) === JSON.stringify(b), "a cloned/serialized state gives an identical board (coop, reload)");
  city.tick += 777;
  ok(JSON.stringify(board(city)) === JSON.stringify(a), "the board does not depend on the clock");
  ok(JSON.stringify(board(city)) === JSON.stringify(a), "repeatable");
  const other = park(7);
  ride(other);
  ticks(other, 3);
  ok(JSON.stringify(board(other)) === JSON.stringify(a), "same game, same board on a second server run");
  run(other, { op: "sprice", tile: P(19, 20), price: 15 });
  ok(JSON.stringify(board(other)) !== JSON.stringify(a), "a changed price changes the board");
}

// 7. Detail: facts from the park state; no place and no jump label when there is no target.
{
  const city = park();
  const z = zoo(city);
  const r = board(city);
  const placed = r.comments.find((c) => c.target);
  const homeless = r.comments.find((c) => !c.target) ?? r.topics.find((topic) => !topic.target);
  ok(!!placed, "there is a comment with a place");
  const detail = feedbackDetail(z, { open: "comment", id: placed!.id })!;
  ok(detail.name === placed!.name && detail.text === placed!.text, "detail shows the visitor and the wording");
  ok(detail.place === placed!.target!.label, `place comes from the target (${detail.place})`);
  ok(detail.target !== null && fbGoLabel(detail.target).length > 0, `jump label "${detail.target ? fbGoLabel(detail.target) : ""}"`);
  ok(detail.facts.every((fact) => fact.length > 0 && !/undefined|NaN/.test(fact)), "facts are clean");
  if (placed!.target!.kind === "habitat") {
    const count = z.animals.filter((a) => a.cell === placed!.target!.tile).length;
    ok(detail.facts.some((fact) => fact.includes(`${count} Tie`)), `habitat fact names the ${count} animals`);
  }
  const missing = feedbackDetail(z, { open: "comment", id: "does-not-exist" });
  ok(missing === null, "unknown comment → no detail");
  const same = feedbackDetail(JSON.parse(JSON.stringify(z)), { open: "comment", id: placed!.id });
  ok(JSON.stringify(same) === JSON.stringify(detail), "detail is deterministic");
  const loose = r.comments.find((c) => !c.target);
  if (loose) {
    const empty = feedbackDetail(z, { open: "comment", id: loose.id })!;
    ok(empty.place === null && empty.target === null, "a comment without a place has no jump target");
  } else if (homeless && !("id" in homeless)) {
    const empty = feedbackDetail(z, { open: "topic", topic: (homeless as { topic: string }).topic, category: (homeless as { category: "lob" | "beschwerde" | "wunsch" }).category })!;
    ok(empty.place === null && empty.target === null, "a topic without a place has no jump target");
  } else {
    const overall = feedbackDetail(z, { open: "topic", topic: "overall", category: "lob" });
    ok(!overall || (overall.place === null && overall.target === null), "overall praise has no jump target when present");
  }
  const topic = r.topics.find((entry) => entry.target);
  if (topic) {
    const top = feedbackDetail(z, { open: "topic", topic: topic.topic, category: topic.category })!;
    ok(top.name === null && top.count === topic.count && top.place === topic.target!.label, "topic detail has the visitor count and the place, not a single name");
    ok(fbGoLabel(topic.target!) === fbGoLabel(top.target!), "topic jump label matches");
  }
}

console.log(`feedback-tests: ${checks} checks ok`);
