/**
 * Realistic visitors: Quaternius "Animated Men / Animated Women" (CC0, rigged, 1.8–2.8k triangles).
 *
 * Every model keeps its skeleton clips (Idle, Walk, Sitting, Clapping). We run them through one
 * AnimationMixer per model clone at load time and flatten a handful of key frames per clip into
 * vertex-colored static geometry. The renderers draw those frames with InstancedMesh, so hundreds of
 * visitors cost a few dozen draw calls instead of one skinned mesh + mixer each (iPhone 11 budget).
 * Clip frames are shared by every instance of a look; colour variants share position/normal buffers.
 *
 * Files: /models/quaternius/people/*.glb (meshopt-compressed, flat material colours, no textures).
 */
import { BASE_URL } from "../base.ts";
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

export const VISITOR_FILES = [
  "male-casual",
  "male-longsleeve",
  "male-shirt",
  "male-suit",
  "female-alternative",
  "female-casual",
  "female-dress",
  "female-tanktop",
] as const;

export interface VisitorLook {
  /** Index into VISITOR_FILES. */
  file: number;
  /** Optional sRGB overrides per glTF material name (skin, hair, shirt, dress, pants). */
  recolor?: Record<string, number>;
}

/** 24 diverse, harmonious Cityline looks (skin tones, hair, tops, jackets, dresses & pants). */
export type RoleLookKey =
  | "builder0" | "builder1" | "builder2" | "builder3"
  | "lumber0" | "lumber1" | "lumber2"
  | "farmer0" | "farmer1" | "farmer2";

/** 0.199: Workwear recolours of the Quaternius resident/visitor models (builders, lumberjacks, farmers). */
export const ROLE_LOOKS: Record<RoleLookKey, VisitorLook> = {
  builder0: { file: 1, recolor: { Skin: 0xe8c4a0, Shirt: 0xf06b22, Pants: 0x2b3e54, Hair: 0x3b281e } },
  builder1: { file: 0, recolor: { Skin: 0xc98f68, Shirt: 0xd8e030, Pants: 0x35404e, Hair: 0x1e1a18 } },
  builder2: { file: 2, recolor: { Skin: 0xdfb798, Shirt: 0x2f6aa8, Pants: 0x243e5e, Hair: 0x5c3a22, Hair2: 0x5c3a22 } },
  builder3: { file: 3, recolor: { Skin: 0x7c4d33, Jacket: 0xf06b22, Shirt: 0xf4eee0, Pants: 0x2d3844, Hair: 0x1a1512 } },
  lumber0: { file: 1, recolor: { Skin: 0xe6be9e, Shirt: 0xc83e2b, Pants: 0x2c4a6b, Hair: 0x4a2f1e } },
  lumber1: { file: 2, recolor: { Skin: 0xd29c74, Shirt: 0x356b43, Pants: 0x3b444f, Hair: 0x2b1e16, Hair2: 0x2b1e16 } },
  lumber2: { file: 0, recolor: { Skin: 0xf0cbb0, Shirt: 0xd48b2c, Pants: 0x2f435a, Hair: 0x7a4829 } },
  farmer0: { file: 1, recolor: { Skin: 0xe8c4a0, Shirt: 0x5c8f52, Pants: 0x2f5a8c, Hair: 0x5c3a22 } },
  farmer1: { file: 5, recolor: { Skin: 0xd8a882, Shirt: 0xe0b44a, Pants: 0x2f5a8c, Hair: 0x3b281e, HairBase: 0x3b281e } },
  farmer2: { file: 0, recolor: { Skin: 0x8d5a3b, Shirt: 0xd46a44, Pants: 0x32527a, Hair: 0x1a1512 } },
};

