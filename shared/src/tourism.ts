/**
 * Tourismuszentrum: city building where residents train for park jobs.
 * Trained, not-yet-hired people form the park's staff reserve.
 * Hiring spends reserve (no instant "money for a person"). Without reserve,
 * a job posting takes a few city days until a resident applies.
 * Ranger can be trained and held in reserve; park duty is not in this version.
 */
import { cellsWith } from "./cells.ts";
import { DAY_TICKS } from "./climate.ts";
type AdultRef = { home: number; slot: number; name: string };
type PeopleApi = {
  listAdults: (city: CityState, home: number) => AdultRef[];
  unemployedAdults: (city: CityState) => AdultRef[];
  employeesAt: (city: CityState, workplace: number) => AdultRef[];
};
let peopleApi: PeopleApi | null = null;
/** Called from people.ts after both modules have loaded (avoids a catalog/types cycle). */
export function bindTourismPeople(api: PeopleApi): void {
  peopleApi = api;
}
function listAdults(city: CityState, home: number): AdultRef[] {
  return peopleApi?.listAdults(city, home) ?? [];
}
function unemployedAdults(city: CityState): AdultRef[] {
  return peopleApi?.unemployedAdults(city) ?? [];
}
function employeesAt(city: CityState, workplace: number): AdultRef[] {
  return peopleApi?.employeesAt(city, workplace) ?? [];
}

import { STAFF_ROLE, pickStaffFirstName, type ActKind } from "./park.ts";
import { POST_SLOTS, ServiceKind, type CityState } from "./types.ts";

export const TOURISM_JOBS = 6;
export const TOURISM_TRAIN_DAYS = 3;
export const TOURISM_POST_DAYS = 3;
export const TOURISM_TRAIN_TICKS = TOURISM_TRAIN_DAYS * DAY_TICKS;
export const TOURISM_POST_TICKS = TOURISM_POST_DAYS * DAY_TICKS;

export const TOURISM_ROLES = ["janitor", "artist", "mascot", "ranger"] as const;
export type TourismRole = (typeof TOURISM_ROLES)[number];

export const TOURISM_ROLE_NAME: Record<TourismRole, string> = {
  janitor: STAFF_ROLE.janitor,
  artist: STAFF_ROLE.artist,
  mascot: STAFF_ROLE.mascot,
  ranger: "Ranger",
};

export type ParkHireRole = "janitor" | ActKind;

export interface TourismTrainee {
  home: number;
  slot: number;
  role?: TourismRole;
  /** Tick when training finishes. Missing = no track started yet. */
  readyAt?: number;
}

export interface TourismPoolEntry {
  role: TourismRole;
  name?: string;
  home?: number;
  slot?: number;
}

export interface TourismHired {
  role: ParkHireRole;
  name: string;
  home?: number;
  slot?: number;
}

export interface TourismPosting {
  role: TourismRole;
  started: number;
  readyAt: number;
  status: "waiting" | "applied";
  applicant?: { home: number; slot: number; name: string };
}

export interface TourismState {
  trainees: TourismTrainee[];
  pool: TourismPoolEntry[];
  hired: TourismHired[];
  postings: TourismPosting[];
}

export function isTourism(city: CityState, index: number): boolean {
  return index >= 0 && index < city.services.length && city.services[index] === ServiceKind.Tourism;
}

export function tourismCenters(city: CityState): number[] {
  const out: number[] = [];
  for (const i of cellsWith(city.services, ServiceKind.Tourism)) {
    out.push(i);
  }
  return out;
}

export function isTourismRole(value: unknown): value is TourismRole {
  return value === "janitor" || value === "artist" || value === "mascot" || value === "ranger";
}

export function isParkHireRole(value: unknown): value is ParkHireRole {
  return value === "janitor" || value === "artist" || value === "mascot";
}

export function emptyTourism(): TourismState {
  return { trainees: [], pool: [], hired: [], postings: [] };
}

