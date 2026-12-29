/** Cable puzzle of the emergency generator: always solvable, never solved from the start. */
import { lit, makePuzzle, starsFor, turned } from "../client/src/game/cablePuzzle.ts";

let seed = 7;
const roll = (): number => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const fail = (text: string): never => { throw new Error(text); };
if (turned(8) !== 1 || turned(3) !== 6) fail("Drehen");
for (let round = 0; round < 200; round += 1) {
  const puzzle = makePuzzle(5, roll);
  if (lit(puzzle).size === 25) fail("schon gelöst");
  if (puzzle.ends.some((ends) => ends === 0)) fail("leeres Feld");
  const picked = [...puzzle.ends];
  const place = (i: number): boolean => {
    if (i === 25) return lit({ ...puzzle, ends: picked }).size === 25;
    const x = i % 5;
    const y = Math.floor(i / 5);
    let ends = puzzle.ends[i]!;
    for (let k = 0; k < 4; k += 1, ends = turned(ends)) {
      if ((x === 0 && ends & 8) || (x === 4 && ends & 2) || (y === 0 && ends & 1) || (y === 4 && ends & 4)) continue;
      if (x > 0 && !!(ends & 8) !== !!(picked[i - 1]! & 2)) continue;
      if (y > 0 && !!(ends & 1) !== !!(picked[i - 5]! & 4)) continue;
      picked[i] = ends;
      if (place(i + 1)) return true;
    }
    return false;
  };
  if (!place(0)) fail(`nicht lösbar: ${round}`);
}
if (starsFor(10) !== 3 || starsFor(40) !== 2 || starsFor(90) !== 1) fail("Sterne");
console.log("cable-tests ok");
