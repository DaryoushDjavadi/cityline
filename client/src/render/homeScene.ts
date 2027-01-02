/** Inside the own home: rooms, garage and the garden with its pool. Floor plan and furniture come from shared/home.ts. */
import * as THREE from "three";
import { HomeParty, PARTY_LIGHTS } from "./homeParty.ts";
import {
  FIXED, HANG, HOME_WALLS, paintOf, POOL, ROOMS, WALL_H, wallsOf, WALL_T, homeKind, homeProblem, hasUpper, isOpen, isUp, pieceBox, roomAt, STAIRS, UP, type Home, type HomePiece, type RoomId,
} from "../../../shared/src/index.ts";
import { styleCanvas, BOARD_STYLES } from "../walk/boardStyles.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { homeModel, shade } from "./homeModels.ts";
import { GAME_NAMES, NO_HONOURS, plateAt, plateOf, type Cup, type Honours } from "./trophies.ts";
import { LandCraft } from "./landCraft.ts";
import { buildPitbikeGroup } from "./pitbikeModel.ts";
import { HUE, Yard, spread, type P3 } from "./shipyard.ts";

export type { Cup };

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const H = Math.PI / 2;
/** From outside each house keeps its own colours: walls and three tones of the roof. */
const LOOKS = [[0xfaf0dd, HUE.brick, 0xcf4128, 0xe0553a], [0xa9dcd3, 0xf5b83a, 0xeaa92c, 0xf8c65a], [0x9a6a42, 0x5b4c58, 0x4d4550, 0x6a5a66], [0xcf6a4a, 0x2f9c9c, 0x288888, 0x3fabaa], [0xf6dfb0, 0xb8452f, 0xab3f2b, 0xc4553d]] as const;
/** Front door and garage door of each house, as they look from the street (ownHomeModels.ts). */
const DOORS = [[HUE.teal, HUE.white], [HUE.brick, HUE.white], [0x5c9a42, 0x6a4532], [HUE.teal, 0xf5b83a], [HUE.teal, HUE.white]] as const;
/** Houses of boards: lines all along the outside. */
const BOARDS: Partial<Record<number, number>> = { 1: 0x8cc7bd, 2: 0x6e4527 };
import { LIFT, STEPS, WELL, stepHeight, stepTurn } from "../walk/homeStairs.ts";
/** A floor or ceiling without the place where the stairs go through. */
function around([x0, x1, z0, z1]: readonly [number, number, number, number], off = 0): (readonly [number, number, number, number])[] {
  const [a, b, c, d] = [STAIRS[0]!.x - WELL + off, STAIRS[0]!.x + WELL + off, STAIRS[0]!.z - WELL, STAIRS[0]!.z + WELL];
  return [[x0, a, z0, z1], [b, x1, z0, z1], [a, b, z0, c], [a, b, d, z1]];
}
const OAK = 0xd7a366;

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** One tile is two world units wide. */
function floorTexture(kind: number, tint?: number): THREE.CanvasTexture {
  const tex = canvas(256, 256, (c) => {
    const rand = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(kind * 91 + 7);
    if (kind < 2) {
      const [h, s, l] = kind ? [17, 38, 31] : [31, 58, 62];
      for (let row = 0; row < 8; row += 1) {
        for (let x = -((row * 97) % 128); x < 256; x += 128) {
          c.fillStyle = `hsl(${h + rand() * 4} ${s}% ${l + (rand() - 0.5) * 9}%)`;
          c.fillRect(x, row * 32, 127, 31);
          c.strokeStyle = `hsl(${h} ${s}% ${l - 8}% / 0.35)`;
          for (let g = 0; g < 3; g += 1) { const y = row * 32 + 5 + rand() * 20; c.beginPath(); c.moveTo(x + 4, y); c.bezierCurveTo(x + 40, y + rand() * 6 - 3, x + 80, y + rand() * 6 - 3, x + 122, y); c.stroke(); }
        }
      }
    } else if (kind === 2) {
      c.fillStyle = "#cdb89b";
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) { c.fillStyle = (i + j) % 2 ? "#f4ead8" : `hsl(12 48% ${52 + rand() * 5}%)`; c.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61); }
    } else {
      c.fillStyle = "#d9c3a4";
      c.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 9000; i += 1) { c.fillStyle = `hsl(32 38% ${68 + rand() * 18}%)`; c.fillRect(rand() * 256, rand() * 256, 2, 3); }
    }
    if (tint === undefined) return;
    // The pattern stays, light and dark around the chosen colour
    const all = c.getImageData(0, 0, 256, 256);
    const d = all.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11;
    const mean = sum / (d.length / 4);
    for (let i = 0; i < d.length; i += 4) {
      const more = (d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11) / mean;
      d[i] = (tint >> 16) * more; d[i + 1] = ((tint >> 8) & 255) * more; d[i + 2] = (tint & 255) * more;
    }
    c.putImageData(all, 0, 0);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** One metre and a bit of wall, nearly white: the colour comes from the wall itself. */
