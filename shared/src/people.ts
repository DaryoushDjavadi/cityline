import { coalDirt } from "./power.ts";
import { homeCells } from "./cells.ts";
import { moodBonus } from "./progress.ts";
import { climateAt, isCommuting, isNightShift, isOnDuty, lifeActivity } from "./climate.ts";
import { houseUpgradeMoodBonus, houseUpgradesAt, type HouseUpgradeId } from "./construction.ts";
import { serviceInfo } from "./catalog.ts";
import { ROAD_FLAG, cellCoords, cellIndex, inBounds } from "./grid.ts";
import { isBeach, waterDir } from "./terrain.ts";
import { hubJobs, isHub, logisticsPartner } from "./trade.ts";
import { bindTourismPeople } from "./tourism.ts";
import { RAIL_HAPPY_BONUS, railRelief } from "./monorail.ts";
import { collectRetailCells, retailMoodDelta } from "./politics.ts";
import { POST_SLOTS, POWER_BIT, ServiceKind, WATER_BIT, Zone, type CityState } from "./types.ts";

export const BEACH_HAPPINESS_RADIUS = 5;
export const HAPPY_SMILE = 0.78;

const FIRST = ["Mara", "Jonas", "Lea", "Emil", "Nora", "Theo", "Mila", "Anton", "Frieda", "Luis", "Ida", "Mats", "Aylin", "Bruno", "Carla", "David", "Elif", "Fabian", "Hanna", "Ibrahim", "Jana", "Karim", "Katrin", "Lukas", "Malik", "Merle", "Milan", "Nadja", "Oskar", "Petra", "Ravi", "Rosa", "Samira", "Selma", "Stefan", "Svenja", "Tarek", "Tobias", "Ulla", "Viktor", "Wanda", "Yasmin", "Yusuf", "Zoe"];
const CHILD = ["Mia", "Leo", "Emma", "Finn", "Lina", "Paul", "Greta", "Nils", "Ada", "Ben", "Can", "Ella", "Fiete", "Hugo", "Juna", "Kian", "Lotte", "Mina", "Noah", "Pia", "Romy", "Sami", "Till", "Zeynep"];
const LAST = ["Berger", "Kranz", "Holm", "Adler", "Voss", "Seidel", "Hartmann", "Baum", "Lindner", "Oswald", "Aydin", "Brandt", "Demir", "Dietz", "Ebert", "Falk", "Graf", "Haas", "Jansen", "Kaya", "Keller", "Kowalski", "Lorenz", "Moser", "Nowak", "Otto", "Petersen", "Quandt", "Reuter", "Roth", "Sahin", "Schuster", "Sommer", "Thiel", "Ulrich", "Vogt", "Weiss", "Winkler", "Yilmaz", "Ziegler"];
const CAR_NAMES = ["Kombi", "Kleinwagen", "Limousine", "Transporter"] as const;
const CAR_KINDS = ["wagon", "hatch", "sedan", "van"] as const;
export type StreetCarKind = (typeof CAR_KINDS)[number];
const CAR_COLORS: { name: string; value: number }[] = [
  { name: "weißer", value: 0xf4f1ea },
  { name: "roter", value: 0xc44732 },
  { name: "blauer", value: 0x2f5f86 },
  { name: "gelber", value: 0xe2b33a },
  { name: "grüner", value: 0x2c6b49 },
];
const JOBS = [
  ["Lagerhilfe", "Bandarbeit", "Hofarbeit"],
  ["Verkauf", "Sachbearbeitung", "Werkstatt"],
  ["Planung", "Leitung", "Forschung"],
];

export interface Resident {
  name: string;
  child: boolean;
  education: number;
  educationLabel: string;
  job: string;
  slot: number;
  unemployed: boolean;
}

export interface Adult {
  home: number;
  slot: number;
  name: string;
  education: number;
  educationLabel: string;
  workplace: number | null;
}

export interface Household {
  surname: string;
  home: number;
  members: Resident[];
  cars: { label: string; driver: string; kind: StreetCarKind }[];
}

export interface StreetCar {
  id: string;
  home: number;
  surname: string;
  driver: string;
  members: string;
  label: string;
  color: number;
  kind: StreetCarKind;
  /** Festes Fahrzeugmodell aus dem Fuhrpark (Dienst-, Liefer- und Baustellenfahrzeuge). */
  model?: string;
}

export type ResidentActivityKind =
  | "commute"
  | "work"
  | "errands"
  | "stroll"
  | "chat"
  | "grill"
  | "garden"
  | "patio"
  | "pool_swim"
  | "pool_lounge"
  | "pavilion"
  | "greenhouse"
  | "evening_walk"
  | "sleep";

export interface ResidentRoutine {
  kind: ResidentActivityKind;
  label: string;
  location: "home" | "yard" | "street" | "work";
}

export interface StreetPedestrian {
  id: string;
  home: number;
  name: string;
  child: boolean;
  color: number;
  happy: boolean;
  activity: ResidentActivityKind;
  activityLabel: string;
  /** Where they are heading. */
  purpose?: PedPurpose;
  /** Workplace cell for commuters on the way to work. */
  workplace?: number;
  /** Id of the family member they walk with. */
  with?: string;
}

export type BeachPose = "idle" | "sit" | "lie" | "swim";

export interface BeachVisitor {
  id: string;
  home: number;
  name: string;
  child: boolean;
  color: number;
  cell: number;
  ox: number;
  oz: number;
  pose: BeachPose;
  happy: boolean;
  /** Unit vector along the waterline (for strolling and swimming to and fro). */
  sx: number;
  sz: number;
  /** Stable roll that decides who stays when the beach is full. */
  roll: number;
}

/**
 * 0.167: Realistic daily rhythm along the in-game clock:
 * - 06:30–10:00: waking up, commuting to work / school / errands
 * - 10:00–16:30: working, shopping, strolling, chatting with neighbors
 * - 16:30–21:30: backyard grilling, gardening, patio chats & evening walks
 * - 22:00–06:30: returning home & sleeping
 */
