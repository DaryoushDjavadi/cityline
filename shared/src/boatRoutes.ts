/** Routes for the wakeboard boat: named rounds on the water, each with its own floating obstacles. */
import { smoothPath, type SmoothPath } from "./smoothPath.ts";
import { CABLE_LENGTH, CABLE_MASTS, cablePath, cleanCable, type CableSetup } from "./cablePark.ts";

export const WAKE_KINDS = ["kicker", "big", "slider", "rail", "rainbow", "table", "uprail", "rooftop", "flatbar"] as const;
export type WakeKind = (typeof WAKE_KINDS)[number];

export interface WakeShape { name: string; blurb: string; length: number; width: number; height: number; ramp: number }

export const WAKE_SHAPES: Record<WakeKind, WakeShape> = {
  kicker: { name: "Kicker", blurb: "Schwimmende Schanze für Sprünge und Spins.", length: 6.4, width: 4.6, height: 1.9, ramp: 0 },
  big: { name: "Großer Kicker", blurb: "Lang und hoch: viel Zeit in der Luft für Saltos.", length: 9.6, width: 5.4, height: 2.9, ramp: 0 },
  slider: { name: "Slider", blurb: "Breite Box zum Rutschen, leichter Einstieg.", length: 15, width: 2.6, height: 0.8, ramp: 3 },
  rail: { name: "Rail", blurb: "Schmales Rohr mit kurzer Rampe, für genaue Slides.", length: 18, width: 1.7, height: 1.05, ramp: 2.6 },
  rainbow: { name: "Regenbogen", blurb: "Gebogenes Rail, oben ist der beste Absprung.", length: 17, width: 1.9, height: 2.1, ramp: 0 },
  table: { name: "Tisch", blurb: "Hoch, gerade und wieder runter: breite Rampe von beiden Seiten.", length: 17, width: 4.4, height: 1.5, ramp: 5 },
  uprail: { name: "A-Frame Rail", blurb: "Hoch, gerade oben drüber und wieder runter: perfekt für Grind-Wechsel am Knick.", length: 18, width: 1.8, height: 1.45, ramp: 5.8 },
  rooftop: { name: "Rooftop-Box", blurb: "Breite Dach-Box mit Rampe, Plateau und Abfahrt für Ollie-180-Kombos.", length: 17, width: 3.2, height: 1.35, ramp: 5.5 },
  flatbar: { name: "Flach-Rail", blurb: "Langes, niedriges Rohr von beiden Seiten: ideal zum Üben von Boardslide und 50-50.", length: 14, width: 1.6, height: 0.72, ramp: 2.1 },
};

export const isKicker = (kind: WakeKind): boolean => kind === "kicker" || kind === "big";

/** Height of the deck at a share of its length. */
export function deckHeight(kind: WakeKind, along: number): number {
  if (along < 0 || along > 1) return 0;
  const shape = WAKE_SHAPES[kind];
  if (isKicker(kind)) return shape.height * Math.pow(along, 1.5);
  if (kind === "rainbow") return shape.height * Math.pow(Math.sin(along * Math.PI), 0.8);
  // A-frame up-flat-down obstacles (table, uprail, rooftop) and two-way flatbar come down again
  const twoWay = kind === "table" || kind === "uprail" || kind === "rooftop" || kind === "flatbar";
  const metres = (twoWay ? Math.min(along, 1 - along) : along) * shape.length;
  const s = Math.min(1, metres / shape.ramp);
  return shape.height * s * s * (3 - 2 * s);
}

export interface BoatRoute {
  id: number;
  name: string;
  /** Anchor points x, z, … of a closed round. */
  points: number[];
  /** Obstacles: x, z, yaw, kind (index of WAKE_KINDS), … */
  pieces: number[];
  /** Set = no boat but a cable park: the points are its masts (cablePark.ts). */
  cable?: CableSetup;
}

export const ROUTES_MAX = 12;
export const ROUTE_MIN_POINTS = 3;
export const ROUTE_MAX_POINTS = 28;
export const ROUTE_MAX_PIECES = 24;
export const ROUTE_LENGTH = { min: 150, max: 3200 } as const;
/** Metres beside the boat's way where the rider passes on a taut rope, and the widest they get. */
export const ROPE_LANE = 10.8;
export const ROPE_REACH = 15;

const MAX = 1500;
const round = (v: number): number => Math.round(v * 100) / 100;

function numbers(raw: unknown, stride: number, most: number): number[] | null {
  if (!Array.isArray(raw) || raw.length % stride !== 0 || raw.length / stride > most) return null;
  return raw.every((v) => typeof v === "number" && Math.abs(v) <= MAX) ? (raw as number[]).map(round) : null;
}

