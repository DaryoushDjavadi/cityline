/** Directions tried one after the other, the straight one first (radians). */
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.15, -1.15];

/** Move past solid things: straight on, else along the obstacle whichever way it stands, else stay. */
export function glide(blocked: (x: number, z: number) => boolean, from: { x: number; z: number }, x: number, z: number): { x: number; z: number } {
  const dx = x - from.x;
  const dz = z - from.z;
  for (const turn of TURNS) {
    // Turned away from the wall only the part along it is left
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const px = from.x + (dx * c - dz * s) * c;
    const pz = from.z + (dx * s + dz * c) * c;
    if (!blocked(px, pz)) return { x: px, z: pz };
  }
  // Already inside something (built on top of the rider): let it out
  return blocked(from.x, from.z) ? { x, z } : { x: from.x, z: from.z };
}
