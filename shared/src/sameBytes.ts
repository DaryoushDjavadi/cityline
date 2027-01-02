/**
 * Whether two layers of the map are equal, four cells at a time. Most of the time nothing changed since the last look,
 * so ask this before a loop over every cell.
 */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  const n = a.length;
  if (n !== b.length) return false;
  let i = 0;
  if ((a.byteOffset & 3) === 0 && (b.byteOffset & 3) === 0) {
    const words = n >> 2;
    const wa = new Uint32Array(a.buffer, a.byteOffset, words);
    const wb = new Uint32Array(b.buffer, b.byteOffset, words);
    for (let w = 0; w < words; w += 1) if (wa[w] !== wb[w]) return false;
    i = words * 4;
  }
  for (; i < n; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

/** A number that changes with any entry of a layer, two (or four) entries at a time. Only for comparing with itself. */
export function layerHash(layer: Uint8Array | Uint16Array): number {
  const bytes = layer.byteLength;
  let hash = 2166136261;
  let i = 0;
  if ((layer.byteOffset & 3) === 0) {
    const words = new Uint32Array(layer.buffer, layer.byteOffset, bytes >> 2);
    for (let w = 0; w < words.length; w += 1) {
      hash = Math.imul(hash ^ words[w]!, 16777619);
      hash ^= hash >>> 15;
    }
    i = (words.length * 4) / layer.BYTES_PER_ELEMENT;
  }
  for (; i < layer.length; i += 1) {
    hash = Math.imul(hash ^ layer[i]!, 16777619);
    hash ^= hash >>> 15;
  }
  return hash;
}