export function cloneTourism(raw: unknown): TourismState | undefined {
  if (!raw || typeof raw === "string" || typeof raw !== "object") return undefined;
  const t = raw as Partial<TourismState>;
  const trainees = Array.isArray(t.trainees) ? t.trainees.slice(0, 64).map(readTrainee).filter((row): row is TourismTrainee => !!row) : [];
  const pool = Array.isArray(t.pool) ? t.pool.slice(0, 64).map(readPool).filter((row): row is TourismPoolEntry => !!row) : [];
  const hired = Array.isArray(t.hired) ? t.hired.slice(0, 64).map(readHired).filter((row): row is TourismHired => !!row) : [];
  const postings = Array.isArray(t.postings) ? t.postings.slice(0, 8).map(readPosting).filter((row): row is TourismPosting => !!row) : [];
  return { trainees, pool, hired, postings };
}

function readTrainee(row: unknown): TourismTrainee | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Partial<TourismTrainee>;
  if (!Number.isInteger(r.home) || !Number.isInteger(r.slot) || (r.slot as number) < 0 || (r.slot as number) >= POST_SLOTS) return null;
  const out: TourismTrainee = { home: r.home as number, slot: r.slot as number };
  if (isTourismRole(r.role)) out.role = r.role;
  if (typeof r.readyAt === "number" && Number.isFinite(r.readyAt)) out.readyAt = r.readyAt | 0;
  return out;
}

function readPool(row: unknown): TourismPoolEntry | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Partial<TourismPoolEntry>;
  if (!isTourismRole(r.role)) return null;
  const out: TourismPoolEntry = { role: r.role };
  if (typeof r.name === "string" && r.name) out.name = r.name.slice(0, 24);
  if (Number.isInteger(r.home)) out.home = r.home as number;
  if (Number.isInteger(r.slot) && (r.slot as number) >= 0 && (r.slot as number) < POST_SLOTS) out.slot = r.slot as number;
  return out;
}

function readHired(row: unknown): TourismHired | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Partial<TourismHired>;
  if (!isParkHireRole(r.role) || typeof r.name !== "string" || !r.name) return null;
  const out: TourismHired = { role: r.role, name: r.name.slice(0, 24) };
  if (Number.isInteger(r.home)) out.home = r.home as number;
  if (Number.isInteger(r.slot) && (r.slot as number) >= 0 && (r.slot as number) < POST_SLOTS) out.slot = r.slot as number;
  return out;
}

function readPosting(row: unknown): TourismPosting | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Partial<TourismPosting>;
  if (!isTourismRole(r.role) || !Number.isInteger(r.started) || !Number.isInteger(r.readyAt)) return null;
  const out: TourismPosting = {
    role: r.role,
    started: r.started as number,
    readyAt: r.readyAt as number,
    status: r.status === "applied" ? "applied" : "waiting",
  };
  if (r.applicant && typeof r.applicant === "object") {
    const a = r.applicant as { home?: number; slot?: number; name?: string };
    if (Number.isInteger(a.home) && Number.isInteger(a.slot) && typeof a.name === "string" && a.name) {
      out.applicant = { home: a.home as number, slot: a.slot as number, name: a.name.slice(0, 24) };
    }
  }
  return out;
}

export function ensureTourism(city: CityState): TourismState {
  const progress = city.progress;
  if (!progress) return emptyTourism();
  if (!progress.tourism) progress.tourism = emptyTourism();
  return progress.tourism;
}

export function tourismOf(city: CityState): TourismState {
  return city.progress?.tourism ?? emptyTourism();
}

/** Days remaining, rounded up. 0 if due. */
export function daysLeft(readyAt: number, tick: number): number {
  if (tick >= readyAt) return 0;
  return Math.max(1, Math.ceil((readyAt - tick) / DAY_TICKS));
}

function assignedToTourism(city: CityState, home: number, slot: number): boolean {
  const value = city.posts[home * POST_SLOTS + slot] ?? 0;
  if (value <= 0) return false;
  return isTourism(city, value - 1);
}

function samePerson(home?: number, slot?: number, otherHome?: number, otherSlot?: number): boolean {
  return home !== undefined && slot !== undefined && home === otherHome && slot === otherSlot;
}

function isHiredPerson(state: TourismState, home?: number, slot?: number): boolean {
  if (home === undefined || slot === undefined) return false;
  return state.hired.some((row) => samePerson(row.home, row.slot, home, slot));
}

