/**
 * The ocean around all islands: every island has a fixed place on the globe, and storms far away send swell to it.
 * Northern islands often get the big winter swell, the south-east mostly stays small and clean, and it changes over
 * the hours. Within one island a coast that faces the swell gets the good waves. Pure and deterministic.
 */
export interface IslandPlace {
  /** -1 = far south, +1 = far north. */
  north: number;
  /** -1 = far west, +1 = far east. */
  east: number;
  /** "Norden", "Südosten" … */
  label: string;
}

export interface SwellState {
  /** 0 = nearly flat, 1 = the biggest days. */
  size: number;
  /** Seconds between two waves. Long = powerful swell from far away. */
  period: number;
  /** Direction the swell travels to (map: +x = east, +z = south). */
  toX: number;
  toZ: number;
  /** Direction the wind blows to, and its strength 0..1. */
  windX: number;
  windZ: number;
  wind: number;
  /** Where the swell comes from: "Norden" … */
  from: string;
}

/** What one break makes of the sea. */
export interface SpotSurf {
  /** Wave height as a factor (1 = a good normal day, see WAVE_METRES). */
  height: number;
  /** 0.6 = messy and soft, 1.15 = smooth and hollow. */
  clean: number;
  period: number;
  /** The crests come in slightly turned: change of depth per metre along the crest. */
  skew: number;
  /** 1..5 */
  stars: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth random curve 0..1. */
function drift(t: number, salt: number): number {
  const i = Math.floor(t);
  return hash(i * 7919 + salt) + (hash((i + 1) * 7919 + salt) - hash(i * 7919 + salt)) * smooth(t - i);
}

const COMPASS = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"] as const;

/** Name of the direction (x = east, north = up). */
export function compassName(east: number, north: number): string {
  return COMPASS[(Math.round(Math.atan2(east, north) / (Math.PI / 4)) + 8) % 8]!;
}

export function islandPlace(seed: number): IslandPlace {
  const north = hash(seed + 17) * 2 - 1;
  const east = hash(seed + 4099) * 2 - 1;
  return { north, east, label: Math.hypot(north, east) < 0.3 ? "Äquator" : compassName(east, north) };
}

/** Sea around an island. `hours` = hours since 1970, the same for everybody, so all islands share the same storms. */
export function seaState(place: IslandPlace, hours: number): SwellState {
  // Two storm belts; each one grows and calms down within a few hours
  const northStorm = 0.3 + 0.85 * drift(hours / 1.7, 11);
  const southStorm = 0.15 + 0.7 * drift(hours / 2.3, 23);
  const fromNorth = northStorm * (0.3 + 0.7 * smooth((place.north + 0.7) / 1.5)) * (1 - 0.18 * place.east);
  const fromSouth = southStorm * (0.3 + 0.7 * smooth((0.7 - place.north) / 1.5)) * (1 - 0.22 * place.east);
  const main = fromNorth >= fromSouth;
  const size = clamp(Math.max(fromNorth, fromSouth) * 0.92 + Math.min(fromNorth, fromSouth) * 0.12, 0.12, 1);
  // Storms wander east and west, so the swell turns a bit
  const turn = (drift(hours / 3.1, main ? 37 : 53) - 0.5) * 1.5 - place.east * 0.25;
  const toX = Math.sin(turn);
  const toZ = main ? Math.cos(turn) : -Math.cos(turn);
  const windTurn = drift(hours / 1.3, 71) * Math.PI * 2;
  return {
    size,
    period: 7.2 + size * 4.6 + drift(hours / 2, 91) * 1.4,
    toX,
    toZ,
    windX: Math.sin(windTurn),
    windZ: Math.cos(windTurn),
    wind: drift(hours / 1.1, 83),
    from: compassName(-toX, toZ),
  };
}

/** Height of an average wave on a good normal day. */
export const WAVE_METRES = 5.2;

/** What the monster reef makes of the same sea: always huge, on big days even more. */
export function monsterSurf(surf: SpotSurf): SpotSurf {
  return { ...surf, height: 2.05 + clamp(surf.height - 0.8, 0, 0.5) * 0.7, period: surf.period * 1.45, skew: surf.skew * 0.5, stars: 5 };
}

export function spotSurf(sea: SwellState, shoreDirX: number, shoreDirZ: number): SpotSurf {
  // 1 = the swell runs straight at the beach. It bends around the island, so the far side keeps a rest.
  const facing = sea.toX * shoreDirX + sea.toZ * shoreDirZ;
  const exposed = 0.42 + 0.58 * smooth((facing + 0.45) / 1.25);
  // Wind from the land holds the face up, wind from the sea crumbles it
  const onshore = (sea.windX * shoreDirX + sea.windZ * shoreDirZ) * sea.wind;
  const clean = clamp(1 - onshore * 0.34, 0.62, 1.15);
  const height = clamp(0.64 + sea.size * exposed * 0.76, 0.64, 1.35);
  const side = sea.toX * -shoreDirZ + sea.toZ * shoreDirX;
  const good = (height - 0.64) / 0.66 + (clean - 0.9) * 0.9;
  return { height, clean, period: sea.period, skew: clamp(-side * 0.16, -0.15, 0.15), stars: clamp(Math.round(1 + good * 4), 1, 5) };
}
