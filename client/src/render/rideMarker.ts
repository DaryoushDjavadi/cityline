/** The own start flag of a ride, like the session marker in skate games. */
import * as THREE from "three";
import { Soup } from "./boxSoup.ts";

export interface MarkSpot { x: number; y: number; z: number; yaw: number }

export class RideMarker {
  spot: MarkSpot | null = null;
  private mesh: THREE.Group | null = null;

  set(scene: THREE.Object3D, spot: MarkSpot): void {
    this.spot = spot;
    if (!this.mesh) {
      const soup = new Soup();
      soup.box(0, 0.8, 0, 0.05, 1.6, 0.05, 0, 0x5b4c58);
      soup.box(0.31, 1.36, 0, 0.58, 0.4, 0.03, 0, 0xf5b83a);
      soup.box(0.31, 1.36, 0, 0.3, 0.13, 0.04, 0, 0xd9482c);
      const flag = new THREE.Mesh(soup.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
      flag.castShadow = true;
      flag.position.x = 0.7;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf5b83a, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
      ring.position.y = 0.16;
      this.mesh = new THREE.Group();
      this.mesh.add(flag, ring);
    }
    this.mesh.position.set(spot.x, spot.y, spot.z);
    this.mesh.rotation.y = spot.yaw;
    scene.add(this.mesh);
  }

  /** Off the board: the flag goes, the place is kept for the next ride in this city. */
  rest(): void {
    const { spot } = this;
    this.clear();
    this.spot = spot;
  }

  clear(): void {
    this.spot = null;
    if (!this.mesh) return;
    this.mesh.removeFromParent();
    this.mesh.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      (part.material as THREE.Material).dispose();
    });
    this.mesh = null;
  }
}