export function traineeReady(row: TourismTrainee, tick: number): boolean {
  return !!row.role && typeof row.readyAt === "number" && tick >= row.readyAt;
}

/** Trained people not currently hired into the park, per role. */
export function reserveCount(city: CityState, role: TourismRole, tick = city.tick): number {
  const state = tourismOf(city);
  let n = 0;
  for (const row of state.trainees) {
    if (row.role === role && traineeReady(row, tick) && !isHiredPerson(state, row.home, row.slot)) n += 1;
  }
  for (const row of state.pool) {
    if (row.role === role && !isHiredPerson(state, row.home, row.slot)) n += 1;
  }
  return n;
}

export function reserveByRole(city: CityState, tick = city.tick): Record<TourismRole, number> {
  return {
    janitor: reserveCount(city, "janitor", tick),
    artist: reserveCount(city, "artist", tick),
    mascot: reserveCount(city, "mascot", tick),
    ranger: reserveCount(city, "ranger", tick),
  };
}

export function postingFor(city: CityState, role: TourismRole): TourismPosting | undefined {
  return tourismOf(city).postings.find((row) => row.role === role);
}

export function onTourismHired(city: CityState, home: number, slot: number): void {
  if (!assignedToTourism(city, home, slot)) return;
  const state = ensureTourism(city);
  if (state.trainees.some((row) => row.home === home && row.slot === slot)) return;
  state.trainees.push({ home, slot });
}

export function setTourismTrack(city: CityState, home: number, slot: number, role: TourismRole): { ok: boolean; reason?: string } {
  if (!assignedToTourism(city, home, slot)) return { ok: false, reason: "rejected" };
  const state = ensureTourism(city);
  let row = state.trainees.find((entry) => entry.home === home && entry.slot === slot);
  if (!row) {
    row = { home, slot };
    state.trainees.push(row);
  }
  if (row.role === role && (traineeReady(row, city.tick) || typeof row.readyAt === "number")) {
    if (row.role === role && traineeReady(row, city.tick)) return { ok: true };
    if (row.role === role && typeof row.readyAt === "number" && city.tick < row.readyAt) return { ok: true };
  }
  row.role = role;
  row.readyAt = city.tick + TOURISM_TRAIN_TICKS;
  city.revision += 1;
  return { ok: true };
}

/**
 * Test helper: put trained, not-yet-hired people into the reserve (no house required).
 * Hiring still picks a unique park first name when the entry has none.
 */
export function grantReserve(city: CityState, role: TourismRole, count: number, names?: string[]): void {
  if (!city.progress) return;
  const state = ensureTourism(city);
  for (let i = 0; i < count; i += 1) {
    const name = names?.[i];
    state.pool.push(name ? { role, name } : { role });
  }
  city.revision += 1;
}

interface ReservePick {
  role: TourismRole;
  name?: string;
  home?: number;
  slot?: number;
  from: "trainee" | "pool";
}

function takeReserve(city: CityState, role: TourismRole): ReservePick | null {
  const state = ensureTourism(city);
  const tick = city.tick;
  const traineeAt = state.trainees.findIndex((row) => row.role === role && traineeReady(row, tick) && !isHiredPerson(state, row.home, row.slot));
  if (traineeAt >= 0) {
    const row = state.trainees[traineeAt]!;
    state.trainees.splice(traineeAt, 1);
    // Free the training seat so someone else can train.
    const mark = city.posts[row.home * POST_SLOTS + row.slot] ?? 0;
    if (mark > 0 && isTourism(city, mark - 1)) city.posts[row.home * POST_SLOTS + row.slot] = 0;
    return { role, home: row.home, slot: row.slot, from: "trainee" };
  }
  const poolAt = state.pool.findIndex((row) => row.role === role && !isHiredPerson(state, row.home, row.slot));
  if (poolAt >= 0) {
    const row = state.pool[poolAt]!;
    state.pool.splice(poolAt, 1);
    return { role, name: row.name, home: row.home, slot: row.slot, from: "pool" };
  }
  return null;
}

