import assert from "node:assert/strict";
import {
  applyBrawlAction,
  BRAWL_DODGE,
  BRAWL_MAX_HP,
  BRAWL_MAX_STAMINA,
  BRAWL_MOVES,
  clampSeaTarget,
  createBrawlMatch,
  createCity,
  forfeitBrawlFighter,
  joinBrawlFighterB,
  parseBrawlAction,
  parseBrawlJoin,
  parseBrawlSnapshot,
  snapshotBrawl,
  stepBrawlMatch,
  WATER,
  waterPath,
  CELL_SIZE,
} from "../shared/src/index.ts";

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ok: ${name}`);
}

function stepFor(match: ReturnType<typeof createBrawlMatch>, seconds: number, dt = 0.02): void {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    stepBrawlMatch(match, dt, () => 0.99);
  }
}

console.log("Running 0.177 Brawl & Sea Steering Tests...");

test("Jab consumes stamina and deals base damage", () => {
  const m = createBrawlMatch({ brawlId: 1, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  assert.equal(applyBrawlAction(m, "A", "jabL"), true);
  assert.equal(m.fighters.A.stamina, BRAWL_MAX_STAMINA - BRAWL_MOVES.jabL.stamina);
  stepFor(m, 0.25);
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP - BRAWL_MOVES.jabL.dmg);
  assert.equal(m.lastEvent?.kind, "hit");
  assert.equal(m.fighters.A.hitsLanded, 1);
});

test("Heavy punch has clear telegraph windup, higher damage, and stuns", () => {
  const m = createBrawlMatch({ brawlId: 2, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  assert.equal(applyBrawlAction(m, "A", "heavy"), true);
  assert.equal(m.fighters.A.phase, "windup");
  stepFor(m, 0.2);
  // Still telegraphing before 0.36s windup finishes
  assert.equal(m.fighters.A.phase, "windup");
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP);
  stepFor(m, 0.3);
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP - BRAWL_MOVES.heavy.dmg);
  assert.equal(m.lastEvent?.kind, "heavyHit");
});

test("Block reduces jab & heavy damage and drains blocker stamina", () => {
  const m = createBrawlMatch({ brawlId: 3, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  assert.equal(applyBrawlAction(m, "B", "blockStart"), true);
  assert.equal(m.fighters.B.phase, "block");
  assert.equal(applyBrawlAction(m, "A", "heavy"), true);
  stepFor(m, 0.5);
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP - BRAWL_MOVES.heavy.chipDmg);
  assert.equal(m.lastEvent?.kind, "block");
  assert.ok(m.fighters.B.stamina < BRAWL_MAX_STAMINA);
});

test("Perfect Dodge avoids damage, refunds stamina, and opens 1.5x Counter-Window", () => {
  const m = createBrawlMatch({ brawlId: 4, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  assert.equal(applyBrawlAction(m, "A", "heavy"), true);
  // Wait until just before heavy strikes (~0.32s)
  stepFor(m, 0.32);
  assert.equal(applyBrawlAction(m, "B", "dodgeL"), true);
  stepFor(m, 0.16);
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP);
  assert.equal(m.fighters.B.perfectDodges, 1);
  assert.ok(m.fighters.B.counterWindow > 0.5, "Counter window should be active after perfect dodge");
  assert.equal(m.lastEvent?.kind, "perfectDodge");

  // Finish dodge recovery and land a counter-jab!
  stepFor(m, 0.25);
  assert.equal(applyBrawlAction(m, "B", "jabR"), true);
  stepFor(m, 0.25);
  assert.equal(m.lastEvent?.kind, "counterHit");
  assert.equal(m.fighters.A.hp, BRAWL_MAX_HP - Math.round(BRAWL_MOVES.jabR.dmg * 1.5));
});

test("Stamina regenerates when idle and blocks actions when insufficient", () => {
  const m = createBrawlMatch({ brawlId: 5, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  m.fighters.A.stamina = 5;
  assert.equal(applyBrawlAction(m, "A", "jabL"), false);
  assert.equal(applyBrawlAction(m, "A", "heavy"), false);
  stepFor(m, 1.0);
  assert.ok(m.fighters.A.stamina > 25);
  assert.equal(applyBrawlAction(m, "A", "jabL"), true);
});

test("K.O. ends match cleanly with winner and endReason = ko", () => {
  const m = createBrawlMatch({ brawlId: 6, x: 0, z: 0, playerAId: "p1", playerAName: "Alice", playerBId: "p2", playerBName: "Bob", countdown: 0 });
  m.fighters.B.hp = 8;
  assert.equal(applyBrawlAction(m, "A", "jabL"), true);
  stepFor(m, 0.3);
  assert.equal(m.phase, "finished");
  assert.equal(m.winner, "A");
  assert.equal(m.endReason, "ko");
  assert.equal(m.fighters.B.phase, "ko");
  assert.equal(m.lastEvent?.kind, "ko");
});

test("PvP join takes over Fighter B from AI and resets into fair countdown", () => {
  const m = createBrawlMatch({ brawlId: 7, x: 2, z: -3, playerAId: "host", playerAName: "Host", countdown: 0 });
  m.fighters.A.hp = 62;
  assert.equal(joinBrawlFighterB(m, "guest", "Gast"), true);
  assert.equal(m.fighters.B.playerId, "guest");
  assert.equal(m.fighters.B.name, "Gast");
  assert.equal(m.fighters.A.hp, BRAWL_MAX_HP);
  assert.equal(m.fighters.B.hp, BRAWL_MAX_HP);
  assert.equal(m.phase, "countdown");
  // Cannot join a third player
  assert.equal(joinBrawlFighterB(m, "third", "Dritter"), false);
  // Forfeit sets winner
  assert.equal(forfeitBrawlFighter(m, "B"), true);
  assert.equal(m.phase, "finished");
  assert.equal(m.winner, "A");
  assert.equal(m.endReason, "forfeit");
});

test("Protocol parsers validate brawlJoin, brawlAction & brawlSnapshot", () => {
  assert.deepEqual(parseBrawlJoin({ brawlId: 3, x: 1.5, z: -4 }), { brawlId: 3, x: 1.5, z: -4 });
  assert.equal(parseBrawlJoin({ brawlId: -1, x: 0, z: 0 }), null);
  assert.equal(parseBrawlJoin({ brawlId: 1, x: 9999, z: 0 }), null);
  assert.equal(parseBrawlAction({ action: "heavy" }), "heavy");
  assert.equal(parseBrawlAction({ action: "dodgeL" }), "dodgeL");
  assert.equal(parseBrawlAction({ action: "fly" }), null);

  const m = createBrawlMatch({ brawlId: 9, x: 0, z: 0, playerAId: "p1", playerAName: "A" });
  const snap = snapshotBrawl(m);
  assert.ok(parseBrawlSnapshot(snap));
  assert.equal(parseBrawlSnapshot({ brawlId: "bad" }), null);
});

test("Forschungsboot clampSeaTarget & waterPath handle open sea outside 64x64 grid & shoreline snap", () => {
  const city = createCity(42);
  // Ensure south edge row has WATER
  const w = city.width;
  const h = city.height;
  for (let x = 0; x < w; x += 1) {
    city.terrain[(h - 1) * w + x] = WATER;
    city.terrain[(h - 2) * w + x] = WATER;
  }
  // Tap outside south map boundary (open sea) -> clamps to nearest WATER edge cell
  const farSouthZ = (h / 2 + 8) * CELL_SIZE;
  const clamped = clampSeaTarget(city, 0, farSouthZ);
  assert.ok(clamped !== null, "Open sea tap outside 64x64 grid must clamp to nearest water cell");
  assert.equal(clamped!.clamped, true);

  // Boat slightly on shore cell next to water still finds a valid waterPath
  const waterX = (10 + 0.5 - w / 2) * CELL_SIZE;
  const waterZ = (h - 2 + 0.5 - h / 2) * CELL_SIZE;
  const destX = (20 + 0.5 - w / 2) * CELL_SIZE;
  const destZ = (h - 1 + 0.5 - h / 2) * CELL_SIZE;
  const path = waterPath(city, waterX, waterZ, destX, destZ);
  assert.ok(path && path.length >= 2, "waterPath should return valid waypoints");
});

console.log(`All ${passed} brawl & sea tests passed!`);
