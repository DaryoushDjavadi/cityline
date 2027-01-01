/** Same display name is not your ghost. npx tsx scripts/peer-presence-tests.ts */
import assert from "node:assert/strict";
import { isOwnPresence, type LocalPresence } from "../client/src/game/peerPresence.ts";

const self: LocalPresence = { playerId: "p1", clientId: "c1", name: "Max" };

assert.equal(isOwnPresence({ id: "p1", name: "Max" }, self), true, "own player id");
assert.equal(isOwnPresence({ id: "c1", name: "Max" }, self), true, "own client id");
assert.equal(isOwnPresence({ id: "p2", name: "Max" }, self), false, "same name, other id stays visible");
assert.equal(isOwnPresence({ id: "p2", name: "Spieler" }, { ...self, name: "Spieler" }), false, "default name is not a ghost");
assert.equal(isOwnPresence({ id: "old-p1", name: "Max" }, { ...self, prevIds: ["old-p1"] }), true, "previous id of this tab");
assert.equal(isOwnPresence({ id: "", name: "Max" }, self), false, "empty id is not own");

console.log("peer-presence-tests: ok");