export function residentRoutine(
  home: number,
  slot: number,
  child: boolean,
  workplace: number | null,
  climate: ReturnType<typeof climateAt>,
  upgrades?: readonly HouseUpgradeId[],
): ResidentRoutine {
  const h = climate.hour;
  const seed = hash(home * 73 + (slot + 5) * 31 + Math.floor(climate.tick / 60));
  const rainy = climate.weather === "rain";

  // Nighttime: 22:00 – 06:30
  if (h >= 22 || h < 6.5) {
    if (!child && workplace !== null && isOnDuty(home, slot, workplace, climate)) {
      return { kind: "work", label: "Nachtschicht bei der Arbeit", location: "work" };
    }
    return { kind: "sleep", label: "Schläft zu Hause", location: "home" };
  }

  // Morning: 06:30 – 10:00
  if (h < 10) {
    if (child) {
      return h < 8.4
        ? { kind: "commute", label: "Auf dem Weg zur Schule", location: "street" }
        : { kind: "work", label: "In der Schule", location: "work" };
    }
    if (workplace !== null) {
      return h < 8.8
        ? { kind: "commute", label: "Auf dem Weg zur Arbeit", location: "street" }
        : { kind: "work", label: "Bei der Arbeit", location: "work" };
    }
    return seed % 2 === 0
      ? { kind: "errands", label: "Erledigt Besorgungen", location: "street" }
      : { kind: "stroll", label: "Morgenspaziergang", location: "street" };
  }

  // Daytime: 10:00 – 16:30
  if (h < 16.5) {
    if (child) {
      if (h < 13.5) return { kind: "work", label: "In der Schule", location: "work" };
      return seed % 2 === 0
        ? { kind: "stroll", label: "Spielt im Viertel", location: "street" }
        : { kind: "patio", label: "Spielt im Hintergarten", location: "yard" };
    }
    if (workplace !== null && isOnDuty(home, slot, workplace, climate)) {
      return { kind: "work", label: "Bei der Arbeit", location: "work" };
    }
    const roll = seed % 4;
    if (roll === 0) return { kind: "errands", label: "Beim Einkaufen", location: "street" };
    if (roll === 1) return { kind: "chat", label: "Plaudert mit Nachbarn", location: "street" };
    if (roll === 2 && !rainy) return { kind: "garden", label: "Pflegt das Hochbeet", location: "yard" };
    return { kind: "stroll", label: "Spaziert an der Promenade", location: "street" };
  }

  // Afternoon & Evening: 16:30 – 22:00
  if (h < 21.6) {
    if (rainy) {
      return seed % 3 === 0
        ? { kind: "errands", label: "Auf dem Heimweg", location: "street" }
        : { kind: "patio", label: "Entspannt zu Hause", location: "home" };
    }
    const hasPool = !!upgrades?.includes("pool");
    const hasPavilion = !!upgrades?.includes("pavilion");
    const hasGreenhouse = !!upgrades?.includes("greenhouse");
    const hasGarden = !!upgrades?.includes("garden");
    const yardRoll = seed % 10;
    if (hasPool && yardRoll < 2) return { kind: "pool_swim", label: "Schwimmt im Pool", location: "yard" };
    if (hasPool && yardRoll === 2) return { kind: "pool_lounge", label: "Entspannt auf der Sonnenliege", location: "yard" };
    if (hasPavilion && yardRoll === 3) return { kind: "pavilion", label: "Sitzt im Pavillon", location: "yard" };
    if (hasGreenhouse && yardRoll === 4) return { kind: "greenhouse", label: "Pflegt das Gewächshaus", location: "yard" };
    if (hasGarden && yardRoll < 3) return { kind: "grill", label: "Grillt im Garten", location: "yard" };
    if (hasGarden && yardRoll < 5) return { kind: "patio", label: "Sitzt mit Nachbarn am Gartentisch", location: "yard" };
    if (hasGarden && yardRoll < 7) return { kind: "garden", label: "Pflegt das Hochbeet", location: "yard" };
    if (yardRoll < 9) return { kind: "evening_walk", label: "Abendspaziergang", location: "street" };
    return { kind: "chat", label: "Plaudert am Gartenzaun", location: "street" };
  }

  // Late evening wind-down: 21:30 – 22:00
  return seed % 3 === 0
    ? { kind: "evening_walk", label: "Auf dem Heimweg", location: "street" }
    : { kind: "sleep", label: "Macht sich bettfertig", location: "home" };
}

/** Look up a resident's current daily-rhythm activity for tooltips and inspectors. */
export function residentActivityAt(city: CityState, home: number, slot: number, child: boolean): ResidentRoutine {
  const climate = climateAt(city.tick);
  const workplace = child || slot < 0 ? null : assignedWorkplace(city, home, slot);
  return residentRoutine(home, slot, child, workplace, climate, houseUpgradesAt(city, home));
}

export function houseReport(city: CityState, home: number): Household[] {
  if (city.zones[home] !== Zone.Residential || city.levels[home] <= 0) return [];
  return families(city, home);
}

/** The cars with these ids, even when they are not on the road right now. */
export function carsById(city: CityState, ids: readonly string[]): StreetCar[] {
  const out: StreetCar[] = [];
  let duty: StreetCar[] | null = null;
  for (const id of ids) {
    const parts = /^(\d+)-(.+)-(\d+)$/.exec(id);
    if (!parts) {
      duty ??= streetCars(city, 1e6);
      const found = duty.find((car) => car.id === id);
      if (found) out.push(found);
      continue;
    }
    const home = Number(parts[1]);
    const carIndex = Number(parts[3]);
    if (home >= city.levels.length || city.zones[home] !== Zone.Residential || !(city.levels[home]! > 0)) continue;
    const family = families(city, home).find((entry) => entry.surname === parts[2]);
    const car = family?.cars[carIndex];
    if (!family || !car) continue;
    out.push({
      id,
      home,
      surname: family.surname,
      driver: car.driver,
      members: family.members.map((member) => member.name).join(", "),
      label: car.label,
      color: CAR_COLORS[hash(home * 13 + carIndex) % CAR_COLORS.length].value,
      kind: car.kind,
    });
  }
  return out;
}

