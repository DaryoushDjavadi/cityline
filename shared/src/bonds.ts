/** Friendship with the people of the city: talking, presents, living together. Kept per player in the progress of the city. */
export interface Bond {
  /** Profile of the player, and the name the others see. */
  owner: string;
  by: string;
  /** Resident as on the street ("ped-<home>-<family>-<person>"): the look belongs to it. */
  id: string;
  name: string;
  /** 0–100. */
  hearts: number;
  /** Lives in the player's house of this kind (HOME_KINDS), -1 = at home with the family. */
  lives: number;
  /** Day of the city of the last talk, the last present and the last meal. */
  talked: number;
  /** Talk rounds already spoken on `talked` (omitted on older bonds = full TALK_ROUNDS). */
  rounds?: number;
  gave: number;
  ate: number;
}
export const BONDS_EACH = 12;
const BONDS_ALL = 72;
export const HEARTS = { friend: 30, move: 55 } as const;

const OWNER = /^[\w-]{1,48}$/;
const PED = /^ped-\d{1,6}-\d{1,2}-\d{1,2}$/;
const name = (value: unknown): string => (typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 32) : "");
const day = (value: unknown): number => (Number.isInteger(value) && (value as number) >= -1 && (value as number) < 1e7 ? value as number : -1);

export function cleanBond(raw: unknown): Bond | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const text = name(r.name);
  if (typeof r.owner !== "string" || !OWNER.test(r.owner) || typeof r.id !== "string" || !PED.test(r.id) || !text) return null;
  const hearts = typeof r.hearts === "number" && Number.isFinite(r.hearts) ? Math.max(0, Math.min(100, Math.round(r.hearts))) : 0;
  const lives = Number.isInteger(r.lives) && (r.lives as number) >= 0 && (r.lives as number) < 8 && hearts >= HEARTS.move ? r.lives as number : -1;
  const rounds = Number.isInteger(r.rounds) && (r.rounds as number) >= 0 && (r.rounds as number) <= TALK_ROUNDS ? (r.rounds as number) : undefined;
  return { owner: r.owner, by: name(r.by) || "Unbekannt", id: r.id, name: text, hearts, lives, talked: day(r.talked), ...(rounds !== undefined ? { rounds } : {}), gave: day(r.gave), ate: day(r.ate) };
}
const key = (bond: Bond): string => `${bond.owner}|${bond.id}`;
export function cleanBonds(raw: unknown): Bond[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).map(cleanBond).filter((bond): bond is Bond => bond !== null && !seen.has(key(bond)) && !!seen.add(key(bond))).slice(0, BONDS_ALL);
}

/** The list after a talk; somebody hardly known makes room for a new face. Null = not possible. */
export function changeBonds(list: readonly Bond[], bond: Bond): Bond[] | null {
  // Everybody lives with one player only, and in every house there is room for three
  if (bond.lives >= 0) {
    if (list.some((one) => one.id === bond.id && one.owner !== bond.owner && one.lives >= 0)) return null;
    if (list.filter((one) => one.owner === bond.owner && one.lives === bond.lives && one.id !== bond.id).length >= HOUSEMATES) return null;
  }
  const at = list.findIndex((one) => key(one) === key(bond));
  if (at >= 0) return list.map((one, i) => (i === at ? bond : one));
  let next = [...list];
  const drop = (from: Bond[]): boolean => {
    const least = from.filter((one) => one.lives < 0).sort((a, b) => a.hearts - b.hearts)[0];
    if (!least) return false;
    next = next.filter((one) => one !== least);
    return true;
  };
  const own = next.filter((one) => one.owner === bond.owner);
  if (own.length >= BONDS_EACH && !drop(own)) return null;
  if (next.length >= BONDS_ALL && !drop(next)) return null;
  return [...next, bond];
}
export const HOUSEMATES = 3;

// ------------------------------------------------------------ what they are like

