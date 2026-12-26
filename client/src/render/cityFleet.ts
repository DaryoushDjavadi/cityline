/**
 * Cityline-Fuhrpark: eigene Low-Poly-Fahrzeuge mit Pixel-Texturen.
 * Daten unter /models/cityline-cars/: fleet.bin (Positionen Int16 in mm, Normalen Int8, UVs Uint16),
 * fleet.json (Offsets je Fahrzeug) und gemeinsame Texturatlanten (0 sauber, 1 dreckig, 2 kaputt).
 * Die ersten (count - tinted) Vertices haben feste Farben, der Rest ist weißer Lack zum Einfärben.
 */
import * as THREE from "three";

const BASE = "/models/cityline-cars/";

interface FleetEntry {
  wear: 0 | 1 | 2;
  count: number;
  tinted: number;
  position: number;
  normal: number;
  uv: number;
  size: [number, number, number];
}

export interface FleetModel {
  key: string;
  /** Breite, Höhe, Länge in Welteinheiten. */
  size: [number, number, number];
  material: THREE.MeshStandardMaterial;
  body: THREE.BufferGeometry | null;
  paint: THREE.BufferGeometry | null;
}

const models = new Map<string, FleetModel>();
let loading: Promise<void> | null = null;

function texture(loader: THREE.TextureLoader, file: string): Promise<THREE.Texture> {
  return loader.loadAsync(BASE + file).then((map) => {
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
    map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;
    return map;
  });
}

function slice(data: ArrayBuffer, entry: FleetEntry, start: number, count: number): THREE.BufferGeometry | null {
  if (count <= 0) return null;
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(count * 3);
  const rawPosition = new Int16Array(data, entry.position + start * 6, count * 3);
  for (let i = 0; i < position.length; i += 1) position[i] = rawPosition[i]! / 1000;
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(data, entry.normal + start * 3, count * 3), 3, true));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(data, entry.uv + start * 4, count * 2), 2, true));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

async function load(): Promise<void> {
  const textures = new THREE.TextureLoader();
  const [meta, data, lights, ...atlases] = await Promise.all([
    fetch(BASE + "fleet.json").then((r): Promise<Record<string, FleetEntry>> => r.json()),
    fetch(BASE + "fleet.bin").then((r) => r.arrayBuffer()),
    texture(textures, "atlas-lights.png"),
    texture(textures, "atlas0.png"),
    texture(textures, "atlas1.png"),
    texture(textures, "atlas2.png"),
  ]);
  const materials = (atlases as THREE.Texture[]).map(
    (map) => new THREE.MeshStandardMaterial({ map, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6, metalness: 0.08 }),
  );
  for (const [key, entry] of Object.entries(meta as Record<string, FleetEntry>)) {
    const fixed = entry.count - entry.tinted;
    models.set(key, {
      key,
      size: entry.size,
      material: materials[entry.wear]!,
      body: slice(data, entry, 0, fixed),
      paint: slice(data, entry, fixed, entry.tinted),
    });
  }
}

/** Lädt den Fuhrpark einmal; schlägt das fehl, bleiben die bisherigen Automodelle im Einsatz. */
export function loadFleet(): Promise<void> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    console.warn("Fuhrpark konnte nicht geladen werden", error);
  });
  return loading;
}

export function fleetModel(key: string): FleetModel | null {
  return models.get(key) ?? null;
}

export function fleetModels(): Iterable<FleetModel> {
  return models.values();
}

const tintedMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** Einzelnes Fahrzeug (nicht instanziert), z. B. für Unfälle, Einsätze und Baustellen. */
export function fleetObject(key: string, color = 0xffffff): THREE.Group | null {
  const model = models.get(key);
  if (!model) return null;
  const group = new THREE.Group();
  if (model.body) group.add(new THREE.Mesh(model.body, model.material));
  if (model.paint) {
    const id = `${model.material.uuid}:${color}`;
    let material = tintedMaterials.get(id);
    if (!material) {
      material = model.material.clone();
      material.color.set(color);
      tintedMaterials.set(id, material);
    }
    group.add(new THREE.Mesh(model.paint, material));
  }
  for (const child of group.children) {
    child.castShadow = true;
    child.receiveShadow = true;
  }
  return group;
}

/** Familienautos je Basistyp; die Auswahl bleibt pro Auto stabil. Häufige Einträge stehen mehrfach drin. */
const FAMILY: Record<string, readonly string[]> = {
  sedan: ["limo", "limo", "limo", "sport"],
  hatch: ["klein", "klein", "klein", "sport"],
  wagon: ["gelaende", "gelaende", "kombi", "pickup"],
  van: ["van"],
};

export function fleetKeyFor(walker: { id: string; kind: string; model?: string }): string {
  if (walker.model) return walker.model;
  let hash = 0;
  for (let i = 0; i < walker.id.length; i += 1) hash = (Math.imul(hash, 31) + walker.id.charCodeAt(i)) >>> 0;
  const list = FAMILY[walker.kind] ?? FAMILY["sedan"]!;
  return list[hash % list.length]!;
}
