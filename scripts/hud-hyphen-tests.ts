/** Build-card hyphen, stick swap, update banner, line/pipe right-click. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const menu = readFileSync("client/src/ui/buildMenu.ts", "utf8");
assert.match(menu, /Einschienenbahn: "Einschienen\\u00adbahn"/);
assert.match(menu, /cardName\(item\.label \?\? item\.name\)/);
assert.match(menu, /name\.replace\(\/\\u00ad\/g, ""\)/);

const leiste = readFileSync("client/src/leisten.css", "utf8");
assert.match(leiste, /\.build-item-label \{ hyphens: auto; overflow-wrap: break-word; \}/);
assert.doesNotMatch(leiste, /\.build-item-name \{ hyphens:/);

const sticks = readFileSync("client/src/ui/stickSettings.css", "utf8");
assert.match(sticks, /html\[data-stick-swap="on"\] body\[data-walk="on"\] :is\(\.walk-stick, \.plane-stick, \.balloon-stick, \.mine-stick\)/);
assert.match(sticks, /left: auto !important;/);

const brand = readFileSync("client/src/brand.css", "utf8");
assert.match(brand, /body:has\(#top-menu\[aria-expanded="true"\]\) #update-banner/);
assert.match(brand, /body\[data-menu="open"\] #update-banner/);
assert.match(brand, /body:has\(\.tc-back:not\(\[hidden\]\)\) #update-banner/);

const game = readFileSync("client/src/game/Game.ts", "utf8");
assert.match(game, /event\.button === 2 && \(this\.tool === "line" \|\| this\.tool === "pipe"\)/);
assert.match(game, /Math\.hypot\(event\.clientX - this\.rightDownAt\.x, event\.clientY - this\.rightDownAt\.y\) >= 10/);
assert.doesNotMatch(
  game,
  /if \(event\.button === 2 && \(this\.tool === "line" \|\| this\.tool === "pipe"\)[\s\S]{0,280}this\.erasing = true;/,
);

console.log("hud-hyphen-tests: ok");
