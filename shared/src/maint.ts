/**
 * Wartung und Pannen (RCT3): rides wear out and can break down. Mechaniker walk to broken rides and
 * repair them, and inspect every ride on the interval set for it. Without a mechanic an emergency
 * service comes (slower, costs money), so an older park never stays closed for good.
 * Everything is deterministic (tick + ride id) and pure data, so the server, the solo worker and
 * every coop client agree. Fotopunkt data lives here too.
 */
import { PHOTO_PRICE_MAX, type RideState } from "./park.ts";

/** A Fotopunkt on a ride: `at` = track piece (coasters) or 0 (flat rides), `price` per photo in €. */
export interface RidePhoto {
  at: number;
  price: number;
  /** Totals: photos sold and € earned. */
  sold?: number;
  revenue?: number;
}

/** Maintenance fields every ride (coaster or flat ride) can carry. All optional: old saves have none. */
export interface RideCare {
  /** 0–100, grows while the ride runs, drops at every inspection or repair. */
  wear?: number;
  /** Tick when the ride broke down; missing = in order. */
  broken?: number;
  /** Index into INSPECT_TICKS; missing = INSPECT_DEFAULT. */
  insp?: number;
  /** Tick of the last inspection or repair. */
  serviced?: number;
  photo?: RidePhoto;
}

export const PHOTO_COST = 450;
export const PHOTO_REFUND = 0.5;

/** Inspection intervals in ticks (0 = never). One tick is half a second; a park day has 600. */
export const INSPECT_TICKS = [0, 240, 360, 600, 960] as const;
export const INSPECT_LABEL = ["nie", "alle 2 Min.", "alle 3 Min.", "alle 5 Min.", "alle 8 Min."] as const;
export const INSPECT_DEFAULT = 3;

export const WEAR_STEP = 0.1;
/** Wear points left after an inspection / a repair, as a share of what there was. */
export const WEAR_AFTER_INSPECT = 0.3;
export const WEAR_AFTER_REPAIR = 0.15;
/** Mechanic work on the ride, in ticks. */
export const WORK_REPAIR = 36;
export const WORK_INSPECT = 20;
/** No mechanic (or none can reach it): the emergency service repairs after this many ticks for this fee. */
export const EMERGENCY_TICKS = 120;
export const EMERGENCY_FEE = 250;

export interface MechJob {
  ride: number;
  /** Index into zoo.mechanics. */
  mech: number;
  start: number;
  /** Ticks to walk one way, then work, then the walk home (busy until all three are over). */
  travel: number;
  work: number;
  /** True = repairing a breakdown, false = inspection. */
  fix: boolean;
  /** The work is done (ride serviced); the mechanic is still walking back. */
  done?: boolean;
}

export const inspectIndex = (care: RideCare): number =>
  typeof care.insp === "number" && Number.isInteger(care.insp) && care.insp >= 0 && care.insp < INSPECT_TICKS.length ? care.insp : INSPECT_DEFAULT;
export const inspectTicks = (care: RideCare): number => INSPECT_TICKS[inspectIndex(care)];
export const isBroken = (care: RideCare): boolean => typeof care.broken === "number" && care.broken > 0;
export const wearOf = (care: RideCare): number => (typeof care.wear === "number" && Number.isFinite(care.wear) ? Math.max(0, Math.min(100, care.wear)) : 0);

/** Chance per zoo step that a running ride breaks down: a tiny base plus a rising curve once it is worn. */
export function breakChance(wear: number): number {
  return 0.0004 + (wear > 25 ? Math.pow((wear - 25) / 75, 2) * 0.01 : 0);
}

/** Cleaned maintenance fields of a stored ride (drops anything odd). `maxPiece` bounds the Fotopunkt position. */
export function cleanRideCare(raw: unknown, maxPiece: number): RideCare {
  const out: RideCare = {};
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Partial<RideCare>;
  const int = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
  if (typeof r.wear === "number" && Number.isFinite(r.wear) && r.wear > 0) out.wear = Math.round(Math.min(100, r.wear) * 100) / 100;
  if (int(r.broken, 1, 0x7fffffff)) out.broken = r.broken;
  if (int(r.insp, 0, INSPECT_TICKS.length - 1) && r.insp !== INSPECT_DEFAULT) out.insp = r.insp;
  if (int(r.serviced, 1, 0x7fffffff)) out.serviced = r.serviced;
  const p = r.photo;
  if (p && typeof p === "object" && int(p.at, 0, Math.max(0, maxPiece)) && int(p.price, 0, PHOTO_PRICE_MAX)) {
    out.photo = { at: p.at, price: p.price };
    if (typeof p.sold === "number" && Number.isFinite(p.sold) && p.sold > 0) out.photo.sold = Math.round(p.sold * 100) / 100;
    if (typeof p.revenue === "number" && Number.isFinite(p.revenue) && p.revenue > 0) out.photo.revenue = Math.round(p.revenue * 100) / 100;
  }
  return out;
}