function firstNameOf(city: CityState, home?: number, slot?: number, fallback?: string): string | undefined {
  if (fallback && fallback.trim()) return fallback.trim().split(/\s+/)[0];
  if (home === undefined || slot === undefined) return undefined;
  const adult = listAdults(city, home).find((entry) => entry.slot === slot);
  if (!adult) return undefined;
  return adult.name.trim().split(/\s+/)[0];
}

export function consumeReserveForHire(city: CityState, role: ParkHireRole, usedNames: string[]): { name: string; home?: number; slot?: number } | null {
  const pick = takeReserve(city, role);
  if (!pick) return null;
  const wanted = firstNameOf(city, pick.home, pick.slot, pick.name);
  const name = wanted && !usedNames.includes(wanted) ? wanted : pickStaffFirstName(usedNames, usedNames.length);
  const link: TourismHired = { role, name };
  if (pick.home !== undefined) link.home = pick.home;
  if (pick.slot !== undefined) link.slot = pick.slot;
  ensureTourism(city).hired.push(link);
  // If a posting for this role had this applicant, drop it.
  const state = ensureTourism(city);
  state.postings = state.postings.filter((row) => {
    if (row.role !== role) return true;
    if (row.status === "applied" && samePerson(row.applicant?.home, row.applicant?.slot, pick.home, pick.slot)) return false;
    if (row.status === "applied" && !row.applicant && pick.from === "pool") return false;
    return row.status !== "applied" || !samePerson(row.applicant?.home, row.applicant?.slot, pick.home, pick.slot);
  });
  // After hiring from an "applied" posting with no remaining reserve from that applicant, close it.
  const leftover = postingFor(city, role);
  if (leftover?.status === "applied" && reserveCount(city, role) === 0) {
    state.postings = state.postings.filter((row) => row !== leftover);
  }
  city.revision += 1;
  return { name, home: link.home, slot: link.slot };
}

/** Fired or resigned park staff go back to the reserve. */
export function returnToReserve(city: CityState, role: ParkHireRole, name: string): void {
  const state = ensureTourism(city);
  const at = state.hired.findIndex((row) => row.role === role && row.name === name);
  const link = at >= 0 ? state.hired[at] : undefined;
  if (at >= 0) state.hired.splice(at, 1);
  const entry: TourismPoolEntry = { role, name };
  if (link?.home !== undefined) entry.home = link.home;
  if (link?.slot !== undefined) entry.slot = link.slot;
  state.pool.push(entry);
  city.revision += 1;
}

export function startPosting(city: CityState, role: TourismRole): { ok: boolean; reason?: string } {
  if (role === "ranger") return { ok: false, reason: "ranger_later" };
  if (!city.progress) return { ok: false, reason: "rejected" };
  const state = ensureTourism(city);
  if (state.postings.some((row) => row.role === role)) return { ok: false, reason: "posting_busy" };
  if (reserveCount(city, role) > 0) return { ok: false, reason: "has_reserve" };
  state.postings.push({
    role,
    started: city.tick,
    readyAt: city.tick + TOURISM_POST_TICKS,
    status: "waiting",
  });
  city.revision += 1;
  return { ok: true };
}

export function cancelPosting(city: CityState, role: TourismRole): { ok: boolean; reason?: string } {
  const state = ensureTourism(city);
  const before = state.postings.length;
  state.postings = state.postings.filter((row) => row.role !== role);
  if (state.postings.length === before) return { ok: false, reason: "posting_none" };
  city.revision += 1;
  return { ok: true };
}

function busyCitizen(city: CityState, home: number, slot: number): boolean {
  const state = tourismOf(city);
  if (state.trainees.some((row) => row.home === home && row.slot === slot)) return true;
  if (state.pool.some((row) => samePerson(row.home, row.slot, home, slot))) return true;
  if (state.hired.some((row) => samePerson(row.home, row.slot, home, slot))) return true;
  if (state.postings.some((row) => samePerson(row.applicant?.home, row.applicant?.slot, home, slot))) return true;
  return assignedToTourism(city, home, slot);
}

function pickApplicant(city: CityState): AdultRef | null {
  const free = unemployedAdults(city).filter((adult) => !busyCitizen(city, adult.home, adult.slot));
  if (free.length === 0) return null;
  return free[0] ?? null;
}

