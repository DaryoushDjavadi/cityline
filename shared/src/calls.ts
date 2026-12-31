/** Fires, injured people and thieves: when they come, how they end. Seldom, and never expensive. Driven in client/src/walk/dutyRide.ts. */
import { isBridge, isRoad } from "./city.ts";
import { cellCoords, cellIndex, cellToWorld, inBounds } from "./grid.ts";
import { CALLS_MAX, HOSE_MAX, type CallBoard, type CallKind, type CallOp, type CityCall } from "./callState.ts";
import { ensureProgress } from "./progressState.ts";
import { nextRand } from "./sim.ts";
import { ServiceKind, Zone, type ApplyResult, type CityState } from "./types.ts";

export * from "./callState.ts";

export interface CallInfo { name: string; /** Building whose crew deals with it by itself. */ crew: number; station: string; vehicle: string; ticks: number; pay: number; loss: number }
export const CALL_INFO: Readonly<Record<CallKind, CallInfo>> = {
  fire: { name: "Brand", crew: ServiceKind.Fire, station: "Feuerwache", vehicle: "Löschzug", ticks: 420, pay: 1_500, loss: 1_200 },
  rescue: { name: "Notruf", crew: ServiceKind.Clinic, station: "Klinik", vehicle: "Rettungswagen", ticks: 420, pay: 1_200, loss: 0 },
  thief: { name: "Diebstahl", crew: ServiceKind.Police, station: "Polizeiwache", vehicle: "Streifenwagen", ticks: 420, pay: 1_300, loss: 500 },
};
/** One tick is half a second: about every 17 to 25 minutes. */
const GAP = 2_050;
const GAP_SPAN = 950;
const FOLK = 60;

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

const besideRoad = (city: CityState, index: number): boolean => {
  const { x, y } = cellCoords(city, index);
  return SIDES.some(([dx, dy]) => inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy)));
};

/** Where one of these could happen. */
function spots(city: CityState, kind: CallKind): number[] {
  const out: number[] = [];
  if (kind === "fire") {
    for (let i = 0; i < city.levels.length; i += 1) if (city.levels[i]! > 0 && city.zones[i] !== Zone.None && city.zones[i] !== Zone.Mine && besideRoad(city, i)) out.push(i);
    return out;
  }
  for (let i = 0; i < city.roads.length; i += 1) {
    if (!isRoad(city, i) || isBridge(city, i)) continue;
    const { x, y } = cellCoords(city, i);
    if (SIDES.some(([dx, dy]) => inBounds(city, x + dx, y + dy) && city.levels[cellIndex(city, x + dx, y + dy)]! > 0)) out.push(i);
  }
  return out;
}

const board = (city: CityState): CallBoard => (ensureProgress(city).calls ??= { next: city.tick + GAP, list: [] });

/** Null when there is no place for it. */
export function openCall(city: CityState, kind: CallKind, drill = false): CityCall | null {
  const calls = board(city);
  if (calls.list.length >= CALLS_MAX) return null;
  const free = spots(city, kind).filter((cell) => !calls.list.some((call) => call.cell === cell));
  if (free.length === 0) return null;
  const id = Math.max(0, calls.last?.id ?? 0, ...calls.list.map((call) => call.id)) + 1;
  const call: CityCall = { id, kind, cell: free[Math.floor(nextRand(city) * free.length) % free.length]!, from: city.tick, until: city.tick + CALL_INFO[kind].ticks, left: 100, ...(drill ? { drill: true as const } : {}) };
  calls.list.push(call);
  city.revision += 1;
  return call;
}

function end(city: CityState, call: CityCall, how: "player" | "crew" | "lost"): number {
  const calls = board(city);
  const info = CALL_INFO[call.kind];
  const pay = call.drill || city.relaxed ? 0 : how === "player" ? info.pay : how === "lost" ? -Math.min(info.loss, Math.round(city.funds * 0.05)) : 0;
  calls.list = calls.list.filter((one) => one.id !== call.id);
  calls.last = { id: call.id, kind: call.kind, how, cell: call.cell, pay };
  city.funds = Math.max(0, Math.min(50_000_000, city.funds + pay));
  city.revision += 1;
  return pay;
}

