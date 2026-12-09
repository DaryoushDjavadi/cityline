const personKeyRows = new Map<string, string[]>();
/** `${pose}:${variant}` without allocating a fresh string for every person every frame. */
export function personPoseKey(pose: string, variant: number): string {
  let row = personKeyRows.get(pose);
  if (!row) {
    row = [];
    personKeyRows.set(pose, row);
  }
  return (row[variant] ??= `${pose}:${variant}`);
}