export function streetCars(city: CityState, limit = 72): StreetCar[] {
  const climate = climateAt(city.tick);
  const activity = lifeActivity(climate);
  const rainy = climate.weather === "rain";
  const cap = Math.max(8, Math.round(limit * (0.22 + activity * 0.95) * (rainy ? 0.85 : 1)));
  const cars: StreetCar[] = [];
  for (const index of homeCells(city)) {
    for (const family of families(city, index)) {
      const adults = family.members.filter((member) => !member.child && member.slot >= 0);
      family.cars.forEach((car, carIndex) => {
        const shift = Math.floor((city.tick + (hash(index * 7 + family.surname.length) % OUTING_TICKS)) / OUTING_TICKS);
        if (carIndex !== shift % family.cars.length) return;
        const adult = adults[carIndex % Math.max(adults.length, 1)];
        if (adult) {
          const workplace = assignedWorkplace(city, index, adult.slot);
          if (isOnDuty(index, adult.slot, workplace, climate)) return;
        }
        // Quiet nights: only some cars leave the driveway.
        if (activity < 0.25 && outingRoll(index * 19 + carIndex, city.tick) % 3 !== 0) return;
        cars.push({
          id: `${index}-${family.surname}-${carIndex}`,
          home: index,
          surname: family.surname,
          driver: car.driver,
          members: family.members.map((member) => member.name).join(", "),
          label: car.label,
          color: CAR_COLORS[hash(index * 13 + carIndex) % CAR_COLORS.length].value,
          kind: car.kind,
        });
      });
    }
  }
  // 0.195: Utility, delivery & shuttle vehicles around active workplaces & hubs (reuses existing instanced car meshes).
  const utilityCars: StreetCar[] = [];
  for (let index = 0; index < city.levels.length; index += 1) {
    const svc = city.services[index];
    const zone = city.zones[index];
    const level = city.levels[index];
    const powered = (city.utility[index] & 1) !== 0;
    if (svc === ServiceKind.Airport || svc === ServiceKind.Harbor) {
      if (activity < 0.18 && (outingRoll(index * 23, city.tick) % 2) !== 0) continue;
      const isAirport = svc === ServiceKind.Airport;
      utilityCars.push({
        id: "util-" + String(index) + "-" + (isAirport ? "taxi" : "shuttle"),
        home: index,
        surname: isAirport ? "Flughafen-Dienst" : "Hafen-Logistik",
        driver: isAirport ? "Flughafen-Taxi" : "Hafen-Shuttle",
        members: isAirport ? "Flughafen-Transfer" : "Hafen-Zulieferung",
        label: isAirport ? "Flughafen-Taxi" : "Hafen-Shuttle",
        color: isAirport ? 0xe8b838 : 0x3b7fa8,
        kind: isAirport ? "sedan" : "van",
        model: isAirport ? "taxi" : "bus",
      });
      continue;
    }
    // Einsatzwagen, Schulbus und Baumaschinen fahren von ihren Gebäuden aus Streife bzw. Runden.
    const duty = dutyVehicle(svc, outingRoll(index * 37, city.tick));
    if (duty) {
      if (activity < 0.18 && (outingRoll(index * 41, city.tick) % 3) !== 0) continue;
      utilityCars.push({
        id: "util-" + String(index) + "-" + duty.model,
        home: index,
        surname: duty.who,
        driver: duty.label,
        members: duty.who,
        label: duty.label,
        color: 0xffffff,
        kind: "van",
        model: duty.model,
      });
      continue;
    }
    if (level <= 0 || !powered) continue;
    if (zone !== Zone.Industrial && zone !== Zone.Commercial && zone !== Zone.Mine && zone !== Zone.Lumber && zone !== Zone.Farm) continue;
    // Quiet night: only occasional commercial/industrial night deliveries.
    if (activity < 0.25) {
      if ((zone !== Zone.Commercial && zone !== Zone.Industrial) || (outingRoll(index * 29, city.tick) % 4) !== 0) continue;
    } else if (!climate.rushHour && (outingRoll(index * 31, city.tick) % 2) !== 0) {
      continue;
    }
    const spec =
      zone === Zone.Industrial ? { label: "Werk-Lieferwagen", who: "Industrie-Versand", color: 0xc98a3a, kind: "van" as const }
      : zone === Zone.Commercial ? { label: "Kurier-Transporter", who: "Stadt-Kurier", color: 0xe6e0d2, kind: "van" as const }
      : zone === Zone.Mine ? { label: "Erz-Transporter", who: "Bergbau-Fuhrpark", color: 0x6f7a86, kind: "van" as const }
      : zone === Zone.Lumber ? { label: "Holz-Transporter", who: "Forstbetrieb", color: 0x8f623c, kind: "van" as const }
      : { label: "Hof-Lieferwagen", who: "Frische-Lieferung", color: 0x5c8a4c, kind: "wagon" as const };
    utilityCars.push({
      id: "util-" + String(index) + "-" + String(zone),
      home: index,
      surname: spec.who,
      driver: spec.label,
      members: spec.who,
      label: spec.label,
      color: spec.color,
      kind: spec.kind,
      model:
        zone === Zone.Mine ? "kipper"
        : zone === Zone.Lumber || zone === Zone.Farm ? "pickup"
        : zone === Zone.Industrial ? (["liefer", "mischer", "abschlepp"] as const)[hash(index * 43) % 3]
        // One post van among the shops' own cars, otherwise the street is full of the same one
        : (["liefer", "van", "kombi", "van"] as const)[hash(index * 43) % 4],
    });
  }

  const maxUtil = Math.min(utilityCars.length, Math.max(2, Math.round(cap * 0.32)));
  const maxFamily = Math.max(0, cap - maxUtil);
  // Same rule as on the sidewalk: a stable roll decides who drives, so the traffic never swaps all at once.
  const steady = (list: StreetCar[], max: number): StreetCar[] =>
    list.length <= max ? list : keepLowest(list.map((car) => ({ car, roll: outingRoll(car.home * 3 + car.id.length, city.tick) })), max).map((entry) => entry.car);
  const pickedFamily = steady(cars, maxFamily);
  const pickedUtil = steady(utilityCars, maxUtil);
  const combined = [...pickedFamily, ...pickedUtil];
  if (combined.length <= cap) return combined;
  return combined.slice(0, cap);
}

