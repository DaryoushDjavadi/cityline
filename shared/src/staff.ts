/**
 * Park staff roster: wages, training and thoughts. Defaults match today's day rates
 * (Hausmeister 150 €, Straßenkünstler 120 €, Maskottchen 180 €). Missing save fields
 * mean those defaults, so old parks do not change.
 */
import { DAY_TICKS } from "./climate.ts";
import { ACT_INFO, JANITOR, STAFF_ROLE, staffLabel, type ActKind, type ParkAct } from "./park.ts";

export type StaffRole = "janitor" | ActKind;

/** Zoo steps in one park day (DAY_TICKS / ZOO_EVERY). */
export const STAFF_PER_DAY = DAY_TICKS / 4;
/** Wage as a share of the role's default day rate. */
export const WAGE_STEPS = [0.6, 0.8, 1, 1.2, 1.4] as const;
export const SKILL_MAX = 2;
/** One park day away. */
export const TRAIN_TICKS = DAY_TICKS;
/** Two default day-wages: 300 / 240 / 360 €. */
export const TRAIN_COST: Record<StaffRole, number> = { janitor: 300, artist: 240, mascot: 360 };
export const SKILL_NAME = ["ungeschult", "geschult", "gut geschult"] as const;

export interface StaffProps {
  wage?: number;
  skill?: number;
  trainUntil?: number;
}

export type ParkActState = ParkAct & StaffProps;

export interface StaffEntry {
  role: StaffRole;
  name: string;
  label: string;
  wage: number;
  wageDay: number;
  skill: number;
  trainUntil?: number;
  training: boolean;
  tile?: number;
  index: number;
}

export type ThoughtKind = "wunsch" | "lob" | "status";
export interface StaffThought {
  kind: ThoughtKind;
  text: string;
}

export const defaultWage = (role: StaffRole): number => (role === "janitor" ? JANITOR.upkeep : ACT_INFO[role].upkeep);

const snap = (value: number): number => Math.round(value * 100) / 100;

export function wageOf(role: StaffRole, stored?: number): number {
  const fallback = defaultWage(role);
  if (typeof stored !== "number" || !Number.isFinite(stored) || stored <= 0) return fallback;
  let best = fallback;
  let bestDist = Infinity;
  for (const step of WAGE_STEPS) {
    const wage = snap(fallback * step);
    const dist = Math.abs(wage - stored);
    if (dist < bestDist) {
      best = wage;
      bestDist = dist;
    }
  }
  return best;
}

export function wageFactor(role: StaffRole, stored?: number): number {
  return snap(wageOf(role, stored) / defaultWage(role));
}

