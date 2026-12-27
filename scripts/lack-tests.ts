/**
 * Lackiererei, Hausmeister, Maskottchen: Farben/Wagenzahl/Name der Bahnen (Kosten, Grenzen, Migration alter Bahnen),
 * Müll auf den Wegen (Menge, Mülleimer, Hausmeister, Determinismus), Straßenkünstler (Anheuern, Wirkung, Grenzen),
 * Sterne-Sauberkeit und Speicherstand.
 *   npx tsx scripts/lack-tests.ts
 */
import {
  ACT_INFO, CARS_DEFAULT, CARS_MAX, CARS_MIN, CAR_COST, GRID_SIZE, JANITOR, LITTER_MAX, MAX_ACTS, PAINT_COLORS, PAINT_COST, ServiceKind, Zone,
  applyCommand, grantReserve, cellIndex, cleanCoasterName, cloneZoo, coasterCars, coasterPaint, createCity, ensureProgress, litterShare, litterTotal, parkIndex, parkRating, parkReport,
  parkStars, parseZooOp, rideRefs, stepZoo, zooOf, type CityState, type PieceKind, type StarInput, type ZooOp,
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

function park(seed = 7, bins = 0): CityState {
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
  for (let b = 0; b < bins; b += 1) ok(run(city, { op: "pbuild", kind: "bin", cells: [P(19, 14 + b * 2)] }).ok, "bin");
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

// ---- 1. Lackiererei
{
  const city = park();
  const id = ride(city);
  const c = () => zoo(city).coasters!.find((entry) => entry.id === id)!;
  // Seit 0.82 (Wagen-Upgrade) speichern neue Bahnen cars = CARS_START (1). Hier das Feld löschen,
  // um eine alte Bahn ohne gespeicherte Wagenzahl nachzustellen: die soll weiter mit 4 Wagen fahren.
  delete c().cars;
  // Old coaster: no paint/cars stored, defaults are today's look.
  ok(c().paint === undefined && c().cars === undefined, "a fresh coaster stores no paint");
  ok(coasterCars(c()) === CARS_DEFAULT && CARS_DEFAULT === 4, "default 4 cars");
  const base = Math.abs(id) % 4;
  const def = coasterPaint(c());
  ok(def.rail === base && def.train === base && def.support === 6, "default paint = classic colours of the id, cream supports");
  ok(PAINT_COLORS[0].name === "Rot" && PAINT_COLORS[1].name === "Blau" && PAINT_COLORS[2].name === "Grün" && PAINT_COLORS[3].name === "Violett", "first four palette entries are the old colours");
  ok(PAINT_COLORS[6].name === "Elfenbein" && PAINT_COLORS[6].rail === 0xf6ebd9, "support default is the cream of the style guide");
  const refs = rideRefs(zoo(city).coasters);
  ok(refs[0].cars === 4, "ride ref carries 4 cars by default");

  const funds = city.funds;
  const paint = run(city, { op: "cstyle", coaster: id, rail: 4, support: 9, train: 5 });
  ok(paint.ok && paint.spent === PAINT_COST && funds - city.funds === PAINT_COST, "repaint costs PAINT_COST once");
  ok(JSON.stringify(c().paint) === JSON.stringify({ rail: 4, support: 9, train: 5 }), "paint stored");
  ok(c().cars === undefined, "cars untouched");
  const f2 = city.funds;
  const more = run(city, { op: "cstyle", coaster: id, cars: CARS_MAX });
  ok(more.ok && more.spent === (CARS_MAX - CARS_DEFAULT) * CAR_COST && f2 - city.funds === (CARS_MAX - CARS_DEFAULT) * CAR_COST && c().cars === CARS_MAX, "cars up to the max cost (CARS_MAX - CARS_DEFAULT) * CAR_COST");
  ok(rideRefs(zoo(city).coasters)[0].cars === CARS_MAX, "ride ref follows the cars");
  const f3 = city.funds;
  ok(run(city, { op: "cstyle", coaster: id, cars: 3 }).ok && c().cars === 3 && city.funds === f3, "fewer cars are free");
  ok(run(city, { op: "cstyle", coaster: id, name: "  Blitzschlag  " }).ok && c().name === "Blitzschlag" && city.funds === f3, "rename is free and trimmed");
  ok(!run(city, { op: "cstyle", coaster: id, name: "   " }).ok, "empty name rejected");
  ok(!run(city, { op: "cstyle", coaster: 999, cars: 4 }).ok, "unknown coaster rejected");
  ok(!run(city, { op: "cstyle", coaster: id, cars: 9 }).ok && !run(city, { op: "cstyle", coaster: id, cars: 1.5 }).ok && !run(city, { op: "cstyle", coaster: id, rail: 99 }).ok && !run(city, { op: "cstyle", coaster: id, train: -1 }).ok, "out-of-range cars/colours rejected by the sim itself");
  const poor = city.funds;
  city.funds = 100;
  const r = run(city, { op: "cstyle", coaster: id, cars: CARS_MAX });
  ok(!r.ok && r.reason === "funds" && c().cars === 3 && city.funds === 100, "not enough money: nothing changes");
  city.funds = poor;
  // The ride still carries people and has stars/economy: report works with every car count.
  for (const cars of [CARS_MIN, 3, 4, 5, CARS_MAX]) {
    ok(run(city, { op: "cstyle", coaster: id, cars }).ok, `cars ${cars}`);
    ticks(city, 8);
    const rep = parkReport(zoo(city))!;
    ok(rep.economy.rides.length === 1 && rep.economy.rides[0].riders > 0 && Number.isFinite(rep.economy.satisfaction), `economy runs with ${cars} cars`);
    ok(parkRating(zoo(city))!.stars.stars >= 0, `stars compute with ${cars} cars`);
  }
  // Throughput scales with the train, at 4 cars exactly like before.
  const per = (cars: number) => { run(city, { op: "cstyle", coaster: id, cars }); return parkReport(zoo(city))!.economy.rides[0]; };
  zoo(city).visitors = 400;
  ok(per(CARS_MAX).riders >= per(CARS_MIN).riders, "bigger trains carry at least as many riders");
  ok(per(CARS_MIN).wait >= per(CARS_MAX).wait, "bigger trains wait less when the line is long");

  // Parser: only valid values, at least one change.
  ok(parseZooOp({ op: "cstyle", coaster: 1, rail: 3 })?.op === "cstyle", "parse ok");
  ok(parseZooOp({ op: "cstyle", coaster: 1 }) === null, "parse: nothing to change");
  ok(parseZooOp({ op: "cstyle", coaster: 1, cars: CARS_MAX + 1 }) === null && parseZooOp({ op: "cstyle", coaster: 1, cars: CARS_MIN - 1 }) === null, "parse: cars range");
  ok(parseZooOp({ op: "cstyle", coaster: 1, rail: PAINT_COLORS.length }) === null && parseZooOp({ op: "cstyle", coaster: 1, rail: -1 }) === null, "parse: colour range");
  ok(parseZooOp({ op: "cstyle", coaster: 1, name: "\u0001<>" }) === null, "parse: bad name");
  ok(cleanCoasterName("A<b>c") === "A b c" && cleanCoasterName("x".repeat(40))!.length === 24, "name cleaning");

  // Save round trip and garbage.
  const copy = cloneZoo(JSON.parse(JSON.stringify(zoo(city))))!;
  // Seit 0.126 (Mechaniker) kommen die Wartungsfelder beim Laden in fester Reihenfolge (wear, serviced);
  // die Schlüsselreihenfolge im JSON ist egal, deshalb hier inhaltlich vergleichen.
  const stable = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0))) : x));
  ok(stable(copy.coasters) === stable(zoo(city).coasters), "paint/cars survive a save round trip");
  const bad = JSON.parse(JSON.stringify(zoo(city)));
  bad.coasters[0].paint = { rail: 99, support: "x", train: 2.5 };
  bad.coasters[0].cars = 40;
  const cleaned = cloneZoo(bad)!.coasters![0];
  ok(cleaned.paint === undefined && cleaned.cars === undefined, "garbage paint/cars are dropped");
  bad.coasters[0].paint = { rail: 2 };
  bad.coasters[0].cars = 5;
  const partial = cloneZoo(bad)!.coasters![0];
  ok(partial.paint?.rail === 2 && partial.paint.support === 6 && partial.cars === 5, "partial paint is completed with the defaults");
  // Old save without any of the new fields loads and plays on.
  const old = JSON.parse(JSON.stringify(zoo(city)));
  delete old.coasters[0].paint; delete old.coasters[0].cars; delete old.litter; delete old.janitors; delete old.acts;
  const loaded = cloneZoo(old)!;
  ok(coasterCars(loaded.coasters![0]) === 4 && loaded.litter === undefined && loaded.janitors === undefined && loaded.acts === undefined, "old save = 4 cars, no litter, no staff");
}

