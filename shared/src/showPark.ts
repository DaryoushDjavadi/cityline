/**
 * A complete Erlebnispark for the example cities (and for tests): boulevard, zoo quarter with every kind of habitat,
 * ride quarter with every coaster, flat ride and pitbike template, stands, benches, flowers and staff.
 * Everything goes through the normal park commands, so the result is exactly what a player could build.
 */
import { applyCommand } from "./city.ts";
import { BLUEPRINTS } from "./coaster.ts";
import { FLAT_KINDS } from "./flat.ts";
import { PITBIKE_BLUEPRINTS } from "./pitbike.ts";
import { PARK_SIZE, PARK_TILES, TILE, parkIndex, pickStaffFirstName, tileAt } from "./park.ts";
import { parkRides } from "./flat.ts";
import type { CityState } from "./types.ts";
import { parkGrid, stepZoo, zooOf, type ZooOp, type ZooState } from "./zoo.ts";

const P = parkIndex;

export function rect(x0: number, y0: number, x1: number, y1: number): number[] {
  const out: number[] = [];
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) out.push(P(x, y));
  return out;
}

/** Habitat (top-left tile) and who lives there. Predators keep to themselves. */
const ZOO: { type: string; x: number; y: number; animals: string[] }[] = [
  { type: "savanne", x: 22, y: 52, animals: ["elephant", "zebra", "zebra"] },
  { type: "savanne", x: 16, y: 52, animals: ["lion", "lion", "lion"] },
  { type: "wald", x: 10, y: 52, animals: ["redpanda", "redpanda", "monkey", "monkey"] },
  { type: "wasser", x: 4, y: 52, animals: ["flamingo", "flamingo", "flamingo", "otter", "otter"] },
  { type: "polar", x: 22, y: 44, animals: ["penguin", "penguin", "penguin", "penguin", "penguin"] },
  { type: "polar", x: 16, y: 44, animals: ["polarbear", "polarbear"] },
  { type: "wiese", x: 10, y: 44, animals: ["alpaca", "goat", "goat", "rabbit", "rabbit"] },
  { type: "savanne", x: 4, y: 44, animals: ["giraffe", "giraffe", "kangaroo", "kangaroo"] },
  { type: "wasser", x: 22, y: 36, animals: ["seal", "seal", "seal"] },
  { type: "wald", x: 16, y: 36, animals: ["panda", "panda"] },
  { type: "wiese", x: 10, y: 36, animals: ["deer", "deer", "tortoise", "tortoise"] },
  { type: "wald", x: 4, y: 36, animals: ["tiger", "tiger"] },
];

export interface ShowParkReport {
  rides: string[];
  missing: string[];
}

