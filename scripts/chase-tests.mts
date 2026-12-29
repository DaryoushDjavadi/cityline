/** Thieves that flee and patrol cars that follow, without any drawing. */
import { applyCommand, cellCoords, cellIndex, cellToWorld, cityBlocked, createCity, createShowTown, isRoad, SHOW_TOWNS, type CityState } from "../shared/src/index.ts";
import { ChaseCar, Hunt, roadCellNear, roadNeighbours, roadWay, Runaway } from "../client/src/walk/chase.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) passed += 1;
  else { failed += 1; console.error(`FEHLER ${name}`, more); }
};
const TOP = 27;
const DT = 1 / 30;
const city = createShowTown(SHOW_TOWNS[0]!.id);
const roads = [...city.roads.keys()].filter((i) => isRoad(city, i) && roadNeighbours(city, i).length > 1);
const world = (city: CityState, cell: number): { x: number; z: number } => { const { x, y } = cellCoords(city, cell); return cellToWorld(city, x, y); };

const start = roads[Math.floor(roads.length / 2)]!;
const goal = roads.find((cell) => { const way = roadWay(city, start, cell); return way !== null && way.length > 14; })!;
const way = roadWay(city, start, goal)!;
check("Weg hängt zusammen", way[0] === start && way.at(-1) === goal && way.every((cell, i) => i === 0 || roadNeighbours(city, way[i - 1]!).includes(cell)));
check("Straße in der Nähe", roadCellNear(city, world(city, start).x + 3, world(city, start).z - 3) === start);

// Somebody who simply drives after the thief
for (const seed of [0.2, 0.45, 0.7]) {
  const cell = roads[Math.floor(roads.length * seed)]!;
  const thief = new Runaway(cell, city, TOP);
  const from = world(city, roadNeighbours(city, cell).at(-1)!);
  const me = new ChaseCar(from.x, from.z, 0);
  let [end, bumps, wall, still, far] = ["", 0, 0, 0, 0];
  let time = 0;
  const trail: { x: number; z: number }[] = [];
  for (; time < 120 && !end; time += DT) {
    const was = { x: thief.car.x, z: thief.car.z };
    trail.push(was);
    while (trail.length > 1 && Math.hypot(trail[0]!.x - me.x, trail[0]!.z - me.z) < 4) trail.shift();
    me.drive(DT, trail[0]!.x, trail[0]!.z, TOP, city);
    const news = thief.step(DT, city, me);
    if (news === "bump") bumps += 1;
    if (news === "caught") end = news;
    if (cityBlocked(city, thief.car.x, thief.car.z, 0.4)) wall += 1;
    const moved = Math.hypot(thief.car.x - was.x, thief.car.z - was.z);
    if (moved < 0.02) still += 1;
    far = Math.max(far, moved);
  }
  check(`Dieb ${seed}: wird gestellt, aber nicht sofort`, end === "caught" && time > 5, [end, time, bumps]);
  check(`Dieb ${seed}: fährt durch keine Häuser und bleibt nicht stehen`, wall < 5 && still < 40 && far < TOP * DT * 1.2, [wall, still, far]);
}
{
  const thief = new Runaway(start, city, TOP);
  let gone = 0;
  for (let t = 0; t < 40; t += DT) thief.step(DT, city, { x: world(city, start).x, z: world(city, start).z, speed: 0 });
  gone = Math.hypot(thief.car.x - world(city, start).x, thief.car.z - world(city, start).z);
  check("ohne Verfolgung kommt er weg", gone > 60 && thief.held === 0, gone);
}
{
  const hunt = new Hunt(TOP);
  const me = { ...world(city, start), speed: 0 };
  let end = "";
  let time = 0;
  for (; time < 60 && !end; time += DT) end = hunt.step(DT, city, me) === "caught" ? "caught" : "";
  check("wer stehen bleibt, wird erwischt", end === "caught" && time > 3 && time < 40, [end, time]);
}
{
  // Off and away: far outside, nobody sees it
  const hunt = new Hunt(TOP);
  const me = { ...world(city, start), speed: 20 };
  for (let t = 0; t < 4; t += DT) hunt.step(DT, city, me);
  const hide = roads.map((cell) => world(city, cell)).find((at) => Math.hypot(at.x - me.x, at.z - me.z) > 220)!;
  Object.assign(me, hide);
  let end = "";
  let time = 0;
  for (; time < 60 && !end; time += DT) { const news = hunt.step(DT, city, me); if (news === "away" || news === "caught") end = news; }
  check("weit weg heißt abgehängt", end === "away" && time > 6 && time < 20, [end, time]);
}
{
  const hunt = new Hunt(TOP);
  const me = new ChaseCar(world(city, start).x, world(city, start).z, 0);
  const round = [...way, ...[...way].reverse()].map((cell) => world(city, cell));
  let at = 0;
  let wall = 0;
  let touching = 0;
  for (let t = 0; t < 50; t += DT) {
    if (Math.hypot(round[at]!.x - me.x, round[at]!.z - me.z) < 5) at = (at + 1) % round.length;
    me.drive(DT, round[at]!.x, round[at]!.z, TOP, city);
    hunt.step(DT, city, me);
    for (const { car } of hunt.patrols) {
      if (cityBlocked(city, car.x, car.z, 0.4)) wall += 1;
      if (Math.hypot(car.x - me.x, car.z - me.z) < 1.8) touching += 1;
    }
  }
  check("drei Streifen nach einer Weile", hunt.patrols.length === 3);
  check("sie bleiben dran", hunt.near < 90, hunt.near);
  check("nicht durch Häuser", wall < 90, wall);
  check("nicht durch das eigene Auto", touching < 30, touching);
}
{
  const small = createCity(16, 16, { seed: 3 });
  small.terrain.fill(0);
  applyCommand(small, { type: "road", cells: [cellIndex(small, 8, 8)] });
  const cell = [...small.roads.keys()].find((i) => isRoad(small, i));
  if (cell !== undefined) {
    const thief = new Runaway(cell, small, TOP);
    const hunt = new Hunt(TOP);
    for (let t = 0; t < 5; t += DT) { thief.step(DT, small, { x: 0, z: 0, speed: 0 }); hunt.step(DT, small, { x: 0, z: 0, speed: 0 }); }
    check("eine einzige Straße: nichts geht kaputt", Number.isFinite(thief.car.x) && hunt.patrols.every(({ car }) => Number.isFinite(car.x)));
  }
}
const t0 = performance.now();
{
  const hunt = new Hunt(TOP);
  const me = { ...world(city, start), speed: 20 };
  for (let i = 0; i < 1500; i += 1) hunt.step(DT, city, me);
}
const each = (performance.now() - t0) / 1500;
check("schnell genug", each < 1.5, each);
console.log(`chase-tests: ${passed} ok, ${failed} Fehler, ${each.toFixed(3)} ms je Bild`);
if (failed) process.exit(1);
