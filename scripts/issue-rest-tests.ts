/** Remaining playtest notes #184 / #400. npx tsx scripts/playtest-184-400-tests.ts */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const walk = readFileSync("client/src/ui/walkMode.ts", "utf8");
assert.match(walk, /localStorage\.getItem\(CAM_KEY\) !== "1p"/);

const dock = readFileSync("client/src/leisten.css", "utf8");
assert.match(dock, /body:has\(\.hunt-hud:not\(\[hidden\]\)\) :is\(#rail, #dock, \.build-tabs, \.build-grids, #toggle-rail\)/);

const lobby = readFileSync("client/src/fenster.css", "utf8");
assert.match(lobby, /@media \(max-width: 560px\)/);
assert.match(lobby, /#lobby \.roster-away p \{ padding: 4px 9px; border-radius: 999px/);

const logi = readFileSync("shared/src/logistics.ts", "utf8");
assert.match(logi, /mineStatus\(city, cell\)\?\.furnace \? "steel" : null/);

for (const name of ["hunting_stand", "butcher", "dike", "lightning_rod"] as const) {
  assert.ok(existsSync(`client/public/karten/${name}.webp`), `missing karten/${name}.webp`);
}

console.log("issue-rest-tests: ok");
