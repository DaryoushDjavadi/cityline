import { cellsWith } from "./cells.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";
import { WOOD_STOCK_MAX } from "./lumber.ts";
import { findRoadPath } from "./logistics.ts";

export const CONSTRUCTION_VAN_CELLS_PER_TICK = 1.5;

export const MAX_WORKERS_PER_COMPANY = 4;
export const WORKER_HIRE_COST = 260;
export const WORKER_UPKEEP = 10;

export type HouseUpgradeId = "garden" | "pool" | "solar" | "pavilion" | "garage" | "greenhouse";

export interface HouseUpgradeMeta {
  id: HouseUpgradeId;
  name: string;
  cost: number;
  woodCost: number;
  buildTicks: number;
  rentBonus: number;
  moodBonus: number;
  powerGen: number;
  foodGen: number;
  shortBonus: string;
  blurb: string;
}

export const HOUSE_UPGRADE_IDS: readonly HouseUpgradeId[] = [
  "garden",
  "pool",
  "solar",
  "pavilion",
  "garage",
  "greenhouse",
];

export const HOUSE_UPGRADES: Record<HouseUpgradeId, HouseUpgradeMeta> = {
  garden: {
    id: "garden",
    name: "Garten",
    cost: 450,
    woodCost: 1,
    buildTicks: 240,
    rentBonus: 0.08,
    moodBonus: 0.12,
    powerGen: 0,
    foodGen: 0,
    shortBonus: "+12 % Stimmung · +8 % Miete",
    blurb: "Terrasse, Beete, Obstbaum und Zaun. Der Platz hinter dem Haus ist schon eingeplant.",
  },
  pool: {
    id: "pool",
    name: "Garten-Pool",
    cost: 1200,
    woodCost: 2,
    buildTicks: 340,
    rentBonus: 0.24,
    moodBonus: 0.16,
    powerGen: 0,
    foodGen: 0,
    shortBonus: "+24 % Miete · +16 % Stimmung",
    blurb: "Garten-Pool mit Sonnenliege & Schirm. Bewohner schwimmen und entspannen sichtbar.",
  },
  solar: {
    id: "solar",
    name: "Solaranlage",
    cost: 950,
    woodCost: 0,
    buildTicks: 260,
    rentBonus: 0.06,
    moodBonus: 0.05,
    powerGen: 4,
    foodGen: 0,
    shortBonus: "+4 Strom · +6 % Miete",
    blurb: "Solar-Panels auf dem Dach erzeugen eigenen Strom für das Viertel.",
  },
  pavilion: {
    id: "pavilion",
    name: "Pavillon",
    cost: 900,
    woodCost: 5,
    buildTicks: 300,
    rentBonus: 0.16,
    moodBonus: 0.14,
    powerGen: 0,
    foodGen: 0,
    shortBonus: "+16 % Miete · +14 % Stimmung",
    blurb: "Holz-Glas-Pavillon im Hintergarten. Bewohner sitzen abends zusammen.",
  },
  garage: {
    id: "garage",
    name: "Carport & Garage",
    cost: 800,
    woodCost: 4,
    buildTicks: 240,
    rentBonus: 0.18,
    moodBonus: 0.08,
    powerGen: 0,
    foodGen: 0,
    shortBonus: "+18 % Miete · +8 % Komfort",
    blurb: "Angebauter Carport mit Stellplatz seitlich am Haus für mehr Pendlerkomfort.",
  },
  greenhouse: {
    id: "greenhouse",
    name: "Gewächshaus",
    cost: 850,
    woodCost: 3,
    buildTicks: 280,
    rentBonus: 0.08,
    moodBonus: 0.10,
    powerGen: 0,
    foodGen: 2,
    shortBonus: "+2 Nahrung · +10 % Stimmung",
    blurb: "Glas-Gewächshaus im Garten. Liefert frische Extra-Nahrung und Freude am Gärtnern.",
  },
};

export const HOUSE_UPGRADE_LIST: readonly HouseUpgradeMeta[] = HOUSE_UPGRADE_IDS.map((id) => HOUSE_UPGRADES[id]);

const WORKER_NAMES = [
  "Marco Keller",
  "Svenja Vogt",
  "Tarik Demir",
  "Bernd Richter",
  "Katja Braun",
  "Stefan Wolf",
  "Dario Conti",
  "Anja Neumann",
  "Janek Novak",
  "Heike Zimmer",
  "Olli Krause",
  "Maren Busch",
] as const;