function paperTexture(kind: number): THREE.CanvasTexture {
  const tex = canvas(256, 256, (c) => {
    const fill = (style: string, x: number, y: number, w: number, h: number): void => { c.fillStyle = style; c.fillRect(x, y, w, h); };
    const dot = (style: string, x: number, y: number, r: number): void => { c.fillStyle = style; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    fill("#fff", 0, 0, 256, 256);
    if (kind === 1) for (let i = 0; i < 4; i += 1) { fill("#dcd6d2", i * 64, 0, 32, 256); fill("#c6beba", i * 64 + 14, 0, 4, 256); }
    else if (kind === 2) for (const [x, y] of [[64, 64], [192, 192]] as const) {
      c.strokeStyle = "#b4b8a4";
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(x, y + 12); c.quadraticCurveTo(x + 6, y + 36, x - 4, y + 58); c.stroke();
      c.fillStyle = "#b4b8a4";
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + 2 + s * 13, y + 38 - s * 5, 13, 5.5, s * -0.6, 0, 7); c.fill(); }
      for (let a = 0; a < 5; a += 1) dot("#cdbab8", x + Math.sin(a * 1.2566) * 15, y - Math.cos(a * 1.2566) * 15, 11.5);
      dot("#a89478", x, y, 8);
      dot("#ded8d2", x + 64, y - 64 + (y > 128 ? 0 : 128), 5);
    } else if (kind === 3) for (let i = 0; i < 4; i += 1) { c.globalAlpha = 0.5; fill("#c2b9b4", i * 64, 0, 32, 256); fill("#c2b9b4", 0, i * 64, 256, 32); c.globalAlpha = 1; }
    else if (kind === 4) for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) dot("#c8bfba", i * 64 + (j % 2 ? 48 : 16), j * 64 + 32, 9);
    else if (kind === 5) for (let i = 0; i < 4; i += 1) {
      fill(["#f4efea", "#e9e2db", "#fbf8f5", "#eee7e0"][i]!, i * 64, 0, 64, 256);
      fill("#a89e96", i * 64, 0, 4, 256);
      c.strokeStyle = "#d3c9c0";
      c.lineWidth = 2;
      // The grain closes at the top and bottom edge
      for (const x of [20, 34, 50]) { c.beginPath(); c.moveTo(i * 64 + x, 0); c.bezierCurveTo(i * 64 + x + 5, 80, i * 64 + x - 6, 170, i * 64 + x, 256); c.stroke(); }
    } else if (kind === 6) {
      fill("#c9c1ba", 0, 0, 256, 256);
      for (let row = 0; row < 8; row += 1) for (let i = 0; i < 4; i += 1) for (const wrap of [0, 256]) fill(["#fff", "#efe8e2", "#f8f3ef", "#e6ddd6"][(i * 3 + row) % 4]!, i * 64 + (row % 2 ? 32 : 0) + 2 - wrap, row * 32 + 2, 60, 28);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
/** Metres of wall one picture covers. */
const PAPER = 1.24;

const deckTexture = (): THREE.CanvasTexture => {
  const tex = canvas(256, 256, (c) => {
    for (let i = 0; i < 8; i += 1) { c.fillStyle = `hsl(${25 + (i % 3)} 42% ${55 + ((i * 5) % 4) * 2.4}%)`; c.fillRect(0, i * 32, 256, 30); c.fillStyle = "#6d4a36"; c.fillRect(0, i * 32 + 30, 256, 2); c.fillStyle = "rgba(70,45,35,0.5)"; for (const x of [8, 248]) c.fillRect(x, i * 32 + 13, 3, 3); }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
};

/** Flat piece of ground whose picture runs on from room to room. */
const PAINT = new THREE.Color();

function ground(x0: number, z0: number, x1: number, z1: number, y: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([x0 / 2, z1 / 2, x1 / 2, z1 / 2, x1 / 2, z0 / 2, x0 / 2, z0 / 2], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

interface Standing {
  piece: HomePiece;
  key: string;
  group: THREE.Group;
  glow: THREE.Mesh | null;
  glowMat: THREE.MeshBasicMaterial | null;
  move: { mesh: THREE.Mesh; how: string; at: P3 } | null;
  on: boolean;
  kick: number;
}

const LAMP = 0xffc98a;

/** The horizon of the town stands a little higher, so it looks over the hedge. */
const LOOK_LIFT = 0.0;

export class HomeScene {
  readonly party = new HomeParty();
  private readonly balls = new Map<string, THREE.Group>();
  /** The camera is in a room and not in the garden or on the balcony. */
  indoors = true;
  private dancing: { bpm: number } | null = null;
  readonly scene = new THREE.Scene();
  /** Somebody else holds the camera. */
  riding = false;
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.08, 260);
  readonly people = new THREE.Group();
  /** From above, walls cut low. */
  editing = false;
  /** Ground floor with the garden, and what lies upstairs. The floor of the eyes stands at 0, the other one is moved below or above it. */
  private readonly low = new THREE.Group();
  /** Who never leaves the ground floor. */
  readonly below = new THREE.Group();
  private readonly high = new THREE.Group();
  private upstairs = false;
  /** What stands beyond the hedge while the real town is not to be seen: lawn, hills, neighbours. */
  private readonly beyond = new THREE.Group();
  private town: THREE.CanvasTexture | null = null;
  private readonly wallsGroup = new THREE.Group();
  private readonly highWalls = new THREE.Group();
  private readonly highRoof = new THREE.Group();
  private readonly highFurniture = new THREE.Group();
  private readonly roof = new THREE.Group();
  private readonly furniture = new THREE.Group();
  private readonly decor = new THREE.Group();
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  private readonly glass = new THREE.MeshStandardMaterial({ color: 0xbfe3e6, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  private readonly paperMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  private paperKind = 0;
  private readonly floorMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  private readonly hemi = new THREE.HemisphereLight(0xfff3e2, 0xf2d9b6, 1.6);
  private readonly sun = new THREE.DirectionalLight(0xffdcae, 3);
  private readonly lamps: THREE.PointLight[] = [];
  private readonly bulbs = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
  private readonly sky: THREE.ShaderMaterial;
  private readonly dome: THREE.Mesh;
  private readonly water: THREE.ShaderMaterial;
  private readonly standing = new Map<HomePiece, Standing>();
  private readonly mark: THREE.LineSegments;
  private readonly crafts: LandCraft[] = [];
  private houseKey = "";
  private floorKind = "";
  private night = -1;
  private time = 0;
  private light = 1;
  private readonly want = { eye: new THREE.Vector3(0, 1.7, 8), yaw: 0, pitch: 0 };
  readonly orbit = { x: -2, z: 1, far: 17, turn: 0, tilt: 0.98 };
  private readonly eased = { x: -2, z: 1, far: 17, turn: 0, tilt: 0.98 };
  private readonly ray = new THREE.Raycaster();
  private readonly spot = new THREE.Vector3();
  private readonly box = new THREE.Box3();
  private readonly flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(private readonly renderer: THREE.WebGLRenderer, low: boolean, avatar: AvatarConfig) {
    this.low.add(this.wallsGroup, this.roof, this.furniture, this.decor);
    this.high.add(this.highWalls, this.highRoof, this.highFurniture);
    this.high.position.set(-UP, LIFT, 0);
    this.low.add(this.party.group, this.below);
    this.scene.add(this.people, this.low, this.high, this.hemi, this.sun, this.sun.target);
    this.sun.position.set(-13, 21, -24);
    this.sun.target.position.set(-1, 0, -5);
    this.sun.castShadow = !low;
    const cam = this.sun.shadow.camera;
    Object.assign(cam, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 62 });
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    for (const far of [12, 9, 8, 12, 13]) {
      const lamp = new THREE.PointLight(LAMP, 0, far, 1.5);
      this.lamps.push(lamp);
      this.scene.add(lamp);
    }
    this.sky = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uTown: { value: null }, uSeen: { value: 0 }, uTurn: { value: 0 } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: `varying vec3 vDir; uniform float uNight, uTime, uSeen, uTurn; uniform sampler2D uTown;
        // Four pictures of the town side by side; above them its sky goes on in one colour
        vec3 town(vec3 d){
          float s = sin(uTurn), c = cos(uTurn);
          vec2 h = vec2(d.x * c + d.z * s, d.z * c - d.x * s);
          bool wide = abs(h.x) > abs(h.y);
          float k = wide ? (h.x > 0.0 ? 1.0 : 3.0) : (h.y > 0.0 ? 0.0 : 2.0);
          float m = max(abs(h.x), abs(h.y));
          float u = (k < 0.5 ? -h.x : k < 1.5 ? h.y : k < 2.5 ? h.x : -h.y) / m;
          float v = (d.y - ${LOOK_LIFT.toFixed(3)}) / m;
          vec3 top = vec3(0.0);
          for (int i = 0; i < 4; i++) top += texture2D(uTown, vec2((float(i) + 0.5) / 4.0, 0.985)).rgb * 0.25;
          vec3 near = texture2D(uTown, vec2((k + clamp(u * 0.5 + 0.5, 0.001, 0.999)) / 4.0, clamp(v * 0.5 + 0.5, 0.002, 0.998))).rgb;
          return mix(near, top, smoothstep(0.45, 0.95, v));
        }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 day = mix(vec3(0.99, 0.87, 0.70), vec3(0.36, 0.67, 0.80), smoothstep(0.0, 0.42, h));
          vec3 dark = mix(vec3(0.33, 0.24, 0.40), vec3(0.055, 0.075, 0.19), smoothstep(0.0, 0.4, h));
          vec3 c = mix(day, dark, uNight);
          vec2 q = vDir.xz / (h + 0.16) * 1.5 + uTime * 0.006;
          float cloud = smoothstep(0.52, 0.8, noise(q) * 0.6 + noise(q * 2.3) * 0.28 + noise(q * 5.1) * 0.12) * smoothstep(0.02, 0.2, h);
          c = mix(c, mix(vec3(1.0, 0.96, 0.89), vec3(0.22, 0.2, 0.33), uNight), cloud * 0.8);
          vec2 g = vec2(atan(vDir.x, vDir.z) * 60.0, vDir.y * 90.0);
          float star = step(0.988, hash(floor(g))) * smoothstep(0.35, 0.05, length(fract(g) - 0.5)) * uNight * (1.0 - cloud);
          c += star * vec3(1.0, 0.94, 0.8);
          if (uSeen > 0.001) c = mix(c, town(normalize(vDir)), uSeen);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.sky);
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.water = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: "varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec3 vPos; uniform float uTime, uNight;
        void main(){
          vec2 p = vPos.xz * 1.5; float t = uTime * 0.8;
          for (int i = 0; i < 3; i++) p += vec2(sin(p.y * 1.4 + t), cos(p.x * 1.3 - t * 0.9)) * 0.55;
          float line = pow(1.0 - abs(sin(p.x) * cos(p.y)), 7.0);
          vec3 to = normalize(cameraPosition - vPos);
          float rim = pow(1.0 - clamp(to.y, 0.0, 1.0), 3.0);
          vec3 c = mix(vec3(0.16, 0.66, 0.70), vec3(0.06, 0.42, 0.55), uNight);
          c += line * mix(0.34, 0.24, uNight) * vec3(0.85, 1.0, 0.95);
          c = mix(c, mix(vec3(0.80, 0.90, 0.90), vec3(0.20, 0.20, 0.36), uNight), rim * 0.7);
          gl_FragColor = vec4(c, 0.62 + rim * 0.3 + line * 0.1);
          #include <colorspace_fragment>
        }`,
    });
    this.hangLamps();
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.mark = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xf5b83a, depthTest: false, transparent: true, toneMapped: false }));
    this.mark.renderOrder = 9;
    this.mark.visible = false;
    this.scene.add(dome, this.mark);
    this.buildGarden();
    this.buildGarage(avatar);
  }

  private hangLamps(): void {
    const spots = this.upstairs ? [[-5, 2.05, -0.5], [-5.5, 2.05, 6.5], [0.5, 2.05, 6], [0.8, 2.05, -0.5], [-3, 2.4, -5.4]] : [[-3.5, 2.05, 0], [-5.5, 2.05, 7], [0.5, 2.05, 7], [7.5, 2.1, 5], [-3, 2.4, -6.2]];
    this.lamps.forEach((lamp, i) => lamp.position.set(spots[i]![0]! + (this.upstairs ? UP : 0), spots[i]![1]!, spots[i]![2]!));
  }
  /** Where a place of the plan is in the picture, seen from the floor of the eyes. */
  shown(x: number, y: number): [number, number] {
    return isUp(x) === this.upstairs ? [x, y] : this.upstairs ? [x + UP, y - LIFT] : [x - UP, y + LIFT];
  }
  /** Which floor the eyes are on. */
  private stand(up: boolean): void {
    if (up === this.upstairs) return;
    this.upstairs = up;
    this.low.position.set(up ? UP : 0, up ? -LIFT : 0, 0);
    this.high.position.set(up ? 0 : -UP, up ? 0 : LIFT, 0);
    const shift = up ? UP : 0;
    this.sun.position.x = -13 + shift;
    this.sun.target.position.x = -1 + shift;
    this.hangLamps();
    this.cut();
  }
  /** From above only the floor in hand is open, without a roof and with low walls. */
  private cut(): void {
    const { editing, upstairs } = this;
    this.roof.visible = !editing || upstairs;
    if (this.garageLights) this.garageLights.visible = this.roof.visible;
    this.highRoof.visible = !editing;
    this.high.visible = this.tall && (!editing || upstairs);
    this.wallsGroup.scale.y = editing && !upstairs ? 0.3 : 1;
    this.highWalls.scale.y = editing ? 0.3 : 1;
    this.shadows();
  }
  private tall = false;
  /** The town around the house, four pictures in a row. `turn`: where the front door looks. */
  outside(picture: HTMLCanvasElement, turn: number): void {
    if (!this.town) {
      this.town = new THREE.CanvasTexture(picture);
      this.town.colorSpace = THREE.SRGBColorSpace;
      this.town.generateMipmaps = false;
      this.town.minFilter = THREE.LinearFilter;
      this.sky.uniforms.uTown!.value = this.town;
    }
    this.town.needsUpdate = true;
    this.sky.uniforms.uTurn!.value = turn;
  }

  // ------------------------------------------------------------ building

  private mesh(yard: Yard | THREE.BufferGeometry, into: THREE.Object3D, shadow = true): THREE.Mesh {
    const mesh = new THREE.Mesh(yard instanceof THREE.BufferGeometry ? yard : yard.done(), this.solid);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    into.add(mesh);
    return mesh;
  }

  /** Walls, floors and ceiling in the colours of the home. */
  private buildHouse(home: Home): void {
    const annex = home.annex ?? 0;
    const paper = home.paper ?? 0;
    const key = `${home.wall}|${home.kind}|${annex}|${paper > 0}`;
    if (this.paperKind !== paper) {
      this.paperKind = paper;
      this.paperMat.map?.dispose();
      this.paperMat.map = paper ? paperTexture(paper) : null;
      this.paperMat.needsUpdate = true;
    }
    this.doUpGarage(home.garage ?? 0);
    const floor = `${home.floor}|${home.tint}`;
    if (this.floorKind !== floor) {
      this.floorKind = floor;
      this.floorMat.map?.dispose();
      this.floorMat.map = floorTexture(home.floor, home.tint);
      this.floorMat.needsUpdate = true;
    }
    if (key === this.houseKey) return;
    this.houseKey = key;
    for (const group of [this.wallsGroup, this.roof, this.highWalls, this.highRoof]) for (const child of [...group.children]) {
      group.remove(child);
      if ((child as THREE.Mesh).isMesh) (child as THREE.Mesh).geometry.dispose();
    }
    const [outside, ...tiles] = LOOKS[home.kind] ?? LOOKS[0];
    const paint = paintOf(home.wall, HOME_WALLS);
    const colour = (x: number, z: number): number => {
      const room = roomAt(x, z);
      return !room || isOpen(room) || (room.id === "annex" && annex < 1) || (room.id === "den" && annex < 2) ? outside : room.id === "garage" ? 0xe2d6c4 : room.id === "bed" || room.id === "guest" ? shade(paint, 0.97) : paint;
    };
    this.tall = hasUpper(home);
    const walls = wallsOf(annex);
    const doors = DOORS[home.kind] ?? DOORS[0];
    this.buildWalls(walls.filter((wall) => !isUp(wall.axis === "z" ? wall.at : wall.from)), this.wallsGroup, colour, outside, doors, BOARDS[home.kind]);
    if (this.tall) this.buildWalls(walls.filter((wall) => isUp(wall.axis === "z" ? wall.at : wall.from)), this.highWalls, colour, outside, doors);
    this.buildRoof(tiles, outside);
    if (annex) this.coverAnnex(annex, tiles, outside);
    if (this.tall) this.buildUpper();
    this.cut();
  }

  private buildWalls(walls: ReturnType<typeof wallsOf>, into: THREE.Group, colour: (x: number, z: number) => number, outside: number, [front, garage]: readonly [number, number], lines?: number): void {
    const y = new Yard();
    const trim = new Yard();
    const panes: THREE.BufferGeometry[] = [];
    const paper: { at: number[]; to: number[]; uv: number[]; colour: number[] } = { at: [], to: [], uv: [], colour: [] };
    const T = WALL_T / 2;
    for (const wall of walls) {
      const put = (from: number, to: number, low: number, high: number): void => {
        if (to - from < 0.01 || high - low < 0.01) return;
        // Another colour begins where the room behind it changes
        const cuts = [from, ...ROOMS.flatMap((room) => (wall.axis === "x" ? [room.x0, room.x1] : [room.z0, room.z1])).filter((v) => v > from + 0.2 && v < to - 0.2), to].sort((a, b) => a - b);
        for (let i = 0; i < cuts.length - 1; i += 1) {
          const [a, b] = [cuts[i]!, cuts[i + 1]!];
          if (b - a < 0.01) continue;
          const mid = (a + b) / 2;
          for (const side of [-1, 1]) {
            const [px, pz] = wall.axis === "x" ? [mid, wall.at + side * 0.5] : [wall.at + side * 0.5, mid];
            const color = colour(px, pz);
            const at: [number, number, number] = wall.axis === "x" ? [mid, (low + high) / 2, wall.at + (side * T) / 2] : [wall.at + (side * T) / 2, (low + high) / 2, mid];
            const long = b - a + 0.004 + (a === wall.from ? T : 0) + (b === wall.to ? T : 0);
            const shift = ((b === wall.to ? T : 0) - (a === wall.from ? T : 0)) / 2;
            if (wall.axis === "x") at[0] += shift; else at[2] += shift;
            y.box(at, wall.axis === "x" ? [long, high - low, T] : [T, high - low, long], color);
            const inside = color !== outside;
            if (inside && this.paperKind && roomAt(px, pz)?.id !== "garage") {
              const out = wall.at + side * (T + 0.004);
              // Seen from the room the pattern runs from left to right
              const [l, r] = (wall.axis === "x") === side > 0 ? [a - 0.003, b + 0.003] : [b + 0.003, a - 0.003];
              for (const [v, h] of [[l, low], [r, low], [r, high], [l, low], [r, high], [l, high]] as const) {
                paper.at.push(...(wall.axis === "x" ? [v, h, out] : [out, h, v]));
                paper.to.push(...(wall.axis === "x" ? [0, 0, side] : [side, 0, 0]));
                paper.uv.push((l < r ? v : -v) / PAPER, h / PAPER);
                PAINT.setHex(color).toArray(paper.colour, paper.colour.length);
              }
            }
            if (!inside && lines !== undefined) for (let h = 0.55; h < WALL_H; h += 0.42) {
              if (h < low || h > high) continue;
              const out = wall.at + side * (T + 0.006);
              trim.box(wall.axis === "x" ? [mid, h, out] : [out, h, mid], wall.axis === "x" ? [b - a, 0.035, 0.014] : [0.014, 0.035, b - a], lines);
            }
            if (low === 0) {
              const out = side * (T + 0.012);
              const size: P3 = wall.axis === "x" ? [b - a, inside ? 0.11 : 0.34, 0.024] : [0.024, inside ? 0.11 : 0.34, b - a];
              trim.box(wall.axis === "x" ? [mid, size[1] / 2, wall.at + out] : [wall.at + out, size[1] / 2, mid], size, inside ? HUE.white : HUE.brick);
            }
          }
        }
      };
      let from = wall.from;
      for (const gap of wall.gaps) {
        put(from, gap.from, 0, WALL_H);
        if (gap.low > 0.2) put(gap.from, gap.to, 0, gap.low);
        put(gap.from, gap.to, gap.high, WALL_H);
        from = gap.to;
        const mid = (gap.from + gap.to) / 2;
        const long = gap.to - gap.from;
        const beam = (along: number, h: number, l: number, tall: number, deep = WALL_T + 0.05, color: number = HUE.white): void => void trim.box(wall.axis === "x" ? [along, h, wall.at] : [wall.at, h, along], wall.axis === "x" ? [l, tall, deep] : [deep, tall, l], color);
        beam(gap.from + 0.03, (gap.low + gap.high) / 2, 0.06, gap.high - gap.low);
        beam(gap.to - 0.03, (gap.low + gap.high) / 2, 0.06, gap.high - gap.low);
        beam(mid, gap.high - 0.03, long, 0.06);
        if (gap.kind === "glass") {
          beam(mid, gap.low + 0.02, long, 0.05, WALL_T + 0.14);
          const parts = Math.max(1, Math.round(long / 1.3));
          for (let i = 1; i < parts; i += 1) beam(gap.from + (long * i) / parts, (gap.low + gap.high) / 2, 0.05, gap.high - gap.low, 0.07);
          const pane = new THREE.PlaneGeometry(long, gap.high - gap.low);
          if (wall.axis === "z") pane.rotateY(H);
          pane.translate(...(wall.axis === "x" ? [mid, (gap.low + gap.high) / 2, wall.at] : [wall.at, (gap.low + gap.high) / 2, mid]) as P3);
          panes.push(pane);
        } else if (gap.kind === "gate") {
          const color = long > 3 ? garage : front;
          beam(mid, gap.high / 2, long - 0.1, gap.high - 0.06, 0.07, color);
          if (long > 3) for (const h of spread(0.32, gap.high - 0.35, 5)) beam(mid, h, long - 0.3, 0.03, 0.09, shade(color, 0.75));
          else {
            beam(mid, 1.6, 0.5, 0.6, 0.085, 0x9fd4dc);
            beam(gap.to - 0.2, 1.02, 0.05, 0.16, 0.16, HUE.yellow);
          }
        }
      }
      put(from, wall.to, 0, WALL_H);
    }
    this.mesh(y, into);
    this.mesh(trim, into);
    if (paper.at.length) {
      const sheet = new THREE.BufferGeometry();
      for (const [name, values, size] of [["position", paper.at, 3], ["normal", paper.to, 3], ["uv", paper.uv, 2], ["color", paper.colour, 3]] as const) sheet.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
      const mesh = new THREE.Mesh(sheet, this.paperMat);
      mesh.receiveShadow = true;
      into.add(mesh);
    }
    for (const pane of panes) {
      const mesh = new THREE.Mesh(pane, this.glass);
      mesh.renderOrder = 3;
      into.add(mesh);
    }
  }

  /** Ceiling, flat eaves and the tiled roof over the rooms. */
  private buildRoof(tiles: readonly number[], outside: number): void {
    const flat = new Yard();
    const top = this.tall ? new Yard() : flat;
    const off = this.tall ? UP : 0;
    if (this.tall) top.box([off - 3, WALL_H + 0.1, 3], [13.2, 0.2, 15.2], HUE.white).box([off - 3, WALL_H + 0.26, 3], [13.3, 0.12, 15.3], HUE.woodDark);
    const slab = (size: readonly [number, number, number, number], y: number, h: number, colour: number): void => {
      for (const [xa, xb, za, zb] of this.tall ? around(size) : [size]) flat.box([(xa + xb) / 2, y, (za + zb) / 2], [xb - xa, h, zb - za], colour);
    };
    slab([-9.6, 3.6, -4.6, 10.6], WALL_H + 0.1, 0.2, HUE.white);
    slab([-9.65, 3.65, -4.65, 10.65], WALL_H + 0.26, 0.12, HUE.woodDark);
    flat.box([7.8, WALL_H + 0.1, 4.5], [8.9, 0.2, 11.8], HUE.white);
    flat.box([7.8, WALL_H + 0.26, 4.5], [9, 0.12, 11.9], HUE.woodDark);
    const [x0, x1, z0, z1, eave, ridge] = [off - 9.8, off + 3.8, -4.8, 10.8, WALL_H + 0.32, WALL_H + 2.9];
    const ROWS = 14;
    for (const s of [-1, 1]) for (let r = 0; r < ROWS; r += 1) {
      const p = (k: number, lift: number): [number, number] => [3 + s * (z1 - 3) * (1 - k / ROWS), eave + ((ridge - eave) * k) / ROWS + lift];
      const [za, ya] = p(r, 0.07);
      const [zb, yb] = p(r + 1, 0);
      const c = tiles[r % 3]!;
      const [a, b, d, e]: P3[] = [[x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb]];
      if (s > 0) top.quad(a, b, d, e, c).quad([x0, ya - 0.07, za], [x1, ya - 0.07, za], b, a, shade(c, 0.7));
      else top.quad(b, a, e, d, c).quad([x1, ya - 0.07, za], [x0, ya - 0.07, za], a, b, shade(c, 0.7));
    }
    for (const [x, west] of [[off - 9.12, true], [off + 3.12, false]] as const) top.tri([x, eave, west ? z0 + 0.7 : z1 - 0.7], [x, eave, west ? z1 - 0.7 : z0 + 0.7], [x, ridge - 0.25, 3], outside);
    top.box([off - 3, ridge + 0.03, 3], [13.7, 0.12, 0.3], shade(tiles[0]!, 0.8)).box([off - 6.5, ridge - 0.3, 5.2], [0.9, 2, 0.9], HUE.cream).box([off - 6.5, ridge + 0.75, 5.2], [1.05, 0.14, 1.05], HUE.brick);
    this.mesh(flat, this.roof);
    if (this.tall) this.mesh(top, this.highRoof);
    // Round lamps under the ceiling
    const lights = new Yard();
    for (const [x, z] of [[-6, 0], [-1, 0], [-5.5, 7], [0.5, 7], [5.6, 4.5], [9.4, 4.5]] as const) lights.cyl([x, WALL_H - 0.03, z], 0.24, 0.06, HUE.white, undefined, 20);
    this.roof.add(new THREE.Mesh(lights.done(), this.bulbs));
    if (!this.tall) return;
    const more = new Yard();
    for (const [x, z] of [[-6, -0.5], [-0.5, -0.5], [-5.5, 6.5], [0.5, 6]] as const) more.cyl([UP + x, WALL_H - 0.03, z], 0.24, 0.06, HUE.white, undefined, 20);
    this.highRoof.add(new THREE.Mesh(more.done(), this.bulbs));
  }

  /** Floor, ceiling and a roof of its own, lower than the one of the house. */
  private coverAnnex(size: number, tiles: readonly number[], outside: number): void {
    const [x0, x1, z0, z1] = [-15, -9, -4, size > 1 ? 10 : 4];
    const floor = new THREE.Mesh(ground(x0, z0, x1, z1, 0.002), this.floorMat);
    floor.receiveShadow = true;
    this.wallsGroup.add(floor);
    const y = new Yard();
    const [mx, mz, d] = [(x0 + x1) / 2, (z0 + z1) / 2, z1 - z0];
    y.box([mx - 0.1, WALL_H + 0.1, mz], [5.9, 0.2, d + 0.9], HUE.white);
    // One slope down from the house
    const [low, high, left, right] = [WALL_H + 0.24, WALL_H + 1.15, x0 - 0.45, x1 - 0.66];
    const rows = 7;
    for (let r = 0; r < rows; r += 1) {
      const at = (k: number): [number, number] => [left + ((right - left) * k) / rows, low + ((high - low) * k) / rows];
      const [[xa, ya], [xb, yb]] = [at(r), at(r + 1)];
      const c = tiles[r % 3]!;
      const [a, b] = [z0 - 0.45, z1 + 0.45];
      y.quad([xa, ya + 0.07, b], [xb, yb, b], [xb, yb, a], [xa, ya + 0.07, a], c).quad([xa, ya, a], [xa, ya, b], [xa, ya + 0.07, b], [xa, ya + 0.07, a], shade(c, 0.7));
    }
    for (const z of [z0 - 0.1, z1 + 0.1]) {
      const [a, b, c]: P3[] = [[left + 0.3, low - 0.04, z], [right, low - 0.04, z], [right, high - 0.05, z]];
      if (z > mz) y.tri(a!, b!, c!, outside); else y.tri(b!, a!, c!, outside);
    }
    this.mesh(y, this.roof);
    const lights = new Yard();
    for (const [x, z] of [[mx, 0], ...(size > 1 ? [[mx, 7]] : [])]) lights.cyl([x!, WALL_H - 0.03, z!], 0.3, 0.06, HUE.white, undefined, 20);
    this.roof.add(new THREE.Mesh(lights.done(), this.bulbs));
  }

  private readonly garageGroup = new THREE.Group();
  /** Under the ceiling, so it goes away together with the roof. */
  private garageLights: THREE.Mesh | null = null;
  private garageStep = -1;
  private garageThings: { car: THREE.Object3D; bike: THREE.Object3D; bmx: THREE.Object3D } | null = null;
  private readonly neon = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  /** Everything here stays on the floor, under the ceiling or where the vehicles stand, so no furniture is ever in the way. */
  private doUpGarage(step: number): void {
    if (step === this.garageStep || !this.garageThings) return;
    this.garageStep = step;
    for (const child of [...this.garageGroup.children]) {
      child.removeFromParent();
      (child as THREE.Mesh).geometry.dispose();
    }
    const { car, bike, bmx } = this.garageThings;
    car.position.y = step > 1 ? 0.62 : 0;
    bike.position.y = bmx.position.y = step > 1 ? 0.34 : 0;
    this.shadows();
    if (step < 1) return;
    const y = new Yard();
    const glow = new Yard();
    // Checked floor, lamps in a honeycomb
    for (let x = 3.12; x < 11.8; x += 0.734) for (let z = -0.88; z < 9.8; z += 0.717) {
      const [i, j] = [Math.round((x - 3.12) / 0.734), Math.round((z + 0.88) / 0.717)];
      const rim = i === 0 || j === 0 || i === 11 || j === 14;
      y.quad([x, 0.004, z + 0.717], [x + 0.734, 0.004, z + 0.717], [x + 0.734, 0.004, z], [x, 0.004, z], rim && step > 2 ? HUE.brick : (i + j) % 2 ? 0x6f6670 : 0xe9e2d6);
    }
    const R = 0.78;
    for (const [q, r] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const) {
      const [cx, cz] = [7.5 + R * 1.5 * q, 5.2 + R * Math.sqrt(3) * (r + q / 2)];
      for (let k = 0; k < 6; k += 1) {
        const [a, b] = [(k * Math.PI) / 3, ((k + 1) * Math.PI) / 3];
        glow.bar([cx + Math.cos(a) * R * 0.95, WALL_H - 0.05, cz + Math.sin(a) * R * 0.95], [cx + Math.cos(b) * R * 0.95, WALL_H - 0.05, cz + Math.sin(b) * R * 0.95], 0.024, 0xfff6e0, 6);
      }
    }
    if (step > 1) {
      // Lift under the car and a stand under each bike
      const [cx, cz] = [car.position.x, car.position.z];
      for (const side of [-1, 1]) {
        y.box([cx + side * 0.62, 0.5, cz], [0.42, 0.1, 4.3], HUE.yellow).box([cx + side * 0.62, 0.03, cz], [0.5, 0.06, 4.4], HUE.plumDark);
        for (const end of [-1, 1]) y.bar([cx + side * 0.62, 0.06, cz + end * 1.5], [cx + side * 0.62, 0.48, cz + end * 0.7], 0.05, HUE.steel, 8).bar([cx + side * 0.62, 0.06, cz + end * 0.7], [cx + side * 0.62, 0.48, cz + end * 1.5], 0.05, HUE.steel, 8);
      }
      for (const thing of [bike, bmx]) {
        const { x, z } = thing.position;
        y.box([x, 0.3, z], [0.34, 0.06, 0.62], thing === bike ? HUE.orange : HUE.teal).box([x, 0.03, z], [0.62, 0.05, 0.8], HUE.plumDark);
        for (const a of [-1, 1]) for (const b of [-1, 1]) y.bar([x + a * 0.27, 0.05, z + b * 0.34], [x + a * 0.14, 0.28, z + b * 0.24], 0.022, HUE.steel, 7);
      }
    }
    if (step > 2) {
      // Racing stripe and a shining flag above the window to the garden
      for (const [i, c] of [HUE.brick, HUE.yellow, HUE.teal].entries()) glow.box([7.5, 2.6 + i * 0.1, -0.86], [3.2, 0.035, 0.03], c);
      for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) for (let j = 0; j < 4; j += 1) if ((i + j) % 2 === 0) glow.box([7.5 + side * (1.72 + i * 0.1), 2.55 + j * 0.1, -0.86], [0.095, 0.095, 0.03], HUE.white);
      for (const x of [3.3, 11.7]) glow.box([x, WALL_H - 0.04, 4.5], [0.05, 0.03, 10.4], 0xff9a6a);
    }
    this.mesh(y, this.garageGroup, step > 1);
    this.garageLights = new THREE.Mesh(glow.done(), this.neon);
    this.garageLights.visible = this.roof.visible;
    this.garageGroup.add(this.garageLights);
  }

  /** Floor, balcony and the winding stairs between the floors. */
  private buildUpper(): void {
    const deck = new Yard();
    for (const [x0, x1, z0, z1] of around([UP - 9, UP + 3, -4, 10], UP)) {
      const floor = new THREE.Mesh(ground(x0, z0, x1, z1, 0.004), this.floorMat);
      floor.receiveShadow = true;
      this.highWalls.add(floor);
    }
    for (let i = 0; i < 8; i += 1) deck.box([UP - 3, -0.05, -6.82 + i * 0.36], [12.3, 0.1, 0.35], i % 2 ? 0xc08a54 : 0xb67f4a);
    deck.box([UP - 3, -0.2, -5.5], [12.4, 0.2, 3.1], HUE.white);
    // Railing with thin bars
    const rail = (a: P3, b: P3): void => {
      const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.16);
      for (let i = 0; i <= n; i += 1) { const [x, z] = [a[0] + ((b[0] - a[0]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n]; deck.bar([x, 0, z], [x, 1, z], i % 8 ? 0.012 : 0.035, i % 8 ? HUE.plumDark : HUE.white, 6); }
      deck.box([(a[0] + b[0]) / 2, 1.03, (a[2] + b[2]) / 2], [Math.abs(b[0] - a[0]) + 0.08, 0.07, Math.abs(b[2] - a[2]) + 0.08], OAK);
    };
    rail([UP - 9.02, 0, -6.92], [UP + 3.02, 0, -6.92]);
    rail([UP - 9.02, 0, -6.92], [UP - 9.02, 0, -4.15]);
    rail([UP + 3.02, 0, -6.92], [UP + 3.02, 0, -4.15]);
    for (const x of [-8.9, 2.9]) deck.cyl([UP + x, -LIFT / 2 - 0.15, -6.85], 0.11, LIFT - 0.3, HUE.white, undefined, 14);
    // Upstairs: the opening for the stairs with a railing, open where one comes up
    const [below, above] = STAIRS;
    const [wx0, wx1, wz0, wz1] = [above!.x - WELL, above!.x + WELL, above!.z - WELL, above!.z + WELL];
    rail([wx0, 0, wz1], [wx0, 0, wz0]);
    rail([wx0, 0, wz0], [above!.x - 0.5, 0, wz0]);
    rail([above!.x + 0.38, 0, wz0], [wx1, 0, wz0]);
    for (const [x, z, w, d] of [[wx0, above!.z, 0.06, WELL * 2], [wx1, above!.z, 0.06, WELL * 2], [above!.x, wz0, WELL * 2, 0.06], [above!.x, wz1, WELL * 2, 0.06]] as const) deck.box([x, -0.18, z], [w, 0.37, d], HUE.white);
    this.mesh(deck, this.highWalls);
    // A post from floor to floor, steps around it and the handrail
    const well = new Yard();
    well.cyl([below!.x, LIFT / 2 + 0.45, below!.z], 0.06, LIFT + 0.9, HUE.white, undefined, 14).ball([below!.x, LIFT + 0.95, below!.z], 0.09, HUE.brick);
    let last: P3 | null = null;
    for (let i = 0; i < STEPS; i += 1) {
      const h = stepHeight(i);
      well.geo(new THREE.BoxGeometry(0.62, 0.06, 0.34).translate(0.4, 0, 0).rotateY(-stepTurn(i)), i % 2 ? OAK : shade(OAK, 0.92), [below!.x, h - 0.03, below!.z]);
      // Free where one steps on and off
      if (i < 2 || h > LIFT - 0.5) continue;
      const a = -stepTurn(i);
      const hand: P3 = [below!.x + Math.cos(a) * 0.7, h + 0.85, below!.z - Math.sin(a) * 0.7];
      well.bar([hand[0], h, hand[2]], hand, 0.014, HUE.plumDark, 6);
      if (last) well.bar(last, hand, 0.028, HUE.brick, 7);
      last = hand;
    }
    this.mesh(well, this.wallsGroup);
  }

  private buildGarden(): void {
    const grass = canvas(256, 256, (c) => {
      c.fillStyle = "#86b356";
      c.fillRect(0, 0, 256, 256);
      const rand = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(77);
      for (let i = 0; i < 2600; i += 1) { c.fillStyle = `hsl(${82 + rand() * 14} 40% ${46 + rand() * 13}% / 0.6)`; c.fillRect(rand() * 256, rand() * 256, 2, 4 + rand() * 4); }
    });
    grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
    const lawn = new THREE.MeshStandardMaterial({ map: grass, roughness: 1 });
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, into: THREE.Object3D = this.low): void => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      into.add(mesh);
    };
    // Around the pool, so nothing covers the hole
    const [px0, px1, pz0, pz1] = [POOL.x0 - 0.45, POOL.x1 + 0.45, POOL.z0 - 0.45, POOL.z1 + 0.45];
    const [gx, gz0, gz1] = [16.4, -26.4, 17];
    for (const [x0, z0, x1, z1] of [[-gx, gz0, gx, pz0], [-gx, pz1, gx, gz1], [-gx, pz0, px0, pz1], [px1, pz0, gx, pz1]] as const) put(ground(x0, z0, x1, z1, -0.03), lawn);
    for (const [x0, z0, x1, z1] of [[-60, -60, 60, gz0], [-60, gz1, 60, 60], [-60, gz0, -gx, gz1], [gx, gz0, 60, gz1]] as const) put(ground(x0, z0, x1, z1, -0.03), lawn, this.beyond);
    this.low.add(this.beyond);
    const deck = new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.85 });
    put(ground(-9.4, -7.6, 3.4, -4, 0), deck);
    put(ground(-9, -4, 3, 10, 0.001), this.floorMat);
    put(ground(3, -1, 12, 10, 0.001), new THREE.MeshStandardMaterial({ color: 0xbcb0a4, roughness: 0.95 }));
    const y = new Yard();
    y.box([-3, -0.07, -7.63], [12.9, 0.12, 0.08], HUE.woodDark).box([3.43, -0.07, -5.8], [0.08, 0.12, 3.6], HUE.woodDark);
    // Stones to the pool and to the back of the garden
    for (const [i, z] of spread(-8.2, -10, 3).entries()) y.cyl([-1.4 + (i % 2) * 0.25, -0.01, z], 0.42, 0.06, 0xdccfb8, undefined, 9);
    for (let i = 0; i < 9; i += 1) y.cyl([3.2 + Math.sin(i * 0.5) * 0.5 + i * 0.35, -0.01, -8.3 - i * 1.25], 0.4, 0.06, i % 2 ? 0xdccfb8 : 0xcfc0a8, undefined, 9);
    // Pool: rim, tiles, steps
    const rim = 0xf3e8d4;
    const { x0, x1, z0, z1, floor } = POOL;
    y.box([(x0 + x1) / 2, 0, z0 - 0.22], [x1 - x0 + 0.9, 0.1, 0.46], rim).box([(x0 + x1) / 2, 0, z1 + 0.22], [x1 - x0 + 0.9, 0.1, 0.46], rim).box([x0 - 0.22, 0, (z0 + z1) / 2], [0.46, 0.1, z1 - z0], rim).box([x1 + 0.22, 0, (z0 + z1) / 2], [0.46, 0.1, z1 - z0], rim);
    const tiles = new Yard();
    const N = 14;
    for (let i = 0; i < N; i += 1) for (let j = 0; j < N * 0.7; j += 1) {
      const [w, d] = [(x1 - x0) / N, (z1 - z0) / (N * 0.7)];
      const [a, b] = [x0 + i * w, z0 + j * d];
      tiles.quad([a, floor, b + d], [a + w, floor, b + d], [a + w, floor, b], [a, floor, b], (i + j) % 2 ? 0x7fd0cf : 0x92dbd6);
    }
    const side = 0x86d3d0;
    tiles.quad([x0, floor, z0], [x1, floor, z0], [x1, 0, z0], [x0, 0, z0], side).quad([x1, floor, z1], [x0, floor, z1], [x0, 0, z1], [x1, 0, z1], side).quad([x0, floor, z1], [x0, floor, z0], [x0, 0, z0], [x0, 0, z1], side).quad([x1, floor, z0], [x1, floor, z1], [x1, 0, z1], [x1, 0, z0], side);
    for (let i = 0; i < 3; i += 1) tiles.box([x1 - 1, (floor - 0.35 * (i + 1)) / 2, z1 - 0.225 - i * 0.45], [2, -0.35 * (i + 1) - floor, 0.45], 0xc6ece6);
    for (const dx of [-1.95, -0.05]) y.bar([x1 + dx, 0, z1 + 0.15], [x1 + dx, 0.75, z1 + 0.1], 0.025, HUE.steel, 7).bar([x1 + dx, 0.75, z1 + 0.1], [x1 + dx, 0.3, z1 - 1], 0.025, HUE.steel, 7).bar([x1 + dx, 0.3, z1 - 1], [x1 + dx, -0.8, z1 - 1.1], 0.025, HUE.steel, 7);
    // Springboard
    y.box([-8.4, 0.22, z0 - 0.75], [0.6, 0.44, 0.5], HUE.cream).box([-8.4, 0.5, z0 - 0.1], [0.5, 0.07, 2.4], HUE.teal).box([-8.4, 0.54, z0 + 0.95], [0.5, 0.01, 0.25], HUE.yellow);
    // Hedge with rounded tops
    const hedge = (x: number, z: number, w: number, d: number): void => {
      const along = Math.max(w, d);
      for (let k = 0; k < along; k += 1.25) {
        const c = [0x4f8a3c, 0x5c9a42, 0x568f3f][Math.floor(k * 7.3) % 3]!;
        const at: P3 = w > d ? [x - w / 2 + k + 0.62, -0.05, z] : [x, -0.05, z - d / 2 + k + 0.62];
        y.block(at, w > d ? [1.32, 1.85 + Math.sin(k * 3.1) * 0.08, d] : [w, 1.85 + Math.sin(k * 3.1) * 0.08, 1.32], c, 0.16, shade(c, 1.18));
      }
    };
    hedge(0, -25.7, 32, 1);
    hedge(-15.7, -7.5, 1, 36);
    hedge(15.7, -7.5, 1, 36);
    // Trees behind it, soft hills far away
    const far = new Yard();
    const rand = ((seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647)(4711);
    for (let i = 0; i < 26; i += 1) {
      const a = -2.5 + (i / 25) * 5 + rand() * 0.1;
      const r = 24 + rand() * 9;
      const [x, z] = [Math.sin(a) * r, -8 - Math.cos(a) * r];
      const s = 1 + rand() * 0.7;
      const c = [0x5c9a42, 0x6fae4c, 0x4c8a4a, 0x8ab652][i % 4]!;
      const y = far;
      y.cyl([x, 1.1 * s, z], 0.22 * s, 2.4 * s, 0x8a5a3a, undefined, 7, 0.14 * s);
      if (i % 5 === 2) for (const k of [0, 1, 2]) y.geo(new THREE.ConeGeometry((1.7 - k * 0.42) * s, 2 * s, 8), shade(0x3f7a52, 1 + k * 0.1), [x, (2.2 + k * 1.15) * s, z]);
      else y.ball([x, 3.4 * s, z], 1.55 * s, c).ball([x + 0.9 * s, 2.9 * s, z + 0.3], 1.05 * s, shade(c, 0.93)).ball([x - 0.8 * s, 3.1 * s, z - 0.3], 1.1 * s, shade(c, 1.07));
    }
    for (const [x, z, r, h, c] of [[-46, -62, 34, 13, 0x7fae72], [8, -90, 44, 19, 0x92b98a], [58, -56, 32, 11, 0x7da870], [-72, -20, 30, 12, 0x8ab27c], [74, -8, 30, 13, 0x8ab27c]] as const) far.geo(new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, H).scale(r, h, r), c, [x, -1, z]);
    // Neighbours
    for (const [x, z, c, roof] of [[-25, -38, 0xf2c46a, HUE.brick], [22, -41, 0x8fc4bb, HUE.orange], [-31, 6, 0xefb795, HUE.brick], [32, -12, 0xf6ebd9, HUE.teal]] as const) {
      const y = far;
      y.box([x, 2, z], [8, 4, 7], c).prism([[z + 4, 4], [z, 6.6], [z - 4, 4]], () => 4.5, roof, x);
      for (const dx of [-2, 2]) y.box([x + dx, 2.2, z + (z < -20 ? 3.52 : 0)], [1.3, 1.4, 0.05], 0x9fd4dc);
    }
    const mat = this.solid;
    for (const yard of [y, tiles, far]) {
      const mesh = new THREE.Mesh(yard.done(), mat);
      mesh.receiveShadow = true;
      mesh.castShadow = yard === y;
      (yard === far ? this.beyond : this.low).add(mesh);
    }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1).rotateX(-H).translate((x0 + x1) / 2, POOL.water, (z0 + z1) / 2), this.water);
    water.renderOrder = 2;
    this.low.add(water);
  }

  private buildGarage(avatar: AvatarConfig): void {
    const centre = (i: number): [number, number] => [(FIXED[i]!.x0 + FIXED[i]!.x1) / 2, (FIXED[i]!.z0 + FIXED[i]!.z1) / 2];
    const [car, bike, bmx, sled] = [centre(0), centre(1), centre(2), centre(3)];
    const stands: Partial<Record<"car" | "bmx", THREE.Object3D>> = {};
    for (const [kind, [x, z], turn] of [["car", car, 0], ["bmx", bmx, -0.3], ["sled", sled, 0]] as const) {
      const craft = new LandCraft(kind, avatar);
      craft.rider.visible = false;
      craft.root.position.set(x, 0, z);
      craft.root.rotation.y = turn;
      this.crafts.push(craft);
      this.low.add(craft.root);
      if (kind !== "sled") stands[kind] = craft.root;
    }
    const pit = buildPitbikeGroup(0xd94b26, { withRider: false }).root;
    pit.position.set(bike[0], 0, bike[1]);
    pit.rotation.y = -0.25;
    this.low.add(pit, this.garageGroup);
    this.garageThings = { car: stands.car!, bmx: stands.bmx!, bike: pit };
    const y = new Yard();
    // Workbench and tools on the wall to the garden
    y.box([4.3, 2.05, -0.86], [1.5, 0.9, 0.04], OAK);
    for (const [i, x] of spread(3.75, 4.85, 5).entries()) y.bar([x, 1.85, -0.82], [x, 2.25, -0.82], 0.02, i % 2 ? HUE.brick : HUE.teal, 6).box([x, 2.3, -0.82], [0.1, 0.08, 0.03], HUE.steel);
    for (const [x, z] of [[11.55, 8.6], [11.55, 9.3]] as const) y.geo(new THREE.TorusGeometry(0.27, 0.1, 8, 16).rotateX(H), HUE.plumDark, [x, 0.1, z]).geo(new THREE.TorusGeometry(0.27, 0.1, 8, 16).rotateX(H), HUE.plumDark, [x, 0.3, z]);
    // Lines around the car
    for (const x of [6.1, 8.9]) y.box([x, 0.006, 5.7], [0.08, 0.008, 5.4], HUE.yellow);
    // Low board for the cups with a plate above
    const shelf = FIXED[4]!;
    const mid = (shelf.z0 + shelf.z1) / 2;
    for (const h of [0.5, 1.05, 1.6]) y.box([-8.66, h, mid], [0.42, 0.05, 2.2], OAK);
    for (const z of [shelf.z0 + 0.03, shelf.z1 - 0.03]) y.box([-8.66, 0.82, z], [0.4, 1.6, 0.05], shade(OAK, 0.82));
    y.box([-8.86, 0.82, mid], [0.02, 1.6, 2.2], shade(OAK, 0.7));
    this.mesh(y, this.low);
  }

  /** Cups for the records of the city and the boards on the wall. */
  private honours: Honours = NO_HONOURS;
  decorate(honours: Honours, home: Home): void {
    this.honours = honours;
    const { cups, game: huntRecords } = honours;
    const { boards } = home;
    this.sync(home);
    for (const child of [...this.decor.children]) {
      this.decor.remove(child);
      child.traverse((node) => {
        const mesh = node as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as (THREE.MeshStandardMaterial & { map: THREE.Texture | null }) | undefined;
        if (mat && mat !== this.solid) { mat.map?.dispose(); mat.dispose(); }
      });
    }
    const y = new Yard();
    const shelf = FIXED[4]!;
    cups.slice(0, 8).forEach((cup, i) => {
      const [x, h, z] = [-8.62, i < 4 ? 1.075 : 0.525, shelf.z0 + 0.32 + (i % 4) * 0.52];
      const c = [0xf2b632, 0xcfd3d4, 0xc98148][cup.place - 1] ?? 0xc98148;
      const s = [1.12, 1, 0.9][cup.place - 1] ?? 0.9;
      y.box([x, h + 0.05, z], [0.15, 0.1, 0.15], HUE.plumDark);
      y.geo(new THREE.LatheGeometry(([[0, 0.1], [0.06, 0.1], [0.022, 0.16], [0.022, 0.21], [0.09, 0.29], [0.1, 0.41], [0.085, 0.41], [0.07, 0.3], [0, 0.26]] as const).map(([r, v]) => new THREE.Vector2(r * s, 0.1 + (v - 0.1) * s)), 14), c, [x, h, z]);
      for (const d of [-1, 1]) y.geo(new THREE.TorusGeometry(0.045 * s, 0.011, 5, 10), c, [x, h + 0.1 + 0.25 * s, z + d * 0.105 * s], [0, H, 0]);
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), new THREE.MeshStandardMaterial({ roughness: 0.8, map: canvas(368, 92, (g) => {
        g.fillStyle = "#f6ebd9"; g.fillRect(0, 0, 368, 92);
        g.fillStyle = "#3f343d"; g.textAlign = "center"; g.textBaseline = "middle";
        const [head, value] = cup.text.split("|");
        g.font = "700 34px sans-serif"; g.fillText(head ?? "", 184, 28, 350);
        g.font = "400 32px sans-serif"; g.fillText(value ?? "", 184, 66, 350);
      }) }));
      label.position.set(-8.44, h - 0.03, z);
      label.rotation.y = H;
      this.decor.add(label);
    });
    if (cups.length === 0) {
      const note = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.36), new THREE.MeshStandardMaterial({ roughness: 0.9, map: canvas(680, 144, (g) => {
        g.fillStyle = "#f6ebd9"; g.fillRect(0, 0, 680, 144); g.fillStyle = "#3f343d"; g.textAlign = "center"; g.font = "700 40px sans-serif";
        g.fillText("Platz für Pokale", 340, 62); g.font = "400 34px sans-serif"; g.fillText("Hol dir einen Rekord der Stadt", 340, 108);
      }) }));
      note.position.set(-8.84, 1.33, (shelf.z0 + shelf.z1) / 2);
      note.rotation.y = H;
      this.decor.add(note);
    }
    // Boards side by side above the bikes
    const shape = new THREE.Shape();
    shape.absarc(0, 0.52, 0.19, 0, Math.PI, false);
    shape.absarc(0, -0.52, 0.19, Math.PI, Math.PI * 2, false);
    boards.slice(0, 12).forEach((index, i) => {
      const art = styleCanvas(index);
      const z = 9.3 - i * 0.62;
      const geo = new THREE.ShapeGeometry(shape, 10);
      const pos = geo.getAttribute("position");
      const uv = new Float32Array(pos.count * 2);
      for (let k = 0; k < pos.count; k += 1) { uv[k * 2] = pos.getX(k) / 0.38 + 0.5; uv[k * 2 + 1] = pos.getY(k) / 1.42 + 0.5; }
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      let map: THREE.Texture | null = null;
      if (art) { map = new THREE.CanvasTexture(art); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      const face = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, color: art ? 0xffffff : BOARD_STYLES[index]?.bike ?? HUE.brick, roughness: 0.45 }));
      face.position.set(11.8, 2.1, z);
      face.rotation.y = -H;
      this.decor.add(face);
      y.geo(new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false, curveSegments: 10 }), 0xcfa06a, [11.84, 2.1, z], [0, -H, 0]);
      for (const h of [1.72, 2.48]) y.box([11.84, h, z], [0.1, 0.03, 0.08], HUE.plumDark);
    });
    // Hunting trophies on the wall above the cup shelf (visible in apartment & mountain hut)
    // Whoever hangs them up by hand does not need the row that comes by itself
    const entries = home.pieces.some((piece) => piece.k === "t_wild") ? [] : Object.entries(huntRecords)
      .filter(([, r]) => r && r.count > 0)
      .sort(([ak, ar], [bk, br]) => (ak === "white_stag" ? -1 : bk === "white_stag" ? 1 : (br?.maxKg ?? 0) - (ar?.maxKg ?? 0)))
      .slice(0, 4);
    entries.forEach(([kind, rec], i) => {
      if (!rec) return;
      const z = shelf.z0 + 0.32 + i * 0.62;
      const isGold = kind === "white_stag";
      const plaqueCol = isGold ? 0xf2b632 : 0x5c3e26;
      const headCol = isGold ? 0xfaf6ee : kind === "bear" ? 0x4f3524 : kind === "boar" ? 0x4c423b : kind === "fox" ? 0xc8632d : 0x8b623b;
      // Wooden shield plaque mounted on x = -8.84 wall
      y.box([-8.82, 2.08, z], [0.08, 0.44, 0.34], plaqueCol);
      // Stylized low-poly trophy head
      y.box([-8.66, 2.1, z], [0.24, 0.2, 0.16], headCol);
      if (kind === "deer" || kind === "white_stag") {
        const antCol = isGold ? 0xf5c842 : 0xe8dcc2;
        for (const s of [-1, 1]) {
          y.box([-8.68, 2.34, z + s * 0.14], [0.04, 0.28, 0.04], antCol);
          y.box([-8.64, 2.42, z + s * 0.22], [0.04, 0.14, 0.14], antCol);
        }
      } else if (kind === "boar") {
        for (const s of [-1, 1]) y.box([-8.52, 2.05, z + s * 0.09], [0.1, 0.04, 0.04], 0xfaf6ee);
      }
      const tag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.15),
        new THREE.MeshStandardMaterial({
          roughness: 0.85,
          map: canvas(448, 120, (g) => {
            g.fillStyle = isGold ? "#f5b83a" : "#f6ebd9";
            g.fillRect(0, 0, 448, 120);
            g.fillStyle = "#3f343d";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.font = "700 38px sans-serif";
            g.fillText(GAME_NAMES[kind] ?? kind, 224, 38, 420);
            g.font = "600 32px sans-serif";
            g.fillText(rec.maxKg.toFixed(1) + " kg · " + rec.maxCm + " cm", 224, 86, 420);
          }),
        }),
      );
      tag.position.set(-8.81, 1.76, z);
      tag.rotation.y = H;
      this.decor.add(tag);
    });
    this.mesh(y, this.decor);
    this.shadows();
  }

  // ------------------------------------------------------------ furniture

  sync(home: Home): void {
    this.buildHouse(home);
    const left = new Set(this.standing.keys());
    let changed = false;
    // The same piece may come back as a new object from the server
    const known = new Map<string, Standing[]>();
    for (const one of this.standing.values()) (known.get(one.key) ?? known.set(one.key, []).get(one.key)!).push(one);
    for (const piece of home.pieces) {
      const plate = plateOf(piece, this.honours);
      const key = `${piece.k}|${piece.x}|${piece.z}|${piece.r}|${piece.c}|${piece.n ?? 0}${plate ? `|${plate.title}|${plate.text}` : ""}`;
      const same = this.standing.get(piece);
      if (same) {
        left.delete(piece);
        if (same.key === key) { const list = known.get(key); if (list) known.set(key, list.filter((entry) => entry !== same)); continue; }
        changed = true;
        this.drop(same);
      } else {
        const old = known.get(key)?.find((entry) => left.has(entry.piece) && !home.pieces.includes(entry.piece));
        if (old) {
          left.delete(old.piece);
          this.standing.delete(old.piece);
          old.piece = piece;
          this.standing.set(piece, old);
          continue;
        }
        changed = true;
      }
      this.standing.set(piece, this.put(piece, key));
    }
    for (const piece of left) { changed = true; this.drop(this.standing.get(piece)!); }
    if (changed) this.shadows();
  }

  private put(piece: HomePiece, key: string): Standing {
    const model = homeModel(piece.k, piece.c, piece.n, this.honours);
    const group = new THREE.Group();
    group.position.set(piece.x, homeKind(piece.k)!.area === "pool" ? POOL.water : 0, piece.z);
    group.rotation.y = piece.r * H;
    const flat = homeKind(piece.k)!.flat === true;
    this.mesh(model.shape ?? model.solid, group, !flat);
    const hangs = homeKind(piece.k)!.area === "wall";
    if (hangs) group.position.y = this.editing ? -1 : 0;
    const plate = plateOf(piece, this.honours);
    if (plate) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(piece.k === "t_pokal" ? 0.49 : 0.68, piece.k === "t_pokal" ? 0.13 : 0.18), new THREE.MeshStandardMaterial({ roughness: 0.85, map: canvas(448, 120, (g) => {
        g.fillStyle = plate.gold ? "#f5b83a" : "#4a3c47"; g.fillRect(0, 0, 448, 120);
        g.fillStyle = plate.gold ? "#3f343d" : "#fff4de"; g.textAlign = "center"; g.textBaseline = "middle";
        g.font = "700 40px sans-serif"; g.fillText(plate.title, 224, 38, 424);
        g.font = "600 36px sans-serif"; g.fillText(plate.text, 224, 86, 424);
      }) }));
      sign.position.set(...plateAt(piece.k));
      group.add(sign);
    }
    const glowGeo = model.glow.done();
    let glow: THREE.Mesh | null = null;
    let glowMat: THREE.MeshBasicMaterial | null = null;
    if (glowGeo.getAttribute("position").count > 0 || model.move?.how === "flame") {
      glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
      glow = new THREE.Mesh(glowGeo, glowMat);
      group.add(glow);
    }
    let move: Standing["move"] = null;
    if (model.move) {
      const mesh = new THREE.Mesh(model.move.solid.done(), model.move.how === "flame" ? glowMat! : this.solid);
      mesh.position.set(...model.move.at);
      mesh.castShadow = model.move.how !== "flame";
      group.add(mesh);
      move = { mesh, how: model.move.how, at: model.move.at };
    }
    (isUp(piece.x) ? this.highFurniture : this.furniture).add(group);
    const one: Standing = { piece, key, group, glow, glowMat, move, on: true, kick: 0 };
    return one;
  }

  private drop(one: Standing): void {
    this.standing.delete(one.piece);
    one.group.removeFromParent();
    one.group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      // The plate of a trophy has its own little picture
      if (mat?.map && mat !== this.solid && mat !== this.floorMat) { mat.map.dispose(); mat.dispose(); }
    });
    one.glowMat?.dispose();
  }

  /** Switches it or gives it a push; returns whether it is on now. */
  use(piece: HomePiece): boolean {
    const one = this.standing.get(piece);
    if (!one) return false;
    const use = homeKind(piece.k)?.use;
    one.kick = 1;
    if (use === "light" || use === "screen" || use === "fire" || use === "music") one.on = !one.on;
    if (one.glowMat) one.glowMat.color.setScalar(one.on ? 1 : 0.16);
    if (one.move?.how === "flame") one.move.mesh.visible = one.on;
    return one.on;
  }
  /** What all solid things are painted with. */
  get paint(): THREE.Material { return this.solid; }
  /** Loose things on it (balls, rods) are there or cleared away. */
  rest(piece: HomePiece, there: boolean): void {
    const one = this.standing.get(piece);
    if (one?.move?.how !== "rest") return;
    one.move.mesh.visible = there;
    this.shadows();
  }
  isOn(piece: HomePiece): boolean { return this.standing.get(piece)?.on ?? false; }
  setOn(piece: HomePiece, on: boolean): void { if (this.isOn(piece) !== on) this.use(piece); }

  /** Frame around the chosen piece, red where it cannot stay. */
  choose(piece: HomePiece | null, others: readonly HomePiece[]): void {
    this.mark.visible = piece !== null;
    if (!piece) return;
    const box = pieceBox(piece);
    const h = homeKind(piece.k)!.h;
    const hangs = homeKind(piece.k)!.area === "wall" ? HANG - 1 : 0.02;
    this.mark.scale.set(box.x1 - box.x0, h, box.z1 - box.z0);
    this.mark.position.set(piece.x, h / 2 + (homeKind(piece.k)!.area === "pool" ? POOL.water : hangs), piece.z);
    (this.mark.material as THREE.LineBasicMaterial).color.setHex(homeProblem(piece, others) ? 0xff4a2c : 0xffd35e);
  }

  // ------------------------------------------------------------ looking

  pose(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.want.eye.set(x, y, z);
    this.want.yaw = yaw;
    this.want.pitch = pitch;
  }

  setEditing(on: boolean): void {
    this.editing = on;
    if (on) Object.assign(this.eased, this.orbit);
    else this.mark.visible = false;
    this.cut();
    // With the walls cut low, what hangs on them comes down as well
    for (const one of this.standing.values()) if (homeKind(one.piece.k)!.area === "wall") one.group.position.y = on ? -1 : 0;
  }

  private aimRay(clientX: number, clientY: number, rect: DOMRect): void {
    this.ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), this.camera);
  }

  floorAt(clientX: number, clientY: number, rect: DOMRect): { x: number; z: number } | null {
    this.aimRay(clientX, clientY, rect);
    const hit = this.ray.ray.intersectPlane(this.flat, this.spot);
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  pick(clientX: number, clientY: number, rect: DOMRect, pieces: readonly HomePiece[], reach = 200): HomePiece | null {
    this.aimRay(clientX, clientY, rect);
    let best: HomePiece | null = null;
    let near = reach;
    for (const piece of pieces) {
      const kind = homeKind(piece.k);
      if (!kind) continue;
      const box = pieceBox(piece);
      const hangs = kind.area === "wall" ? HANG - (this.editing ? 1 : 0) : 0;
      this.box.min.set(box.x0, kind.area === "pool" ? -0.2 : hangs, box.z0);
      this.box.max.set(box.x1, hangs + Math.max(0.05, kind.h), box.z1);
      const hit = this.ray.ray.intersectBox(this.box, this.spot);
      if (!hit) continue;
      // What lies flat gives way to what stands on it
      const d = hit.distanceTo(this.camera.position) + (kind.flat ? 0.6 : 0);
      if (d < near) { near = d; best = piece; }
    }
    return best;
  }

  /** Lights down and colours on, or back to the evening before. */
  setParty(song: { bpm: number } | null): void {
    if (song === this.dancing) return;
    this.dancing = song;
    this.night = -1;
    if (!song) for (const lamp of this.lamps) lamp.color.setHex(LAMP);
  }
  /** Beat of the song in the lamps, spots of the mirror ball, dancers. */
  frameParty(dt: number, time: number, ball: HomePiece | null): void {
    if (!this.dancing) return;
    const { bpm } = this.dancing;
    const beat = (time * bpm) / 60;
    const pulse = 0.55 + 0.45 * Math.exp(-(beat % 1) * 3);
    this.lamps.forEach((lamp, i) => {
      if (i === 3) return;
      lamp.color.setHex(PARTY_LIGHTS[(Math.floor(beat / 2) + i * 2) % PARTY_LIGHTS.length]!);
      lamp.intensity = (i === 0 ? 26 : 13) * pulse;
    });
    const floor = ball && isUp(ball.x) ? this.high : this.low;
    if (this.party.group.parent !== floor) floor.add(this.party.group);
    this.party.update(dt, time, bpm, ball);
  }

  /** A basketball somewhere, null takes it away. */
  ball(id: string, at: { x: number; y: number; z: number } | null, roll = 0): void {
    let ball = this.balls.get(id);
    if (!at) {
      if (!ball) return;
      this.balls.delete(id);
      ball.removeFromParent();
      return disposeObject3D(ball);
    }
    if (!ball) {
      ball = new THREE.Group();
      const skin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshStandardMaterial({ color: 0xe8652d, roughness: 0.7 }));
      const seam = new THREE.MeshBasicMaterial({ color: 0x4a2f33 });
      skin.castShadow = true;
      ball.add(skin);
      for (const [x, y] of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1195, 0.0028, 5, 28), seam);
        ring.rotation.set(x, y, 0);
        ball.add(ring);
      }
      this.balls.set(id, ball);
      this.low.add(ball);
    }
    ball.position.set(at.x, at.y, at.z);
    ball.rotation.set(-roll, roll * 0.3, 0);
  }

  setNight(night: number): void {
    if (Math.abs(night - this.night) < 0.01) return;
    this.night = night;
    const day = 1 - night;
    this.hemi.color.setHex(0xfff3e2).lerp(new THREE.Color(0x7f86c8), night);
    this.hemi.groundColor.setHex(0xf2d9b6).lerp(new THREE.Color(0x54405a), night);
    // Dark for the coloured lights, but only for whoever is inside
    const dim = this.dancing && this.indoors ? 0.3 + night * 0.25 : 1;
    this.hemi.intensity = (0.62 + 1.4 * day) * dim;
    this.sun.color.setHex(0xffdcae).lerp(new THREE.Color(0x9fb0ff), night);
    this.sun.intensity = (0.55 + 2.75 * day) * dim;
    const inside = [9, 6, 5, 8, 7];
    this.lamps.forEach((lamp, i) => { lamp.intensity = inside[i]! * (i === 4 ? night : 0.3 + night * 1.5); });
    this.bulbs.color.setHex(0xffe2a8).multiplyScalar(0.75 + night * 0.35);
    this.sky.uniforms.uNight!.value = night;
    this.water.uniforms.uNight!.value = night;
  }

  update(dt: number, width: number, height: number): void {
    this.time += dt;
    const t = this.time;
    const aspect = width / Math.max(1, height);
    const fov = this.editing ? (aspect < 0.8 ? 52 : 40) : aspect < 0.8 ? 74 : 62;
    if (Math.abs(this.camera.aspect - aspect) > 0.001 || this.camera.fov !== fov) {
      this.camera.aspect = aspect;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.sky.uniforms.uTime!.value = t;
    const seen = this.sky.uniforms.uSeen!;
    if (this.town && seen.value < 1) seen.value = Math.min(1, seen.value + dt * 2.5);
    this.beyond.visible = this.editing || seen.value < 0.5;
    this.water.uniforms.uTime!.value = t;
    for (const one of this.standing.values()) {
      if (one.kick > 0) one.kick = Math.max(0, one.kick - dt * 0.7);
      const kind = homeKind(one.piece.k)!;
      if (kind.area === "pool") {
        one.group.position.y = POOL.water + Math.sin(t * 1.3 + one.piece.x) * 0.035;
        one.group.rotation.z = Math.sin(t * 0.9 + one.piece.z) * 0.05;
        continue;
      }
      if (!one.move) continue;
      const { mesh, how, at } = one.move;
      const seed = one.piece.x * 3.1 + one.piece.z;
      if (how === "flame") {
        mesh.scale.set(1 + Math.sin(t * 9 + seed) * 0.08, 1 + Math.sin(t * 13 + seed) * 0.13 + Math.sin(t * 7.3) * 0.08, 1 + Math.cos(t * 8 + seed) * 0.08);
        mesh.rotation.y = Math.sin(t * 2.1 + seed) * 0.5;
      } else if (how === "spin") { if (one.on) mesh.rotation.y += dt * (one.piece.k === "disco" ? 0.7 : 3.4); }
      else if (how === "fish") { mesh.position.x = at[0] + Math.sin(t * 0.45 + seed) * 0.17; mesh.position.y = at[1] + Math.sin(t * 0.9 + seed) * 0.03; mesh.scale.z = Math.cos(t * 0.45 + seed) > 0 ? 1 : -1; }
      else if (how === "tail") mesh.rotation.y = Math.sin(t * (1.4 + one.kick * 6) + seed) * (0.18 + one.kick * 0.4);
      else if (how === "sway") mesh.rotation.x = Math.sin(t * 5) * one.kick * 0.55 + Math.sin(t * 0.8) * 0.012;
    }
    // Eyes get used to the light: brighter indoors by day
    const eye = this.riding ? this.camera.position : this.want.eye;
    this.stand(isUp(this.editing ? this.orbit.x : eye.x));
    const inside = !this.editing && eye.z > -4 && (this.upstairs || eye.x < 12);
    if (inside !== this.indoors) {
      this.indoors = inside;
      if (this.dancing) this.night = -1;
    }
    const light = inside ? 1.34 - this.night * 0.2 : 1;
    this.light += (light - this.light) * (this.time < 0.3 ? 1 : 1 - Math.exp(-dt * 3));
    this.renderer.toneMappingExposure = this.light;
    if (this.editing) {
      const k = 1 - Math.exp(-dt * 10);
      const e = this.eased;
      const o = this.orbit;
      if (isUp(e.x) !== isUp(o.x)) Object.assign(e, o);
      e.x += (o.x - e.x) * k; e.z += (o.z - e.z) * k; e.far += (o.far - e.far) * k; e.turn += (o.turn - e.turn) * k; e.tilt += (o.tilt - e.tilt) * k;
      this.camera.position.set(e.x - Math.sin(e.turn) * Math.cos(e.tilt) * e.far, Math.sin(e.tilt) * e.far, e.z + Math.cos(e.turn) * Math.cos(e.tilt) * e.far);
      this.camera.lookAt(e.x, 0, e.z);
    } else if (!this.riding) {
      this.camera.position.copy(this.want.eye);
      this.camera.rotation.set(this.want.pitch, this.want.yaw, 0, "YXZ");
    }
  }

  /** Bounds for looking around from above. */
  steer(dx: number, dz: number, zoom = 1, turn = 0, tilt = 0): void {
    const o = this.orbit;
    const [s, c] = [Math.sin(o.turn), Math.cos(o.turn)];
    const up = isUp(o.x);
    o.x = clamp(o.x + dx * c - dz * s, up ? UP - 9 : -13, up ? UP + 3 : 13);
    o.z = clamp(o.z + dx * s + dz * c, up ? -7 : -23, 9);
    o.far = clamp(o.far * zoom, 5, 40);
    o.turn += turn;
    o.tilt = clamp(o.tilt + tilt, 0.55, 1.45);
  }
  look(room: RoomId): void {
    const at = ROOMS.find((entry) => entry.id === room)!;
    const wide = Math.max((at.x1 - at.x0) / Math.min(1.5, this.camera.aspect * 0.95), at.z1 - at.z0);
    Object.assign(this.orbit, { x: (at.x0 + at.x1) / 2, z: (at.z0 + at.z1) / 2 + Math.max(8, wide) * 0.14, far: clamp(wide * 1.6, 12.5, 36), turn: 0, tilt: 0.98 });
  }

  private shadows(): void { this.renderer.shadowMap.needsUpdate = true; }

  /** `over`: on top of the town that is already in the picture. */
  render(over = false): void {
    this.dome.visible = !over;
    if (over) this.beyond.visible = false;
    const { autoClear } = this.renderer;
    if (over) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
    }
    this.renderer.render(this.scene, this.camera);
    this.renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.town?.dispose();
    this.sun.shadow.dispose();
    this.party.stop();
    this.floorMat.map?.dispose();
    this.paperMat.map?.dispose();
    this.scene.traverse((node) => {
      const mat = (node as THREE.Mesh).material as (THREE.Material & { map?: THREE.Texture | null }) | undefined;
      if (this.decor.children.includes(node)) mat?.map?.dispose();
    });
    for (const craft of this.crafts) this.scene.remove(craft.root);
    disposeObject3D(this.scene);
    this.shadows();
  }
}

