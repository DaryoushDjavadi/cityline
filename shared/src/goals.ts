import { isPlant } from "./power.ts";
import { cellsWith } from "./cells.ts";
import { RANKS } from "./progress.ts";
import { isBridge, isRoad } from "./city.ts";
import { BRIDGE_FLAG } from "./grid.ts";
import { nearBeach } from "./people.ts";
import { logisticsPartner } from "./trade.ts";
import { POWER_BIT, ServiceKind, WATER_BIT, Zone, type CityState } from "./types.ts";
import { logisticsOf } from "./logistics.ts";
import { completedHouseUpgradesCount, constructionCapacity } from "./construction.ts";

export interface CityGoal {
  bit: number;
  title: string;
  text: string;
  reward: number;
}

export const GOALS: CityGoal[] = [
  { bit: 1, title: "Erste Straße", text: "Zieh eine Straße über die Wiese, mindestens sechs Felder lang.", reward: 2_000 },
  { bit: 2, title: "Erstes Dach", text: "Bau ein Wohnhaus direkt an die Straße.", reward: 2_500 },
  { bit: 4, title: "Licht und Wasser", text: "Bau ein Kraftwerk und ein Wasserwerk direkt neben das Haus.", reward: 6_000 },
  { bit: 8, title: "Erste Stelle", text: "Stell im Betrieb eine Person ein.", reward: 4_000 },
  { bit: 16, title: "Dorf", text: "Bring die Stadt auf 48 Einwohner.", reward: 8_000 },
  { bit: 32, title: "Markt und Werk", text: "Bau ein Gewerbe und eine Industrie.", reward: 5_000 },
  { bit: 64, title: "Grünfläche", text: "Bau einen Park.", reward: 3_000 },
  { bit: 128, title: "Schule", text: "Bau eine Schule. Gebildete zahlen mehr Steuern.", reward: 7_000 },
  { bit: 4096, title: "Sicherheit & Polizei", text: "Bau eine Polizeiwache, damit Streifenwagen schnell ausrücken.", reward: 8_000 },
  { bit: 16384, title: "Baufirma gründen", text: "Bau eine Baufirma und stell mindestens einen Bauarbeiter ein.", reward: 10_000 },
  { bit: 32768, title: "Erstes Haus-Upgrade", text: "Stell ein Haus-Upgrade fertig (z. B. Garten-Pool oder Solaranlage).", reward: 12_000 },
  { bit: 8192, title: "Spedition & Lieferketten", text: "Bau eine Spedition und stell mindestens einen Fahrer ein.", reward: 10_000 },
  { bit: 256, title: "Brücke", text: "Ziehe eine Straße über das Wasser, sie wird automatisch zur Brücke.", reward: 8_000 },
  { bit: 512, title: "Richtige Stadt", text: "120 Einwohner und acht besetzte Jobs.", reward: 20_000 },
  { bit: 1024, title: "Hafenstadt", text: "Bau einen Hafen an der Küste.", reward: 12_000 },
  { bit: 2048, title: "Logistik-Verbund", text: "Hafen und Flughafen nah beieinander, plus ein Haus am Strand.", reward: 18_000 },
];

export interface GoalProgress {
  /** 0..1 */
  ratio: number;
  label: string;
}

interface GoalCounts {
  roads: number;
  homes: number;
  lit: boolean;
  jobs: number;
  population: number;
  commercial: boolean;
  industrial: boolean;
  park: boolean;
  school: boolean;
  bridge: boolean;
  harbor: boolean;
  airport: boolean;
  linked: boolean;
  beachHome: boolean;
  police: boolean;
  logisticsDepot: boolean;
  logisticsDrivers: number;
  constructionCompany: boolean;
  constructionWorkers: number;
  houseUpgradesDone: number;
}

