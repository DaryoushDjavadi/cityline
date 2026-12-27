/** Move a ride past solid things: straight on, else along the obstacle, else it stays where it is. */
export function glide(blocked: (x: number, z: number) => boolean, from: { x: number; z: number }, x: number, z: number): { x: number; z: number } {
  // Already inside something (built on top of the rider): let it out
  if (!blocked(x, z) || blocked(from.x, from.z)) return { x, z };
  if (!blocked(x, from.z)) return { x, z: from.z };
  if (!blocked(from.x, z)) return { x: from.x, z };
  return { x: from.x, z: from.z };
}
