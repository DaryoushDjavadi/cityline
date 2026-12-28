import assert from "node:assert/strict";
import { buildOf } from "../client/src/ui/updateBanner.ts";
import { createShowTown, cloneConstruction } from "../shared/src/index.ts";
import * as shared from "../shared/src/index.ts";

// Another build on the server is recognised, a page without a build (dev server) is not
assert.equal(buildOf('<script src="/assets/index-AB_c-1.js">'), "assets/index-AB_c-1.js");
assert.equal(buildOf("<script src=/src/main.ts>"), null);

// The garden is an upgrade like the others and survives saving
assert.deepEqual(cloneConstruction({ upgrades: { 7: ["garden", "pool", "nope"] } })!.upgrades, { 7: ["garden", "pool"] });

// Trees beside an open coaster raise its thrill at once
const town = Object.values(shared.SHOW_TOWNS)[0]!;
const city = createShowTown(town.id);
const zoo = city.progress!.zoo!;
const coaster = zoo.coasters!.find((c) => c.stats && c.state === "open")!;
const thrill = coaster.stats!.excitement;
const near = new Set<number>();
for (const { tile } of shared.coasterLayout(coaster).tiles) near.add(tile);
const green = zoo.park!;
assert.ok(green && thrill > 0);
city.funds = 1e6;
let gone = 0;
const { parkXY, parkIndex, inPark } = shared;
const around = new Set<number>();
for (const tile of near) for (let dx = -3; dx <= 3; dx += 1) for (let dy = -3; dy <= 3; dy += 1) if (inPark(parkXY(tile).x + dx, parkXY(tile).y + dy)) around.add(parkIndex(parkXY(tile).x + dx, parkXY(tile).y + dy));
for (const tile of around) if (shared.applyCommand(city, { type: "zoo", zoo: { op: "pclear", cells: [tile] } } as never).ok) gone += 1;
const bare = coaster.stats!.excitement;
console.log(`Achterbahn: ${thrill} mit Grün, ${bare} nach dem Abräumen von ${gone} Feldern`);
assert.ok(gone > 0 && bare < thrill, "clearing the trees lowers the thrill");

// Every airfield lies level, on slopes too
for (const { id } of Object.values(shared.SHOW_TOWNS)) {
  const place = createShowTown(id);
  place.services.forEach((kind, i) => {
    if (kind !== shared.ServiceKind.Airport) return;
    const x = i % place.width;
    const y = Math.floor(i / place.width);
    const corners = [];
    for (let vy = y; vy <= y + 2; vy += 1) for (let vx = x - 1; vx <= x + 2; vx += 1) corners.push(shared.vertexHeight(place, vx, vy));
    assert.ok(Math.max(...corners) - Math.min(...corners) < 1e-6, `airfield in ${id} is level: ${corners.map((c) => c.toFixed(1))}`);
  });
}
console.log("cursor-list-tests ok");
