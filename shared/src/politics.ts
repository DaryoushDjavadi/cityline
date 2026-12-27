import { serviceInfo } from "./catalog.ts";
import { cellCoords } from "./grid.ts";
import { houseHappiness, houseReport, nearBeach, serviceNearby } from "./people.ts";
import { railRelief } from "./monorail.ts";
import { POWER_BIT, ServiceKind, WATER_BIT, Zone, type CityState } from "./types.ts";

export type PriceTier = "cheap" | "normal" | "expensive";

export interface PriceTierSpec {
  id: PriceTier;
  label: string;
  budget: number;
  foodPriceText: string;
  fuelPriceText: string;
  foodIncome: number;
  fuelIncome: number;
  foodMoodDelta: number;
  fuelMoodDelta: number;
  rightShift: number;
  foodHint: string;
  fuelHint: string;
}

export const PRICE_TIERS: Record<PriceTier, PriceTierSpec> = {
  cheap: {
    id: "cheap",
    label: "Günstig",
    budget: 50,
    foodPriceText: "1,20 €",
    fuelPriceText: "1,49 €/L",
    foodIncome: 14,
    fuelIncome: 12,
    foodMoodDelta: 0.06,
    fuelMoodDelta: 0.05,
    rightShift: -0.14,
    foodHint: "Niedrige Marge, aber Haushalte sparen spürbar und bleiben ausgeglichen.",
    fuelHint: "Niedrige Marge, aber Pendler freuen sich über bezahlbaren Sprit.",
  },
  normal: {
    id: "normal",
    label: "Normal",
    budget: 100,
    foodPriceText: "2,40 €",
    fuelPriceText: "1,85 €/L",
    foodIncome: 26,
    fuelIncome: 24,
    foodMoodDelta: 0.02,
    fuelMoodDelta: 0.01,
    rightShift: -0.02,
    foodHint: "Ausgewogene Preise für Grundnahrungsmittel und solide Einnahmen.",
    fuelHint: "Fairer Marktpreis für Pendler und Lieferverkehr.",
  },
  expensive: {
    id: "expensive",
    label: "Teuer",
    budget: 150,
    foodPriceText: "4,10 €",
    fuelPriceText: "2,39 €/L",
    foodIncome: 48,
    fuelIncome: 44,
    foodMoodDelta: -0.13,
    fuelMoodDelta: -0.11,
    rightShift: 0.36,
    foodHint: "Hohe Einnahmen, aber teure Grundnahrungsmittel drücken die Stimmung und treiben Bewohner nach rechts.",
    fuelHint: "Hohe Einnahmen, aber teurer Sprit frustriert Pendler und treibt Bewohner nach rechts.",
  },
};

export const PRICE_TIER_ORDER: readonly PriceTier[] = ["cheap", "normal", "expensive"];

export type PoliticalLeaning = "mitte" | "rechts" | "links" | "oeko";

export const POLITICAL_LEANING_ORDER: readonly PoliticalLeaning[] = ["mitte", "rechts", "links", "oeko"];

export interface LeaningSpec {
  id: PoliticalLeaning;
  label: string;
  color: string;
  bg: string;
  desc: string;
}

export const LEANING_INFO: Record<PoliticalLeaning, LeaningSpec> = {
  mitte: {
    id: "mitte",
    label: "Mitte",
    color: "#f2b33d",
    bg: "rgba(242, 179, 61, 0.18)",
    desc: "Ausgeglichene Stadtstimmung bei soliden Preisen und stabiler Versorgung.",
  },
  rechts: {
    id: "rechts",
    label: "Rechts",
    color: "#e2452b",
    bg: "rgba(226, 69, 43, 0.22)",
    desc: "Wächst bei fehlender Bildung, teuren Grundnahrungsmitteln und hohen Spritpreisen.",
  },
  links: {
    id: "links",
    label: "Links",
    color: "#5aa7d8",
    bg: "rgba(90, 167, 216, 0.20)",
    desc: "Stark bei sozialer Absicherung, günstiger Grundversorgung und guter Infrastruktur.",
  },
  oeko: {
    id: "oeko",
    label: "Öko",
    color: "#5cbf6e",
    bg: "rgba(92, 191, 110, 0.20)",
    desc: "Stark bei Parks, guter Bildung, Nahverkehr und lebenswerter Umgebung.",
  },
};

