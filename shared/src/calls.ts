/** Fires, injured people and thieves: when they come, how they end. Seldom, and never expensive. Driven in client/src/walk/dutyRide.ts. */
import { isBridge, isRoad } from "./city.ts";
import { cellCoords, cellIndex, inBounds } from "./grid.ts";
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

/** Called every tick. */
export function stepCalls(city: CityState, people: (city: CityState) => number): void {
  const calls = city.progress?.calls;
  if (calls) {
    for (const call of [...calls.list]) {
      const gone = call.kind === "fire" ? city.levels[call.cell] === 0 : !isRoad(city, call.cell);
      if (gone) calls.list = calls.list.filter((one) => one !== call);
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