/** Builds the park at the city's Tierpark gate. Costs nothing: money and steel are put back afterwards. */
export function buildShowPark(city: CityState): ShowParkReport {
  const funds = city.funds;
  const steel = city.steel;
  city.funds = 50_000_000;
  city.steel = 50_000;
  const report: ShowParkReport = { rides: [], missing: [] };
  const run = (op: ZooOp): boolean => applyCommand(city, { type: "zoo", zoo: op }).ok;
  const zoo = (): ZooState => zooOf(city)!;

  // Ways: a three-tile boulevard, the zoo ring in the west, the ride streets in the east and north.
  const ways = [
    ...rect(29, 35, 31, PARK_SIZE - 2),
    ...rect(3, 58, 28, 58), ...rect(3, 50, 28, 50), ...rect(3, 42, 28, 42), ...rect(3, 34, 56, 34),
    ...rect(3, 34, 3, 58), ...rect(32, 50, 56, 50), ...rect(56, 34, 56, 50),
    ...rect(26, 31, 34, 33), ...rect(30, 4, 30, 30), ...rect(4, 18, 56, 18),
  ];
  for (let i = 0; i < ways.length; i += 300) run({ op: "pbuild", kind: "path", cells: ways.slice(i, i + 300) });

  for (const spot of ZOO) {
    const cell = P(spot.x, spot.y - (spot.y === 52 ? -1 : 0));
    if (!run({ op: "pbuild", kind: spot.type as never, cells: [cell] })) {
      report.missing.push(`Gehege ${spot.type} ${spot.x}/${spot.y}`);
      continue;
    }
    for (const species of spot.animals) if (!run({ op: "buy", cell, species, origin: "breeder" })) report.missing.push(species);
    run({ op: "keeper", cell, on: true });
  }

  // Rides look for the first place along the ways where the whole layout fits.
  const middle = { x: 40, y: 34 };
  const along = (): number[] => {
    const grid = parkGrid(zoo())!;
    const out: number[] = [];
    for (let i = 0; i < PARK_TILES; i += 1) {
      if (grid[i] !== TILE.grass) continue;
      const x = i % PARK_SIZE;
      const y = Math.floor(i / PARK_SIZE);
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => x + dx! >= 0 && y + dy! >= 0 && x + dx! < PARK_SIZE && y + dy! < PARK_SIZE && grid[P(x + dx!, y + dy!)] === TILE.path);
      if (beside && !(x < 29 && y > 34)) out.push(i);
    }
    const far = (i: number) => Math.abs((i % PARK_SIZE) - middle.x) + Math.abs(Math.floor(i / PARK_SIZE) - middle.y);
    return out.sort((a, b) => far(a) - far(b));
  };
  /** Is the newest ride reachable for guests? */
  const reachable = (id: number): boolean => {
    const ride = parkRides(zoo()).find((entry) => entry.id === id);
    const grid = parkGrid(zoo())!;
    return !!ride && ride.station.some((tile) => [1, -1, PARK_SIZE, -PARK_SIZE].some((d) => grid[tile + d] === TILE.path));
  };
  const place = (name: string, make: (tile: number, dir: number) => ZooOp, dirs: number[], newest: () => number | undefined, undo: (id: number) => ZooOp): number | null => {
    for (const tile of along()) {
      for (const dir of dirs) {
        const before = newest();
        if (!run(make(tile, dir))) continue;
        const id = newest();
        if (id === undefined || id === before) continue;
        if (reachable(id)) {
          report.rides.push(name);
          return id;
        }
        run(undo(id));
      }
    }
    report.missing.push(name);
    return null;
  };
  const lastCoaster = () => zoo().coasters?.at(-1)?.id;
  const lastTrack = () => zoo().pitbikes?.at(-1)?.id;
  const lastFlat = () => zoo().flats?.at(-1)?.id;
  // Largest layouts first, they need the space.
  for (const bp of [...BLUEPRINTS].sort((a, b) => b.pieces.length - a.pieces.length)) {
    const id = place(bp.name, (tile, dir) => ({ op: "cblueprint", bp: bp.id, tile, dir }), [0, 1, 2, 3], lastCoaster, (coaster) => ({ op: "cdelete", coaster }));
    if (id === null) continue;
    run({ op: "cqueue", coaster: id });
    run({ op: "cstate", coaster: id, state: "test" });
    run({ op: "cstate", coaster: id, state: "open" });
    run({ op: "cphoto", coaster: id, at: 4, price: 4 });
  }
  for (const bp of [...PITBIKE_BLUEPRINTS].sort((a, b) => b.pieces.length - a.pieces.length)) {
    const id = place(bp.name, (tile, dir) => ({ op: "pbblueprint", bp: bp.id, tile, dir }), [0, 1, 2, 3], lastTrack, (track) => ({ op: "pbdelete", track }));
    if (id !== null) run({ op: "pbstate", track: id, state: "open" });
  }
  for (const kind of FLAT_KINDS) {
    const id = place(kind, (tile, rot) => ({ op: "fplace", kind, tile, rot }), [0], lastFlat, (coaster) => ({ op: "cdelete", coaster }));
    if (id === null) continue;
    run({ op: "cqueue", coaster: id });
    run({ op: "cstate", coaster: id, state: "open" });
  }

  // Stands, seats and green along the ways: a repeating rhythm, so nobody walks far for a drink or a bench.
  const rhythm = ["bench", "flowers", "food", "tree", "bench", "bin", "flowers", "drink", "tree", "toilet", "bench", "bin", "souvenir", "flowers", "tree"] as const;
  let beat = 0;
  const grid = parkGrid(zoo())!;
  const edge: number[] = [];
  for (let y = PARK_SIZE - 2; y > 1; y -= 1) {
    for (let x = 2; x < PARK_SIZE - 2; x += 1) {
      const tile = P(x, y);
      if (grid[tile] !== TILE.grass) continue;
      if (![1, -1, PARK_SIZE, -PARK_SIZE].some((d) => tileAt(zoo().park!, tile + d) === TILE.path)) continue;
      edge.push(tile);
    }
  }
  for (const tile of edge) {
    if ((tile % PARK_SIZE + Math.floor(tile / PARK_SIZE)) % 2 !== 0) continue;
    run({ op: "pbuild", kind: rhythm[beat % rhythm.length]!, cells: [tile] });
    beat += 1;
  }
  // Groups of trees fill the lawns.
  const lawn: number[] = [];
  const now = parkGrid(zoo())!;
  for (let i = 0; i < PARK_TILES; i += 1) if (now[i] === TILE.grass && (Math.imul(i ^ (i >>> 5), 0x9e3779b1) >>> 16) % 7 === 0) lawn.push(i);
  for (let i = 0; i < lawn.length; i += 300) run({ op: "pbuild", kind: "tree", cells: lawn.slice(i, i + 300) });

  // The crew is simply there: hiring draws on the city's job reserve, which a finished example does not have.
  const crew = zoo();
  const names: string[] = [];
  const person = (): string => {
    names.push(pickStaffFirstName(names, 11 + names.length * 7));
    return names.at(-1)!;
  };
  crew.janitorNames = [person(), person(), person(), person()];
  crew.janitors = crew.janitorNames.length;
  crew.acts = ([[30, 40, "mascot"], [30, 32, "artist"], [12, 50, "artist"], [44, 34, "mascot"]] as const).map(([x, y, kind]) => ({ tile: P(x, y), kind, name: person() }));
  crew.staffSeq = names.length + 1;
  for (let k = 0; k < 2; k += 1) run({ op: "mech", hire: true });
  run({ op: "eprice", price: 6 });
  stepZoo(city);
  city.funds = funds;
  city.steel = steel;
  return report;
}