// ---- 2. Müll und Hausmeister
const litterAfter = (bins: number, janitors: number, steps: number, seed = 7) => {
  const city = park(seed, bins);
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  zoo(city).visitors = 0;
  for (let k = 0; k < janitors; k += 1) ok(run(city, { op: "janitor", hire: true }).ok, "hire janitor");
  ticks(city, steps * 1);
  return city;
};
{
  const none = litterAfter(0, 0, 400);
  ok(zoo(none).visitors > 0, `visitors ${zoo(none).visitors}`);
  const amountNone = litterTotal(zoo(none));
  ok(amountNone >= 10, `litter piles up without bins (${amountNone})`);
  const tiles = Object.entries(zoo(none).litter!);
  ok(tiles.every(([tile, n]) => Number.isInteger(Number(tile)) && n >= 1 && n <= LITTER_MAX), "litter amounts valid");
  const paths = new Set<number>(line(20, 4, 20, 39).concat(line(8, 8, 32, 8)));
  ok(tiles.every(([tile]) => paths.has(Number(tile))), "litter lies on path tiles only");
  const withBins = litterAfter(3, 0, 400);
  ok(litterTotal(zoo(withBins)) < amountNone / 3, `bins keep it down (${litterTotal(zoo(withBins))} vs ${amountNone})`);
  const swept = litterAfter(0, 2, 400);
  ok(litterTotal(zoo(swept)) < amountNone / 3, `janitors keep it down (${litterTotal(zoo(swept))} vs ${amountNone})`);
  // Deterministic: the same run gives the same litter (coop clients/server).
  const again = litterAfter(0, 0, 400);
  ok(JSON.stringify(zoo(again).litter) === JSON.stringify(zoo(none).litter), "litter is deterministic");

  // Litter lowers satisfaction and the stars' Sauberkeit, a janitor brings it back; no litter = exactly as before.
  const city = litterAfter(0, 0, 400);
  const z = zoo(city);
  const dirty = parkReport(z)!;
  const clean = JSON.parse(JSON.stringify(z)); delete clean.litter;
  const cleanZ = cloneZoo(clean)!;
  const cleanRep = parkReport(cleanZ)!;
  ok(dirty.economy.satisfaction < cleanRep.economy.satisfaction, `litter lowers satisfaction (${dirty.economy.satisfaction} < ${cleanRep.economy.satisfaction})`);
  ok(cleanRep.economy.satisfaction - dirty.economy.satisfaction <= 12, "litter penalty is capped at 12 points");
  const sd = parkRating(z)!.input; const sc = parkRating(cleanZ)!.input;
  ok((sd.litter ?? 0) > 0 && (sc.litter ?? 0) === 0, "star input has the litter share");
  const part = (zz: typeof z) => parkRating(zz)!.stars.parts.find((p) => p.key === "clean")!.value;
  ok(part(z) < part(cleanZ), `Sauberkeit drops with litter (${part(z)} < ${part(cleanZ)})`);
  ok(part(z) >= part(cleanZ) * 0.5 - 0.01, "litter takes at most half of the Sauberkeit");
  // Old save (no litter fields) = same stars as the same park without litter: nothing crashes at load.
  const oldLike = JSON.parse(JSON.stringify(cleanZ)); delete oldLike.litter; delete oldLike.janitors;
  ok(parkRating(cloneZoo(oldLike)!)!.stars.stars === parkRating(cleanZ)!.stars.stars, "old saves keep their stars");

  // Janitor ops
  const c2 = park(); const funds = c2.funds;
  grantReserve(c2, "janitor", 6);
  grantReserve(c2, "artist", 8);
  grantReserve(c2, "mascot", 8);
  const h = run(c2, { op: "janitor", hire: true });
  ok(h.ok && h.spent === 0 && c2.funds === funds && zoo(c2).janitors === 1, "hire from reserve costs no extra money");
  for (let k = 1; k < JANITOR.max; k += 1) ok(run(c2, { op: "janitor", hire: true }).ok, "hire up to max");
  ok(!run(c2, { op: "janitor", hire: true }).ok && zoo(c2).janitors === JANITOR.max, "max janitors");
  for (let k = 0; k < JANITOR.max; k += 1) ok(run(c2, { op: "janitor", hire: false }).ok, "fire");
  ok(!run(c2, { op: "janitor", hire: false }).ok && zoo(c2).janitors === undefined, "no janitor left to fire");
  c2.funds = 10;
  ok(run(c2, { op: "janitor", hire: true }).ok && zoo(c2).janitors === 1 && c2.funds === 10, "fired staff return to reserve; rehire is free even with little money");
  // Upkeep is part of the costs.
  const c3 = park();
  grantReserve(c3, "janitor", 6);
  grantReserve(c3, "artist", 8);
  grantReserve(c3, "mascot", 8);
  ticks(c3, 4);
  const before = parkReport(zoo(c3))!.economy.upkeep;
  run(c3, { op: "janitor", hire: true });
  ok(Math.abs(parkReport(zoo(c3))!.economy.upkeep - before - JANITOR.upkeep) < 0.11, "janitor upkeep counted");
  // Stars count the janitor like two bins.
  const base: StarInput = { satisfaction: 80, visitors: 100, animals: [{ happy: 80, health: 80, species: "zebra" }], rides: [], bins: 1, toilets: 2 };
  const withJ = parkStars({ ...base, janitors: 2 }).parts.find((p) => p.key === "clean")!.value;
  const noJ = parkStars(base).parts.find((p) => p.key === "clean")!.value;
  ok(withJ > noJ, "janitors raise Sauberkeit when bins are short");
  ok(litterShare(0, 100) === 0 && litterShare(1000, 100) === 1 && litterShare(10, 400) > 0 && litterShare(10, 400) < 1, "litter share 0..1");
  // Parser
  ok(parseZooOp({ op: "janitor", hire: true })?.op === "janitor" && parseZooOp({ op: "janitor", hire: "yes" }) === null, "janitor parse");
  // Lost paths take their litter along; save round trip keeps litter.
  const c4 = litterAfter(0, 0, 400);
  const rt = cloneZoo(JSON.parse(JSON.stringify(zoo(c4))))!;
  ok(JSON.stringify(rt.litter) === JSON.stringify(zoo(c4).litter), "litter survives a save round trip");
  const first = Number(Object.keys(zoo(c4).litter!)[0]);
  ok(run(c4, { op: "pclear", cells: [first] }).ok, "clear a littered path tile");
  ticks(c4, 4);
  ok(zoo(c4).litter?.[first] === undefined, "litter vanishes with the path");
  const hacked = JSON.parse(JSON.stringify(zoo(c4))); hacked.litter = { 5: 3, 99999: 2, "-1": 1, 1: 99 };
  ok(cloneZoo(hacked)!.litter === undefined, "litter on non-path tiles is dropped on load");
}

