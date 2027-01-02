/** The search behind the magnifier: what can be found in the city and the game, and how well it fits the typed words. No drawing here. */
import {
  BUILDINGS, POWER_BIT, SERVICES, ServiceKind, WATER_BIT, Zone, cellCoords, cellToWorld, houseReport, liftOfSummit,
  type BuildingId, type CityState,
} from "../../../shared/src/index.ts";
import type { BuildCategory, BuildItem } from "../ui/buildMenu.ts";
import { HELP } from "./helpTopics.ts";

export type HitKind = "place" | "build" | "person" | "action" | "help";

export const HIT_KINDS: readonly { id: HitKind; label: string }[] = [
  { id: "place", label: "Gebaut" },
  { id: "build", label: "Bauen" },
  { id: "person", label: "Leute" },
  { id: "action", label: "Loslegen" },
  { id: "help", label: "Erklärungen" },
];

/** What a tap on the hit does, said on the hit itself. */
export const DOES: Record<HitKind, string> = { place: "Hinfliegen", person: "Hinfliegen", build: "Bauen", action: "Loslegen", help: "Erklärung" };

export interface SearchHit {
  id: string;
  kind: HitKind;
  title: string;
  note: string;
  /** Picture in karten/, else a letter or sign stands there. */
  image?: string;
  /** Other words that also mean this. */
  also?: string;
  /** Map field to fly to. */
  cell?: number;
  /** Tool for "Bauen". */
  tool?: string;
  /** Named place. */
  spot?: number;
  /** Friend in the same room. */
  mate?: string;
  /** Something is wrong there, or it is still locked. */
  warn?: string;
  /** Metres from the middle of the picture. */
  far?: number;
  /** One sentence on what it is good for. */
  about?: string;
  /** Longer text that folds out. */
  text?: string;
  /** Another word than DOES for what the tap does. */
  does?: string;
  /** Prepared words. */
  words?: string[];
}

