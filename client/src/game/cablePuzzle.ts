/** The cable puzzle of the emergency generator, pure logic: turn the pieces until every house hangs on the generator. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
const WAYS = [[N, 0, -1, S], [E, 1, 0, W], [S, 0, 1, N], [W, -1, 0, E]] as const;

export interface CablePuzzle {
  size: number;
  /** Open ends of every piece as it lies now. */
  ends: number[];
  source: number;
}

export const turned = (ends: number): number => ((ends << 1) & 15) | (ends >> 3);

/** Always solvable: a tree of cables over the whole field, then every piece is turned by chance. */
export function makePuzzle(size: number, roll: () => number): CablePuzzle {
  const ends = new Array<number>(size * size).fill(0);
  const source = Math.floor(size / 2) * size + Math.floor(size / 2);
  const seen = new Set([source]);
  const open = [source];
  while (open.length > 0) {
    // Mostly go on from the newest piece: long cables, few stars
    const at = open[roll() < 0.72 ? open.length - 1 : Math.floor(roll() * open.length)]!;
    const x = at % size;
    const y = Math.floor(at / size);
    const free = WAYS.filter(([, dx, dy]) => x + dx >= 0 && y + dy >= 0 && x + dx < size && y + dy < size && !seen.has((y + dy) * size + x + dx));
    const count = [N, E, S, W].filter((bit) => ends[at]! & bit).length;
    if (free.length === 0 || count >= 3) {
      open.splice(open.indexOf(at), 1);
      continue;
    }
    const [bit, dx, dy, back] = free[Math.floor(roll() * free.length)]!;
    const next = (y + dy) * size + x + dx;
    ends[at]! |= bit;
    ends[next]! |= back;
    seen.add(next);
    open.push(next);
  }
  // A star with three ends can close itself off: fields that stayed empty hang on any neighbour
  for (let i = 0; i < ends.length; i += 1) {
    if (seen.has(i)) continue;
    const x = i % size;
    const y = Math.floor(i / size);
    for (const [bit, dx, dy, back] of WAYS) {
      const next = (y + dy) * size + x + dx;
      if (x + dx < 0 || y + dy < 0 || x + dx >= size || y + dy >= size || !seen.has(next)) continue;
      ends[i]! |= bit;
      ends[next]! |= back;
      seen.add(i);
      break;
    }
  }
  const puzzle = { size, ends, source };
  do {
    for (let i = 0; i < ends.length; i += 1) for (let k = Math.floor(roll() * 4); k > 0; k -= 1) ends[i] = turned(ends[i]!);
  } while (lit(puzzle).size === ends.length);
  return puzzle;
}

/** Pieces the current reaches. */
export function lit(puzzle: CablePuzzle): Set<number> {
  const { size, ends, source } = puzzle;
  const seen = new Set([source]);
  const queue = [source];
  for (const at of queue) {
    const x = at % size;
    const y = Math.floor(at / size);
    for (const [bit, dx, dy, back] of WAYS) {
      if (!(ends[at]! & bit) || x + dx < 0 || y + dy < 0 || x + dx >= size || y + dy >= size) continue;
      const next = (y + dy) * size + x + dx;
      if (seen.has(next) || !(ends[next]! & back)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

/** 3 stars for quick hands. */
export const starsFor = (seconds: number): 1 | 2 | 3 => (seconds <= 25 ? 3 : seconds <= 50 ? 2 : 1);
