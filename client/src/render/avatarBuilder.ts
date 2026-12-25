/** 0.197 / 0.200: Friendly stylized Three.js character builder, cached face close-up portrait renderer & live 3D editor stage. */

import * as THREE from "three";
import {
  AVATAR_HAIR_COLORS,
  AVATAR_PANTS_COLORS,
  AVATAR_SHIRT_COLORS,
  AVATAR_SKINS,
  avatarKey,
  renderAvatarPortraitSvg,
  type AvatarConfig,
} from "../ui/avatarConfig.ts";

/** 0.200: Cache version bump so existing profiles immediately render the new friendly portraits. */
export const PORTRAIT_CACHE_VERSION = "v2";

function makeMat(color: number, roughness = 0.72, flatShading = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.03,
    flatShading,
  });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

/** Build a friendly, modular stylized resident character rig (height ~1.58m, feet at y = 0). */
export function buildAvatarRig(config: AvatarConfig): THREE.Group {
  const skinCol = AVATAR_SKINS[config.skin]?.num ?? AVATAR_SKINS[0]!.num;
  const hairCol = AVATAR_HAIR_COLORS[config.hairColor]?.num ?? AVATAR_HAIR_COLORS[0]!.num;
  const shirtCol = AVATAR_SHIRT_COLORS[config.shirtColor]?.num ?? AVATAR_SHIRT_COLORS[0]!.num;
  const pantsCol = AVATAR_PANTS_COLORS[config.pantsColor]?.num ?? AVATAR_PANTS_COLORS[0]!.num;

  const skinMat = makeMat(skinCol, 0.68, false);
  const noseCol = new THREE.Color(skinCol).lerp(new THREE.Color(0xe68b76), 0.14).getHex();
  const noseMat = makeMat(noseCol, 0.68, false);
  const hairMat = makeMat(hairCol, 0.76, false);
  const browCol = new THREE.Color(hairCol).lerp(new THREE.Color(0x3a2a22), 0.25).getHex();
  const browMat = makeMat(browCol, 0.78, false);
  const shirtMat = makeMat(shirtCol, 0.74, false);
  const pantsMat = makeMat(pantsCol, 0.82, false);
  const shoeMat = makeMat(0x2b2420, 0.82, false);
  const soleMat = makeMat(0xefe6d4, 0.78, false);
  const whiteMat = makeMat(0xfaf6ec, 0.62, false);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x231b17,
    roughness: 0.22,
    metalness: 0.06,
    flatShading: false,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf28c7d,
    roughness: 0.85,
    metalness: 0,
    transparent: true,
    opacity: 0.34,
    flatShading: false,
  });
  const mouthMat = makeMat(0x9b4d40, 0.66, false);
  const accentMat = makeMat(0xf2b33d, 0.62, false);

  const root = new THREE.Group();

  // Legs & shoes (y: 0..0.62)
  for (const side of [-1, 1] as const) {
    const lx = side * 0.125;
    addPart(root, new THREE.CylinderGeometry(0.088, 0.08, 0.48, 12), pantsMat, lx, 0.34, 0);
    addPart(root, new THREE.BoxGeometry(0.15, 0.095, 0.24), shoeMat, lx, 0.06, 0.035);
    addPart(root, new THREE.BoxGeometry(0.156, 0.025, 0.25), soleMat, lx, 0.015, 0.035);
  }

  // Pelvis / waistband
  addPart(root, new THREE.BoxGeometry(0.39, 0.14, 0.23), pantsMat, 0, 0.62, 0);

  // Torso (y: 0.69..1.16)
  addPart(root, new THREE.BoxGeometry(0.44, 0.46, 0.25), shirtMat, 0, 0.92, 0);

  // Shirt style details
  if (config.shirtStyle === "polo") {
    addPart(root, new THREE.BoxGeometry(0.24, 0.07, 0.26), whiteMat, 0, 1.13, 0.01);
    addPart(root, new THREE.BoxGeometry(0.06, 0.14, 0.03), whiteMat, 0, 1.05, 0.13);
  } else if (config.shirtStyle === "hoodie") {
    addPart(root, new THREE.BoxGeometry(0.28, 0.14, 0.05), shirtMat, 0, 0.8, 0.135);
    addPart(root, new THREE.BoxGeometry(0.3, 0.11, 0.15), shirtMat, 0, 1.15, -0.1);
    addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), whiteMat, -0.055, 1.04, 0.135);
    addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), whiteMat, 0.055, 1.04, 0.135);
  } else if (config.shirtStyle === "jacket") {
    addPart(root, new THREE.BoxGeometry(0.14, 0.43, 0.258), whiteMat, 0, 0.92, 0.008);
    addPart(root, new THREE.BoxGeometry(0.16, 0.46, 0.265), shirtMat, -0.145, 0.92, 0.008);
    addPart(root, new THREE.BoxGeometry(0.16, 0.46, 0.265), shirtMat, 0.145, 0.92, 0.008);
    addPart(root, new THREE.BoxGeometry(0.08, 0.14, 0.04), shirtMat, -0.09, 1.08, 0.135, 0, 0, 0.28);
    addPart(root, new THREE.BoxGeometry(0.08, 0.14, 0.04), shirtMat, 0.09, 1.08, 0.135, 0, 0, -0.28);
  }

  // Arms + hands
  for (const side of [-1, 1] as const) {
    const ax = side * 0.295;
    const isShortSleeve = config.shirtStyle === "tee" || config.shirtStyle === "polo";
    addPart(root, new THREE.SphereGeometry(0.088, 12, 10), shirtMat, side * 0.255, 1.08, 0);
    if (isShortSleeve) {
      addPart(root, new THREE.CylinderGeometry(0.068, 0.064, 0.16, 12), shirtMat, ax, 1.01, 0, 0, 0, side * 0.08);
      addPart(root, new THREE.CylinderGeometry(0.058, 0.052, 0.26, 12), skinMat, side * 0.31, 0.82, 0.01, 0, 0, side * 0.06);
    } else {
      addPart(root, new THREE.CylinderGeometry(0.07, 0.058, 0.4, 12), shirtMat, side * 0.305, 0.89, 0.01, 0, 0, side * 0.07);
    }
    addPart(root, new THREE.SphereGeometry(0.06, 12, 10), skinMat, side * 0.32, 0.67, 0.02);
  }

  // Soft neck
  addPart(root, new THREE.CylinderGeometry(0.076, 0.084, 0.11, 14), skinMat, 0, 1.18, 0);

  // Head group (centered at y = 1.37)
  const head = new THREE.Group();
  head.position.set(0, 1.37, 0);
  root.add(head);

  // 0.200: Smooth, friendly rounded head (no jagged low-poly face facets)
  addPart(head, new THREE.SphereGeometry(0.208, 24, 18), skinMat, 0, 0, 0, 0, 0, 0, 0.99, 1.02, 0.96);

  // Soft rounded ears & cute small button nose
  addPart(head, new THREE.SphereGeometry(0.044, 14, 12), skinMat, -0.198, -0.012, -0.008, 0, 0, 0, 0.64, 0.96, 0.84);
  addPart(head, new THREE.SphereGeometry(0.044, 14, 12), skinMat, 0.198, -0.012, -0.008, 0, 0, 0, 0.64, 0.96, 0.84);
  addPart(head, new THREE.SphereGeometry(0.023, 12, 10), noseMat, 0, -0.02, 0.194, 0, 0, 0, 0.92, 0.82, 0.8);

  // 0.200: Friendly stylized dark button/oval eyes with crisp white catchlight + soft brows + rosy cheeks
  for (const side of [-1, 1] as const) {
    // Oval dark button eye
    addPart(head, new THREE.SphereGeometry(0.027, 14, 12), eyeMat, side * 0.068, 0.022, 0.178, 0, 0, 0, 0.92, 1.14, 0.54);
    // Warm white catchlight dot (upper-right of each eye)
    addPart(head, new THREE.SphereGeometry(0.0088, 10, 8), catchlightMat, side * 0.068 + 0.008, 0.032, 0.193);
    // Gentle soft rounded eyebrow
    addPart(head, new THREE.SphereGeometry(0.034, 12, 8), browMat, side * 0.068, 0.072, 0.174, 0, 0, side * -0.1, 1.0, 0.24, 0.28);
    // Subtle warm rosy cheek accent
    addPart(head, new THREE.SphereGeometry(0.033, 12, 10), cheekMat, side * 0.104, -0.032, 0.162, 0, side * 0.28, 0, 1.12, 0.62, 0.24);
  }

  // Warm curved smile (smooth arc instead of a hard dark bar)
  addPart(
    head,
    new THREE.TorusGeometry(0.044, 0.0085, 10, 20, Math.PI * 0.66),
    mouthMat,
    0,
    -0.042,
    0.184,
    0.14,
    0,
    Math.PI + Math.PI * 0.17,
  );

  // Smooth modular hair styles
  if (config.hairStyle === "short") {
    addPart(head, new THREE.SphereGeometry(0.214, 22, 16), hairMat, 0, 0.056, -0.022, 0, 0, 0, 1.0, 0.94, 0.98);
    addPart(head, new THREE.SphereGeometry(0.11, 16, 12), hairMat, -0.065, 0.148, 0.082, 0, 0, 0.18, 1.15, 0.56, 0.85);
    addPart(head, new THREE.SphereGeometry(0.105, 16, 12), hairMat, 0.07, 0.146, 0.078, 0, 0, -0.16, 1.1, 0.54, 0.84);
  } else if (config.hairStyle === "quiff") {
    addPart(head, new THREE.SphereGeometry(0.212, 22, 16), hairMat, 0, 0.054, -0.025, 0, 0, 0, 0.99, 0.94, 0.98);
    addPart(head, new THREE.SphereGeometry(0.125, 18, 14), hairMat, 0.015, 0.195, 0.068, -0.22, 0, -0.14, 1.05, 0.72, 1.18);
  } else if (config.hairStyle === "bob") {
    addPart(head, new THREE.SphereGeometry(0.22, 22, 16), hairMat, 0, 0.052, -0.022, 0, 0, 0, 1.02, 0.96, 1.0);
    addPart(head, new THREE.CapsuleGeometry(0.058, 0.16, 8, 14), hairMat, -0.178, -0.04, -0.012, 0, 0, 0.08);
    addPart(head, new THREE.CapsuleGeometry(0.058, 0.16, 8, 14), hairMat, 0.178, -0.04, -0.012, 0, 0, -0.08);
    addPart(head, new THREE.SphereGeometry(0.19, 18, 14), hairMat, 0, -0.045, -0.1, 0, 0, 0, 1.02, 0.92, 0.65);
  } else if (config.hairStyle === "bun") {
    addPart(head, new THREE.SphereGeometry(0.214, 22, 16), hairMat, 0, 0.055, -0.022, 0, 0, 0, 1.0, 0.95, 0.98);
    addPart(head, new THREE.SphereGeometry(0.095, 16, 14), hairMat, 0, 0.262, -0.065, 0, 0, 0, 1.04, 0.94, 1.0);
  } else if (config.hairStyle === "curly") {
    const puffs: [number, number, number, number][] = [
      [0, 0.185, 0.04, 0.112],
      [-0.118, 0.168, 0.02, 0.104],
      [0.118, 0.168, 0.02, 0.104],
      [-0.182, 0.068, -0.02, 0.094],
      [0.182, 0.068, -0.02, 0.094],
      [0, 0.14, -0.115, 0.12],
      [-0.12, 0.07, -0.135, 0.1],
      [0.12, 0.07, -0.135, 0.1],
    ];
    for (const [px, py, pz, r] of puffs) {
      addPart(head, new THREE.SphereGeometry(r, 14, 12), hairMat, px, py, pz);
    }
  }

  // Modular accessories
  if (config.accessory === "cap") {
    addPart(head, new THREE.CylinderGeometry(0.205, 0.218, 0.115, 18), shirtMat, 0, 0.158, 0);
    addPart(head, new THREE.BoxGeometry(0.31, 0.028, 0.19), eyeMat, 0, 0.108, 0.155, 0.08, 0, 0);
    addPart(head, new THREE.SphereGeometry(0.028, 10, 8), accentMat, 0, 0.222, 0);
  } else if (config.accessory === "sunhat") {
    const strawMat = makeMat(0xecd494, 0.82, false);
    addPart(head, new THREE.CylinderGeometry(0.35, 0.37, 0.028, 22), strawMat, 0, 0.132, 0);
    addPart(head, new THREE.CylinderGeometry(0.18, 0.21, 0.135, 18), strawMat, 0, 0.208, 0);
    addPart(head, new THREE.CylinderGeometry(0.212, 0.215, 0.038, 18), shirtMat, 0, 0.154, 0);
  } else if (config.accessory === "glasses") {
    const frameMat = makeMat(0x28302c, 0.36, false);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xd8f0ff,
      roughness: 0.14,
      metalness: 0.08,
      transparent: true,
      opacity: 0.24,
    });
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.TorusGeometry(0.047, 0.008, 10, 22), frameMat, side * 0.07, 0.022, 0.204);
      addPart(head, new THREE.CircleGeometry(0.042, 18), lensMat, side * 0.07, 0.022, 0.203);
    }
    addPart(head, new THREE.BoxGeometry(0.046, 0.012, 0.014), frameMat, 0, 0.028, 0.205);
  } else if (config.accessory === "scarf") {
    const scarfMat = makeMat(0xd64527, 0.78, false);
    addPart(root, new THREE.CylinderGeometry(0.135, 0.145, 0.09, 16), scarfMat, 0, 1.15, 0.01);
    addPart(root, new THREE.BoxGeometry(0.09, 0.22, 0.045), scarfMat, 0.08, 1.03, 0.135, 0, 0, -0.14);
  }

  return root;
}

