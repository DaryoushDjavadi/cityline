/** Somebody who came over by boat looks around first. Building needs a word from somebody who belongs there. */
import type { Command } from "./types.ts";

/** What a guest may do without asking: play, not build, sell or spend. */
const PLAY = new Set<Command["type"]>(["call", "bond", "wed", "stamp", "hunting", "fishing", "wildlife", "stormDamage", "craft", "fuel", "part"]);

export function guestMay(command: Command): boolean {
  if (command.type === "sea") return command.sea.op === "dive" || command.sea.op === "photo";
  return PLAY.has(command.type);
}
