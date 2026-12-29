/** Nordlichter: rare, the same night for everybody in the town, more often where and when it is cold. */
import { DAY_TICKS, seasonOf, snowyBiome, type BiomeId, type CityState } from "../../../shared/src/index.ts";

export function auroraOn(tick: number, biome: BiomeId, city: CityState | null): boolean {
  if (!snowyBiome(biome)) return false;
  // From noon to noon, so that a night is one night
  const night = Math.floor((tick + DAY_TICKS / 2) / DAY_TICKS);
  const roll = Math.sin(night * 12.9898 + 4.1) * 43758.5453;
  const winter = city !== null && seasonOf(city).id === "winter";
  return roll - Math.floor(roll) < (winter || biome === "alpine" ? 0.3 : 0.12);
}
