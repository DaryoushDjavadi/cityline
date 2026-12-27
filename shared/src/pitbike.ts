/**
 * 0.203: 85-ccm-Pitbike-Strecke (Motocross) im Erlebnispark.
 * Pure, deterministic track layout, piece validation, prefab blueprints, auto-close, and RCT3-style ratings.
 */
import {
  PARK_SIZE,
  PARK_TILE,
  PARK_TILES,
  TILE,
  inPark,
  parkIndex,
  parkXY,
  tileAt,
  type ParkHabitatRef,
  type ParkState,
  type RideRef,
  type RideState,
} from "./park.ts";

export type PitbikePieceKind =
  | "straight"
  | "left"
  | "right"
  | "bermL"
  | "bermR"
  | "stepup"
  | "kicker"
  | "tabletop"
  | "whoops";

export const PITBIKE_PIECE_KINDS: PitbikePieceKind[] = [
  "straight",
  "left",
  "right",
  "bermL",
  "bermR",
  "stepup",
  "kicker",
  "tabletop",
  "whoops",
];

export interface PitbikePieceInfo {
  name: string;
  short: string;
  cost: number;
  len: number;
  turn: -1 | 0 | 1;
  bank: number;
  blurb: string;
}

export const PITBIKE_PIECE_INFO: Record<PitbikePieceKind, PitbikePieceInfo> = {
  straight: { name: "Gerade", short: "Gerade", cost: 90, len: 2, turn: 0, bank: 0, blurb: "Schnelle Lehm-Gerade zum Beschleunigen." },
  left: { name: "Kurve Links", short: "Kurve L", cost: 130, len: 2, turn: -1, bank: 0.08, blurb: "Flache 90°-Linkskurve mit Reifenstapeln." },
  right: { name: "Kurve Rechts", short: "Kurve R", cost: 130, len: 2, turn: 1, bank: -0.08, blurb: "Flache 90°-Rechtskurve mit Reifenstapeln." },
  bermL: { name: "Steilkurve Links", short: "Anlieger L", cost: 190, len: 2, turn: -1, bank: 0.44, blurb: "Hoher Lehm-Anlieger links für volles Kurventempo." },
  bermR: { name: "Steilkurve Rechts", short: "Anlieger R", cost: 190, len: 2, turn: 1, bank: -0.44, blurb: "Hoher Lehm-Anlieger rechts für volles Kurventempo." },
  stepup: { name: "Step-Up", short: "Step-Up", cost: 240, len: 3, turn: 0, bank: 0, blurb: "Steiler Absprung auf ein erhöhtes Landedeck." },
  kicker: { name: "Kicker / Double", short: "Double", cost: 260, len: 3, turn: 0, bank: 0, blurb: "Klassischer Motocross-Doppelsprung mit Airtime für Whips." },
  tabletop: { name: "Tabletop", short: "Tabletop", cost: 250, len: 3, turn: 0, bank: 0, blurb: "Langer Tabletop-Sprung mit sauberer Landezone." },
  whoops: { name: "Whoops / Waschbrett", short: "Whoops", cost: 220, len: 3, turn: 0, bank: 0, blurb: "Rhythmisches Waschbrett mit 5 schnellen Bodenwellen." },
};

export const PITBIKE_START_COST = 1200;
export const PITBIKE_DEFAULT_PRICE = 14;
export const PITBIKE_MAX_PIECES = 64;
export const PITBIKE_MAX_TRACKS = 6;
export const PITBIKE_MAX_QUEUE = 12;
export const PITBIKE_QUEUE_COST = 35;
export const PITBIKE_UPKEEP = 2.4;

export const PITBIKE_COLORS = [0xd94b26, 0x2a86d6, 0x3ca844, 0xe6b822, 0xc93535, 0x262c34];

export interface PitbikeTrack {
  id: number;
  name: string;
  start: number;
  dir: number;
  pieces: PitbikePieceKind[];
  state: RideState;
  price: number;
  color: number;
  riders: number;
  revenue: number;
  queue?: number[];
}