function countGoals(city: CityState): GoalCounts {
  let roads = 0;
  let homes = 0;
  let lit = false;
  let jobs = 0;
  let population = 0;
  let commercial = false;
  let industrial = false;
  let park = false;
  let school = false;
  let bridge = false;
  let harbor = false;
  let airport = false;
  let beachHome = false;
  let police = false;
  let logisticsDepot = false;
  for (let index = 0; index < city.zones.length; index += 1) {
    if (isRoad(city, index) && !isBridge(city, index)) roads += 1;
    if ((city.roads[index] & BRIDGE_FLAG) !== 0) bridge = true;
    if (city.services[index] === ServiceKind.Park) park = true;
    if (city.services[index] === ServiceKind.School) school = true;
    if (city.services[index] === ServiceKind.Harbor) harbor = true;
    if (city.services[index] === ServiceKind.Airport) airport = true;
    if (city.services[index] === ServiceKind.Police) police = true;
    if (city.services[index] === ServiceKind.Logistics) logisticsDepot = true;
    const level = city.levels[index];
    if (level <= 0) continue;
    if (city.zones[index] === Zone.Residential) {
      homes += 1;
      population += level * 12;
      if ((city.utility[index] & (POWER_BIT | WATER_BIT)) === (POWER_BIT | WATER_BIT)) lit = true;
      if (nearBeach(city, index)) beachHome = true;
    } else if (city.zones[index] === Zone.Commercial) commercial = true;
    else if (city.zones[index] === Zone.Industrial) industrial = true;
  }
  for (let index = 0; index < city.posts.length; index += 1) {
    const workplace = city.posts[index] - 1;
    if (workplace < 0) continue;
    const zone = city.zones[workplace];
    if (city.levels[workplace] > 0 && (zone === Zone.Commercial || zone === Zone.Industrial || zone === Zone.Farm)) jobs += 1;
  }
  let linked = false;
  if (harbor && airport) {
    for (const index of cellsWith(city.services, ServiceKind.Harbor)) {
      if (logisticsPartner(city, index) !== null) {
        linked = true;
        break;
      }
    }
  }
  const logi = logisticsOf(city);
  const logisticsDrivers = logi.depots.reduce((sum, d) => sum + (city.services[d.cell] === ServiceKind.Logistics ? d.drivers : 0), 0);
  const cap = constructionCapacity(city);
  const houseUpgradesDone = completedHouseUpgradesCount(city);
  return {
    roads, homes, lit, jobs, population, commercial, industrial, park, school, bridge, harbor, airport, linked, beachHome,
    police,
    logisticsDepot,
    logisticsDrivers,
    constructionCompany: cap.companyCount > 0,
    constructionWorkers: cap.totalWorkers,
    houseUpgradesDone,
  };
}

export function goalMask(city: CityState): number {
  const { roads, homes, lit, jobs, population, commercial, industrial, park, school, bridge, harbor, linked, beachHome, police, logisticsDepot, logisticsDrivers, constructionCompany, constructionWorkers, houseUpgradesDone } = countGoals(city);
  let mask = 0;
  if (roads >= 6) mask |= 1;
  if (homes >= 1) mask |= 2;
  if (lit) mask |= 4;
  if (jobs >= 1) mask |= 8;
  if (population >= 48) mask |= 16;
  if (commercial && industrial) mask |= 32;
  if (park) mask |= 64;
  if (school) mask |= 128;
  if (bridge) mask |= 256;
  if (population >= 120 && jobs >= 8) mask |= 512;
  if (harbor) mask |= 1024;
  if (linked && beachHome) mask |= 2048;
  if (police) mask |= 4096;
  if (logisticsDepot && logisticsDrivers >= 1) mask |= 8192;
  if (constructionCompany && constructionWorkers >= 1) mask |= 16384;
  if (houseUpgradesDone >= 1) mask |= 32768;
  return mask;
}

/** What the player can do right now for a contract: pick a tool, open a building or fill the jobs. */
export interface GoalStep {
  label: string;
  tool?: string;
  cell?: number;
  staff?: boolean;
  /** Cells of a line that brings a dark building power and water. */
  wire?: number[];
  /** Opens the choice of rides. */
  fun?: boolean;
}

export function goalStep(city: CityState, bit: number): GoalStep | null {
  const c = goalCountsOf(city);
  const service = (kind: number): number => city.services.findIndex((entry) => entry === kind);
  const workplace = city.levels.findIndex((level, cell) => level > 0 && (city.zones[cell] === Zone.Commercial || city.zones[cell] === Zone.Industrial || city.zones[cell] === Zone.Farm));
  const home = (dark: number): number => city.levels.findIndex((level, cell) => level > 0 && city.zones[cell] === Zone.Residential && (dark === 0 || (city.utility[cell]! & dark) === 0));
  switch (bit) {
    case 1: return { label: "Straße legen", tool: "road" };
    case 2: return { label: "Haus bauen", tool: "cottage" };
    case 4: {
      if (home(0) < 0) return { label: "Haus bauen", tool: "cottage" };
      if (!city.services.some((entry) => isPlant(entry))) return { label: "Kraftwerk bauen", tool: "power" };
      if (service(ServiceKind.Water) < 0) return { label: "Wasserwerk bauen", tool: "water" };
      return { label: "Leitung legen", tool: "line" };
    }
    case 8: return workplace < 0 ? { label: "Laden bauen", tool: "shop" } : { label: "Leute einstellen", staff: true };
    case 16: return { label: "Haus bauen", tool: "cottage" };
    case 32: return c.commercial ? { label: "Werkstatt bauen", tool: "workshop" } : { label: "Laden bauen", tool: "shop" };
    case 64: return { label: "Park bauen", tool: "park" };
    case 128: return { label: "Schule bauen", tool: "school" };
    case 256: return { label: "Brücke ziehen", tool: "road" };
    case 512: return c.population < 120 ? { label: "Haus bauen", tool: "cottage" } : { label: "Leute einstellen", staff: true };
    case 1024: return { label: "Hafen bauen", tool: "harbor" };
    case 2048: return c.linked ? { label: "Strandhaus bauen", tool: "cottage" } : c.harbor ? { label: "Flughafen bauen", tool: "airport" } : { label: "Hafen bauen", tool: "harbor" };
    case 4096: return { label: "Polizei bauen", tool: "police" };
    case 8192: return c.logisticsDepot ? { label: "Spedition öffnen", cell: service(ServiceKind.Logistics) } : { label: "Spedition bauen", tool: "logistics" };
    case 16384: return c.constructionCompany ? { label: "Baufirma öffnen", cell: service(ServiceKind.Construction) } : { label: "Baufirma bauen", tool: "construction" };
    case 32768: return home(0) >= 0 ? { label: "Haus aussuchen", cell: home(0) } : { label: "Haus bauen", tool: "cottage" };
    default: return null;
  }
}