export interface ConstructionCompany {
  cell: number;
  workers: number;
  completed: number;
}

export type ConstructionJobStatus = "driving_to_site" | "building" | "returning";
export type ConstructionSitePhase = 1 | 2 | 3;

export interface ConstructionJob {
  id: number;
  companyCell: number;
  houseCell: number;
  upgrade: HouseUpgradeId;
  workerName: string;
  startedTick: number;
  totalTicks: number;
  progress: number;
  /** 0.172: live van & site lifecycle; omitted in legacy saves (defaults to "building"). */
  status?: ConstructionJobStatus;
  /** Road cell indices from company to house (or house to company when returning). */
  path?: number[];
  /** Float step along path. */
  pathStep?: number;
  /** Road cell adjacent to house where the construction van parks during building. */
  parkCell?: number;
}

export function constructionJobPhase(job: Pick<ConstructionJob, "progress" | "totalTicks">): ConstructionSitePhase {
  const ratio = job.progress / Math.max(1, job.totalTicks);
  if (ratio < 1 / 3) return 1;
  if (ratio < 2 / 3) return 2;
  return 3;
}

export function constructionPhaseLabel(phase: ConstructionSitePhase): string {
  if (phase === 1) return "Phase 1/3 · Aushub & Fundament";
  if (phase === 2) return "Phase 2/3 · Rohbau & Gerüst";
  return "Phase 3/3 · Ausbau & Feinschliff";
}

export interface ConstructionState {
  nextJobId: number;
  companies: ConstructionCompany[];
  upgrades: Record<number, HouseUpgradeId[]>;
  jobs: ConstructionJob[];
  totalCompleted: number;
}

export function emptyConstruction(): ConstructionState {
  return {
    nextJobId: 1,
    companies: [],
    upgrades: {},
    jobs: [],
    totalCompleted: 0,
  };
}

const num = (v: unknown, fb = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fb);
const str = (v: unknown, max = 48): string => (typeof v === "string" ? v.slice(0, max) : "");
export function isHouseUpgradeId(v: unknown): v is HouseUpgradeId {
  return typeof v === "string" && (HOUSE_UPGRADE_IDS as readonly string[]).includes(v);
}

export function cloneConstruction(raw: unknown): ConstructionState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Partial<ConstructionState>;
  const companies: ConstructionCompany[] = Array.isArray(r.companies)
    ? r.companies
      .slice(0, 64)
      .filter((c): c is ConstructionCompany => !!c && typeof c === "object" && Number.isInteger(c.cell) && c.cell >= 0)
      .map((c) => ({
        cell: c.cell | 0,
        workers: Math.max(0, Math.min(MAX_WORKERS_PER_COMPANY, num(c.workers) | 0)),
        completed: Math.max(0, num(c.completed) | 0),
      }))
    : [];
  const upgrades: Record<number, HouseUpgradeId[]> = {};
  if (r.upgrades && typeof r.upgrades === "object") {
    for (const [key, list] of Object.entries(r.upgrades)) {
      const cell = Number(key);
      if (!Number.isInteger(cell) || cell < 0 || !Array.isArray(list)) continue;
      const clean: HouseUpgradeId[] = [];
      for (const item of list) {
        if (isHouseUpgradeId(item) && !clean.includes(item)) clean.push(item);
      }
      if (clean.length > 0) upgrades[cell] = clean;
    }
  }
  const jobs: ConstructionJob[] = Array.isArray(r.jobs)
    ? r.jobs
      .slice(0, 128)
      .filter((j): j is ConstructionJob =>
        !!j &&
        typeof j === "object" &&
        Number.isInteger(j.houseCell) &&
        j.houseCell >= 0 &&
        isHouseUpgradeId(j.upgrade),
      )
      .map((j) => {
        const meta = HOUSE_UPGRADES[j.upgrade];
        const totalTicks = Math.max(1, num(j.totalTicks, meta.buildTicks) | 0);
        const status: ConstructionJobStatus =
          j.status === "driving_to_site" || j.status === "building" || j.status === "returning"
            ? j.status
            : "building";
        const path = Array.isArray(j.path)
          ? j.path.slice(0, 512).filter((c): c is number => typeof c === "number" && Number.isInteger(c) && c >= 0)
          : undefined;
        const pathStep = path && path.length > 0
          ? Math.max(0, Math.min(path.length - 1, num(j.pathStep, 0)))
          : 0;
        const parkCell = typeof j.parkCell === "number" && Number.isInteger(j.parkCell) && j.parkCell >= 0
          ? j.parkCell
          : (path && path.length > 0 && status !== "returning" ? path[path.length - 1] : undefined);
        const out: ConstructionJob = {
          id: Math.max(1, num(j.id, 1) | 0),
          companyCell: Math.max(0, num(j.companyCell) | 0),
          houseCell: j.houseCell | 0,
          upgrade: j.upgrade,
          workerName: str(j.workerName, 36) || "Bauarbeiter",
          startedTick: Math.max(0, num(j.startedTick) | 0),
          totalTicks,
          progress: Math.max(0, Math.min(totalTicks, num(j.progress))),
          status,
        };
        if (path && path.length > 0) {
          out.path = path;
          out.pathStep = pathStep;
        }
        if (parkCell !== undefined) out.parkCell = parkCell;
        return out;
      })
    : [];
  return {
    nextJobId: Math.max(1, num(r.nextJobId, 1) | 0),
    companies,
    upgrades,
    jobs,
    totalCompleted: Math.max(0, num(r.totalCompleted) | 0),
  };
}

