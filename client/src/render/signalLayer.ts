/** Signs on the map: the firework a player sends up for the others, and the short hop over a building that was searched for. */
import * as THREE from "three";
import { softDotTexture } from "./softDot.ts";

const SPARKS = 90;
const BURSTS = 4;
const SIGNAL_SECONDS = 14;
const FOUND_SECONDS = 5;
const COLORS = [0xf5b83a, 0xe8652d, 0x2f9c9c, 0xf6ebd9, 0xd9482c];

interface Sign {
  group: THREE.Group;
  beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
  arrow: THREE.Mesh;
  label: THREE.Sprite | null;
  sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null;
  /** Direction and pace of every spark. */
  aim: Float32Array | null;
  from: number;
  tall: number;
  age: number;
  life: number;
  bangs: number;
}

export class SignalLayer {
  readonly group = new THREE.Group();
  /** Set by the game: distance of the camera, so that the signs stay readable from far away. */
  zoom = 120;
  private readonly signs = new Map<string, Sign>();
  private readonly beamGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
  private readonly ringGeo = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
  private readonly arrowGeo = new THREE.ConeGeometry(1, 1.7, 4).rotateX(Math.PI).translate(0, 0.85, 0);

  constructor(private readonly bang: () => void) {
    this.group.name = "signals";
  }

  /** A friend (or oneself) calls everybody to this place. */
  signal(key: string, x: number, y: number, z: number, name: string, color: number): void {
    this.add(key, x, y, z, 6, color, SIGNAL_SECONDS, name);
  }

  /** Points at a building for a moment. */
  found(x: number, y: number, z: number, tall: number): void {
    this.add("found", x, y, z, tall, 0xf5b83a, FOUND_SECONDS, "");
  }