export function cleanJobs(raw: unknown, rideIds: Set<number>, mechanics: number): MechJob[] {
  if (!Array.isArray(raw)) return [];
  const out: MechJob[] = [];
  const int = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
  for (const entry of raw.slice(0, 16)) {
    if (!entry || typeof entry !== "object") continue;
    const j = entry as Partial<MechJob>;
    if (!int(j.ride, 0, 0x7fffffff) || !rideIds.has(j.ride) || !int(j.mech, 0, Math.max(0, mechanics - 1)) || mechanics <= 0) continue;
    if (!int(j.start, 0, 0x7fffffff) || !int(j.travel, 1, 400) || !int(j.work, 1, 400)) continue;
    if (out.some((job) => job.mech === j.mech)) continue;
    out.push({ ride: j.ride, mech: j.mech, start: j.start, travel: j.travel, work: j.work, fix: j.fix === true, ...(j.done ? { done: true } : {}) });
  }
  return out;
}

/** Where a job stands at `tick`: walking out, working, walking home. */
export function jobPhase(job: MechJob, tick: number): "out" | "work" | "back" | "over" {
  const t = tick - job.start;
  if (t < job.travel) return "out";
  if (t < job.travel + job.work) return "work";
  if (t < job.travel * 2 + job.work) return "back";
  return "over";
}

export type RideCareStatus = "ok" | "broken" | "repair" | "inspect";

/** One word for the panel: in order, broken (nobody on the way), being repaired / a mechanic on the way, or being inspected. */
export function careStatus(care: RideCare & { id: number }, jobs: MechJob[] | undefined, tick: number): RideCareStatus {
  const job = (jobs ?? []).find((entry) => entry.ride === care.id && !entry.done && jobPhase(entry, tick) !== "over");
  if (isBroken(care)) return job ? "repair" : "broken";
  return job ? "inspect" : "ok";
}

/** Ticks until the next inspection of a ride is due (0 = due now, −1 = never). */
export function inspectionIn(care: RideCare, tick: number): number {
  const every = inspectTicks(care);
  if (every <= 0) return -1;
  return Math.max(0, (care.serviced ?? tick) + every - tick);
}

export interface MaintRide extends RideCare {
  id: number;
  name: string;
  state: RideState;
}

export interface MaintZoo {
  coasters?: MaintRide[];
  flats?: MaintRide[];
  mechanics?: string[];
  jobs?: MechJob[];
}

export interface MaintContext {
  tick: number;
  /** 0…1 for the ride id and a salt. */
  rand: (...parts: number[]) => number;
  /** Walking distance in tiles from the entrance to the ride, −1 when no mechanic can get there. */
  distance: (rideId: number) => number;
  /** Pay from the city purse; false when there is not enough money. */
  pay: (amount: number) => boolean;
}

