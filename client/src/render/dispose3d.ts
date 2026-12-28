import * as THREE from "three";

/**
 * 0.208: Dispose all unique BufferGeometries and Materials inside an Object3D subtree.
 * Pass optional skipSets for shared geometries/materials owned by a parent layer.
 */
export function disposeObject3D(
  root: THREE.Object3D,
  skipGeos?: ReadonlySet<THREE.BufferGeometry>,
  skipMats?: ReadonlySet<THREE.Material>,
): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && (!skipGeos || !skipGeos.has(mesh.geometry))) {
      geos.add(mesh.geometry);
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && (!skipMats || !skipMats.has(m))) mats.add(m);
      }
    } else if (mat && (!skipMats || !skipMats.has(mat))) {
      mats.add(mat);
    }
  });
  for (const g of geos) g.dispose();
  // Figures share their materials: throwing them away means compiling them again for the next one
  for (const m of mats) if (!m.userData.shared) m.dispose();
}