  private add(key: string, x: number, y: number, z: number, tall: number, color: number, life: number, name: string): void {
    this.drop(key);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const beam = new THREE.Mesh(this.beamGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: 1 } },
      vertexShader: "varying float vUp; void main() { vUp = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 uColor; uniform float uAlpha; varying float vUp; void main() { gl_FragColor = vec4(uColor, uAlpha * pow(1.0 - vUp, 1.6)); }",
    }));
    beam.renderOrder = 8;
    const rings = [0, 1].map(() => {
      const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, depthTest: false }));
      ring.position.y = 0.3;
      ring.renderOrder = 9;
      return ring;
    });
    const arrow = new THREE.Mesh(this.arrowGeo, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35, flatShading: true }));
    group.add(beam, ...rings, arrow);
    let label: THREE.Sprite | null = null;
    let sparks: Sign["sparks"] = null;
    let aim: Float32Array | null = null;
    if (name) {
      label = nameSign(name, color);
      const n = SPARKS * BURSTS;
      aim = new Float32Array(n * 3);
      const tint = new Float32Array(n * 3);
      const c = new THREE.Color();
      for (let i = 0; i < n; i += 1) {
        const up = Math.random() * 2 - 1;
        const turn = Math.random() * Math.PI * 2;
        const flat = Math.sqrt(1 - up * up);
        const pace = 0.8 + Math.random() * 0.25;
        aim.set([Math.cos(turn) * flat * pace, up * pace, Math.sin(turn) * flat * pace], i * 3);
        c.setHex(i % 4 === 0 ? 0xfff4d6 : COLORS[(Math.floor(i / SPARKS) * 2 + (i % 2)) % COLORS.length]!);
        tint.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
      sparks = new THREE.Points(geo, new THREE.PointsMaterial({ map: softDotTexture(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: false, size: 7, toneMapped: false }));
      sparks.frustumCulled = false;
      sparks.renderOrder = 10;
      group.add(label, sparks);
    }
    this.group.add(group);
    this.signs.set(key, { group, beam, rings, arrow, label, sparks, aim, from: Math.random() * 6, tall, age: 0, life, bangs: 0 });
  }

  private drop(key: string): void {
    const sign = this.signs.get(key);
    if (!sign) return;
    this.signs.delete(key);
    this.group.remove(sign.group);
    sign.beam.material.dispose();
    for (const ring of sign.rings) ring.material.dispose();
    (sign.arrow.material as THREE.Material).dispose();
    if (sign.label) {
      sign.label.material.map?.dispose();
      sign.label.material.dispose();
    }
    if (sign.sparks) {
      sign.sparks.geometry.dispose();
      sign.sparks.material.dispose();
    }
  }

  clear(): void {
    for (const key of [...this.signs.keys()]) this.drop(key);
  }

  update(dt: number): void {
    if (this.signs.size === 0) return;
    const size = Math.max(1.4, Math.min(9, this.zoom / 42));
    for (const [key, s] of this.signs) {
      s.age += dt;
      if (s.age >= s.life) {
        this.drop(key);
        continue;
      }
      const fade = Math.min(1, s.age * 4, (s.life - s.age) * 1.6);
      s.beam.scale.set(size * 0.55, size * (s.label ? 26 : 12), size * 0.55);
      s.beam.material.uniforms.uAlpha!.value = fade * 0.5;
      s.rings.forEach((ring, i) => {
        const t = (s.age * 0.75 + i * 0.5) % 1;
        ring.scale.setScalar(size * (0.8 + t * 2.4));
        ring.material.opacity = fade * (1 - t);
      });
      const hop = Math.abs(Math.sin(s.age * 4.2 + s.from));
      s.arrow.position.y = s.tall + size * (0.5 + hop * 0.9);
      s.arrow.scale.setScalar(size * 0.8 * Math.min(1, fade));
      s.arrow.rotation.y = s.age * 1.8;
      if (s.label) {
        s.label.position.y = s.tall + size * 3.4;
        s.label.material.opacity = fade;
      }
      if (s.sparks && s.aim) this.burst(s, size);
    }
  }

  /** Four rockets, one every 1.1 s, over and over for the first half. */
  private burst(s: Sign, size: number): void {
    const pos = s.sparks!.geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = pos.array as Float32Array;
    let alive = false;
    for (let b = 0; b < BURSTS; b += 1) {
      const t = s.age - 0.5 - b * 1.1;
      const on = t > 0 && t < 2;
      alive ||= on;
      if (on && s.bangs === b) {
        s.bangs += 1;
        this.bang();
      }
      const cx = Math.sin(b * 2.4 + s.from) * size * 5;
      const cz = Math.cos(b * 2.4 + s.from) * size * 5;
      const cy = s.tall + size * (15 + (b % 2) * 5);
      const open = on ? (1 - Math.exp(-t * 3.4)) * size * 7.5 : 0;
      const sink = on ? t * t * size * 1.5 : 1e6;
      for (let i = b * SPARKS; i < (b + 1) * SPARKS; i += 1) {
        array[i * 3] = cx + s.aim![i * 3]! * open;
        array[i * 3 + 1] = cy + s.aim![i * 3 + 1]! * open - sink;
        array[i * 3 + 2] = cz + s.aim![i * 3 + 2]! * open;
      }
    }
    s.sparks!.visible = alive;
    if (alive) pos.needsUpdate = true;
    const last = (s.age - 0.5) % 1.1;
    s.sparks!.material.size = 7 * (1 - Math.min(0.55, Math.max(0, last - 0.4)));
  }
}

function nameSign(name: string, color: number): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const g = canvas.getContext("2d")!;
  g.font = '700 50px "CL Text", "Barlow Semi Condensed", sans-serif';
  const text = name.length > 16 ? `${name.slice(0, 15)}…` : name;
  const w = Math.min(500, g.measureText(text).width + 64);
  g.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
  g.beginPath();
  g.roundRect(256 - w / 2, 20, w, 88, 26);
  g.fill();
  g.fillStyle = "#faf3e4";
  g.beginPath();
  g.roundRect(256 - w / 2 + 6, 26, w - 12, 72, 21);
  g.fill();
  g.fillStyle = "#3c313b";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 256, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
  sprite.scale.set(0.24, 0.06, 1);
  sprite.renderOrder = 31;
  return sprite;
}