export const VISITOR_LOOKS: VisitorLook[] = [
  ...VISITOR_FILES.map((_, file) => ({ file })),
  { file: 0, recolor: { Skin: 0x8d5a3b, Shirt: 0xb84c3a, Pants: 0x364454, Hair: 0x1e1a18 } },
  { file: 0, recolor: { Skin: 0xf0cbb0, Shirt: 0x2c634b, Pants: 0x6b5a48, Hair: 0xc9964c } },
  { file: 1, recolor: { Skin: 0xc98f68, Shirt: 0xd9a448, Pants: 0x2e3b46, Hair: 0x3b281e } },
  { file: 1, recolor: { Skin: 0x5d3b29, Shirt: 0xe8dfd0, Pants: 0x3e5948, Hair: 0x141110 } },
  { file: 2, recolor: { Skin: 0x5b3a29, Shirt: 0x3d6ea8, Pants: 0x4b4742, Hair: 0x15110f, Hair2: 0x15110f } },
  { file: 2, recolor: { Skin: 0xdfb798, Shirt: 0xc9683b, Pants: 0x2e3e4e, Hair: 0x7a4829, Hair2: 0x7a4829 } },
  { file: 3, recolor: { Skin: 0xe6be9e, Jacket: 0x265441, Shirt: 0xf2e8cf, Pants: 0x233830, Hair: 0x8a847e } },
  { file: 3, recolor: { Skin: 0x7c4d33, Jacket: 0x4a5568, Shirt: 0xe2b15a, Pants: 0x323b48, Hair: 0x1a1512 } },
  { file: 4, recolor: { Skin: 0xecc4a6, Jacket: 0x8c3c36, Shirt: 0xf4ead2, Pants: 0x32404e, Hair: 0xb5651d, HairBase: 0xb5651d } },
  { file: 4, recolor: { Skin: 0x9c6745, Jacket: 0x2c5e4a, Shirt: 0xe8c474, Pants: 0x3c3a36, Hair: 0x1c1715, HairBase: 0x1c1715 } },
  { file: 5, recolor: { Skin: 0xe0b898, Shirt: 0xd8a64a, Pants: 0x39516b, Hair: 0xb5651d, HairBase: 0xb5651d } },
  { file: 5, recolor: { Skin: 0x6b432e, Shirt: 0x5c8f60, Pants: 0x463d35, Hair: 0x171311, HairBase: 0x171311 } },
  { file: 6, recolor: { Skin: 0x7a4c32, Dress: 0x2f6a8f, Hair: 0x1b1512, HairBase: 0x1b1512 } },
  { file: 6, recolor: { Skin: 0xf2ceb2, Dress: 0xc45646, Hair: 0xd1a052, HairBase: 0xd1a052 } },
  { file: 7, recolor: { Skin: 0xc88d67, Shirt: 0x3b7a62, Pants: 0x52463c, Hair: 0x2c1f18, HairBase: 0x2c1f18 } },
  { file: 7, recolor: { Skin: 0xe8bfa0, Shirt: 0xd88848, Pants: 0x3a4c60, Hair: 0x9c968e, HairBase: 0x9c968e } },
];

export const WALK_FRAMES = 6;
export const RUN_FRAMES = 6;
export const IDLE_FRAMES = 3;
export const STAND_FRAMES = 3;
export const CHEER_FRAMES = 5;
export const JUMP_FRAMES = 5;
/** Natural gait: two steps per clip loop. */
export const WALK_CYCLE_SECONDS = 1.04;
/** World distance covered per walk cycle for a person of height H (≈ 0.8 × body height). */
export const WALK_CYCLE_HEIGHT_RATIO = 0.8;
export const VISITOR_HEIGHT = 1.62;

interface FrameSpec {
  key: string;
  clip: RegExp;
  /** Fraction of the clip duration. */
  at: number;
  /** Ground this frame on its own lowest point (seated poses) instead of the standing feet. */
  regroundSelf?: boolean;
}

function frameSpecs(): FrameSpec[] {
  const specs: FrameSpec[] = [];
  for (let i = 0; i < IDLE_FRAMES; i += 1) specs.push({ key: `idle${i}`, clip: /Idle$/, at: 0.08 + (i / IDLE_FRAMES) * 0.5 });
  for (let i = 0; i < STAND_FRAMES; i += 1) specs.push({ key: `stand${i}`, clip: /Standing$/, at: 0.1 + (i / STAND_FRAMES) * 0.65 });
  for (let i = 0; i < WALK_FRAMES; i += 1) specs.push({ key: `walk${i}`, clip: /Walk$/, at: i / WALK_FRAMES });
  for (let i = 0; i < RUN_FRAMES; i += 1) specs.push({ key: `run${i}`, clip: /Run$/, at: i / RUN_FRAMES });
  specs.push({ key: "sit", clip: /Sitting$/, at: 0.35, regroundSelf: true });
  for (let i = 0; i < CHEER_FRAMES; i += 1) specs.push({ key: `cheer${i}`, clip: /Clapping$/, at: i / CHEER_FRAMES });
  for (let i = 0; i < JUMP_FRAMES; i += 1) specs.push({ key: `jump${i}`, clip: /Jump$/, at: 0.08 + (i / JUMP_FRAMES) * 0.72 });
  return specs;
}

