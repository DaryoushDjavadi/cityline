/** The living figure in the character editor: breathes, blinks, looks around and reacts to a new choice. */
import * as THREE from "three";
import { AVATAR_SKINS, avatarBackdrop, renderAvatarPortraitSvg, type AvatarConfig } from "../ui/avatarConfig.ts";
import { onHead } from "./figureShapes.ts";
import { armStep, legStep } from "./gait.ts";
import { RIDER_JOINTS, buildAvatarRig, disposeObjectTree, type AvatarView } from "./avatarBuilder.ts";

export type AvatarMove = "wave" | "hop" | "spin" | "look" | "nod" | "cheer" | "run"
  | "wink" | "tongue" | "pout" | "cheeks" | "chin" | "shake" | "comb" | "tug" | "shrug" | "flex" | "hitch" | "shoes" | "tap" | "glasses" | "hat" | "scarf" | "behind" | "stretch" | "dance";
const MOVE_TIME: Record<AvatarMove, number> = {
  wave: 1.9, hop: 0.6, spin: 0.95, look: 1.3, nod: 0.8, cheer: 1.5, run: 1.9,
  wink: 1.1, tongue: 1.5, pout: 1.6, cheeks: 1.7, chin: 1.8, shake: 1.3, comb: 1.7, tug: 1.4, shrug: 1.2, flex: 1.9, hitch: 1.4, shoes: 1.9, tap: 1.4, glasses: 1.7, hat: 1.6, scarf: 1.5, behind: 1.6, stretch: 1.6, dance: 1.9,
};
const SIDES = [["left", -1], ["right", 1]] as const;