export function constructionOf(city: CityState): ConstructionState {
  return city.progress?.construction ?? emptyConstruction();
}

export function ensureConstruction(city: CityState): ConstructionState {
  if (!city.progress) {
    city.progress = {
      v: 1,
      seeded: false,
      rank: 0,
      ach: 0,
      event: null,
      nextEvent: city.tick + 360,
      effects: [],
      last: null,
      stats: { trade: 0, festivals: 0, storms: 0, events: 0, challenges: 0, mood: 0, happy: 0 },
      challenge: null,
    };
  }
  if (!city.progress.construction) city.progress.construction = emptyConstruction();
  return city.progress.construction;
}

export function syncConstructionCompanies(city: CityState): ConstructionState | null {
  const hasAny = city.services.includes(ServiceKind.Construction);
  const existing = city.progress?.construction;
  if (!hasAny && !existing) return null;
  const state = ensureConstruction(city);
  const present = new Set<number>();
  for (let i = city.services.indexOf(ServiceKind.Construction); i >= 0; i = city.services.indexOf(ServiceKind.Construction, i + 1)) {
    present.add(i);
    if (!state.companies.some((c) => c.cell === i)) {
      state.companies.push({ cell: i, workers: 0, completed: 0 });
    }
  }
  state.companies = state.companies.filter((c) => present.has(c.cell));
  return state;
}

export function registerConstructionCompany(city: CityState, cell: number): void {
  const state = ensureConstruction(city);
  if (!state.companies.some((c) => c.cell === cell)) {
    state.companies.push({ cell, workers: 0, completed: 0 });
  }
}

export function removeConstructionCompany(city: CityState, cell: number): void {
  const state = city.progress?.construction;
  if (!state) return;
  state.companies = state.companies.filter((c) => c.cell !== cell);
  state.jobs = state.jobs.filter((j) => j.companyCell !== cell);
}

export function moveConstructionCompany(city: CityState, from: number, to: number): void {
  const state = city.progress?.construction;
  if (!state) return;
  for (const c of state.companies) {
    if (c.cell === from) c.cell = to;
  }
  for (const j of state.jobs) {
    if (j.companyCell === from) j.companyCell = to;
  }
}

export function removeHouseUpgrades(city: CityState, cell: number): void {
  const state = city.progress?.construction;
  if (!state) return;
  delete state.upgrades[cell];
  state.jobs = state.jobs.filter((j) => j.houseCell !== cell);
}

export function moveHouseUpgrades(city: CityState, from: number, to: number): void {
  const state = city.progress?.construction;
  if (!state) return;
  if (state.upgrades[from]) {
    state.upgrades[to] = state.upgrades[from];
    delete state.upgrades[from];
  }
  for (const j of state.jobs) {
    if (j.houseCell === from) j.houseCell = to;
  }
}

export function houseUpgradesAt(city: CityState, cell: number): readonly HouseUpgradeId[] {
  return city.progress?.construction?.upgrades[cell] ?? [];
}