export function applyCall(city: CityState, op: CallOp): ApplyResult {
  const no: ApplyResult = { ok: false, reason: "rejected", spent: 0, applied: [], rejected: [] };
  const done = (cell: number): ApplyResult => ({ ok: true, spent: 0, applied: [cell], rejected: [] });
  if (op.act === "start") {
    // One of a kind is enough: whoever asks gets sent to the one that is going on
    if (city.progress?.calls?.list.some((call) => call.kind === op.kind)) return no;
    const call = openCall(city, op.kind, true);
    return call ? done(call.cell) : no;
  }
  const call = city.progress?.calls?.list.find((one) => one.id === op.id);
  if (!call) return no;
  if (op.act === "busy") {
    // At most five minutes longer than it lasts anyway
    call.until = Math.max(call.until, Math.min(city.tick + 90, call.from + CALL_INFO[call.kind].ticks + 600));
    return done(call.cell);
  }
  if (op.act === "hose") {
    if (call.kind !== "fire") return no;
    call.left = Math.max(0, Math.round((call.left - Math.min(HOSE_MAX, op.amount)) * 10) / 10);
    // Nobody loses the house while water is on it
    call.until = Math.max(call.until, city.tick + 40);
    if (call.left <= 0) end(city, call, "player");
    else city.revision += 1;
    return done(call.cell);
  }
  if (call.kind === "fire") return no;
  end(city, call, "player");
  return done(call.cell);
}

/**
 * The crew of the city on its way: worked out from the station, the place of the call and its start,
 * so every client sees the same drive without anything new in the save.
 */
export interface CrewPlan {
  /** The station the vehicle starts from. */
  station: number;
  /** Road cells from the station to the call, both ends included. */
  way: number[];
  /** Ticks per road cell. */
  pace: number;
  /** Ticks after the start of the call: arrival, and when the crew is done. */
  arrive: number;
  done: number;
}

const CREW_PACE = 1.2;
/** Long ways are driven faster, so that the crew is always done before the call runs out. */
const CREW_LEG = 170;
const SPRAY_TICKS = 36;
const LOAD_TICKS = 10;
const POLICE_TICKS = 24;

const roadsAround = (city: CityState, cell: number): number[] => {
  const out: number[] = [];
  if (isRoad(city, cell)) out.push(cell);
  const { x, y } = cellCoords(city, cell);
  for (const [dx, dy] of SIDES) if (inBounds(city, x + dx, y + dy) && isRoad(city, cellIndex(city, x + dx, y + dy))) out.push(cellIndex(city, x + dx, y + dy));
  return out;
};

const crewPlans = new WeakMap<CityState, Map<number, { key: string; plan: CrewPlan | null }>>();

/** Null when the city has no station of this kind, or no road leads from it to the call. */
export function crewPlan(city: CityState, call: CityCall): CrewPlan | null {
  const stations: number[] = [];
  const crew = CALL_INFO[call.kind].crew;
  for (let i = 0; i < city.services.length; i += 1) if (city.services[i] === crew) stations.push(i);
  let roads = 0;
  for (let i = 0; i < city.roads.length; i += 1) if (isRoad(city, i)) roads += 1;
  const key = call.kind + ":" + call.cell + ":" + stations.join(".") + ":" + roads;
  let cache = crewPlans.get(city);
  if (!cache) crewPlans.set(city, (cache = new Map()));
  const known = cache.get(call.id);
  if (known && known.key === key) return known.plan;
  const plan = stations.length > 0 ? planCrew(city, call, stations) : null;
  if (cache.size > 12) cache.clear();
  cache.set(call.id, { key, plan });
  return plan;
}

function planCrew(city: CityState, call: CityCall, stations: readonly number[]): CrewPlan | null {
  const goals = roadsAround(city, call.cell);
  if (goals.length === 0) return null;
  // Breadth first from the call outwards, so the nearest station wins
  const prev = new Map<number, number>();
  const queue: number[] = [];
  for (const goal of goals) if (!prev.has(goal)) { prev.set(goal, -1); queue.push(goal); }
  const home = new Map<number, number>();
  for (const station of stations) for (const road of roadsAround(city, station)) if (!home.has(road)) home.set(road, station);
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head]!;
    const station = home.get(at);
    if (station !== undefined) {
      const way: number[] = [];
      for (let cell = at; cell >= 0; cell = prev.get(cell)!) way.push(cell);
      way.reverse();
      const steps = Math.max(1, way.length - 1);
      const pace = Math.min(CREW_PACE, CREW_LEG / steps);
      const arrive = Math.max(4, Math.round(steps * pace));
      const done = call.kind === "fire" ? arrive + SPRAY_TICKS : call.kind === "thief" ? arrive + POLICE_TICKS : arrive * 2 + LOAD_TICKS;
      return { station, way, pace: arrive / steps, arrive, done };
    }
    const { x, y } = cellCoords(city, at);
    for (const [dx, dy] of SIDES) {
      if (!inBounds(city, x + dx, y + dy)) continue;
      const next = cellIndex(city, x + dx, y + dy);
      if (prev.has(next) || !isRoad(city, next)) continue;
      prev.set(next, at);
      queue.push(next);
    }
  }
  return null;
}