/** Lower case, no accents: "Müllhäuschen" is found with "muell", "mull" and "Müll". */
export function plain(text: string): string {
  return text.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

const bare = (text: string): string => text.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const split = (text: string): string[] => text.split(/[^a-z0-9]+/).filter(Boolean);

function wordsOf(text: string): string[] {
  return [...new Set([...split(plain(text)), ...split(bare(text))])];
}

/** One letter wrong, missing, too many or swapped. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  let ea = a.length;
  let eb = b.length;
  while (ea > i && eb > i && a[ea - 1] === b[eb - 1]) { ea -= 1; eb -= 1; }
  const da = ea - i;
  const db = eb - i;
  return (da <= 1 && db <= 1) || (da === 2 && db === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]);
}

function wordScore(want: string, words: readonly string[]): number {
  let best = 0;
  for (const word of words) {
    if (word === want) return 100;
    if (word.startsWith(want)) best = Math.max(best, 80 - Math.min(20, word.length - want.length));
    else if (want.length > 1 && word.includes(want)) best = Math.max(best, 45);
    else if (want.length > 3 && best < 25 && (nearly(want, word.slice(0, want.length)) || nearly(want, word.slice(0, want.length + 1)))) best = 25;
  }
  return best;
}

const LEAN: Record<HitKind, number> = { place: 14, action: 10, build: 8, person: 4, help: 0 };

/** 0 = does not fit. Every typed word has to be found. */
export function fits(hit: SearchHit, wanted: readonly string[]): number {
  const title = hit.words ?? (hit.words = wordsOf(hit.title));
  const rest = extra(hit);
  let sum = 0;
  for (const [i, want] of wanted.entries()) {
    const inTitle = wordScore(want, title);
    const score = Math.max(inTitle + (inTitle > 50 && i === 0 && title[0]!.startsWith(want) ? 12 : 0), wordScore(want, rest) * 0.72);
    if (score === 0) return 0;
    sum += score;
  }
  return sum / wanted.length + LEAN[hit.kind];
}

const extras = new WeakMap<SearchHit, string[]>();
function extra(hit: SearchHit): string[] {
  let words = extras.get(hit);
  if (!words) extras.set(hit, words = wordsOf(`${hit.also ?? ""} ${hit.warn ?? ""}`));
  return words;
}

export interface Found {
  hits: SearchHit[];
  /** How many fit, for each kind. */
  count: Record<HitKind, number>;
}

const FILLERS = new Set("wie wo was wer wann warum wieso weshalb kann kannst koennen konnen man ich du wir mein meine meinen dein deine der die das den dem des ein eine einen einem einer ist sind gibt es im in am an auf zu zum zur und oder mit fuer fur bitte geht gehts mache machen macht finde finden komme komm hier ins nach von neuen neue neues neuer will moechte mochte".split(" "));

/** All of one kind by name, for leafing through. */
export const browse = (all: readonly SearchHit[], kind: HitKind): SearchHit[] => all.filter((hit) => hit.kind === kind).sort((a, b) => a.title.localeCompare(b.title, "de"));

/** Best first, near before far. */
export function search(all: readonly SearchHit[], query: string, only: HitKind | null, most = 60): Found {
  const count: Record<HitKind, number> = { place: 0, build: 0, person: 0, action: 0, help: 0 };
  const typed = split(plain(query));
  // "Wie kann ich angeln?" means "angeln"
  const meant = typed.filter((word) => !FILLERS.has(word));
  const wanted = meant.length > 0 ? meant : typed;
  const scored: { hit: SearchHit; score: number }[] = [];
  const look = (words: readonly string[]): void => {
    for (const hit of all) {
      const score = fits(hit, words);
      if (score === 0) continue;
      count[hit.kind] += 1;
      if (!only || hit.kind === only) scored.push({ hit, score });
    }
  };
  if (wanted.length > 0) look(wanted);
  // Nothing has all the words: rather what fits the longest one than an empty list
  if (wanted.length > 1 && Object.values(count).every((n) => n === 0)) {
    for (const word of [...wanted].sort((a, b) => b.length - a.length)) {
      if (word.length > 2) look([word]);
      if (Object.values(count).some((n) => n > 0)) break;
    }
  }
  scored.sort((a, b) => Math.round(b.score / 6) - Math.round(a.score / 6) || (a.hit.far ?? 0) - (b.hit.far ?? 0) || b.score - a.score || a.hit.title.localeCompare(b.hit.title, "de"));
  if (only) return { hits: scored.slice(0, most).map((s) => s.hit), count };
  // Five hundred houses must not push everything else out of the list
  const room: Record<HitKind, number> = { place: 30, build: 10, person: 14, action: 10, help: 8 };
  return { hits: scored.filter((s) => (room[s.hit.kind] -= 1) >= 0).slice(0, most).map((s) => s.hit), count };
}

/** The word that is being typed, finished: "rath" gives "Rathaus". */
export function completion(query: string, hits: readonly SearchHit[]): string {
  const typed = query.trimStart();
  if (typed.length < 2 || typed.endsWith(" ")) return "";
  const low = typed.toLowerCase();
  const hit = hits.find((h) => h.title.toLowerCase().startsWith(low));
  return hit ? hit.title.slice(typed.length) : "";
}

const COMPASS = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"];
const HIDDEN = new Set<number>([ServiceKind.None, ServiceKind.Lamp, ServiceKind.TierparkPart, ServiceKind.AirportPart, ServiceKind.SkateparkPart, ServiceKind.SeaworldPart]);
/** Buildings that do little without power and water. */
const WIRED = new Set<number>([ServiceKind.School, ServiceKind.University, ServiceKind.Clinic, ServiceKind.Police, ServiceKind.Fire, ServiceKind.Airport, ServiceKind.Harbor, ServiceKind.Tourism, ServiceKind.Supermarket, ServiceKind.GasStation, ServiceKind.CityHall]);

const BY_ZONE = (() => {
  const out = new Map<number, BuildingId[]>();
  for (const info of Object.values(BUILDINGS)) out.set(info.zone, [...(out.get(info.zone) ?? []), info.id].sort((a, b) => BUILDINGS[a].level - BUILDINGS[b].level));
  return out;
})();

function buildingOf(zone: number, level: number): BuildingId | null {
  const list = BY_ZONE.get(zone);
  return list ? list[Math.min(list.length - 1, Math.floor((level - 1) / 2))]! : null;
}

const SAME: Partial<Record<BuildingId, string>> = {
  cottage: "Haus Wohnhaus Einfamilienhaus wohnen", apartments: "Haus Wohnhaus Wohnung wohnen", tower: "Haus Wohnhaus wohnen Wolkenkratzer",
  shop: "Geschäft einkaufen", office: "Büro", mall: "Einkaufszentrum Shopping einkaufen", workshop: "Industrie", factory: "Industrie", plant: "Industrie Fabrik", farm: "Farm Landwirtschaft Essen", mine: "Mine Erz Stahl Stollen", lumber: "Holz Sägewerk Wald",
};
const SAME_SERVICE: Record<number, string> = {
  [ServiceKind.Power]: "Strom Energie Elektrizität Kraftwerk", [ServiceKind.WindTurbine]: "Strom Energie Windkraft Windmühle", [ServiceKind.SolarPark]: "Strom Energie Sonne Photovoltaik", [ServiceKind.WavePlant]: "Strom Energie Meer", [ServiceKind.HydroPlant]: "Strom Energie Staudamm Fluss", [ServiceKind.CoalPlant]: "Strom Energie Kohle", [ServiceKind.Battery]: "Strom Energie Akku Speicher", [ServiceKind.Water]: "Wasser Pumpe", [ServiceKind.Clinic]: "Krankenhaus Arzt Spital", [ServiceKind.CityHall]: "Bürgermeister Stadthalle", [ServiceKind.Harbor]: "Boot Schiff Handel Meer", [ServiceKind.Airport]: "Flugzeug fliegen Handel",
  [ServiceKind.Tierpark]: "Freizeitpark Vergnügungspark Achterbahn Zoo Tiere", [ServiceKind.Seaworld]: "Aquarium Fische Sea World", [ServiceKind.TackleShop]: "Angelladen Angelgeschäft Köder Fische Angeln", [ServiceKind.HuntingStand]: "Hochsitz Jagen Wald Ausguck Pirsch", [ServiceKind.Butcher]: "Metzgerei Fleisch Wild Nahrung Essen Jagd", [ServiceKind.Dike]: "Deich Schutzwall Hochwasser Flut Sturm Küste", [ServiceKind.LightningRod]: "Blitzableiter Blitz Sturm Gewitter Schutz", [ServiceKind.Skatepark]: "Skateboard Halfpipe Rampe", [ServiceKind.SkiLift]: "Lift Ski Snowboard Piste Gondel", [ServiceKind.SkiLodge]: "Skihütte Bar", [ServiceKind.SkiRental]: "Skiverleih Snowboard", [ServiceKind.Tower]: "Turm", [ServiceKind.Fire]: "Brand Löschen", [ServiceKind.Police]: "Wache Kriminalität", [ServiceKind.GasStation]: "Benzin Sprit", [ServiceKind.Supermarket]: "Essen einkaufen", [ServiceKind.Logistics]: "LKW Laster Lieferung", [ServiceKind.Construction]: "Bauarbeiter Ausbau",
};

/** Every building that stands, each on its own, with distance and trouble. */
export function placeHits(city: CityState, tools: ReadonlyMap<number, string>, from: { x: number; z: number }): SearchHit[] {
  const out: SearchHit[] = [];
  for (let i = 0; i < city.levels.length; i += 1) {
    const kind = city.services[i] ?? 0;
    const level = city.levels[i] ?? 0;
    let title = "";
    let image: string | undefined;
    let also = "";
    let wired = false;
    if (!HIDDEN.has(kind)) {
      const info = SERVICES[kind];
      if (!info) continue;
      title = info.name;
      if (kind === ServiceKind.SkiLift) {
        const own = city.progress?.skiLifts?.[i]?.name;
        if (own) { also = info.name; title = own; }
      }
      image = tools.get(kind);
      also += ` ${SAME_SERVICE[kind] ?? ""}`;
      wired = WIRED.has(kind);
    } else if (kind === ServiceKind.None && level > 0) {
      const id = buildingOf(city.zones[i] ?? 0, level);
      if (!id) continue;
      title = BUILDINGS[id].name;
      image = id;
      also = SAME[id] ?? "";
      wired = city.zones[i] !== Zone.Lumber && city.zones[i] !== Zone.Farm;
    } else continue;
    if (liftOfSummit(city, i) >= 0) continue;
    const c = cellCoords(city, i);
    const w = cellToWorld(city, c.x, c.y);
    const far = Math.hypot(w.x - from.x, w.z - from.z);
    const dir = COMPASS[Math.round((Math.atan2(w.x, -w.z) / (Math.PI * 2)) * 8 + 8) % 8]!;
    const use = city.utility[i] ?? 0;
    const lacks = wired ? [use & POWER_BIT ? "" : "Strom", use & WATER_BIT ? "" : "Wasser"].filter(Boolean) : [];
    out.push({
      id: `p${i}`, kind: "place", title, image, also, cell: i, far,
      note: `${far < 15 ? "Hier" : `${Math.round(far / 10) * 10} m weg`}, im ${dir}`,
      ...(lacks.length > 0 ? { warn: `Ohne ${lacks.join(" und ")}` } : {}),
    });
  }
  return out;
}

/** Other words for what the build menu calls differently. */
const SAME_TOOL: Record<string, string> = {
  ...Object.fromEntries(([["clinic", ServiceKind.Clinic], ["police", ServiceKind.Police], ["fire", ServiceKind.Fire], ["cityhall", ServiceKind.CityHall], ["harbor", ServiceKind.Harbor], ["airport", ServiceKind.Airport], ["tierpark", ServiceKind.Tierpark], ["seaworld", ServiceKind.Seaworld], ["tackle_shop", ServiceKind.TackleShop], ["hunting_stand", ServiceKind.HuntingStand], ["dike", ServiceKind.Dike], ["lightning_rod", ServiceKind.LightningRod], ["skatepark", ServiceKind.Skatepark], ["ski_lodge", ServiceKind.SkiLodge], ["ski_rental", ServiceKind.SkiRental], ["construction", ServiceKind.Construction]] as const).map(([tool, kind]) => [tool, SAME_SERVICE[kind]!])),
  ski_lift: "Skilift Sessellift Schlepplift Gondel Seilbahn Lift Piste", fp_kicker: "Schanze Sprungschanze Rampe Snowboard", fp_rail: "Geländer Snowboard", fp_box: "Snowboard Box", fp_pipe: "Snowboard", tf_raise: "Berg Hügel Gelände aufschütten graben", snow_cannon: "Kunstschnee",
};

export function buildHits(menu: readonly BuildCategory[], lock: (item: BuildItem) => string | null): SearchHit[] {
  const euro = new Intl.NumberFormat("de-DE");
  const seen = new Set<string>();
  return menu.flatMap((category) => category.items.filter((item) => !seen.has(item.tool) && seen.add(item.tool)).map((item): SearchHit => {
    const closed = lock(item);
    return {
      id: `b${item.tool}`, kind: "build", title: `${item.name} bauen`, image: item.tool, tool: item.tool,
      also: `${item.label} ${item.group ?? ""} ${category.label} ${SAME[item.tool as BuildingId] ?? ""} ${SAME_TOOL[item.tool] ?? ""}`,
      about: item.blurb,
      note: closed ? "" : `${item.cost > 0 ? `${euro.format(item.cost)} €${item.per ? ` ${item.per}` : ""}` : "Kostenlos"}${item.woodCost ? `, ${item.woodCost} Holz` : ""}`,
      ...(closed ? { warn: closed } : {}),
    };
  }));
}

/** Everybody who lives here. Reads all homes, so only once per opened search. */
export function personHits(city: CityState, from: { x: number; z: number }): SearchHit[] {
  const out: SearchHit[] = [];
  for (let i = 0; i < city.levels.length; i += 1) {
    if (city.zones[i] !== Zone.Residential || !(city.levels[i]! > 0)) continue;
    const c = cellCoords(city, i);
    const w = cellToWorld(city, c.x, c.y);
    const far = Math.hypot(w.x - from.x, w.z - from.z);
    for (const family of houseReport(city, i)) {
      out.push({ id: `f${i}-${family.surname}`, kind: "person", title: `Familie ${family.surname}`, cell: i, far, note: family.members.map((m) => m.name.split(" ")[0]).join(", ") });
      for (const m of family.members) out.push({ id: `r${i}-${m.name}`, kind: "person", title: m.name, cell: i, far, note: m.child ? "Kind, wohnt hier" : m.unemployed ? "Sucht Arbeit, wohnt hier" : "Wohnt hier" });
    }
  }
  return out;
}

/** On touch screens without the sentences about keys. */
export const helpHits = (touch = false): SearchHit[] => HELP.map((topic, i) => ({ id: `h${i}`, kind: "help", title: topic.title, also: topic.also, note: "", text: touch ? topic.text.replace(/ ?Am PC [^.]*\./g, "") : topic.text }));
