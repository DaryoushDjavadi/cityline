import * as THREE from "three";

let cached: THREE.CanvasTexture | null = null;

/** Weicher runder Tropfen für Gischt-Partikel (ohne Textur zeichnet PointsMaterial Quadrate). */
export function softDotTexture(): THREE.CanvasTexture {
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d")!;
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,255,255,1)");
  fade.addColorStop(0.55, "rgba(255,255,255,0.85)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  cached = new THREE.CanvasTexture(canvas);
  return cached;
}
