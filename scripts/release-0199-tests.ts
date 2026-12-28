import assert from "node:assert/strict";
import {
  BUILDER_ROLES,
  LOT_SAFE_LIMIT,
  computeSitePlacement,
  computeSiteWorkers,
  isOutsideHouseWall,
  isWithinLotBounds,
} from "../client/src/render/constructionLayout.ts";
import {
  GAME_TIPS,
  LOADING_MESSAGES,
  pickLoadingFrame,
} from "../client/src/ui/loadingTips.ts";
import {
  actionProgressRatio,
  beginActionPending,
  clearAllPendingActions,
  finishActionPending,
  isActionPending,
} from "../client/src/ui/actionButton.ts";
import { CHANGELOG } from "../client/src/ui/changelog.ts";
import { profileLevelBadgeFromStats, profileOverallLevel } from "../client/src/ui/profiles.ts";
import type { HouseUpgradeId } from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ok - ${name}`);
}

console.log("Running Cityline 0.199.0 release tests...");

const UPGRADES: HouseUpgradeId[] = ["pool", "pavilion", "greenhouse", "garage", "solar", "garden"];

test("all construction sites stay strictly within safe lot bounds (no neighbor/border clipping)", () => {
  for (const upg of UPGRADES) {
    const site = computeSitePlacement(upg);
    assert.ok(
      isWithinLotBounds(site.lx, site.lz, site.halfX, site.halfZ),
      `Site ${upg} out of bounds: lx=${site.lx}, lz=${site.lz}, hx=${site.halfX}, hz=${site.halfZ} (limit ${LOT_SAFE_LIMIT})`,
    );
  }
});

test("all construction workers stay within lot bounds, outside house walls, with distinct roles & phases", () => {
  for (const cell of [12, 47, 105, 333, 888]) {
    for (const upg of UPGRADES) {
      const workers = computeSiteWorkers(cell, upg);
      assert.equal(workers.length, 2, `Expected 2 workers for ${upg}`);
      for (const w of workers) {
        assert.ok(
          isWithinLotBounds(w.lx, w.lz, 0.34, 0.34),
          `Worker ${w.workerIndex} on ${upg} cell ${cell} outside lot bounds: (${w.lx}, ${w.lz})`,
        );
        assert.ok(
          isOutsideHouseWall(w.lx, w.lz, 0.16),
          `Worker ${w.workerIndex} on ${upg} cell ${cell} clipped into house wall: (${w.lx}, ${w.lz})`,
        );
        assert.ok(BUILDER_ROLES.includes(w.role), `Invalid role: ${w.role}`);
      }
      // Guarantee workers on the same site do NOT share the same role, outfit, or identical animation phase
      assert.notEqual(workers[0]!.role, workers[1]!.role, `Workers on ${upg} cell ${cell} must have different roles`);
      assert.notEqual(workers[0]!.outfit, workers[1]!.outfit, `Workers on ${upg} cell ${cell} must have different outfits`);
      const rawDiff = Math.abs(workers[0]!.phase - workers[1]!.phase);
      const circDiff = Math.min(rawDiff, Math.PI * 2 - rawDiff);
      assert.ok(circDiff >= 1.2, `Workers on ${upg} cell ${cell} phase separation too small: ${circDiff}`);
    }
  }
});

test("loading messages & gameplay tips are non-empty, compact, and rotate cleanly", () => {
  assert.ok(LOADING_MESSAGES.length >= 10, "Need at least 10 charming loading messages");
  assert.ok(GAME_TIPS.length >= 8, "Need at least 8 gameplay tips");
  assert.ok(
    LOADING_MESSAGES.some((m) => m.includes("Riesenrad")) &&
    LOADING_MESSAGES.some((m) => m.includes("Popcorn")),
    "Should include Riesenrad & Popcorn messages",
  );
  for (const tip of GAME_TIPS) {
    assert.ok(tip.length <= 95, `Tip too long for iPhone 375px: (${tip.length}) ${tip}`);
  }
  const f0 = pickLoadingFrame(0, 3);
  const f1 = pickLoadingFrame(1, 3);
  const f2 = pickLoadingFrame(2, 3);
  assert.notEqual(f0.message, f1.message);
  assert.notEqual(f0.tip, f2.tip);
});

test("actionButton pending state blocks double-clicks and tracks progress ratio cleanly", () => {
  clearAllPendingActions();
  const key = "trade:farm:animals";
  assert.equal(isActionPending(key, 1000), false);
  assert.equal(actionProgressRatio(key, 1000), 0);

  // First click succeeds immediately
  assert.equal(beginActionPending(key, 500, 1000), true);
  assert.equal(isActionPending(key, 1000), true);

  // Duplicate click while pending is rejected
  assert.equal(beginActionPending(key, 500, 1150), false);

  // Progress advances smoothly from 0..1
  const rMid = actionProgressRatio(key, 1250);
  assert.ok(rMid >= 0.45 && rMid <= 0.55, `Expected ~0.5 progress, got ${rMid}`);

  // Completion marks ratio 1.0 and expires cleanly after flash
  finishActionPending(key, 1500);
  assert.equal(actionProgressRatio(key, 1550), 1);
  assert.equal(isActionPending(key, 1900), false);

  // Can click again cleanly after expiry
  assert.equal(beginActionPending(key, 500, 1900), true);
  clearAllPendingActions();
});

test("changelog has 0.199.0 and keeps 0.196.0–0.199.0 compact", () => {
  const recent = ["0.199.0", "0.198.0", "0.197.0", "0.196.0"];
  for (const v of recent) {
    const entry = CHANGELOG.find((e) => e.version === v);
    assert.ok(entry, `Missing changelog entry for ${v}`);
    assert.ok(entry.items.length >= 3 && entry.items.length <= 6);
    for (const item of entry.items) {
      assert.ok(item.length <= 150, `Changelog item too verbose in ${v}: (${item.length}) ${item}`);
    }
  }
});


test("overall profile level grows with cities, population, funds and campaign progress", () => {
  const empty = { cities: 0, population: 0, funds: 0, levelsCleared: 0 };
  assert.equal(profileOverallLevel(empty), 1);
  assert.equal(profileLevelBadgeFromStats(empty).tier, "starter");
  const few = { cities: 2, population: 350, funds: 60000, levelsCleared: 0 };
  const fewLevel = profileOverallLevel(few);
  assert.ok(fewLevel >= 2 && fewLevel <= 6, `few cities should reach Lv. 2–6, got ${fewLevel}`);
  const dary = { cities: 6, population: 2400, funds: 900000, levelsCleared: 0 };
  assert.ok(profileOverallLevel(dary) >= 6, "many free cities should leave Lv. 1");
  const big = { cities: 10, population: 12000, funds: 4000000, levelsCleared: 7 };
  const bigBadge = profileLevelBadgeFromStats(big);
  assert.ok(bigBadge.level > 8, `large progress should exceed Lv. 8, got ${bigBadge.level}`);
  assert.equal(bigBadge.tier, "platinum");
  assert.ok(profileOverallLevel({ cities: 1, population: 80, funds: 20000, levelsCleared: 0 }) >= 2);
});

console.log(`All ${passed} release-0199 tests passed!`);