export interface ResidentPolitics {
  leaning: PoliticalLeaning;
  rightPressure: number;
  reasons: string[];
}

export interface FamilyDirectoryMember {
  name: string;
  child: boolean;
  slot: number;
  education: number;
  educationLabel: string;
  job: string;
  unemployed: boolean;
  happinessScore: number;
  happinessLabel: string;
  leaning: PoliticalLeaning;
  reasons: string[];
}

export interface FamilyDirectoryEntry {
  home: number;
  x: number;
  y: number;
  surname: string;
  houseLabel: string;
  happinessScore: number;
  happinessLabel: string;
  foodPrice: PriceTier | null;
  fuelPrice: PriceTier | null;
  dominantLeaning: PoliticalLeaning;
  cars: string[];
  members: FamilyDirectoryMember[];
}

export type CityDemandId = "fuel_price" | "food_price" | "education";

export interface CityDemandItem {
  id: CityDemandId;
  title: string;
  detail: string;
  severity: "high" | "medium";
  actionHint: string;
  targetCell: number | null;
  supporters: number;
}

export interface CityPoliticsSummary {
  totalResidents: number;
  totalFamilies: number;
  counts: Record<PoliticalLeaning, number>;
  percents: Record<PoliticalLeaning, number>;
  supermarkets: number;
  gasStations: number;
  avgFoodPrice: PriceTier | null;
  avgFuelPrice: PriceTier | null;
  demands: CityDemandItem[];
  families: FamilyDirectoryEntry[];
}

export function isRetailService(kind: number): boolean {
  return kind === ServiceKind.Supermarket || kind === ServiceKind.GasStation;
}

export function priceTierFromBudget(budget: number): PriceTier {
  const b = budget === 0 ? 100 : budget;
  if (b <= 75) return "cheap";
  if (b >= 125) return "expensive";
  return "normal";
}

export function budgetForPriceTier(tier: PriceTier): number {
  return PRICE_TIERS[tier].budget;
}

export function retailPriceTier(city: CityState, index: number): PriceTier {
  return priceTierFromBudget(city.budget[index] ?? 100);
}

interface RetailCell {
  index: number;
  x: number;
  y: number;
  kind: number;
  tier: PriceTier;
}

export function collectRetailCells(city: CityState): { supermarkets: RetailCell[]; gasStations: RetailCell[] } {
  const supermarkets: RetailCell[] = [];
  const gasStations: RetailCell[] = [];
  for (let i = 0; i < city.services.length; i += 1) {
    const kind = city.services[i];
    if (kind !== ServiceKind.Supermarket && kind !== ServiceKind.GasStation) continue;
    const { x, y } = cellCoords(city, i);
    const entry: RetailCell = { index: i, x, y, kind, tier: retailPriceTier(city, i) };
    if (kind === ServiceKind.Supermarket) supermarkets.push(entry);
    else gasStations.push(entry);
  }
  return { supermarkets, gasStations };
}

function tierScore(tier: PriceTier): number {
  return tier === "expensive" ? 1 : tier === "cheap" ? -1 : 0;
}

function averageTier(cells: RetailCell[]): PriceTier | null {
  if (cells.length === 0) return null;
  let sum = 0;
  for (const c of cells) sum += tierScore(c.tier);
  const avg = sum / cells.length;
  if (avg >= 0.34) return "expensive";
  if (avg <= -0.34) return "cheap";
  return "normal";
}

function effectivePriceForHome(
  city: CityState,
  home: number,
  cells: RetailCell[],
  radius: number,
): { tier: PriceTier | null; local: boolean } {
  if (cells.length === 0) return { tier: null, local: false };
  const here = cellCoords(city, home);
  const nearby: RetailCell[] = [];
  for (const c of cells) {
    if (Math.max(Math.abs(c.x - here.x), Math.abs(c.y - here.y)) <= radius) {
      nearby.push(c);
    }
  }
  if (nearby.length > 0) {
    return { tier: averageTier(nearby), local: true };
  }
  return { tier: averageTier(cells), local: false };
}

/** Mood delta for a residential cell caused by Supermarket & GasStation pricing. */
const retailCache = new WeakMap<CityState, { rev: number; tick: number; cells: ReturnType<typeof collectRetailCells> }>();

