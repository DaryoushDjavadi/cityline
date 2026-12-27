import type * as THREE from "three";

interface Sent {
  /** Was die Grafikkarte zuletzt bekommen hat (ab dem zweiten Aufruf; NaN = noch nie geschickt). */
  data: Float32Array | null;
  version: number;
}
const sent = new WeakMap<THREE.BufferAttribute, Sent>();

/**
 * Send only what is really shown AND really changed to the graphics card. A plain `needsUpdate` sends the whole reserved
 * space every time, even if 7 of 2,848 places are in use, and shirt colours again in every frame. Set `mesh.count` first.
 */
export function uploadUsed(attribute: THREE.BufferAttribute, count: number): void {
  if (count <= 0) return;
  const array = attribute.array;
  const used = Math.min(array.length, count * attribute.itemSize);
  const known = sent.get(attribute);
  // Erster Aufruf, oder jemand hat selbst `needsUpdate` gesetzt: alles Gezeigte schicken.
  if (!known || known.version !== attribute.version || (known.data && known.data.length !== array.length)) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, used);
    attribute.needsUpdate = true;
    if (known) {
      known.data?.fill(NaN);
      for (let i = 0; known.data && i < used; i += 1) known.data[i] = array[i]!;
      known.version = attribute.version;
    } else sent.set(attribute, { data: null, version: attribute.version });
    return;
  }
  // Viele Puffer werden nur einmal gefüllt, darum entsteht die Kopie erst beim zweiten Mal.
  const data = (known.data ??= new Float32Array(array.length).fill(NaN));
  let from = 0;
  while (from < used && data[from] === array[from]) from += 1;
  if (from === used) return;
  let to = used;
  while (data[to - 1] === array[to - 1]) to -= 1;
  for (let i = from; i < to; i += 1) data[i] = array[i]!;
  // Noch nicht abgeholte Änderungen (Netz war nicht im Bild) bleiben vorgemerkt.
  for (const range of attribute.updateRanges) {
    from = Math.min(from, range.start);
    to = Math.max(to, range.start + range.count);
  }
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(from, to - from);
  attribute.needsUpdate = true;
  known.version = attribute.version;
}

/** Platzzahl setzen und Lage und Farbe schicken; leer bleibt leer. */
export function finishInstances(mesh: THREE.InstancedMesh, count: number): void {
  mesh.count = count;
  uploadUsed(mesh.instanceMatrix, count);
  if (mesh.instanceColor) uploadUsed(mesh.instanceColor, count);
}
