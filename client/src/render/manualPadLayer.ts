import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { isManualPad, onWater, padSize, pieceTurn, streetPieces, PAD_DECK, PAD_WATER_BASE, PAD_WATER_RISE, SKATE_PAINTS, type CityState, type SkatePiece } from "../../../shared/src/index.ts";
import { streetGround } from "./roadTiles.ts";
import { STYLE } from "./modelStyle.ts";

function colorize(raw: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const geo = raw.index ? raw.toNonIndexed() : raw;
  geo.deleteAttribute("uv");
  const c = new THREE.Color(color);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position!.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return geo;
}

/** One pad in local space. Water: origin at the floating base. Land: origin on the ground. */
export function manualPadGeometry(kind: string, wet: boolean, paint: number): THREE.BufferGeometry {
  const { w, d } = padSize(kind);
  const parts: THREE.BufferGeometry[] = [];
  const top = wet ? PAD_WATER_RISE : PAD_DECK;
  const bottom = wet ? PAD_WATER_RISE - PAD_DECK : 0.02;
  parts.push(colorize(new THREE.BoxGeometry(w, top - bottom, d).translate(0, (top + bottom) / 2, 0), paint));
  // Grip stripes along the deck
  parts.push(colorize(new THREE.BoxGeometry(w * 0.62, 0.02, d * 0.9).translate(0, top + 0.005, 0), STYLE.cream));
  if (wet) {
    const apart = Math.max(0.5, w / 2 - 0.35);
    const r = 0.3;
    for (const s of [-1, 1]) {
      parts.push(colorize(new THREE.CapsuleGeometry(r, Math.max(1.2, d - 1), 3, 8).rotateX(Math.PI / 2).translate(s * apart, 0.04, 0), STYLE.plum));
      for (const band of [-0.3, 0.3]) {
        parts.push(colorize(new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.4, 8).rotateX(Math.PI / 2).translate(s * apart, 0.04, band * d), STYLE.yellow));
      }
    }
    for (const t of [-0.32, 0.32]) {
      parts.push(colorize(new THREE.BoxGeometry(apart * 2 + 0.1, 0.1, 0.26).translate(0, 0.04, t * d), STYLE.plum));
      parts.push(colorize(new THREE.BoxGeometry(0.16, bottom - 0.1, 0.16).translate(0, (bottom + 0.1) / 2, t * d), STYLE.cream));
    }
  } else {
    parts.push(colorize(new THREE.BoxGeometry(w + 0.12, 0.05, d + 0.12).translate(0, 0.025, 0), STYLE.plum));
  }
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return geo;
}

const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 });

export class ManualPadLayer {
  readonly group = new THREE.Group();
  private key = "";

  show(city: CityState, draft: readonly SkatePiece[] | null): void {
    const pieces = (draft ?? streetPieces(city)).filter((p) => isManualPad(p.k));
    const key = pieces.map((p) => `${p.k},${p.x},${p.z},${p.r},${p.c},${onWater(city, p.x, p.z) ? 1 : 0}`).join(";");
    if (key === this.key) return;
    this.key = key;
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
    }
    for (const p of pieces) {
      const wet = onWater(city, p.x, p.z);
      const mesh = new THREE.Mesh(manualPadGeometry(p.k, wet, SKATE_PAINTS[p.c]?.hex ?? STYLE.teal), MAT);
      const { sin, cos } = pieceTurn(p);
      mesh.position.set(p.x, wet ? PAD_WATER_BASE : streetGround(city, p.x, p.z), p.z);
      mesh.rotation.y = Math.atan2(sin, cos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
}
