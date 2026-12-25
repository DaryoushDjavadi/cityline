/**
 * Feedback board of the Erlebnispark: what visitors say, derived from the real park state (satisfaction,
 * prices, queues, ride ratings, habitats, toilets, benches, crowding). Pure and deterministic: no clock,
 * no random numbers – the same ZooState gives the same board on every client (coop) and after a reload.
 */
import { ACT_INFO, PARK_INFO, PARK_TILES, TILE, litterShare, type ParkObject, type RideSpot } from "./park.ts";
import { HABITAT_INFO, HABITAT_SPACE, litterTargets, litterTotal, parkReport, spaceUsed, speciesInfo, type Habitat, type ZooState } from "./zoo.ts";

export type FbCategory = "lob" | "beschwerde" | "wunsch";
export const FB_CATEGORIES: FbCategory[] = ["lob", "beschwerde", "wunsch"];
export const FB_CATEGORY_NAME: Record<FbCategory, string> = { lob: "Lob", beschwerde: "Beschwerde", wunsch: "Wunsch" };

/** Where the comment points (the board's "zeig mir das"). */
export interface FbTarget {
  kind: "ride" | "stand" | "habitat" | "spot";
  /** Park tile (habitat: its anchor). */
  tile: number;
  /** Coaster id for rides. */
  id?: number;
  label: string;
}

export interface FbComment {
  /** Stable key (topic, subject, slot). */
  id: string;
  category: FbCategory;
  topic: string;
  name: string;
  /** Drawn icon key (see ui/icons.ts fbIcon). */
  icon: string;
  text: string;
  target: FbTarget | null;
}

export interface FbTopic {
  topic: string;
  title: string;
  category: FbCategory;
  icon: string;
  /** Visitors who voiced it. */
  count: number;
  target: FbTarget | null;
}

export interface FbReport {
  visitors: number;
  comments: FbComment[];
  topics: FbTopic[];
  counts: Record<FbCategory, number>;
}

const FIRST = ["Lena", "Jonas", "Mia", "Paul", "Emma", "Ben", "Hanna", "Leon", "Sophie", "Felix", "Clara", "Noah", "Lotte", "Max", "Emil", "Ida", "Tom", "Greta", "Finn", "Nele", "Karl", "Anna", "Oskar", "Marie", "Theo", "Lilly", "Anton", "Frieda", "Jakob", "Rosa", "Henri", "Mathilda", "Erik", "Zoe", "Moritz", "Johanna"];
const LAST = "ABCDEFGHJKLMNPRSTWZ";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

function visitorName(seed: string, taken: Set<string>): string {
  let h = hash(seed);
  for (let step = 0; step < 40; step += 1) {
    const name = `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}.`;
    if (!taken.has(name)) {
      taken.add(name);
      return name;
    }
    h = Math.imul(h, 1664525) + 1013904223;
  }
  return `${FIRST[h % FIRST.length]} ${LAST[(h >>> 8) % LAST.length]}.`;
}

interface Finding {
  topic: string;
  title: string;
  subject: string;
  category: FbCategory;
  icon: string;
  /** Visitors who voiced it. */
  people: number;
  target: FbTarget | null;
  /** Sentence variants; {x} = the subject's name. */
  say: string[];
}

const euro = (n: number) => `${n}`.replace(".", ",");

/** Habitat label for the board: "Savannen-Gehege (Giraffe, Zebra)". */
function habitatLabel(zoo: ZooState, habitat: Habitat): string {
  const names = [...new Set(zoo.animals.filter((a) => a.cell === habitat.cell).map((a) => speciesInfo(a.species)?.name ?? ""))].filter(Boolean);
  const base = HABITAT_INFO[habitat.type].name;
  return names.length ? `${base} (${names.slice(0, 2).join(", ")})` : base;
}

