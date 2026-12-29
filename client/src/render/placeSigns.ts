/** Names on the map: a small sign post where one walks by, and lettering above it that keeps its size from every height. */
import * as THREE from "three";
import type { Place } from "../../../shared/src/index.ts";
import { Soup } from "./boxSoup.ts";

const PAPER = ["#f5b83a", "#d9482c", "#2f9c9c"] as const;
const INK = ["#3f343d", "#fff8ea", "#fff8ea"] as const;
const PLUM = 0x5b4c58;
/** Height of the lettering in CSS pixels. */
const PIXELS = [24, 32, 24] as const;
/** Where the lettering floats above the ground. */
const LIFT = [9, 26, 9] as const;

interface Sign { key: string; place: Place; group: THREE.Group; label: THREE.Sprite; ratio: number }

export class PlaceSigns {
  readonly group = new THREE.Group();
  /** Off on foot and in photos. */
  labels = true;
  groundAt: (x: number, z: number) => number = () => 0;
  private readonly signs = new Map<number, Sign>();
  private seen: unknown = null;
  private readonly postMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  private readonly spot = new THREE.Vector3();

  constructor() { this.group.name = "place-signs"; }

  show(places: readonly Place[] | undefined): void {
    if (places === this.seen) return;
    this.seen = places;
    const gone = new Set(this.signs.keys());
    for (const place of places ?? []) {
      gone.delete(place.id);
      const key = `${place.name}|${place.kind}|${place.x}|${place.z}`;
      const old = this.signs.get(place.id);
      if (old?.key === key) {
        old.place = place;
        old.group.position.y = this.groundAt(place.x, place.z);
        continue;
      }
      if (old) this.drop(old);
      this.signs.set(place.id, this.build(place, key));
    }
    for (const id of gone) this.drop(this.signs.get(id)!);
  }

  private drop(sign: Sign): void {
    this.signs.delete(sign.place.id);
    this.group.remove(sign.group);
    sign.group.traverse((part) => {
      if (part instanceof THREE.Mesh) part.geometry.dispose();
      const material = (part as THREE.Mesh | THREE.Sprite).material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
      if (!material || material === this.postMaterial) return;
      material.map?.dispose();
      material.dispose();
    });
  }

  private build(place: Place, key: string): Sign {
    const { map, ratio } = lettering(place.name, place.kind);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }));
    label.position.y = LIFT[place.kind]!;
    label.renderOrder = 20;
    const group = new THREE.Group();
    group.position.set(place.x, this.groundAt(place.x, place.z), place.z);
    group.add(label);
    if (place.kind > 0) {
      const soup = new Soup();
      const wide = Math.min(4.2, Math.max(1.6, ratio * 0.52));
      soup.box(0, 1.6, 0, 0.13, 3.2, 0.13, 0, PLUM);
      soup.box(0, 2.72, 0, wide + 0.12, 0.64, 0.1, 0, 0xf6ebd9);
      const post = new THREE.Mesh(soup.geometry(), this.postMaterial);
      post.castShadow = true;
      const face = new THREE.PlaneGeometry(wide, 0.52);
      const paint = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 });
      const front = new THREE.Mesh(face, paint);
      front.position.set(0, 2.72, 0.06);
      const back = new THREE.Mesh(face, paint);
      back.position.set(0, 2.72, -0.06);
      back.rotation.y = Math.PI;
      const stand = new THREE.Group();
      stand.rotation.y = Math.PI / 4;
      // Beside the lane: streets run through the middle of their field
      if (place.kind === 2) {
        const corner = (v: number): number => Math.floor(v / 10) * 10 + 9.2 - v;
        stand.position.set(corner(place.x), 0, corner(place.z));
      }
      stand.add(post, front, back);
      group.add(stand);
    }
    this.group.add(group);
    return { key, place, group, label, ratio };
  }

  update(camera: THREE.PerspectiveCamera, height: number): void {
    if (this.signs.size === 0) return;
    const unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
    for (const { label, ratio, place, group } of this.signs.values()) {
      const far = camera.position.distanceTo(group.position);
      // Close by the post itself can be read; from very far only districts stay
      const near = Math.min(1, Math.max(0, (far - 45) / 30));
      const away = place.kind === 1 ? 1 : Math.min(1, Math.max(0, (620 - far) / 90));
      const see = this.labels ? near * away : 0;
      label.visible = see > 0.01;
      if (!label.visible) continue;
      (label.material as THREE.SpriteMaterial).opacity = see;
      const tall = PIXELS[place.kind]! * unit;
      label.scale.set(tall * ratio, tall, 1);
    }
  }

  /** The lettering under a tap. */
  pick(camera: THREE.PerspectiveCamera, x: number, y: number, rect: DOMRect): Place | null {
    for (const { label, ratio, place } of this.signs.values()) {
      if (!label.visible) continue;
      label.getWorldPosition(this.spot).project(camera);
      if (this.spot.z > 1) continue;
      const half = Math.max(22, PIXELS[place.kind]! / 2);
      if (Math.abs(rect.top + (0.5 - this.spot.y * 0.5) * rect.height - y) < half && Math.abs(rect.left + (this.spot.x * 0.5 + 0.5) * rect.width - x) < Math.max(half, (PIXELS[place.kind]! * ratio) / 2)) return place;
    }
    return null;
  }
}

function lettering(name: string, kind: number): { map: THREE.CanvasTexture; ratio: number } {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d")!;
  const style = getComputedStyle(document.body);
  const font = kind === 1 ? `400 52px ${style.getPropertyValue("--cl-sign") || "sans-serif"}` : `700 54px ${style.getPropertyValue("--cl-text") || "sans-serif"}`;
  pen.font = font;
  const text = kind === 0 ? `★ ${name}` : name;
  const w = Math.ceil(pen.measureText(text).width) + 52;
  canvas.width = w;
  canvas.height = 88;
  pen.font = font;
  pen.fillStyle = "#f6ebd9";
  pen.beginPath();
  pen.roundRect(0, 0, w, 88, 16);
  pen.fill();
  pen.fillStyle = PAPER[kind]!;
  pen.beginPath();
  pen.roundRect(5, 5, w - 10, 78, 12);
  pen.fill();
  pen.fillStyle = INK[kind]!;
  pen.textBaseline = "middle";
  pen.fillText(text, 26, 47);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, ratio: w / 88 };
}
