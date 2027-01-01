import * as THREE from "three";

/**
 * 0.303.46: Große Instanz-Puffer (Bäume, Felsen, Bordsteine, Asphalt, Leitungen, Rohre, Masten) wurden immer
 * für die größtmögliche Insel reserviert (bis 98 304 Plätze, je ~7 MB samt Upload-Kopie), auch wenn nur ein
 * paar hundert Plätze belegt sind. Jetzt starten sie klein und wachsen bei Bedarf; das Bild bleibt gleich.
 */
export function growInstances(mesh: THREE.InstancedMesh, slot: number): void {
  const cap = mesh.instanceMatrix.count;
  if (slot < cap) return;
  let next = Math.max(64, cap);
  while (next <= slot) next *= 2;
  const oldM = mesh.instanceMatrix;
  const nm = new Float32Array(next * 16);
  nm.set((oldM.array as Float32Array).subarray(0, Math.min(oldM.array.length, nm.length)));
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(nm, 16).setUsage(oldM.usage);
  (oldM as unknown as { dispose?: () => void }).dispose?.();
  const oldC = mesh.instanceColor;
  if (oldC) {
    const nc = new Float32Array(next * 3);
    nc.set((oldC.array as Float32Array).subarray(0, Math.min(oldC.array.length, nc.length)));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(nc, 3).setUsage(oldC.usage);
  }
}
