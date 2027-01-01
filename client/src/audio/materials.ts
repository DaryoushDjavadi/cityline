/** Which sound belongs to what is being built. */
import type { ToolId } from "../ui/hud.ts";
import type { Sound } from "./sfx.ts";

const KITS: [Sound, readonly ToolId[]][] = [
  ["buildWood", ["cottage", "own_bungalow", "own_strand", "own_berg", "own_stadt", "own_villa", "farm", "lumber", "ski_lodge", "ski_rental", "deco_playground", "deco_picnic", "fence_holz", "fence_garten", "fence_weide", "fence_piste", "fence_tor"]],
  ["buildRoad", ["road", "avenue", "fill", "flatten", "raise", "tf_raise", "tf_lower", "tf_flatten", "tf_paint", "tf_peak", "tf_ridge", "tf_terrace", "tf_smooth", "tf_clear", "tf_grow", "parking", "mine"]],
  ["buildMetal", ["workshop", "factory", "plant", "line", "power", "windmill", "solarpark", "coalplant", "battery", "lamp", "logistics", "construction", "gasstation", "ski_lift", "snow_cannon", "fp_kicker", "fp_rail", "fp_box", "fp_pipe", "deco_pingpong", "fence_eisen"]],
  ["buildGreen", ["park", "deco_allotment", "deco_orchard", "deco_pitch", "fence_hecke"]],
  ["buildWater", ["waveplant", "hydroplant", "harbor", "tf_waterpit"]],
  ["buildPipe", ["pipe", "water"]],
  ["buildBig", ["wheel", "cityhall", "tvtower", "tierpark", "tourism", "airport", "seaworld", "university", "skatepark"]],
];
const BY_TOOL = new Map(KITS.flatMap(([sound, tools]) => tools.map((tool) => [tool, sound] as const)));

export const buildSound = (tool: ToolId): Sound => BY_TOOL.get(tool) ?? "buildBrick";
