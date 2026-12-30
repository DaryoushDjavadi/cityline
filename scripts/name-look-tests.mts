/** Residents look like their name says, on the street and on the talk card. */
import * as assert from "node:assert/strict";
import { civilianLook, civilianVariantFor, seedForName } from "../client/src/render/characterModels.ts";
import { avatarOfLook } from "../client/src/render/personLook.ts";
import { AVATAR_HAIR_COLORS, AVATAR_PANTS_COLORS, AVATAR_SHIRT_COLORS, AVATAR_SKINS } from "../client/src/ui/avatarConfig.ts";

const looks = new Set<number>();
for (let seed = 0; seed < 400; seed += 1) {
  const nora = civilianVariantFor(seedForName(seed, "Nora Holm", false), false);
  const jonas = civilianVariantFor(seedForName(seed, "Jonas Holm", false), false);
  looks.add(nora).add(jonas);
  const [her, his] = [civilianLook(nora).body, civilianLook(jonas).body];
  assert.ok(!her.extra?.includes("beard") && her.hair !== "bald", "no Nora with a beard");
  assert.ok(his.top !== "dress" && his.legs !== "skirt", "no Jonas in a dress");
  const boy = civilianVariantFor(seedForName(seed, "Finn", true), true);
  assert.ok([10, 22].includes(boy), "children stay children");
}
assert.equal(looks.size, 20, "every grown-up look is on the street");
for (let v = 0; v < 24; v += 1) {
  const { palette } = civilianLook(v);
  const avatar = avatarOfLook(civilianLook(v), "x");
  assert.deepEqual([AVATAR_SKINS[avatar.skin]!.num, AVATAR_HAIR_COLORS[avatar.hairColor]!.num, AVATAR_SHIRT_COLORS[avatar.shirtColor]!.num, AVATAR_PANTS_COLORS[avatar.pantsColor]!.num], [palette.skin, palette.hair, palette.top, palette.pants], "the same colours up close");
}
console.log("name-look-tests: ok");
