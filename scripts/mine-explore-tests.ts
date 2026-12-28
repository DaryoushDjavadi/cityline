import { HUB_BOX, isMinePointWalkable, PASSAGE_LAYOUTS, WALL_MARGIN } from "../client/src/render/mineScene.ts";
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
  parseCommand,
} from "../shared/src/index.ts";
import { MINE_HIT_POWER, MINE_LOAD, MINE_RING_PEAK, cleanMineMessage, mineHitQuality, mineRingPeriod } from "../shared/src/mine.ts";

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


// 0.210.1: Walkability 0.05-step continuity test across ALL 8 mine shafts (issue #192)
{
  const STEP = 0.05;
  const walkSegment = (x0: number, z0: number, x1: number, z1: number, mask: number): boolean => {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / STEP));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      if (!isMinePointWalkable(px, pz, mask)) return false;
    }
    return true;
  };

  // Unblasted hub blocks entering any shaft
  ok("unblasted hub center is walkable", isMinePointWalkable(0, 0, 0));
  ok("unblasted north shaft blocked", !isMinePointWalkable(0, -6.0, 0));
  ok("unblasted west shaft blocked", !isMinePointWalkable(-6.5, -1.2, 0));
  ok("unblasted east shaft blocked", !isMinePointWalkable(6.5, -1.2, 0));
  ok("hub north wall margin blocks", !isMinePointWalkable(0, HUB_BOX.minZ + 0.1, 0));
  ok("hub west wall margin blocks", !isMinePointWalkable(HUB_BOX.minX + 0.1, 0, 0));

  for (const layout of PASSAGE_LAYOUTS) {
    // Build mask with this passage and its parent (if deep shaft)
    let mask = 1 << layout.id;
    if (layout.parent >= 0) mask |= 1 << layout.parent;

    // Starting point inside hub aligned with the shaft corridor centerline
    const corrCenterX = (layout.corridor.minX + layout.corridor.maxX) * 0.5;
    const corrCenterZ = (layout.corridor.minZ + layout.corridor.maxZ) * 0.5;
    const startX = layout.dx !== 0 ? 0 : corrCenterX;
    const startZ = layout.dz !== 0 ? 0 : corrCenterZ;

    // Target inside chamber near the ore vein (respecting chamber wall margin)
    const targetX = Math.max(layout.chamber.minX + WALL_MARGIN + 0.1, Math.min(layout.chamber.maxX - WALL_MARGIN - 0.1, layout.featurePos[0]));
    const targetZ = Math.max(layout.chamber.minZ + WALL_MARGIN + 0.1, Math.min(layout.chamber.maxZ - WALL_MARGIN - 0.1, layout.featurePos[2]));

    // Hub center -> alignment -> ore vein -> back
    const toAlign = walkSegment(0, 0, startX, startZ, mask);
    // Along the corridor into the chamber, there to the front of the vein (veins may sit beside the way)
    const midX = layout.dx !== 0 ? targetX : startX;
    const midZ = layout.dz !== 0 ? targetZ : startZ;
    const toVein = walkSegment(startX, startZ, midX, midZ, mask) && walkSegment(midX, midZ, targetX, targetZ, mask);
    const backHome = walkSegment(targetX, targetZ, midX, midZ, mask) && walkSegment(midX, midZ, startX, startZ, mask);
    ok(`shaft ${layout.id} walkable in 0.05 steps to vein and back`, toAlign && toVein && backHome, {
      id: layout.id,
      toAlign,
      toVein,
      backHome,
    });

    // Lateral corridor walls must still block!
    if (layout.dz !== 0) {
      ok(`shaft ${layout.id} left corridor wall blocks`, !isMinePointWalkable(layout.corridor.minX + 0.15, corrCenterZ, mask));
      ok(`shaft ${layout.id} right corridor wall blocks`, !isMinePointWalkable(layout.corridor.maxX - 0.15, corrCenterZ, mask));
    } else {
      ok(`shaft ${layout.id} top corridor wall blocks`, !isMinePointWalkable(corrCenterX, layout.corridor.minZ + 0.15, mask));
      ok(`shaft ${layout.id} bottom corridor wall blocks`, !isMinePointWalkable(corrCenterX, layout.corridor.maxZ - 0.15, mask));
    }

    // Outer chamber wall behind vein must still block!
    const beyondX = layout.featurePos[0] - layout.face[0] * 1.8;
    const beyondZ = layout.featurePos[2] - layout.face[1] * 1.8;
    ok(`shaft ${layout.id} outer chamber wall blocks`, !isMinePointWalkable(beyondX, beyondZ, mask));
  }
}