export interface PitbikeSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  bank: number;
  dist: number;
  piece: PitbikePieceKind | "start";
  launch: number;
}

export interface PitbikeLayout {
  tiles: number[];
  samples: PitbikeSample[];
  totalLength: number;
  closed: boolean;
  valid: boolean;
  endX: number;
  endY: number;
  endDir: number;
  jumps: number;
  berms: number;
  whoops: number;
  access: number[];
}

export interface PitbikeRatings {
  excitement: number;
  intensity: number;
  nausea: number;
  lapSeconds: number;
  fairPrice: number;
}

export interface PitbikeBlueprint {
  id: string;
  name: string;
  blurb: string;
  color: number;
  pieces: PitbikePieceKind[];
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;

function tileCenterWorld(tx: number, ty: number): { x: number; z: number } {
  return { x: (tx + 0.5) * PARK_TILE - PARK_HALF, z: (ty + 0.5) * PARK_TILE - PARK_HALF };
}

export function stepPitbikePiece(
  x: number,
  y: number,
  dir: number,
  piece: PitbikePieceKind,
): { tiles: { x: number; y: number }[]; endX: number; endY: number; endDir: number } {
  const info = PITBIKE_PIECE_INFO[piece];
  if (info.turn === 0) {
    const tiles: { x: number; y: number }[] = [];
    for (let i = 0; i < info.len; i += 1) {
      tiles.push({ x: x + DX[dir]! * i, y: y + DY[dir]! * i });
    }
    return { tiles, endX: x + DX[dir]! * info.len, endY: y + DY[dir]! * info.len, endDir: dir };
  }
  const nd = (dir + (info.turn > 0 ? 1 : 3)) & 3;
  const cx = x + DX[dir]!;
  const cy = y + DY[dir]!;
  const tiles = [
    { x, y },
    { x: cx, y: cy },
    { x: cx + DX[nd]!, y: cy + DY[nd]! },
  ];
  return { tiles, endX: cx + DX[nd]! * 2, endY: cy + DY[nd]! * 2, endDir: nd };
}

export const PITBIKE_BLUEPRINTS: PitbikeBlueprint[] = [
  {
    id: "pb-mini-sx",
    name: "Mini-Supercross",
    blurb: "Kompakte 85-ccm-Dirtstrecke mit Steilkurven, Waschbrett, Tabletop & Double.",
    color: 0xd94b26,
    pieces: ["tabletop", "bermR", "whoops", "bermR", "kicker", "straight", "bermR", "whoops", "bermR"],
  },
  {
    id: "pb-freestyle",
    name: "Freestyle-Track",
    blurb: "Flüssiger Motocross-Kurs mit Step-Up, Kicker/Double, Tabletop & hohen Anliegern.",
    color: 0x2a86d6,
    pieces: ["stepup", "tabletop", "bermR", "kicker", "straight", "bermR", "whoops", "stepup", "straight", "bermR", "kicker", "straight", "bermR"],
  },
  {
    id: "pb-whip-arena",
    name: "Whip-Arena",
    blurb: "Große Big-Air-Strecke voller Sprünge, Step-Ups und langer Whoops-Sektionen.",
    color: 0x3ca844,
    pieces: ["kicker", "tabletop", "straight", "bermR", "stepup", "whoops", "bermR", "kicker", "stepup", "straight", "straight", "bermR", "tabletop", "whoops", "bermR"],
  },
];

export function pitbikeBlueprintById(id: string): PitbikeBlueprint | undefined {
  return PITBIKE_BLUEPRINTS.find((bp) => bp.id === id);
}

export function pitbikeBlueprintCost(bp: PitbikeBlueprint): number {
  return PITBIKE_START_COST + bp.pieces.reduce((sum, p) => sum + PITBIKE_PIECE_INFO[p].cost, 0);
}

export function pitbikeCost(track: Pick<PitbikeTrack, "pieces">): number {
  return PITBIKE_START_COST + track.pieces.reduce((sum, p) => sum + PITBIKE_PIECE_INFO[p].cost, 0);
}

function pieceHeightProfile(piece: PitbikePieceKind, u: number): { y: number; launch: number } {
  switch (piece) {
    case "stepup": {
      if (u < 0.34) {
        const t = u / 0.34;
        return { y: 1.15 * t * t, launch: u > 0.24 ? 1.15 : 0 };
      }
      if (u < 0.52) {
        const t = (u - 0.34) / 0.18;
        return { y: 1.15 - 0.55 * Math.sin(t * Math.PI), launch: 0 };
      }
      if (u < 0.72) return { y: 1.15, launch: 0 };
      const t = (u - 0.72) / 0.28;
      return { y: 1.15 * (1 - t * t * (3 - 2 * t)), launch: 0 };
    }
    case "kicker": {
      if (u < 0.32) {
        const t = u / 0.32;
        return { y: 1.25 * t * t, launch: u > 0.22 ? 1.35 : 0 };
      }
      if (u < 0.64) {
        const t = (u - 0.32) / 0.32;
        return { y: Math.max(0.06, 1.25 * (1 - Math.sin(t * Math.PI)) * 0.35), launch: 0 };
      }
      const t = (u - 0.64) / 0.36;
      return { y: 1.05 * Math.sin((1 - t) * Math.PI * 0.5), launch: 0 };
    }
    case "tabletop": {
      if (u < 0.28) {
        const t = u / 0.28;
        return { y: 1.05 * t * t, launch: u > 0.19 ? 1.1 : 0 };
      }
      if (u < 0.72) return { y: 1.05, launch: 0 };
      const t = (u - 0.72) / 0.28;
      return { y: 1.05 * (1 - t * t * (3 - 2 * t)), launch: 0 };
    }
    case "whoops": {
      const env = Math.sin(u * Math.PI);
      const wave = 0.5 - 0.5 * Math.cos(u * Math.PI * 10);
      return { y: 0.34 * wave * Math.min(1, env * 2.2), launch: wave > 0.85 ? 0.35 : 0 };
    }
    default:
      return { y: 0, launch: 0 };
  }
}

const layoutMemo = new Map<string, PitbikeLayout>();

/** Course of a track. The park asks for it every step, so finished answers are kept (treat the result as read-only). */
export function pitbikeLayout(track: Pick<PitbikeTrack, "start" | "dir" | "pieces">): PitbikeLayout {
  const key = `${track.start}|${track.dir}|${track.pieces.join()}`;
  let known = layoutMemo.get(key);
  if (!known) {
    known = layPitbike(track);
    if (layoutMemo.size > 80) layoutMemo.clear();
    layoutMemo.set(key, known);
  }
  return known;
}

function layPitbike(track: Pick<PitbikeTrack, "start" | "dir" | "pieces">): PitbikeLayout {
  const s = parkXY(track.start);
  const dir0 = ((track.dir % 4) + 4) % 4;
  const tileList: number[] = [];
  const seen = new Set<number>();
  let valid = true;

  const pushTile = (tx: number, ty: number) => {
    if (!inPark(tx, ty)) {
      valid = false;
      return;
    }
    const idx = parkIndex(tx, ty);
    if (!seen.has(idx)) {
      seen.add(idx);
      tileList.push(idx);
    }
  };

  pushTile(s.x, s.y);
  pushTile(s.x + DX[dir0]!, s.y + DY[dir0]!);

  const rawPts: { x: number; y: number; z: number; bank: number; piece: PitbikePieceKind | "start"; launch: number }[] = [];

  const edgePoint = (tx: number, ty: number, dir: number, offsetAlong: number) => {
    const c = tileCenterWorld(tx, ty);
    return {
      x: c.x + DX[dir]! * PARK_TILE * offsetAlong,
      z: c.z + DY[dir]! * PARK_TILE * offsetAlong,
    };
  };

  const gateSteps = 6;
  const g0 = edgePoint(s.x, s.y, dir0, -0.5);
  const g1 = edgePoint(s.x + DX[dir0]!, s.y + DY[dir0]!, dir0, 0.5);
  for (let i = 0; i < gateSteps; i += 1) {
    const u = i / gateSteps;
    rawPts.push({
      x: g0.x + (g1.x - g0.x) * u,
      y: 0,
      z: g0.z + (g1.z - g0.z) * u,
      bank: 0,
      piece: "start",
      launch: 0,
    });
  }

  let cx = s.x + DX[dir0]! * 2;
  let cy = s.y + DY[dir0]! * 2;
  let cdir = dir0;
  let jumps = 0;
  let berms = 0;
  let whoops = 0;

  for (const piece of track.pieces) {
    const info = PITBIKE_PIECE_INFO[piece];
    if (piece === "stepup" || piece === "kicker" || piece === "tabletop") jumps += 1;
    if (piece === "bermL" || piece === "bermR") berms += 1;
    if (piece === "whoops") whoops += 1;

    const step = stepPitbikePiece(cx, cy, cdir, piece);
    for (const t of step.tiles) pushTile(t.x, t.y);

    if (info.turn === 0) {
      const p0 = edgePoint(cx, cy, cdir, -0.5);
      const p1 = edgePoint(cx + DX[cdir]! * (info.len - 1), cy + DY[cdir]! * (info.len - 1), cdir, 0.5);
      const segs = info.len * 6;
      for (let i = 0; i < segs; i += 1) {
        const u = i / segs;
        const prof = pieceHeightProfile(piece, u);
        rawPts.push({
          x: p0.x + (p1.x - p0.x) * u,
          y: prof.y,
          z: p0.z + (p1.z - p0.z) * u,
          bank: 0,
          piece,
          launch: prof.launch,
        });
      }
    } else {
      const p0 = edgePoint(cx, cy, cdir, -0.5);
      const nd = step.endDir;
      const p1 = edgePoint(step.endX, step.endY, nd, -0.5);
      const R = 1.5 * PARK_TILE;
      const ox = p0.x + DX[nd]! * R;
      const oz = p0.z + DY[nd]! * R;
      const a0 = Math.atan2(p0.z - oz, p0.x - ox);
      const a1raw = Math.atan2(p1.z - oz, p1.x - ox);
      let da = a1raw - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      const segs = 12;
      for (let i = 0; i < segs; i += 1) {
        const u = i / segs;
        const a = a0 + da * u;
        const bankEnv = Math.sin(u * Math.PI);
        rawPts.push({
          x: ox + Math.cos(a) * R,
          y: 0,
          z: oz + Math.sin(a) * R,
          bank: info.bank * bankEnv,
          piece,
          launch: 0,
        });
      }
    }

    cx = step.endX;
    cy = step.endY;
    cdir = step.endDir;
  }

  const closed = cx === s.x && cy === s.y && cdir === dir0 && track.pieces.length >= 4;
  if (!closed) {
    const endPt = edgePoint(cx, cy, cdir, -0.5);
    rawPts.push({ x: endPt.x, y: 0, z: endPt.z, bank: 0, piece: "straight", launch: 0 });
  }

  const samples: PitbikeSample[] = [];
  let dist = 0;
  const n = rawPts.length;
  for (let i = 0; i < n; i += 1) {
    const cur = rawPts[i]!;
    const prev = rawPts[i > 0 ? i - 1 : closed ? n - 1 : 0]!;
    const next = rawPts[i < n - 1 ? i + 1 : closed ? 0 : n - 1]!;
    if (i > 0) dist += Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z);
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    samples.push({
      x: cur.x, y: cur.y, z: cur.z,
      tx: dx / len, ty: dy / len, tz: dz / len,
      bank: cur.bank, piece: cur.piece, dist, launch: cur.launch,
    });
  }
  let totalLength = dist;
  if (closed && n > 1) {
    const last = rawPts[n - 1]!;
    const first = rawPts[0]!;
    totalLength += Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
  }

