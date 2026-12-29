/** Einschienenbahn: Linien aus freien Punkten, Fahrplan, Kosten, Speichern und Koop-Befehl. */
import {
  applyCommand,
  cellIndex,
  cellMiddle,
  cityLedger,
  cityToSave,
  cleanTrainLine,
  createCity,
  houseHappiness,
  isRail,
  parseCommand,
  railBooks,
  railNetwork,
  saveToCity,
  stepSimulation,
  stopVisit,
  TRAIN_ACCEL,
  TRAIN_MAX_LINES,
  TRAIN_MODELS,
  trainLines,
  trainPose,
  trainProblem,
  trainTrack,
  trackPoint,
  ServiceKind,
  Zone,
  type CityState,
  type TrainLine,
} from "../shared/src/index.ts";

function fail(message: string): never {
  throw new Error(`monorail: ${message}`);
}
const ok = (is: boolean, message: string): void => { if (!is) fail(message); };

function flat(): CityState {
  const city = createCity();
  city.terrain.fill(0);
  city.funds = 500_000;
  return city;
}

const row = (city: CityState, x0: number, x1: number, y: number): number[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => cellIndex(city, x0 + i, y));
const line = (city: CityState, cells: [x: number, y: number, stop: 0 | 1][], more: Partial<TrainLine> = {}): TrainLine => ({
  id: 1, name: "Probe", loop: false, model: 0, color: 0, ...more,
  points: cells.flatMap(([x, y, stop]) => { const m = cellMiddle(city, cellIndex(city, x, y)); return [m.x, m.z, stop]; }),
});

