/**
 * 0.139 / 0.152 Forschungsboote on the city sea: Studio boats (stepped hull with waterline,
 * teak deck, railings, glazed wheelhouse, lifebuoys, waving pennant, night navigation lights),
 * pooled trailing wake rings & V-spray, AoE-style selection ring, path line and flag,
 * fish hotspots seen from above (dark moving shadows, ripples, circling gulls, the odd jumping
 * fish), divers' bubbles and the diver-down flag, and the sonar ping. A few draw calls in total.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { seaSpots, speciesById, type CityState, type ResearchBoat } from "../../../shared/src/index.ts";
import { buildResearchBoatGeometry } from "./boatModels.ts";
import { BoatRoute } from "./boatRoute.ts";
import { fishGeometry } from "./diveScene.ts";
import { SurfaceSeaMonster } from "./seaMonster.ts";

const SEA_Y = -0.22;
const MAX_WAKE_PUFFS = 128;

function gullGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // body + two wings (tips raised; scaling y flaps them)
  const v = new Float32Array([
    0, 0, 0.35, 0.09, 0, -0.25, -0.09, 0, -0.25,
    0.05, 0, 0.1, 0.65, 0.18, -0.05, 0.05, 0, -0.12,
    0.65, 0.18, -0.05, 1.15, 0.4, -0.22, 0.6, 0.18, -0.2,
    -0.05, 0, 0.1, -0.05, 0, -0.12, -0.65, 0.18, -0.05,
    -0.65, 0.18, -0.05, -0.6, 0.18, -0.2, -1.15, 0.4, -0.22,
  ]);
  g.setAttribute("position", new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function labelTexture(text: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 72;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(74,58,70,0.94)";
  g.beginPath();
  g.roundRect(4, 4, 248, 64, 8);
  g.fill();
  g.strokeStyle = "rgba(243,233,210,0.25)";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "#f3e9d2";
  g.font = "700 26px 'CL Text', system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText(text.slice(0, 20), 128, 33);
  g.fillStyle = "#f2b33d";
  g.font = "600 19px 'CL Text', system-ui, sans-serif";
  g.fillText(sub.slice(0, 26), 128, 57);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 48;
  const g = c.getContext("2d")!;
  g.fillStyle = "#e2452b";
  g.fillRect(0, 0, 64, 48);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 11;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(64, 48);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function navGlowTexture(hex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.22, hex);
  grad.addColorStop(0.55, hex.replace("1)", "0.28)"));
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function foamRingTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 8, 32, 32, 31);
  grad.addColorStop(0, "rgba(230,246,255,0)");
  grad.addColorStop(0.45, "rgba(240,250,255,0.22)");
  grad.addColorStop(0.72, "rgba(255,255,255,0.72)");
  grad.addColorStop(0.88, "rgba(235,248,255,0.25)");
  grad.addColorStop(1, "rgba(230,246,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wakeSprayTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  // Soft V-shaped dual foam arms fading smoothly aft
  const drawArm = (sign: number) => {
    const grad = g.createLinearGradient(64, 12, 64 + sign * 48, 124);
    grad.addColorStop(0, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.45, "rgba(236,248,255,0.48)");
    grad.addColorStop(1, "rgba(220,242,255,0)");
    g.strokeStyle = grad;
    g.lineWidth = 13;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(64 + sign * 8, 14);
    g.quadraticCurveTo(64 + sign * 28, 66, 64 + sign * 50, 122);
    g.stroke();
  };
  drawArm(-1);
  drawArm(1);
  // Soft center prop wash
  const center = g.createLinearGradient(64, 14, 64, 114);
  center.addColorStop(0, "rgba(255,255,255,0.62)");
  center.addColorStop(0.55, "rgba(232,247,255,0.24)");
  center.addColorStop(1, "rgba(220,242,255,0)");
  g.fillStyle = center;
  g.beginPath();
  g.moveTo(56, 14);
  g.lineTo(72, 14);
  g.lineTo(84, 114);
  g.lineTo(44, 114);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function pennantTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 32;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1e4366";
  g.fillRect(0, 0, 64, 32);
  g.fillStyle = "#f2b33d";
  g.fillRect(0, 11, 64, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface WakePuff {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  age: number;
  maxAge: number;
  scale0: number;
}

interface BoatView {
  group: THREE.Group;
  body: THREE.Mesh;
  label: THREE.Sprite;
  labelKey: string;
  flag: THREE.Mesh;
  pennant: THREE.Mesh;
  navGroup: THREE.Group;
  navCoreMats: THREE.MeshBasicMaterial[];
  navHaloMats: THREE.SpriteMaterial[];
  cabinGlowMat: THREE.MeshBasicMaterial;
  x: number;
  z: number;
  heading: number;
  wake: THREE.Mesh;
  wakeTimer: number;
}

const MAX_FISH_SHADOWS = 320;

/** Outline of a fish from above, head towards +z. */
function fishShadowGeometry(): THREE.BufferGeometry {
  const half: [number, number][] = [[0, 1], [0.13, 0.86], [0.24, 0.55], [0.27, 0.2], [0.2, -0.25], [0.09, -0.62], [0.07, -0.74], [0.3, -1.1], [0.02, -0.96]];
  const pos: number[] = [];
  const index: number[] = [];
  for (const [x, z] of half) pos.push(-x, 0, z, x, 0, z);
  for (let i = 0; i < half.length - 1; i += 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setIndex(index);
}

export class SeaLayer {
  readonly group = new THREE.Group();
  private readonly boats = new Map<number, BoatView>();
  private readonly boatGeo = buildResearchBoatGeometry();
  private readonly boatMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: false });
  private readonly flagMat = new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private readonly pennantMat = new THREE.MeshBasicMaterial({ map: pennantTexture(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  private readonly wakeMat = new THREE.MeshBasicMaterial({ map: wakeSprayTexture(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly lanternGeo = new THREE.SphereGeometry(0.068, 6, 5);
  private readonly redGlowTex = navGlowTexture("rgba(255,66,52,1)");
  private readonly greenGlowTex = navGlowTexture("rgba(58,238,112,1)");
  private readonly warmGlowTex = navGlowTexture("rgba(255,238,186,1)");
  private readonly ring: THREE.Mesh;
  private readonly routes = new Map<number, BoatRoute>();
  /** Boat and way the player is just thinking about (menu on the water is open). */
  private plan: { boat: number; path: readonly number[] } | null = null;
  /** Set by the game every frame: camera distance, picture height, may the ways be seen, who owns a boat. */
  sight = { zoom: 200, tall: 800, on: true };
  isMine: (owner: string | undefined) => boolean = () => true;
  private readonly diveRing: THREE.Mesh;
  private autoDiveBoatId = -1;
  private autoDiveX = 0;
  private autoDiveZ = 0;
  private readonly wakeTrail: THREE.InstancedMesh;
  private readonly wakePuffs: WakePuff[] = [];
  private readonly ripples: THREE.InstancedMesh;
  private readonly shadows: THREE.InstancedMesh;
  private readonly gulls: THREE.InstancedMesh;
  private readonly jumpers: THREE.InstancedMesh;
  private readonly bubbles: THREE.InstancedMesh;
  private readonly ping: THREE.Mesh;
  private readonly seaMonster = new SurfaceSeaMonster();
  private pingT = -1;
  private time = 0;
  private jumps: { x: number; z: number; dx: number; dz: number; t: number; color: THREE.Color }[] = [];
  private nextJump = 2;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    this.group.name = "sea-layer";
    const ringGeo = new THREE.RingGeometry(3.7, 4.25, 48).rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    const diveRingGeo = new THREE.RingGeometry(1.55, 2.05, 36).rotateX(-Math.PI / 2);
    this.diveRing = new THREE.Mesh(
      diveRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x6ce8ff, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    );
    this.diveRing.renderOrder = 4;
    this.diveRing.visible = false;

    // Pooled trailing feathered seafoam ripples behind moving research boats (single draw call)
    const wakeRingGeo = new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2);
    this.wakeTrail = new THREE.InstancedMesh(
      wakeRingGeo,
      new THREE.MeshBasicMaterial({
        map: foamRingTexture(),
        color: 0xffffff,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.62,
      }),
      MAX_WAKE_PUFFS,
    );
    this.wakeTrail.count = 0;
    this.wakeTrail.frustumCulled = false;
    this.wakeTrail.renderOrder = 2;

    const rippleGeo = new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2);
    this.ripples = new THREE.InstancedMesh(rippleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }), 96);
    this.ripples.count = 0;
    this.ripples.frustumCulled = false;
    const shadowGeo = fishShadowGeometry();
    const shadowMat = new THREE.ShaderMaterial({
      vertexShader: `uniform float uTime; varying float vP;
        void main() {
          vec3 p = position;
          // The tail beats, the head stays calm
          float phase = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 1.3;
          p.x += sin(uTime * 7.0 + phase * 0.2 + p.z * 2.2) * 0.13 * smoothstep(0.5, -1.0, p.z);
          vP = p.z;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: "varying float vP; void main(){ gl_FragColor = vec4(0.01, 0.07, 0.12, 0.34 + 0.1 * smoothstep(-1.0, 0.6, vP)); }",
      uniforms: { uTime: this.fishTime },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_FISH_SHADOWS);
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = 2;
    this.gulls = new THREE.InstancedMesh(gullGeometry(), new THREE.MeshLambertMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide }), 64);
    this.gulls.count = 0;
    this.gulls.frustumCulled = false;
    this.jumpers = new THREE.InstancedMesh(fishGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 8);
    this.jumpers.count = 0;
    this.jumpers.frustumCulled = false;
    this.bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), 48);
    this.bubbles.count = 0;
    this.bubbles.frustumCulled = false;
    this.ping = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5aa7d8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ping.visible = false;
    this.group.add(this.ring, this.diveRing, this.wakeTrail, this.ripples, this.shadows, this.gulls, this.jumpers, this.bubbles, this.ping, this.seaMonster.group);
  }

  /** Sonar ping rings out from a boat. */
  sonar(x: number, z: number): void {
    this.ping.position.set(x, SEA_Y + 0.06, z);
    this.pingT = 0;
    this.ping.visible = true;
  }

  /** 0.190: Highlight an active direct-dive destination & keep the boat's animated route visible. */
  setAutoDiveTarget(boatId: number, x: number, z: number): void {
    this.autoDiveBoatId = boatId;
    this.autoDiveX = x;
    this.autoDiveZ = z;
  }

  /** Show the way before the boat is sent. null = not any more. */
  setPlan(boat: number, path: readonly number[] | null): void {
    this.plan = path ? { boat, path } : null;
  }

  /** Every boat on its way shows where it goes and how far it still is. */
  private updateRoutes(list: readonly ResearchBoat[], t: number): void {
    for (const [id, route] of this.routes) {
      if (list.some((b) => b.id === id)) route.hide();
      else {
        this.group.remove(route.group);
        route.dispose();
        this.routes.delete(id);
      }
    }
    if (!this.sight.on) return;
    for (const boat of list) {
      const plan = this.plan?.boat === boat.id ? this.plan.path : null;
      const path = plan ?? boat.path;
      const view = this.boats.get(boat.id);
      if (path.length < 2 || !view) continue;
      let route = this.routes.get(boat.id);
      if (!route) {
        route = new BoatRoute();
        this.routes.set(boat.id, route);
        this.group.add(route.group);
      }
      route.show(view.x, view.z, path, plan ? "plan" : boat.id === this.autoDiveBoatId ? "dive" : this.isMine(boat.owner) ? "go" : "mate", t, this.sight.zoom, this.sight.tall);
    }
  }

  clearAutoDiveTarget(): void {
    this.autoDiveBoatId = -1;
  }

  /** Displayed (smoothed) position of a boat. */
  boatAt(id: number): { x: number; z: number } | null {
    const view = this.boats.get(id);
    return view ? { x: view.x, z: view.z } : null;
  }

  /**
   * Boat under a tap. 0.139.1: generous radius (at least minRadius px, or the boat's own screen size
   * when zoomed in) around hull and cabin, so a finger hits it before the water tile below.
   */
  pickBoat(camera: THREE.Camera, clientX: number, clientY: number, rect: DOMRect, minRadius = 44): number {
    let best = -1;
    let bestScore = Infinity;
    const screen = (x: number, y: number, z: number) => {
      this.v.set(x, y, z).project(camera);
      return { x: rect.left + ((this.v.x + 1) / 2) * rect.width, y: rect.top + ((1 - this.v.y) / 2) * rect.height, z: this.v.z };
    };
    for (const [id, view] of this.boats) {
      const hull = screen(view.x, SEA_Y + 0.8, view.z);
      if (hull.z > 1) continue;
      const cabin = screen(view.x, SEA_Y + 3.2, view.z);
      const side = screen(view.x + 4, SEA_Y + 0.8, view.z);
      const size = Math.hypot(side.x - hull.x, side.y - hull.y);
      const radius = Math.max(minRadius, size * 1.3);
      // Distance to the segment hull → cabin (the whole visible boat), not just its waterline point.
      const dx = cabin.x - hull.x;
      const dy = cabin.y - hull.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((clientX - hull.x) * dx + (clientY - hull.y) * dy) / len2));
      const d = Math.hypot(clientX - (hull.x + dx * t), clientY - (hull.y + dy * t));
      if (d < radius && d / radius < bestScore) {
        bestScore = d / radius;
        best = id;
      }
    }
    return best;
  }

  /** Extra height from surf waves at a place. */
  liftAt: ((x: number, z: number) => number) | null = null;

  update(city: CityState, dt: number, selected: number, divers: { x: number; z: number }[], night = 0, lowQuality = false): void {
    this.time += dt;
    const t = this.time;
    const sea = city.progress?.sea;
    const list: ResearchBoat[] = sea?.boats ?? [];
    const seen = new Set<number>();
    const navGlow = Math.max(0, Math.min(1, (night - 0.12) / 0.55));
    for (const boat of list) {
      seen.add(boat.id);
      let view = this.boats.get(boat.id);
      if (!view) view = this.addBoat(boat);
      // smooth towards the server position (2 ticks / s)
      const prevX = view.x;
      const prevZ = view.z;
      const dx = boat.x - view.x;
      const dz = boat.z - view.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 60) {
        view.x = boat.x;
        view.z = boat.z;
      } else if (dist > 0.001) {
        const step = Math.min(dist, Math.max(15, dist * 2.5) * dt);
        view.x += (dx / dist) * step;
        view.z += (dz / dist) * step;
      }
      let dh = boat.heading - view.heading;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      view.heading += dh * Math.min(1, dt * 4);
      const speed = dt > 0.001 ? Math.hypot(view.x - prevX, view.z - prevZ) / dt : 0;
      const moving = boat.path.length > 0 || dist > 0.3 || speed > 0.8;
      const bFreq = 0.88 + ((boat.id * 37) % 29) / 100;
      const heave = Math.sin(t * 1.65 * bFreq + boat.id * 1.9) * 0.055 + Math.sin(t * 2.75 * bFreq + boat.id * 3.1) * 0.022;
      view.group.position.set(view.x, SEA_Y - 0.18 + heave + (this.liftAt?.(view.x, view.z) ?? 0), view.z);
      view.group.rotation.set(
        Math.sin(t * 1.18 * bFreq + boat.id * 1.4) * 0.038 + Math.cos(t * 2.1 * bFreq + boat.id) * 0.015 + (moving ? -0.028 : 0),
        view.heading,
        Math.sin(t * 1.42 * bFreq + boat.id * 2.3) * 0.048 + Math.sin(t * 2.5 * bFreq + boat.id * 0.7) * 0.018,
        "YXZ",
      );
      const ready = city.tick >= boat.readyAt;
      const bodyMat = view.body.material as THREE.MeshLambertMaterial;
      if (bodyMat.transparent === ready) {
        bodyMat.transparent = !ready;
        bodyMat.needsUpdate = true;
      }
      bodyMat.opacity = ready ? 1 : 0.55;
      const sub = !ready
        ? `Im Bau · ${Math.max(1, Math.ceil((boat.readyAt - city.tick) / 2))} s`
        : boat.divers.length > 0
          ? `Taucher: ${boat.divers.join(" und ")}`
          : boat.hold.length > 0
            ? `Fang ${boat.hold.length}/12`
            : "Forschungsboot";
      const key = boat.owner + "|" + sub;
      // Whoever dives here swims beside the boat with their own name sign
      view.label.visible = boat.divers.length === 0;
      if (key !== view.labelKey) {
        view.labelKey = key;
        const mat = view.label.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.map = labelTexture(boat.owner, sub);
        mat.needsUpdate = true;
      }
      // Waving masthead pennant & diver-down flag
      const waveFreq = (moving ? 6.8 : 3.2) * bFreq;
      view.pennant.rotation.y = Math.sin(t * waveFreq + boat.id * 1.7) * 0.3 + Math.sin(t * waveFreq * 1.9 + boat.id) * 0.1;
      view.flag.visible = boat.divers.length > 0;
      if (view.flag.visible) {
        view.flag.rotation.y = Math.sin(t * 4.4 + boat.id) * 0.22;
      }

      // Warm maritime navigation lights (port red, starboard green, masthead/stern white) & cabin glow at dusk/night
      const showNav = ready && navGlow > 0.02;
      view.navGroup.visible = showNav;
      if (showNav) {
        const pulse = 0.9 + 0.1 * Math.sin(t * 2.8 + boat.id * 2.1);
        for (const mat of view.navCoreMats) mat.opacity = 0.98 * navGlow * pulse;
        for (const mat of view.navHaloMats) mat.opacity = 0.72 * navGlow * pulse;
        view.cabinGlowMat.opacity = 0.42 * navGlow;
      }

      // Attached V-wake ribbon + pooled trailing foam rings
      const wakeTarget = moving ? 0.52 : 0;
      const wm = view.wake.material as THREE.MeshBasicMaterial;
      wm.opacity += (wakeTarget - wm.opacity) * Math.min(1, dt * 3);
      view.wake.visible = wm.opacity > 0.02;
      if (view.wake.visible) {
        const stretch = 0.92 + 0.12 * Math.sin(t * 5.2 + boat.id);
        view.wake.scale.set(1, 1, stretch);
      }
      if (moving && ready) {
        view.wakeTimer += dt;
        if (view.wakeTimer >= 0.16) {
          view.wakeTimer = 0;
          const fx = Math.sin(view.heading);
          const fz = Math.cos(view.heading);
          this.spawnWakePuff(view.x - fx * 2.85, view.z - fz * 2.85, -fx * 0.7, -fz * 0.7, view.heading, 0.95);
        }
      } else {
        view.wakeTimer = 0.16;
      }
    }
    for (const [id, view] of this.boats) {
      if (seen.has(id)) continue;
      this.group.remove(view.group);
      this.disposeBoatView(view);
      this.boats.delete(id);
    }
    // selection ring + animated path line + target flag (works for selected boat OR active direct-dive boat)
    const sel = list.find((b) => b.id === selected);
    const selView = sel ? this.boats.get(sel.id) : undefined;
    if (sel && selView) {
      this.ring.visible = true;
      this.ring.position.set(selView.x, SEA_Y + 0.06, selView.z);
      const k = 1 + Math.sin(t * 4) * 0.04;
      this.ring.scale.set(k, 1, k);
    } else {
      this.ring.visible = false;
    }

    const autoBoat = this.autoDiveBoatId >= 0 ? list.find((b) => b.id === this.autoDiveBoatId) : undefined;
    this.updateRoutes(list, t);

    if (this.autoDiveBoatId >= 0 && autoBoat) {
      this.diveRing.visible = true;
      this.diveRing.position.set(this.autoDiveX, SEA_Y + 0.08, this.autoDiveZ);
      const p = 0.9 + 0.28 * Math.sin(t * 4.5);
      this.diveRing.scale.set(p, 1, p);
      (this.diveRing.material as THREE.MeshBasicMaterial).opacity = 0.65 + 0.3 * Math.sin(t * 4.5);
    } else {
      this.diveRing.visible = false;
    }
    this.updateWakeTrail(dt);
    this.updateHotspots(city, dt);
    this.updateBubbles(divers);
    this.seaMonster.update(city, dt, list, lowQuality);
    if (this.pingT >= 0) {
      this.pingT += dt;
      const r = 4 + this.pingT * 55;
      this.ping.scale.set(r, 1, r);
      (this.ping.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - this.pingT * 0.55);
      if (this.pingT > 1.7) {
        this.pingT = -1;
        this.ping.visible = false;
      }
    }
  }

  private spawnWakePuff(x: number, z: number, vx: number, vz: number, yaw: number, scale0: number): void {
    if (this.wakePuffs.length >= MAX_WAKE_PUFFS) this.wakePuffs.shift();
    this.wakePuffs.push({ x, z, vx, vz, yaw, age: 0, maxAge: 2.35, scale0 });
  }

  private updateWakeTrail(dt: number): void {
    let w = 0;
    for (let i = this.wakePuffs.length - 1; i >= 0; i -= 1) {
      const p = this.wakePuffs[i]!;
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.wakePuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const life = p.age / p.maxAge;
      const radX = p.scale0 * (0.85 + life * 2.55);
      const radZ = p.scale0 * (1.15 + life * 1.9);
      const fade = (1 - life) * (1 - life) * 0.85;
      this.e.set(0, p.yaw, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(p.x, SEA_Y + 0.035, p.z), this.q, this.s.set(radX, 1, radZ));
      this.wakeTrail.setMatrixAt(w, this.m);
      this.wakeTrail.setColorAt(w, this.c.setRGB(fade * 0.92, fade * 0.97, fade));
      w += 1;
    }
    this.wakeTrail.count = w;
    uploadUsed(this.wakeTrail.instanceMatrix, this.wakeTrail.count);
    if (this.wakeTrail.instanceColor) uploadUsed(this.wakeTrail.instanceColor, this.wakeTrail.count);
  }

  private addBoat(boat: ResearchBoat): BoatView {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.boatGeo, this.boatMat.clone());
    body.castShadow = true;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(boat.owner, "Forschungsboot"), depthTest: false, transparent: true }));
    label.scale.set(5.2, 1.46, 1);
    label.position.set(0, 4.35, 0);
    label.renderOrder = 20;
    // From far up the sign grows, so the boat can still be found
    label.onBeforeRender = (_renderer, _scene, camera) => {
      const size = Math.max(5.2, camera.position.distanceTo(group.position) * 0.075);
      if (Math.abs(size - label.scale.x) < label.scale.x * 0.02) return;
      label.scale.set(size, size * 0.28, 1);
      label.position.y = 4.35 + (size - 5.2) * 0.14;
    };

    // Animated research pennant at masthead (clears mast cylinder cleanly to prevent clipping/Z-fighting)
    const pennantGeo = new THREE.PlaneGeometry(0.72, 0.3);
    pennantGeo.translate(-0.42, 0, 0);
    const pennant = new THREE.Mesh(pennantGeo, this.pennantMat);
    pennant.position.set(-0.02, 3.18, 0.22);

    // Diver-down flag on yardarm (clears mast & yardarm cleanly)
    const flagGeo = new THREE.PlaneGeometry(0.86, 0.6);
    flagGeo.translate(0.46, 0, 0);
    const flag = new THREE.Mesh(flagGeo, this.flagMat);
    flag.position.set(0.1, 2.64, 0.22);
    flag.visible = false;

    // Night navigation lights (Port red, Starboard green, Masthead & Stern warm white) + cabin window glow
    const navGroup = new THREE.Group();
    navGroup.visible = false;
    const navCoreMats: THREE.MeshBasicMaterial[] = [];
    const navHaloMats: THREE.SpriteMaterial[] = [];
    const addNavLight = (x: number, y: number, z: number, color: number, tex: THREE.Texture, haloScale = 1.05) => {
      const coreMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const haloMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });
      const core = new THREE.Mesh(this.lanternGeo, coreMat);
      core.position.set(x, y, z);
      const halo = new THREE.Sprite(haloMat);
      halo.position.set(x, y, z);
      halo.scale.set(haloScale, haloScale, 1);
      halo.renderOrder = 8;
      navGroup.add(core, halo);
      navCoreMats.push(coreMat);
      navHaloMats.push(haloMat);
    };
    addNavLight(-0.82, 1.72, 0.92, 0xff453a, this.redGlowTex, 1.05);   // Port (Backbord) red
    addNavLight(0.82, 1.72, 0.92, 0x3ae872, this.greenGlowTex, 1.05);  // Starboard (Steuerbord) green
    addNavLight(0, 3.4, 0.22, 0xfff3cf, this.warmGlowTex, 1.25);       // Masthead (Topplicht) warm white
    addNavLight(0, 1.15, -2.54, 0xffe8b5, this.warmGlowTex, 0.92);     // Stern (Hecklicht) warm white

    const cabinGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffd785,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const cabinGlow = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.3, 1.24), cabinGlowMat);
    cabinGlow.position.set(0, 1.46, 0.56);
    navGroup.add(cabinGlow);

    // Feathered V-wake spray plane attached behind the stern
    const wakeGeo = new THREE.PlaneGeometry(5.6, 8.2).rotateX(-Math.PI / 2);
    wakeGeo.translate(0, 0, -6.2);
    const wake = new THREE.Mesh(wakeGeo, this.wakeMat.clone());
    wake.position.y = 0.23;
    wake.renderOrder = 2;
    wake.visible = false;
    group.add(body, label, pennant, flag, navGroup, wake);
    this.group.add(group);
    const view: BoatView = {
      group,
      body,
      label,
      labelKey: "",
      flag,
      pennant,
      navGroup,
      navCoreMats,
      navHaloMats,
      cabinGlowMat,
      x: boat.x,
      z: boat.z,
      heading: boat.heading,
      wake,
      wakeTimer: 0,
    };
    this.boats.set(boat.id, view);
    return view;
  }

  private readonly fishTime = { value: 0 };

  private updateHotspots(city: CityState, dt: number): void {
    this.fishTime.value = this.time % 3600;
    const spots = seaSpots(city).fish.filter((f) => f.species !== "seeteufel");
    const t = this.time;
    let r = 0;
    let s = 0;
    let g = 0;
    spots.forEach((spot, k) => {
      const rich = spot.count >= 8 ? 3 : spot.count >= 4 ? 2 : 1;
      const sp = speciesById(spot.species);
      // school drifting in a slow loop
      const ox = Math.cos(t * 0.11 + k) * 2.5;
      const oz = Math.sin(t * 0.09 + k * 2) * 2.5;
      // A school of real fish shapes just below the surface, round and round in loose order
      const school = Math.min(9, 3 + Math.round(Math.sqrt(spot.count) * 1.6));
      const long = 0.5 + 0.75 * Math.min(1.6, sp?.size ?? 0.6);
      const round = 1.5 + school * 0.24 + long * 0.8;
      for (let i = 0; i < school && s < MAX_FISH_SHADOWS; i += 1) {
        const lane = round * (0.55 + ((i * 7 + k * 3) % 5) * 0.14);
        const turn = k % 2 ? 1 : -1;
        const a = turn * t * (0.42 / Math.sqrt(lane)) * 1.6 + (i / school) * 5.2 + k;
        const sway = Math.sin(t * 0.8 + i * 2.1) * 0.16;
        this.e.set(0, (turn > 0 ? 0 : Math.PI) - a + sway, 0);
        this.q.setFromEuler(this.e);
        this.m.compose(this.v.set(spot.x + ox + Math.cos(a) * lane, SEA_Y - 0.01 + (i % 3) * 0.004, spot.z + oz + Math.sin(a) * lane), this.q, this.s.setScalar(long * (0.85 + (i % 4) * 0.1)));
        this.shadows.setMatrixAt(s++, this.m);
      }
      // gulls circling over the richer schools
      const gullCount = rich >= 2 ? rich : (k % 3 === 0 ? 1 : 0);
      for (let i = 0; i < gullCount && g < 64; i += 1) {
        const a = t * (0.45 + i * 0.07) + k * 1.7 + i * 2.1;
        const radius = 4 + i * 1.6;
        const x = spot.x + ox + Math.cos(a) * radius;
        const z = spot.z + oz + Math.sin(a) * radius;
        const y = 6.5 + i * 1.2 + Math.sin(t * 0.7 + i) * 0.6;
        this.e.set(0, -a, -0.35, "YXZ");
        this.q.setFromEuler(this.e);
        const flap = Math.sin(t * 7 + i * 1.3 + k);
        this.m.compose(this.v.set(x, y, z), this.q, this.s.set(0.85, 0.4 + flap * 0.9, 0.85));
        this.gulls.setMatrixAt(g++, this.m);
      }
    });
    this.shadows.count = s;
    uploadUsed(this.shadows.instanceMatrix, this.shadows.count);

    // Occasional jumping fish at one of the hotspots.
    this.nextJump -= dt;
    if (this.nextJump <= 0 && spots.length > 0 && this.jumps.length < 6) {
      this.nextJump = 2.5 + Math.random() * 4;
      const pick = spots[Math.floor(Math.random() * spots.length)]!;
      const sp = speciesById(pick.species);
      const a = Math.random() * Math.PI * 2;
      this.jumps.push({
        x: pick.x + (Math.random() - 0.5) * 3,
        z: pick.z + (Math.random() - 0.5) * 3,
        dx: Math.cos(a),
        dz: Math.sin(a),
        t: 0,
        color: new THREE.Color(sp?.color ?? 0x9ec0d8),
      });
    }
    let j = 0;
    for (let i = this.jumps.length - 1; i >= 0; i -= 1) {
      const jump = this.jumps[i]!;
      jump.t += dt;
      const p = jump.t / 0.9;
      if (p >= 1.25) {
        this.jumps.splice(i, 1);
        continue;
      }
      const y = SEA_Y - 0.25 + Math.sin(Math.min(1, p) * Math.PI) * 1.75;
      const x = jump.x + jump.dx * p * 3;
      const z = jump.z + jump.dz * p * 3;
      const yaw = Math.atan2(jump.dx, jump.dz);
      this.e.set(-Math.cos(p * Math.PI) * 0.9, yaw, Math.sin(t * 20) * 0.1, "YXZ");
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(x, y, z), this.q, this.s.setScalar(p < 1 ? 0.9 : 0));
      this.jumpers.setMatrixAt(j, this.m);
      this.jumpers.setColorAt(j, jump.color);
      j += 1;
      // splash ring where it goes back in
      if (p > 0.92 && r < 96) {
        const rad = 0.4 + (jump.t - 0.83) * 6;
        this.q.identity();
        this.m.compose(this.v.set(x, SEA_Y + 0.05, z), this.q, this.s.set(rad, 1, rad));
        this.ripples.setMatrixAt(r, this.m);
        this.ripples.setColorAt(r, this.c.setRGB(0.8, 0.8, 0.8));
        r += 1;
      }
    }
    this.jumpers.count = j;
    uploadUsed(this.jumpers.instanceMatrix, this.jumpers.count);
    if (this.jumpers.instanceColor) uploadUsed(this.jumpers.instanceColor, this.jumpers.count);
    this.ripples.count = r;
    uploadUsed(this.ripples.instanceMatrix, this.ripples.count);
    if (this.ripples.instanceColor) uploadUsed(this.ripples.instanceColor, this.ripples.count);
    this.gulls.count = g;
    uploadUsed(this.gulls.instanceMatrix, this.gulls.count);
  }

  private updateBubbles(divers: { x: number; z: number }[]): void {
    let b = 0;
    const t = this.time;
    const count = Math.min(divers.length, 4);
    for (let k = 0; k < count; k += 1) {
      const d = divers[k]!;
      for (let i = 0; i < 10 && b < 48; i += 1) {
        const phase = (t * 0.9 + i * 0.137 + k * 0.31) % 1;
        const a = i * 2.39996;
        const rr = 0.3 + (i % 4) * 0.35;
        const size = phase < 0.75 ? 0.4 + phase : Math.max(0, (1 - phase) * 4);
        this.q.identity();
        this.m.compose(this.v.set(d.x + Math.cos(a) * rr, SEA_Y + 0.02, d.z + Math.sin(a) * rr), this.q, this.s.set(size, size * 0.45, size));
        this.bubbles.setMatrixAt(b++, this.m);
      }
    }
    this.bubbles.count = b;
    uploadUsed(this.bubbles.instanceMatrix, this.bubbles.count);
  }

  private disposeBoatView(view: BoatView): void {
    const labelMat = view.label.material as THREE.SpriteMaterial;
    labelMat.map?.dispose();
    labelMat.dispose();
    (view.body.material as THREE.Material).dispose();
    view.pennant.geometry.dispose();
    view.flag.geometry.dispose();
    view.wake.geometry.dispose();
    (view.wake.material as THREE.Material).dispose();
    for (const m of view.navCoreMats) m.dispose();
    for (const m of view.navHaloMats) m.dispose();
    view.cabinGlowMat.dispose();
    view.navGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && mesh.geometry !== this.lanternGeo) mesh.geometry.dispose();
    });
  }

  dispose(): void {
    this.seaMonster.dispose();
    for (const [, view] of this.boats) this.disposeBoatView(view);
    this.boats.clear();
    this.boatGeo.dispose();
    this.boatMat.dispose();
    (this.flagMat.map as THREE.Texture | null)?.dispose();
    this.flagMat.dispose();
    (this.pennantMat.map as THREE.Texture | null)?.dispose();
    this.pennantMat.dispose();
    (this.wakeMat.map as THREE.Texture | null)?.dispose();
    this.wakeMat.dispose();
    this.lanternGeo.dispose();
    this.redGlowTex.dispose();
    this.greenGlowTex.dispose();
    this.warmGlowTex.dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    for (const route of this.routes.values()) route.dispose();
    this.diveRing.geometry.dispose();
    (this.diveRing.material as THREE.Material).dispose();
    this.wakeTrail.geometry.dispose();
    const wtMat = this.wakeTrail.material as THREE.MeshBasicMaterial;
    wtMat.map?.dispose();
    wtMat.dispose();
    this.ripples.geometry.dispose();
    (this.ripples.material as THREE.Material).dispose();
    this.shadows.geometry.dispose();
    (this.shadows.material as THREE.Material).dispose();
    this.gulls.geometry.dispose();
    (this.gulls.material as THREE.Material).dispose();
    this.jumpers.geometry.dispose();
    (this.jumpers.material as THREE.Material).dispose();
    this.bubbles.geometry.dispose();
    (this.bubbles.material as THREE.Material).dispose();
    this.ping.geometry.dispose();
    (this.ping.material as THREE.Material).dispose();
  }
}