function disposeObjectTree(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      geos.add(child.geometry);
      if (Array.isArray(child.material)) child.material.forEach((m) => mats.add(m));
      else mats.add(child.material);
    }
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

// --- Cached 3D face close-up portrait renderer ---
const portraitCache = new Map<string, string>();
let portraitRenderer: THREE.WebGLRenderer | null = null;
let portraitUnavailable = false;
let portraitScene: THREE.Scene | null = null;
let portraitCamera: THREE.PerspectiveCamera | null = null;

function ensurePortraitRig(): boolean {
  if (portraitUnavailable) return false;
  if (portraitRenderer && portraitScene && portraitCamera) return true;
  if (typeof document === "undefined") {
    portraitUnavailable = true;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 160;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(160, 160, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;

    const scene = new THREE.Scene();
    // 0.200: Friendly sunlit park-sage studio backdrop
    scene.background = new THREE.Color(0x355c47);
    // Soft studio lighting: bright hemisphere + front-elevated key + gentle fill + subtle warm rim
    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x7e9986, 1.85);
    const key = new THREE.DirectionalLight(0xfff8eb, 1.15);
    key.position.set(0.9, 1.5, 3.2);
    const fill = new THREE.DirectionalLight(0xfdecd2, 0.58);
    fill.position.set(-1.6, 0.85, 2.4);
    const rim = new THREE.DirectionalLight(0xf6c96b, 0.38);
    rim.position.set(-1.3, 1.8, -1.8);
    scene.add(hemi, key, fill, rim);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 10);
    // Centered friendly head & shoulders close-up
    camera.position.set(0.12, 1.38, 1.12);
    camera.lookAt(0, 1.32, 0);

    portraitRenderer = renderer;
    portraitScene = scene;
    portraitCamera = camera;
    return true;
  } catch {
    portraitUnavailable = true;
    return false;
  }
}