  const access: number[] = [];
  for (let k = 0; k < 2; k += 1) {
    const gx = s.x + DX[dir0]! * k;
    const gy = s.y + DY[dir0]! * k;
    for (let d = 0; d < 4; d += 1) {
      const nx = gx + DX[d]!;
      const ny = gy + DY[d]!;
      if (!inPark(nx, ny)) continue;
      const idx = parkIndex(nx, ny);
      if (!seen.has(idx) && !access.includes(idx)) access.push(idx);
    }
  }

  return { tiles: tileList, samples, totalLength, closed, valid, endX: cx, endY: cy, endDir: cdir, jumps, berms, whoops, access };
}

export function ratePitbike(track: Pick<PitbikeTrack, "start" | "dir" | "pieces">): PitbikeRatings {
  const lay = pitbikeLayout(track);
  const lenFactor = Math.min(2.6, lay.totalLength / 32);
  const excitement = Math.min(9.8, Math.round((3.4 + lenFactor + lay.jumps * 0.72 + lay.berms * 0.35 + lay.whoops * 0.45) * 10) / 10);
  const intensity = Math.min(9.5, Math.round((2.6 + lay.jumps * 0.65 + lay.whoops * 0.55 + lay.berms * 0.28) * 10) / 10);
  const nausea = Math.min(6.0, Math.round((1.2 + lay.whoops * 0.35 + lay.berms * 0.18) * 10) / 10);
  const lapSeconds = Math.max(12, Math.round(lay.totalLength / 4.2));
  const fairPrice = Math.max(8, Math.min(40, Math.round(6 + excitement * 1.45)));
  return { excitement, intensity, nausea, lapSeconds, fairPrice };
}

