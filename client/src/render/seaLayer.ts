/**
 * 0.139 Forschungsboote on the city sea: boats (AoE-style selection ring, path line and flag),
 * fish hotspots seen from above (dark moving shadows, ripples, circling gulls, the odd jumping
 * fish), divers' bubbles and the diver-down flag, and the sonar ping. A few draw calls in total.
 */
import * as THREE from "three";
import { seaSpots, speciesById, type CityState, type ResearchBoat } from "../../../shared/src/index.ts";
import { fishGeometry, merged, part } from "./diveScene.ts";

const SEA_Y = -0.22;

function boatGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1, -2.8);
  shape.lineTo(1, -2.8);
  shape.lineTo(1.05, 0.9);
  shape.quadraticCurveTo(0.9, 2.2, 0, 3.0);
  shape.quadraticCurveTo(-0.9, 2.2, -1.05, 0.9);
  shape.lineTo(-1, -2.8);
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 0.95, bevelEnabled: false, curveSegments: 6 });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 0.55, 0);
  const stripe = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false, curveSegments: 6 });
  stripe.rotateX(Math.PI / 2);
  stripe.scale(1.025, 1, 1.01);
  stripe.translate(0, 0.42, 0);
  const deck = new THREE.ShapeGeometry(shape, 4);
  deck.rotateX(-Math.PI / 2);
  deck.scale(0.92, 1, 0.94);
  deck.translate(0, 0.565, 0);
  const cabin = new THREE.BoxGeometry(1.45, 0.95, 1.7);
  cabin.translate(0, 1.04, 0.45);
  const glass = new THREE.BoxGeometry(1.48, 0.28, 1.2);
  glass.translate(0, 1.2, 0.6);
  const roof = new THREE.BoxGeometry(1.6, 0.1, 1.9);
  roof.translate(0, 1.56, 0.45);
  const mast = new THREE.CylinderGeometry(0.04, 0.05, 1.3, 5);
  mast.translate(0, 2.2, 0.2);
  const radar = new THREE.SphereGeometry(0.22, 8, 6);
  radar.translate(0, 1.82, 0.9);
  const frame = new THREE.TorusGeometry(0.85, 0.07, 5, 12, Math.PI);
  frame.translate(0, 0.55, -2.35);
  const winch = new THREE.CylinderGeometry(0.2, 0.2, 0.7, 8);
  winch.rotateZ(Math.PI / 2);
  winch.translate(0, 0.75, -1.5);
  return merged([
    part(hull, 0x2f5f8a),
    part(stripe, 0xe2452b),
    part(deck, 0xd9ccb0),
    part(cabin, 0xf3eee2),
    part(glass, 0x1d2a33),
    part(roof, 0xb8bfc4),
    part(mast, 0x9aa3a8),
    part(radar, 0xf3eee2),
    part(frame, 0xf28a1e),
    part(winch, 0x40484f),
  ]);
}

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
  g.fillStyle = "rgba(16,32,27,0.92)";
  g.beginPath();
  g.roundRect(4, 4, 248, 64, 8);
  g.fill();
  g.strokeStyle = "rgba(243,233,210,0.25)";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "#f3e9d2";
  g.font = "700 26px 'CL Text', 'Barlow Semi Condensed', system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText(text.slice(0, 20), 128, 33);
  g.fillStyle = "#f2b33d";
  g.font = "600 19px 'CL Text', 'Barlow Semi Condensed', system-ui, sans-serif";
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

interface BoatView {
  group: THREE.Group;
  body: THREE.Mesh;
  label: THREE.Sprite;
  labelKey: string;
  flag: THREE.Mesh;
  x: number;
  z: number;
  heading: number;
  wake: THREE.Mesh;
}