/** Render & cache a crisp close-up portrait of the avatar's face (WebGL 3D with SVG fallback). */
export function renderAvatarPortrait(config: AvatarConfig): string {
  const key = `${PORTRAIT_CACHE_VERSION}:${avatarKey(config)}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  let dataUrl: string;
  if (ensurePortraitRig() && portraitRenderer && portraitScene && portraitCamera) {
    const rig = buildAvatarRig(config);
    rig.rotation.y = -0.1;
    portraitScene.add(rig);
    portraitRenderer.render(portraitScene, portraitCamera);
    dataUrl = portraitRenderer.domElement.toDataURL("image/png");
    portraitScene.remove(rig);
    disposeObjectTree(rig);
  } else {
    dataUrl = renderAvatarPortraitSvg(config);
  }

  portraitCache.set(key, dataUrl);
  return dataUrl;
}

/** Live interactive 3D preview canvas inside the Character Editor. */
export class AvatarPreviewStage {
  private readonly host: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable = new THREE.Group();
  private rig: THREE.Group | null = null;
  private fallbackImg: HTMLImageElement | null = null;
  private raf = 0;
  private yaw = -0.22;
  private dragging = false;
  private lastX = 0;
  private disposed = false;

  constructor(host: HTMLElement, initial: AvatarConfig) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x284737);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    this.camera.position.set(0, 1.06, 3.05);
    this.camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x6f8b79, 1.75);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.2);
    key.position.set(1.6, 2.6, 3.2);
    const fill = new THREE.DirectionalLight(0xfdecd2, 0.55);
    fill.position.set(-1.8, 1.2, 2.4);
    const rim = new THREE.DirectionalLight(0xf6c96b, 0.42);
    rim.position.set(-2.0, 2.1, -1.8);
    this.scene.add(hemi, key, fill, rim);

    // Subtle Parkschild wooden/stone pedestal under feet
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.08, 20),
      makeMat(0x2d4b3a, 0.86, false),
    );
    ped.position.y = -0.04;
    const pedRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.02, 20),
      makeMat(0xd9c48f, 0.7, false),
    );
    pedRing.position.y = -0.005;
    this.turntable.add(ped, pedRing);
    this.scene.add(this.turntable);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.domElement.className = "av-stage-canvas";
      host.replaceChildren(renderer.domElement);
    } catch {
      const img = document.createElement("img");
      img.className = "av-stage-fallback";
      img.alt = "Charakter-Vorschau";
      this.fallbackImg = img;
      host.replaceChildren(img);
    }
    this.renderer = renderer;

    this.setConfig(initial);
    this.resize();

    host.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);

    if (this.renderer) {
      const tick = () => {
        if (this.disposed) return;
        if (!this.dragging) this.yaw += 0.0065;
        this.turntable.rotation.y = this.yaw;
        this.renderer?.render(this.scene, this.camera);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
  }

  private readonly onDown = (ev: PointerEvent) => {
    this.dragging = true;
    this.lastX = ev.clientX;
  };

  private readonly onMove = (ev: PointerEvent) => {
    if (!this.dragging) return;
    const dx = ev.clientX - this.lastX;
    this.lastX = ev.clientX;
    this.yaw += dx * 0.014;
  };

  private readonly onUp = () => {
    this.dragging = false;
  };

  setConfig(config: AvatarConfig): void {
    if (this.rig) {
      this.turntable.remove(this.rig);
      disposeObjectTree(this.rig);
      this.rig = null;
    }
    if (this.renderer) {
      this.rig = buildAvatarRig(config);
      this.turntable.add(this.rig);
      this.renderer.render(this.scene, this.camera);
    } else if (this.fallbackImg) {
      this.fallbackImg.src = renderAvatarPortraitSvg(config);
    }
  }

  resize(): void {
    if (!this.renderer) return;
    const rect = this.host.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.host.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    if (this.rig) {
      this.turntable.remove(this.rig);
      disposeObjectTree(this.rig);
      this.rig = null;
    }
    this.renderer?.dispose();
  }
}