export function pitbikeRideRef(track: PitbikeTrack): RideRef {
  const lay = pitbikeLayout(track);
  const r = ratePitbike(track);
  const s = parkXY(track.start);
  const d = ((track.dir % 4) + 4) % 4;
  const station = [track.start];
  const s2x = s.x + DX[d]!;
  const s2y = s.y + DY[d]!;
  if (inPark(s2x, s2y)) station.push(parkIndex(s2x, s2y));
  return {
    id: track.id,
    station,
    track: lay.tiles.map((tile) => ({ tile, high: false, low: 0 })),
    state: lay.closed ? track.state : "closed",
    price: track.price,
    excitement: r.excitement,
    intensity: r.intensity,
    nausea: r.nausea,
    lap: r.lapSeconds,
    cars: 2,
    ...(track.queue && track.queue.length > 0 ? { queue: track.queue } : {}),
  };
}

export function pitbikeAtTile(tracks: PitbikeTrack[] | undefined, tile: number): PitbikeTrack | undefined {
  if (!tracks) return undefined;
  for (const t of tracks) {
    if (t.queue?.includes(tile)) return t;
    if (pitbikeLayout(t).tiles.includes(tile)) return t;
  }
  return undefined;
}

export function pitbikeStartProblem(grid: Uint8Array, start: number, dir: number): string | null {
  if (!Number.isInteger(start) || start < 0 || start >= PARK_TILES) return "Außerhalb des Parks.";
  const s = parkXY(start);
  const d = ((dir % 4) + 4) % 4;
  for (let i = 0; i < 2; i += 1) {
    const tx = s.x + DX[d]! * i;
    const ty = s.y + DY[d]! * i;
    if (!inPark(tx, ty)) return "Startgatter passt hier nicht in den Park.";
    if (grid[parkIndex(tx, ty)] !== TILE.grass) return "Hier ist kein freies Gras für das Startgatter.";
  }
  return null;
}