function dutyVehicle(service: number, roll: number): { model: string; label: string; who: string } | null {
  switch (service) {
    case ServiceKind.Police: {
      const model = (["streife", "streife", "poltrans", "polsuv"] as const)[roll % 4];
      return { model, label: "Polizeistreife", who: "Polizei" };
    }
    case ServiceKind.Fire: return { model: "feuer", label: "Feuerwehr", who: "Feuerwache" };
    case ServiceKind.Clinic: return { model: "rtw", label: "Rettungswagen", who: "Klinik" };
    case ServiceKind.School: return { model: "bus", label: "Schulbus", who: "Schule" };
    case ServiceKind.Construction: {
      const model = (["kipper", "mischer", "walze", "bagger", "radlader", "kran"] as const)[roll % 6];
      return { model, label: "Baufahrzeug", who: "Baufirma" };
    }
    default: return null;
  }
}

const PED_COLORS = [0xd45a3c, 0x2f7d9a, 0x3d8a4a, 0xa85a8a, 0xe2a03a, 0x3d4a8a, 0xf2efe8];

/** Where somebody on the sidewalk is heading. */
export type PedPurpose = "work" | "school" | "shop" | "park" | "stroll" | "chat" | "home";

/** Ticks a person's "am I out right now?" roll holds (~2.5 min), staggered so the crowd never changes all at once. */
const OUTING_TICKS = 300;

/** Stable per-person roll for this outing window: does not depend on how many others are out. */
function outingRoll(key: number, tick: number, window = OUTING_TICKS): number {
  return hash(key * 131 + Math.floor((tick + (hash(key) % window)) / window) * 977);
}

/** Keep the `cap` people with the lowest roll. A newcomer elsewhere never swaps the rest of the crowd. */
function keepLowest<T extends { roll: number }>(list: T[], cap: number): T[] {
  if (list.length <= cap) return list;
  return list.map((entry, i) => ({ entry, i })).sort((p, q) => p.entry.roll - q.entry.roll || p.i - q.i).slice(0, cap).map(({ entry }) => entry);
}

/**
 * People on the sidewalk — not those currently at work (commuters walk there). Everybody has a purpose
 * (work, school, shopping, park, a chat, home); children go with a parent, some couples walk together.
 */
export function streetPedestrians(city: CityState, limit = 56): StreetPedestrian[] {
  const climate = climateAt(city.tick);
  const h = climate.hour;
  const night = climate.isNight;
  const activity = lifeActivity(climate);
  const rainy = climate.weather === "rain";
  const cap = Math.max(4, Math.round(limit * (0.18 + activity * 0.95) * (rainy ? 0.55 : 1)));
  // Collect cheaply, look at mood and details only for those who really appear
  interface Party { roll: number; make: (() => StreetPedestrian)[] }
  const parties: Party[] = [];
  for (const home of homeCells(city)) {
    families(city, home).forEach((family, familyIndex) => {
      let lead: { party: Party; id: string; purpose: PedPurpose } | null = null;
      const familyKey = home * 61 + familyIndex * 7;
      for (const [person, member] of family.members.entries()) {
        const key = home * 61 + (member.child ? 40 + member.name.length : member.slot) * 9;
        const roll = outingRoll(key, city.tick);
        const workplace = member.child || member.slot < 0 ? null : assignedWorkplace(city, home, member.slot);
        const commuting = !member.child && isCommuting(home, member.slot, workplace, climate);
        const id = `ped-${home}-${familyIndex}-${person}`;
        // A partner or child joins the family member who is already out (not on the way to work).
        const joins = lead !== null && lead.purpose !== "work" && !(member.child && (night || activity < 0.3)) && hash(outingRoll(familyKey, city.tick) + member.name.length * 5) % (member.child ? 4 : 3) !== 0;
        if (member.child) {
          if (night || activity < 0.3) continue;
          if (!joins && roll % 4 !== 0) continue;
        } else {
          if (member.slot < 0) continue;
          if (isOnDuty(home, member.slot, workplace, climate)) continue;
          // Nested thresholds: a quieter hour sends some home, it does not swap everybody.
          const share = activity > 0.7 ? 6 : night ? 3 : 4;
          if (!(joins && !commuting) && roll % 12 >= share) continue;
        }
        const routine = residentRoutine(home, member.slot, member.child, workplace, climate);
        // Residents busy sleeping stay indoors; evening backyarders appear in yards too.
        if (routine.kind === "sleep" && night) continue;
        const onStreet = routine.location === "street";
        const evening = h >= 16.5 && h < 22;
        const kind: ResidentActivityKind = onStreet ? routine.kind : evening ? "evening_walk" : "stroll";
        const purpose: PedPurpose = commuting || kind === "commute"
          ? member.child ? "school" : workplace !== null && (h < 12) !== isNightShift(home, member.slot) ? "work" : "home"
          : kind === "errands" ? "shop"
          : kind === "chat" ? "chat"
          : (roll >>> 7) % 3 === 0 ? "park" : (roll >>> 9) % 3 === 0 ? "shop" : "stroll";
        const label = joins && lead !== null
          ? PURPOSE_LABEL[lead.purpose].together
          : onStreet && kind !== "stroll" ? routine.label : PURPOSE_LABEL[purpose].alone;
        const walksWith = joins && lead !== null ? lead.id : undefined;
        const make = (): StreetPedestrian => ({
          id,
          home,
          name: member.name,
          child: member.child,
          color: PED_COLORS[hash(home * 11 + member.slot + 3) % PED_COLORS.length],
          happy: houseHappiness(city, home).score >= HAPPY_SMILE,
          activity: kind,
          activityLabel: label,
          purpose: walksWith !== undefined ? lead!.purpose : purpose,
          ...(purpose === "work" && workplace !== null ? { workplace } : {}),
          ...(walksWith !== undefined ? { with: walksWith } : {}),
        });
        if (walksWith !== undefined && lead !== null && lead.party.make.length < 4) {
          lead.party.make.push(make);
          continue;
        }
        const party: Party = { roll, make: [make] };
        parties.push(party);
        if (!member.child && lead === null) lead = { party, id, purpose };
      }
    });
  }
  const out: StreetPedestrian[] = [];
  for (const party of keepLowest(parties, cap)) {
    if (out.length + party.make.length > cap && out.length > 0) break;
    for (const make of party.make) out.push(make());
  }
  return out;
}

