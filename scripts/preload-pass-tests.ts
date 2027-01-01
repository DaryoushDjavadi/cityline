/** Stale chunk banner and pass-chip not over flags. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const banner = readFileSync("client/src/ui/updateBanner.ts", "utf8");
assert.match(banner, /vite:preloadError/);
assert.match(banner, /event\.preventDefault\(\)/);

const pass = readFileSync("client/src/ui/passport.css", "utf8");
assert.match(pass, /#pass-chip \{ position: relative;/);
assert.doesNotMatch(pass, /#pass-chip \{ position: fixed; left: 50%/);

console.log("preload-pass-tests: ok");