export function pitbikePieceProblem(grid: Uint8Array, track: PitbikeTrack, piece: PitbikePieceKind): string | null {
  if (track.pieces.length >= PITBIKE_MAX_PIECES) return "Maximale Streckenlänge erreicht.";
  const lay = pitbikeLayout(track);
  if (lay.closed) return "Strecke ist bereits geschlossen.";
  const step = stepPitbikePiece(lay.endX, lay.endY, lay.endDir, piece);
  const own = new Set(lay.tiles);
  for (const t of step.tiles) {
    if (!inPark(t.x, t.y)) return "Strecke verlässt den Park.";
    const idx = parkIndex(t.x, t.y);
    if (own.has(idx)) return "Strecke kreuzt sich selbst.";
    if (grid[idx] !== TILE.grass) return "Feld ist bereits belegt.";
  }
  return null;
}

export function pitbikeBlueprintProblem(grid: Uint8Array, bp: PitbikeBlueprint, start: number, dir: number): string | null {
  const lay = pitbikeLayout({ start, dir, pieces: bp.pieces });
  if (!lay.valid || !lay.closed) return "Vorlage passt hier nicht in den Park.";
  for (const tile of lay.tiles) {
    if (grid[tile] !== TILE.grass) return "Fläche ist nicht komplett frei.";
  }
  return null;
}

