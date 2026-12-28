/** Snow park: free turning, tilt, length, joining rails end to end, saving, co-op protocol. */
import { applyCommand, cellIndex, cityToSave, collectFunparkObstacles, createCity, funparkJoins, funparkPose, funparkTune, funparkYaw, nextGrind, parseCommand, sampleLiveTerrainHeight, saveToCity, ServiceKind, snapFunpark, SHOW_TOWNS, createShowTown, cellCoords, cellToWorld } from "../shared/src/index.ts";

let n = 0;
const fails: string[] = [];
const ok = (yes: boolean, what: string): void => { n += 1; if (!yes) fails.push(what); };
const near = (a: number, b: number, by: number): boolean => Math.abs(a - b) <= by;

const city = createCity(undefined, undefined, { biome: "alpine", seed: 13, relief: 80 } as never);
city.funds = 1e7;
// A free strip of land, four cells long
const free = (x: number, y: number): boolean => applyCommand(structuredClone(city), { type: "service", index: cellIndex(city, x, y), kind: ServiceKind.FunparkRail }).ok;
let sx = -1;
let sy = -1;
for (let y = 30; y < 100 && sx < 0; y += 3) for (let x = 30; x < 96; x += 5) if ([0, 1, 2, 3].every((k) => free(x, y + k))) { sx = x; sy = y; break; }
ok(sx > 0, "Platz für vier Stücke");
const at = (k: number): number => cellIndex(city, sx, sy + k);
const place = (k: number, kind: number, tune: object | null = { yaw: 0 }): void => ok(applyCommand(city, { type: "service", index: at(k), kind, tune } as never).ok, `Stück ${k} gebaut`);
place(0, ServiceKind.FunparkRail);
place(1, ServiceKind.FunparkRail);
ok(funparkJoins(city, at(1)) === 0, "einzeln gebaut: nicht verbunden");
const second = snapFunpark(city, at(1));
ok(second !== null, "Nachbar in Reichweite");
ok(applyCommand(city, { type: "funpark", index: at(1), tune: second }).ok, "angeschlossen");
ok(funparkJoins(city, at(1)) === 1 && funparkJoins(city, at(0)) === 1, "beide hängen aneinander");
place(3, ServiceKind.FunparkBox);
place(2, ServiceKind.FunparkRail);
applyCommand(city, { type: "funpark", index: at(2), tune: snapFunpark(city, at(2)) });
ok(funparkJoins(city, at(2)) === 2, `Mittelstück schließt die Reihe (${funparkJoins(city, at(2))})`);

const all = collectFunparkObstacles(city);
let here = all.find((o) => o.cell === at(0))!;
let dir: 1 | -1 = 1;
let steps = 0;
for (let next = nextGrind(all, here, dir); next && steps < 9; next = nextGrind(all, here, dir)) { here = next.obstacle; dir = next.dir; steps += 1; }
ok(steps === 3 && here.cell === at(3), `durchgehend rutschen: ${steps} Übergänge`);

// Nothing sinks: both ends and the middle stay at or above the snow
for (const o of all) for (const t of [-0.5, 0, 0.5]) {
  const y = o.y + o.rise * o.len * t;
  const g = sampleLiveTerrainHeight(city, o.x + Math.sin(o.yaw) * o.len * t, o.z + Math.cos(o.yaw) * o.len * t);
  ok(y > g - 1.25, `Ende nicht im Boden (${(y - g).toFixed(2)})`);
}

// Tilt, paint, limits
applyCommand(city, { type: "funpark", index: at(0), tune: { yaw: 725, len: 99, front: 2, color: 4, dx: 50 } });
const tuned = funparkTune(city, at(0));
ok(tuned.yaw === 5 && tuned.len === 16 && tuned.dx === 8 && tuned.color === 4, "Werte bleiben in ihren Grenzen");
const flat = funparkPose(city, at(0), { ...tuned, front: 0 });
ok(near((funparkPose(city, at(0)).rise - flat.rise) * 16, 2, 0.01), "vorn 2 m höher");
ok(funparkPose(city, at(0), { front: 1 }, ServiceKind.FunparkKicker).scale > 1.4, "Kicker steiler");
ok(!applyCommand(city, { type: "funpark", index: 0, tune: { yaw: 5 } }).ok, "nur auf Funpark-Teilen");

// Protocol and save
const sent = parseCommand({ type: "funpark", index: at(0), tune: { yaw: "x", len: 7, hack: 1 } }) as { tune: object };
ok(JSON.stringify(sent.tune) === '{"len":7}', "Protokoll nimmt nur Bekanntes an");
const back = saveToCity(JSON.parse(JSON.stringify(cityToSave(city, "Test", "test"))));
ok(JSON.stringify(back?.progress?.funpark) === JSON.stringify(city.progress?.funpark), "gespeichert und geladen");
applyCommand(city, { type: "bulldoze", cells: [at(0)] });
ok(Object.keys(funparkTune(city, at(0))).length === 0, "Abriss räumt auf");

for (const t of SHOW_TOWNS.slice(1, 3)) {
  const town = createShowTown(t.id)!;
  for (const o of collectFunparkObstacles(town)) {
    const c = cellCoords(town, o.cell);
    const w = cellToWorld(town, c.x, c.y);
    ok(funparkTune(town, o.cell).yaw === funparkYaw(town, o.cell) && Math.hypot(o.x - w.x, o.z - w.z) < 0.01, `${t.name}: Teil liegt in Fahrtrichtung`);
  }
}
for (const fail of fails) console.log("FEHLER", fail);
console.log(`funpark-tests: ${n - fails.length} von ${n} ok`);
process.exit(fails.length ? 1 : 0);
