/** One island of the sea map with everything on it. Its own small world: the city is not touched. */
import * as THREE from "three";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import type { HuntingAnimal } from "../walk/huntingSim.ts";
import { dice, ISLAND_REACH, IslandShape, SITE, type IslandKind, type Neighbour, type PaintBall, type Pirate } from "../walk/voyage.ts";
import { walkGait } from "../walk/walkBody.ts";
import { buildResearchBoatGeometry } from "./boatModels.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { buildAvatarRig } from "./figureBuilder.ts";
import { HuntingLayer } from "./huntingLayer.ts";
import { buildRockModels, buildTreeModels, compose, type Part } from "./models.ts";

const GRID = 96;
const FOLK = 1.12;
const BOAT = 1.75;
/** Roofs and rocks are measured at places this far apart. */
const ROOF_GRID = 0.2;
const SKY = { top: 0x5fa9d6, low: 0xf3e3c3 };

const part = (shape: Part["shape"], x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, more: Partial<Part> = {}): Part => ({ shape, x, y, z, sx, sy, sz, color, ...more });

const hut = (wall: number, roof: number): Part[] => [
  part("box", 0, 0.2, 0, 5.4, 0.4, 4.6, 0xa07a50),
  part("box", 0, 1.6, 0, 4.6, 2.6, 3.8, wall),
  part("gable", 0, 2.85, 0, 5.6, 1.9, 5, roof),
  part("box", 0, 1.35, 1.95, 1.1, 2, 0.12, 0x5b4c58),
  part("box", 1.5, 1.7, 1.95, 0.9, 0.9, 0.12, 0xffd98a),
  part("box", -1.5, 1.7, 1.95, 0.9, 0.9, 0.12, 0xffd98a),
  part("box", 0, 0.45, 2.7, 1.8, 0.2, 1, 0xc79a63),
];
const stall = (cloth: number): Part[] => [
  ...[-1.5, 1.5].flatMap((x) => [-0.8, 0.8].map((z) => part("cyl", x, 1.2, z, 0.12, 2.4, 0.12, 0x8a6138))),
  part("box", 0, 0.9, 0.3, 3.2, 0.16, 1.3, 0xc79a63),
  part("box", 0, 0.45, 0.3, 2.9, 0.8, 1, 0xa07a50),
  ...[-1.2, -0.4, 0.4, 1.2].map((x, i) => part("box", x, 2.5, 0, 0.8, 0.12, 2.3, i % 2 ? 0xf6ebd9 : cloth, { rx: 0.14 })),
  ...[-1, -0.4, 0.3, 0.9].map((x, i) => part("sphere", x, 1.12, 0.35, 0.42, 0.34, 0.42, [0xd9482c, 0xf5b83a, 0x5c9a42, 0xe58a3c][i]!)),
];
const tent = (cloth: number): Part[] => [
  part("cone", 0, 1.5, 0, 4.2, 3, 4.2, cloth),
  part("box", 0, 0.8, 1.75, 1, 1.6, 0.3, 0x30232d, { rx: -0.55 }),
  part("cyl", 0, 3.1, 0, 0.14, 0.8, 0.14, 0x6b4a2c),
];
const fire: Part[] = [
  ...Array.from({ length: 8 }, (_, i) => part("blob", Math.cos(i * 0.785) * 0.95, 0.15, Math.sin(i * 0.785) * 0.95, 0.42, 0.36, 0.42, 0x8d8580)),
  part("cyl", 0, 0.25, 0, 0.22, 1.3, 0.22, 0x6b4a2c, { rz: 1.35 }),
  part("cyl", 0, 0.3, 0, 0.22, 1.3, 0.22, 0x7a5532, { rx: 1.35 }),
  part("cone", 0, 0.75, 0, 0.7, 1.2, 0.7, 0xf28a2e),
  part("cone", 0.08, 0.6, 0.06, 0.4, 0.8, 0.4, 0xffd35a),
];
const flag = (cloth: number, mark: number): Part[] => [
  part("cyl", 0, 3.4, 0, 0.18, 6.8, 0.18, 0x6b4a2c),
  part("box", 1.15, 6, 0, 2.2, 1.4, 0.08, cloth),
  part("sphere", 1.1, 6.1, 0, 0.62, 0.62, 0.16, mark),
  part("box", 1.1, 5.68, 0, 0.9, 0.12, 0.14, mark, { rz: 0.5 }),
  part("box", 1.1, 5.68, 0, 0.9, 0.12, 0.14, mark, { rz: -0.5 }),
];
const chest = (open: boolean): Part[] => [
  part("box", 0, 0.45, 0, 1.7, 0.9, 1.1, 0x8a5a2e),
  ...[-0.6, 0, 0.6].map((x) => part("box", x, 0.45, 0, 0.14, 0.94, 1.14, 0xf5b83a)),
  ...(open
    ? [part("box", 0, 1.35, -0.55, 1.7, 0.9, 0.3, 0x9c6836, { rx: -0.3 }), part("blob", 0, 0.95, 0, 1.4, 0.5, 0.85, 0xffd35a)]
    : [part("box", 0, 1.05, 0, 1.74, 0.34, 1.14, 0x9c6836), part("box", 0, 0.95, 0.58, 0.3, 0.36, 0.1, 0xffd35a)]),
];
const shell: Part[] = [part("sphere", 0, 0.14, 0, 0.5, 0.3, 0.42, 0xf2a7b5), part("cone", 0, 0.2, -0.2, 0.3, 0.3, 0.3, 0xffe3d8, { rx: -1.2 })];

