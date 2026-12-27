import type * as THREE from "three";

/**
 * Send only the instances that are really shown to the graphics card. A plain `needsUpdate` sends the whole reserved
 * space every time, even if 7 of 2,848 places are in use. Set `mesh.count` first. Nothing shown = nothing sent.
 */
export function uploadUsed(attribute: THREE.InstancedBufferAttribute, count: number): void {
  if (count <= 0) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