/** Small pictures of the furniture for the menu, drawn one by one. */
export class HomePictures {
  private readonly done = new Map<string, string>();
  constructor(private readonly renderer: THREE.WebGLRenderer) {}

  of(id: string, color = 0): string {
    const key = `${id}|${color}`;
    const known = this.done.get(key);
    if (known) return known;
    const S = 168;
    const kind = homeKind(id)!;
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffdcb4, 2.4);
    sun.position.set(-4, 9, 7);
    scene.add(new THREE.HemisphereLight(0xfff4e4, 0xc8a888, 1.9), sun);
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const model = homeModel(id, color);
    const parts: THREE.Mesh[] = [new THREE.Mesh(model.shape ?? model.solid.done(), solid), new THREE.Mesh(model.glow.done(), lit)];
    if (model.move) {
      const mesh = new THREE.Mesh(model.move.solid.done(), model.move.how === "flame" ? lit : solid);
      mesh.position.set(...model.move.at);
      parts.push(mesh);
    }
    if (kind.area === "wall") for (const part of parts) part.position.y -= HANG;
    scene.add(...parts);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    const far = (Math.max(kind.w, kind.d, kind.h) * 1.18 + 0.2) * 1.9;
    camera.position.set(Math.sin(0.55) * far * 0.9, kind.h * 0.5 + far * 0.42, Math.cos(0.55) * far * 0.9);
    camera.lookAt(0, kind.h * 0.47, 0);
    const target = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const r = this.renderer;
    const before = r.getRenderTarget();
    const alpha = r.getClearAlpha();
    r.setClearAlpha(0);
    r.setRenderTarget(target);
    r.clear();
    r.render(scene, camera);
    const raw = new Uint8Array(S * S * 4);
    r.readRenderTargetPixels(target, 0, 0, S, S, raw);
    r.setRenderTarget(before);
    r.setClearAlpha(alpha);
    target.dispose();
    for (const mesh of parts) mesh.geometry.dispose();
    solid.dispose();
    lit.dispose();
    const el = document.createElement("canvas");
    el.width = el.height = S;
    const pen = el.getContext("2d")!;
    const image = pen.createImageData(S, S);
    // The target stands on its head
    for (let row = 0; row < S; row += 1) for (let i = 0; i < S * 4; i += 4) {
      const [from, to] = [(S - 1 - row) * S * 4 + i, row * S * 4 + i];
      const a = raw[from + 3]!;
      for (let k = 0; k < 3; k += 1) image.data[to + k] = a ? Math.min(255, (raw[from + k]! * 255) / a) : 0;
      image.data[to + 3] = a;
    }
    pen.putImageData(image, 0, 0);
    const url = el.toDataURL();
    this.done.set(key, url);
    return url;
  }
}
export const paintHex = (index: number): string => `#${paintOf(index).toString(16).padStart(6, "0")}`;
