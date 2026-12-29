/** The avenue: price, lines below it, upgrading an old street, tearing it down. */
import { applyCommand, avenueCellCost, canPlace, COST, createCity, isAvenue, isBridge, isLine, isPipe, isRoad, isWater, parseCommand, Zone } from "../shared/src/index.ts";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, more: unknown = ""): void => {
  if (ok) { passed += 1; return; }
  failed += 1;
  console.error(`FEHLER ${name}`, more);
};

const city = createCity(64, 64, { seed: 42 });
city.funds = 100_000;
let row: number[] = [];
for (let y = 20; y < 44 && row.length < 6; y += 1) for (let x = 20; x < 40; x += 1) {
  const cells = [0, 1, 2, 3, 4, 5].map((n) => y * 64 + x + n);
  if (cells.every((i) => canPlace(city, i, "road") && !isWater(city, i))) { row = cells; break; }
}
check("Platz gefunden", row.length === 6);
const [a, b, c, d, e, f] = row as [number, number, number, number, number, number];

check("Befehl wird gelesen", JSON.stringify(parseCommand({ type: "avenue", cells: [a, b] }, city)) === JSON.stringify({ type: "avenue", cells: [a, b] }));
applyCommand(city, { type: "road", cells: [a, b] });
let before = city.funds;
check("alte Straße zählt mit", avenueCellCost(city, a) === COST.avenue - COST.road);
let result = applyCommand(city, { type: "avenue", cells: [a, b, c, d] });
check("gebaut", result.ok && result.applied.length === 4, result);
check("Preis", before - city.funds === 4 * COST.avenue - 2 * COST.road, before - city.funds);
check("Straße, Strom und Wasser", [a, b, c, d].every((i) => isAvenue(city, i) && isRoad(city, i) && isLine(city, i) && isPipe(city, i)));
check("hängt zusammen", (city.roads[b]! & 15) === 10 && (city.lines[b]! & 15) === 10, city.roads[b]);
check("zweimal geht nicht", !applyCommand(city, { type: "avenue", cells: [a] }).ok);
check("Straße macht sie nicht kaputt", !applyCommand(city, { type: "road", cells: [a] }).ok && isAvenue(city, a));
applyCommand(city, { type: "road", cells: [e] });
check("Nachbar lässt sie heil", isAvenue(city, d) && (city.roads[d]! & 15) === 10 && !isAvenue(city, e));
applyCommand(city, { type: "zone", zone: Zone.Residential, cells: [f] } as never);
check("nicht über ein Baufeld", !city.zones[f] || !applyCommand(city, { type: "avenue", cells: [f] }).ok || city.zones[f] === 0, city.zones[f]);

before = city.funds;
applyCommand(city, { type: "bulldoze", cells: [d] });
check("Abriss gibt ein Drittel zurück", !isRoad(city, d) && city.funds - before === Math.floor(COST.avenue / 3), city.funds - before);
city.funds = 10;
result = applyCommand(city, { type: "avenue", cells: [d] });
check("ohne Geld keine Allee", !result.ok && !isRoad(city, d), result);

city.funds = 100_000;
const river = city.terrain.findIndex((_, i) => isWater(city, i) && canPlace(city, i, "avenue"));
if (river >= 0) {
  applyCommand(city, { type: "avenue", cells: [river] });
  check("übers Wasser als Brücke", isBridge(city, river) && isAvenue(city, river));
}

console.log(`avenue-tests: ${passed} ok, ${failed} Fehler`);
if (failed) process.exit(1);