/** Shoulder forward (minus), shoulder twist, arm out to the side, elbow bent (minus), forearm outwards. */
type Arm = readonly [armX: number, armY: number, armZ: number, elbowX: number, elbowZ: number];
interface Act {
  on: number; left: Arm | null; right: Arm | null;
  headX: number; headY: number; headZ: number; spineX: number; spineY: number; spineZ: number; hipX: number;
  /** Right leg held out, and the foot turned to show the shoe. */
  leg: number; legTurn: number;
  wink: number; tongue: number; pout: number; cheeks: number;
}
const ACTS: Partial<Record<AvatarMove, (a: Act, t: number, k: number, soft: number) => void>> = {
  wink: (a, _t, _k, s) => { a.wink = s; a.headZ = s * 0.16; a.headX = s * 0.05; },
  tongue: (a, t, _k, s) => { a.tongue = s; a.headZ = Math.sin(t * 9) * 0.07 * s; a.headX = -s * 0.1; a.wink = s > 0.8 ? 1 : 0; },
  pout: (a, _t, _k, s) => { a.pout = s; a.headX = s * 0.12; a.headZ = -s * 0.14; a.headY = s * 0.2; },
  cheeks: (a, t, _k, s) => { a.cheeks = s; a.pout = s * 0.55; a.headY = Math.sin(t * 5) * 0.12 * s; },
  chin: (a, t, _k, s) => { a.right = [-1.15, -0.5, 0.1, -2.05 - Math.sin(t * 8) * 0.07, 0]; a.headZ = -s * 0.12; a.headX = s * 0.06; },
  shake: (a, _t, k, s) => { a.headY = Math.sin(k * Math.PI * 6) * 0.55 * s; a.headZ = Math.cos(k * Math.PI * 6) * 0.08 * s; a.spineY = Math.sin(k * Math.PI * 6 - 0.8) * 0.08 * s; },
  comb: (a, _t, k, s) => { a.right = [-2.35 + k * 0.5, -0.2, 0.55, -1.75, 0.15]; a.headZ = -s * 0.16; a.headY = -s * 0.25; a.headX = -s * 0.08; },
  tug: (a, t, _k, s) => { const pull = Math.sin(t * 15) * 0.08; a.left = a.right = [-0.55 + pull, -0.55, 0.12, -1.15 - pull, 0]; a.headX = s * 0.36; },
  shrug: (a, _t, _k, s) => { a.left = a.right = [-0.3, 0.5, 0.5, -1.5, 0.75]; a.headZ = s * 0.18; a.spineX = -s * 0.03; },
  flex: (a, t, _k, s) => { a.left = a.right = [0, 0, 1.45 + Math.sin(t * 7) * 0.05, -0.25, 1.95 + Math.sin(t * 7) * 0.16]; a.headY = Math.sin(t * 3.4) * 0.55 * s; a.spineX = -s * 0.05; },
  hitch: (a, t, _k, s) => { a.left = a.right = [-0.12, 0, 0.42 + Math.sin(t * 18) * 0.05, -1.05, -0.75]; a.hipX = Math.sin(t * 18) * 0.018 * s; a.headX = s * 0.26; },
  shoes: (a, t, _k, s) => { a.leg = s; a.legTurn = Math.sin(t * 6) * 0.45 * s; a.headX = s * 0.32; a.spineX = -s * 0.04; a.left = a.right = [-0.1, 0, 0.6, -0.4, 0]; },
  tap: (a, t, _k, s) => { a.leg = s * (0.2 + 0.18 * Math.max(0, Math.sin(t * 14))); a.left = a.right = [0.1, 0, 0.45, -1.35, -0.9]; a.headX = s * 0.12; },
  glasses: (a, t, _k, s) => { a.right = [-1.72, -0.62, 0.1, -1.9 - Math.max(0, Math.sin(t * 9)) * 0.07, 0]; a.headX = -s * 0.1; a.wink = s > 0.85 ? 1 : 0; },
  hat: (a, _t, k, s) => { const bow = Math.sin(Math.min(1, k * 1.2) * Math.PI); a.right = [-2.05, -0.3, 0.3, -1.65, 0]; a.headX = bow * 0.3; a.spineX = bow * 0.16; a.headZ = s * 0.06; },
  scarf: (a, t, _k, s) => { const pull = Math.sin(t * 12) * 0.09; a.left = [-0.95 + pull, -0.4, 0.05, -1.75, 0]; a.right = [-0.95 - pull, -0.4, 0.05, -1.75, 0]; a.headX = -s * 0.12; a.headY = Math.sin(t * 6) * 0.14 * s; },
  behind: (a, _t, _k, s) => { a.headY = s * 1.0; a.spineY = s * 0.35; a.left = a.right = [-0.6, 0, 0.18, -1.9, 0.1]; },
  stretch: (a, t, _k, s) => { a.left = a.right = [0, 0, 2.75 + Math.sin(t * 4) * 0.05, -0.12, 0.15]; a.headX = -s * 0.2; a.spineX = -s * 0.05; },
  dance: (a, t, _k, s) => { const b = Math.sin(t * 6.5); a.hipX = b * 0.045 * s; a.spineZ = -b * 0.1 * s; a.headZ = b * 0.12 * s; a.left = [-1.1 - b * 0.5, 0, 0.35, -1.5, 0]; a.right = [-1.1 + b * 0.5, 0, 0.35, -1.5, 0]; },
};

/** Tongue, pouting lips and puffed cheeks: they grow out of the face for a moment. */
class Grimace {
  private readonly tongue: THREE.Mesh;
  private readonly skin = new THREE.MeshStandardMaterial({ roughness: 0.62 });
  private readonly lipSkin = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  private readonly cover: THREE.Mesh;
  private readonly mouth: THREE.Mesh;
  private readonly lips: THREE.Mesh[] = [];
  private readonly cheeks: THREE.Mesh[] = [];
  private readonly group = new THREE.Group();