function tryFillPosting(city: CityState, row: TourismPosting): void {
  if (row.role === "ranger") return;
  if (row.status === "applied") return;
  if (city.tick < row.readyAt) return;
  const adult = pickApplicant(city);
  if (!adult) return;
  const name = adult.name.trim().split(/\s+/)[0] || adult.name;
  row.status = "applied";
  row.applicant = { home: adult.home, slot: adult.slot, name };
  // Applicant enters the reserve immediately; the park still has to click Einstellen.
  ensureTourism(city).pool.push({ role: row.role, name, home: adult.home, slot: adult.slot });
}

export function stepTourism(city: CityState): void {
  if (!city.progress?.tourism && tourismCenters(city).length === 0) return;
  const state = ensureTourism(city);
  // Ranger may be trained and held in reserve, but a leftover Stellenausschreibung
  // must never fill or hire a ranger into the park.
  const rangerPosts = state.postings.filter((row) => row.role === "ranger");
  if (rangerPosts.length) {
    state.postings = state.postings.filter((row) => row.role !== "ranger");
    city.revision += 1;
  }
  // Drop or convert trainees who no longer work at a centre.
  const kept: TourismTrainee[] = [];
  for (const row of state.trainees) {
    if (assignedToTourism(city, row.home, row.slot)) {
      kept.push(row);
      continue;
    }
    if (traineeReady(row, city.tick) && row.role && !isHiredPerson(state, row.home, row.slot)) {
      const adult = listAdults(city, row.home).find((entry) => entry.slot === row.slot);
      state.pool.push({
        role: row.role,
        name: adult?.name.trim().split(/\s+/)[0] ?? adult?.name,
        home: row.home,
        slot: row.slot,
      });
    }
  }
  state.trainees = kept;
  // Discover newly assigned workers.
  for (const center of tourismCenters(city)) {
    for (const adult of employeesAt(city, center)) {
      onTourismHired(city, adult.home, adult.slot);
    }
  }
  for (const row of state.postings) tryFillPosting(city, row);
}

export function postingLabel(row: TourismPosting, tick: number): string {
  const role = TOURISM_ROLE_NAME[row.role];
  if (row.status === "applied") {
    const who = row.applicant?.name;
    return who ? `Bewerbung: ${who} (${role}) — einstellen` : `Bewerbung für ${role} — einstellen`;
  }
  if (tick >= row.readyAt) return `Ausschreibung ${role}: wartet auf einen freien Bewohner`;
  const days = daysLeft(row.readyAt, tick);
  return `Ausschreibung ${role}: noch ${days} ${days === 1 ? "Tag" : "Tage"}`;
}

export function traineeLabel(row: TourismTrainee, tick: number): string {
  if (!row.role) return "Noch keine Ausbildung gewählt";
  const role = TOURISM_ROLE_NAME[row.role];
  if (traineeReady(row, tick)) return `Reserve ${role} (ausgebildet)`;
  if (typeof row.readyAt === "number") {
    const days = daysLeft(row.readyAt, tick);
    return `Ausbildung ${role}: noch ${days} ${days === 1 ? "Tag" : "Tage"}`;
  }
  return `Ausbildung ${role}`;
}

export interface TourismStaffPartition<T extends { home: number; slot: number }> {
  pending: { staff: T; trainee: TourismTrainee | undefined }[];
  trainedCounts: Record<TourismRole, number>;
  trainedTotal: number;
  trainedSummary: string | null;
}

const SHORT_ROLE_LABEL: Record<TourismRole, string> = {
  janitor: "Hausmeister",
  artist: "Künstler",
  mascot: "Maskottchen",
  ranger: "Ranger",
};