export function cleanRoute(raw: unknown): BoatRoute | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, name } = raw as Record<string, unknown>;
  if (!Number.isInteger(id) || (id as number) < 1 || (id as number) > 9999 || typeof name !== "string") return null;
  const text = name.replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 28);
  const points = numbers((raw as BoatRoute).points, 2, ROUTE_MAX_POINTS);
  const pieces = numbers((raw as BoatRoute).pieces ?? [], 4, ROUTE_MAX_PIECES);
  if (!text || !points || !pieces || points.length < ROUTE_MIN_POINTS * 2) return null;
  for (let i = 3; i < pieces.length; i += 4) if (!WAKE_KINDS[pieces[i]!]) return null;
  const setup = (raw as BoatRoute).cable;
  if (setup === undefined || setup === null) return { id: id as number, name: text, points, pieces };
  const cable = cleanCable(setup);
  return cable && points.length <= CABLE_MASTS.max * 2 ? { id: id as number, name: text, points, pieces, cable } : null;
}

export function cleanRoutes(raw: unknown): BoatRoute[] {
  const seen = new Set<number>();
  return (Array.isArray(raw) ? raw : []).map(cleanRoute).filter((route): route is BoatRoute => route !== null && !seen.has(route.id) && !!seen.add(route.id)).slice(0, ROUTES_MAX);
}

export const freeRouteId = (list: readonly BoatRoute[]): number => list.reduce((most, route) => Math.max(most, route.id), 0) + 1;

const paths = new WeakMap<readonly number[], SmoothPath>();

/** The way of the boat; kept as long as the points stay the same array. */
export function routePath(points: readonly number[]): SmoothPath {
  let path = paths.get(points);
  if (!path) paths.set(points, (path = smoothPath(points, true, 4)));
  return path;
}

export interface RouteProblem { text: string; x: number; z: number }

/** What is wrong with a round. `wet` says whether a place has enough water around it. */
export function routeProblem(points: readonly number[], pieces: readonly number[], wet: (x: number, z: number, room: number) => boolean, cable = false): RouteProblem | null {
  if (cable) return cableProblem(points, pieces, wet);
  if (points.length < ROUTE_MIN_POINTS * 2) return { text: "Eine Runde braucht mindestens drei Punkte.", x: points[0] ?? 0, z: points[1] ?? 0 };
  const path = routePath(points);
  for (let i = 0; i < path.x.length; i += 1) if (!wet(path.x[i]!, path.z[i]!, 4)) return { text: "Hier läuft das Boot auf Grund.", x: path.x[i]!, z: path.z[i]! };
  for (let i = 0; i < pieces.length; i += 4) if (!wet(pieces[i]!, pieces[i + 1]!, 4)) return { text: "Ein Hindernis liegt nicht im Wasser.", x: pieces[i]!, z: pieces[i + 1]! };
  if (path.length < ROUTE_LENGTH.min) return { text: "Die Runde ist zu klein, zieh die Punkte weiter auseinander.", x: points[0]!, z: points[1]! };
  if (path.length > ROUTE_LENGTH.max) return { text: "Die Runde ist zu lang.", x: points[0]!, z: points[1]! };
  return null;
}

function cableProblem(points: readonly number[], pieces: readonly number[], wet: (x: number, z: number, room: number) => boolean): RouteProblem | null {
  const at = { x: points[0] ?? 0, z: points[1] ?? 0 };
  const n = points.length / 2;
  if (n < CABLE_MASTS.min) return { text: "Die Anlage braucht mindestens drei Masten.", ...at };
  if (n > CABLE_MASTS.max) return { text: `Mehr als ${CABLE_MASTS.max} Masten gehen nicht.`, ...at };
  for (let i = 0; i < n; i += 1) {
    const [x, z] = [points[i * 2]!, points[i * 2 + 1]!];
    if (!wet(x, z, 2)) return { text: "Ein Mast steht nicht im Wasser.", x, z };
    const j = (i + 1) % n;
    if (Math.hypot(points[j * 2]! - x, points[j * 2 + 1]! - z) < 30) return { text: "Zwei Masten stehen zu dicht beieinander.", x, z };
  }
  const path = cablePath(points);
  for (let i = 0; i < path.x.length; i += 1) if (!wet(path.x[i]!, path.z[i]!, 4)) return { text: "Hier ist Land unter dem Seil.", x: path.x[i]!, z: path.z[i]! };
  for (let i = 0; i < pieces.length; i += 4) if (!wet(pieces[i]!, pieces[i + 1]!, 4)) return { text: "Ein Hindernis liegt nicht im Wasser.", x: pieces[i]!, z: pieces[i + 1]! };
  if (path.length < CABLE_LENGTH.min) return { text: "Die Anlage ist zu klein, zieh die Masten weiter auseinander.", ...at };
  return path.length > CABLE_LENGTH.max ? { text: "Das Seil ist zu lang.", ...at } : null;
}

/** The list after adding, changing (same id) or removing; null = not possible. */
export function changeRoutes(list: readonly BoatRoute[], id: number, route: BoatRoute | null, wet: (x: number, z: number, room: number) => boolean): BoatRoute[] | null {
  const known = list.some((entry) => entry.id === id);
  if (!route) return known ? list.filter((entry) => entry.id !== id) : null;
  if (route.id !== id || (!known && list.length >= ROUTES_MAX) || routeProblem(route.points, route.pieces, wet, !!route.cable)) return null;
  return known ? list.map((entry) => (entry.id === id ? route : entry)) : [...list, route];
}
