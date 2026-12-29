/**
 * Cityline-Fuhrpark: eigene Low-Poly-Fahrzeuge mit Pixel-Texturen.
 * Daten unter /models/cityline-cars/: fleet.bin (Positionen Int16 in mm, Normalen Int8, UVs Uint16),
 * fleet.json (Offsets je Fahrzeug) und gemeinsame Texturatlanten (0 sauber, 1 dreckig, 2 kaputt).
 * Die ersten (count - tinted) Vertices haben feste Farben, der Rest ist weißer Lack zum Einfärben.
 */
import { BASE_URL } from "../base.ts";
import * as THREE from "three";

const BASE = BASE_URL + "models/cityline-cars/";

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
  /** 0.209.1: wheel geometry kept in model space, with axle centers per vertex. */
  wheels: THREE.BufferGeometry | null;
  wheelRadius: number;
}

/**
 * Einige Modelle kamen verbeult an. Für den Verkehr werden sie repariert: lose Teile weg, Rost und Risse umgefärbt.
 * Die verbeulte Fassung bleibt als `<name>:unfall` für Unfallstellen. Zahlen sind Vertex-Bereiche [Start, Anzahl].
 */
const REPAIRS: Record<string, { drop?: [number, number][]; lamp?: [number, number][]; keepWreck?: boolean }> = {
  kombi: { drop: [[1824, 36], [1860, 36], [1896, 36]], lamp: [[480, 36]], keepWreck: true },
  pickup: { drop: [[1368, 36], [1404, 36], [1440, 36]], lamp: [[504, 36]], keepWreck: true },
  kipper: { lamp: [[492, 36]] },
  bagger: {},
  radlader: {},
};
/** Felder der Farbpalette (Zeile, Spalte in 6 x 6). */
const RUST = [3, 3];
const CRACKED = [4, 5];

