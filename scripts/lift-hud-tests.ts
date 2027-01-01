/** Lift editor camera, buoy pick, surf HUD stack, power panel. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const game = readFileSync("client/src/game/Game.ts", "utf8");
const edit = game.slice(game.indexOf("private editLift("), game.indexOf("private shapeRun("));
assert.ok(edit.includes("this.liftBuilder.open(") && edit.includes("this.camera.frame(corners"), "editLift frames the route");
assert.ok(edit.includes("route.upYaw + Math.PI"), "look up the slope from the valley");
assert.ok(game.includes("pickWorldPoint(ev.clientX, ev.clientY, true)"));
assert.ok(game.includes('{ capture: true }'));
assert.ok(game.includes("new THREE.Plane(new THREE.Vector3(0, 1, 0), -SURF_WATER_Y)"));

const waves = readFileSync("client/src/ui/waveDebugUi.css", "utf8");
assert.ok(waves.includes('body:has(.animal-shot:not([hidden])) #wave-debug-bar'));

const leiste = readFileSync("client/src/leisten.css", "utf8");
assert.ok(leiste.includes("max-width: calc(100vw - 148px)"));
assert.ok(leiste.includes("z-index: 80"));
assert.ok(leiste.includes(".pp-net { position: sticky; bottom: 0;"));

const search = readFileSync("client/src/ui/searchBox.css", "utf8");
assert.ok(search.includes("body:has(#power-panel:not([hidden])) #open-search"));

console.log("lift-hud-tests: ok");