  constructor() {
    const ball = new THREE.SphereGeometry(1, 20, 14);
    const make = (material: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(ball, material);
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    this.tongue = make(new THREE.MeshStandardMaterial({ color: 0xe06a6a, roughness: 0.35 }));
    this.cover = make(this.skin);
    this.mouth = make(new THREE.MeshStandardMaterial({ color: 0x5d1f1f, roughness: 0.7 }));
    this.lips.push(make(this.lipSkin), make(this.lipSkin));
    this.cheeks.push(make(this.skin), make(this.skin));
  }

  fit(head: THREE.Object3D, config: AvatarConfig): void {
    head.add(this.group);
    const tone = new THREE.Color(AVATAR_SKINS[config.skin]?.hex ?? "#e9b48c");
    this.skin.color.copy(tone);
    this.lipSkin.color.copy(tone).lerp(new THREE.Color(0xb8403c), 0.6);
  }

  /** `open` 0..1: the mouth of somebody who speaks. */
  show(tongue: number, pout: number, cheeks: number, t: number, open = 0): void {
    const place = (mesh: THREE.Mesh, on: number, at: THREE.Vector3, x: number, y: number, z: number): void => {
      mesh.visible = on > 0.02;
      if (!mesh.visible) return;
      mesh.position.copy(at);
      mesh.scale.set(x, y, z);
    };
    place(this.tongue, tongue, onHead(0, -29 - tongue * 5, 0.012 * tongue), 0.021, 0.012 + 0.024 * tongue, 0.009 + 0.006 * tongue);
    this.tongue.rotation.set(0.3, 0, Math.sin(t * 9) * 0.25);
    place(this.cover, pout, onHead(0, -22.5, -0.022), 0.066 * Math.min(1, pout * 3), 0.036 * Math.min(1, pout * 3), 0.03);
    this.lips.forEach((lip, i) => place(lip, pout, onHead(0, i ? -26.5 : -21.5, 0.008 + 0.01 * pout), 0.027, 0.0115, 0.008 + 0.012 * pout));
    if (open > 0.02 && pout < 0.02) {
      place(this.cover, 1, onHead(0, -23.5, -0.021), 0.07, 0.04, 0.03);
      place(this.mouth, 1, onHead(0, -23.5, 0.004), 0.034 - open * 0.007, 0.004 + open * 0.021, 0.006);
    } else this.mouth.visible = false;
    this.cheeks.forEach((cheek, i) => place(cheek, cheeks, onHead(i ? 31 : -31, -19, -0.05 + 0.022 * cheeks), 0.05, 0.046, 0.04));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.tongue.geometry.dispose();
    (this.tongue.material as THREE.Material).dispose();
    (this.mouth.material as THREE.Material).dispose();
    this.skin.dispose();
    this.lipSkin.dispose();
  }
}

export class AvatarPreviewStage {
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  private readonly turntable = new THREE.Group();
  private readonly shadow: THREE.Mesh;
  private rig: THREE.Group | null = null;
  private fallback: HTMLImageElement | null = null;
  private raf = 0;
  private last = 0;
  private time = 0;
  private yaw = 0.32;
  private spinSpeed = 0;
  /** On its way to the side the current topic needs; a drag ends that. */
  private turning = false;
  private dragging: number | null = null;
  private lastX = 0;
  private lastY = 0;
  /** Two fingers or the mouse wheel: 1 = the distance of the topic. */
  private zoom = 1;
  private lift = 0;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private spread = 0;
  private goal: AvatarView = { y: 0.82, d: 3.6, yaw: 0.32 };
  private readonly now = { y: 0.82, d: 3.6, zoom: 1, lift: 0 };
  private move: { kind: AvatarMove; at: number } | null = null;
  private readonly face = new Grimace();
  private blinkIn = 2;
  private glanceIn = 3;
  private readonly glance = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  private readonly calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Words are coming out right now. */
  speaking = false;
  private mouth = 0;