/** Sky, sea and light are the same for all of them. */
function skyDome(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { top: { value: new THREE.Color(SKY.top) }, low: { value: new THREE.Color(SKY.low) } },
    vertexShader: "varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying float h; uniform vec3 top; uniform vec3 low; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(0.0, 0.42, h)), 1.0);\n#include <colorspace_fragment>\n}",
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), mat);
  dome.frustumCulled = false;
  return dome;
}

/** `root` stands on the ground, the gait moves the `rig` inside it. */
interface Folk { root: THREE.Group; rig: THREE.Group; gait: { stride: number; pace: number } }

export class VoyageScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1400);
  readonly people = new THREE.Group();
  readonly boat = new THREE.Group();
  /** Where the trader stands, or the chest, or where shells lie. */
  readonly trader = { x: SITE.x + 5.4, z: SITE.z + 2.4 };
  readonly chestAt = { x: SITE.x, z: SITE.z - 3 };
  readonly shells: { x: number; z: number; mesh: THREE.Mesh }[] = [];
  readonly kind: IslandKind;
  /** What stands around; with `mesh` its drawn shape can be climbed and stood on. */
  private readonly things: { x: number; z: number; r: number; mesh?: THREE.Mesh; reach: number }[] = [];
  private readonly roofs = new Map<number, number>();
  private readonly ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, flatShading: true });
  private readonly sea: THREE.ShaderMaterial;
  private readonly captain: THREE.Group;
  private readonly gang = new Map<number, Folk>();
  private readonly villagers: (Folk & { x: number; z: number; yaw: number; speed: number; to: { x: number; z: number }; wait: number })[] = [];
  private readonly animals: HuntingAnimal[] = [];
  private readonly wildlife: HuntingLayer | null = null;
  private readonly ballGeo = new THREE.IcosahedronGeometry(0.16, 0);
  private readonly balls: THREE.InstancedMesh;
  private readonly spots: { mesh: THREE.Mesh; age: number }[] = [];
  private readonly sun = new THREE.DirectionalLight(0xffe6bd, 2.5);
  private readonly roll: () => number;
  private chestMesh: THREE.Mesh | null = null;
  private time = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly look = new THREE.Vector3();

  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly low: boolean, readonly shape: IslandShape, island: Neighbour, others: readonly Neighbour[], avatar: AvatarConfig) {
    this.kind = island.kind;
    this.roll = dice(island.seed + 17);
    const { scene } = this;
    scene.fog = new THREE.Fog(0xe4ddc6, 170, 620);
    scene.add(skyDome(), new THREE.HemisphereLight(0xd8ecf6, 0x8f8a5a, 1.5), this.sun, this.sun.target, this.people, this.boat);
    this.sun.castShadow = !low;
    this.sun.shadow.mapSize.set(1024, 1024);
    const eye = this.sun.shadow.camera;
    eye.left = eye.bottom = -34;
    eye.right = eye.top = 34;
    eye.far = 160;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.ground());
    this.sea = this.water();
    this.buildPlaces();
    this.plant();
    this.horizon(island, others);

    const hull = new THREE.Mesh(buildResearchBoatGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
    hull.scale.setScalar(BOAT);
    // The model points its bow to +z, here ahead is −z
    hull.rotation.y = Math.PI;
    hull.castShadow = true;
    this.boat.add(hull);
    this.captain = buildAvatarRig(avatar, { articulated: true, detail: 0.6 });
    this.captain.scale.setScalar(FOLK);
    this.captain.position.set(0.95, 0.62 * BOAT, 2.5);
    this.captain.rotation.y = Math.PI;
    this.boat.add(this.captain);
    this.balls = new THREE.InstancedMesh(this.ballGeo, new THREE.MeshStandardMaterial({ roughness: 0.5 }), 24);
    this.balls.count = 0;
    this.balls.frustumCulled = false;
    scene.add(this.balls);
    if (this.kind === "wild") {
      this.wildlife = new HuntingLayer();
      scene.add(this.wildlife.group);
      const kinds = ["deer", "deer", "deer", "hare", "hare", "fox", "boar"] as const;
      kinds.forEach((kind, id) => {
        const a = this.roll() * Math.PI * 2;
        const d = 10 + this.roll() * 30;
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        this.animals.push({ id, kind, x, z, y: shape.height(x, z), yaw: this.roll() * 6, speed: 0, state: "graze", stateTimer: this.roll() * 5, tx: x, tz: z, phase: 0, fallProgress: 0, sizeRoll: this.roll(), attackCooldown: 0, packId: 0 });
      });
    }
  }

  private ground(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(ISLAND_REACH * 2, ISLAND_REACH * 2, GRID, GRID).rotateX(-Math.PI / 2).toNonIndexed();
    const at = geo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i += 1) at.setY(i, this.shape.height(at.getX(i), at.getZ(i)));
    geo.computeVertexNormals();
    const normal = geo.getAttribute("normal") as THREE.BufferAttribute;
    const colors = new Float32Array(at.count * 3);
    const c = new THREE.Color();
    const roll = dice(5);
    const grass = this.kind === "pirates" ? [0xa3a865, 0x8d9a58] : this.kind === "wild" ? [0x7fae57, 0x6b9a4a] : [0x9fbf6b, 0x8fb45f];
    for (let i = 0; i < at.count; i += 3) {
      const y = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3;
      const x = (at.getX(i) + at.getX(i + 1) + at.getX(i + 2)) / 3;
      const z = (at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3;
      const steep = normal.getY(i);
      const site = Math.hypot(x - SITE.x, z - SITE.z);
      // A worn path from the landing to the clearing
      const path = this.kind !== "wild" && z > SITE.z && Math.abs(x - Math.sin(z * 0.09) * 3) < 2.2;
      c.set(y < 1.25 ? (y < 0.15 ? 0xd9bd85 : 0xf0d9a4) : steep < 0.74 ? 0x9a8f84 : this.kind !== "wild" && (site < 12 || path) ? 0xd6b681 : grass[roll() < 0.5 ? 0 : 1]!);
      c.offsetHSL(0, 0, (roll() - 0.5) * 0.035);
      for (let k = 0; k < 3; k += 1) c.toArray(colors, (i + k) * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    mesh.receiveShadow = true;
    return mesh;
  }

  private water(): THREE.ShaderMaterial {
    // How deep it is, once for the whole picture
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const deep = -this.shape.height(((x + 0.5) / size * 2 - 1) * ISLAND_REACH, ((y + 0.5) / size * 2 - 1) * ISLAND_REACH);
      data.fill(Math.round(Math.max(0, Math.min(1, (deep + 1) / 8)) * 255), (y * size + x) * 4, (y * size + x) * 4 + 4);
    }
    const depth = new THREE.DataTexture(data, size, size);
    depth.magFilter = depth.minFilter = THREE.LinearFilter;
    depth.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { time: { value: 0 }, depth: { value: depth }, reach: { value: ISLAND_REACH }, haze: { value: new THREE.Color(0xe4ddc6) } },
      vertexShader: `varying vec3 w; uniform float time;
        void main(){ vec4 p = modelMatrix * vec4(position, 1.0); p.y += sin(p.x * 0.11 + time * 1.1) * 0.09 + sin(p.z * 0.17 - time * 0.9) * 0.08; w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `varying vec3 w; uniform float time; uniform float reach; uniform sampler2D depth; uniform vec3 haze;
        void main(){
          vec2 uv = w.xz / reach * 0.5 + 0.5;
          float d = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 1.0 : texture2D(depth, uv).r;
          float deep = clamp(d * 8.0 - 1.0, 0.0, 7.0);
          vec3 c = mix(vec3(0.16, 0.62, 0.62), vec3(0.02, 0.19, 0.33), smoothstep(0.2, 5.5, deep));
          vec3 v = normalize(cameraPosition - w);
          vec3 n = normalize(vec3(cos(w.x * 0.45 + time * 1.3) * 0.07 + cos(w.x * 1.3 - w.z * 0.9 + time * 2.1) * 0.05, 1.0, cos(w.z * 0.55 - time * 1.1) * 0.07 + sin(w.z * 1.4 + w.x * 0.6 + time * 1.7) * 0.05));
          float rim = pow(1.0 - max(dot(v, n), 0.0), 4.0);
          c = mix(c, vec3(0.78, 0.84, 0.82), rim * 0.55);
          c += vec3(1.0, 0.82, 0.55) * pow(max(dot(reflect(-normalize(vec3(0.5, 0.62, 0.45)), n), v), 0.0), 70.0) * 0.5;
          float wash = smoothstep(0.55, 0.0, abs(deep - 0.35 - 0.3 * sin(time * 0.8 + w.x * 0.06 + w.z * 0.05)));
          c = mix(c, vec3(0.95, 0.97, 0.94), wash * 0.75);
          float far = smoothstep(170.0, 620.0, distance(cameraPosition, w));
          gl_FragColor = vec4(mix(c, haze, far), mix(mix(0.62, 0.97, smoothstep(0.0, 3.0, deep)), 1.0, far));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600, this.low ? 60 : 120, this.low ? 60 : 120).rotateX(-Math.PI / 2), mat);
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    return mat;
  }

  private stand(parts: Part[], x: number, z: number, yaw: number, r: number, scale = 1): THREE.Mesh {
    const mesh = new THREE.Mesh(compose(parts), this.solid);
    mesh.position.set(x, this.shape.height(x, z) - 0.06, z);
    mesh.rotation.y = yaw;
    mesh.scale.setScalar(scale);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (r > 0) {
      // Houses, tents, stalls and the chest: everything but fires and the thin pole of a flag
      mesh.geometry.computeBoundingSphere();
      const climb = r >= 1 && parts !== fire;
      this.things.push({ x, z, r, reach: mesh.geometry.boundingSphere!.radius * scale, ...(climb ? { mesh } : {}) });
    }
    return mesh;
  }

  private buildPlaces(): void {
    const around = (a: number, d: number): [number, number] => [SITE.x + Math.cos(a) * d, SITE.z + Math.sin(a) * d];
    if (this.kind === "village") {
      [[0xf6ebd9, 0xd9482c], [0xf0d3a8, 0x2f9c9c], [0xe8dcc8, 0xb5533c], [0xf6ebd9, 0x5b4c58], [0xf0d3a8, 0xd9822c]].forEach(([wall, roof], i) => {
        const a = Math.PI * (1.02 + i * 0.24);
        const [x, z] = around(a, 15.5);
        this.stand(hut(wall!, roof!), x, z, Math.atan2(SITE.x - x, SITE.z - z), 3.4);
      });
      this.stand(stall(0xd9482c), SITE.x + 7, SITE.z + 2, -0.9, 1.9);
      this.stand(stall(0x2f9c9c), SITE.x - 7, SITE.z + 2, 0.9, 1.9);
      this.stand(fire, SITE.x, SITE.z - 2, 0, 1.2);
      for (let i = 0; i < 4; i += 1) this.villagers.push({ ...this.folk(defaultAvatarForSeed(`dorf-${i}-${Math.floor(this.roll() * 1e6)}`)), x: SITE.x - 4 + i * 2.5, z: SITE.z + 6, yaw: 0, speed: 0, to: { x: SITE.x, z: SITE.z + 6 }, wait: this.roll() * 4 });
      const keeper = this.villagers[0]!;
      Object.assign(keeper, { ...this.trader, wait: Infinity, yaw: -0.7 });
    } else if (this.kind === "pirates") {
      [0x8d3b34, 0x4d4450, 0x8d3b34].forEach((cloth, i) => {
        const [x, z] = around(Math.PI * (1.15 + i * 0.35), 14);
        this.stand(tent(cloth), x, z, Math.atan2(SITE.x - x, SITE.z - z), 2.2);
      });
      this.stand(flag(0x30232d, 0xf6ebd9), SITE.x - 3.4, SITE.z - 4, 0.5, 0.4);
      this.stand(fire, SITE.x + 4, SITE.z + 2, 0, 1.2);
      // Stakes around the camp, open towards the landing
      const stakes: Part[] = [];
      for (let i = 0; i < 40; i += 1) {
        const a = Math.PI * (0.72 + (i / 39) * 1.56);
        const [x, z] = around(a, 20);
        stakes.push(part("cyl", x - SITE.x, 1.1 + (i % 3) * 0.14, z - SITE.z, 0.42, 2.6, 0.42, i % 2 ? 0x7a5532 : 0x8a6138), part("cone", x - SITE.x, 2.6 + (i % 3) * 0.14, z - SITE.z, 0.42, 0.5, 0.42, 0xb58a58));
        this.things.push({ x, z, r: 1.5, reach: 0 });
      }
      this.stand(stakes, SITE.x, SITE.z, 0, 0);
      this.chestMesh = this.stand(chest(false), this.chestAt.x, this.chestAt.z, 0, 1);
    } else {
      for (let k = 0; this.shells.length < 6 && k < 80; k += 1) {
        const a = (this.shells.length / 6) * Math.PI * 2 + this.roll() * 0.7;
        const d = this.shape.shore(a) - 7 - this.roll() * 2;
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        if (this.blocked(x, z)) continue;
        const mesh = this.stand(shell, x, z, this.roll() * 6, 0, 1.5);
        mesh.position.y += 0.06;
        this.shells.push({ x, z, mesh });
      }
    }
  }

  private plant(): void {
    const trees = buildTreeModels();
    const pick = this.kind === "pirates" ? [6, 6, 5, 7] : this.kind === "wild" ? [0, 2, 3, 4, 5, 6] : [0, 1, 2, 6];
    const sets = new Map<THREE.BufferGeometry, THREE.Matrix4[]>();
    const put = (geo: THREE.BufferGeometry, x: number, z: number, size: number, sink: number): THREE.Matrix4 => {
      const list = sets.get(geo) ?? [];
      list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, this.shape.height(x, z) - sink, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.roll() * 6.28), new THREE.Vector3(size, size * (0.9 + this.roll() * 0.25), size)));
      sets.set(geo, list);
      return list[list.length - 1]!;
    };
    const want = (this.kind === "wild" ? 260 : 130) * (this.low ? 0.6 : 1);
    for (let n = 0, k = 0; n < want && k < 4000; k += 1) {
      const a = this.roll() * Math.PI * 2;
      const d = Math.sqrt(this.roll()) * 88;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      const y = this.shape.height(x, z);
      const clear = Math.hypot(x - SITE.x, z - SITE.z) < (this.kind === "wild" ? 11 : SITE.r + 1) || (z > SITE.z && Math.abs(x) < 7);
      if (y < 1.3 || clear || this.things.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.5)) continue;
      // Palms near the beach
      const which = y < 2.3 && this.roll() < 0.7 ? 6 : pick[Math.floor(this.roll() * pick.length)]!;
      put(trees[which]!.geometry, x, z, 1.7 + this.roll() * 1.1, 0.1);
      this.things.push({ x, z, r: 0.55, reach: 0 });
      n += 1;
    }
    const rocks = buildRockModels();
    for (let i = 0; i < 46; i += 1) {
      const a = this.roll() * Math.PI * 2;
      const d = i < 22 ? this.shape.shore(a) + (this.roll() - 0.45) * 9 : this.roll() * 70;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      if (Math.hypot(x - SITE.x, z - SITE.z) < SITE.r + 2 || (z > SITE.z && Math.abs(x) < 9) || this.shells.some((s) => Math.hypot(s.x - x, s.z - z) < 4)) continue;
      const size = 1 + this.roll() * 1.8;
      const geo = rocks[Math.floor(this.roll() * rocks.length)]!.geometry;
      const at = put(geo, x, z, size, 0.25);
      // Never drawn itself, only to know how high the rock is at a place
      const mesh = new THREE.Mesh(geo, this.solid);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(at);
      mesh.matrixWorld.copy(at);
      geo.computeBoundingSphere();
      this.things.push({ x, z, r: size * 0.7, mesh, reach: geo.boundingSphere!.radius * size });
    }
    for (const [geo, list] of sets) {
      const mesh = new THREE.InstancedMesh(geo, this.solid, list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true;
      mesh.receiveShadow = !this.low;
      this.scene.add(mesh);
    }
    // Models that were not used here
    for (const model of [...trees, ...rocks]) if (!sets.has(model.geometry)) model.geometry.dispose();
  }

  /** The own island and the other neighbours as rough shapes far out. */
  private horizon(island: Neighbour, others: readonly Neighbour[]): void {
    const far: { angle: number; home: boolean; seed: number }[] = [{ angle: island.angle + Math.PI, home: true, seed: 3 }];
    for (const other of others) if (other.id !== island.id) far.push({ angle: Math.atan2(Math.sin(other.angle) * other.far - Math.sin(island.angle) * island.far, Math.cos(other.angle) * other.far - Math.cos(island.angle) * island.far), home: false, seed: other.seed });
    for (const { angle, home, seed } of far) {
      const roll = dice(seed);
      const parts: Part[] = [part("blob", 0, 0, 0, 120, 9, 62, 0xd9c48f), part("blob", 0, 3, 0, 104, 15, 52, 0x8fae78)];
      for (let i = 0; i < 4; i += 1) parts.push(part("cone", (roll() - 0.5) * 70, 9, (roll() - 0.5) * 24, 34 + roll() * 20, 18 + roll() * (home ? 30 : 16), 30, [0x7f9f74, 0x8a9a8c][i % 2]!));
      if (home) for (let i = 0; i < 9; i += 1) parts.push(part("box", -30 + i * 7, 10, 24 + (i % 3) * 3, 4, 8 + (i % 4) * 4, 4, [0xf6ebd9, 0xe3b59a, 0xd6c3a6][i % 3]!));
      const mesh = new THREE.Mesh(compose(parts), this.solid);
      mesh.position.set(Math.sin(angle) * 430, -2, -Math.cos(angle) * 430);
      mesh.lookAt(0, -2, 0);
      this.scene.add(mesh);
    }
  }

  private folk(avatar: AvatarConfig): Folk {
    const rig = buildAvatarRig(avatar, { articulated: true, detail: this.low ? 0.4 : 0.6 });
    rig.scale.setScalar(FOLK);
    rig.traverse((o) => { o.castShadow = true; });
    const root = new THREE.Group();
    root.add(rig);
    this.people.add(root);
    return { root, rig, gait: { stride: this.roll() * 6, pace: 0 } };
  }

  groundY(x: number, z: number): number { return Math.max(-0.5, this.shape.height(x, z)); }

  blocked(x: number, z: number): boolean {
    if (this.shape.height(x, z) < -0.45) return true;
    return this.things.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + 0.35) ** 2);
  }

  /** Top of the house, tent or rock drawn here, -Infinity where nothing can be stood on. Worked out once per place. */
  roofAt(x: number, z: number): number {
    if (!this.things.some((t) => t.mesh && (t.x - x) ** 2 + (t.z - z) ** 2 < t.reach ** 2)) return -Infinity;
    const [ix, iz] = [Math.round(x / ROOF_GRID), Math.round(z / ROOF_GRID)];
    const key = (ix + 4096) * 8192 + iz + 4096;
    const known = this.roofs.get(key);
    if (known !== undefined) return known;
    this.ray.ray.origin.set(ix * ROOF_GRID, 60, iz * ROOF_GRID);
    let top = -Infinity;
    for (const t of this.things) {
      if (!t.mesh || (t.x - x) ** 2 + (t.z - z) ** 2 >= (t.reach + ROOF_GRID) ** 2) continue;
      if (t.mesh.matrixAutoUpdate) t.mesh.updateMatrixWorld();
      const hit = this.ray.intersectObject(t.mesh, false)[0];
      if (hit) top = Math.max(top, hit.point.y);
    }
    this.roofs.set(key, top);
    return top;
  }

  wet(x: number, z: number): boolean { return this.shape.height(x, z) < -0.45; }

  /** For jumping and climbing: this very point is a wall, a trunk or water. */
  solidAt(x: number, z: number): boolean {
    if (this.wet(x, z) || this.roofAt(x, z) > this.groundY(x, z) + 0.5) return true;
    return this.things.some((t) => !t.mesh && (t.x - x) ** 2 + (t.z - z) ** 2 < t.r ** 2);
  }

  /** Aboard or away on foot. */
  aboard(on: boolean): void { this.captain.visible = on; }

  openChest(): void {
    if (!this.chestMesh) return;
    this.chestMesh.geometry.dispose();
    this.chestMesh.geometry = compose(chest(true));
  }

  takeShell(i: number): void {
    const [gone] = this.shells.splice(i, 1);
    if (!gone) return;
    gone.mesh.removeFromParent();
    gone.mesh.geometry.dispose();
  }

  paintGang(pirates: readonly Pirate[], dt: number): void {
    for (const p of pirates) {
      let one = this.gang.get(p.id);
      if (!one) {
        const look = defaultAvatarForSeed(`pirat-${p.id}`);
        one = this.folk({ ...look, shirtStyle: "striped", shirtColor: [0xd9482c, 0x30232d, 0x2f6a8a, 0x7a3b5c][p.id % 4]!, pantsColor: 0x4d3a2c, accessory: p.id === 0 ? "tophat" : "headband", shoeStyle: "boots", facialDetail: p.id % 2 ? "beard" : look.facialDetail });
        this.gang.set(p.id, one);
      }
      one.root.visible = p.state !== "gone";
      one.root.position.set(p.x, this.groundY(p.x, p.z), p.z);
      one.root.rotation.y = p.yaw;
      walkGait(one.rig, one.gait, p.speed, dt);
      // Hit: a short stagger
      one.root.rotation.x = -Math.sin(Math.min(1, p.hurt / 0.7) * Math.PI) * 0.3;
    }
  }

  paintBalls(list: readonly PaintBall[]): void {
    this.balls.count = Math.min(24, list.length);
    for (let i = 0; i < this.balls.count; i += 1) {
      const b = list[i]!;
      this.balls.setMatrixAt(i, this.matrix.makeTranslation(b.x, b.y, b.z));
      this.balls.setColorAt(i, new THREE.Color(b.mine ? 0xf5b83a : 0x2f9c9c));
    }
    this.balls.instanceMatrix.needsUpdate = true;
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
  }

  /** A splash of paint that fades. */
  splat(x: number, y: number, z: number, mine: boolean): void {
    const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshBasicMaterial({ color: mine ? 0xf5b83a : 0x2f9c9c, transparent: true }));
    mesh.position.set(x, Math.max(y, this.groundY(x, z) + 0.05), z);
    this.scene.add(mesh);
    this.spots.push({ mesh, age: 0 });
  }

  private stepFolk(dt: number, me: { x: number; z: number } | null): void {
    this.villagers.forEach((v, i) => {
      v.wait -= dt;
      const [dx, dz] = [v.to.x - v.x, v.to.z - v.z];
      const far = Math.hypot(dx, dz);
      const near = me !== null && Math.hypot(me.x - v.x, me.z - v.z) < 4;
      v.speed = 0;
      if (near) v.yaw = Math.atan2(me!.x - v.x, me!.z - v.z);
      else if (i > 0 && far > 0.5) {
        const [nx, nz] = [v.x + (dx / far) * dt * 1.5, v.z + (dz / far) * dt * 1.5];
        if (this.blocked(nx, nz)) v.to = { x: v.x, z: v.z };
        else {
          [v.x, v.z, v.speed] = [nx, nz, 1.5];
          v.yaw = Math.atan2(dx, dz);
        }
      } else if (i > 0 && v.wait < 0) {
        v.wait = 4 + this.roll() * 6;
        const a = this.roll() * Math.PI * 2;
        v.to = { x: SITE.x + Math.cos(a) * 9, z: SITE.z + 3 + Math.sin(a) * 7 };
      }
      v.root.position.set(v.x, this.groundY(v.x, v.z), v.z);
      v.root.rotation.y = v.yaw;
      walkGait(v.rig, v.gait, v.speed, dt);
    });
    for (const a of this.animals) {
      a.stateTimer -= dt;
      const scare = me !== null && Math.hypot(me.x - a.x, me.z - a.z) < 11;
      if (scare && a.state !== "flee") {
        const away = Math.atan2(a.z - me!.z, a.x - me!.x) + (this.roll() - 0.5);
        Object.assign(a, { state: "flee", stateTimer: 3.5, tx: a.x + Math.cos(away) * 30, tz: a.z + Math.sin(away) * 30 });
      } else if (a.stateTimer < 0) {
        const walk = a.state !== "walk";
        const turn = this.roll() * Math.PI * 2;
        Object.assign(a, { state: walk ? "walk" : "graze", stateTimer: 3 + this.roll() * 5, tx: a.x + Math.cos(turn) * 9, tz: a.z + Math.sin(turn) * 9 });
      }
      a.speed = a.state === "flee" ? 7.5 : a.state === "walk" ? 1.3 : 0;
      if (a.speed === 0) {
        a.phase += dt * 2;
        continue;
      }
      const way = Math.atan2(a.tz - a.z, a.tx - a.x);
      const [nx, nz] = [a.x + Math.cos(way) * a.speed * dt, a.z + Math.sin(way) * a.speed * dt];
      if (Math.hypot(a.tx - a.x, a.tz - a.z) < 0.6 || this.shape.height(nx, nz) < 1 || this.things.some((t) => Math.hypot(t.x - nx, t.z - nz) < t.r + 0.5)) {
        const turn = way + 1.2 + this.roll();
        [a.tx, a.tz] = [a.x + Math.cos(turn) * 12, a.z + Math.sin(turn) * 12];
        continue;
      }
      [a.x, a.z, a.y] = [nx, nz, this.shape.height(nx, nz)];
      a.yaw = Math.atan2(Math.cos(way), Math.sin(way));
      a.phase += dt * (a.state === "flee" ? 13 : 7);
    }
  }

  pose(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.camera.position.set(x, y, z);
    this.camera.rotation.set(pitch, yaw, 0, "YXZ");
  }

  /** Behind the boat, looking ahead. */
  follow(boat: { x: number; z: number; yaw: number; turn: number; speed: number }, dt: number, cut = false): void {
    const upright = this.camera.aspect < 1;
    const back = upright ? 19 : 14.5;
    const want = new THREE.Vector3(boat.x + Math.sin(boat.yaw) * back, upright ? 9.5 : 7, boat.z + Math.cos(boat.yaw) * back);
    want.y = Math.max(want.y, this.groundY(want.x, want.z) + 2);
    if (cut) this.camera.position.copy(want);
    else this.camera.position.lerp(want, 1 - Math.exp(-dt * 3));
    this.look.set(boat.x - Math.sin(boat.yaw) * 9, 2.2, boat.z - Math.cos(boat.yaw) * 9);
    this.camera.lookAt(this.look);
  }

  update(dt: number, width: number, height: number, boat: { x: number; z: number; yaw: number; turn: number; speed: number }, me: { x: number; z: number } | null): void {
    this.time += dt;
    this.sea.uniforms.time!.value = this.time;
    const aspect = width / Math.max(1, height);
    if (Math.abs(this.camera.aspect - aspect) > 0.001) {
      this.camera.aspect = aspect;
      this.camera.fov = aspect < 1 ? 68 : 58;
      this.camera.updateProjectionMatrix();
    }
    this.boat.position.set(boat.x, Math.sin(this.time * 1.3) * 0.12 + 0.05, boat.z);
    this.boat.rotation.set(Math.sin(this.time * 1.1) * 0.015 + boat.speed * 0.004, boat.yaw, boat.turn * boat.speed * 0.012 + Math.sin(this.time * 0.9) * 0.02, "YXZ");
    this.stepFolk(dt, me);
    this.wildlife?.paint(this.animals, this.camera.position);
    for (let i = this.spots.length - 1; i >= 0; i -= 1) {
      const spot = this.spots[i]!;
      spot.age += dt;
      spot.mesh.scale.set(1 + spot.age * 5, 0.5, 1 + spot.age * 5);
      const mat = spot.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 1 - spot.age / 0.7;
      if (spot.age < 0.7) continue;
      mat.dispose();
      spot.mesh.removeFromParent();
      this.spots.splice(i, 1);
    }
    const at = me ?? boat;
    this.sun.target.position.set(at.x, 0, at.z);
    this.sun.position.set(at.x + 42, 58, at.z + 38);
  }

  render(): void {
    if (!this.low) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    (this.sea.uniforms.depth!.value as THREE.Texture).dispose();
    this.sun.shadow.map?.dispose();
    this.balls.dispose();
    this.ballGeo.dispose();
    disposeObject3D(this.scene);
  }
}
