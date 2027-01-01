/** Bots' profiles and cities stay out of the lists for players; real names never vanish. */
import assert from "node:assert/strict";
import { isTestName } from "../client/src/game/testNames.ts";

for (const name of ["Test", "Test 2", "GrokPlaytest", "grok-test", "grok-test (dieses Gerät)", "GrokInsel-0101", "Pruefer", "Testaccount", "Claude-Insel", "bot-7"]) assert.ok(isTestName(name), `hidden: ${name}`);
for (const name of ["Blumenfeld", "Moneytown", "Testarossa", "Claudia", "Claudestadt", "Botanik", "Agentur", "Protest", "PC"]) assert.ok(!isTestName(name), `shown: ${name}`);
assert.ok(!isTestName("Test", true), "a city of one's own called Test stays");
console.log("lobby-hide-tests: ok");
