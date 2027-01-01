/** Finger targets 44 px, text 14 px for hunt/fish shops. npx tsx scripts/hunt-fish-ui-tests.ts */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hunt = readFileSync("client/src/ui/huntingUi.css", "utf8");
const fish = readFileSync("client/src/ui/fishingUi.css", "utf8");
const fishTs = readFileSync("client/src/ui/fishingUi.ts", "utf8");

function rule(css: string, selector: string): string {
  const start = css.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css.slice(open, close);
}

const sm = rule(hunt, ".hunt-btn-sm");
assert.match(sm, /min-height:\s*44px/);
assert.match(sm, /font-size:\s*14px/);

const sneak = rule(hunt, ".hunt-btn {");
assert.match(sneak, /min-height:\s*48px/);
assert.match(sneak, /font-size:\s*14px/);

const close = rule(hunt, ".hunt-shop-close");
assert.match(close, /width:\s*44px/);
assert.match(close, /height:\s*44px/);

const tab = rule(hunt, ".hunt-shop-tab {");
assert.match(tab, /min-height:\s*44px/);
assert.match(tab, /font-size:\s*14px/);

const buy = rule(hunt, ".hunt-shop-act");
assert.match(buy, /min-height:\s*44px/);
assert.match(buy, /font-size:\s*14px/);

assert.match(rule(hunt, ".hunt-shop-desc"), /font-size:\s*14px/);
assert.match(hunt, /top:\s*max\(74px/);

const fx = rule(fish, ".fish-x");
assert.match(fx, /width:\s*44px/);
assert.match(fx, /height:\s*44px/);
assert.match(rule(fish, ".fish-tab {"), /min-height:\s*44px/);
assert.match(rule(fish, ".fish-btn {"), /min-height:\s*44px/);
assert.match(rule(fish, ".fish-bait-meta"), /font-size:\s*14px/);

assert.match(fishTs, /toolSvg\("tackle_shop"/);
assert.doesNotMatch(fishTs, /<h2>🎣/);
assert.doesNotMatch(fishTs, /<h2>🐟/);

console.log("hunt-fish-ui-tests: ok");