/** One zoo step of wear, breakdowns, jobs and inspections. Returns a short notice for the player (or null). */
export function stepMaintenance(zoo: MaintZoo, ctx: MaintContext): string | null {
  const { tick } = ctx;
  const rides = [...(zoo.coasters ?? []), ...(zoo.flats ?? [])];
  if (rides.length === 0) {
    if (zoo.jobs?.length) delete zoo.jobs;
    return null;
  }
  const mechanics = zoo.mechanics?.length ?? 0;
  let note: string | null = null;
  const jobs = (zoo.jobs ??= []);

  // 1. Finish work, release mechanics that are home again.
  for (let i = jobs.length - 1; i >= 0; i -= 1) {
    const job = jobs[i];
    const ride = rides.find((entry) => entry.id === job.ride);
    if (!ride || job.mech >= mechanics) {
      jobs.splice(i, 1);
      continue;
    }
    const phase = jobPhase(job, tick);
    if (!job.done && (phase === "back" || phase === "over")) {
      job.done = true;
      service(ride, tick, job.fix);
      if (job.fix) note = `${ride.name} ist repariert und läuft wieder.`;
    }
    if (phase === "over") jobs.splice(i, 1);
  }

  // 2. Wear and breakdowns of running rides.
  for (const ride of rides) {
    if (ride.serviced === undefined) ride.serviced = tick;
    if (isBroken(ride) || ride.state !== "open") continue;
    const wear = Math.min(100, wearOf(ride) + WEAR_STEP);
    ride.wear = Math.round(wear * 100) / 100;
    if (ctx.rand(71, ride.id, tick) < breakChance(wear)) {
      ride.broken = Math.max(1, tick);
      note = `${ride.name} ist defekt!`;
    }
  }

  // 3. Send free mechanics: broken rides first (oldest first), then due inspections.
  const busy = new Set(jobs.map((job) => job.mech));
  const targeted = new Set(jobs.map((job) => job.ride));
  const free: number[] = [];
  for (let m = 0; m < mechanics; m += 1) if (!busy.has(m)) free.push(m);
  const wanted: { ride: MaintRide; fix: boolean; since: number }[] = [];
  for (const ride of rides) {
    if (targeted.has(ride.id)) continue;
    if (isBroken(ride)) wanted.push({ ride, fix: true, since: ride.broken! });
    else {
      const every = inspectTicks(ride);
      if (every > 0 && ride.state === "open" && tick - (ride.serviced ?? tick) >= every) wanted.push({ ride, fix: false, since: (ride.serviced ?? tick) + every });
    }
  }
  wanted.sort((a, b) => Number(b.fix) - Number(a.fix) || a.since - b.since || a.ride.id - b.ride.id);
  for (const want of wanted) {
    if (free.length === 0) break;
    const d = ctx.distance(want.ride.id);
    if (d < 0) continue;
    const mech = free.shift()!;
    jobs.push({ ride: want.ride.id, mech, start: tick, travel: Math.max(2, Math.ceil(d * 1.3) + 1), work: want.fix ? WORK_REPAIR : WORK_INSPECT, fix: want.fix });
    targeted.add(want.ride.id);
  }

  // 4. Emergency service for broken rides nobody is coming to.
  for (const ride of rides) {
    if (!isBroken(ride) || targeted.has(ride.id)) continue;
    const reachable = ctx.distance(ride.id) >= 0;
    if (mechanics > 0 && reachable) continue;
    if (tick - ride.broken! < EMERGENCY_TICKS) continue;
    if (!ctx.pay(EMERGENCY_FEE)) continue;
    service(ride, tick, true);
    note = `Der Notdienst hat ${ride.name} repariert (−${EMERGENCY_FEE} €).`;
  }
  if (jobs.length === 0) delete zoo.jobs;
  return note;
}

function service(ride: MaintRide, tick: number, fix: boolean): void {
  if (fix) delete ride.broken;
  const left = Math.round(wearOf(ride) * (fix ? WEAR_AFTER_REPAIR : WEAR_AFTER_INSPECT) * 100) / 100;
  if (left > 0) ride.wear = left;
  else delete ride.wear;
  ride.serviced = tick;
}

/** Photo income of one step for a Fotopunkt (used by the zoo step: counters on the ride). */
export function addPhotoSale(ride: RideCare, photos: number, revenue: number): void {
  if (!ride.photo || photos <= 0) return;
  ride.photo.sold = Math.round(((ride.photo.sold ?? 0) + photos) * 100) / 100;
  ride.photo.revenue = Math.round(((ride.photo.revenue ?? 0) + revenue) * 100) / 100;
}

/** Best track piece for a new Fotopunkt: the first straight piece after the middle of the track, else any straight, else the middle. */
export function suggestPhotoPiece(pieces: readonly string[]): number {
  if (pieces.length === 0) return 0;
  const mid = Math.floor(pieces.length / 2);
  for (let i = mid; i < pieces.length; i += 1) if (pieces[i] === "straight") return i;
  for (let i = mid - 1; i >= 0; i -= 1) if (pieces[i] === "straight") return i;
  return Math.min(pieces.length - 1, mid);
}

