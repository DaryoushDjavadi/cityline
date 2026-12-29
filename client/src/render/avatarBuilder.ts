/** 0.197 / 0.200 / 0.202: Expressive stylized Three.js character builder, studio 3/4 portrait renderer and tile pictures. */

import * as THREE from "three";
import {
  avatarBackdrop,
  avatarKey,
  renderAvatarPortraitSvg,
  type AvatarConfig,
} from "../ui/avatarConfig.ts";
import { artReady } from "./artTextures.ts";
import { RIDER_JOINTS, buildAvatarRig } from "./figureBuilder.ts";

/** 0.202: Cache version bump so existing profiles immediately render the new expressive studio portraits. */
export const PORTRAIT_CACHE_VERSION = "v6";

export { RIDER_JOINTS, buildAvatarRig };

export function disposeObjectTree(obj: THREE.Object3D): void {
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

  // The painting on the shirt is still on its way: ask again next time
  if (artReady(config.artShirt, "shirt")) portraitCache.set(key, dataUrl);
  return dataUrl;
}

/** Camera on one part of the figure: height it looks at, distance, turn of the figure. */
export interface AvatarView {
  y: number;
  d: number;
  yaw: number;
}

/** One small picture of a figure for a tile in the editor, drawn into the tile's own canvas. */
export function drawAvatarThumb(target: HTMLCanvasElement, config: AvatarConfig, view: AvatarView): boolean {
  const ctx = target.getContext("2d");
  if (!ctx || !ensurePortraitRig()) return false;
  const camera = portraitCamera!;
  const rig = buildAvatarRig(config, { detail: 0.6 });
  rig.rotation.y = view.yaw;
  const position = camera.position.clone();
  const turn = camera.quaternion.clone();
  camera.position.set(0, view.y + view.d * 0.04, view.d);
  camera.lookAt(0, view.y, 0);
  portraitScene!.add(rig);
  portraitRenderer!.render(portraitScene!, camera);
  portraitScene!.remove(rig);
  camera.position.copy(position);
  camera.quaternion.copy(turn);
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(portraitRenderer!.domElement, 0, 0, target.width, target.height);
  disposeObjectTree(rig);
  return true;
}