export function hasHouseUpgrade(city: CityState, cell: number, upgrade: HouseUpgradeId): boolean {
  return houseUpgradesAt(city, cell).includes(upgrade);
}

export function houseJobsAt(city: CityState, cell: number): ConstructionJob[] {
  const state = city.progress?.construction;
  if (!state) return [];
  return state.jobs.filter((j) => j.houseCell === cell && j.status !== "returning");
}

export function constructionVehicles(city: CityState): readonly ConstructionJob[] {
  return city.progress?.construction?.jobs ?? [];
}

export function totalConstructionWorkers(city: CityState): number {
  const state = city.progress?.construction;
  if (!state) return 0;
  let total = 0;
  for (const c of state.companies) {
    if (city.services[c.cell] === ServiceKind.Construction) total += c.workers;
  }
  return total;
}

export function activeConstructionJobsCount(city: CityState, companyCell?: number): number {
  const state = city.progress?.construction;
  if (!state) return 0;
  let n = 0;
  for (const j of state.jobs) {
    if (j.status === "returning") continue;
    if (companyCell === undefined || j.companyCell === companyCell) n += 1;
  }
  return n;
}

export interface ConstructionCapacitySummary {
  companyCount: number;
  firstCompanyCell: number | null;
  totalWorkers: number;
  busyWorkers: number;
  freeWorkers: number;
  totalCompleted: number;
  status: "no_company" | "no_workers" | "all_busy" | "ready";
}

export function constructionCapacity(city: CityState): ConstructionCapacitySummary {
  const state = constructionOf(city);
  let companyCount = 0;
  let firstCompanyCell: number | null = null;
  let totalWorkers = 0;
  for (const i of cellsWith(city.services, ServiceKind.Construction)) {
    companyCount += 1;
    if (firstCompanyCell === null) firstCompanyCell = i;
    const rec = state.companies.find((c) => c.cell === i);
    totalWorkers += rec?.workers ?? 0;
  }
  const busyWorkers = activeConstructionJobsCount(city);
  const freeWorkers = Math.max(0, totalWorkers - busyWorkers);
  const status: ConstructionCapacitySummary["status"] =
    companyCount === 0
      ? "no_company"
      : totalWorkers === 0
        ? "no_workers"
        : freeWorkers === 0
          ? "all_busy"
          : "ready";
  return {
    companyCount,
    firstCompanyCell,
    totalWorkers,
    busyWorkers,
    freeWorkers,
    totalCompleted: state.totalCompleted,
    status,
  };
}

export function constructionWorkerUpkeep(city: CityState): number {
  return totalConstructionWorkers(city) * WORKER_UPKEEP;
}

export function houseUpgradeRentBonus(city: CityState, cell: number): number {
  const list = houseUpgradesAt(city, cell);
  let bonus = 0;
  for (const id of list) bonus += HOUSE_UPGRADES[id].rentBonus;
  return bonus;
}

export function houseUpgradeMoodBonus(city: CityState, cell: number): number {
  const list = houseUpgradesAt(city, cell);
  let bonus = 0;
  for (const id of list) bonus += HOUSE_UPGRADES[id].moodBonus;
  return bonus;
}

export function solarPowerCapacity(city: CityState): number {
  const state = city.progress?.construction;
  if (!state) return 0;
  let total = 0;
  for (const [key, list] of Object.entries(state.upgrades)) {
    const cell = Number(key);
    if (city.zones[cell] !== Zone.Residential || city.levels[cell] <= 0) continue;
    if (list.includes("solar")) total += HOUSE_UPGRADES.solar.powerGen;
  }
  return total;
}

export function greenhouseFoodProduction(city: CityState): number {
  const state = city.progress?.construction;
  if (!state) return 0;
  let total = 0;
  for (const [key, list] of Object.entries(state.upgrades)) {
    const cell = Number(key);
    if (city.zones[cell] !== Zone.Residential || city.levels[cell] <= 0) continue;
    if (list.includes("greenhouse")) total += HOUSE_UPGRADES.greenhouse.foodGen;
  }
  return total;
}

export function completedHouseUpgradesCount(city: CityState): number {
  const state = city.progress?.construction;
  if (!state) return 0;
  let count = 0;
  for (const [key, list] of Object.entries(state.upgrades)) {
    const cell = Number(key);
    if (city.zones[cell] === Zone.Residential && city.levels[cell] > 0) count += list.length;
  }
  return count;
}

