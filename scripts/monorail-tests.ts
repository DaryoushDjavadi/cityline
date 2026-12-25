import {
  RAIL_COST,
  RAIL_STATION_COST,
  RAIL_STATION,
  RAIL_TRACK,
  RAIL_TRAIN_DWELL,
  applyCommand,
  buildMeta,
  canPlace,
  cellIndex,
  cityLedger,
  cityToSave,
  createCity,
  houseHappiness,
  isRail,
  isRailStation,
  packCells,
  parseCommand,
  backupToSave,
  makeBackup,
  packedSubstance,
  saveSubstance,
  railBooks,
  railNetwork,
  railPoint,
  saveToCity,
  stepSimulation,
  trainPose,
  writeCity,
  ServiceKind,
  Zone,
  type CityState,
} from "../shared/src/index.ts";

function fail(message: string): never {
  throw new Error(`monorail: ${message}`);
}

function flat(): CityState {
  const city = createCity();
  city.terrain.fill(0);
  city.funds = 200_000;
  return city;
}

const row = (city: CityState, x0: number, x1: number, y: number): number[] => {
  const out: number[] = [];
  for (let x = x0; x <= x1; x += 1) out.push(cellIndex(city, x, y));
  return out;
};

export function runMonorailTests(): void {
  const city = flat();
  const track = row(city, 10, 24, 20);
  // Houses along a road next to the track.
  const road = row(city, 10, 24, 21);
  if (!applyCommand(city, { type: "road", cells: road }).ok) fail("road");
  const homes = row(city, 10, 24, 22);
  if (!applyCommand(city, { type: "zone", zone: Zone.Residential, cells: homes }).ok) fail("zone");
  for (const home of homes) city.levels[home] = 2;

  const before = city.funds;
  const laid = applyCommand(city, { type: "rail", cells: track });
  if (!laid.ok || laid.spent !== RAIL_COST * track.length || before - city.funds !== laid.spent) fail(`laying cost ${laid.spent}`);
  if (!track.every((cell) => isRail(city, cell))) fail("track missing");
  if ((city.rail[track[0]] & 15) !== 2 || (city.rail[track[3]] & 15) !== 10) fail(`links ${city.rail[track[0]]} ${city.rail[track[3]]}`);
  // Track runs over a road and under a house without touching them.
  if (!applyCommand(city, { type: "rail", cells: [cellIndex(city, 12, 21), cellIndex(city, 12, 22)] }).ok) fail("over road and house");
  if ((city.roads[cellIndex(city, 12, 21)] & 16) === 0 || city.levels[cellIndex(city, 12, 22)] !== 2) fail("rail removed ground");
  // A third link on a cell is refused (branching).
  const branch = applyCommand(city, { type: "rail", cells: [cellIndex(city, 12, 21), cellIndex(city, 12, 20)] });
  if (branch.ok && (city.rail[cellIndex(city, 12, 20)] & 15) === 14) fail("a cell got three links");
  // Re-laying the same cells is free.
  if (applyCommand(city, { type: "rail", cells: track }).spent !== 0) fail("relaying should be free");

  // Stations.
  const none = railNetwork(city);
  if (none.lines.length < 1 || none.workingStations !== 0) fail("no stations yet");
  if (!applyCommand(city, { type: "station", index: track[1] }).ok) fail("station 1");
  if (applyCommand(city, { type: "station", index: track[1] }).ok) fail("double station");
  if (applyCommand(city, { type: "station", index: cellIndex(city, 30, 30) }).ok) fail("station without track");
  const books1 = railBooks(city);
  if (books1.trains !== 0 || books1.income !== 0) fail("one station is not a line");
  if (!applyCommand(city, { type: "station", index: track[13] }).ok) fail("station 2");
  const net = railNetwork(city);
  const main = net.lines.find((line) => line.stops.length === 2);
  if (!main || main.trains < 1 || main.loop) fail("line with two stations should run");
  const books = railBooks(city);
  if (books.riders <= 0 || books.income <= 0 || books.upkeep <= 0) fail(`books ${JSON.stringify(books)}`);
  const ledger = cityLedger(city);
  const plain = flat();
  if (ledger.upkeep <= cityLedger(plain).upkeep) fail("running costs missing from ledger");
  if (!net.relief[cellIndex(city, 11, 22)]) fail("relief radius");

  // Happiness bonus near a working station.
  const near = houseHappiness(city, cellIndex(city, 11, 22)).score;
  const far = houseHappiness(city, cellIndex(city, 22, 22)).score;
  if (!(near >= far)) fail("happiness near station");

  // Timetable: starts at a stop, visits both stops, never leaves the line.
  const first = main.cells.indexOf(track[1]);
  const second = main.cells.indexOf(track[13]);
  const seen = new Set<number>();
  for (let t = 0; t < 400; t += 0.5) {
    const pose = trainPose(main, t, 0);
    if (pose.s < Math.min(first, second) - 1e-6 || pose.s > Math.max(first, second) + 1e-6) fail(`train left the line s=${pose.s}`);
    if (pose.stopped >= 0) seen.add(pose.stopped);
    const point = railPoint(city, main, pose.s);
    if (!Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(point.yaw)) fail("pose NaN");
  }
  if (seen.size !== 2) fail(`train should stop at both stations (${seen.size})`);
  if (trainPose(main, 0, 0).stopped < 0 || RAIL_TRAIN_DWELL < 1) fail("train starts at a stop");

  // Loops: close the track and the train runs round it.
  const ring = flat();
  const loop = [
    ...row(ring, 20, 24, 20),
    ...[21, 22, 23, 24].map((y) => cellIndex(ring, 24, y)),
    ...row(ring, 20, 23, 24).reverse(),
    ...[23, 22, 21, 20].map((y) => cellIndex(ring, 20, y)),
  ];
  if (!applyCommand(ring, { type: "rail", cells: loop }).ok) fail("loop");
  if (!applyCommand(ring, { type: "station", index: cellIndex(ring, 22, 20) }).ok || !applyCommand(ring, { type: "station", index: cellIndex(ring, 22, 24) }).ok) fail("loop stations");
  const ringLine = railNetwork(ring).lines[0];
  if (!ringLine || !ringLine.loop || ringLine.cells.length !== 16 || ringLine.trains < 1) fail("loop line");
  const wrapped = trainPose(ringLine, 123.4, 0);
  if (!Number.isFinite(railPoint(ring, ringLine, wrapped.s).x)) fail("loop pose");

  // Water: allowed (dearer), stations only on land.
  const wet = createCity();
  wet.funds = 100_000;
  const water = wet.terrain.indexOf(1);
  if (water < 0) fail("expected water");
  if (!applyCommand(wet, { type: "rail", cells: [water] }).ok) fail("track over water");
  if (applyCommand(wet, { type: "station", index: water }).ok) fail("station on water");
  // Not through the Erlebnispark.
  const park = flat();
  const gate = cellIndex(park, 30, 30);
  park.services[gate] = ServiceKind.Tierpark;
  if (applyCommand(park, { type: "rail", cells: [gate] }).ok) fail("rail through the Erlebnispark");

  // Funds: stop at the cell that no longer fits.
  const poor = flat();
  poor.funds = RAIL_COST * 2 + 5;
  const partial = applyCommand(poor, { type: "rail", cells: row(poor, 5, 9, 5) });
  if (!partial.ok || partial.reason !== "funds" || poor.funds !== 5) fail("partial funds");

  // Strip: station first, then the track piece, neighbours unlink.
  const gone = applyCommand(city, { type: "strip", layer: "rail", cells: [track[1]] });
  if (!gone.ok || isRailStation(city, track[1]) || !isRail(city, track[1])) fail("strip station only");
  if (!applyCommand(city, { type: "strip", layer: "rail", cells: [track[1]] }).ok || isRail(city, track[1])) fail("strip track");
  if ((city.rail[track[0]] & 2) !== 0 || (city.rail[track[2]] & 8) !== 0) fail("neighbours still linked");

  // Save/load and wire format (0.196: monorail paused — saveToCity cleanly strips legacy rail while wire format stays intact).
  const copy = saveToCity(cityToSave(city, "rail"));
  if (!copy) fail("save");
  if (copy.rail.some((value) => value !== 0)) fail("paused monorail should strip rail on load");
  const packed = packCells(city);
  const mirror = flat();
  writeCity(mirror, packed, buildMeta(city));
  if (mirror.rail[track[13]] !== city.rail[track[13]] || (mirror.rail[track[13]] & RAIL_STATION) === 0 || (mirror.rail[track[13]] & RAIL_TRACK) === 0) fail("wire format");
  // An old save (11 bytes per cell, no monorail layer) still loads.
  const count = city.width * city.height;
  const old = new Uint8Array(count * 11 + (packed.length - count * 12));
  for (let index = 0; index < count; index += 1) for (let b = 0; b < 11; b += 1) old[index * 11 + b] = packed[index * 12 + b];
  old.set(packed.subarray(count * 12), count * 11);
  const legacy = flat();
  writeCity(legacy, old, buildMeta(city));
  if (legacy.rail.some((value) => value !== 0)) fail("old save should have no monorail");
  if (legacy.zones[homes[0]] !== Zone.Residential || legacy.levels[homes[0]] !== 2 || legacy.roads[road[0]] === 0) fail("old save lost cells");
  for (let tick = 0; tick < 8; tick += 1) stepSimulation(city);
  if (!Number.isFinite(city.funds)) fail("sim after rail");

  // Commands survive the co-op wire.
  const wire = JSON.parse(JSON.stringify({ type: "rail", cells: [1, 2, 3] }));
  if (parseCommand(wire)?.type !== "rail" || parseCommand({ type: "station", index: 5 })?.type !== "station") fail("parse");
  if (parseCommand({ type: "strip", layer: "rail", cells: [4] })?.type !== "strip") fail("parse strip");
  if (canPlace(city, 0, "road") === undefined) fail("unreachable");
  void RAIL_STATION_COST;

  // Save protection (0.124): backups are RLE snapshots of the packed cells and must keep the rail layer.
  const saved = cityToSave(city, "rail-backup", "rail-id");
  const backup = makeBackup(saved, "rail-id");
  const fromBackup = backupToSave(backup, "rail-id");
  if (!fromBackup) fail("backup could not be restored");
  const back = saveToCity(fromBackup);
  if (!back) fail("backup to city");
  let railCells = 0;
  for (let index = 0; index < city.rail.length; index += 1) {
    if (city.rail[index] !== 0) railCells += 1;
  }
  if (railCells === 0) fail("test city has no rail");
  if (back.rail.some((value) => value !== 0)) fail("backup restore should strip paused monorail cleanly");
  // The write guard counts monorail cells as built substance.
  const railOnly = flat();
  if (!applyCommand(railOnly, { type: "rail", cells: row(railOnly, 5, 14, 5) }).ok) fail("rail only");
  const packedOnly = packCells(railOnly);
  if (saveSubstance(cityToSave(railOnly, "r")) !== 10 || packedSubstance(packedOnly) !== 10) fail(`rail substance ${saveSubstance(cityToSave(railOnly, "r"))} ${packedSubstance(packedOnly)}`);
}



if (import.meta.url === `file://${process.argv[1]}`) {
  runMonorailTests();
  console.log("monorail tests ok");
}