export function closePitbikeRoute(grid: Uint8Array, track: PitbikeTrack): PitbikePieceKind[] | null {
  const lay = pitbikeLayout(track);
  if (lay.closed) return [];
  const s = parkXY(track.start);
  const targetDir = ((track.dir % 4) + 4) % 4;
  const maxAdd = Math.min(18, PITBIKE_MAX_PIECES - track.pieces.length);
  if (maxAdd <= 0) return null;
  const baseUsed = new Set(lay.tiles);
  interface Node { x: number; y: number; dir: number; added: PitbikePieceKind[]; used: Set<number>; }
  const keyOf = (x: number, y: number, d: number) => x + "," + y + "," + d;
  const visited = new Set<string>([keyOf(lay.endX, lay.endY, lay.endDir)]);
  const queue: Node[] = [{ x: lay.endX, y: lay.endY, dir: lay.endDir, added: [], used: baseUsed }];
  const candidates: PitbikePieceKind[] = ["straight", "bermR", "bermL", "right", "left"];
  let explored = 0;
  while (queue.length > 0 && explored < 1800) {
    const cur = queue.shift()!;
    explored += 1;
    if (cur.added.length >= maxAdd) continue;
    for (const p of candidates) {
      const step = stepPitbikePiece(cur.x, cur.y, cur.dir, p);
      let ok = true;
      for (const t of step.tiles) {
        if (!inPark(t.x, t.y)) { ok = false; break; }
        const idx = parkIndex(t.x, t.y);
        if (cur.used.has(idx) || grid[idx] !== TILE.grass) { ok = false; break; }
      }
      if (!ok) continue;
      const nextAdded = [...cur.added, p];
      if (step.endX === s.x && step.endY === s.y && step.endDir === targetDir) return nextAdded;
      const k = keyOf(step.endX, step.endY, step.endDir);
      if (visited.has(k)) continue;
      visited.add(k);
      const nextUsed = new Set(cur.used);
      for (const t of step.tiles) nextUsed.add(parkIndex(t.x, t.y));
      queue.push({ x: step.endX, y: step.endY, dir: step.endDir, added: nextAdded, used: nextUsed });
    }
  }
  return null;
}

export function cleanPitbikeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().slice(0, 32);
  return trimmed.length > 0 ? trimmed : null;
}