export function runMonorailTests(): void {
  const city = flat();
  const road = row(city, 10, 30, 21);
  ok(applyCommand(city, { type: "road", cells: road }).ok, "road");
  const homes = row(city, 10, 30, 23);
  ok(applyCommand(city, { type: "zone", zone: Zone.Residential, cells: row(city, 10, 30, 22) }).ok, "zone");
  for (const home of row(city, 10, 30, 22)) city.levels[home] = 2;

  // Over a road and houses to the other side: only the stops need ground
  const first = line(city, [[12, 19, 1], [20, 24, 0], [28, 19, 1]]);
  ok(trainProblem(city, first) === null, `problem ${trainProblem(city, first)?.text}`);
  const before = city.funds;
  const built = applyCommand(city, { type: "train", id: 1, line: first });
  ok(built.ok && built.spent > 0 && before - city.funds === built.spent, `cost ${built.spent}`);
  ok(trainLines(city).length === 1, "line missing");
  const stop = cellIndex(city, 12, 19);
  ok(isRail(city, stop) && !isRail(city, cellIndex(city, 20, 24)), "stop cells");
  ok(!applyCommand(city, { type: "zone", zone: Zone.Commercial, cells: [stop] }).ok && city.zones[stop] === 0, "built on a stop");
  ok(!applyCommand(city, { type: "train", id: 2, line: line(city, [[12, 21, 1], [28, 26, 1]], { id: 2 }) }).ok, "stop on a road");
  ok(!applyCommand(city, { type: "train", id: 9, line: null }).ok, "removed a line that is not there");

  const books = railBooks(city);
  ok(books.riders > 0 && books.income > 0 && books.upkeep > 0, `books ${JSON.stringify(books)}`);
  ok(cityLedger(city).upkeep > cityLedger(flat()).upkeep, "running costs missing");
  ok(railNetwork(city).relief[cellIndex(city, 12, 22)] === 1, "relief");
  ok(Number.isFinite(houseHappiness(city, homes[0]!).score), "happiness");

  // Timetable: every train stays on the line, moves without jumps, calls at both stops
  for (let model = 0; model < TRAIN_MODELS.length; model += 1) for (const loop of [false, true]) {
    const track = trainTrack(line(city, [[12, 19, 1], [20, 14, 0], [28, 19, 1], [20, 27, 1]], { model, loop }));
    ok(track.stops.length === 3 && track.trains > 0 && track.period > 0, "track");
    const top = TRAIN_MODELS[model]!.speed;
    for (let n = 0; n < track.trains; n += 1) {
      const seen = new Set<number>();
      let last = trainPose(track, 0, n);
      for (let t = 0.1; t < track.period * 1.2; t += 0.1) {
        const pose = trainPose(track, t, n);
        let step = Math.abs(pose.s - last.s);
        if (loop) step = Math.min(step, track.path.length - step);
        ok(step <= top * 0.1 + 0.01, `train jumps ${step.toFixed(2)} m, model ${model}`);
        ok(pose.s >= -0.01 && pose.s <= track.path.length + 0.01, "off the line");
        if (pose.stopped >= 0) {
          seen.add(pose.stopped);
          ok(stopVisit(track, pose.stopped, t).halt >= 0, "stop does not know of its train");
        }
        const p = trackPoint(track, pose.s);
        ok(Number.isFinite(p.x + p.z + p.yaw), "pose NaN");
        last = pose;
      }
      ok(seen.size === 3, `stops ${seen.size}`);
    }
  }
  ok(TRAIN_ACCEL > 0, "accel");

  // An open line has room for the whole train behind its last stop
  const open = trainTrack(first);
  ok(open.stops[0]! > 5 && open.path.length - open.stops[1]! > 5, "no room at the ends");

  // A stop too few: it stands, but nothing runs
  ok(trainTrack(line(city, [[12, 30, 1], [28, 30, 0]])).trains === 0, "one stop is not a line");
  const wet = flat();
  wet.terrain[cellIndex(wet, 28, 19)] = 1;
  ok(trainProblem(wet, line(wet, [[12, 19, 1], [28, 19, 1]])) !== null, "stop in the water");
  ok(trainProblem(wet, line(wet, [[12, 19, 1], [28, 19, 0], [32, 19, 1]])) === null, "over water");
  const park = flat();
  park.services[cellIndex(park, 20, 19)] = ServiceKind.Tierpark;
  ok(trainProblem(park, line(park, [[12, 19, 1], [28, 19, 1]])) !== null, "through the Erlebnispark");
  const poor = flat();
  poor.funds = 100;
  ok(applyCommand(poor, { type: "train", id: 1, line: first }).reason === "funds" && poor.funds === 100 && trainLines(poor).length === 0, "without money");

  // Changing costs only what is new, tearing down brings a third
  const name = city.funds;
  ok(applyCommand(city, { type: "train", id: 1, line: { ...first, name: "Küste", color: 2 } }).ok && city.funds === name && trainLines(city)[0]!.name === "Küste", "new name");
  const saved = saveToCity(cityToSave(city, "bahn"));
  ok(JSON.stringify(trainLines(saved!)) === JSON.stringify(trainLines(city).map(cleanTrainLine)), "save");
  ok(applyCommand(city, { type: "train", id: 1, line: null }).ok && city.funds > name && city.funds < name + built.spent / 2 && trainLines(city).length === 0, "tear down");
  for (let id = 1; id <= TRAIN_MAX_LINES + 1; id += 1) {
    city.funds = 500_000;
    const more = applyCommand(city, { type: "train", id, line: line(city, [[34, 2 + id * 5, 1], [50, 2 + id * 5, 1]], { id }) });
    ok(more.ok === (id <= TRAIN_MAX_LINES), `line ${id}`);
  }
  for (let tick = 0; tick < 8; tick += 1) stepSimulation(city);
  ok(Number.isFinite(city.funds), "simulation");

  // Over the wire, and rubbish from it
  const wire = parseCommand(JSON.parse(JSON.stringify({ type: "train", id: 1, line: first })));
  ok(wire?.type === "train" && wire.line?.points.length === first.points.length, "parse");
  ok(parseCommand({ type: "train", id: 1, line: null })?.type === "train", "parse null");
  ok(parseCommand({ type: "rail", cells: [1] }) === null, "old command");
  for (const bad of [null, 4, {}, { ...first, points: [1, 2] }, { ...first, points: [NaN, 1, 1, 2, 3, 1] }, { ...first, id: -1 }]) ok(cleanTrainLine(bad) === null, `rubbish ${JSON.stringify(bad)}`);

  // Saves from before: the old cell track goes, everything else stays
  const legacy = flat();
  ok(applyCommand(legacy, { type: "road", cells: road }).ok, "legacy road");
  for (const cell of row(legacy, 10, 20, 19)) legacy.rail[cell] = 26;
  const loaded = saveToCity(cityToSave(legacy, "alt"))!;
  ok(loaded.rail.every((v) => v === 0) && loaded.roads[road[0]!] !== 0, "old save");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runMonorailTests();
  console.log("monorail tests ok");
}