/** The board for a park, null without one. */
export function parkFeedback(zoo: ZooState): FbReport | null {
  const report = parkReport(zoo);
  if (!report || !zoo.park) return null;
  const { economy, summary, shown } = report;
  const visitors = zoo.visitors;
  const empty: FbReport = { visitors, comments: [], topics: [], counts: { lob: 0, beschwerde: 0, wunsch: 0 } };
  if (visitors <= 0) return empty;

  const found: Finding[] = [];
  const people = (share: number) => Math.max(1, Math.min(visitors, Math.round(visitors * share)));
  const add = (f: Finding) => found.push(f);
  const n = (kind: ParkObject) => summary.spots[kind].length;
  const entranceTile = zoo.park.entrance;
  const spotOf = (kind: ParkObject): FbTarget | null => {
    const spot = summary.spots[kind][0];
    return spot ? { kind: "spot", tile: spot.tile, label: kind === "toilet" ? "Toilette" : PARK_INFO[kind].name } : null;
  };
  const gate: FbTarget = { kind: "spot", tile: entranceTile, label: "Eingang" };
  /** A toilet that exists in the park but has no path to it (not in `spots`). */
  const lostToilet = (): FbTarget | null => {
    for (let tile = 0; tile < PARK_TILES; tile += 1) if (summary.grid[tile] === TILE.toilet) return { kind: "spot", tile, label: "Toilette" };
    return null;
  };

  // ---- toilets, benches, bins, decor
  const needed = Math.ceil(visitors / 60);
  if (n("toilet") === 0 && summary.counts.toilet > 0) {
    // Toilets stand there, but nobody can walk to them: point at them.
    add({ topic: "toilets", title: "Toiletten", subject: "", category: "wunsch", icon: "toilet", people: people(0.25), target: lostToilet(), say: ["Die Toiletten sind da, aber es führt kein Weg hin.", "Ein Weg zu den Toiletten wäre schön, ich komme nicht hin.", "Zu den Toiletten kommt man nicht, bitte einen Weg bauen."] });
  } else if (n("toilet") === 0) {
    add({ topic: "toilets", title: "Toiletten", subject: "", category: "beschwerde", icon: "toilet", people: people(visitors > 20 ? 0.3 : 0.12), target: gate, say: ["Wo sind hier die Toiletten? Ich finde keine.", "Keine Toilette im ganzen Park – das geht so nicht.", "Mit Kindern ohne Toilette ist das echt anstrengend."] });
  } else if (n("toilet") < needed) {
    add({ topic: "toilets", title: "Toiletten", subject: "", category: "wunsch", icon: "toilet", people: people(0.25), target: spotOf("toilet"), say: ["Bitte mehr Toiletten, die Schlange ist lang.", "Für so viele Besucher braucht es noch eine Toilette.", "Eine zweite Toilette wäre schön."] });
  } else {
    add({ topic: "toilets", title: "Toiletten", subject: "", category: "lob", icon: "toilet", people: people(0.1), target: spotOf("toilet"), say: ["Saubere Toiletten, danke!", "Toiletten sind schnell zu finden.", "Es gibt genug Toiletten, sehr angenehm."] });
  }
  if (n("bench") === 0) add({ topic: "benches", title: "Bänke", subject: "", category: "wunsch", icon: "bench", people: people(0.18), target: gate, say: ["Hier fehlt eine Bank zum Ausruhen.", "Ein paar Bänke für müde Beine bitte!", "Wo kann man hier mal sitzen?"] });
  else if (n("bench") >= 2) add({ topic: "benches", title: "Bänke", subject: "", category: "lob", icon: "bench", people: people(0.08), target: spotOf("bench"), say: ["Schön, dass man sich hinsetzen kann.", "Die Bänke laden zum Verweilen ein."] });
  if (n("bin") === 0 && visitors > 30) add({ topic: "bins", title: "Mülleimer", subject: "", category: "beschwerde", icon: "bin", people: people(0.15), target: gate, say: ["Überall Abfall, und kein Mülleimer in Sicht.", "Ohne Mülleimer wird der Park schmutzig."] });
  else if (n("bin") > 0 && visitors > 10) add({ topic: "bins", title: "Mülleimer", subject: "", category: "lob", icon: "bin", people: people(0.05), target: spotOf("bin"), say: ["Schön sauber hier.", "Mülleimer gibt es genug, der Park ist ordentlich."] });
  // ---- litter on the paths, janitors and entertainers
  const dirty = litterShare(litterTotal(zoo), summary.paths);
  const dirtiest = litterTargets(zoo.litter)[0];
  const spotAt = (tile: number, label: string): FbTarget => ({ kind: "spot", tile, label });
  if (dirty >= 0.25 && dirtiest !== undefined) add({ topic: "litter", title: "Müll auf den Wegen", subject: "", category: "beschwerde", icon: "bin", people: people(0.1 + 0.3 * dirty), target: spotAt(dirtiest, "Müll"), say: ["Überall liegt Abfall auf den Wegen.", "So viel Müll, hier braucht es Mülleimer oder einen Hausmeister.", "Die Wege sind richtig schmutzig."] });
  else if (dirty >= 0.08 && (zoo.janitors ?? 0) === 0 && dirtiest !== undefined) add({ topic: "litter", title: "Müll auf den Wegen", subject: "", category: "wunsch", icon: "bin", people: people(0.1), target: spotAt(dirtiest, "Müll"), say: ["Ein Hausmeister würde den Abfall wegfegen.", "Hier liegt schon etwas Müll, ein Mülleimer wäre gut."] });
  else if ((zoo.janitors ?? 0) > 0 && visitors > 10) add({ topic: "litter", title: "Müll auf den Wegen", subject: "", category: "lob", icon: "bin", people: people(0.08), target: gate, say: ["Der Hausmeister hält alles blitzsauber.", "Die Wege sind wirklich sauber."] });
  const act = zoo.acts?.find((entry) => summary.dist[entry.tile] >= 0);
  if (act && visitors > 10) add({ topic: "acts", title: "Straßenkunst", subject: "", category: "lob", icon: "happy", people: people(0.1), target: spotAt(act.tile, ACT_INFO[act.kind].name), say: act.kind === "mascot" ? ["Das Maskottchen ist so lustig, die Kinder lieben es.", "Beim Maskottchen vergeht das Warten schneller."] : ["Der Straßenkünstler macht gute Laune.", "Schöne Musik an der Schlange, da warte ich gern."] });
  if (summary.decor < 4) add({ topic: "decor", title: "Grün und Blumen", subject: "", category: "wunsch", icon: "tree", people: people(0.12), target: gate, say: ["Ein paar Bäume und Blumenbeete wären schön.", "Etwas mehr Grün und Schatten bitte."] });
  else if (summary.decor >= 8) add({ topic: "decor", title: "Grün und Blumen", subject: "", category: "lob", icon: "flowers", people: people(0.15), target: spotOf("flowers") ?? spotOf("tree"), say: ["So viele Blumen, wunderschön!", "Der Park ist schön grün und gepflegt.", "Tolle Beete und schattige Bäume."] });

  // ---- food and drinks
  if (n("food") === 0) add({ topic: "food", title: "Essen", subject: "", category: "beschwerde", icon: "food", people: people(0.2), target: gate, say: ["Ich habe Hunger, aber nirgends gibt es etwas zu essen.", "Kein Essensstand – die Kinder quengeln."] });
  if (n("drink") === 0) add({ topic: "drinks", title: "Getränke", subject: "", category: "wunsch", icon: "drink", people: people(0.16), target: gate, say: ["Ein Getränkestand wäre toll, es ist so durstig hier.", "Wo bekommt man hier was zu trinken?"] });
  if (n("souvenir") === 0 && visitors > 15) add({ topic: "souvenir", title: "Souvenirs", subject: "", category: "wunsch", icon: "souvenir", people: people(0.1), target: gate, say: ["Ein Souvenirshop für ein Plüschtier wäre schön.", "Gibt es hier irgendwo Andenken?"] });

  // ---- stands: prices and waits
  for (const stat of economy.stands) {
    const kind = stat.kind;
    const name = PARK_INFO[kind].name;
    const target: FbTarget = { kind: "stand", tile: stat.tile, label: name };
    const price = `${euro(stat.price)} €`;
    const goodies = kind === "food" ? "Pommes" : kind === "drink" ? "Getränke" : "Souvenirs";
    if (stat.mood === "rip" || stat.mood === "pricey") {
      add({ topic: "prices-stand", title: "Preise an den Ständen", subject: `s${stat.tile}`, category: "beschwerde", icon: kind, people: people(stat.mood === "rip" ? 0.28 : 0.14), target, say: [`${goodies} für ${price}? Das ist zu teuer!`, `Am ${name} zahlt man ${price} – Wucher.`, `${price} am ${name}, da gehe ich lieber hungrig weiter.`] });
    } else if (stat.mood === "cheap") {
      add({ topic: "prices-stand", title: "Preise an den Ständen", subject: `s${stat.tile}`, category: "lob", icon: kind, people: people(0.1), target, say: [`${goodies} für nur ${price}, fair!`, `Der ${name} ist richtig günstig.`] });
    }
    if (stat.queue > 4) {
      add({ topic: "queue-stand", title: "Schlange am Stand", subject: `q${stat.tile}`, category: "beschwerde", icon: kind, people: people(0.12), target, say: [`Am ${name} stehen so viele an, das dauert ewig.`, "Lange Schlange am Stand – ein zweiter wäre gut."] });
    }
  }

  // ---- rides
  const byRide = new Map<number, RideSpot>(summary.rides.map((ride) => [ride.id, ride]));
  for (const coaster of zoo.coasters ?? []) {
    const label = coaster.name;
    const station = coaster.station;
    const target: FbTarget = { kind: "ride", tile: station, id: coaster.id, label };
    const ride = byRide.get(coaster.id);
    if (coaster.pieces.length === 0) continue;
    if (!ride) {
      add({ topic: "ride-access", title: "Weg zur Achterbahn", subject: `${coaster.id}`, category: "beschwerde", icon: "coaster", people: people(0.1), target, say: [`Zu „${label}“ führt kein Weg – wie kommt man da hin?`, `„${label}“ ist nicht erreichbar.`] });
      continue;
    }
    if (ride.state !== "open") {
      add({ topic: "ride-closed", title: "Geschlossene Bahn", subject: `${coaster.id}`, category: "wunsch", icon: "coaster", people: people(0.1), target, say: [`Wann macht „${label}“ endlich auf?`, `„${label}“ ist zu. Schade!`] });
      continue;
    }
    const stat = economy.rides.find((entry) => entry.id === coaster.id);
    if (ride.excitement >= 6) add({ topic: "ride-fun", title: "Begeisterte Fahrgäste", subject: `${coaster.id}`, category: "lob", icon: "thrilled", people: people(0.12 + Math.min(0.15, ride.excitement * 0.02)), target, say: [`„${label}“ ist der Wahnsinn!`, `„${label}“: Ich fahre gleich nochmal!`, `Beste Achterbahn, die ich je gefahren bin.`] });
    else if (ride.excitement > 0 && ride.excitement < 3) add({ topic: "ride-fun", title: "Begeisterte Fahrgäste", subject: `${coaster.id}`, category: "wunsch", icon: "coaster", people: people(0.1), target, say: [`„${label}“ ist ganz nett, aber ein bisschen langweilig.`, `Etwas mehr Nervenkitzel bei „${label}“ bitte.`] });
    if (ride.nausea >= 6) add({ topic: "ride-sick", title: "Übelkeit", subject: `${coaster.id}`, category: "beschwerde", icon: "queasy", people: people(0.1 + Math.min(0.15, (ride.nausea - 6) * 0.03)), target, say: [`Nach „${label}“ ist mir richtig schlecht.`, `„${label}“ ist viel zu wild für meinen Magen.`] });
    if (ride.intensity >= 8) add({ topic: "ride-wild", title: "Zu intensive Fahrt", subject: `${coaster.id}`, category: "beschwerde", icon: "sad", people: people(0.1), target, say: [`„${label}“ ist zu heftig, ich habe richtig Angst bekommen.`] });
    if (stat) {
      const price = `${euro(stat.price)} €`;
      if (stat.mood === "rip" || stat.mood === "pricey") add({ topic: "prices-ride", title: "Preise der Bahnen", subject: `${coaster.id}`, category: "beschwerde", icon: "pricey", people: people(stat.mood === "rip" ? 0.25 : 0.12), target, say: [`${price} für „${label}“? Zu teuer!`, `Die Fahrt kostet ${price}, das ist es nicht wert.`] });
      else if (stat.mood === "cheap") add({ topic: "prices-ride", title: "Preise der Bahnen", subject: `${coaster.id}`, category: "lob", icon: "coin", people: people(0.1), target, say: [`${price} für „${label}“, ein Schnäppchen!`] });
      if (stat.wait > 90) {
        const min = Math.max(2, Math.round(stat.wait / 60));
        add({ topic: "queue-ride", title: "Wartezeit an den Bahnen", subject: `${coaster.id}`, category: "beschwerde", icon: "queue", people: people(Math.min(0.4, 0.12 + stat.wait / 1200)), target, say: [`Über ${min} Minuten Wartezeit an „${label}“!`, `Die Schlange bei „${label}“ nimmt kein Ende.`, `${min} Minuten anstehen? Dafür braucht es eine zweite Bahn.`] });
      } else if (stat.wait <= 30 && stat.queue > 0) add({ topic: "queue-ride", title: "Wartezeit an den Bahnen", subject: `${coaster.id}`, category: "lob", icon: "queue", people: people(0.06), target, say: [`An „${label}“ ging es zum Glück zügig.`] });
    }
  }
  if ((zoo.coasters?.length ?? 0) === 0 && visitors > 20 && zoo.habitats.length >= 2) add({ topic: "ride-wish", title: "Wunsch: Achterbahn", subject: "", category: "wunsch", icon: "coaster", people: people(0.15), target: gate, say: ["Eine Achterbahn wäre toll, mit den Tieren zusammen.", "Gibt es hier auch etwas für Nervenkitzel?"] });

  // ---- entrance price
  if (economy.entry.mood === "pricey" || economy.entry.mood === "rip") add({ topic: "entry", title: "Eintrittspreis", subject: "", category: "beschwerde", icon: "ticket", people: people(economy.entry.mood === "rip" ? 0.3 : 0.15), target: gate, say: [`${euro(economy.entry.price)} € Eintritt, dafür ist es zu wenig geboten.`, "Der Eintritt ist zu teuer."] });
  else if (economy.entry.mood === "cheap") add({ topic: "entry", title: "Eintrittspreis", subject: "", category: "lob", icon: "ticket", people: people(0.12), target: gate, say: ["Der Eintritt ist wirklich günstig.", "So wenig Eintritt, da kommt man gern wieder."] });

  // ---- crowding on the paths
  if (summary.paths > 0) {
    const density = visitors / summary.paths;
    if (density > 0.9) add({ topic: "crowd", title: "Gedränge", subject: "", category: "beschwerde", icon: "people", people: people(Math.min(0.35, 0.1 + (density - 0.9) * 0.2)), target: gate, say: ["Auf den Wegen ist es rappelvoll, man kommt kaum durch.", "Viel zu eng hier, breitere Wege wären gut."] });
    else if (density > 0.6) add({ topic: "crowd", title: "Gedränge", subject: "", category: "wunsch", icon: "path", people: people(0.1), target: gate, say: ["Etwas mehr Platz auf den Wegen wäre schön.", "Breitere Wege bitte, es wird eng."] });
  }

  // ---- habitats
  for (const habitat of zoo.habitats) {
    const label = habitatLabel(zoo, habitat);
    const target: FbTarget = { kind: "habitat", tile: habitat.cell, label };
    const here = zoo.animals.filter((animal) => animal.cell === habitat.cell);
    const icon = habitat.type === "savanne" ? "giraffe" : habitat.type === "wiese" ? "goat" : habitat.type;
    if (!shown.has(habitat.cell)) {
      add({ topic: "habitat-path", title: "Wege zu den Gehegen", subject: `${habitat.cell}`, category: "wunsch", icon: "path", people: people(0.08), target, say: [`Zu „${HABITAT_INFO[habitat.type].name}“ führt kein Weg.`, "Ein Gehege hinter dem Zaun, da kommt man nicht hin."] });
      continue;
    }
    if (here.length === 0) {
      add({ topic: "habitat-empty", title: "Leere Gehege", subject: `${habitat.cell}`, category: "wunsch", icon: "paw", people: people(0.1), target, say: [`„${HABITAT_INFO[habitat.type].name}“ ist leer – wann kommen Tiere?`, "Ein leeres Gehege, schade."] });
      continue;
    }
    const mood = here.reduce((sum, animal) => sum + animal.happy, 0) / here.length;
    const sick = here.some((animal) => animal.health < 40);
    if (!habitat.fed || !habitat.watered) {
      add({ topic: "habitat-care", title: "Tierwohl", subject: `${habitat.cell}`, category: "beschwerde", icon: "sick", people: people(0.2), target, say: [!habitat.fed ? `Die Tiere in „${label}“ haben nichts zu fressen!` : `Die Tiere in „${label}“ haben kein Wasser.`, "Die armen Tiere, da muss jemand nachfüllen!"] });
    } else if (sick) {
      add({ topic: "habitat-care", title: "Tierwohl", subject: `${habitat.cell}`, category: "beschwerde", icon: "sick", people: people(0.15), target, say: [`In „${label}“ ist ein Tier krank, der Tierarzt soll kommen.`] });
    } else if (spaceUsed(zoo, habitat.cell) > HABITAT_SPACE) {
      add({ topic: "habitat-space", title: "Zu enge Gehege", subject: `${habitat.cell}`, category: "beschwerde", icon: "sad", people: people(0.15), target, say: [`In „${label}“ ist es viel zu eng für die Tiere.`] });
    } else if (mood >= 70) {
      add({ topic: "habitat-happy", title: "Glückliche Tiere", subject: `${habitat.cell}`, category: "lob", icon: icon, people: people(0.1 + Math.min(0.15, here.length * 0.02)), target, say: [`In „${label}“ sind die Tiere richtig zufrieden!`, "Die Tiere sehen so glücklich aus.", `„${label}“ ist mein Lieblingsplatz hier.`] });
    } else if (mood < 45) {
      add({ topic: "habitat-happy", title: "Glückliche Tiere", subject: `${habitat.cell}`, category: "beschwerde", icon: "sad", people: people(0.12), target, say: [`Die Tiere in „${label}“ wirken traurig.`, "Die Tiere haben kaum Spielzeug und Schutz."] });
    }
  }
  const species = new Set(zoo.animals.filter((animal) => shown.has(animal.cell)).map((animal) => animal.species)).size;
  if (species >= 4) add({ topic: "variety", title: "Artenvielfalt", subject: "", category: "lob", icon: "giraffe", people: people(0.1), target: gate, say: [`${species} verschiedene Tierarten, so viel Abwechslung!`, "Hier gibt es richtig viele Tiere zu sehen."] });
  else if (species > 0 && species <= 2 && visitors > 15) add({ topic: "variety", title: "Artenvielfalt", subject: "", category: "wunsch", icon: "paw", people: people(0.1), target: gate, say: ["Ich würde gern mehr verschiedene Tiere sehen.", "Noch ein paar andere Tierarten wären toll."] });
  if (zoo.satisfaction >= 75) add({ topic: "overall", title: "Rundum zufrieden", subject: "", category: "lob", icon: "happy", people: people(0.2), target: null, say: ["Ein wunderbarer Tag im Park!", "Wir kommen bestimmt wieder.", "Alles passt, tolles Ausflugsziel."] });
  else if (zoo.satisfaction < 40) add({ topic: "overall", title: "Rundum zufrieden", subject: "", category: "beschwerde", icon: "sad", people: people(0.25), target: null, say: ["Ehrlich gesagt hatte ich mir mehr erhofft.", "Hier läuft einiges schief."] });

  // ---- comments: strongest findings first; every finding says up to three different things
  const taken = new Set<string>();
  const comments: FbComment[] = [];
  const order = [...found].sort((a, b) => b.people - a.people || (a.topic + a.subject < b.topic + b.subject ? -1 : 1));
  for (const finding of order) {
    const slots = Math.min(finding.say.length, finding.people >= 6 ? 3 : finding.people >= 3 ? 2 : 1);
    const start = hash(finding.topic + finding.subject) % finding.say.length;
    for (let k = 0; k < slots; k += 1) {
      const id = `${finding.topic}:${finding.subject}:${k}`;
      comments.push({ id, category: finding.category, topic: finding.topic, name: visitorName(id, taken), icon: finding.icon, text: finding.say[(start + k) % finding.say.length], target: finding.target });
    }
  }

  // ---- top topics: people per topic, the biggest finding gives the target
  const grouped = new Map<string, { sum: number; best: Finding }>();
  for (const finding of found) {
    const key = `${finding.topic}:${finding.category}`;
    const entry = grouped.get(key);
    if (!entry) grouped.set(key, { sum: finding.people, best: finding });
    else {
      entry.sum += finding.people;
      if (finding.people > entry.best.people) entry.best = finding;
    }
  }
  const topics: FbTopic[] = [...grouped.values()]
    .map(({ sum, best }) => ({ topic: best.topic, title: best.title, category: best.category, icon: best.icon, count: sum, target: best.target }))
    .sort((a, b) => b.count - a.count || (a.topic < b.topic ? -1 : 1));

  const counts: Record<FbCategory, number> = { lob: 0, beschwerde: 0, wunsch: 0 };
  for (const finding of found) counts[finding.category] += finding.people;
  return { visitors, comments: comments.slice(0, 48), topics, counts };
}

