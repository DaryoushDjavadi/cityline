/**
 * Park guests (Gäste): a name, a purse and needs for every visitor of the crowd. Pure helpers for the
 * RCT3-style guest window: who somebody is (deterministic from seed and id), what they are doing right now
 * and what is on their mind. The crowd itself lives in park.ts; nothing here touches the economy.
 */
import type { Walker } from "./park.ts";

const FIRST = [
  "Anna", "Ben", "Clara", "David", "Emma", "Felix", "Greta", "Hannes", "Ida", "Jonas", "Klara", "Lukas", "Mia", "Noah", "Olga", "Paul",
  "Rosa", "Sven", "Tina", "Uwe", "Vera", "Willi", "Xenia", "Yusuf", "Zoe", "Lena", "Max", "Nele", "Oskar", "Pia", "Ralf", "Sara",
  "Tom", "Ulla", "Viktor", "Waltraud", "Elif", "Jan", "Katja", "Leon", "Marie", "Niklas", "Svenja", "Timo", "Amelie", "Bruno", "Cem", "Dora",
] as const;
const LAST = [
  "Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Koch", "Richter", "Klein", "Wolf",
  "Schröder", "Neumann", "Schwarz", "Zimmermann", "Braun", "Krüger", "Hofmann", "Hartmann", "Lange", "Schmitt", "Werner", "Krause", "Meier",
  "Lehmann", "Schmid", "Köhler", "Herrmann", "König", "Walter", "Mayer", "Huber", "Kaiser", "Fuchs", "Peters", "Lang", "Scholz", "Möller", "Weiß",
] as const;

