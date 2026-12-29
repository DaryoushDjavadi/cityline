/** "Paulus was here an hour ago": when friends played last, in words. */
import type { LastPlayed } from "../../../shared/src/index.ts";

const day = (at: number): number => {
  const d = new Date(at);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
};

export function agoText(at: number, now = Date.now()): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 4) return "gerade eben";
  if (minutes < 60) return `vor ${minutes} Minuten`;
  const date = new Date(at);
  const clock = `um ${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")} Uhr`;
  const days = day(now) - day(at);
  if (days <= 0) return `heute ${clock}`;
  if (days === 1) return `gestern ${clock}`;
  if (days < 7) return `vor ${days} Tagen`;
  return `am ${date.toLocaleDateString("de-DE", { day: "numeric", month: "long", ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" }) })}`;
}

export const lastPlayedText = ({ seen }: Pick<LastPlayed, "seen">, now = Date.now()): string => (seen ? `${agoText(seen.at, now)}${seen.city ? ` in ${seen.city}` : ""}` : "noch nie gespielt");

/** Everybody who is not here, newest first, every name once. */
export function awayFriends(list: readonly LastPlayed[], here: readonly string[], most = 5): LastPlayed[] {
  const seen = new Set(here.map((name) => name.toLocaleLowerCase("de-DE")));
  return list.filter((friend) => {
    const key = friend.name.toLocaleLowerCase("de-DE");
    if (!friend.seen || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, most);
}