// 0.244: what happens underground reaches the other players in the room
{
  for (const command of [
    { type: "mine", index: 5, action: "blast", passage: 0 },
    { type: "mine", index: 5, action: "discover", passage: 7 },
    { type: "mine", index: 5, action: "toggleMat", material: "coal" },
    { type: "mine", index: 5, action: "harvest", material: "gold" },
    { type: "mine", index: 5, action: "harvest", material: "gold", full: true },
  ] as const) ok(`server understands ${command.action}`, JSON.stringify(parseCommand(command)) === JSON.stringify(command), parseCommand(command));
  ok("server refuses a wall that does not exist", parseCommand({ type: "mine", index: 5, action: "blast", passage: 8 }) === null);
  ok("server refuses half a wall", parseCommand({ type: "mine", index: 5, action: "discover", passage: 1.5 }) === null);
  ok("server refuses unknown ore", parseCommand({ type: "mine", index: 5, action: "harvest", material: "uranium" }) === null);

  const before = city.funds;
  const again = applyCommand(city, { type: "mine", index: mineIdx, action: "discover", passage: 0 });
  ok("second finder gets no no and no money", again.ok && city.funds === before, again);
  const twice = applyCommand(city, { type: "mine", index: mineIdx, action: "blast", passage: 0 });
  ok("second blast of the same wall costs nothing", twice.ok && city.funds === before, twice);
  applyCommand(city, { type: "mine", index: mineIdx, action: "harvest", material: "gold" });
  const plain = city.funds - before;
  applyCommand(city, { type: "mine", index: mineIdx, action: "harvest", material: "gold", full: true });
  ok("a full cart brings half as much again", Math.abs(city.funds - before - plain - plain * 1.5) <= 1, { plain, all: city.funds - before });
}

// 0.244: timing of the blows
{
  const period = mineRingPeriod(0);
  ok("ring on the spot = full hit", mineHitQuality(MINE_RING_PEAK, period) === "perfect");
  ok("a little early = good", mineHitQuality(MINE_RING_PEAK - 0.2 / period, period) === "good");
  ok("just hammering = weak", mineHitQuality(0.15, period) === "weak");
  ok("rings get faster, but never too fast", mineRingPeriod(3) < period && mineRingPeriod(99) >= 0.85);
  ok("three full hits break a load", MINE_HIT_POWER.perfect * 3 >= MINE_LOAD && MINE_HIT_POWER.weak * 10 < MINE_LOAD);
  ok("message: pose passes", cleanMineMessage({ cell: 3, x: 1, z: -2, yaw: 0.5, junk: 1 }) !== null);
  ok("message: act passes", cleanMineMessage({ cell: 3, act: "hit", passage: 2, power: 99 })?.power === 2);
  ok("message: nonsense stays out", cleanMineMessage({ cell: 3, x: 1e9, z: 0, yaw: 0 }) === null && cleanMineMessage({ cell: -1, gone: true }) === null && cleanMineMessage({ cell: 1, act: "win", passage: 0 }) === null);
}

// 0.244: everybody can get at every vein
for (const layout of PASSAGE_LAYOUTS) {
  const mask = (1 << layout.id) | (layout.parent >= 0 ? 1 << layout.parent : 0);
  const [fx, , fz] = layout.featurePos;
  const at = [fx + layout.face[0] * 2.2, fz + layout.face[1] * 2.2] as const;
  ok(`vein ${layout.id} has room in front`, isMinePointWalkable(at[0], at[1], mask), at);
}

console.log(`mine-explore-tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