/** 0.194: one aggregated guest thought for the park overview (RCT3 "guest thoughts" list). */
export interface GuestThoughtLine {
  topic: string;
  category: FbCategory;
  icon: string;
  /** A guest sentence, e.g. "Ich habe Hunger, aber nirgends gibt es etwas zu essen." */
  text: string;
  /** Visitors who share this thought. */
  count: number;
  target: FbTarget | null;
}

/** Top guest thoughts, strongest first: the board's topics with a matching guest sentence. */
export function guestThoughtLines(report: FbReport, limit = 6): GuestThoughtLine[] {
  return report.topics.slice(0, limit).map((topic) => {
    const said = report.comments.find((entry) => entry.topic === topic.topic && entry.category === topic.category);
    return { topic: topic.topic, category: topic.category, icon: topic.icon, text: said?.text ?? topic.title, count: topic.count, target: topic.target };
  });
}

/** Label for the deliberate “show me this place” button in a comment’s detail. */
export function fbGoLabel(target: FbTarget): string {
  if (target.kind === "habitat") return "Gehege zeigen";
  if (target.kind === "ride") return "Bahn zeigen";
  if (target.kind === "stand") return "Stand zeigen";
  return "Zum Ort";
}

export type FbPick =
  | { open: "comment"; id: string }
  | { open: "topic"; topic: string; category: FbCategory };

