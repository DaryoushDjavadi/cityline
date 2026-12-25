import {
  applyCommand,
  canBlastMinePassage,
  cityToSave,
  createCity,
  MINE_PASSAGE_COUNT,
  mineBlastCost,
  mineCellExplore,
  mineDiscoveredMaterials,
  mineMaterials,
  mineOreYield,
  minePassages,
  mineVeinBonusMult,
  mineVeinCount,
  saveToCity,
  Zone,
} from "../shared/src/index.ts";

let passed = 0;
let failed = 0;
function ok(name: string, cond: boolean, detail?: unknown): void {
  if (cond) {
    passed += 1;
  } else {
    failed += 1;
    console.error("FAIL:", name, detail ?? "");
  }
}

const city = createCity(undefined, undefined, { seed: 4242, biome: "temperate", water: 0, lakes: 0, forest: 0, rivers: 0 });
city.funds = 25000;
const mineIdx = 10 * city.width + 10;
city.zones[mineIdx] = Zone.Mine;
city.levels[mineIdx] = 1;
city.utility[mineIdx] = 3; // power + water

// 1. Fresh mine starts with 0 blasted passages & 0 discovered veins
const initExplore = mineCellExplore(city, mineIdx);
ok("fresh mine blasted === 0", initExplore.blasted === 0, initExplore);
ok("fresh mine discovered === 0", initExplore.discovered === 0, initExplore);
ok("fresh mine has no discovered materials", mineDiscoveredMaterials(city, mineIdx).length === 0);
ok("fresh mine has no active materials", mineMaterials(city, mineIdx).length === 0);
ok("fresh mine ore yield is 0 before finding iron", mineOreYield(city, mineIdx, 4) === 0);
ok("cannot toggle undiscovered iron", !applyCommand(city, { type: "mine", index: mineIdx, action: "toggleMat", material: "iron" }).ok);

// 2. Deterministic layout has 3 iron veins, 1 coal, 1 copper, 1 gold, 2 caches
const passages = minePassages(city, mineIdx);
ok("8 passages generated", passages.length === MINE_PASSAGE_COUNT, passages.length);
const ironPassages = passages.filter((p) => p.kind === "vein" && p.material === "iron");
const cachePassages = passages.filter((p) => p.kind === "cache");
ok("3 iron veins exist across mine", ironPassages.length === 3, ironPassages.length);
ok("2 crystal/treasure caches exist", cachePassages.length === 2, cachePassages.length);

// 3. Deep passage blocked until parent is blasted
ok("deep passage 5 blocked before parent 0", !canBlastMinePassage(city, mineIdx, 5).ok);

// 4. First blast is free (0 €), second primary costs 150 €, deep costs 250 €
ok("first blast cost is 0", mineBlastCost(0, 0) === 0);
const fundsBeforeFirst = city.funds;
const b0 = applyCommand(city, { type: "mine", index: mineIdx, action: "blast", passage: 0 });
ok("first blast succeeds", b0.ok && b0.spent === 0 && city.funds === fundsBeforeFirst, b0);
ok("second primary blast costs 150", mineBlastCost(mineCellExplore(city, mineIdx).blasted, 1) === 150);
ok("deep blast 5 now allowed after parent 0 blasted", canBlastMinePassage(city, mineIdx, 5).ok);
ok("deep blast 5 costs 250", mineBlastCost(mineCellExplore(city, mineIdx).blasted, 5) === 250);

// 5. Blast all passages first, then discover iron veins in sequence to verify yield scaling
for (const pid of [0, 1, 2, 3, 4, 5, 6, 7]) {
  if ((mineCellExplore(city, mineIdx).blasted & (1 << pid)) === 0) {
    const br = applyCommand(city, { type: "mine", index: mineIdx, action: "blast", passage: pid });
    ok(`blast passage ${pid} succeeds`, br.ok, br);
  }
}

let ironYield1 = 0;
let ironYield2 = 0;
let ironYield3 = 0;
const ironIds = ironPassages.map((p) => p.id);
const otherIds = passages.filter((p) => !(p.kind === "vein" && p.material === "iron")).map((p) => p.id);

for (const pid of ironIds) {
  const fundsBefore = city.funds;
  const dr = applyCommand(city, { type: "mine", index: mineIdx, action: "discover", passage: pid });
  ok(`discover iron passage ${pid} succeeds with bonus`, dr.ok && city.funds > fundsBefore, dr);
  const ic = mineVeinCount(city, mineIdx, "iron");
  if (ic === 1) ironYield1 = mineOreYield(city, mineIdx, 4);
  if (ic === 2) ironYield2 = mineOreYield(city, mineIdx, 4);
  if (ic === 3) ironYield3 = mineOreYield(city, mineIdx, 4);
}
for (const pid of otherIds) {
  const fundsBefore = city.funds;
  const dr = applyCommand(city, { type: "mine", index: mineIdx, action: "discover", passage: pid });
  ok(`discover passage ${pid} succeeds with bonus`, dr.ok && city.funds > fundsBefore, dr);
}

ok("1st iron vein produces ore", ironYield1 > 0, ironYield1);
ok("2nd iron vein increases ore yield", ironYield2 > ironYield1, { ironYield1, ironYield2 });
ok("3rd iron vein increases ore yield further", ironYield3 > ironYield2, { ironYield2, ironYield3 });
ok("vein bonus mult scales cleanly", mineVeinBonusMult(1) === 1 && mineVeinBonusMult(2) === 1.45 && mineVeinBonusMult(3) === 1.9);
ok("all 4 materials discovered & active", mineMaterials(city, mineIdx).length === 4, mineMaterials(city, mineIdx));

// 6. Save/Load roundtrip preserves exploration state 100%
const saved = cityToSave(city, "MineTest", "mine-test-1");
const loaded = saveToCity(saved);
ok("save roundtrip loads", loaded !== null);
if (loaded) {
  const ex = mineCellExplore(loaded, mineIdx);
  ok("loaded blasted === 0xff", ex.blasted === 0xff, ex);
  ok("loaded discovered === 0xff", ex.discovered === 0xff, ex);
  ok("loaded iron vein count === 3", mineVeinCount(loaded, mineIdx, "iron") === 3);
  ok("loaded active materials === 4", mineMaterials(loaded, mineIdx).length === 4);
}

// 7. Legacy save without progress.mines loads cleanly
const legacySaved = cityToSave(city, "LegacyMine", "mine-legacy-1");
if (legacySaved.meta.progress) delete legacySaved.meta.progress.mines;
const legacyLoaded = saveToCity(legacySaved);
ok("legacy save without mines loads cleanly", legacyLoaded !== null && mineCellExplore(legacyLoaded, mineIdx).blasted === 0);

console.log(`mine-explore-tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