export function cleanPitbikes(raw: unknown, park: ParkState | undefined, habitats: ParkHabitatRef[]): PitbikeTrack[] {
  if (!park || !Array.isArray(raw)) return [];
  const out: PitbikeTrack[] = [];
  const seenIds = new Set<number>();
  const habSet = new Set<number>();
  for (const h of habitats) {
    const p = parkXY(h.cell);
    for (let dy = 0; dy < 5; dy += 1) for (let dx = 0; dx < 5; dx += 1) {
      if (inPark(p.x + dx, p.y + dy)) habSet.add(parkIndex(p.x + dx, p.y + dy));
    }
  }
  for (const entry of raw.slice(0, PITBIKE_MAX_TRACKS)) {
    if (!entry || typeof entry !== "object") continue;
    const r = entry as Partial<PitbikeTrack>;
    const id = typeof r.id === "number" && Number.isInteger(r.id) && r.id > 0 ? r.id : 0;
    if (!id || seenIds.has(id)) continue;
    const start = typeof r.start === "number" && Number.isInteger(r.start) && r.start >= 0 && r.start < PARK_TILES ? r.start : -1;
    if (start < 0) continue;
    const dir = typeof r.dir === "number" && Number.isInteger(r.dir) && r.dir >= 0 && r.dir <= 3 ? r.dir : 0;
    const pieces: PitbikePieceKind[] = Array.isArray(r.pieces)
      ? r.pieces.slice(0, PITBIKE_MAX_PIECES).filter((p): p is PitbikePieceKind => typeof p === "string" && p in PITBIKE_PIECE_INFO)
      : [];
    const lay = pitbikeLayout({ start, dir, pieces });
    if (!lay.valid) continue;
    if (lay.tiles.some((t) => habSet.has(t) || tileAt(park, t) !== TILE.grass)) continue;
    const rawState = r.state;
    const state: RideState = lay.closed && (rawState === "open" || rawState === "test") ? rawState : "closed";
    const price = typeof r.price === "number" && Number.isFinite(r.price) ? Math.max(0, Math.min(50, Math.round(r.price))) : PITBIKE_DEFAULT_PRICE;
    const color = typeof r.color === "number" && Number.isFinite(r.color) ? r.color >>> 0 : PITBIKE_COLORS[0]!;
    const queue = Array.isArray(r.queue)
      ? r.queue.slice(0, PITBIKE_MAX_QUEUE).filter((t): t is number => typeof t === "number" && Number.isInteger(t) && t >= 0 && t < PARK_TILES)
      : undefined;
    seenIds.add(id);
    out.push({
      id,
      name: cleanPitbikeName(r.name) ?? ("Pitbike-Strecke #" + id),
      start, dir, pieces, state, price, color,
      riders: typeof r.riders === "number" && Number.isFinite(r.riders) ? Math.max(0, r.riders) : 0,
      revenue: typeof r.revenue === "number" && Number.isFinite(r.revenue) ? Math.max(0, r.revenue) : 0,
      ...(queue && queue.length > 0 ? { queue } : {}),
    });
  }
  return out;
}

export function samplePitbikeSpline(lay: PitbikeLayout, s: number): PitbikeSample | null {
  const pts = lay.samples;
  if (pts.length < 2 || lay.totalLength <= 0.01) return null;
  const d = lay.closed ? ((s % lay.totalLength) + lay.totalLength) % lay.totalLength : Math.max(0, Math.min(lay.totalLength, s));
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid]!.dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = pts[lo]!;
  const b = lo < pts.length - 1 ? pts[lo + 1]! : lay.closed ? pts[0]! : a;
  const segLen = lo < pts.length - 1 ? (b.dist - a.dist) : Math.max(0.001, lay.totalLength - a.dist);
  const t = segLen > 1e-4 ? Math.max(0, Math.min(1, (d - a.dist) / segLen)) : 0;
  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const tl = Math.hypot(tx, ty, tz) || 1;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    tx: tx / tl, ty: ty / tl, tz: tz / tl,
    bank: a.bank + (b.bank - a.bank) * t,
    piece: a.piece,
    dist: d,
    launch: Math.max(a.launch, b.launch * t),
  };
}