  /** `bust`: head and shoulders without the turntable, on whatever is behind; `rest` stops the clock. */
  constructor(private readonly host: HTMLElement, initial: AvatarConfig, private readonly bust?: AvatarView) {
    if (bust) {
      this.goal = bust;
      Object.assign(this.now, { y: bust.y, d: bust.d });
      this.yaw = bust.yaw;
    }
    const key = new THREE.DirectionalLight(0xfff7e8, 1.45);
    key.position.set(1.6, 2.6, 3.2);
    const fill = new THREE.DirectionalLight(0xfbe9cf, 0.55);
    fill.position.set(-1.8, 1.2, 2.4);
    const rim = new THREE.DirectionalLight(0xf7c966, 0.8);
    rim.position.set(-2, 2.1, -1.8);
    this.scene.add(new THREE.HemisphereLight(0xfffbf2, 0x8b7d74, 1.6), key, fill, rim);

    // Turntable from the model shop: cream disc on a plum base
    const disc = (r: number, h: number, y: number, color: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r + h * 0.4, h, 40), new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
      mesh.position.y = y;
      return mesh;
    };
    const shade = document.createElement("canvas");
    shade.width = shade.height = 64;
    const ctx = shade.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
      g.addColorStop(0, "rgba(56,40,48,0.5)");
      g.addColorStop(1, "rgba(56,40,48,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false }));
    shadow.position.y = 0.003;
    this.shadow = shadow;
    this.turntable.add(disc(0.5, 0.05, -0.025, 0xfaf3e4), disc(0.56, 0.09, -0.09, 0x5b4c58), shadow);
    if (bust) for (const part of this.turntable.children) part.visible = false;
    this.scene.add(this.turntable);

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0, 0);
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.12;
      host.replaceChildren(renderer.domElement);
    } catch {
      this.fallback = document.createElement("img");
      this.fallback.alt = "Dein Charakter";
      host.replaceChildren(this.fallback);
    }
    this.renderer = renderer;
    this.setConfig(initial);
    this.resize();
    if (bust) {
      if (renderer) this.raf = requestAnimationFrame(this.tick);
      return;
    }
    host.addEventListener("pointerdown", this.onDown);
    host.addEventListener("pointermove", this.onDrag);
    host.addEventListener("pointerup", this.onUp);
    host.addEventListener("pointercancel", this.onUp);
    host.addEventListener("wheel", this.onWheel, { passive: false });
    if (renderer) this.raf = requestAnimationFrame(this.tick);
  }

  private readonly onDown = (ev: PointerEvent): void => {
    // A first finger starts over, so one whose end got lost does not count any more
    if (ev.isPrimary) this.fingers.clear();
    this.fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    this.spread = this.gap();
    this.dragging = this.fingers.size > 1 ? null : ev.pointerId;
    this.lastX = ev.clientX;
    this.lastY = ev.clientY;
    this.spinSpeed = 0;
    this.turning = false;
    this.host.setPointerCapture?.(ev.pointerId);
  };

  private readonly onDrag = (ev: PointerEvent): void => {
    const finger = this.fingers.get(ev.pointerId);
    if (finger) {
      finger.x = ev.clientX;
      finger.y = ev.clientY;
    }
    if (this.fingers.size > 1) {
      const now = this.gap();
      if (this.spread > 10 && now > 10) this.setZoom((this.zoom * this.spread) / now);
      this.spread = now;
      return;
    }
    if (this.dragging !== ev.pointerId) return;
    // Close up a finger also moves the picture up and down
    if (this.zoom < 0.98) this.slide(((ev.clientY - this.lastY) / Math.max(1, this.host.clientHeight)) * this.goal.d * this.zoom * 0.54);
    this.lastY = ev.clientY;
    const turn = (ev.clientX - this.lastX) * 0.012;
    this.lastX = ev.clientX;
    this.yaw += turn;
    this.spinSpeed = turn * 60;
  };

  private readonly onUp = (ev: PointerEvent): void => {
    this.fingers.delete(ev.pointerId);
    if (this.dragging === ev.pointerId) this.dragging = null;
    const [left] = this.fingers;
    if (this.fingers.size !== 1 || !left) return;
    // One of two lifted: the other one goes on turning the figure
    this.dragging = left[0];
    this.lastX = left[1].x;
    this.lastY = left[1].y;
  };

  private readonly onWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    this.setZoom(this.zoom * Math.exp(Math.max(-60, Math.min(60, ev.deltaY)) * 0.003));
  };

  private gap(): number {
    const [a, b] = [...this.fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** Never into the face, never further off than a bit more than the whole figure. */
  private setZoom(zoom: number): void {
    this.zoom = Math.max(0.75 / this.goal.d, Math.min(Math.max(1, 4.6 / this.goal.d), zoom));
    this.slide(0);
  }

  private slide(by: number): void {
    this.lift = Math.max(0.05 - this.goal.y, Math.min(1.5 - this.goal.y, this.lift + by));
    // Zoomed out the whole figure is in the picture anyway
    if (this.zoom > 1) this.lift *= Math.max(0, 1 - (this.zoom - 1) * 3);
  }

  /** Move the camera to a part of the body and turn the figure to the side that shows it. */
  look(view: AvatarView): void {
    if (this.goal === view) return;
    this.goal = view;
    this.zoom = 1;
    this.lift = 0;
    this.spinSpeed = 0;
    this.turning = true;
    // The shortest way to the wanted side
    this.yaw = view.yaw + (((this.yaw - view.yaw + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  }

  /** Out of sight nothing is drawn. */
  rest(on: boolean): void {
    cancelAnimationFrame(this.raf);
    this.last = 0;
    this.move = null;
    this.speaking = false;
    if (!on && this.renderer) this.raf = requestAnimationFrame(this.tick);
  }

  play(kind: AvatarMove): void {
    if (!this.calm) this.move = { kind, at: 0 };
  }

  /** Stand to the side of the picture's middle, in metres. */
  place(x: number, glide = false): void {
    this.side = x;
    if (!glide) this.turntable.position.x = x;
  }

  private side = 0;
  /** How quickly the camera follows: small is a slow ride. */
  pace = 7;

  setConfig(config: AvatarConfig): void {
    const { glowHex, hex, edgeHex } = avatarBackdrop(config);
    if (!this.bust) this.host.style.background = `radial-gradient(circle at 50% 38%, ${glowHex} 0, ${hex} 58%, ${edgeHex} 130%)`;
    if (this.fallback) this.fallback.src = renderAvatarPortraitSvg(config);
    if (!this.renderer) return;
    const old = this.rig;
    this.rig = buildAvatarRig(config, { articulated: true });
    this.turntable.add(this.rig);
    this.face.fit(this.rig.userData.head as THREE.Object3D, config);
    if (!old) return;
    this.turntable.remove(old);
    disposeObjectTree(old);
  }

  private readonly tick = (stamp: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.max(0, Math.min(0.05, this.last ? (stamp - this.last) / 1000 : 0.016));
    this.last = stamp;
    this.time += dt;
    const ease = 1 - Math.exp(-dt * this.pace);
    this.turntable.position.x += (this.side - this.turntable.position.x) * ease;
    this.now.y += (this.goal.y - this.now.y) * ease;
    this.now.d += (this.goal.d - this.now.d) * ease;
    this.now.zoom += (this.zoom - this.now.zoom) * Math.min(1, ease * 2.2);
    this.now.lift += (this.lift - this.now.lift) * Math.min(1, ease * 2.2);
    // In a narrow picture the camera steps back, so the shoulders still fit
    const y = this.now.y + this.now.lift;
    const d = this.now.d * this.now.zoom * Math.max(1, 0.85 / this.camera.aspect);
    this.camera.position.set(0, y + d * 0.05, d);
    this.camera.lookAt(0, y, 0);
    if (this.dragging === null) {
      this.yaw += this.spinSpeed * dt;
      this.spinSpeed *= Math.exp(-dt * 4);
      if (this.turning) this.yaw += (this.goal.yaw - this.yaw) * ease;
    }
    this.pose(dt);
    this.renderer!.render(this.scene, this.camera);
  };

  private pose(dt: number): void {
    const rig = this.rig;
    if (!rig) return;
    const j = rig.userData as Record<string, THREE.Object3D> & { eyes: THREE.Object3D[] };
    const t = this.time;
    const breath = Math.sin(t * 1.9);
    let headX = 0;
    let headZ = 0;
    let lift = 0;
    let turn = 0;
    const arm = { left: 0, right: 0 };
    const bend = { left: 0, right: 0 };
    let crouch = 0;
    let run = 0;
    let away = 0;
    const act: Act = { on: 0, left: null, right: null, headX: 0, headY: 0, headZ: 0, spineX: 0, spineY: 0, spineZ: 0, hipX: 0, leg: 0, legTurn: 0, wink: 0, tongue: 0, pout: 0, cheeks: 0 };
    if (this.move) {
      const { kind } = this.move;
      this.move.at += dt;
      const k = this.move.at / MOVE_TIME[kind];
      const hold = Math.min(1, Math.min(k, 1 - k) * 4.5);
      const soft = Math.max(0, hold * hold * (3 - 2 * hold));
      if (kind === "wave") {
        arm.right = soft * 2.35;
        bend.right = soft * (0.35 + Math.sin(t * 11) * 0.42);
        headZ = soft * 0.1;
      } else if (kind === "hop") {
        lift = Math.sin(Math.min(1, Math.max(0, (k - 0.2) / 0.6)) * Math.PI) * 0.13;
        crouch = Math.max(0, 1 - Math.abs(k - 0.1) * 10) + Math.max(0, 1 - Math.abs(k - 0.88) * 9);
        arm.left = arm.right = (lift / 0.13) * 0.75;
      } else if (kind === "cheer") {
        // Two jumps with both fists up
        const jump = Math.sin(((k * 2) % 1) * Math.PI);
        lift = jump * 0.17;
        crouch = (1 - jump) * 0.55 * soft;
        arm.left = arm.right = soft * (2.45 + Math.sin(t * 16) * 0.1);
        bend.left = bend.right = soft * 0.25;
        headX = -soft * 0.12;
      } else if (kind === "run") {
        // Turns to the side, runs off the disc and out of the picture
        turn = Math.min(1, k / 0.16) * (Math.PI / 2 - this.yaw);
        run = Math.min(1, Math.max(0, (k - 0.08) / 0.14));
        away = Math.max(0, k - 0.12) ** 1.5 * 7.5;
        lift = Math.abs(Math.sin(t * 11)) * 0.05 * run - Math.min(1, Math.max(0, away - 0.45) * 4) * 0.13;
      } else if (kind === "spin") {
        const e = k * k * (3 - 2 * k);
        turn = e * Math.PI * 2;
        arm.left = arm.right = soft * 0.55;
      } else if (kind === "look") {
        headX = soft * 0.42;
        arm.left = arm.right = soft * 0.32;
        bend.left = bend.right = soft * 0.2;
      } else if (kind === "nod") {
        headX = Math.sin(k * Math.PI * 4) * 0.09 * (1 - k);
        headZ = soft * 0.12;
      } else {
        ACTS[kind]?.(act, t, k, soft);
        act.on = soft;
        if (kind === "stretch") lift = soft * 0.03;
        else if (kind === "dance") crouch = soft * (0.35 + 0.35 * Math.sin(t * 13));
        else if (kind === "hitch") lift = Math.max(0, Math.sin(k * Math.PI * 4)) * soft * 0.03;
      }
      if (k >= 1 && kind !== "run") this.move = null;
    }
    // Small glances, so it never stares
    this.glanceIn -= dt;
    if (this.glanceIn <= 0) {
      const away = this.glance.toYaw === 0 && Math.random() < 0.7;
      this.glance.toYaw = away ? (Math.random() - 0.5) * 0.7 : 0;
      this.glance.toPitch = away ? (Math.random() - 0.5) * 0.16 : 0;
      this.glanceIn = away ? 0.8 + Math.random() * 1.2 : 1.8 + Math.random() * 2.6;
    }
    const slow = 1 - Math.exp(-dt * 6);
    this.glance.yaw += (this.glance.toYaw - this.glance.yaw) * slow;
    this.glance.pitch += (this.glance.toPitch - this.glance.pitch) * slow;
    this.blinkIn -= dt;
    if (this.blinkIn < -0.13) this.blinkIn = Math.random() < 0.15 ? 0.12 : 2 + Math.random() * 3;
    j.eyes.forEach((eye, i) => { eye.scale.y = this.blinkIn < 0 && act.wink === 0 ? 0.1 : i === 1 ? 1 - act.wink * 0.92 : 1; });
    // Syllables: the mouth opens and closes, never twice the same
    const word = this.speaking && !this.calm ? Math.max(0.08, 0.5 + 0.5 * Math.sin(t * 19 + Math.sin(t * 5.3) * 2)) : 0;
    this.mouth += (word - this.mouth) * Math.min(1, dt * 22);
    this.face.show(act.tongue, act.pout, act.cheeks, t, this.mouth);
    if (this.speaking && !this.calm) headX += Math.sin(t * 6.1) * 0.035;

    this.turntable.rotation.y = this.yaw;
    rig.rotation.y = turn;
    // Knees bend and the hips come down by the same amount, so the feet stay on the disc
    const knee = Math.min(1, crouch) * 0.55;
    const drop = (RIDER_JOINTS.thigh + RIDER_JOINTS.shin) * (1 - Math.cos(knee));
    rig.position.set(away * Math.cos(this.yaw), lift, away * Math.sin(this.yaw));
    this.shadow.position.set(rig.position.x, away > 0.5 ? -0.13 : 0.003, rig.position.z);
    j.hips!.position.y = RIDER_JOINTS.rest - drop;
    j.hips!.rotation.y = Math.sin(t * 0.55) * 0.035;
    j.spine!.rotation.set(0.012 * breath + knee * 0.25, -Math.sin(t * 0.55) * 0.02, Math.sin(t * 0.8) * 0.012);
    j.head!.rotation.set(headX + this.glance.pitch - breath * 0.008, this.glance.yaw, headZ + Math.sin(t * 0.6) * 0.015);
    for (const [side, s] of SIDES) {
      j[`${side}Arm`]!.rotation.set(-0.04 + knee * 0.3, 0, s * (0.15 + breath * 0.012 + arm[side]));
      j[`${side}Elbow`]!.rotation.set(-0.26 - knee * 0.4, 0, s * (-0.05 + bend[side]));
      j[`${side}Leg`]!.rotation.set(-knee, 0, s * 0.035);
      j[`${side}Knee`]!.rotation.x = knee * 2;
      j[`${side}Ankle`]!.rotation.set(-knee, 0, -s * 0.035);
      if (run === 0) continue;
      const step = t * 11 + (s === 1 ? 0 : Math.PI);
      const leg = legStep(step, 1, run);
      const swing = armStep(step, 1, run);
      j[`${side}Leg`]!.rotation.x = -leg.hip;
      j[`${side}Knee`]!.rotation.x = leg.knee;
      j[`${side}Ankle`]!.rotation.x = leg.ankle;
      j[`${side}Arm`]!.rotation.x = -swing.swing;
      j[`${side}Elbow`]!.rotation.x = -swing.bend;
    }
    if (run > 0) j.spine!.rotation.x += 0.2 * run;
    if (act.on > 0) {
      j.head!.rotation.x += act.headX;
      j.head!.rotation.y = this.glance.yaw * (1 - act.on) + act.headY;
      j.head!.rotation.z += act.headZ;
      j.spine!.rotation.x += act.spineX;
      j.spine!.rotation.y += act.spineY;
      j.spine!.rotation.z += act.spineZ;
      j.hips!.position.x = act.hipX;
      for (const [side, s] of SIDES) {
        const to = act[side];
        if (!to) continue;
        const [armX, armY, armZ, elbowX, elbowZ] = to;
        const a = j[`${side}Arm`]!.rotation;
        const e = j[`${side}Elbow`]!.rotation;
        a.set(a.x + (armX - a.x) * act.on, armY * s * act.on, a.z + (armZ * s - a.z) * act.on);
        e.set(e.x + (elbowX - e.x) * act.on, 0, e.z + (elbowZ * s - e.z) * act.on);
      }
      if (act.leg > 0) {
        j.rightLeg!.rotation.set(-act.leg * 0.75, act.legTurn * 0.5, 0.035 + act.leg * 0.1);
        j.rightKnee!.rotation.x = act.leg * 0.35;
        j.rightAnkle!.rotation.set(-act.leg * 0.25, act.legTurn, 0);
      }
    } else j.hips!.position.x = 0;
  }

  resize(): void {
    if (!this.renderer) return;
    const { width, height } = this.host.getBoundingClientRect();
    const w = Math.max(80, Math.round(width));
    const h = Math.max(80, Math.round(height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.host.removeEventListener("pointerdown", this.onDown);
    this.host.removeEventListener("pointermove", this.onDrag);
    this.host.removeEventListener("pointerup", this.onUp);
    this.host.removeEventListener("pointercancel", this.onUp);
    this.host.removeEventListener("wheel", this.onWheel);
    this.face.dispose();
    disposeObjectTree(this.turntable);
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.host.replaceChildren();
  }
}