export const VISITOR_POSE_KEYS: readonly string[] = frameSpecs().map((spec) => spec.key);

interface BakedModel {
  frames: Map<string, THREE.BufferGeometry>;
}

/** Bake every look into `${poseKey}:${lookIndex}` geometries. Throws if nothing usable came out. */
export async function bakeVisitorLooks(
  loader: GLTFLoader,
  baseUrl = BASE_URL + "models/quaternius/people/",
): Promise<Map<string, THREE.BufferGeometry>> {
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltfs = await Promise.all(
    VISITOR_FILES.map((name) => loader.loadAsync(`${baseUrl}${name}.glb`).catch((error) => {
      console.warn(`[visitors] ${name} failed`, error);
      return null;
    })),
  );
  const baked = gltfs.map((gltf) => (gltf ? bakeModel(gltf) : null));
  const out = new Map<string, THREE.BufferGeometry>();
  const spare = baked.find((model): model is BakedModel => model !== null);
  VISITOR_LOOKS.forEach((look, index) => {
    // A file that failed to load is replaced by a loaded one, so no look ever renders as nobody.
    const model = baked[look.file] ?? spare;
    if (!model) return;
    for (const [key, geo] of model.frames) {
      out.set(`${key}:${index}`, look.recolor && baked[look.file] ? recoloured(geo, look.recolor) : geo);
    }
  });
  for (const [roleKey, look] of Object.entries(ROLE_LOOKS) as [RoleLookKey, VisitorLook][]) {
    const model = baked[look.file] ?? spare;
    if (!model) continue;
    for (const [key, geo] of model.frames) {
      out.set(`${key}:role:${roleKey}`, look.recolor && baked[look.file] ? recoloured(geo, look.recolor) : geo);
    }
  }
    if (out.size === 0) throw new Error("no visitor models loaded");
  return out;
}

/** Per-frame bookkeeping so a recolour can find the material of every vertex. */
const materialOfVertex = new WeakMap<THREE.BufferGeometry, string[]>();

function recoloured(source: THREE.BufferGeometry, recolor: Record<string, number>): THREE.BufferGeometry {
  const names = materialOfVertex.get(source);
  const colors = source.getAttribute("color") as THREE.BufferAttribute;
  const next = new Float32Array(colors.array as Float32Array);
  const tint = new THREE.Color();
  if (names) {
    for (let i = 0; i < names.length; i += 1) {
      const hex = recolor[names[i]!];
      if (hex === undefined) continue;
      tint.setHex(hex);
      next[i * 3] = tint.r;
      next[i * 3 + 1] = tint.g;
      next[i * 3 + 2] = tint.b;
    }
  }
  const geo = new THREE.BufferGeometry();
  // Positions/normals/index are shared with the stock look — only colours differ.
  geo.setAttribute("position", source.getAttribute("position"));
  geo.setAttribute("normal", source.getAttribute("normal"));
  geo.setAttribute("color", new THREE.BufferAttribute(next, 3));
  geo.setIndex(source.getIndex());
  geo.boundingBox = source.boundingBox?.clone() ?? null;
  geo.boundingSphere = source.boundingSphere?.clone() ?? null;
  geo.userData.external = true;
  return geo;
}