/** Shops of this step: one scan of the map for all houses together, not one per house. */
function retailCellsOf(city: CityState): ReturnType<typeof collectRetailCells> {
  const known = retailCache.get(city);
  if (known && known.rev === city.revision && known.tick === city.tick) return known.cells;
  const cells = collectRetailCells(city);
  retailCache.set(city, { rev: city.revision, tick: city.tick, cells });
  return cells;
}

export function retailMoodDelta(city: CityState, home: number, retail = retailCellsOf(city)): number {
  const { supermarkets, gasStations } = retail;
  let delta = 0;
  const foodRadius = serviceInfo(ServiceKind.Supermarket)?.radius ?? 10;
  const fuelRadius = serviceInfo(ServiceKind.GasStation)?.radius ?? 11;
  const food = effectivePriceForHome(city, home, supermarkets, foodRadius);
  const fuel = effectivePriceForHome(city, home, gasStations, fuelRadius);
  if (food.tier) {
    delta += PRICE_TIERS[food.tier].foodMoodDelta * (food.local ? 1 : 0.55);
  }
  if (fuel.tier) {
    delta += PRICE_TIERS[fuel.tier].fuelMoodDelta * (fuel.local ? 1 : 0.55);
  }
  return delta;
}

/** Retail income per building (Supermarket or GasStation). */
export function retailBuildingIncome(city: CityState, index: number): number {
  const kind = city.services[index];
  if (kind !== ServiceKind.Supermarket && kind !== ServiceKind.GasStation) return 0;
  const tier = retailPriceTier(city, index);
  const spec = PRICE_TIERS[tier];
  const bits = city.utility[index] & (POWER_BIT | WATER_BIT);
  const utilityMult = bits === (POWER_BIT | WATER_BIT) ? 1 : bits === 0 ? 0.45 : 0.72;
  const radius = serviceInfo(kind)?.radius ?? 10;
  const here = cellCoords(city, index);
  let nearbyHomes = 0;
  for (let i = 0; i < city.levels.length; i += 1) {
    if (city.zones[i] !== Zone.Residential || city.levels[i] <= 0) continue;
    const spot = cellCoords(city, i);
    if (Math.max(Math.abs(spot.x - here.x), Math.abs(spot.y - here.y)) <= radius) {
      nearbyHomes += city.levels[i];
    }
  }
  const customerFactor = Math.min(1.85, 0.75 + nearbyHomes * 0.14);
  const base = kind === ServiceKind.Supermarket ? spec.foodIncome : spec.fuelIncome;
  return Math.round(base * utilityMult * customerFactor);
}

/** Total income from all Supermarkets & GasStations in the city. */
export function totalRetailIncome(city: CityState): number {
  let sum = 0;
  for (let i = 0; i < city.services.length; i += 1) {
    const kind = city.services[i];
    if (kind === ServiceKind.Supermarket || kind === ServiceKind.GasStation) {
      sum += retailBuildingIncome(city, i);
    }
  }
  return sum;
}

/** Count residential lots served within a retail building's radius. */
export function retailServedHouseholds(city: CityState, index: number): number {
  const kind = city.services[index];
  if (!isRetailService(kind)) return 0;
  const radius = serviceInfo(kind)?.radius ?? 10;
  const here = cellCoords(city, index);
  let count = 0;
  for (let i = 0; i < city.levels.length; i += 1) {
    if (city.zones[i] !== Zone.Residential || city.levels[i] <= 0) continue;
    const spot = cellCoords(city, i);
    if (Math.max(Math.abs(spot.x - here.x), Math.abs(spot.y - here.y)) <= radius) count += 1;
  }
  return count;
}

