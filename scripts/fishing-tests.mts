/**
 * Tests for Player Fishing ("Angeln") and Tackle Shop ("Angelladen"):
 * - Bait catalog, Taler wallet integration & luck/bite-speed scaling
 * - 150 m cast distance enforcement from shore, harbour, river/lake and pier
 * - Save/load roundtrip with optional progress.fishing & backward compat with old saves
 * - ServiceKind.TackleShop placement & command parsing
 */
import assert from "node:assert/strict";
import {
  applyCommand,
  applyFishingBuy,
  applyFishingCatch,
  applyWallet,
  baitById,
  biteDelaySec,
  cityToSave,
  cleanFishing,
  commandCells,
  createCity,
  DEFAULT_BAIT_ID,
  FISH_MAX_CAST_M,
  FISH_SPECIES,
  FISHING_BAITS,
  freshWallet,
  isWater,
  ownedBaitIds,
  parseCommand,
  pickFishingOrigin,
  pickNearestWaterForLand,
  planPier,
  rollFishCatch,
  SAVE_VERSION,
  saveToCity,
  ServiceKind,
  shopItem,
  waterHabitatAt,
} from "../shared/src/index.ts";
import { cellIndex, cellToWorld } from "../shared/src/grid.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log("  ✓", name);
}

console.log("Running fishing-tests...");

test("baits are defined and purchasable baits exist in wallet SHOP", () => {
  assert.ok(FISHING_BAITS.length >= 6);
  assert.equal(FISHING_BAITS[0]!.id, DEFAULT_BAIT_ID);
  assert.equal(FISHING_BAITS[0]!.price, 0);
  for (const b of FISHING_BAITS) {
    if (b.price > 0) {
      const item = shopItem(b.id);
      assert.ok(item, `Missing wallet shop item for ${b.id}`);
      assert.equal(item.kind, "bait");
      assert.equal(item.price, b.price);
    }
  }
});

test("wallet buys baits with Taler and earns Taler from catching fish", () => {
  const w = freshWallet();
  assert.equal(w.coins, 100);
  const buy = applyWallet(w, { n: 1, op: "buy", item: "bait_mais" }, "dev1", Date.now(), () => false);
  assert.equal(buy.result, "ok");
  assert.equal(w.coins, 60);
  assert.ok(w.owned.includes("bait_mais"));

  const earn = applyWallet(w, { n: 2, op: "earn", kind: "fish", amount: 25 }, "dev1", Date.now(), () => false);
  assert.equal(earn.result, "ok");
  assert.equal(w.coins, 85);
});

test("early bites come quickly and better baits speed up bites", () => {
  const fixedRand = () => 0.5;
  const earlyWurm = biteDelaySec(0, "bait_wurm", fixedRand);
  const laterWurm = biteDelaySec(10, "bait_wurm", fixedRand);
  const laterGold = biteDelaySec(10, "bait_gold", fixedRand);
  assert.ok(earlyWurm < laterWurm, `Expected early (${earlyWurm}) < later (${laterWurm})`);
  assert.ok(earlyWurm <= 3.1, `Early bite should be fast: ${earlyWurm}s`);
  assert.ok(laterGold < laterWurm, `Better bait should bite faster: ${laterGold} < ${laterWurm}`);
});

test("better baits statistically raise rare/legendary catch chance", () => {
  let seed = 1234567;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const N = 800;
  let wurmRare = 0;
  let goldRare = 0;
  for (let i = 0; i < N; i += 1) {
    const a = rollFishCatch("coast", "bait_wurm", rand);
    if (a.species.rarity === "rare" || a.species.rarity === "legendary") wurmRare += 1;
    const b = rollFishCatch("coast", "bait_gold", rand);
    if (b.species.rarity === "rare" || b.species.rarity === "legendary") goldRare += 1;
  }
  assert.ok(goldRare > wurmRare * 1.8, `Expected gold bait rare+ (${goldRare}) >> wurm (${wurmRare})`);
});

test("TackleShop (Angelladen) places on free land/beach without requiring a road", () => {
  const city = createCity();
  city.funds = 50_000;
  let freeCell = -1;
  for (let i = 0; i < city.terrain.length; i += 1) {
    if (!isWater(city, i) && city.services[i] === ServiceKind.None && city.roads[i] === 0 && city.levels[i] === 0) {
      freeCell = i;
      break;
    }
  }
  assert.ok(freeCell >= 0, "Should find a free land cell");
  const cmd = parseCommand({ type: "service", index: freeCell, kind: ServiceKind.TackleShop });
  assert.ok(cmd && cmd.type === "service");
  const res = applyCommand(city, cmd);
  assert.equal(res.ok, true, `Placement failed: ${res.reason}`);
  assert.equal(city.services[freeCell], ServiceKind.TackleShop);
});