export interface FbDetail {
  pick: FbPick;
  category: FbCategory;
  title: string;
  /** Visitor name for a single comment; omitted for a topic. */
  name: string | null;
  text: string;
  /** Visitors who voiced this topic (from the report). */
  count: number | null;
  target: FbTarget | null;
  /** Place name from the target, or null if there is no location. */
  place: string | null;
  /** Short facts taken from the current park state (never invented flavor). */
  facts: string[];
}

/** Detail for a selected comment or top topic, or null if that entry is gone. */
export function feedbackDetail(zoo: ZooState, pick: FbPick): FbDetail | null {
  const report = parkFeedback(zoo);
  if (!report) return null;
  if (pick.open === "comment") {
    const comment = report.comments.find((entry) => entry.id === pick.id);
    if (!comment) return null;
    const topic = report.topics.find((entry) => entry.topic === comment.topic && entry.category === comment.category);
    return {
      pick,
      category: comment.category,
      title: topic?.title ?? comment.topic,
      name: comment.name,
      text: comment.text,
      count: topic?.count ?? null,
      target: comment.target,
      place: comment.target?.label ?? null,
      facts: detailFacts(zoo, comment.topic, comment.target),
    };
  }
  const topic = report.topics.find((entry) => entry.topic === pick.topic && entry.category === pick.category);
  if (!topic) return null;
  const voices = report.comments.filter((entry) => entry.topic === topic.topic && entry.category === topic.category);
  return {
    pick,
    category: topic.category,
    title: topic.title,
    name: null,
    text: voices[0]?.text ?? topic.title,
    count: topic.count,
    target: topic.target,
    place: topic.target?.label ?? null,
    facts: detailFacts(zoo, topic.topic, topic.target),
  };
}

