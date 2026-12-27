/** 0.197 / 0.200 / 0.202: Expressive stylized Three.js character builder, studio 3/4 portrait renderer & live 3D editor stage. */

import * as THREE from "three";
import {
  avatarBackdrop,
  avatarKey,
  renderAvatarPortraitSvg,
  type AvatarConfig,
} from "../ui/avatarConfig.ts";
import { RIDER_JOINTS, buildAvatarRig } from "./figureBuilder.ts";

/** 0.202: Cache version bump so existing profiles immediately render the new expressive studio portraits. */
export const PORTRAIT_CACHE_VERSION = "v5";

export { RIDER_JOINTS, buildAvatarRig };

function disposeObjectTree(obj: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  obj.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (node.geometry) geos.add(node.geometry);
      const m = node.material;
      if (Array.isArray(m)) m.forEach((item) => mats.add(item));
      else if (m) mats.add(m);
    }
  });
  geos.forEach((g) => g.dispose());
  // Figuren teilen sich ihre Materialien
  mats.forEach((m) => { if (!m.userData.shared) m.dispose(); });
}

// --- Cached 3D studio close-up portrait renderer ---
const PORTRAIT_SIZE = 200;
const portraitCache = new Map<string, string>();
let portraitRenderer: THREE.WebGLRenderer | null = null;
let portraitUnavailable = false;
let portraitScene: THREE.Scene | null = null;
let portraitCamera: THREE.PerspectiveCamera | null = null;
let portraitCompositeCanvas: HTMLCanvasElement | null = null;

function ensurePortraitRig(): boolean {
  if (portraitUnavailable) return false;
  if (portraitRenderer && portraitScene && portraitCamera && portraitCompositeCanvas) return true;
  if (typeof document === "undefined") {
    portraitUnavailable = true;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = PORTRAIT_SIZE;
    canvas.height = PORTRAIT_SIZE;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
    renderer.setPixelRatio(1);
    renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    // 0.202: Soft 3-point studio lighting (warm daylight key + cream fill + marquee-gold rim)
    const hemi = new THREE.HemisphereLight(0xfffbf2, 0x869e8d, 1.72);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.32);
    key.position.set(1.35, 1.85, 3.0);
    const fill = new THREE.DirectionalLight(0xfbe9cf, 0.62);
    fill.position.set(-1.8, 0.9, 2.3);
    const rim = new THREE.DirectionalLight(0xf7c966, 0.72);
    rim.position.set(-1.45, 1.95, -2.0);
    scene.add(hemi, key, fill, rim);

    const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 10);
    // Warm head & shoulders studio close-up
    camera.position.set(0.08, 1.37, 1.18);
    camera.lookAt(0, 1.31, 0);

    const comp = document.createElement("canvas");
    comp.width = PORTRAIT_SIZE;
    comp.height = PORTRAIT_SIZE;

    portraitRenderer = renderer;
    portraitScene = scene;
    portraitCamera = camera;
    portraitCompositeCanvas = comp;
    return true;
  } catch {
    portraitUnavailable = true;
    return false;
  }
}

/** Render & cache a crisp 3/4 studio close-up portrait of the avatar (WebGL 3D composited on Parkschild backdrop, SVG fallback). */
export function renderAvatarPortrait(config: AvatarConfig): string {
  const key = `${PORTRAIT_CACHE_VERSION}:${avatarKey(config)}`;
  const cached = portraitCache.get(key);
  if (cached) return cached;

  let dataUrl: string;
  if (ensurePortraitRig() && portraitRenderer && portraitScene && portraitCamera && portraitCompositeCanvas) {
    const rig = buildAvatarRig(config, { portraitPose: true });
    // Dynamic 3/4 hero angle (~13 deg) instead of stiff frontal passport pose
    rig.rotation.y = 0.22;
    portraitScene.add(rig);
    portraitRenderer.render(portraitScene, portraitCamera);

    const ctx = portraitCompositeCanvas.getContext("2d");
    if (ctx) {
      const bg = avatarBackdrop(config);
      ctx.clearRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      const grad = ctx.createRadialGradient(
        PORTRAIT_SIZE * 0.46,
        PORTRAIT_SIZE * 0.36,
        PORTRAIT_SIZE * 0.06,
        PORTRAIT_SIZE * 0.5,
        PORTRAIT_SIZE * 0.5,
        PORTRAIT_SIZE * 0.72,
      );
      grad.addColorStop(0, bg.glowHex);
      grad.addColorStop(0.55, bg.hex);
      grad.addColorStop(1, bg.edgeHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      ctx.drawImage(portraitRenderer.domElement, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
      dataUrl = portraitCompositeCanvas.toDataURL("image/png");
    } else {
      dataUrl = portraitRenderer.domElement.toDataURL("image/png");
    }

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
  private yaw = 0.24;
  private dragging = false;
  private lastX = 0;
  private disposed = false;

  constructor(host: HTMLElement, initial: AvatarConfig) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(avatarBackdrop(initial).num);
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    this.camera.position.set(0, 1.06, 3.05);
    this.camera.lookAt(0, 0.88, 0);

    const hemi = new THREE.HemisphereLight(0xfffbf2, 0x768f7e, 1.72);
    const key = new THREE.DirectionalLight(0xfff7e8, 1.28);
    key.position.set(1.6, 2.6, 3.2);
    const fill = new THREE.DirectionalLight(0xfbe9cf, 0.6);
    fill.position.set(-1.8, 1.2, 2.4);
    const rim = new THREE.DirectionalLight(0xf7c966, 0.62);
    rim.position.set(-2.0, 2.1, -1.8);
    this.scene.add(hemi, key, fill, rim);

    // Subtle Parkschild wooden/stone pedestal under feet
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.62, 0.08, 22),
      new THREE.MeshStandardMaterial({ color: 0x4a3a4f, roughness: 0.86 }),
    );
    ped.position.y = -0.04;
    const pedRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.58, 0.02, 22),
      new THREE.MeshStandardMaterial({ color: 0xd9482c, roughness: 0.7 }),
    );
    pedRing.position.y = -0.005;
    this.turntable.add(ped, pedRing);
    this.scene.add(this.turntable);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.14;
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
        if (!this.dragging) this.yaw += 0.006;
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
      this.scene.background = new THREE.Color(avatarBackdrop(config).num);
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
