/** Sonar of the research boat: a radar disc on the water with a turning beam, and what the beam finds lights up with its name. */
import * as THREE from "three";
import { findSurfSpots, seaSpots, speciesById, type CityState } from "../../../shared/src/index.ts";
import { disposeObject3D } from "./dispose3d.ts";

export const SONAR_RANGE = 260;
const TURN = 2.6;
const ROUNDS = 3;
const STAY = 9;
const MAX_FINDS = 14;

export type SonarKind = "fish" | "chest" | "wreck" | "reef";

interface Find {
  sprite: THREE.Sprite;
  ring: THREE.Mesh;
  /** Second the beam gets there. */
  at: number;
  shown: boolean;
}

const COLOR: Record<SonarKind, string> = { fish: "#2f9c9c", chest: "#f5b83a", wreck: "#d9482c", reef: "#5b4c58" };

/** What the sonar can hear around a boat, nearest first, no two of a kind right beside each other. */
export function sonarFinds(city: CityState, x: number, z: number): { kind: SonarKind; name: string; x: number; z: number; far: number; color?: number }[] {
  const spots = seaSpots(city);
  const taken = city.progress?.sea?.taken ?? {};
  const all: ReturnType<typeof sonarFinds> = [];
  const add = (kind: SonarKind, name: string, sx: number, sz: number, color?: number): void => {
    const far = Math.hypot(sx - x, sz - z);
    if (far <= SONAR_RANGE) all.push({ kind, name, x: sx, z: sz, far, ...(color === undefined ? {} : { color }) });
  };
  for (const w of spots.wrecks) add("wreck", "Wrack", w.x, w.z);
  for (const t of spots.treasure) if (!t.wreck && (taken[t.id] ?? 0) <= city.tick) add("chest", "Fund", t.x, t.z);
  for (const r of findSurfSpots(city)) add("reef", "Surfriff", r.originX, r.originZ);
  for (const f of spots.fish) {
    const sp = speciesById(f.species);
    if (sp) add("fish", f.count > 1 ? `Schwarm ${sp.name}` : sp.name, f.x, f.z, sp.color);
  }
  all.sort((a, b) => a.far - b.far);
  const out: typeof all = [];
  for (const find of all) {
    if (out.length >= MAX_FINDS) break;
    const near = find.kind === "fish" ? 34 : 24;
    if (!out.some((other) => Math.hypot(other.x - find.x, other.z - find.z) < near && (find.kind === "fish" || other.kind === find.kind))) out.push(find);
  }
  return out;
}