// ---- 3. Maskottchen & Straßenkünstler
{
  const city = park();
  grantReserve(city, "janitor", 6);
  grantReserve(city, "artist", 8);
  grantReserve(city, "mascot", 8);
  id: {
    const funds = city.funds;
    const a = run(city, { op: "act", tile: P(20, 15), kind: "artist" });
    ok(a.ok && a.spent === 0 && city.funds === funds, "artist from reserve costs no extra money");
    ok(zoo(city).acts?.length === 1 && zoo(city).acts![0].tile === P(20, 15), "artist stored");
    ok(!run(city, { op: "act", tile: P(20, 15), kind: "mascot" }).ok, "one act per tile");
    ok(!run(city, { op: "act", tile: P(5, 30), kind: "mascot" }).ok, "grass tile rejected");
    ok(!run(city, { op: "act", tile: P(19, 20), kind: "mascot" }).ok, "stand tile rejected");
    const m = run(city, { op: "act", tile: P(20, 18), kind: "mascot" });
    ok(m.ok && m.spent === 0, "mascot from reserve costs no extra money");
    ok(!run(city, { op: "actfire", tile: P(1, 1) }).ok, "no act to let go");
    break id;
  }
  const z = zoo(city);
  const withActs = parkReport(z)!.economy;
  const bare = JSON.parse(JSON.stringify(z)); delete bare.acts;
  const without = parkReport(cloneZoo(bare)!)!.economy;
  ok(withActs.satisfaction > without.satisfaction, `entertainers lift satisfaction (${withActs.satisfaction} > ${without.satisfaction})`);
  ok(withActs.upkeep - without.upkeep > ACT_INFO.artist.upkeep + ACT_INFO.mascot.upkeep - 0.11, "entertainer upkeep counted");
  // They take the sting out of long waits near them: a crowd at a ride.
  const rc = park();
  grantReserve(rc, "janitor", 6);
  grantReserve(rc, "artist", 8);
  grantReserve(rc, "mascot", 8);
  const id = ride(rc);
  zoo(rc).visitors = 500;
  const refs = rideRefs(zoo(rc).coasters);
  const queueTile = refs[0].queue?.[0] ?? -1;
  const baseRep = parkReport(zoo(rc))!.economy;
  const near = parkReport(zoo(rc))!.summary.rides[0].access[0];
  ok(run(rc, { op: "act", tile: near, kind: "artist" }).ok, `artist next to the ride (${id}, ${queueTile})`);
  const softRep = parkReport(zoo(rc))!.economy;
  ok(softRep.satisfaction >= baseRep.satisfaction, "an artist at the queue never makes it worse");
  // An entertainer on the queue line of a ride stays there while the sim runs.
  {
    const qc = park();
  grantReserve(qc, "janitor", 6);
  grantReserve(qc, "artist", 8);
  grantReserve(qc, "mascot", 8);
    const rid = ride(qc);
    ok(run(qc, { op: "cqueue", coaster: rid }).ok, "queue line");
    const line2 = zoo(qc).coasters!.find((entry) => entry.id === rid)!.queue!;
    ok(line2.length >= 1, "queue has tiles");
    const tile = line2[line2.length - 1];
    ok(run(qc, { op: "act", tile, kind: "mascot" }).ok, "mascot on the queue line");
    ticks(qc, 80);
    const reloaded = cloneZoo(JSON.parse(JSON.stringify(zoo(qc))));
    ok(reloaded.acts?.some((a) => a.tile === tile), "mascot on the queue line survives a reload");
    ok(zoo(qc).acts?.some((a) => a.tile === tile), `mascot still on the queue line after the sim ran (${JSON.stringify(zoo(qc).acts)})`);
  }
  // Max count, fire, save round trip, tile validity after the path is gone.
  const many = park();
  grantReserve(many, "janitor", 6);
  grantReserve(many, "artist", 8);
  grantReserve(many, "mascot", 8);
  const tiles = line(20, 5, 20, 5 + MAX_ACTS);
  let hired = 0;
  for (const tile of tiles) if (run(many, { op: "act", tile, kind: "artist" }).ok) hired += 1;
  ok(hired === MAX_ACTS && zoo(many).acts!.length === MAX_ACTS, "at most MAX_ACTS");
  const rt = cloneZoo(JSON.parse(JSON.stringify(zoo(many))))!;
  ok(JSON.stringify(rt.acts) === JSON.stringify(zoo(many).acts), "acts survive a save round trip");
  ok(run(many, { op: "actfire", tile: tiles[0] }).ok && zoo(many).acts!.length === MAX_ACTS - 1, "let an act go");
  ok(run(many, { op: "pclear", cells: [tiles[1]] }).ok, "clear path under an act");
  ticks(many, 4);
  ok(!zoo(many).acts!.some((a) => a.tile === tiles[1]), "an act without a path is gone");
  const junk = JSON.parse(JSON.stringify(zoo(many))); junk.acts = [{ tile: 3, kind: "mascot" }, { tile: tiles[3], kind: "clown" }, { tile: tiles[3], kind: "artist" }, { tile: tiles[3], kind: "mascot" }, 7];
  const cleanedActs = cloneZoo(junk)!.acts;
  ok(cleanedActs?.length === 1 && cleanedActs[0].kind === "artist", "bad acts are dropped on load");
  ok(parseZooOp({ op: "act", tile: 5, kind: "mascot" })?.op === "act" && parseZooOp({ op: "act", tile: 5, kind: "dog" }) === null && parseZooOp({ op: "actfire", tile: 1e9 }) === null, "act parse");
  const broke = park(); broke.funds = 100;
  ok(run(broke, { op: "act", tile: P(20, 15), kind: "mascot" }).reason === "no_reserve", "act without reserve is rejected");
  grantReserve(broke, "mascot", 1);
  ok(run(broke, { op: "act", tile: P(20, 15), kind: "mascot" }).ok && broke.funds === 100, "act from reserve is free even with little money");
}
console.log(`lack-tests: ${checks} checks ok`);