const PURPOSE_LABEL: Record<PedPurpose, { alone: string; together: string }> = {
  work: { alone: "Auf dem Weg zur Arbeit", together: "Auf dem Weg zur Arbeit" },
  school: { alone: "Auf dem Weg zur Schule", together: "Bringt ein Kind zur Schule" },
  shop: { alone: "Geht einkaufen", together: "Geht mit der Familie einkaufen" },
  park: { alone: "Will in den Park", together: "Geht mit der Familie in den Park" },
  stroll: { alone: "Spaziert im Viertel", together: "Spaziert zusammen im Viertel" },
  chat: { alone: "Plaudert mit Nachbarn", together: "Besucht mit der Familie Nachbarn" },
  home: { alone: "Auf dem Heimweg", together: "Zusammen auf dem Heimweg" },
};

export function scholarshipCost(level: number): number {
  return 1800 + level * 500;
}

function families(city: CityState, home: number): Household[] {
  const level = city.levels[home];
  const education = city.skills[home] & 3;
  let remaining = 2 + level * 2;
  const result: Household[] = [];
  let familyIndex = 0;
  while (remaining > 0 && familyIndex < 4) {
    const size = Math.min(remaining, 2 + (hash(home * 19 + familyIndex) % 3));
    const surname = LAST[hash(home + familyIndex * 17) % LAST.length];
    const members: Resident[] = [];
    const called: string[] = [];
    for (let person = 0; person < size; person += 1) {
      const child = person >= 2;
      const list = child ? CHILD : FIRST;
      let pick = hash(home * 31 + familyIndex * 7 + person) % list.length;
      // Nobody in the family shares a first name
      while (called.includes(list[pick]!)) pick = (pick + 1) % list.length;
      called.push(list[pick]!);
      const name = `${list[pick]} ${surname}`;
      const personEducation = child ? Math.min(1, education) : education;
      const slot = child ? -1 : adultSlot(city, home, familyIndex, person);
      const workplace = slot >= 0 ? assignedWorkplace(city, home, slot) : null;
      members.push({
        name,
        child,
        education: personEducation,
        educationLabel: child ? (personEducation > 0 ? "in der Schule" : "ohne Schulplatz") : educationLabel(personEducation),
        job: child ? "kein Beruf" : workplace === null ? "arbeitslos" : jobTitle(city, workplace, personEducation, person),
        slot,
        unemployed: !child && workplace === null,
      });
    }
    const adults = members.filter((member) => !member.child);
    const carCount = adults.length === 0 ? 0 : hash(home * 29 + familyIndex) % 4;
    const cars = Array.from({ length: carCount }, (_, carIndex) => {
      const color = CAR_COLORS[hash(home * 13 + familyIndex + carIndex) % CAR_COLORS.length];
      const modelIndex = hash(home + carIndex * 11) % CAR_NAMES.length;
      const model = CAR_NAMES[modelIndex];
      const kind = CAR_KINDS[modelIndex];
      const driver = adults[hash(home + city.tick + carIndex) % adults.length]?.name ?? adults[0].name;
      return { label: `${color.name} ${model}`, driver, kind };
    });
    result.push({ surname, home, members, cars });
    remaining -= size;
    familyIndex += 1;
  }
  return result;
}

export function jobCapacity(zone: number, level: number): number {
  if (level <= 0) return 0;
  if (zone === Zone.Commercial) return level * 3;
  if (zone === Zone.Industrial) return level * 4;
  if (zone === Zone.Farm) return 4;
  if (zone === Zone.Mine) return 6;
  if (zone === Zone.Lumber) return 6;
  return 0;
}

export function assignedWorkplace(city: CityState, home: number, slot: number): number | null {
  if (slot < 0 || slot >= POST_SLOTS) return null;
  const value = city.posts[home * POST_SLOTS + slot] ?? 0;
  if (value <= 0) return null;
  const workplace = value - 1;
  if (!isWorkplace(city, workplace)) return null;
  return workplace;
}

export function listAdults(city: CityState, home: number): Adult[] {
  return houseReport(city, home).flatMap((family) =>
    family.members.filter((member) => !member.child && member.slot >= 0).map((member) => ({
      home,
      slot: member.slot,
      name: member.name,
      education: member.education,
      educationLabel: member.educationLabel,
      workplace: assignedWorkplace(city, home, member.slot),
    })),
  );
}

export function unemployedAdults(city: CityState): Adult[] {
  const adults: Adult[] = [];
  for (const home of homeCells(city)) {
    for (const adult of listAdults(city, home)) {
      if (adult.workplace === null) adults.push(adult);
    }
  }
  return adults;
}

export function employeesAt(city: CityState, workplace: number): Adult[] {
  const staff: Adult[] = [];
  // Look the workplace up in the posts first; building every household of the city just to drop it again was slow.
  let last = -1;
  for (let entry = city.posts.indexOf(workplace + 1); entry >= 0; entry = city.posts.indexOf(workplace + 1, entry + 1)) {
    const home = Math.floor(entry / POST_SLOTS);
    if (home === last || city.zones[home] !== Zone.Residential || city.levels[home] <= 0) continue;
    last = home;
    for (const adult of listAdults(city, home)) {
      if (adult.workplace === workplace) staff.push(adult);
    }
  }
  return staff;
}

