/** The living figure in the character editor: breathes, blinks, looks around and reacts to a new choice. */
import * as THREE from "three";
import { avatarBackdrop, renderAvatarPortraitSvg, type AvatarConfig } from "../ui/avatarConfig.ts";
import { buildAvatarRig, disposeObjectTree, type AvatarView } from "./avatarBuilder.ts";

export type AvatarMove = "wave" | "hop" | "spin" | "look" | "nod" | "cheer" | "run";
const MOVE_TIME: Record<AvatarMove, number> = { wave: 1.9, hop: 0.6, spin: 0.95, look: 1.3, nod: 0.8, cheer: 1.5, run: 1.9 };
const SIDES = [["left", -1], ["right", 1]] as const;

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
  private blinkIn = 2;
  private glanceIn = 3;
  private readonly glance = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  private readonly calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private readonly host: HTMLElement, initial: AvatarConfig) {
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

  play(kind: AvatarMove): void {
    if (!this.calm) this.move = { kind, at: 0 };
  }

  /** Stand to the side of the picture's middle, in metres. */
  place(x: number): void {
    this.turntable.position.x = x;
  }

  setConfig(config: AvatarConfig): void {
    const { glowHex, hex, edgeHex } = avatarBackdrop(config);
    this.host.style.background = `radial-gradient(circle at 50% 38%, ${glowHex} 0, ${hex} 58%, ${edgeHex} 130%)`;
    if (this.fallback) this.fallback.src = renderAvatarPortraitSvg(config);
    if (!this.renderer) return;
    const old = this.rig;
    this.rig = buildAvatarRig(config, { articulated: true });
    this.turntable.add(this.rig);
    if (!old) return;
    this.turntable.remove(old);
    disposeObjectTree(old);
  }

  private readonly tick = (stamp: number): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.max(0, Math.min(0.05, this.last ? (stamp - this.last) / 1000 : 0.016));
    this.last = stamp;
    this.time += dt;
    const ease = 1 - Math.exp(-dt * 7);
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
      } else {
        headX = Math.sin(k * Math.PI * 4) * 0.09 * (1 - k);
        headZ = soft * 0.12;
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
    for (const eye of j.eyes) eye.scale.y = this.blinkIn < 0 ? 0.1 : 1;

    this.turntable.rotation.y = this.yaw;
    rig.rotation.y = turn;
    // Knees bend and the hips come down by the same amount, so the feet stay on the disc
    const knee = Math.min(1, crouch) * 0.55;
    const drop = 0.48 * (1 - Math.cos(knee));
    rig.position.set(away * Math.cos(this.yaw), lift, away * Math.sin(this.yaw));
    this.shadow.position.set(rig.position.x, away > 0.5 ? -0.13 : 0.003, rig.position.z);
    j.hips!.position.y = 0.6 - drop;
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
      const swing = Math.sin(step) * 0.85;
      const back = 0.35 + Math.max(0, Math.cos(step)) * 1.2;
      j[`${side}Leg`]!.rotation.x = -swing * run;
      j[`${side}Knee`]!.rotation.x = back * run;
      j[`${side}Ankle`]!.rotation.x = (swing - back) * 0.4 * run;
      j[`${side}Arm`]!.rotation.x = swing * 1.1 * run;
      j[`${side}Elbow`]!.rotation.x = -0.26 - 1.2 * run;
    }
    if (run > 0) j.spine!.rotation.x += 0.2 * run;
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
    disposeObjectTree(this.turntable);
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.host.replaceChildren();
  }
}
