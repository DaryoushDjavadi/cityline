import assert from "node:assert/strict";
import { liftFor } from "../client/src/ui/softKeyboard.ts";

const seen = { top: 0, bottom: 508 };
// Fits above the keyboard: the whole window goes up
assert.equal(liftFor({ top: 360, bottom: 780 }, { bottom: 764 }, seen), 280);
// Already in sight: nothing moves
assert.equal(liftFor({ top: 40, bottom: 400 }, { bottom: 300 }, seen), 0);
// Taller than what is left (phone on its side): the field wins over the title
const lift = liftFor({ top: 16, bottom: 334 }, { bottom: 318 }, { top: 0, bottom: 170 });
assert.ok(318 - lift < 170);
// The browser has scrolled the page itself: measured from there
assert.equal(liftFor({ top: 360, bottom: 780 }, { bottom: 764 }, { top: 120, bottom: 628 }), 160);
console.log("soft-keyboard-tests ok");
