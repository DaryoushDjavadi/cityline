/**
 * The map travels as differences: the server used to send all 128×128 cells (458 KB) to every player twice a second,
 * although nearly nothing changes between two steps. Now only changed bytes travel: `count` × [offset u24, value u8].
 */
export interface CellPatch {
  /** Number of the state this patch leads to. */
  seq: number;
  /** Number of the state it builds on. */
  base: number;
  bytes: Uint8Array;
}

const ENTRY = 4;
/** Larger differences are sent as the whole map. */
const MAX_SHARE = 0.2;

/** Changed bytes from `before` to `after`, or null when sending everything is the better deal. */
export function diffCells(before: Uint8Array, after: Uint8Array): Uint8Array | null {
  if (before.length !== after.length || after.length >= 1 << 24) return null;
  let count = 0;
  for (let i = 0; i < after.length; i += 1) if (before[i] !== after[i]) count += 1;
  if (count * ENTRY > after.length * MAX_SHARE) return null;
  const out = new Uint8Array(count * ENTRY);
  for (let i = 0, at = 0; at < out.length; i += 1) {
    if (before[i] === after[i]) continue;
    out[at] = i & 255;
    out[at + 1] = (i >> 8) & 255;
    out[at + 2] = i >> 16;
    out[at + 3] = after[i]!;
    at += ENTRY;
  }
  return out;
}

/** Writes the changes into `cells`. False when the patch does not fit. */
export function applyCellDiff(cells: Uint8Array, bytes: Uint8Array): boolean {
  if (bytes.length % ENTRY !== 0) return false;
  for (let at = 0; at < bytes.length; at += ENTRY) {
    const i = bytes[at]! | (bytes[at + 1]! << 8) | (bytes[at + 2]! << 16);
    if (i >= cells.length) return false;
    cells[i] = bytes[at + 3]!;
  }
  return true;
}
