/** Children never wear a beard, neither as a figure nor on their portrait. */
import assert from "node:assert/strict";
import { childAvatarForSeed } from "../client/src/ui/avatarConfig.ts";
import { civilianVariantFor } from "../client/src/render/characterModels.ts";

const bearded = new Set([2, 8, 14, 20]);
const small = new Set([10, 11, 22, 23]);
for (let i = 0; i < 400; i += 1) {
  const face = childAvatarForSeed(`kind:${i}`);
  assert.ok(face.facialDetail === "none" || face.facialDetail === "freckles", face.facialDetail);
  assert.equal(face.height, "small");
  assert.ok(small.has(civilianVariantFor(i, true)) && !bearded.has(civilianVariantFor(i, true)));
  assert.ok(!small.has(civilianVariantFor(i, false)));
}
console.log("child-looks-tests ok");
