/** The explorer's passport is kept by the city, one for each player: same stamps on phone and computer, a fresh one in every city. */

/** Order of the stamps in the passport (client/src/ui/passport.ts). */
export const STAMP_IDS = ["walk", "goal", "car", "skate", "bike", "snow", "surf", "water", "dive", "photo", "home", "friend"] as const;
export interface Pass { who: string; got: string[] }

const WHO = /^[\w-]{1,48}$/;
const MOST = 64;
export const isStamp = (id: unknown): id is string => STAMP_IDS.some((one) => one === id);
export const isPassOwner = (who: unknown): who is string => typeof who === "string" && WHO.test(who);

export function cleanPasses(raw: unknown): Pass[] {
  const out: Pass[] = [];
  for (const entry of Array.isArray(raw) ? raw as Partial<Pass>[] : []) {
    if (!entry || !isPassOwner(entry.who) || !Array.isArray(entry.got) || out.some((pass) => pass.who === entry.who)) continue;
    const got = [...new Set(entry.got.filter(isStamp))];
    if (got.length) out.push({ who: entry.who, got });
  }
  return out.slice(-MOST);
}

/** The list with one more stamp, null = already there. The longest unused passport makes room. */
export function stampPass(list: readonly Pass[], who: string, id: string): Pass[] | null {
  const old = list.find((pass) => pass.who === who)?.got ?? [];
  if (old.includes(id)) return null;
  return [...list.filter((pass) => pass.who !== who), { who, got: [...old, id] }].slice(-MOST);
}