function bakeModel(gltf: GLTF): BakedModel | null {
  // One skinned clone per model; clips are shared, one mixer per clip.
  const root = cloneSkinned(gltf.scene) as THREE.Group;
  const skinned: THREE.SkinnedMesh[] = [];
  root.traverse((object) => {
    const mesh = object as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) skinned.push(mesh);
  });
  if (skinned.length === 0) return null;

  const specs = frameSpecs();
  type Raw = { spec: FrameSpec; pieces: Piece[] };
  const raws: Raw[] = [];
  const byClip = new Map<string, FrameSpec[]>();
  for (const spec of specs) {
    const clip = gltf.animations.find((entry) => spec.clip.test(entry.name));
    if (!clip) continue;
    const list = byClip.get(clip.name) ?? [];
    list.push(spec);
    byClip.set(clip.name, list);
  }
  for (const [clipName, list] of byClip) {
    const clip = gltf.animations.find((entry) => entry.name === clipName)!;
    const mixer = new THREE.AnimationMixer(root);
    mixer.clipAction(clip).play();
    for (const spec of list) {
      mixer.setTime(clip.duration * spec.at);
      root.updateMatrixWorld(true);
      raws.push({ spec, pieces: skinned.map(samplePiece) });
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
  }
  const idle = raws.find((raw) => raw.spec.key === "idle0");
  if (!idle) return null;

  // Standing reference: scale to VISITOR_HEIGHT, feet on y = 0, centred on the model origin.
  const ref = boundsOf(idle.pieces);
  const scale = VISITOR_HEIGHT / Math.max(0.001, ref.max.y - ref.min.y);
  const frames = new Map<string, THREE.BufferGeometry>();
  for (const raw of raws) {
    const own = boundsOf(raw.pieces);
    const groundY = raw.spec.regroundSelf ? own.min.y : ref.min.y;
    frames.set(raw.spec.key, mergePieces(raw.pieces, scale, groundY));
  }
  return { frames };
}

interface Piece {
  positions: Float32Array;
  index: Uint32Array | Uint16Array | null;
  color: [number, number, number];
  material: string;
}

const vertex = new THREE.Vector3();

/** Skin one mesh at the current mixer pose into world-space positions (+ its flat material colour). */
function samplePiece(mesh: THREE.SkinnedMesh): Piece {
  mesh.skeleton.update();
  const source = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  const positions = new Float32Array(source.count * 3);
  for (let i = 0; i < source.count; i += 1) {
    vertex.fromBufferAttribute(source, i);
    mesh.applyBoneTransform(i, vertex);
    vertex.applyMatrix4(mesh.matrixWorld);
    positions[i * 3] = vertex.x;
    positions[i * 3 + 1] = vertex.y;
    positions[i * 3 + 2] = vertex.z;
  }
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const color = material?.color ?? new THREE.Color(0xffffff);
  const index = mesh.geometry.getIndex();
  return {
    positions,
    index: index ? (index.array as Uint32Array | Uint16Array) : null,
    color: [color.r, color.g, color.b],
    material: material?.name ?? "",
  };
}

function boundsOf(pieces: Piece[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const piece of pieces) {
    for (let i = 0; i < piece.positions.length; i += 3) {
      vertex.set(piece.positions[i]!, piece.positions[i + 1]!, piece.positions[i + 2]!);
      box.expandByPoint(vertex);
    }
  }
  return box;
}

function mergePieces(pieces: Piece[], scale: number, groundY: number): THREE.BufferGeometry {
  let verts = 0;
  let indices = 0;
  for (const piece of pieces) {
    verts += piece.positions.length / 3;
    indices += piece.index ? piece.index.length : piece.positions.length / 3;
  }
  const position = new Float32Array(verts * 3);
  const color = new Float32Array(verts * 3);
  const index = new Uint16Array(indices);
  const names: string[] = [];
  let v = 0;
  let c = 0;
  for (const piece of pieces) {
    const count = piece.positions.length / 3;
    for (let i = 0; i < count; i += 1) {
      position[(v + i) * 3] = piece.positions[i * 3]! * scale;
      position[(v + i) * 3 + 1] = (piece.positions[i * 3 + 1]! - groundY) * scale;
      position[(v + i) * 3 + 2] = piece.positions[i * 3 + 2]! * scale;
      color[(v + i) * 3] = piece.color[0];
      color[(v + i) * 3 + 1] = piece.color[1];
      color[(v + i) * 3 + 2] = piece.color[2];
      names.push(piece.material);
    }
    if (piece.index) for (let i = 0; i < piece.index.length; i += 1) index[c++] = piece.index[i]! + v;
    else for (let i = 0; i < count; i += 1) index[c++] = v + i;
    v += count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.userData.external = true;
  materialOfVertex.set(geo, names);
  return geo;
}