export function houseHappiness(city: CityState, home: number, retail?: ReturnType<typeof collectRetailCells>): { score: number; beach: boolean; tax: number; label: string } {
  if (city.zones[home] !== Zone.Residential || city.levels[home] <= 0) {
    return { score: 0, beach: false, tax: 0, label: "—" };
  }
  const beach = nearBeach(city, home);
  const bits = city.utility[home] & (POWER_BIT | WATER_BIT);
  const utility = bits === (POWER_BIT | WATER_BIT) ? 0.18 : bits === 0 ? 0 : 0.08;
  const park = serviceNearby(city, home, ServiceKind.Park) ? 0.12 : 0;
  const clinic = serviceNearby(city, home, ServiceKind.Clinic) ? 0.1 : 0;
  const meals = city.food > 0 ? 0.12 : 0.04;
  const rail = railRelief(city, home) ? RAIL_HAPPY_BONUS : 0;
  const upgradeMood = houseUpgradeMoodBonus(city, home);
  const retailMood = retailMoodDelta(city, home, retail);
  const score = Math.max(0, Math.min(1, 0.28 + utility + park + clinic + meals + rail + (beach ? 0.38 : 0) + upgradeMood + retailMood + moodBonus(city, home) - coalDirt(city, home)));
  const label = beach ? "Strandglück" : score >= HAPPY_SMILE ? "sehr glücklich" : score >= 0.55 ? "zufrieden" : "unzufrieden";
  return { score, beach, tax: beach ? 0.42 : 0, label };
}

export function nearBeach(city: CityState, index: number): boolean {
  const here = cellCoords(city, index);
  for (let dy = -BEACH_HAPPINESS_RADIUS; dy <= BEACH_HAPPINESS_RADIUS; dy += 1) {
    for (let dx = -BEACH_HAPPINESS_RADIUS; dx <= BEACH_HAPPINESS_RADIUS; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) > BEACH_HAPPINESS_RADIUS) continue;
      const nx = here.x + dx;
      const ny = here.y + dy;
      if (!inBounds(city, nx, ny)) continue;
      if (isBeach(city, cellIndex(city, nx, ny))) return true;
    }
  }
  return false;
}

function beachCells(city: CityState): number[] {
  const cells: number[] = [];
  for (let index = 0; index < city.terrain.length; index += 1) {
    if (isBeach(city, index)) cells.push(index);
  }
  return cells;
}

function isOpenSand(city: CityState, index: number): boolean {
  if (!isBeach(city, index) || city.levels[index] > 0) return false;
  if ((city.roads[index] & ROAD_FLAG) !== 0) return false;
  const service = city.services[index];
  return service === ServiceKind.None || service === ServiceKind.Lamp;
}

function nearestBeach(city: CityState, home: number, cells: number[]): number | null {
  if (cells.length === 0) return null;
  const origin = cellCoords(city, home);
  let best: number | null = null;
  let bestDist = 999;
  let paved: number | null = null;
  let pavedDist = 999;
  for (const cell of cells) {
    const spot = cellCoords(city, cell);
    const dist = Math.max(Math.abs(spot.x - origin.x), Math.abs(spot.y - origin.y));
    if (dist > BEACH_HAPPINESS_RADIUS) continue;
    if (isOpenSand(city, cell)) {
      if (dist < bestDist) {
        best = cell;
        bestDist = dist;
      }
    } else if (dist < pavedDist) {
      paved = cell;
      pavedDist = dist;
    }
  }
  return best ?? paved;
}

/** Leisure-time residents on nearby sand (day and evening). */
export function beachVisitors(city: CityState, limit = 36): BeachVisitor[] {
  const climate = climateAt(city.tick);
  const hour = climate.hour;
  const leisure = hour >= 10 && hour < 20.2 && climate.weather !== "rain";
  if (!leisure) return [];
  const sand = beachCells(city);
  if (sand.length === 0) return [];
  const beachRoll = (home: number, member: Resident): number => outingRoll(home * 83 + (member.slot + 3) * 5 + member.name.length, city.tick, 260);
  const visitors: BeachVisitor[] = [];
  for (const home of homeCells(city)) {
    const cell = nearestBeach(city, home, sand);
    if (cell === null) continue;
    for (const family of families(city, home)) {
      for (const member of family.members) {
        if (member.child) {
          if (beachRoll(home, member) % 3 !== 0) continue;
        } else {
          if (member.slot < 0) continue;
          const workplace = assignedWorkplace(city, home, member.slot);
          if (isOnDuty(home, member.slot, workplace, climate)) continue;
          if (beachRoll(home, member) % 2 !== 0) continue;
        }
        const poseRoll = hash(home * 17 + member.name.length + 9) % 10;
        const pose: BeachPose = poseRoll <= 2 ? "lie" : poseRoll <= 4 ? "sit" : poseRoll <= 6 ? "idle" : "swim";
        const spot = cellCoords(city, cell);
        const dir = waterDir(city, spot.x, spot.y);
        const intoWater = pose === "swim"
          ? 10.4 + (hash(home * 13 + member.name.length) % 8) * 0.5
          : 3.2 + (hash(home * 19 + member.name.length) % 10) * 0.18;
        const along = intoWater;
        const side = ((hash(home * 29 + member.slot + 4) % 11) - 5) * 0.85;
        visitors.push({
          id: `beach-${home}-${member.name}`,
          home,
          name: member.name,
          child: member.child,
          color: PED_COLORS[hash(home * 11 + member.slot + 9) % PED_COLORS.length],
          cell,
          ox: dir.dx * along + dir.dy * side,
          oz: dir.dy * along - dir.dx * side,
          pose,
          happy: true,
          sx: -dir.dy,
          sz: dir.dx,
          roll: beachRoll(home, member),
        });
      }
    }
  }
  if (visitors.length <= limit) return visitors;
  const swimmers = visitors.filter((visitor) => visitor.pose === "swim");
  const rest = visitors.filter((visitor) => visitor.pose !== "swim");
  const picked = keepLowest(swimmers, Math.min(4, swimmers.length));
  return [...picked, ...keepLowest(rest, Math.max(0, limit - picked.length))];
}

export interface TradeTourist {
  id: string;
  from: number;
  to: number;
  color: number;
  child: boolean;
  happy: boolean;
  phase: number;
}

