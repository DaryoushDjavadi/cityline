/** Buildings painted by the players: command, saving, moving, tearing down, and the models that come out of it. */
import { applyCommand, canLook, cleanLook, cleanLookSign, cloneProgress, createCity, LOOK_PAINTS, LOOK_ROOFS, parseCommand, ServiceKind, Zone, type BuildLook, type CityState } from "../shared/src/index.ts";
import { baseKey, lookKey, solarMount, variantCount } from "../client/src/render/buildingVariants.ts";
import { buildLookedModel, modelForBuilding } from "../client/src/render/models.ts";

let ok = 0, bad = 0;
const check = (name: string, good: boolean): void => { if (good) ok += 1; else { bad += 1; console.error(`FEHLER ${name}`); } };

const city: CityState = createCity(20, 20);
city.terrain.fill(0);
const land: number[] = [];
for (let i = 0; i < city.roads.length && land.length < 40; i += 1) if (city.terrain[i] === 0 && city.zones[i] === Zone.None && city.services[i] === ServiceKind.None && !city.roads[i]) land.push(i);
const [a, b, c, road] = land as [number, number, number, number];
for (const cell of [a, b]) { city.zones[cell] = Zone.Residential; city.levels[cell] = 1; }
city.zones[c] = Zone.Commercial; city.levels[c] = 1;

check("Haus lässt sich gestalten", canLook(city, a));
check("leeres Feld nicht", !canLook(city, road));
const look: BuildLook = { wall: 4, roof: 8, top: 4, balcony: true, sign: "EISDIELE" };
check("Befehl kommt durch", JSON.stringify(parseCommand({ type: "look", cells: [a], look })) === JSON.stringify({ type: "look", cells: [a], look: cleanLook(look) }));
check("Unsinn nicht", parseCommand({ type: "look", cells: [a], look: { wall: 99 } }) === null && parseCommand({ type: "look", cells: Array.from({ length: 60 }, (_, i) => i), look }) === null && parseCommand({ type: "look", cells: ["x"], look }) === null);
check("Schild sauber", cleanLookSign("<b>Käse & Öl</b>") === "BKÄSE & ÖLB" && cleanLook({ sign: "   " }) === null);
const before = city.revision;
check("anwenden", applyCommand(city, { type: "look", cells: [a, c, road], look: cleanLook(look) }).applied.length === 2 && city.revision > before);
check("steht im Spielstand", JSON.stringify(cloneProgress(city.progress!).looks) === JSON.stringify({ [a]: cleanLook(look), [c]: cleanLook(look) }));
applyCommand(city, { type: "road", cells: land.slice(10, 12) });
const free = land.slice(6).find((cell) => applyCommand(structuredClone(city), { type: "move", from: a, to: cell }).ok);
if (free !== undefined) {
  applyCommand(city, { type: "move", from: a, to: free });
  check("zieht mit um", city.progress!.looks?.[free]?.wall === 4 && city.progress!.looks?.[a] === undefined);
} else check(`Umzug möglich: ${land.slice(6, 14).map((cell) => applyCommand(structuredClone(city), { type: "move", from: a, to: cell }).reason)}`, false);
applyCommand(city, { type: "bulldoze", cells: [c] });
check("Abriss nimmt es mit", city.progress!.looks?.[c] === undefined);
applyCommand(city, { type: "look", cells: [free ?? a], look: null });
check("Original räumt auf", city.progress!.looks === undefined);

for (const base of ["cottage", "apartments", "tower", "shop", "office", "mall", "workshop", "factory", "plant"]) {
  for (let form = 0; form < variantCount(base); form += 1) {
    for (let top = -1; top < LOOK_ROOFS.length; top += 1) {
      const key = lookKey(base, { form, wall: 8, roof: 4, ...(top >= 0 ? { top, balcony: true, awning: 2, sign: "WWWWWWWWWWWWWW" } : {}) });
      const model = buildLookedModel(key);
      model.geometry.computeBoundingBox();
      const box = model.geometry.boundingBox!;
      const name = `${key}`;
      check(`${name} bleibt auf dem Feld`, box.min.x > -5.05 && box.max.x < 5.05 && box.min.z > -5.05 && box.max.z < 5.05 && box.min.y > -0.2);
      check(`${name} Höhe`, box.max.y < model.height + 1.2 && box.max.y > 2 && !Number.isNaN(box.max.y));
      check(`${name} Grundform`, baseKey(key) === base && Number.isFinite(solarMount(key).y));
    }
  }
}
for (const key of ["ownBungalow", "ownBeach", "ownChalet", "ownTown", "ownVilla"]) {
  const plain = buildLookedModel(key).geometry.getAttribute("color").array as Float32Array;
  const painted = buildLookedModel(lookKey(key, { wall: 11 })).geometry.getAttribute("color").array as Float32Array;
  let changed = 0;
  for (let i = 0; i < plain.length; i += 1) if (Math.abs(plain[i]! - painted[i]!) > 0.01) changed += 1;
  check(`${key} lässt sich streichen`, plain.length === painted.length && changed > 40);
}
city.progress!.looks = { [b]: { form: 0 } };
check("nur Bauart nimmt ein gemeinsames Modell", modelForBuilding(city, b)!.key === "cottage");
check("Farben haben Namen", new Set(LOOK_PAINTS.map((paint) => paint.name)).size === LOOK_PAINTS.length);
console.log(`looks-tests: ${ok} ok, ${bad} Fehler`);
if (bad) process.exit(1);