export function wageIndex(role: StaffRole, stored?: number): number {
  const factor = wageFactor(role, stored);
  let best = 2;
  let bestDist = Infinity;
  for (let i = 0; i < WAGE_STEPS.length; i += 1) {
    const dist = Math.abs(WAGE_STEPS[i] - factor);
    if (dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

export function wageAt(role: StaffRole, index: number): number {
  const i = Math.max(0, Math.min(WAGE_STEPS.length - 1, index));
  return snap(defaultWage(role) * WAGE_STEPS[i]);
}

export function nextWage(role: StaffRole, stored: number | undefined, dir: 1 | -1): number | null {
  const next = wageIndex(role, stored) + dir;
  if (next < 0 || next >= WAGE_STEPS.length) return null;
  return wageAt(role, next);
}

export function skillOf(stored?: number): number {
  if (typeof stored !== "number" || !Number.isFinite(stored)) return 0;
  return Math.max(0, Math.min(SKILL_MAX, Math.round(stored)));
}

export function isTraining(until: number | undefined, tick: number): boolean {
  return typeof until === "number" && Number.isFinite(until) && until > tick;
}

export function listStaff(zoo: {
  janitors?: number;
  janitorNames?: string[];
  janitorWage?: number[];
  janitorSkill?: number[];
  janitorTrain?: number[];
  acts?: ParkActState[];
}, tick: number): StaffEntry[] {
  const out: StaffEntry[] = [];
  const names = zoo.janitorNames ?? [];
  const count = Math.min(JANITOR.max, zoo.janitors ?? names.length);
  for (let i = 0; i < count; i += 1) {
    const name = names[i];
    if (!name) continue;
    const wage = wageOf("janitor", zoo.janitorWage?.[i]);
    const trainUntil = zoo.janitorTrain?.[i];
    out.push({
      role: "janitor",
      name,
      label: staffLabel("janitor", name),
      wage,
      wageDay: Math.round(wage * STAFF_PER_DAY),
      skill: skillOf(zoo.janitorSkill?.[i]),
      trainUntil: isTraining(trainUntil, tick) ? trainUntil : undefined,
      training: isTraining(trainUntil, tick),
      index: i,
    });
  }
  for (let i = 0; i < (zoo.acts ?? []).length; i += 1) {
    const act = zoo.acts![i];
    const wage = wageOf(act.kind, act.wage);
    out.push({
      role: act.kind,
      name: act.name,
      label: staffLabel(act.kind, act.name),
      wage,
      wageDay: Math.round(wage * STAFF_PER_DAY),
      skill: skillOf(act.skill),
      trainUntil: isTraining(act.trainUntil, tick) ? act.trainUntil : undefined,
      training: isTraining(act.trainUntil, tick),
      tile: act.tile,
      index: i,
    });
  }
  return out;
}

/** How much of a full job this person does (1 = today's untrained default). 0 while in training. */
export function workFactor(entry: StaffEntry): number {
  if (entry.training) return 0;
  const wage = entry.wage / defaultWage(entry.role);
  const wageWork = wage >= 1 ? 1 + (wage - 1) * 0.6 : 0.5 + wage * 0.5;
  return wageWork * (1 + 0.35 * entry.skill);
}

/** Act mood multiplier. 1 at default wage and no training. */
export function moodFactor(entry: StaffEntry): number {
  if (entry.training) return 0;
  const wage = entry.wage / defaultWage(entry.role);
  const wageMood = wage >= 1 ? 1 + (wage - 1) * 0.4 : 0.6 + wage * 0.4;
  return wageMood * (1 + 0.2 * entry.skill);
}

export function janitorSweepCount(entry: StaffEntry, tick: number, salt: number): number {
  const eff = workFactor(entry);
  if (eff <= 0) return 0;
  const whole = Math.floor(eff);
  const frac = eff - whole;
  let h = Math.imul(tick ^ 0x51ed270b, 0x85ebca6b) ^ Math.imul(salt + 0x2545f491, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  const extra = ((h >>> 0) % 1000) < frac * 1000 ? 1 : 0;
  return Math.min(3, whole + extra);
}

/** Chance to resign at the end of a park day (0 at default wage or while training). */
export function quitChance(entry: StaffEntry): number {
  if (entry.training) return 0;
  const factor = entry.wage / defaultWage(entry.role);
  if (factor >= 0.99) return 0;
  if (factor <= 0.61) return 0.22;
  if (factor <= 0.81) return 0.08;
  return 0;
}

export function staffThoughts(entry: StaffEntry, ctx: { litter: number; visitors: number }): StaffThought[] {
  if (entry.training) return [{ kind: "status", text: "Ich bin in der Schulung und komme nach einem Parktag wieder." }];
  const out: StaffThought[] = [];
  const factor = entry.wage / defaultWage(entry.role);
  if (factor <= 0.61) out.push({ kind: "wunsch", text: "Der Lohn ist zu niedrig. So mache ich nicht lange mit." });
  else if (factor <= 0.81) out.push({ kind: "wunsch", text: "Ein bisschen mehr Lohn wäre fair." });
  else if (factor >= 1.39) out.push({ kind: "lob", text: "Guter Lohn — so arbeite ich gern." });
  else if (factor >= 1.19) out.push({ kind: "lob", text: "Mit dem Lohn bin ich zufrieden." });
  if (entry.role === "janitor") {
    if (ctx.litter >= 0.5) out.push({ kind: "wunsch", text: "Hier liegt zu viel Müll, ich komme kaum hinterher." });
    else if (ctx.litter <= 0.05) out.push({ kind: "lob", text: "Die Wege sind ordentlich, das Fegen lohnt sich." });
    else if (ctx.litter >= 0.2) out.push({ kind: "status", text: "Es gibt etwas zu fegen, das schaffe ich." });
  } else if (ctx.visitors >= 40) out.push({ kind: "lob", text: "Viele Gäste heute — die Show kommt gut an." });
  else if (ctx.visitors <= 8) out.push({ kind: "wunsch", text: "Heute ist wenig los, ein paar mehr Gäste wären schön." });
  else out.push({ kind: "status", text: "Die Gäste bleiben stehen und schauen zu." });
  if (entry.skill >= 2) out.push({ kind: "lob", text: "Die Schulungen haben mir viel gebracht." });
  else if (entry.skill >= 1) out.push({ kind: "lob", text: "Die Schulung hat geholfen." });
  if (out.length === 0) out.push({ kind: "status", text: "Alles in Ordnung." });
  return out.slice(0, 3);
}

export const roleOf = (role: StaffRole): string => STAFF_ROLE[role];