/** Visible visitors walking from ferry/airport toward a beach when the logistics link is active. */
export function tradeTourists(city: CityState, limit = 10): TradeTourist[] {
  if (limit <= 0) return [];
  const sand = beachCells(city).filter((cell) => isOpenSand(city, cell));
  if (sand.length === 0) return [];
  const hubs: number[] = [];
  for (let index = 0; index < city.services.length; index += 1) {
    if (!isHub(city, index)) continue;
    if (logisticsPartner(city, index) === null) continue;
    hubs.push(index);
  }
  if (hubs.length === 0) return [];
  const out: TradeTourist[] = [];
  const n = Math.min(limit, hubs.length * 4);
  for (let i = 0; i < n; i += 1) {
    const hub = hubs[i % hubs.length]!;
    const beach = nearestBeach(city, hub, sand) ?? sand[i % sand.length]!;
    out.push({
      id: `tour-${hub}-${i}`,
      from: hub,
      to: beach,
      color: PED_COLORS[i % PED_COLORS.length],
      child: i % 5 === 0,
      happy: true,
      phase: (i * 2.4 + (city.tick % 20) * 0.15) % 12,
    });
  }
  return out;
}

export function trimPosts(city: CityState, index: number): void {
  if (city.levels[index] <= 0 && !isHub(city, index)) {
    for (let slot = 0; slot < POST_SLOTS; slot += 1) city.posts[index * POST_SLOTS + slot] = 0;
    const mark = index + 1;
    for (let entry = 0; entry < city.posts.length; entry += 1) {
      if (city.posts[entry] === mark) city.posts[entry] = 0;
    }
    return;
  }
  if (city.zones[index] === Zone.Residential) {
    const kept = listAdults(city, index).length;
    for (let slot = kept; slot < POST_SLOTS; slot += 1) city.posts[index * POST_SLOTS + slot] = 0;
    return;
  }
  const capacity = effectiveJobCapacity(city, index);
  let seen = 0;
  const mark = index + 1;
  for (let entry = 0; entry < city.posts.length; entry += 1) {
    if (city.posts[entry] !== mark) continue;
    seen += 1;
    if (seen > capacity) city.posts[entry] = 0;
  }
}

/**
 * Floating map badges for hiring.
 * Homes no longer get a permanent "unemployed" icon — you often can't seat everyone.
 * Workplaces only flash open seats when someone in the city is actually looking for work.
 */
export function helpBadges(city: CityState): { homes: number[]; workplaces: number[] } {
  const filled = new Uint16Array(city.levels.length);
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace >= 0) filled[workplace] += 1;
  }
  let seeking = false;
  for (const index of homeCells(city)) {
    if (listAdults(city, index).some((adult) => adult.workplace === null)) {
      seeking = true;
      break;
    }
  }
  const workplaces: number[] = [];
  if (seeking) {
    for (let index = 0; index < city.levels.length; index += 1) {
      if (!isWorkplace(city, index)) continue;
      if (effectiveJobCapacity(city, index) - filled[index] > 0) workplaces.push(index);
    }
  }
  return { homes: [], workplaces };
}

function outageBuildings(city: CityState, bit: number): number[] {
  const out: number[] = [];
  for (let index = 0; index < city.levels.length; index += 1) {
    const zoneBuilding = city.levels[index] > 0;
    if (!zoneBuilding && !isHub(city, index)) continue;
    if ((city.utility[index] & bit) !== 0) continue;
    out.push(index);
  }
  return out;
}

/** Zone buildings and trade hubs that miss power and/or water. */
export function utilityOutageBadges(city: CityState): number[] {
  const out: number[] = [];
  for (let index = 0; index < city.levels.length; index += 1) {
    const zoneBuilding = city.levels[index] > 0;
    if (!zoneBuilding && !isHub(city, index)) continue;
    if ((city.utility[index] & (POWER_BIT | WATER_BIT)) === (POWER_BIT | WATER_BIT)) continue;
    out.push(index);
  }
  return out;
}

export function powerOutageBadges(city: CityState): number[] {
  return outageBuildings(city, POWER_BIT);
}

export function waterOutageBadges(city: CityState): number[] {
  return outageBuildings(city, WATER_BIT);
}

/** Without power/water, commercial and industrial keep their seats but earn much less (see cityLedger). */
export function effectiveJobCapacity(city: CityState, workplace: number): number {
  if (!isWorkplace(city, workplace)) return 0;
  const hub = hubJobs(city, workplace);
  if (hub > 0) return hub;
  if (city.services[workplace] === ServiceKind.Tourism) return 6;
  return jobCapacity(city.zones[workplace], city.levels[workplace]);
}

export function jobOpenings(city: CityState, workplace: number): number {
  if (!isWorkplace(city, workplace)) return 0;
  let filled = 0;
  const mark = workplace + 1;
  for (let index = 0; index < city.posts.length; index += 1) {
    if (city.posts[index] === mark) filled += 1;
  }
  return Math.max(0, effectiveJobCapacity(city, workplace) - filled);
}

/** Free seats per workplace, counted in one pass over the posts. Training seats (Tourismuszentrum) are left out. */
function openSeats(city: CityState): { cell: number; open: number }[] {
  const filled = new Map<number, number>();
  for (let index = 0; index < city.posts.length; index += 1) {
    const mark = city.posts[index]!;
    if (mark > 0) filled.set(mark - 1, (filled.get(mark - 1) ?? 0) + 1);
  }
  const seats: { cell: number; open: number }[] = [];
  for (let cell = 0; cell < city.services.length; cell += 1) {
    if (city.levels[cell]! <= 0 && city.services[cell] === 0) continue;
    if (!isWorkplace(city, cell) || city.services[cell] === ServiceKind.Tourism) continue;
    const open = effectiveJobCapacity(city, cell) - (filled.get(cell) ?? 0);
    if (open > 0) seats.push({ cell, open });
  }
  return seats;
}

/** Open jobs of the whole city and how many adults have none. */
export function jobMarket(city: CityState): { open: number; seeking: number } {
  return { open: openSeats(city).reduce((sum, seat) => sum + seat.open, 0), seeking: unemployedAdults(city).length };
}