function hashInt(value: number): number {
  let x = value | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function evaluateResidentPolitics(
  memberSeed: number,
  education: number,
  unemployed: boolean,
  hasCars: boolean,
  food: { tier: PriceTier | null; local: boolean },
  fuel: { tier: PriceTier | null; local: boolean },
  hasSchool: boolean,
  hasUni: boolean,
  hasPark: boolean,
  hasClinic: boolean,
  hasBeach: boolean,
  hasRail: boolean,
): ResidentPolitics {
  const reasons: string[] = [];
  // Deterministic personal temperament (-0.12 .. +0.12)
  const personal = ((hashInt(memberSeed) % 25) - 12) / 100;

  let rightPressure = 0.20 + personal;

  // 1. Bildung (core driver: low education / missing school pushes strongly right)
  if (!hasSchool && education === 0) {
    rightPressure += 0.26;
    reasons.push("Schule fehlt");
  } else if (education === 0) {
    rightPressure += 0.22;
    reasons.push("Wenig Bildung");
  } else if (education >= 2 || hasUni) {
    rightPressure -= 0.18;
    reasons.push("Gute Bildung");
  } else {
    rightPressure -= 0.06;
  }

  // 2. Supermarkt-Lebensmittelpreise (core driver)
  if (food.tier === "expensive") {
    rightPressure += food.local ? 0.34 : 0.24;
    reasons.push("Lebensmittel zu teuer");
  } else if (food.tier === "cheap") {
    rightPressure -= food.local ? 0.14 : 0.08;
    reasons.push("Günstige Lebensmittel");
  }

  // 3. Tankstellen-Spritpreise (core driver)
  if (fuel.tier === "expensive") {
    const carBoost = hasCars ? 1.0 : 0.78;
    rightPressure += (fuel.local ? 0.34 : 0.24) * carBoost;
    reasons.push("Sprit zu teuer");
  } else if (fuel.tier === "cheap") {
    rightPressure -= fuel.local ? 0.12 : 0.07;
    reasons.push("Günstiger Sprit");
  }

  // 4. Stabilizers (Parks, Clinic, Unemployment)
  if (unemployed) {
    rightPressure += 0.08;
    reasons.push("Arbeitssuchend");
  }
  if (hasPark) rightPressure -= 0.05;
  if (hasClinic) rightPressure -= 0.04;

  rightPressure = Math.max(0, Math.min(1, rightPressure));

  let leaning: PoliticalLeaning;
  if (rightPressure >= 0.52) {
    leaning = "rechts";
  } else {
    // Distribute non-rechts residents across Mitte, Öko, and Links based on environment & education
    let oekoScore = (hasPark ? 0.28 : 0) + (hasBeach ? 0.18 : 0) + (hasRail ? 0.16 : 0) + (education >= 2 ? 0.22 : education === 1 ? 0.08 : 0);
    let linksScore = (food.tier === "cheap" ? 0.24 : 0) + (fuel.tier === "cheap" ? 0.14 : 0) + (hasClinic ? 0.18 : 0) + (hasSchool ? 0.12 : 0) + (unemployed ? 0.18 : 0);
    let mitteScore = 0.34 + (food.tier === "normal" ? 0.14 : 0) + (fuel.tier === "normal" ? 0.12 : 0);

    const roll = (hashInt(memberSeed * 37 + 13) % 100) / 100;
    oekoScore += roll * 0.16;
    linksScore += ((hashInt(memberSeed * 53 + 7) % 100) / 100) * 0.16;
    mitteScore += ((hashInt(memberSeed * 71 + 3) % 100) / 100) * 0.14;

    if (oekoScore >= linksScore && oekoScore >= mitteScore) {
      leaning = "oeko";
      if (hasPark || hasBeach || hasRail) reasons.push("Park & Grünflächen");
    } else if (linksScore >= mitteScore) {
      leaning = "links";
      if (hasClinic || food.tier === "cheap") reasons.push("Soziale Versorgung");
    } else {
      leaning = "mitte";
    }
  }

  if (reasons.length === 0) {
    if (food.tier === "normal" || fuel.tier === "normal") reasons.push("Faire Preise");
    else if (hasSchool) reasons.push("Solide Versorgung");
    else reasons.push("Ruhige Nachbarschaft");
  }

  return {
    leaning,
    rightPressure,
    reasons: reasons.slice(0, 3),
  };
}

/**
 * Full political & family directory snapshot for the city.
 * Deterministic for coop & cleanly extensible for future elections/parties.
 */
const politicsCache = new WeakMap<CityState, { sig: string; summary: CityPoliticsSummary }>();

function politicsCacheSignature(
  city: CityState,
  supermarkets: readonly { index: number; tier: string }[],
  gasStations: readonly { index: number; tier: string }[],
): string {
  let svcHash = 0;
  let resHash = 0;
  for (let i = 0; i < city.services.length; i += 1) {
    const sk = city.services[i];
    if (sk !== 0) svcHash = (svcHash * 31 + i * 7 + sk) | 0;
    const lv = city.levels[i];
    if (lv > 0 && city.zones[i] === Zone.Residential) {
      resHash = (resHash * 31 + i * 13 + lv) | 0;
    }
  }
  const mSig = supermarkets.map((m) => m.index + ":" + m.tier).join(",");
  const gSig = gasStations.map((g) => g.index + ":" + g.tier).join(",");
  return `${city.tick}|${svcHash}|${resHash}|${mSig}|${gSig}`;
}

export function cityPoliticsSummary(city: CityState): CityPoliticsSummary {
  const { supermarkets, gasStations } = collectRetailCells(city);
  const foodRadius = serviceInfo(ServiceKind.Supermarket)?.radius ?? 10;
  const fuelRadius = serviceInfo(ServiceKind.GasStation)?.radius ?? 11;

  const cacheSig = politicsCacheSignature(city, supermarkets, gasStations);
  const cached = politicsCache.get(city);
  if (cached && cached.sig === cacheSig) return cached.summary;
  const counts: Record<PoliticalLeaning, number> = { mitte: 0, rechts: 0, links: 0, oeko: 0 };
  const familiesOut: FamilyDirectoryEntry[] = [];

  let fuelProtestors = 0;
  let foodProtestors = 0;
  let eduProtestors = 0;
  let firstUnderservedHome: number | null = null;

  for (let home = 0; home < city.levels.length; home += 1) {
    if (city.zones[home] !== Zone.Residential || city.levels[home] <= 0) continue;
    const households = houseReport(city, home);
    if (households.length === 0) continue;

    const { x, y } = cellCoords(city, home);
    const mood = houseHappiness(city, home, { supermarkets, gasStations });
    const hasSchool = serviceNearby(city, home, ServiceKind.School);
    const hasUni = serviceNearby(city, home, ServiceKind.University);
    const hasPark = serviceNearby(city, home, ServiceKind.Park);
    const hasClinic = serviceNearby(city, home, ServiceKind.Clinic);
    const hasBeach = nearBeach(city, home);
    const hasRail = railRelief(city, home);
    const food = effectivePriceForHome(city, home, supermarkets, foodRadius);
    const fuel = effectivePriceForHome(city, home, gasStations, fuelRadius);

    if (!hasSchool && firstUnderservedHome === null) {
      firstUnderservedHome = home;
    }

    households.forEach((hh, hhIndex) => {
      const famCounts: Record<PoliticalLeaning, number> = { mitte: 0, rechts: 0, links: 0, oeko: 0 };
      const members: FamilyDirectoryMember[] = hh.members.map((m, mIndex) => {
        const seed = home * 997 + hhIndex * 89 + mIndex * 17 + m.name.length * 7;
        const pol = evaluateResidentPolitics(
          seed,
          m.education,
          m.unemployed,
          hh.cars.length > 0,
          food,
          fuel,
          hasSchool,
          hasUni,
          hasPark,
          hasClinic,
          hasBeach,
          hasRail,
        );
        counts[pol.leaning] += 1;
        famCounts[pol.leaning] += 1;
        if (fuel.tier === "expensive" && pol.reasons.includes("Sprit zu teuer")) fuelProtestors += 1;
        if (food.tier === "expensive" && pol.reasons.includes("Lebensmittel zu teuer")) foodProtestors += 1;
        if ((!hasSchool || m.education === 0) && (pol.reasons.includes("Schule fehlt") || pol.reasons.includes("Wenig Bildung"))) {
          eduProtestors += 1;
        }
        return {
          name: m.name,
          child: m.child,
          slot: m.slot,
          education: m.education,
          educationLabel: m.educationLabel,
          job: m.child ? "Schulkind" : m.unemployed ? "Arbeitssuchend" : m.job,
          unemployed: m.unemployed,
          happinessScore: mood.score,
          happinessLabel: mood.label,
          leaning: pol.leaning,
          reasons: pol.reasons,
        };
      });

      let dominantLeaning: PoliticalLeaning = "mitte";
      let bestCount = -1;
      for (const l of POLITICAL_LEANING_ORDER) {
        if (famCounts[l] > bestCount) {
          bestCount = famCounts[l];
          dominantLeaning = l;
        }
      }

      familiesOut.push({
        home,
        x,
        y,
        surname: hh.surname,
        houseLabel: `Wohnhaus ${x}, ${y}`,
        happinessScore: mood.score,
        happinessLabel: mood.label,
        foodPrice: food.tier,
        fuelPrice: fuel.tier,
        dominantLeaning,
        cars: hh.cars.map((c) => c.label),
        members,
      });
    });
  }

  const totalResidents = counts.mitte + counts.rechts + counts.links + counts.oeko;
  const percents: Record<PoliticalLeaning, number> = {
    mitte: totalResidents > 0 ? Math.round((counts.mitte / totalResidents) * 100) : 0,
    rechts: totalResidents > 0 ? Math.round((counts.rechts / totalResidents) * 100) : 0,
    links: totalResidents > 0 ? Math.round((counts.links / totalResidents) * 100) : 0,
    oeko: totalResidents > 0 ? Math.round((counts.oeko / totalResidents) * 100) : 0,
  };
  // Ensure rounded percentages sum to 100 when residents exist
  if (totalResidents > 0) {
    const sumPct = percents.mitte + percents.rechts + percents.links + percents.oeko;
    if (sumPct !== 100) {
      let maxKey: PoliticalLeaning = "mitte";
      for (const l of POLITICAL_LEANING_ORDER) {
        if (counts[l] > counts[maxKey]) maxKey = l;
      }
      percents[maxKey] = Math.max(0, percents[maxKey] + (100 - sumPct));
    }
  }

  // Build concrete Rathaus-Forderungen (Town Hall demands)
  const demands: CityDemandItem[] = [];
  const expensiveGas = gasStations.find((g) => g.tier === "expensive") ?? null;
  const expensiveMarket = supermarkets.find((s) => s.tier === "expensive") ?? null;

  if (expensiveGas && fuelProtestors > 0) {
    demands.push({
      id: "fuel_price",
      title: "Spritpreis senken",
      detail: `${fuelProtestors} Bewohner protestieren gegen teuren Sprit (${PRICE_TIERS.expensive.fuelPriceText}).`,
      severity: percents.rechts >= 40 || fuelProtestors >= 6 ? "high" : "medium",
      actionHint: "Tankstelle antippen und Spritpreis auf Normal oder Günstig senken.",
      targetCell: expensiveGas.index,
      supporters: fuelProtestors,
    });
  }

  if (expensiveMarket && foodProtestors > 0) {
    demands.push({
      id: "food_price",
      title: "Grundnahrungsmittel bezahlbar machen",
      detail: `${foodProtestors} Bewohner klagen über hohe Supermarkt-Preise (${PRICE_TIERS.expensive.foodPriceText}).`,
      severity: percents.rechts >= 40 || foodProtestors >= 6 ? "high" : "medium",
      actionHint: "Supermarkt antippen und Lebensmittelpreis auf Normal oder Günstig stellen.",
      targetCell: expensiveMarket.index,
      supporters: foodProtestors,
    });
  }

  if (totalResidents > 0 && eduProtestors >= Math.max(3, Math.ceil(totalResidents * 0.3))) {
    demands.push({
      id: "education",
      title: "Schule bauen",
      detail: `${eduProtestors} Bewohner haben zu wenig Bildung oder keine Schule in Reichweite.`,
      severity: eduProtestors >= Math.ceil(totalResidents * 0.55) ? "high" : "medium",
      actionHint: "Baue eine Schule (oder Universität) in der Nähe der Wohnviertel.",
      targetCell: firstUnderservedHome,
      supporters: eduProtestors,
    });
  }

  familiesOut.sort((a, b) => a.surname.localeCompare(b.surname, "de") || a.home - b.home);

  const summary: CityPoliticsSummary = {
    totalResidents,
    totalFamilies: familiesOut.length,
    counts,
    percents,
    supermarkets: supermarkets.length,
    gasStations: gasStations.length,
    avgFoodPrice: averageTier(supermarkets),
    avgFuelPrice: averageTier(gasStations),
    demands,
    families: familiesOut,
  };
  politicsCache.set(city, { sig: cacheSig, summary });
  return summary;
}
