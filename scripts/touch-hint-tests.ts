/** Touch copy, ride shortcuts, snow-cannon cleanup, already-fixed HUD. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rail = readFileSync("client/src/ui/customRailBuilder.ts", "utf8");
assert.match(rail, /matchMedia\("\(pointer: coarse\)"\)/);
assert.match(rail, /\+\/− = Höhe/);

const game = readFileSync("client/src/game/Game.ts", "utf8");
assert.match(game, /✕ bricht ab/);
assert.match(game, /cityShortcutBlocked/);
assert.match(game, /waterRide\.active/);
assert.match(game, /hideInspect[\s\S]{0,80}setSnowCannonRadius\(null, null\)/);
assert.match(game, /startSnowboarding\(offer\.cell, offer\.act === "up", offer\.mid\)/);

const run = readFileSync("client/src/ui/runBuilder.ts", "utf8");
assert.match(run, /✕ bricht ab/);
assert.doesNotMatch(run, /pendingLift[\s\S]{0,120}Rechtsklick oder Esc bricht ab/);

const lift = readFileSync("client/src/ui/liftBuilder.ts", "utf8");
assert.match(lift, /Speichern oder Verwerfen beendet/);

const snow = readFileSync("client/src/walk/snowboardRide.ts", "utf8");
assert.match(snow, /midBoardAlong/);
assert.match(snow, /An Zwischenstation aussteigen/);

const slow = readFileSync("client/src/ui/mateArrows.css", "utf8");
assert.match(slow, /max-width: 600px\) and \(orientation: portrait\)[\s\S]{0,80}#slow-ride \{ bottom: calc\(372px/);

console.log("touch-hint-tests: ok");
