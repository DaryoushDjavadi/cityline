/** Somebody from the street up close: the simple figure of the crowd as a full avatar, so that it is the same person. */
import { AVATAR_HAIR_COLORS, AVATAR_PANTS_COLORS, AVATAR_SHIRT_COLORS, AVATAR_SKINS, defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import type { CrowdLook } from "./characterModels.ts";

const near = (list: readonly { num: number }[], hex: number): number => {
  let best = 0;
  let least = Infinity;
  list.forEach(({ num }, i) => {
    const d = [16, 8, 0].reduce((sum, shift) => sum + (((num >> shift) & 255) - ((hex >> shift) & 255)) ** 2, 0);
    if (d < least) { least = d; best = i; }
  });
  return best;
};
const HAIR = { short: "short", long: "long", bun: "bun", pony: "ponytail", curly: "curly", afro: "afro", mohawk: "mohawk", bald: "bald" } as const;
const TOP = { tee: "tee", jacket: "jacket", hoodie: "hoodie", dress: "dress", stripes: "striped", hivis: "hivis", overalls: "overalls", plaid: "flannel", vest: "cardigan", police: "suit", tailcoat: "suit" } as const;

export function avatarOfLook(look: CrowdLook, seed: string): AvatarConfig {
  const { body, palette } = look;
  const extra = body.extra ?? [];
  const base = defaultAvatarForSeed(seed);
  return {
    ...base,
    skin: near(AVATAR_SKINS, palette.skin), hairStyle: HAIR[body.hair], hairColor: near(AVATAR_HAIR_COLORS, palette.hair),
    facialDetail: extra.includes("beard") ? "beard" : base.facialDetail === "freckles" ? "freckles" : "none",
    shirtStyle: TOP[body.top], shirtColor: near(AVATAR_SHIRT_COLORS, palette.top), pantsColor: near(AVATAR_PANTS_COLORS, palette.pants),
    bottomStyle: body.legs === "long" ? "jeans" : body.legs,
    accessory: extra.includes("glasses") ? "glasses" : body.hat === "cap" ? "cap" : body.hat === "beanie" ? "beanie" : body.hat === "sunhat" ? "sunhat" : extra.includes("headphones") ? "headphones" : extra.includes("backpack") ? "backpack" : "none",
    build: body.wide > 1.08 ? "sturdy" : body.wide < 0.95 ? "slim" : "normal", height: body.size > 1.03 ? "tall" : body.size < 0.97 ? "small" : "medium",
  };
}