/** What a filled seat brings in, roughly the bases of the ledger (cityLedger). */
function seatWorth(city: CityState, cell: number): number {
  const zone = city.zones[cell];
  if (zone === Zone.Industrial || zone === Zone.Commercial) {
    // Without power and water a shop or factory earns nothing: fill those last.
    const bits = city.utility[cell]! & (POWER_BIT | WATER_BIT);
    if (bits === 0) return 0;
    return (zone === Zone.Industrial ? 16 : 12) * (bits === (POWER_BIT | WATER_BIT) ? 1 : 0.4);
  }
  return zone === Zone.Mine ? 11 : zone === Zone.Lumber ? 10 : zone === Zone.Farm ? 9 : 14;
}

/**
 * Fill free seats with adults who have no job: one workplace, or the whole city (`workplace` < 0).
 * City-wide everybody first gets one pair of hands (so food and wood keep coming), then the best paying seats.
 * Educated people go to shops and offices, where their education pays most; ties go to the shortest way to work.
 */
export function fillJobs(city: CityState, workplace: number): { workplace: number; home: number; slot: number }[] {
  const seats = workplace < 0
    ? openSeats(city)
    : [{ cell: workplace, open: jobOpenings(city, workplace) }].filter((seat) => seat.open > 0);
  if (seats.length === 0) return [];
  const people = unemployedAdults(city);
  const hired: { workplace: number; home: number; slot: number }[] = [];
  const worth = new Map(seats.map((seat) => [seat.cell, seatWorth(city, seat.cell)]));
  seats.sort((a, b) => worth.get(b.cell)! - worth.get(a.cell)! || a.cell - b.cell);
  const take = (seat: { cell: number; open: number }): boolean => {
    const x = seat.cell % city.width;
    const y = Math.floor(seat.cell / city.width);
    const learned = city.zones[seat.cell] === Zone.Commercial ? 1 : -1;
    let best = -1;
    let score = -Infinity;
    for (let k = 0; k < people.length; k += 1) {
      const person = people[k]!;
      const way = Math.abs((person.home % city.width) - x) + Math.abs(Math.floor(person.home / city.width) - y);
      const value = learned * person.education * 1000 - way;
      if (value > score) {
        score = value;
        best = k;
      }
    }
    if (best < 0) return false;
    const [person] = people.splice(best, 1);
    city.posts[person!.home * POST_SLOTS + person!.slot] = seat.cell + 1;
    seat.open -= 1;
    hired.push({ workplace: seat.cell, home: person!.home, slot: person!.slot });
    return true;
  };
  if (workplace < 0) for (const seat of seats) if (worth.get(seat.cell)! > 0 && !take(seat)) return hired;
  for (const seat of seats) while (seat.open > 0) if (!take(seat)) return hired;
  return hired;
}

export function isWorkplace(city: CityState, index: number): boolean {
  if (index < 0 || index >= city.services.length) return false;
  if (isHub(city, index)) return true;
  if (city.services[index] === ServiceKind.Tourism) return true;
  if (city.levels[index] <= 0) return false;
  const zone = city.zones[index];
  return zone === Zone.Commercial || zone === Zone.Industrial || zone === Zone.Farm || zone === Zone.Mine || zone === Zone.Lumber;
}

function adultSlot(city: CityState, home: number, family: number, person: number): number {
  let slot = 0;
  const level = city.levels[home];
  let remaining = 2 + level * 2;
  for (let familyIndex = 0; familyIndex < 4 && remaining > 0; familyIndex += 1) {
    const size = Math.min(remaining, 2 + (hash(home * 19 + familyIndex) % 3));
    for (let member = 0; member < size; member += 1) {
      if (member < 2) {
        if (familyIndex === family && member === person) return slot;
        slot += 1;
      }
    }
    remaining -= size;
  }
  return -1;
}

function jobTitle(city: CityState, workplace: number, education: number, person: number): string {
  const title = JOBS[education]?.[hash(person + workplace) % 3] ?? "Aushilfe";
  const place = city.zones[workplace] === Zone.Industrial
    ? "Industrie"
    : city.zones[workplace] === Zone.Farm
      ? "Bauernhof"
      : city.zones[workplace] === Zone.Mine
        ? "Bergwerk"
        : city.zones[workplace] === Zone.Lumber
          ? "Holzfällerhütte"
          : "Gewerbe";
  if (city.services[workplace] === ServiceKind.Harbor) return `${title === "Aushilfe" ? "Kaianlage" : title}, Hafen`;
  if (city.services[workplace] === ServiceKind.Airport) return `${title === "Aushilfe" ? "Vorfeld" : title}, Flughafen`;
  if (city.services[workplace] === ServiceKind.Tourism) return "Tourismuszentrum";
  const farmJob = city.zones[workplace] === Zone.Farm ? "Feldarbeit" : city.zones[workplace] === Zone.Mine ? "Bergarbeit" : city.zones[workplace] === Zone.Lumber ? "Holzfäller" : title;
  return `${farmJob}, ${place}`;
}

function educationLabel(level: number): string {
  if (level >= 2) return "Hochschulabschluss";
  if (level === 1) return "Schulabschluss";
  return "ohne Abschluss";
}

function hash(value: number): number {
  let x = value | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

export function serviceNearby(city: CityState, index: number, kind: number): boolean {
  const info = serviceInfo(kind);
  if (!info || info.radius <= 0) return city.services.some((entry) => entry === kind);
  // Nur das Quadrat im Radius absuchen statt der ganzen Karte (gleiches Ergebnis, auf 128×128 viel schneller).
  const here = cellCoords(city, index);
  const reach = Math.floor(info.radius);
  const x0 = Math.max(0, here.x - reach);
  const x1 = Math.min(city.width - 1, here.x + reach);
  const y1 = Math.min(city.height - 1, here.y + reach);
  for (let y = Math.max(0, here.y - reach); y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (city.services[y * city.width + x] === kind) return true;
    }
  }
  return false;
}

bindTourismPeople({ listAdults, unemployedAdults, employeesAt });