/** Live progress toward one city contract, for the quest tracker. */
const countCache = new WeakMap<CityState, { rev: number; tick: number; counts: GoalCounts }>();

/** The goal list asks for every goal in a row: count the map once per step. */
function goalCountsOf(city: CityState): GoalCounts {
  const known = countCache.get(city);
  if (known && known.rev === city.revision && known.tick === city.tick) return known.counts;
  const counts = countGoals(city);
  countCache.set(city, { rev: city.revision, tick: city.tick, counts });
  return counts;
}

export function goalProgress(city: CityState, bit: number): GoalProgress {
  const c = goalCountsOf(city);
  const count = (current: number, target: number): GoalProgress => ({
    ratio: Math.max(0, Math.min(1, current / target)),
    label: `${Math.min(current, target)}/${target}`,
  });
  const flag = (done: boolean): GoalProgress => ({ ratio: done ? 1 : 0, label: done ? "fertig" : "0/1" });
  switch (bit) {
    case 1: return count(c.roads, 6);
    case 2: return count(c.homes, 1);
    case 4: return flag(c.lit);
    case 8: return count(c.jobs, 1);
    case 16: return count(c.population, 48);
    case 32: return count(Number(c.commercial) + Number(c.industrial), 2);
    case 64: return flag(c.park);
    case 128: return flag(c.school);
    case 256: return flag(c.bridge);
    case 1024: return flag(c.harbor);
    case 2048: {
      const parts = Number(c.linked) + Number(c.beachHome);
      return { ratio: parts / 2, label: `${c.linked ? "Verbund" : "ohne Verbund"} · ${c.beachHome ? "Strandhaus" : "kein Strandhaus"}` };
    }
    case 4096: return flag(c.police);
    case 8192: {
      const parts = Number(c.logisticsDepot) + Number(c.logisticsDrivers >= 1);
      return { ratio: parts / 2, label: `${c.logisticsDepot ? "Spedition" : "keine Spedition"} · ${Math.min(c.logisticsDrivers, 1)}/1 Fahrer` };
    }
    case 16384: {
      const parts = Number(c.constructionCompany) + Number(c.constructionWorkers >= 1);
      return { ratio: parts / 2, label: `${c.constructionCompany ? "Baufirma" : "keine Baufirma"} · ${Math.min(c.constructionWorkers, 1)}/1 Arbeiter` };
    }
    case 32768: return count(c.houseUpgradesDone, 1);
    case 512: {
      const pop = Math.min(1, c.population / 120);
      const jobs = Math.min(1, c.jobs / 8);
      return {
        ratio: (pop + jobs) / 2,
        label: `${Math.min(c.population, 120)}/120 EW · ${Math.min(c.jobs, 8)}/8 Jobs`,
      };
    }
    default: return { ratio: 0, label: "" };
  }
}

export function claimGoals(city: CityState): number {
  if (city.relaxed || currentGoal(city.goals) === null) return 0;
  const fresh = goalMask(city) & ~city.goals;
  if (fresh === 0) return 0;
  let pay = 0;
  for (const goal of GOALS) if ((fresh & goal.bit) !== 0) pay += goal.reward;
  city.goals |= fresh;
  city.funds = Math.max(0, Math.min(50_000_000, city.funds + pay));
  return pay;
}

export function currentGoal(mask: number): CityGoal | null {
  return GOALS.find((goal) => (mask & goal.bit) === 0) ?? null;
}

export function cityTitle(population: number): { name: string; next: string | null; left: number } {
  const ranks = RANKS;
  let name = ranks[0].name;
  let next: { at: number; name: string } | null = ranks[1];
  for (let index = 0; index < ranks.length; index += 1) {
    if (population < ranks[index].at) break;
    name = ranks[index].name;
    next = ranks[index + 1] ?? null;
  }
  return { name, next: next?.name ?? null, left: next ? next.at - population : 0 };
}

export function demandRebate(demand: number, cost: number): number {
  if (demand < 25 || cost <= 0) return 0;
  return Math.round((cost * Math.min(demand, 100)) / 100 * 0.4);
}