function hash(a: number, b: number): number {
  let h = Math.imul((a | 0) ^ 0x51ed270b, 0x85ebca6b) ^ Math.imul((b | 0) + 0x2545f491, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

export interface GuestIdentity {
  name: string;
  /** Pocket money in € when entering the park. */
  cash: number;
}

/** Name and purse of the guest with this id, the same on every machine for a crowd seed. Does not use the crowd's random stream. */
export function guestIdentity(seed: number, id: number): GuestIdentity {
  const h = hash(seed, id);
  const first = FIRST[h % FIRST.length];
  const last = LAST[(h >>> 8) % LAST.length];
  const cash = 35 + ((h >>> 16) % 171) / 2;
  return { name: `${first} ${last}`, cash };
}

export type GuestView = Pick<Walker, "name" | "cash" | "spent" | "happy" | "hunger" | "thirst" | "energy" | "nausea" | "age" | "photos" | "state" | "watching" | "inside" | "snack" | "ride" | "looking" | "goals" | "say">;

export interface GuestContext {
  /** Name of a ride by id (coaster or flat ride). */
  rideName: (id: number) => string | undefined;
  /** Seconds since the crowd started (compare with `say.until`). */
  now: number;
}

export interface GuestThought {
  icon: string;
  text: string;
  tone: "good" | "bad" | "info";
}

/** Face for the portrait: from beaming to furious. */
export function guestFace(happy: number): string {
  return happy >= 80 ? "😄" : happy >= 60 ? "🙂" : happy >= 40 ? "😐" : happy >= 22 ? "🙁" : "😠";
}

export function guestMoodName(happy: number): string {
  return happy >= 80 ? "Begeistert" : happy >= 60 ? "Zufrieden" : happy >= 40 ? "Geht so" : happy >= 22 ? "Unzufrieden" : "Sauer";
}

/** What the guest is doing right now (one short German line). */
export function guestActivity(guest: GuestView, ctx: GuestContext): string {
  const ride = guest.ride !== undefined ? ctx.rideName(guest.ride) : undefined;
  switch (guest.state) {
    case "queue": return ride ? `Steht an: ${ride}` : "Steht in der Schlange";
    case "board": return ride ? `Steigt ein: ${ride}` : "Steigt ein";
    case "ride": return ride ? `Fährt mit: ${ride}` : "Fährt mit";
    case "look": return guest.watching ? "Schaut den Künstlern zu" : guest.goals[0]?.kind === "ride" ? "Wartet auf die anderen" : "Schaut sich die Tiere an";
    case "sit": return guest.snack !== undefined ? "Isst gemütlich auf einer Bank" : "Ruht sich auf einer Bank aus";
    case "buy": {
      const goal = guest.goals[0];
      if (guest.inside) return "Ist auf der Toilette";
      if (goal?.kind === "bin") return "Wirft etwas in den Mülleimer";
      if (goal?.kind === "food") return "Kauft etwas zu essen";
      if (goal?.kind === "drink") return "Kauft etwas zu trinken";
      if (goal?.kind === "souvenir") return "Stöbert im Souvenirshop";
      if (goal?.kind === "ride") return ride ? `Schaut sich an: ${ctx.rideName(goal.ride ?? -1) ?? "ein Fahrgeschäft"}` : "Schaut sich ein Fahrgeschäft an";
      return "Bleibt kurz stehen";
    }
    case "gone": return "Hat den Park verlassen";
    default: {
      const goal = guest.goals[0];
      if (goal?.kind === "exit") return "Auf dem Weg nach draußen";
      if (goal?.kind === "ride") return `Geht zu: ${ctx.rideName(goal.ride ?? -1) ?? "einem Fahrgeschäft"}`;
      if (goal?.kind === "habitat") return "Geht zu einem Gehege";
      if (goal?.kind === "food") return "Sucht einen Essensstand";
      if (goal?.kind === "drink") return "Sucht einen Getränkestand";
      if (goal?.kind === "souvenir") return "Geht zum Souvenirshop";
      if (goal?.kind === "bench") return "Sucht eine Bank";
      if (goal?.kind === "toilet") return "Sucht die Toiletten";
      if (goal?.kind === "bin") return "Sucht einen Mülleimer";
      return "Schlendert durch den Park";
    }
  }
}

/** Current thoughts, most pressing first (RCT3 style: little bubbles with a symbol). */
export function guestThoughts(guest: GuestView, ctx: GuestContext): GuestThought[] {
  const out: GuestThought[] = [];
  if (guest.say && guest.say.until > ctx.now) out.push({ icon: guest.say.icon, text: guest.say.text, tone: guest.say.tone });
  if (guest.nausea >= 55) out.push({ icon: "🤢", text: "Mir ist schlecht.", tone: "bad" });
  if (guest.hunger >= 75) out.push({ icon: "🍟", text: "Ich habe Hunger!", tone: "bad" });
  else if (guest.hunger >= 55) out.push({ icon: "🍟", text: "Ich könnte etwas essen.", tone: "info" });
  if (guest.thirst >= 75) out.push({ icon: "🥤", text: "Ich habe Durst!", tone: "bad" });
  else if (guest.thirst >= 55) out.push({ icon: "🥤", text: "Ein Getränk wäre schön.", tone: "info" });
  if (guest.energy <= 18) out.push({ icon: "🪑", text: "Ich bin müde. Gibt es hier eine Bank?", tone: "bad" });
  if (guest.cash < 6) out.push({ icon: "💸", text: "Ich habe fast kein Geld mehr.", tone: "bad" });
  if (guest.state === "queue") out.push({ icon: "⏳", text: "Ich warte in der Schlange.", tone: "info" });
  if (guest.state === "ride") out.push({ icon: "🎢", text: "Das macht Spaß!", tone: "good" });
  if (guest.state === "look" && !guest.watching && guest.goals[0]?.kind === "habitat") out.push({ icon: "🦒", text: "Was für tolle Tiere!", tone: "good" });
  if (guest.photos > 0) out.push({ icon: "📷", text: guest.photos > 1 ? "Ich habe ein paar schöne Fotos gekauft." : "Das Foto von der Fahrt ist schön geworden.", tone: "good" });
  if (guest.happy >= 82) out.push({ icon: "😄", text: "Ich fühle mich großartig!", tone: "good" });
  else if (guest.happy <= 25) out.push({ icon: "😠", text: "Ich will nach Hause.", tone: "bad" });
  if (guest.age < 20) out.push({ icon: "👋", text: "Ich bin gerade erst angekommen.", tone: "info" });
  if (out.length === 0) out.push({ icon: "🙂", text: "Ein schöner Tag im Erlebnispark.", tone: "info" });
  const seen = new Set<string>();
  return out.filter((entry) => (seen.has(entry.text) ? false : (seen.add(entry.text), true))).slice(0, 6);
}