/** 0.197: Split Tourismuszentrum staff into untrained/in-training rows vs. already-trained reserve summary. */
export function partitionTourismStaff<T extends { home: number; slot: number }>(
  staff: readonly T[],
  trainees: readonly TourismTrainee[],
  tick: number,
): TourismStaffPartition<T> {
  const pending: { staff: T; trainee: TourismTrainee | undefined }[] = [];
  const trainedCounts: Record<TourismRole, number> = { janitor: 0, artist: 0, mascot: 0, ranger: 0 };
  let trainedTotal = 0;
  for (const person of staff) {
    const row = trainees.find((entry) => entry.home === person.home && entry.slot === person.slot);
    if (row && row.role && traineeReady(row, tick)) {
      trainedCounts[row.role] += 1;
      trainedTotal += 1;
    } else {
      pending.push({ staff: person, trainee: row });
    }
  }
  const parts: string[] = [];
  for (const role of ["janitor", "artist", "mascot", "ranger"] as const) {
    if (trainedCounts[role] > 0) parts.push(`${trainedCounts[role]} ${SHORT_ROLE_LABEL[role]}`);
  }
  const trainedSummary = trainedTotal > 0 ? `Ausgebildet: ${parts.join(" · ")}` : null;
  return { pending, trainedCounts, trainedTotal, trainedSummary };
}

export type TourismCommand =
  | { type: "tourism"; action: "track"; home: number; slot: number; role: TourismRole }
  | { type: "tourism"; action: "post"; role: TourismRole }
  | { type: "tourism"; action: "postcancel"; role: TourismRole };

export function applyTourismCommand(city: CityState, command: TourismCommand): { ok: boolean; reason?: string; spent: number; applied: number[]; rejected: number[] } {
  const fail = (reason: string) => ({ ok: false, reason, spent: 0, applied: [] as number[], rejected: [] as number[] });
  if (command.action === "track") {
    const result = setTourismTrack(city, command.home, command.slot, command.role);
    if (!result.ok) return fail(result.reason ?? "rejected");
    return { ok: true, spent: 0, applied: [command.home], rejected: [] };
  }
  if (command.action === "post") {
    const result = startPosting(city, command.role);
    if (!result.ok) return fail(result.reason ?? "rejected");
    return { ok: true, spent: 0, applied: [], rejected: [] };
  }
  const result = cancelPosting(city, command.role);
  if (!result.ok) return fail(result.reason ?? "rejected");
  return { ok: true, spent: 0, applied: [], rejected: [] };
}

export type HireActionKind = "hire" | "post" | "wait" | "applied" | "full" | "ranger";

export function hireAction(city: CityState, role: TourismRole, hired: number, max: number, tick = city.tick): {
  kind: HireActionKind;
  label: string;
  title: string;
  enabled: boolean;
  reserve: number;
  posting?: TourismPosting;
} {
  const reserve = reserveCount(city, role, tick);
  const posting = postingFor(city, role);
  const name = TOURISM_ROLE_NAME[role];
  if (role === "ranger") {
    const base = "Ranger kannst du ausbilden und in der Reserve halten. Der Einsatz im Park folgt später.";
    const label = reserve > 0 ? `Ranger · Einsatz folgt · Reserve ${reserve}` : "Ranger · Einsatz folgt";
    return { kind: "ranger", label, title: base, enabled: false, reserve };
  }
  if (hired >= max) {
    return { kind: "full", label: `${name} · ${hired}/${max} voll`, title: `Mehr ${name} braucht der Park nicht.`, enabled: false, reserve, posting };
  }
  if (reserve > 0) {
    return {
      kind: "hire",
      label: `${name} einstellen · Reserve ${reserve} · ${hired}/${max}`,
      title: `Jemand aus der Reserve wird sofort eingestellt. Unterhalt bleibt. Einstellen kostet kein extra Geld.`,
      enabled: true,
      reserve,
      posting,
    };
  }
  if (posting?.status === "applied") {
    return {
      kind: "applied",
      label: postingLabel(posting, tick) + ` · ${hired}/${max}`,
      title: "Die Bewerbung steht. Einstellen übernimmt die Person aus der Reserve.",
      enabled: true,
      reserve: reserveCount(city, role, tick),
      posting,
    };
  }
  if (posting) {
    return {
      kind: "wait",
      label: postingLabel(posting, tick),
      title: "Die Ausschreibung läuft. Sie liefert nicht sofort jemanden.",
      enabled: false,
      reserve,
      posting,
    };
  }
  return {
    kind: "post",
    label: `${name} ausschreiben · ${hired}/${max}`,
    title: "Keine Reserve. Eine Stellenausschreibung dauert 3 Tage, dann bewirbt sich ein Bewohner der Stadt.",
    enabled: true,
    reserve,
  };
}