export function applyConstructionCommand(
  city: CityState,
  index: number,
  action: "hire" | "fire",
): ApplyResult {
  if (index < 0 || index >= city.services.length || city.services[index] !== ServiceKind.Construction) {
    return { ok: false, reason: "invalid", spent: 0, applied: [], rejected: [index] };
  }
  const state = ensureConstruction(city);
  let company = state.companies.find((c) => c.cell === index);
  if (!company) {
    company = { cell: index, workers: 0, completed: 0 };
    state.companies.push(company);
  }
  if (action === "hire") {
    if (company.workers >= MAX_WORKERS_PER_COMPANY) {
      return { ok: false, reason: "full", spent: 0, applied: [], rejected: [index] };
    }
    if (city.funds < WORKER_HIRE_COST) {
      return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [index] };
    }
    city.funds -= WORKER_HIRE_COST;
    company.workers += 1;
    city.revision += 1;
    return { ok: true, spent: WORKER_HIRE_COST, applied: [index], rejected: [] };
  }
  if (company.workers <= 0) {
    return { ok: false, reason: "empty", spent: 0, applied: [], rejected: [index] };
  }
  const activeHere = activeConstructionJobsCount(city, index);
  if (company.workers <= activeHere) {
    return { ok: false, reason: "busy", spent: 0, applied: [], rejected: [index] };
  }
  company.workers -= 1;
  city.revision += 1;
  return { ok: true, spent: 0, applied: [index], rejected: [] };
}

export function applyHouseUpgradeCommand(
  city: CityState,
  index: number,
  upgrade: HouseUpgradeId,
): ApplyResult {
  if (
    index < 0 ||
    index >= city.zones.length ||
    city.zones[index] !== Zone.Residential ||
    city.levels[index] <= 0 ||
    !isHouseUpgradeId(upgrade)
  ) {
    return { ok: false, reason: "invalid", spent: 0, applied: [], rejected: [index] };
  }
  const state = syncConstructionCompanies(city);
  if (!state || state.companies.length === 0) {
    return { ok: false, reason: "no_company", spent: 0, applied: [], rejected: [index] };
  }
  const existing = state.upgrades[index] ?? [];
  if (existing.includes(upgrade)) {
    return { ok: false, reason: "owned", spent: 0, applied: [], rejected: [index] };
  }
  if (state.jobs.some((j) => j.houseCell === index && j.upgrade === upgrade && j.status !== "returning")) {
    return { ok: false, reason: "building", spent: 0, applied: [], rejected: [index] };
  }
  // Find a company with a free worker (prefer nearest to house).
  const hx = index % city.width;
  const hy = Math.floor(index / city.width);
  let chosen: ConstructionCompany | null = null;
  let bestDist = Infinity;
  let anyWorkers = false;
  for (const comp of state.companies) {
    if (comp.workers > 0) anyWorkers = true;
    const busy = activeConstructionJobsCount(city, comp.cell);
    if (busy >= comp.workers) continue;
    const cx = comp.cell % city.width;
    const cy = Math.floor(comp.cell / city.width);
    const d = Math.abs(cx - hx) + Math.abs(cy - hy);
    if (d < bestDist) {
      bestDist = d;
      chosen = comp;
    }
  }
  if (!anyWorkers) {
    return { ok: false, reason: "no_workers", spent: 0, applied: [], rejected: [index] };
  }
  if (!chosen) {
    return { ok: false, reason: "all_busy", spent: 0, applied: [], rejected: [index] };
  }
  const meta = HOUSE_UPGRADES[upgrade];
  if (city.funds < meta.cost) {
    return { ok: false, reason: "funds", spent: 0, applied: [], rejected: [index] };
  }
  const woodHave = city.wood ?? 0;
  if (meta.woodCost > 0 && woodHave < meta.woodCost) {
    return { ok: false, reason: "wood", spent: 0, applied: [], rejected: [index] };
  }
  city.funds -= meta.cost;
  if (meta.woodCost > 0) city.wood = Math.max(0, Math.min(WOOD_STOCK_MAX, woodHave - meta.woodCost));

  const id = state.nextJobId++;
  const workerName = WORKER_NAMES[(chosen.cell * 3 + id) % WORKER_NAMES.length]!;
  const route = findRoadPath(city, chosen.cell, index);
  const hasRoute = !!route && route.length > 0;
  state.jobs.push({
    id,
    companyCell: chosen.cell,
    houseCell: index,
    upgrade,
    workerName,
    startedTick: city.tick,
    totalTicks: meta.buildTicks,
    progress: 0,
    status: hasRoute ? "driving_to_site" : "building",
    path: hasRoute ? route : undefined,
    pathStep: 0,
    parkCell: hasRoute ? route[route.length - 1] : undefined,
  });
  city.revision += 1;
  return { ok: true, spent: meta.cost, applied: [index], rejected: [] };
}