export class SeaLayer {
  readonly group = new THREE.Group();
  private readonly boats = new Map<number, BoatView>();
  private readonly boatGeo = boatGeometry();
  private readonly boatMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  private readonly flagMat = new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide });
  private readonly wakeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  private readonly ring: THREE.Mesh;
  private readonly flag: THREE.Group;
  private readonly pathLine: THREE.Line;
  private readonly ripples: THREE.InstancedMesh;
  private readonly shadows: THREE.InstancedMesh;
  private readonly gulls: THREE.InstancedMesh;
  private readonly jumpers: THREE.InstancedMesh;
  private readonly bubbles: THREE.InstancedMesh;
  private readonly ping: THREE.Mesh;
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
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.95, depthWrite: false }));
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    this.flag = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 5).translate(0, 1.2, 0), new THREE.MeshLambertMaterial({ color: 0xf3e9d2 }));
    const cloth = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 2.4, 0, 0, 1.6, 0, 1.1, 2.0, 0]), 3)), new THREE.MeshBasicMaterial({ color: 0xf2b33d, side: THREE.DoubleSide }));
    const base = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2b33d, transparent: true, opacity: 0.85, depthWrite: false }));
    this.flag.add(pole, cloth, base);
    this.flag.visible = false;
    this.pathLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xf2b33d, dashSize: 1.4, gapSize: 1.0, transparent: true, opacity: 0.9 }));
    this.pathLine.frustumCulled = false;
    this.pathLine.visible = false;
    const rippleGeo = new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2);
    this.ripples = new THREE.InstancedMesh(rippleGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 }), 96);
    this.ripples.count = 0;
    this.ripples.frustumCulled = false;
    const shadowGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShaderMaterial({
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vP; void main(){ float r = length(vP); float a = smoothstep(1.0, 0.15, r) * 0.42; gl_FragColor = vec4(0.01, 0.06, 0.1, a); }",
      transparent: true,
      depthWrite: false,
    });
    this.shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, 64);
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
    this.group.add(this.ring, this.flag, this.pathLine, this.ripples, this.shadows, this.gulls, this.jumpers, this.bubbles, this.ping);
  }

  /** Sonar ping rings out from a boat. */
  sonar(x: number, z: number): void {
    this.ping.position.set(x, SEA_Y + 0.05, z);
    this.pingT = 0;
    this.ping.visible = true;
  }

  /** Displayed (smoothed) position of a boat. */
  boatAt(id: number): { x: number; z: number } | null {
    const view = this.boats.get(id);
    return view ? { x: view.x, z: view.z } : null;
  }

  /** Nearest boat within ~44 px of a screen point. */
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

  update(city: CityState, dt: number, selected: number, divers: { x: number; z: number }[]): void {
    this.time += dt;
    const t = this.time;
    const sea = city.progress?.sea;
    const list: ResearchBoat[] = sea?.boats ?? [];
    const seen = new Set<number>();
    for (const boat of list) {
      seen.add(boat.id);
      let view = this.boats.get(boat.id);
      if (!view) view = this.addBoat(boat);
      // smooth towards the server position (2 ticks / s)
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
      const moving = boat.path.length > 0 || dist > 0.3;
      view.group.position.set(view.x, SEA_Y - 0.18 + Math.sin(t * 1.6 + boat.id) * 0.05, view.z);
      view.group.rotation.set(Math.sin(t * 1.1 + boat.id) * 0.03, view.heading, Math.sin(t * 1.4 + boat.id * 2) * 0.04, "YXZ");
      const ready = city.tick >= boat.readyAt;
      (view.body.material as THREE.MeshLambertMaterial).opacity = ready ? 1 : 0.55;
      const sub = !ready
        ? `Im Bau · ${Math.max(1, Math.ceil((boat.readyAt - city.tick) / 2))} s`
        : boat.diver
          ? `Taucher: ${boat.diver}`
          : boat.hold.length > 0
            ? `Fang ${boat.hold.length}/12`
            : "Forschungsboot";
      const key = boat.owner + "|" + sub;
      if (key !== view.labelKey) {
        view.labelKey = key;
        const mat = view.label.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.map = labelTexture(boat.owner, sub);
        mat.needsUpdate = true;
      }
      view.flag.visible = !!boat.diver;
      const wakeTarget = moving ? 0.5 : 0;
      const wm = view.wake.material as THREE.MeshBasicMaterial;
      wm.opacity += (wakeTarget - wm.opacity) * Math.min(1, dt * 3);
      view.wake.visible = wm.opacity > 0.02;
    }
    for (const [id, view] of this.boats) {
      if (seen.has(id)) continue;
      this.group.remove(view.group);
      (view.label.material as THREE.SpriteMaterial).map?.dispose();
      this.boats.delete(id);
    }
    // selection ring + path line + target flag
    const sel = list.find((b) => b.id === selected);
    const selView = sel ? this.boats.get(sel.id) : undefined;
    if (sel && selView) {
      this.ring.visible = true;
      this.ring.position.set(selView.x, SEA_Y + 0.06, selView.z);
      const k = 1 + Math.sin(t * 4) * 0.04;
      this.ring.scale.set(k, 1, k);
      if (sel.path.length >= 2) {
        const pts: THREE.Vector3[] = [new THREE.Vector3(selView.x, SEA_Y + 0.08, selView.z)];
        for (let i = 0; i + 1 < sel.path.length; i += 2) pts.push(new THREE.Vector3(sel.path[i]!, SEA_Y + 0.08, sel.path[i + 1]!));
        this.pathLine.geometry.dispose();
        this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        this.pathLine.computeLineDistances();
        this.pathLine.visible = true;
        const last = pts[pts.length - 1]!;
        this.flag.visible = true;
        this.flag.position.set(last.x, SEA_Y, last.z);
        this.flag.rotation.y = t * 0.8;
      } else {
        this.pathLine.visible = false;
        this.flag.visible = false;
      }
    } else {
      this.ring.visible = false;
      this.pathLine.visible = false;
      this.flag.visible = false;
    }
    this.updateHotspots(city, dt);
    this.updateBubbles(divers);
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

  private addBoat(boat: ResearchBoat): BoatView {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.boatGeo, this.boatMat.clone());
    body.castShadow = true;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(boat.owner, "Forschungsboot"), depthTest: false, transparent: true }));
    label.scale.set(5.2, 1.46, 1);
    label.position.set(0, 4.1, 0);
    label.renderOrder = 20;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.65), this.flagMat);
    flag.position.set(0.45, 2.55, -0.2);
    const wakeShape = new THREE.Shape();
    wakeShape.moveTo(-0.9, -2.6);
    wakeShape.lineTo(0.9, -2.6);
    wakeShape.lineTo(3.2, -9);
    wakeShape.lineTo(2.4, -9);
    wakeShape.lineTo(0, -3.4);
    wakeShape.lineTo(-2.4, -9);
    wakeShape.lineTo(-3.2, -9);
    const wake = new THREE.Mesh(new THREE.ShapeGeometry(wakeShape).rotateX(Math.PI / 2), this.wakeMat.clone());
    wake.position.y = 0.2;
    wake.visible = false;
    group.add(body, label, flag, wake);
    this.group.add(group);
    const view: BoatView = { group, body, label, labelKey: "", flag, x: boat.x, z: boat.z, heading: boat.heading, wake };
    this.boats.set(boat.id, view);
    return view;
  }

  private updateHotspots(city: CityState, dt: number): void {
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
      if (s < 64) {
        const size = 2.2 + Math.sqrt(spot.count) * 1.1 * Math.max(0.6, sp?.size ?? 0.6);
        this.e.set(0, t * 0.05 + k, 0);
        this.q.setFromEuler(this.e);
        this.m.compose(this.v.set(spot.x + ox, SEA_Y - 0.02, spot.z + oz), this.q, this.s.set(size * 1.3, 1, size));
        this.shadows.setMatrixAt(s++, this.m);
      }
      // ripples: 1–2 rings per spot, staggered
      for (let i = 0; i < Math.min(2, rich) && r < 96; i += 1) {
        const phase = (t * 0.35 + k * 0.37 + i * 0.5) % 1;
        const rad = 0.6 + phase * (2 + rich);
        this.q.identity();
        this.m.compose(this.v.set(spot.x + ox + (i ? 1.4 : -0.8), SEA_Y + 0.04, spot.z + oz + (i ? -0.9 : 0.6)), this.q, this.s.set(rad, 1, rad));
        this.ripples.setMatrixAt(r, this.m);
        const fade = (1 - phase) * 0.6;
        this.ripples.setColorAt(r, this.c.setRGB(fade, fade, fade));
        r += 1;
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
    this.shadows.instanceMatrix.needsUpdate = true;
    // jumping fish
    this.nextJump -= dt;
    if (this.nextJump <= 0 && spots.length > 0) {
      this.nextJump = 1.8 + Math.random() * 3.5;
      const spot = spots[Math.floor(Math.random() * spots.length)]!;
      const sp = speciesById(spot.species);
      const a = Math.random() * Math.PI * 2;
      this.jumps.push({ x: spot.x + (Math.random() - 0.5) * 4, z: spot.z + (Math.random() - 0.5) * 4, dx: Math.cos(a), dz: Math.sin(a), t: 0, color: new THREE.Color(sp?.color ?? 0x9fb4c4).lerp(new THREE.Color(0xffffff), 0.35) });
      if (this.jumps.length > 8) this.jumps.shift();
    }
    let j = 0;
    this.jumps = this.jumps.filter((jump) => jump.t < 1.15);
    for (const jump of this.jumps) {
      jump.t += dt;
      const p = Math.min(1, jump.t / 0.9);
      const y = SEA_Y + Math.sin(p * Math.PI) * 1.7 - 0.2;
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
    this.jumpers.instanceMatrix.needsUpdate = true;
    if (this.jumpers.instanceColor) this.jumpers.instanceColor.needsUpdate = true;
    this.ripples.count = r;
    this.ripples.instanceMatrix.needsUpdate = true;
    if (this.ripples.instanceColor) this.ripples.instanceColor.needsUpdate = true;
    this.gulls.count = g;
    this.gulls.instanceMatrix.needsUpdate = true;
  }

  private updateBubbles(divers: { x: number; z: number }[]): void {
    let b = 0;
    const t = this.time;
    divers.slice(0, 4).forEach((d, k) => {
      for (let i = 0; i < 10 && b < 48; i += 1) {
        const phase = (t * 0.9 + i * 0.137 + k * 0.31) % 1;
        const a = i * 2.39996;
        const rr = 0.3 + (i % 4) * 0.35;
        const size = phase < 0.75 ? 0.4 + phase : Math.max(0, (1 - phase) * 4);
        this.q.identity();
        this.m.compose(this.v.set(d.x + Math.cos(a) * rr, SEA_Y + 0.02, d.z + Math.sin(a) * rr), this.q, this.s.set(size, size * 0.45, size));
        this.bubbles.setMatrixAt(b++, this.m);
      }
    });
    this.bubbles.count = b;
    this.bubbles.instanceMatrix.needsUpdate = true;
  }
}