export type CrewPhase = "drive" | "work" | "back";
export interface CrewPose { x: number; z: number; yaw: number; phase: CrewPhase; /** Fire: 0 … 1 of the spraying. */ spray: number }

const middleOf = (city: CityState, cell: number): { x: number; z: number } => {
  const { x, y } = cellCoords(city, cell);
  return cellToWorld(city, x, y);
};

/** Where the vehicle is this many ticks (fractions allowed) after the call began. */
export function crewPose(city: CityState, call: CityCall, plan: CrewPlan, age: number): CrewPose {
  const steps = Math.max(1, plan.way.length - 1);
  const along = (cells: number): { x: number; z: number; yaw: number } => {
    const c = Math.max(0, Math.min(steps, cells));
    const i = Math.min(steps - 1, Math.floor(c));
    const a = middleOf(city, plan.way[i]!);
    // A station right beside the call has a way of one cell: stay there instead of reading past the end
    const next = plan.way[Math.min(steps, i + 1)];
    const b = next === undefined ? a : middleOf(city, next);
    const f = c - i;
    const yaw = a.x === b.x && a.z === b.z ? 0 : Math.atan2(b.x - a.x, b.z - a.z);
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw };
  };
  if (age < plan.arrive) return { ...along(age / plan.pace), phase: "drive", spray: 0 };
  if (call.kind === "rescue" && age >= plan.arrive + LOAD_TICKS) {
    const back = Math.min(steps, (age - plan.arrive - LOAD_TICKS) / plan.pace);
    const at = along(steps - back);
    return { ...at, yaw: at.yaw + Math.PI, phase: "back", spray: 0 };
  }
  const end = along(steps);
  // Parked: a little to the right of the lane
  const spray = call.kind === "fire" ? Math.max(0, Math.min(1, (age - plan.arrive) / Math.max(1, plan.done - plan.arrive))) : 0;
  return { x: end.x + Math.cos(end.yaw) * 2.2, z: end.z - Math.sin(end.yaw) * 2.2, yaw: end.yaw, phase: "work", spray };
}

/** The crew has arrived and finished, before the call would have run out. */
function crewDone(city: CityState, call: CityCall): boolean {
  if (!call.drill && !city.services.includes(CALL_INFO[call.kind].crew)) return false;
  const plan = crewPlan(city, call);
  if (!plan) return false;
  const age = city.tick - call.from;
  if (call.kind === "fire" && age > plan.arrive) {
    // The fire shrinks while the crew sprays, unless somebody was faster
    const left = Math.round(Math.max(0, 100 * (1 - (age - plan.arrive) / Math.max(1, plan.done - plan.arrive))) * 10) / 10;
    if (left < call.left) {
      call.left = left;
      city.revision += 1;
    }
  }
  return age >= plan.done;
}

/** Called every tick. */
export function stepCalls(city: CityState, people: (city: CityState) => number): void {
  const calls = city.progress?.calls;
  if (calls) {
    for (const call of [...calls.list]) {
      const gone = call.kind === "fire" ? city.levels[call.cell] === 0 : !isRoad(city, call.cell);
      if (gone) calls.list = calls.list.filter((one) => one !== call);
      else if (crewDone(city, call)) end(city, call, "crew");
      else if (city.tick >= call.until) end(city, call, call.drill || city.services.includes(CALL_INFO[call.kind].crew) ? "crew" : "lost");
    }
    if (city.tick < calls.next) return;
  } else {
    if (city.tick % 50 === 0) board(city);
    return;
  }
  calls.next = city.tick + GAP + Math.floor(nextRand(city) * GAP_SPAN);
  if (calls.list.length > 0 || people(city) < FOLK) return;
  const kinds: CallKind[] = ["fire", "thief", ...(city.services.includes(ServiceKind.Clinic) ? ["rescue" as const] : [])];
  openCall(city, kinds[Math.floor(nextRand(city) * kinds.length) % kinds.length]!);
}