test("cast origin works from shore, enforces 150 m max cast distance, and rejects far ocean", () => {
  const city = createCity();
  // Find a shoreline water cell adjacent to land
  let nearWater: { x: number; z: number } | null = null;
  for (let y = 2; y < city.height - 2 && !nearWater; y += 1) {
    for (let x = 2; x < city.width - 2 && !nearWater; x += 1) {
      const idx = cellIndex(city, x, y);
      if (isWater(city, idx) && !isWater(city, cellIndex(city, x + 1, y))) {
        nearWater = cellToWorld(city, x, y);
      }
    }
  }
  assert.ok(nearWater, "Should find shoreline water");
  const okOrigin = pickFishingOrigin(city, nearWater.x, nearWater.z);
  assert.equal(okOrigin.ok, true);
  if (okOrigin.ok) {
    assert.ok(okOrigin.dist <= FISH_MAX_CAST_M);
    assert.ok(okOrigin.dist >= 3);
  }

  // Far out beyond 150 m from the island edge must fail with clear hint
  const farFail = pickFishingOrigin(city, 1400, 1400);
  assert.equal(farFail.ok, false);
  if (!farFail.ok) {
    assert.ok(farFail.reason.includes("150"), `Expected 150m hint, got: ${farFail.reason}`);
  }

  // Land near water finds a water cast target
  const shoreLand = pickNearestWaterForLand(city, nearWater.x + 12, nearWater.z);
  assert.ok(shoreLand, "Should find water from adjacent shore");
  assert.ok(shoreLand.origin.dist <= FISH_MAX_CAST_M);

  // Habitat classifier returns valid habitat
  const hab = waterHabitatAt(city, nearWater.x, nearWater.z, 3);
  assert.ok(hab === "fresh" || hab === "coast" || hab === "deep");
  assert.equal(waterHabitatAt(city, nearWater.x, nearWater.z, 14), "deep");
});

test("fishing command, save/load roundtrip, and backward compatibility with old saves", () => {
  const city = createCity();
  // Old save without progress.fishing loads cleanly
  const oldSave = cityToSave(city, "AlteStadt");
  assert.equal(oldSave.version, SAVE_VERSION);
  assert.equal(oldSave.meta.progress?.fishing, undefined);
  const loadedOld = saveToCity(oldSave);
  assert.equal(loadedOld.progress?.fishing, undefined);

  // Apply fishing buy & catch commands via parseCommand + applyCommand
  const buyCmd = parseCommand({ type: "fishing", op: "buy", bait: "bait_blinker" });
  assert.ok(buyCmd && buyCmd.type === "fishing");
  assert.deepEqual(commandCells(buyCmd), []);
  assert.equal(applyCommand(city, buyCmd).ok, true);

  const catchCmd1 = parseCommand({ type: "fishing", op: "catch", species: "hecht", cm: 84.5, kg: 6.25, bait: "bait_blinker" });
  assert.ok(catchCmd1);
  assert.equal(applyCommand(city, catchCmd1).ok, true);

  const catchCmd2 = parseCommand({ type: "fishing", op: "catch", species: "hecht", cm: 96.2, kg: 8.4, bait: "bait_blinker" });
  assert.ok(catchCmd2);
  assert.equal(applyCommand(city, catchCmd2).ok, true);

  // Invalid commands rejected
  assert.equal(parseCommand({ type: "fishing", op: "buy", bait: "nonexistent" }), null);
  assert.equal(parseCommand({ type: "fishing", op: "catch", species: "fake", cm: 10, kg: 1, bait: "bait_wurm" }), null);

  // Save and reload
  const saved = cityToSave(city, "AngelStadt");
  const reloaded = saveToCity(saved);
  const fs = reloaded.progress?.fishing;
  assert.ok(fs, "progress.fishing should persist across save/load");
  assert.ok(fs.baits.includes("bait_blinker"));
  assert.equal(fs.total, 2);
  assert.equal(fs.records["hecht"]?.count, 2);
  assert.equal(fs.records["hecht"]?.maxCm, 96.2);
  assert.equal(fs.records["hecht"]?.maxKg, 8.4);
  assert.equal(fs.recent.length, 2);

  // Helper sanity
  const owned = ownedBaitIds(fs);
  assert.ok(owned.includes("bait_wurm") && owned.includes("bait_blinker"));
  assert.equal(cleanFishing({}), undefined);
  assert.ok(baitById("bait_gold"));
  assert.ok(FISH_SPECIES.length >= 12);
  const direct = applyFishingCatch(applyFishingBuy(undefined, "bait_mais") ?? undefined, "makrele", 35, 0.8, "bait_mais", 10);
  assert.ok(direct?.newSpecies && direct?.newRecord);
});

console.log(`All ${passed} fishing-tests passed!`);