function tag(kind: SonarKind, name: string, far: number, color?: number): THREE.CanvasTexture {
  const el = document.createElement("canvas");
  const c = el.getContext("2d")!;
  const font = "700 34px 'CL Text', system-ui, sans-serif";
  c.font = font;
  const words = `${name} · ${Math.round(far)} m`;
  el.width = Math.ceil(c.measureText(words).width) + 104;
  el.height = 72;
  c.font = font;
  c.fillStyle = "#f6ebd9";
  c.beginPath();
  c.roundRect(2, 2, el.width - 4, 68, 34);
  c.fill();
  c.fillStyle = COLOR[kind];
  c.beginPath();
  c.arc(36, 36, 29, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fff";
  c.strokeStyle = "#fff";
  c.lineWidth = 5;
  c.lineCap = "round";
  c.beginPath();
  if (kind === "fish") {
    c.fillStyle = color === undefined ? "#fff" : `#${new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55).getHexString()}`;
    c.ellipse(39, 36, 15, 9, 0, 0, Math.PI * 2);
    c.moveTo(28, 36);
    c.lineTo(16, 26);
    c.lineTo(16, 46);
    c.fill();
  } else if (kind === "chest") {
    c.roundRect(21, 25, 30, 23, 4);
    c.fill();
    c.fillStyle = COLOR.chest;
    c.fillRect(21, 34, 30, 3);
    c.fillRect(33, 32, 6, 8);
  } else if (kind === "wreck") {
    c.moveTo(18, 38);
    c.lineTo(54, 38);
    c.lineTo(46, 50);
    c.lineTo(26, 50);
    c.fill();
    c.moveTo(34, 38);
    c.lineTo(38, 18);
    c.stroke();
  } else {
    c.moveTo(17, 44);
    c.quadraticCurveTo(24, 22, 40, 24);
    c.quadraticCurveTo(52, 27, 46, 37);
    c.moveTo(17, 50);
    c.lineTo(55, 50);
    c.stroke();
  }
  c.fillStyle = "#3b2f38";
  c.textBaseline = "middle";
  c.fillText(words, 78, 38);
  const map = new THREE.CanvasTexture(el);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class SonarRadar {
  readonly group = new THREE.Group();
  private readonly disc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ringGeo = new THREE.RingGeometry(0.78, 1, 32).rotateX(-Math.PI / 2);
  private finds: Find[] = [];
  private t = -1;
  private round = -1;

  constructor(private readonly sound: (cue: "ping" | "blip") => void) {
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { uSweep: { value: 0 }, uGrow: { value: 0 }, uFade: { value: 0 }, uBeam: { value: 1 }, uPulse: { value: 0 } },
      vertexShader: `varying vec2 vP; void main(){ vP = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec2 vP; uniform float uSweep, uGrow, uFade, uBeam, uPulse;
        float line(float d, float w){ return 1.0 - smoothstep(w, w * 2.2, abs(d)); }
        void main(){
          float r = length(vP);
          if (r > uGrow) discard;
          float back = mod(uSweep - atan(vP.x, -vP.y), 6.2831853);
          float beam = exp(-back * 1.7) * uBeam;
          float edge = (1.0 - smoothstep(0.0, 0.02, back)) * uBeam;
          float rings = line(r - 0.25, 0.0022) + line(r - 0.5, 0.0022) + line(r - 0.75, 0.0022) + line(r - min(uGrow, 0.995), 0.005) * 1.6;
          float cross = line(vP.x, 0.0014) + line(vP.y, 0.0014);
          float pulse = line(r - uPulse, 0.012) * (1.0 - uPulse) * uBeam;
          float a = 0.17 + beam * 0.5 + edge * 0.5 + rings * 0.55 + cross * 0.22 + pulse * 0.9;
          vec3 col = mix(vec3(0.03, 0.3, 0.33), vec3(0.6, 1.0, 0.88), clamp(beam + edge + rings * 0.7 + cross * 0.4 + pulse, 0.0, 1.0));
          gl_FragColor = vec4(col, min(a, 0.92) * uFade);
        }`,
      transparent: true, depthWrite: false,
    }));
    this.disc.renderOrder = 7;
    this.group.visible = false;
    this.group.add(this.disc);
  }

  get active(): boolean {
    return this.t >= 0;
  }

  start(city: CityState, x: number, z: number): number {
    this.stop();
    this.t = 0;
    this.round = -1;
    this.group.visible = true;
    this.disc.position.set(x, 0.55, z);
    this.disc.scale.setScalar(SONAR_RANGE);
    const list = sonarFinds(city, x, z);
    for (const { kind, name, x: fx, z: fz, far, color } of list) {
      const map = tag(kind, name, far, color);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, sizeAttenuation: false, toneMapped: false }));
      sprite.position.set(fx, 9, fz);
      sprite.renderOrder = 21;
      sprite.visible = false;
      sprite.userData.ratio = map.image.width / map.image.height;
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: COLOR[kind], transparent: true, depthWrite: false, toneMapped: false }));
      ring.position.set(fx, 0.7, fz);
      ring.renderOrder = 8;
      ring.visible = false;
      const angle = Math.atan2(fx - x, -(fz - z));
      this.group.add(sprite, ring);
      this.finds.push({ sprite, ring, at: 0.5 + ((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * TURN, shown: false });
    }
    return list.length;
  }

  stop(): void {
    this.t = -1;
    this.group.visible = false;
    for (const { sprite, ring } of this.finds) {
      sprite.material.map?.dispose();
      sprite.material.dispose();
      (ring.material as THREE.Material).dispose();
      this.group.remove(sprite, ring);
    }
    this.finds = [];
  }

  dispose(): void {
    this.stop();
    disposeObject3D(this.group);
  }

  /** `tall`: height of the picture in pixels, so that the names are readable on every screen. */
  update(dt: number, tall: number, fov: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const t = this.t;
    const scan = 0.5 + ROUNDS * TURN;
    if (t > scan + STAY) {
      this.stop();
      return;
    }
    const u = this.disc.material.uniforms;
    const turn = (t - 0.5) / TURN;
    const over = Math.min(1, Math.max(0, (t - scan) / 0.8));
    u.uSweep!.value = Math.max(0, turn) * Math.PI * 2;
    u.uGrow!.value = 1 - Math.pow(1 - Math.min(1, t / 1.1), 3);
    u.uBeam!.value = t < 0.5 ? 0 : 1 - over;
    u.uPulse!.value = Math.max(0, turn % 1);
    const end = Math.min(1, (scan + STAY - t) / 0.8);
    u.uFade!.value = Math.min(1, t / 0.3) * (1 - over * 0.55) * end;
    if (Math.floor(turn) !== this.round && turn >= 0 && turn < ROUNDS) {
      this.round = Math.floor(turn);
      this.sound("ping");
    }
    // 26 px high on screen
    const size = (26 / Math.max(1, tall)) * 2 * Math.tan((fov * Math.PI) / 360);
    for (const find of this.finds) {
      const age = t - find.at;
      if (age < 0) continue;
      if (!find.shown) {
        find.shown = true;
        find.sprite.visible = find.ring.visible = true;
        this.sound("blip");
      }
      const pop = 1 + 0.45 * Math.exp(-age * 5) * Math.cos(age * 13);
      find.sprite.scale.set(size * pop * (find.sprite.userData.ratio as number), size * pop, 1);
      find.sprite.center.set(0.5, -0.45);
      find.sprite.material.opacity = Math.min(1, age * 7) * end;
      // Answers again each time the beam comes by
      const echo = t < scan ? age % TURN : age % 1.8;
      find.ring.scale.setScalar(4 + echo * 9);
      (find.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - echo / 1.5) * end;
    }
  }
}
