/** A fresh building goes up floor by floor inside a scaffold. Only for the eyes: in the city it counts from the first moment. */
import * as THREE from "three";

export const SITE_MS = 10_000;
/** So many go up at the same time; a whole quarter at once just pops in. */
export const SITES_MAX = 10;
const FLOORS = 5;
const BARS = 4 + 3 * 4;

/** How much of the building stands, 0…1, after `t` (0…1) of the time: floor after floor, with a short rest in between. */
export function siteHeight(t: number): number {
  if (t >= 0.94) return 1;
  const at = Math.max(0, t) / 0.94 * FLOORS;
  const floor = Math.floor(at);
  const u = Math.min(1, (at - floor) / 0.55);
  return Math.max(0.03, Math.min(1, (floor + u * u * (3 - 2 * u)) / FLOORS));
}
/** Which floor is being put up. */
export const siteFloor = (t: number): number => Math.min(FLOORS, Math.floor(Math.max(0, t) / 0.94 * FLOORS));

export interface Site { x: number; y: number; z: number; rotY: number; /** Size of the building. */ w: number; d: number; h: number; t: number }

export class BuildSites {
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private count = 0;

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), SITES_MAX * BARS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SITES_MAX * BARS * 3), 3);
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** Costs nothing while nobody builds. */
  show(sites: readonly Site[]): void {
    if (sites.length === 0 && this.count === 0) return;
    let n = 0;
    const post = new THREE.Color(0xc08a54);
    const plank = new THREE.Color(0xf5b83a);
    const bar = (site: Site, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.Color): void => {
      const [s, c] = [Math.sin(site.rotY), Math.cos(site.rotY)];
      this.dummy.position.set(site.x + x * c + z * s, site.y + y, site.z + z * c - x * s);
      this.dummy.rotation.y = site.rotY;
      this.dummy.scale.set(sx, sy, sz);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(n, this.dummy.matrix);
      this.mesh.setColorAt(n, color);
      n += 1;
    };
    for (const site of sites.slice(0, SITES_MAX)) {
      // Goes up a little ahead of the walls and is taken down at the end
      const left = site.t > 0.9 ? Math.max(0, 1 - (site.t - 0.9) / 0.1) : 1;
      const tall = Math.max(0.6, site.h * Math.min(1, siteHeight(site.t) + 0.22) + 0.3) * left;
      if (tall < 0.05) continue;
      const [w, d] = [site.w / 2 + 0.18, site.d / 2 + 0.18];
      for (const [x, z] of [[-w, -d], [w, -d], [-w, d], [w, d]] as const) bar(site, x, tall / 2, z, 0.14, tall, 0.14, post);
      for (let k = 1; k <= 3; k += 1) {
        const y = (site.h * k) / 3;
        if (y > tall) break;
        for (const z of [-d, d]) bar(site, 0, y, z, w * 2, 0.1, 0.24, plank);
        for (const x of [-w, w]) bar(site, x, y, 0, 0.24, 0.1, d * 2, plank);
      }
    }
    this.count = this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