const roll = (text: string, salt: number): number => {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
export type Topic = "sport" | "essen" | "musik" | "tiere" | "witz" | "stadt" | "natur" | "lob";
export const TOPICS: Record<Topic, string> = { sport: "Über Sport reden", essen: "Übers Essen reden", musik: "Über Musik reden", tiere: "Über Tiere reden", witz: "Einen Witz erzählen", stadt: "Über die Stadt reden", natur: "Von der Insel schwärmen", lob: "Ein Kompliment machen" };
export interface Nature { id: string; name: string; likes: readonly Topic[]; dull: readonly Topic[]; dish: string }
export const NATURES: readonly Nature[] = [
  { id: "sport", name: "Sportskanone", likes: ["sport", "natur"], dull: ["essen"], dish: "Nudelsalat" },
  { id: "genuss", name: "Genießertyp", likes: ["essen", "musik"], dull: ["sport"], dish: "Lasagne" },
  { id: "witz", name: "Spaßvogel", likes: ["witz", "tiere"], dull: ["stadt"], dish: "Burger mit Gesicht" },
  { id: "ruhe", name: "Naturkind", likes: ["natur", "tiere"], dull: ["witz"], dish: "Gemüsesuppe" },
  { id: "plan", name: "Schlauer Kopf", likes: ["stadt", "musik"], dull: ["lob"], dish: "Kartoffelgratin" },
  { id: "herz", name: "Herzensmensch", likes: ["lob", "essen"], dull: ["stadt"], dish: "Pfannkuchen" },
];
export const natureOf = (id: string): Nature => NATURES[roll(id, 7) % NATURES.length]!;

/** Three things to talk about, others every day and every round; one of them always fits. */
export function topicsFor(id: string, today: number, round: number): Topic[] {
  const nature = natureOf(id);
  const good = nature.likes[roll(`${id}/${today}`, round) % nature.likes.length]!;
  const rest = (Object.keys(TOPICS) as Topic[]).filter((topic) => topic !== good && !nature.likes.includes(topic));
  const a = roll(`${id}/${today}`, 31 + round) % rest.length;
  const b = (a + 1 + roll(`${id}/${today}`, 57 + round) % (rest.length - 1)) % rest.length;
  const list = [good, rest[a]!, rest[b]!];
  const turn = roll(`${id}/${today}`, 91 + round) % 3;
  return [...list.slice(turn), ...list.slice(0, turn)];
}
export const TALK_ROUNDS = 3;
/** Rounds already spoken today; older bonds with talked === today and no rounds count as finished (#311). */
export const talkedRounds = (bond: Bond | null, today: number): number => (bond && bond.talked === today ? Math.min(TALK_ROUNDS, bond.rounds ?? TALK_ROUNDS) : 0);
export const talkGain = (id: string, topic: Topic): number => {
  const nature = natureOf(id);
  return nature.likes.includes(topic) ? 5 : nature.dull.includes(topic) ? -1 : 2;
};

const SAY: Record<Topic, { good: string[]; fine: string[]; dull: string[] }> = {
  sport: { good: ["Ich war heute schon laufen. Komm morgen mit!", "Hast du den letzten Sprung an der Rampe gesehen? Wahnsinn!"], fine: ["Ich schaue lieber zu, aber gern.", "Früher war ich mal im Verein."], dull: ["Puh, davon kriege ich nur vom Zuhören Muskelkater."] },
  essen: { good: ["Beim Kochen bin ich glücklich. Das Geheimnis ist Butter.", "Jetzt habe ich Hunger. Du bist schuld!"], fine: ["Ich könnte jeden Tag Nudeln essen.", "Der neue Laden soll gut sein."], dull: ["Essen ist halt Essen, oder?"] },
  musik: { good: ["Ich habe einen Ohrwurm, seit drei Tagen. Hör mal!", "Eine gute Platte rettet jeden Regentag."], fine: ["Im Auto singe ich immer laut mit.", "Das Konzert neulich war schön."], dull: ["Ich mag es lieber still."] },
  tiere: { good: ["Der Hund von nebenan begrüßt mich jeden Morgen!", "Ich habe Delfine gesehen. Echte Delfine!"], fine: ["Katzen haben immer recht.", "Im Zoo könnte ich Stunden bleiben."], dull: ["Ich niese schon, wenn ich nur ans Fell denke."] },
  witz: { good: ["Hahaha! Den erzähle ich sofort weiter!", "Der war so schlecht, dass er wieder gut ist!"], fine: ["Hihi. Nicht schlecht.", "Den kannte ich mit einer Ente."], dull: ["Hm. Verstehe ich nicht."] },
  stadt: { good: ["Endlich interessiert das jemand! Schau, die neue Straße …", "Ich habe Ideen für zwanzig weitere Häuser."], fine: ["Es hat sich viel getan hier.", "Mehr Bäume wären schön."], dull: ["Über Baustellen will ich gerade nichts hören."] },
  natur: { good: ["Abends am Wasser ist es am schönsten.", "Von oben sieht man die ganze Insel. Da muss man hin!"], fine: ["Frische Luft tut gut.", "Heute ist der Himmel wirklich hübsch."], dull: ["Da gibt es mir zu viele Mücken."] },
  lob: { good: ["Oh, danke! Jetzt werde ich rot.", "Das hat mir heute noch niemand gesagt."], fine: ["Nett von dir!", "Du bist aber auch schwer in Ordnung."], dull: ["Hm, was willst du von mir?"] },
};
export function answerTo(id: string, topic: Topic, today: number): string {
  const nature = natureOf(id);
  const list = SAY[topic][nature.likes.includes(topic) ? "good" : nature.dull.includes(topic) ? "dull" : "fine"];
  return list[roll(id, today + 3) % list.length]!;
}
export function hello(first: string, hearts: number, today: number, id: string): string {
  const list = hearts >= HEARTS.move ? ["Da bist du ja! Ich habe schon gewartet.", "Mein Lieblingsmensch! Wie war dein Tag?"] : hearts >= HEARTS.friend ? ["Hey, schön dich zu sehen!", "Na, was machst du heute noch?"] : hearts > 0 ? ["Ach, du wieder! Hallo.", "Hallo! Wir kennen uns doch."] : [`Hallo, ich bin ${first}. Und du?`, `Oh, hallo! Ich heiße ${first}.`];
  return list[roll(id, today) % list.length]!;
}

export interface Present { id: string; name: string; price: number; gain: number }
export const PRESENTS: readonly Present[] = [
  { id: "blumen", name: "Blumen", price: 15, gain: 6 },
  { id: "kuchen", name: "Kuchen", price: 30, gain: 10 },
  { id: "karten", name: "Konzertkarten", price: 60, gain: 16 },
];
export const bondWord = (hearts: number): string => (hearts >= HEARTS.move ? "Beste Freunde" : hearts >= HEARTS.friend ? "Befreundet" : hearts >= 10 ? "Bekannt" : "Kennt dich kaum");

/** After a meal from the kitchen of the housemates every coin counts more for a while. */
export const MEAL = { minutes: 10, more: 0.25 } as const;