function repaired(data: ArrayBuffer, entry: FleetEntry, plan: { drop?: [number, number][]; lamp?: [number, number][] }): ArrayBuffer {
  const copy = data.slice(0);
  const uv = new Uint16Array(copy, entry.uv, entry.count * 2);
  const position = new Int16Array(copy, entry.position, entry.count * 3);
  const tile = 65535 / 6;
  const move = (i: number, row: number, col: number): void => {
    uv[i * 2] = Math.round(((uv[i * 2]! / tile) % 1) * tile + col * tile);
    uv[i * 2 + 1] = Math.round(((uv[i * 2 + 1]! / tile) % 1) * tile + row * tile);
  };
  for (let i = 0; i < entry.count; i += 3) {
    // Mitte des Dreiecks entscheidet über das Feld
    const col = Math.floor((uv[i * 2]! + uv[i * 2 + 2]! + uv[i * 2 + 4]!) / 3 / tile);
    const row = Math.floor((uv[i * 2 + 1]! + uv[i * 2 + 3]! + uv[i * 2 + 5]!) / 3 / tile);
    for (let k = i; k < i + 3; k += 1) {
      if (row === CRACKED[0] && col === CRACKED[1]) move(k, 0, 4);
      else if (row === RUST[0] && col === RUST[1]) {
        if (i >= entry.count - entry.tinted) move(k, 5, 0);
        else move(k, 0, 3);
      }
    }
  }
  for (const [start, count] of plan.lamp ?? []) for (let i = start; i < start + count; i += 1) move(i, 1, 3);
  for (const [start, count] of plan.drop ?? []) for (let i = start * 3; i < (start + count) * 3; i += 1) position[i] = position[start * 3 + (i % 3)]!;
  return copy;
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
  const [meta, data, lights, paintwork] = await Promise.all([
    fetch(BASE + "fleet.json").then((r): Promise<Record<string, FleetEntry>> => r.json()),
    fetch(BASE + "fleet.bin").then((r) => r.arrayBuffer()),
    texture(textures, "atlas-lights.png"),
    texture(textures, "atlas0.png"),
  ]);
  // Clean model-kit paint for every car: the muddy and rusty atlases (1, 2) read as noise from the city view.
  const material = new THREE.MeshStandardMaterial({ map: paintwork, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6, metalness: 0.08 });
  const add = (key: string, entry: FleetEntry, data: ArrayBuffer): void => {
    const fixed = entry.count - entry.tinted;
    const body = slice(data, entry, 0, fixed);
    const paint = slice(data, entry, fixed, entry.tinted);
    const split = separateWheels(body, paint);
    models.set(key, {
      key,
      size: entry.size,
      material,
      body: split.body,
      paint: split.paint,
      wheels: split.wheels,
      wheelRadius: split.radius,
    });
  };
  for (const [key, entry] of Object.entries(meta as Record<string, FleetEntry>)) {
    const plan = REPAIRS[key];
    if (plan?.keepWreck) add(`${key}:unfall`, entry, data);
    add(key, entry, plan ? repaired(data, entry, plan) : data);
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
  attachFleetWheels(group, key);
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
interface WheelComp {
  tris: number[];
  minx: number;
  maxx: number;
  miny: number;
  maxy: number;
  minz: number;
  maxz: number;
  n: number;
}

function wheelComponents(geos: (THREE.BufferGeometry | null)[]): { comps: WheelComp[]; owners: { geo: THREE.BufferGeometry; tri: number }[] } {
  const owners: { geo: THREE.BufferGeometry; tri: number }[] = [];
  const parent: number[] = [];
  const find = (start: number): number => {
    let i = start;
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  // Corners on the same millimetre belong together. One whole number per corner: text keys made up half the loading time.
  const seen = new Map<number, number>();
  const step = (v: number): number => Math.round(v * 1000) + 50_000;
  for (const geo of geos) {
    if (!geo) continue;
    const pos = geo.getAttribute("position").array;
    const tris = Math.floor(pos.length / 9);
    for (let t = 0; t < tris; t += 1) {
      const id = owners.length;
      owners.push({ geo, tri: t });
      parent.push(id);
      for (let k = 0; k < 3; k += 1) {
        const i = (t * 3 + k) * 3;
        const key = (step(pos[i]!) * 100_000 + step(pos[i + 1]!)) * 100_000 + step(pos[i + 2]!);
        const prev = seen.get(key);
        if (prev !== undefined) {
          const a = find(prev);
          const b = find(id);
          if (a !== b) parent[a] = b;
        } else seen.set(key, id);
      }
    }
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < owners.length; i += 1) {
    const root = find(i);
    const list = groups.get(root);
    if (list) list.push(i);
    else groups.set(root, [i]);
  }
  const comps: WheelComp[] = [];
  for (const ids of groups.values()) {
    let minx = 9;
    let maxx = -9;
    let miny = 9;
    let maxy = -9;
    let minz = 9;
    let maxz = -9;
    for (const id of ids) {
      const owner = owners[id]!;
      const pos = owner.geo.getAttribute("position");
      for (let k = 0; k < 3; k += 1) {
        const i = owner.tri * 3 + k;
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        minx = Math.min(minx, x);
        maxx = Math.max(maxx, x);
        miny = Math.min(miny, y);
        maxy = Math.max(maxy, y);
        minz = Math.min(minz, z);
        maxz = Math.max(maxz, z);
      }
    }
    comps.push({ tris: ids, minx, maxx, miny, maxy, minz, maxz, n: ids.length * 3 });
  }
  return { comps, owners };
}

function copyTriangles(
  geo: THREE.BufferGeometry | null,
  chosen: Set<number>,
  wantChosen: boolean,
  axleOf: Map<number, [number, number, number]>,
): THREE.BufferGeometry | null {
  if (!geo) return null;
  const pos = geo.getAttribute("position");
  const nrm = geo.getAttribute("normal");
  const uv = geo.getAttribute("uv");
  const tris = Math.floor(pos.count / 3);
  const keep: number[] = [];
  for (let t = 0; t < tris; t += 1) {
    if (chosen.has(t) === wantChosen) keep.push(t);
  }
  if (!wantChosen && keep.length === tris) return geo;
  if (keep.length === 0) return null;
  const count = keep.length * 3;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const axle = wantChosen ? new Float32Array(count * 3) : null;
  let w = 0;
  for (const t of keep) {
    const center = axleOf.get(t) ?? [0, 0, 0];
    for (let k = 0; k < 3; k += 1) {
      const i = t * 3 + k;
      position[w * 3] = pos.getX(i);
      position[w * 3 + 1] = pos.getY(i);
      position[w * 3 + 2] = pos.getZ(i);
      if (nrm) {
        normal[w * 3] = nrm.getX(i);
        normal[w * 3 + 1] = nrm.getY(i);
        normal[w * 3 + 2] = nrm.getZ(i);
      }
      if (uv) {
        uvs[w * 2] = uv.getX(i);
        uvs[w * 2 + 1] = uv.getY(i);
      }
      if (axle) {
        axle[w * 3] = center[0];
        axle[w * 3 + 1] = center[1];
        axle[w * 3 + 2] = center[2];
      }
      w += 1;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(position, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (axle) out.setAttribute("aAxle", new THREE.BufferAttribute(axle, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function mergeWheelParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const axle: number[] = [];
  for (const geo of parts) {
    const p = geo.getAttribute("position");
    const n = geo.getAttribute("normal");
    const u = geo.getAttribute("uv");
    const a = geo.getAttribute("aAxle");
    for (let i = 0; i < p.count; i += 1) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      axle.push(a.getX(i), a.getY(i), a.getZ(i));
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute("aAxle", new THREE.Float32BufferAttribute(axle, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/** Pull baked wheel components out of a fleet body so they can spin around their axle. */
function separateWheels(
  body: THREE.BufferGeometry | null,
  paint: THREE.BufferGeometry | null,
): { body: THREE.BufferGeometry | null; paint: THREE.BufferGeometry | null; wheels: THREE.BufferGeometry | null; radius: number } {
  const { comps, owners } = wheelComponents([body, paint]);
  const tire = (c: WheelComp) =>
    c.miny < 0.22 &&
    (c.minx > 0.28 || c.maxx < -0.28) &&
    c.n >= 60 &&
    c.maxy - c.miny > 0.45 &&
    Math.abs(c.maxz - c.minz - (c.maxy - c.miny)) < 0.45;
  const roller = (c: WheelComp) =>
    c.miny < 0.12 &&
    c.minx < -0.3 &&
    c.maxx > 0.3 &&
    c.maxx - c.minx > 1.1 &&
    c.maxy - c.miny > 0.8 &&
    Math.abs(c.maxz - c.minz - (c.maxy - c.miny)) < 0.55;
  const isCore = (c: WheelComp): boolean => tire(c) || roller(c);
  const size = (c: WheelComp): number => (isCore(c) ? 100 : 0) + c.maxy - c.miny;
  /** How far the part reaches from an axle: whatever sticks out further than the tread (mudguard, lamp, can) does not turn with it. */
  const reach = (c: WheelComp, y: number, z: number): number => {
    let far = 0;
    for (const id of c.tris) {
      const { geo, tri } = owners[id]!;
      const pos = geo.getAttribute("position");
      for (let i = tri * 3; i < tri * 3 + 3; i += 1) far = Math.max(far, Math.hypot(pos.getY(i) - y, pos.getZ(i) - z));
    }
    return far;
  };
  const groups: { t: WheelComp; y: number; z: number; r: number; parts: WheelComp[] }[] = [];
  for (const c of [...comps].sort((one, two) => size(two) - size(one))) {
    const cy = (c.miny + c.maxy) / 2;
    const cz = (c.minz + c.maxz) / 2;
    const home = groups.find((g) => {
      const wide = g.t.minx < -0.3 && g.t.maxx > 0.3;
      const side = wide || (g.t.minx > 0 ? c.minx > 0.22 : c.maxx < -0.22);
      return side && Math.abs(cy - g.y) < g.r && Math.abs(cz - g.z) < g.r && reach(c, g.y, g.z) <= g.r * 1.1;
    });
    if (home) home.parts.push(c);
    else if (isCore(c)) groups.push({ t: c, y: cy, z: cz, r: reach(c, cy, cz), parts: [c] });
  }
  if (groups.length === 0) return { body, paint, wheels: null, radius: 0.38 };
  const bodyDrop = new Set<number>();
  const paintDrop = new Set<number>();
  const axleBody = new Map<number, [number, number, number]>();
  const axlePaint = new Map<number, [number, number, number]>();
  let radius = 0.28;
  for (const g of groups) {
    const parts = g.parts;
    // The middle of the tyre alone: with everything around it the wheel would wobble
    const axle: [number, number, number] = [(g.t.minx + g.t.maxx) / 2, g.y, g.z];
    radius = Math.max(radius, (Math.max(...parts.map((p) => p.maxy)) - Math.min(...parts.map((p) => p.miny))) / 2);
    for (const part of parts) {
      for (const id of part.tris) {
        const owner = owners[id]!;
        if (owner.geo === body) {
          bodyDrop.add(owner.tri);
          axleBody.set(owner.tri, axle);
        } else {
          paintDrop.add(owner.tri);
          axlePaint.set(owner.tri, axle);
        }
      }
    }
  }
  const wheelParts: THREE.BufferGeometry[] = [];
  const wb = copyTriangles(body, bodyDrop, true, axleBody);
  const wp = copyTriangles(paint, paintDrop, true, axlePaint);
  if (wb) wheelParts.push(wb);
  if (wp) wheelParts.push(wp);
  const wheels = wheelParts.length === 0 ? null : wheelParts.length === 1 ? wheelParts[0]! : mergeWheelParts(wheelParts);
  return {
    body: copyTriangles(body, bodyDrop, false, axleBody),
    paint: copyTriangles(paint, paintDrop, false, axlePaint),
    wheels,
    radius,
  };
}

const wheelMaterials = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();

/** Material that spins wheel vertices around their axle by the instance attribute aSpin. */
export function wheelSpinMaterial(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const cached = wheelMaterials.get(base);
  if (cached) return cached;
  const material = base.clone();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aAxle;\nattribute float aSpin;")
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
      {
        float cs = cos(aSpin);
        float sn = sin(aSpin);
        float ny = objectNormal.y * cs - objectNormal.z * sn;
        float nz = objectNormal.y * sn + objectNormal.z * cs;
        objectNormal.y = ny;
        objectNormal.z = nz;
      }`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
      {
        vec3 rel = transformed - aAxle;
        float cs = cos(aSpin);
        float sn = sin(aSpin);
        float ry = rel.y * cs - rel.z * sn;
        float rz = rel.y * sn + rel.z * cs;
        transformed = vec3(rel.x, ry, rz) + aAxle;
      }`,
      );
  };
  material.customProgramCacheKey = () => "cityline-fleet-wheel-spin";
  wheelMaterials.set(base, material);
  return material;
}

/** Attach one mesh per wheel to a standalone fleet object, centered on its axle. */
export function attachFleetWheels(group: THREE.Group, key: string): void {
  const model = models.get(key);
  if (!model?.wheels) return;
  const geo = model.wheels;
  const axle = geo.getAttribute("aAxle");
  const pos = geo.getAttribute("position");
  const nrm = geo.getAttribute("normal");
  const uvs = geo.getAttribute("uv");
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i += 3) {
    const id = `${axle.getX(i).toFixed(2)},${axle.getY(i).toFixed(2)},${axle.getZ(i).toFixed(2)}`;
    const list = buckets.get(id);
    if (list) list.push(i);
    else buckets.set(id, [i]);
  }
  for (const [id, starts] of buckets) {
    const [ax, ay, az] = id.split(",").map(Number) as [number, number, number];
    const count = starts.length * 3;
    const position = new Float32Array(count * 3);
    const normal = new Float32Array(count * 3);
    const uv = new Float32Array(count * 2);
    let w = 0;
    for (const start of starts) {
      for (let k = 0; k < 3; k += 1) {
        const i = start + k;
        position[w * 3] = pos.getX(i) - ax;
        position[w * 3 + 1] = pos.getY(i) - ay;
        position[w * 3 + 2] = pos.getZ(i) - az;
        normal[w * 3] = nrm.getX(i);
        normal[w * 3 + 1] = nrm.getY(i);
        normal[w * 3 + 2] = nrm.getZ(i);
        uv[w * 2] = uvs ? uvs.getX(i) : 0;
        uv[w * 2 + 1] = uvs ? uvs.getY(i) : 0;
        w += 1;
      }
    }
    const wheelGeo = new THREE.BufferGeometry();
    wheelGeo.setAttribute("position", new THREE.BufferAttribute(position, 3));
    wheelGeo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    wheelGeo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(wheelGeo, model.material);
    mesh.position.set(ax, ay, az);
    mesh.castShadow = true;
    mesh.userData.fleetWheel = true;
    group.add(mesh);
  }
}

export function spinFleetWheels(root: THREE.Object3D, angle: number): void {
  root.traverse((obj) => {
    if (obj.userData.fleetWheel) obj.rotation.x = angle;
  });
}

export function fleetWheelRadius(key: string): number {
  return models.get(key)?.wheelRadius ?? 0.38;
}