export function stepConstruction(city: CityState): void {
  const state = syncConstructionCompanies(city);
  if (!state || state.jobs.length === 0) return;

  const remaining: ConstructionJob[] = [];
  for (const job of state.jobs) {
    const status = job.status ?? "building";
    if (status === "returning") {
      if (city.services[job.companyCell] !== ServiceKind.Construction || !job.path || job.path.length <= 1) {
        continue;
      }
      job.pathStep = (job.pathStep ?? 0) + CONSTRUCTION_VAN_CELLS_PER_TICK;
      if (job.pathStep < job.path.length - 1) {
        remaining.push(job);
      }
      continue;
    }

    // Drop active job if house or company disappeared.
    if (
      city.zones[job.houseCell] !== Zone.Residential ||
      city.levels[job.houseCell] <= 0 ||
      city.services[job.companyCell] !== ServiceKind.Construction
    ) {
      continue;
    }

    if (status === "driving_to_site") {
      if (!job.path || job.path.length <= 1) {
        job.status = "building";
        job.pathStep = 0;
        remaining.push(job);
        continue;
      }
      job.pathStep = (job.pathStep ?? 0) + CONSTRUCTION_VAN_CELLS_PER_TICK;
      if (job.pathStep >= job.path.length - 1) {
        job.pathStep = job.path.length - 1;
        job.parkCell = job.path[job.path.length - 1];
        job.status = "building";
        city.revision += 1;
      }
      remaining.push(job);
      continue;
    }

    const phaseBefore = constructionJobPhase(job);
    job.progress = Math.min(job.totalTicks, job.progress + 1);
    if (job.progress >= job.totalTicks) {
      const list = state.upgrades[job.houseCell] ?? [];
      if (!list.includes(job.upgrade)) {
        list.push(job.upgrade);
        state.upgrades[job.houseCell] = list;
      }
      state.totalCompleted += 1;
      const comp = state.companies.find((c) => c.cell === job.companyCell);
      if (comp) comp.completed += 1;
      city.revision += 1;

      const returnPath =
        job.path && job.path.length > 1
          ? [...job.path].reverse()
          : findRoadPath(city, job.houseCell, job.companyCell);
      if (returnPath && returnPath.length > 1) {
        job.status = "returning";
        job.path = returnPath;
        job.pathStep = 0;
        remaining.push(job);
      }
    } else {
      if (constructionJobPhase(job) !== phaseBefore) city.revision += 1;
      remaining.push(job);
    }
  }
  state.jobs = remaining;
}

export interface ConstructionCompanyReport {
  cell: number;
  workers: number;
  maxWorkers: number;
  busyWorkers: number;
  freeWorkers: number;
  completed: number;
  hireCost: number;
  upkeep: number;
  canHire: boolean;
  canFire: boolean;
  jobs: ConstructionJob[];
}

export function constructionCompanyReport(city: CityState, cell: number): ConstructionCompanyReport | null {
  if (city.services[cell] !== ServiceKind.Construction) return null;
  const state = constructionOf(city);
  const comp = state.companies.find((c) => c.cell === cell) ?? { cell, workers: 0, completed: 0 };
  const jobs = state.jobs.filter((j) => j.companyCell === cell && j.status !== "returning");
  const busyWorkers = jobs.length;
  const freeWorkers = Math.max(0, comp.workers - busyWorkers);
  return {
    cell,
    workers: comp.workers,
    maxWorkers: MAX_WORKERS_PER_COMPANY,
    busyWorkers,
    freeWorkers,
    completed: comp.completed,
    hireCost: WORKER_HIRE_COST,
    upkeep: comp.workers * WORKER_UPKEEP,
    canHire: comp.workers < MAX_WORKERS_PER_COMPANY && city.funds >= WORKER_HIRE_COST,
    canFire: comp.workers > busyWorkers,
    jobs,
  };
}
