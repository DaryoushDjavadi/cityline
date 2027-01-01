/** Ride HUD: no extra Ollie button, Zeitlupe not under event/music, pier bar up on touch. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const files = [
  "client/src/walk/wakeboardRide.ts",
  "client/src/walk/skateRide.ts",
  "client/src/walk/snowboardRide.ts",
  "client/src/walk/landRide.ts",
  "client/src/walk/waterRide.ts",
];
for (const file of files) {
  const src = readFileSync(file, "utf8");
  assert.doesNotMatch(src, /data-act=["']ollie["']/, `${file}: no extra Ollie button`);
  assert.doesNotMatch(src, /data-tap=["']ollie["']/, `${file}: no tap-Ollie`);
  assert.doesNotMatch(src, /data-sb-ollie/, `${file}: no snowboard Ollie button`);
}
const wake = readFileSync("client/src/walk/wakeboardRide.ts", "utf8");
assert.match(wake, /data-act=["']grab["']/);
assert.match(wake, /data-role=["']board["']/);

const slow = readFileSync("client/src/ui/mateArrows.css", "utf8");
assert.match(slow, /#slow-ride \{[^}]*top:\s*38%/);
assert.match(slow, /body:has\(#song-chip\) #slow-ride/);
assert.match(slow, /bottom:\s*calc\(430px/);

const events = readFileSync("client/src/leisten.css", "utf8");
assert.match(events, /#event-card:not\(\.unfolded\) \{[^}]*top:\s*calc\(38% - 64px\)/);

const song = readFileSync("client/src/ui/songChip.css", "utf8");
assert.match(song, /orientation: portrait\) \{ #song-chip \{ bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 236px\)/);

const pier = readFileSync("client/src/game/Game.ts", "utf8");
assert.match(pier, /bottom:max\(230px,calc\(env\(safe-area-inset-bottom\) \+ 220px\)\)/);
assert.match(pier, /pointer: coarse[\s\S]{0,400}Surfbrett unter den Arm/);

console.log("ride-hud-tests: ok");
