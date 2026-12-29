/** Graffiti: the list of the city, finding a flat wall, and the policeman who sees, chases, catches or loses somebody. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { fitTag, wallHit } from "../client/src/render/wallTags.ts";
import type { SolidMesh } from "../client/src/walk/citySolids.ts";
import { beatPast, CHASE, Patrol, type PatrolWorld, type Runner } from "../client/src/walk/patrol.ts";
import { applyCommand, cleanTags, cloneProgress, commandCells, createCity, parseCommand, ServiceKind, TAG_MAX, type WallTag } from "../shared/src/index.ts";

let ok = 0;
const check = (what: string, right: boolean): void => {
  assert(right, what);
  ok += 1;
};
const near = (a: number, b: number, d = 0.03): boolean => Math.abs(a - b) <= d;
const art = "0123456789ab";
const tag = (over: Partial<WallTag> = {}): WallTag => ({ id: 0, art, cell: 45, x: 10, y: 1.5, z: 5, yaw: 0, w: 3, by: "Mila", ...over });

// ---- the city
const city = createCity(20, 20);
city.services[45] = ServiceKind.Police;
city.services[46] = ServiceKind.Police;
check("Sprühen", applyCommand(city, { type: "tag", tag: tag() }).ok && city.progress?.tags?.length === 1 && city.progress.tags[0]!.id === 1);
check("Daneben bleibt beides", applyCommand(city, { type: "tag", tag: tag({ x: 14 }) }).ok && city.progress!.tags!.length === 2);
check("Darüber ersetzt", applyCommand(city, { type: "tag", tag: tag({ x: 10.5, art: "aaaaaaaaaaaa" }) }).ok && city.progress!.tags!.length === 2 && city.progress!.tags!.some((one) => one.art === "aaaaaaaaaaaa" && one.id === 3));
check("Andere Seite der Wand bleibt", applyCommand(city, { type: "tag", tag: tag({ yaw: 3.142 }) }).ok && city.progress!.tags!.length === 3);
check("Kommt in der Kopie mit", JSON.stringify(cloneProgress(city.progress!)?.tags) === JSON.stringify(city.progress!.tags));
check("Nicht auf der Wiese", !applyCommand(city, { type: "tag", tag: tag({ cell: 3 }) }).ok && !applyCommand(city, { type: "tag", tag: tag({ cell: 9999 }) }).ok);
check("Wegputzen", applyCommand(city, { type: "tag", drop: 2 }).ok && city.progress!.tags!.length === 2 && !applyCommand(city, { type: "tag", drop: 2 }).ok);
applyCommand(city, { type: "tag", tag: tag({ cell: 46, x: 40 }) });
applyCommand(city, { type: "bulldoze", cells: [45] });
check("Abgerissen: nur die anderen bleiben", city.progress!.tags!.length === 1 && city.progress!.tags![0]!.cell === 46);
for (let i = 0; i < TAG_MAX + 5; i += 1) applyCommand(city, { type: "tag", tag: tag({ cell: 46, x: 100 + i * 5 }) });
check("Nicht mehr als die Grenze", city.progress!.tags!.length === TAG_MAX && city.progress!.tags!.every((one) => one.x >= 100));
check("Befehl geht durch", parseCommand({ type: "tag", tag: tag() })?.type === "tag" && parseCommand({ type: "tag", drop: 4 })?.type === "tag" && commandCells({ type: "tag", drop: 4 }).length === 0);
for (const bad of [{ art: "x" }, { x: NaN }, { w: 40 }, { w: 0 }, { cell: -1 }, { y: "1" }, { x: 1e9 }]) check(`Schlechter Befehl ${JSON.stringify(bad)}`, parseCommand({ type: "tag", tag: { ...tag(), ...bad } }) === null);
check("Name ohne Klammern", cleanTags([tag({ by: "<b>Mila" }), 5, null, tag()]).length === 1 && cleanTags([tag({ by: "<b>Mila" })])[0]!.by === "bMila");

// ---- walls
const house = new THREE.InstancedMesh(new THREE.BoxGeometry(6, 4, 6).translate(0, 2, 0), new THREE.MeshBasicMaterial(), 3);
const at = new THREE.Object3D();
[[0, 0, 0], [20, 0, 0], [40, 0, Math.PI / 4]].forEach(([x, z, turn], i) => {
  at.position.set(x!, 0, z!);
  at.rotation.y = turn!;
  at.updateMatrix();
  house.setMatrixAt(i, at.matrix);
});
const meshes: SolidMesh[] = [{ mesh: house, building: true }];
const wall = wallHit(meshes, 0, 1.5, 6, 0, -1, 3.4)!;
check("Wand gefunden", wall !== null && near(wall.z, 3) && near(wall.nz, 1) && near(wall.far, 3) && wall.ox === 0);
check("Zu weit weg", wallHit(meshes, 0, 1.5, 8, 0, -1, 3.4) === null);
check("Über dem Haus", wallHit(meshes, 0, 6, 6, 0, -1, 9) === null);
check("Bäume sind keine Wand", wallHit([{ mesh: house }], 0, 1.5, 6, 0, -1, 3.4) === null);
const spot = fitTag(meshes, wall, 0)!;
check("Groß in der Mitte", spot !== null && spot.w === 3 && near(spot.z, 3.02) && near(spot.yaw, 0));
check("Nicht im Boden", spot.y - spot.w * 0.3 >= 0.14);
const edge = fitTag(meshes, wallHit(meshes, 2, 1.5, 6, 0, -1, 3.4)!, 0)!;
check("Am Rand kleiner", edge !== null && edge.w < 3);
check("An der Kante gar nicht", fitTag(meshes, wallHit(meshes, 2.8, 1.5, 6, 0, -1, 3.4)!, 0) === null);
const slant = wallHit(meshes, 40 + 4, 1.5, 4, -Math.SQRT1_2, -Math.SQRT1_2, 5)!;
const turned = fitTag(meshes, slant, 0)!;
check("Gedrehtes Haus", turned !== null && near(turned.yaw, Math.PI / 4) && near(turned.x - 40, 3.02 * Math.SQRT1_2, 0.05));

// ---- the policeman
/** Free ground with one wall along x = 0, open beyond z = 20. */
const world = (over: Partial<PatrolWorld> = {}): PatrolWorld => ({ blocked: (x, z) => Math.abs(x) < 0.5 && Math.abs(z) < 20, ground: () => 0, night: () => false, ...over });
const who = (x: number, z: number, guilty = true, y = 0): Runner => ({ x, z, y, guilty });
const run = (cop: Patrol, seconds: number, move: (t: number) => Runner): string[] => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    cop.step(1 / 30, move(t));
    if (seen[seen.length - 1] !== cop.state) seen.push(cop.state);
  }
  return seen;
};
const way = [{ x: 10, z: 0 }, { x: 30, z: 0 }];
check("Unschuldige lässt er gehen", run(new Patrol(world(), way), 8, () => who(20, 3, false)).join() === "beat,gone");
check("Er erwischt, wer stehen bleibt", run(new Patrol(world(), way), 8, () => who(24, 3)).join() === "beat,startle,chase,caught" || run(new Patrol(world(), way), 8, () => who(24, 3)).join() === "startle,chase,caught");
check("Hinter der Wand sieht er nichts", run(new Patrol(world(), way), 8, () => who(-4, 0)).join() === "beat,gone");
check("Hinter seinem Rücken auch nicht", !run(new Patrol(world(), [{ x: 10, z: 30 }, { x: 40, z: 30 }]), 2, () => who(-4, 30)).includes("chase"));
check("Nachts sieht er weniger weit", run(new Patrol(world({ night: () => true }), way), 0.5, () => who(38, 0)).join() === "beat" && run(new Patrol(world(), way), 0.5, () => who(38, 0)).join() === "startle");
const fast = run(new Patrol(world(), way), 60, (t) => who(24 + Math.max(0, t - 0.4) * 11.4, 3, t < 1));
check("Rennen hängt ihn ab", fast.at(-1) === "gone" && fast.includes("gaveUp") && !fast.includes("caught"));
check("Gehen reicht nicht", run(new Patrol(world(), way), 20, (t) => who(24 + t * 6, 3)).at(-1) === "caught");
check("Aufs Dach kommt er nicht", (() => { const s = run(new Patrol(world(), way), 30, () => who(24, 3, true, 4)); return s.includes("chase") && !s.includes("caught") && s.at(-1) === "gone"; })());
const around = new Patrol(world(), [{ x: 25, z: 10 }, { x: 10, z: 10 }]);
const path = (t: number): Runner => (t < 2 ? who(6, 12 + t * 6) : t < 4 ? who(6 - (t - 2) * 6, 24) : who(-6, Math.max(0, 24 - (t - 4) * 6)));
check("Um die Ecke folgt er dem Weg", run(around, 14, path).at(-1) === "caught" && around.x < 0);
check("Er ist langsamer als Rennen, schneller als Gehen", CHASE < 11.4 && CHASE > 6);

const roads = new Uint8Array(400);
for (let i = 0; i < 20; i += 1) roads[100 + i] = roads[i * 20 + 10] = 1;
for (let i = 0; i < 40; i += 1) {
  const beat = beatPast(roads, 20, 110, 5, () => (i % 10) / 10)!;
  check("Der Weg führt vorbei, Feld an Feld", beat.includes(110) && beat.indexOf(110) >= 4 && beat.every((cell, k) => roads[cell] === 1 && (k === 0 || [1, 20].includes(Math.abs(cell - beat[k - 1]!)))));
}
check("Ohne Straßen keine Streife", beatPast(new Uint8Array(400), 20, 110, 5, () => 0) === null);

console.log(`graffiti-tests: ${ok} ok`);