function detailFacts(zoo: ZooState, topic: string, target: FbTarget | null): string[] {
  const report = parkReport(zoo);
  const facts: string[] = [];
  if (!report) return facts;
  const { summary, economy } = report;
  const reachable = (kind: ParkObject) => summary.spots[kind]?.length ?? 0;
  if (topic === "toilets") {
    facts.push(`${summary.counts.toilet} Toilette${summary.counts.toilet === 1 ? "" : "n"} im Park`);
    facts.push(`${reachable("toilet")} über Wege erreichbar`);
    facts.push(`${zoo.visitors} Besucher`);
  } else if (topic === "benches") {
    const benches = reachable("bench");
    facts.push(`${benches} ${benches === 1 ? "Bank" : "Bänke"} über Wege erreichbar`);
  } else if (topic === "bins") facts.push(`${reachable("bin")} Mülleimer über Wege erreichbar`);
  else if (topic === "litter") {
    const dirty = litterShare(litterTotal(zoo), summary.paths);
    facts.push(`${Math.round(dirty * 100)} % der Wege mit Müll`);
    facts.push(`${zoo.janitors ?? 0} Hausmeister`);
  } else if (topic === "entry") facts.push(`Eintritt: ${economy.entry.price} €`);
  else if (topic === "variety") {
    const species = new Set(zoo.animals.map((animal) => animal.species)).size;
    facts.push(`${species} Tierarten`);
    facts.push(`${zoo.visitors} Besucher`);
  } else if (topic === "overall") facts.push(`Zufriedenheit: ${zoo.satisfaction} %`);
  else if (topic === "crowd") facts.push(`${zoo.visitors} Besucher`);
  else if (topic.startsWith("habitat") && target) {
    const habitat = zoo.habitats.find((entry) => entry.cell === target.tile);
    if (habitat) {
      const here = zoo.animals.filter((animal) => animal.cell === habitat.cell);
      facts.push(`${here.length} Tier${here.length === 1 ? "" : "e"} im Gehege`);
      facts.push(habitat.fed ? "Gefüttert" : "Kein Futter");
      facts.push(habitat.watered ? "Getränkt" : "Kein Wasser");
    }
  } else if (topic.startsWith("prices-stand") && target) {
    const stand = economy.stands.find((entry) => entry.tile === target.tile);
    if (stand) facts.push(`Preis: ${stand.price} €`);
  } else if (target?.kind === "ride" && target.id !== undefined) {
    const fare = economy.rides.find((entry) => entry.id === target.id);
    if (fare) facts.push(`Fahrpreis: ${fare.price} €`);
    if (fare && fare.wait > 0) facts.push(`Wartezeit: ${Math.max(1, Math.round(fare.wait / 60))} Minuten`);
    const rating = summary.rides.find((entry) => entry.id === target.id);
    if (rating && rating.excitement > 0) facts.push(`Begeisterung: ${rating.excitement}`);
  }
  return facts;
}
