/** 0.197: Low-poly Three.js character builder, cached face close-up portrait renderer & live 3D editor stage. */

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

function makeMat(color: number, roughness = 0.78): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
    flatShading: true,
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
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  parent.add(mesh);
  return mesh;
}

/** Build a modular low-poly resident-style character rig (height ~1.58m, feet at y = 0). */
export function buildAvatarRig(config: AvatarConfig): THREE.Group {
  const skinCol = AVATAR_SKINS[config.skin]?.num ?? AVATAR_SKINS[0]!.num;
  const hairCol = AVATAR_HAIR_COLORS[config.hairColor]?.num ?? AVATAR_HAIR_COLORS[0]!.num;
  const shirtCol = AVATAR_SHIRT_COLORS[config.shirtColor]?.num ?? AVATAR_SHIRT_COLORS[0]!.num;
  const pantsCol = AVATAR_PANTS_COLORS[config.pantsColor]?.num ?? AVATAR_PANTS_COLORS[0]!.num;

  const skinMat = makeMat(skinCol, 0.72);
  const hairMat = makeMat(hairCol, 0.82);
  const shirtMat = makeMat(shirtCol, 0.76);
  const pantsMat = makeMat(pantsCol, 0.84);
  const shoeMat = makeMat(0x2b2420, 0.85);
  const soleMat = makeMat(0xefe6d4, 0.8);
  const whiteMat = makeMat(0xfaf6ec, 0.65);
  const darkMat = makeMat(0x1b1815, 0.5);
  const mouthMat = makeMat(0x7c3e32, 0.7);
  const accentMat = makeMat(0xf2b33d, 0.65);

  const root = new THREE.Group();

  // Legs & shoes (y: 0..0.62)
  for (const side of [-1, 1] as const) {
    const lx = side * 0.125;
    addPart(root, new THREE.CylinderGeometry(0.088, 0.08, 0.48, 7), pantsMat, lx, 0.34, 0);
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
    addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 5), whiteMat, -0.055, 1.04, 0.135);
    addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 5), whiteMat, 0.055, 1.04, 0.135);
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
    addPart(root, new THREE.SphereGeometry(0.085, 7, 6), shirtMat, side * 0.26, 1.08, 0);
    if (isShortSleeve) {
      addPart(root, new THREE.CylinderGeometry(0.068, 0.064, 0.16, 7), shirtMat, ax, 1.01, 0, 0, 0, side * 0.08);
      addPart(root, new THREE.CylinderGeometry(0.058, 0.052, 0.26, 7), skinMat, side * 0.31, 0.82, 0.01, 0, 0, side * 0.06);
    } else {
      addPart(root, new THREE.CylinderGeometry(0.07, 0.058, 0.4, 7), shirtMat, side * 0.305, 0.89, 0.01, 0, 0, side * 0.07);
    }
    addPart(root, new THREE.SphereGeometry(0.06, 7, 6), skinMat, side * 0.32, 0.67, 0.02);
  }

  // Neck
  addPart(root, new THREE.CylinderGeometry(0.08, 0.085, 0.1, 7), skinMat, 0, 1.18, 0);

  // Head group (centered at y = 1.37)
  const head = new THREE.Group();
  head.position.set(0, 1.37, 0);
  root.add(head);

  // Slightly faceted low-poly head
  addPart(head, new THREE.IcosahedronGeometry(0.205, 1), skinMat, 0, 0, 0);
  // Ears & nose
  addPart(head, new THREE.SphereGeometry(0.044, 6, 5), skinMat, -0.2, -0.01, 0);
  addPart(head, new THREE.SphereGeometry(0.044, 6, 5), skinMat, 0.2, -0.01, 0);
  addPart(head, new THREE.BoxGeometry(0.042, 0.052, 0.055), skinMat, 0, -0.015, 0.195);

  // Friendly eyes + brows + smile
  for (const side of [-1, 1] as const) {
    addPart(head, new THREE.SphereGeometry(0.032, 6, 5), whiteMat, side * 0.072, 0.026, 0.175);
    addPart(head, new THREE.SphereGeometry(0.02, 6, 5), darkMat, side * 0.072, 0.024, 0.198);
    addPart(head, new THREE.BoxGeometry(0.068, 0.018, 0.022), hairMat, side * 0.072, 0.074, 0.184, 0, 0, side * -0.08);
  }
  addPart(head, new THREE.BoxGeometry(0.082, 0.02, 0.02), mouthMat, 0, -0.076, 0.184);
  addPart(head, new THREE.BoxGeometry(0.028, 0.018, 0.02), mouthMat, -0.048, -0.068, 0.181, 0, 0, -0.35);
  addPart(head, new THREE.BoxGeometry(0.028, 0.018, 0.02), mouthMat, 0.048, -0.068, 0.181, 0, 0, 0.35);

  // Modular hair styles
  if (config.hairStyle === "short") {
    addPart(head, new THREE.IcosahedronGeometry(0.212, 1), hairMat, 0, 0.065, -0.02);
    addPart(head, new THREE.BoxGeometry(0.32, 0.07, 0.12), hairMat, 0, 0.15, 0.09);
  } else if (config.hairStyle === "quiff") {
    addPart(head, new THREE.IcosahedronGeometry(0.21, 1), hairMat, 0, 0.065, -0.025);
    addPart(head, new THREE.BoxGeometry(0.22, 0.12, 0.22), hairMat, 0.02, 0.21, 0.08, -0.22, 0, -0.14);
  } else if (config.hairStyle === "bob") {
    addPart(head, new THREE.IcosahedronGeometry(0.218, 1), hairMat, 0, 0.065, -0.02);
    addPart(head, new THREE.BoxGeometry(0.09, 0.26, 0.22), hairMat, -0.18, -0.04, -0.01);
    addPart(head, new THREE.BoxGeometry(0.09, 0.26, 0.22), hairMat, 0.18, -0.04, -0.01);
    addPart(head, new THREE.BoxGeometry(0.36, 0.28, 0.14), hairMat, 0, -0.04, -0.15);
  } else if (config.hairStyle === "bun") {
    addPart(head, new THREE.IcosahedronGeometry(0.212, 1), hairMat, 0, 0.062, -0.02);
    addPart(head, new THREE.IcosahedronGeometry(0.095, 1), hairMat, 0, 0.27, -0.09);
  } else if (config.hairStyle === "curly") {
    const puffs: [number, number, number, number][] = [
      [0, 0.19, 0.04, 0.115],
      [-0.12, 0.17, 0.02, 0.105],
      [0.12, 0.17, 0.02, 0.105],
      [-0.18, 0.07, -0.02, 0.095],
      [0.18, 0.07, -0.02, 0.095],
      [0, 0.14, -0.12, 0.12],
      [-0.12, 0.07, -0.14, 0.1],
      [0.12, 0.07, -0.14, 0.1],
    ];
    for (const [px, py, pz, r] of puffs) {
      addPart(head, new THREE.IcosahedronGeometry(r, 1), hairMat, px, py, pz);
    }
  }

  // Modular accessories
  if (config.accessory === "cap") {
    addPart(head, new THREE.CylinderGeometry(0.205, 0.218, 0.12, 9), shirtMat, 0, 0.16, 0);
    addPart(head, new THREE.BoxGeometry(0.32, 0.032, 0.2), darkMat, 0, 0.108, 0.16, 0.08, 0, 0);
    addPart(head, new THREE.SphereGeometry(0.028, 6, 5), accentMat, 0, 0.225, 0);
  } else if (config.accessory === "sunhat") {
    const strawMat = makeMat(0xe8cd8b, 0.85);
    addPart(head, new THREE.CylinderGeometry(0.36, 0.38, 0.03, 12), strawMat, 0, 0.13, 0);
    addPart(head, new THREE.CylinderGeometry(0.18, 0.21, 0.14, 10), strawMat, 0, 0.21, 0);
    addPart(head, new THREE.CylinderGeometry(0.212, 0.215, 0.04, 10), shirtMat, 0, 0.155, 0);
  } else if (config.accessory === "glasses") {
    const frameMat = makeMat(0x1f2421, 0.4);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xbfe0f5,
      roughness: 0.2,
      metalness: 0.1,
      transparent: true,
      opacity: 0.38,
    });
    for (const side of [-1, 1] as const) {
      addPart(head, new THREE.BoxGeometry(0.11, 0.082, 0.02), frameMat, side * 0.075, 0.024, 0.205);
      addPart(head, new THREE.BoxGeometry(0.086, 0.058, 0.024), lensMat, side * 0.075, 0.024, 0.206);
    }
    addPart(head, new THREE.BoxGeometry(0.05, 0.018, 0.02), frameMat, 0, 0.032, 0.206);
  } else if (config.accessory === "scarf") {
    const scarfMat = makeMat(0xd64527, 0.8);
    addPart(root, new THREE.CylinderGeometry(0.145, 0.155, 0.11, 9), scarfMat, 0, 1.165, 0.01);
    addPart(root, new THREE.BoxGeometry(0.095, 0.24, 0.05), scarfMat, 0.08, 1.03, 0.145, 0.1, 0, -0.08);
  }

  return root;
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) geos.add(mesh.geometry);
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => mats.add(m));
      else if (mesh.material) mats.add(mesh.material);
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
    canvas.width = 128;
    canvas.height = 128;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(128, 128, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x203b2c);
    const hemi = new THREE.HemisphereLight(0xfff6e5, 0x2b4536, 1.35);
    const key = new THREE.DirectionalLight(0xfff4df, 1.45);
    key.position.set(1.6, 2.4, 2.5);
    const rim = new THREE.DirectionalLight(0xf2b33d, 0.45);
    rim.position.set(-1.8, 1.6, -1.4);
    scene.add(hemi, key, rim);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    // Warm close-up of face & shoulders from slight 3/4 angle
    camera.position.set(0.24, 1.44, 1.18);
    camera.lookAt(0, 1.35, 0);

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
  const key = avatarKey(config);
  const cached = portraitCache.get(key);
  if (cached) return cached;

  let dataUrl: string;
  if (ensurePortraitRig() && portraitRenderer && portraitScene && portraitCamera) {
    const rig = buildAvatarRig(config);
    rig.rotation.y = -0.18;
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
  private yaw = -0.32;
  private dragging = false;
  private lastX = 0;
  private disposed = false;

  constructor(host: HTMLElement, initial: AvatarConfig) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x183024);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    this.camera.position.set(0, 1.06, 3.05);
    this.camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xfff5e3, 0x264132, 1.35);
    const key = new THREE.DirectionalLight(0xfff6e5, 1.45);
    key.position.set(2.2, 3.4, 2.8);
    const rim = new THREE.DirectionalLight(0xf2b33d, 0.5);
    rim.position.set(-2.2, 2.1, -1.8);
    this.scene.add(hemi, key, rim);

    // Subtle Parkschild wooden/stone pedestal under feet
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.08, 12),
      makeMat(0x2d4b3a, 0.88),
    );
    ped.position.y = -0.04;
    const pedRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.02, 12),
      makeMat(0xd9c48f, 0.72),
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
      renderer.toneMappingExposure = 1.08;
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
