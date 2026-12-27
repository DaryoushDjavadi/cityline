import * as THREE from "three";
import {
  CELL_SIZE, cellToWorld, computeVertexHeights, isBeach, isWater, natureCluster, snowLineOf, vegetationRoll, type CityState,
} from "../../../shared/src/index.ts";
import { TerrainChunkManager } from "./terrainChunks.ts";
import { uploadUsed } from "./instanceUpload.ts";

const SEA: Record<string, number> = { temperate: 0x2c86ae, arid: 0x3296ac, alpine: 0x2a76a6, tropical: 0x1fa3b4, archipelago: 0x2595b4 };
const LEAF: Record<string, [number, number]> = {
  temperate: [0x4f8f3f, 0x3c7440], arid: [0x98a052, 0x6f8a48], alpine: [0x4f8a44, 0x2f5f45], tropical: [0x3f9a45, 0x2b7a3c], archipelago: [0x5a9a48, 0x3f7f45],
};
const MAX_TREES = 5200;

/**
 * The island of the "new island" screen as a real 3D model: the same ground the game builds, trees where the game puts
 * them. Turns slowly, can be dragged and zoomed. Draws only while the screen is open and only when something moved.
 */
export class IslandPreview {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 10, 6000);
  private readonly ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  private readonly chunks = new TerrainChunkManager(this.ground);
  private readonly sea: THREE.Mesh<THREE.CircleGeometry, THREE.MeshStandardMaterial>;
  private readonly shelf: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly round: THREE.InstancedMesh;
  private readonly pointed: THREE.InstancedMesh;
  private yaw = 0.7;
  private pitch = 0.62;
  private distance = 1420;
  private spin = true;
  private frame = 0;
  private last = 0;
  private lookY = 12;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly watch: ResizeObserver;
  private lost = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV; // Reading the logs waits for the graphics driver
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.add(new THREE.HemisphereLight(0xdcefff, 0x8d8a62, 1.7));
    const sun = new THREE.DirectionalLight(0xfff0d2, 2.5);
    sun.position.set(-700, 760, 420);
    this.scene.add(sun, this.chunks.group);
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(900, 96), new THREE.MeshStandardMaterial({ color: SEA.temperate, roughness: 0.42, metalness: 0.05 }));
    this.sea.rotation.x = -Math.PI / 2;
    this.sea.position.y = -0.4;
    // A slab with a side, like a model on a table
    const side = new THREE.Mesh(new THREE.CylinderGeometry(900, 860, 46, 96, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a5570, roughness: 0.8 }));
    side.position.y = -23.6;
    this.shelf = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xbff3ea, transparent: true, opacity: 0.32, depthWrite: false }));
    const crown = new THREE.IcosahedronGeometry(5.2, 0);
    crown.scale(1, 0.95, 1);
    crown.translate(0, 5.4, 0);
    const cone = new THREE.ConeGeometry(4.1, 14, 6);
    cone.translate(0, 7.2, 0);
    const leaf = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    this.round = new THREE.InstancedMesh(crown, leaf, MAX_TREES);
    this.pointed = new THREE.InstancedMesh(cone, leaf, MAX_TREES);
    for (const mesh of [this.round, this.pointed]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
    }
    this.scene.add(this.sea, side, this.shelf, this.round, this.pointed);

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (event) => {
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture(event.pointerId);
      this.spin = false;
    });
    canvas.addEventListener("pointermove", (event) => {
      const at = this.pointers.get(event.pointerId);
      if (!at) return;
      const others = [...this.pointers].filter(([id]) => id !== event.pointerId);
      if (others.length > 0) {
        const other = others[0]![1];
        const before = Math.hypot(at.x - other.x, at.y - other.y);
        const now = Math.hypot(event.clientX - other.x, event.clientY - other.y);
        if (before > 4 && now > 4) this.zoom(before / now);
      } else {
        this.yaw -= (event.clientX - at.x) * 0.008;
        this.pitch = Math.max(0.16, Math.min(1.35, this.pitch + (event.clientY - at.y) * 0.006));
      }
      at.x = event.clientX;
      at.y = event.clientY;
      this.draw();
    });
    const up = (event: PointerEvent) => this.pointers.delete(event.pointerId);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.spin = false;
      this.zoom(Math.exp(event.deltaY * 0.0012));
      this.draw();
    }, { passive: false });
    canvas.addEventListener("webglcontextlost", () => { this.lost = true; });
    this.watch = new ResizeObserver(() => this.draw());
    this.watch.observe(canvas);
  }

  private zoom(factor: number): void {
    this.distance = Math.max(420, Math.min(2300, this.distance * factor));
  }

  show(city: CityState): void {
    const biome = city.gen?.biome ?? "temperate";
    this.chunks.rebuildAll(city);
    this.sea.material.color.setHex(SEA[biome] ?? SEA.temperate!);
    this.placeTrees(city);
    this.placeShelf(city);
    this.draw();
  }

  /** Bright shallow water around the coast and in lakes. */
  private placeShelf(city: CityState): void {
    const out: number[] = [];
    const h = CELL_SIZE / 2;
    for (let y = 1; y < city.height - 1; y += 1) {
      for (let x = 1; x < city.width - 1; x += 1) {
        const i = y * city.width + x;
        if (!isWater(city, i)) continue;
        let land = false;
        for (let dy = -1; dy <= 1 && !land; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!isWater(city, i + dy * city.width + dx)) { land = true; break; }
        if (!land) continue;
        const p = cellToWorld(city, x, y);
        out.push(p.x - h, -0.2, p.z - h, p.x - h, -0.2, p.z + h, p.x + h, -0.2, p.z + h, p.x - h, -0.2, p.z - h, p.x + h, -0.2, p.z + h, p.x + h, -0.2, p.z - h);
      }
    }
    this.shelf.geometry.dispose();
    this.shelf.geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  }

  /** Same rule as the game (grove, tree line), only simpler trees. */
  private placeTrees(city: CityState): void {
    const gen = city.gen;
    const forest = gen?.forest ?? 50;
    const seed = gen?.seed ?? 1;
    const biome = gen?.biome ?? "temperate";
    const line = snowLineOf(gen);
    const from = line * 0.46;
    const to = line - 1.4;
    const heights = computeVertexHeights(city);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const [light, dark] = LEAF[biome] ?? LEAF.temperate!;
    let round = 0;
    let pointed = 0;
    for (let y = 0; y < city.height; y += 1) {
      for (let x = 0; x < city.width; x += 1) {
        const i = y * city.width + x;
        if (isWater(city, i) || isBeach(city, i)) continue;
        const v = y * (city.width + 1) + x;
        const a = heights[v]!;
        const b = heights[v + 1]!;
        const d = heights[v + city.width + 1]!;
        const e = heights[v + city.width + 2]!;
        const h = (a + b + d + e) / 4;
        if (h >= to || Math.max(a, b, d, e) - Math.min(a, b, d, e) > 9) continue;
        const grove = natureCluster(x, y, seed);
        const fade = h <= from ? 1 : Math.max(0, 1 - (h - from) / Math.max(1, to - from));
        const limit = Math.min(94, forest * 0.74 * (grove > 0.56 ? 1.48 : grove > 0.42 ? 1 : grove > 0.3 ? 0.52 : 0.18)) * (0.14 + 0.86 * fade * fade);
        const roll = vegetationRoll(x, y, seed);
        if (roll >= limit) continue;
        const spot = cellToWorld(city, x, y);
        const size = 0.72 + ((x * 7 + y * 13) % 5) * 0.09;
        m.makeRotationY(x * 1.7 + y * 2.3).scale(new THREE.Vector3(size, size, size));
        m.setPosition(spot.x + ((x * 5 + y * 3) % 7) - 3, h - 0.6, spot.z + ((x * 3 + y * 11) % 7) - 3);
        const conifer = h > from * 0.82 || biome === "alpine" ? (x * 11 + y * 5) % 9 !== 0 : biome === "temperate" && (x * 3 + y * 7) % 4 === 0;
        const mesh = conifer ? this.pointed : this.round;
        const n = conifer ? pointed++ : round++;
        if (n >= MAX_TREES) continue;
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, c.setHex(conifer ? dark : light).offsetHSL(((roll % 7) - 3) * 0.006, 0, ((roll % 5) - 2) * 0.014));
      }
    }
    for (const [mesh, n] of [[this.round, round], [this.pointed, pointed]] as const) {
      mesh.count = Math.min(MAX_TREES, n);
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
    }
  }

  start(): void {
    if (this.frame) return;
    this.last = performance.now();
    const step = (now: number) => {
      this.frame = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (!this.spin) return;
      this.yaw += dt * 0.16;
      this.draw();
    };
    this.frame = requestAnimationFrame(step);
    this.draw();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** `yaw`/`pitch` in radians, `distance` in metres. */
  look(yaw: number, pitch: number, distance: number): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.distance = distance;
    this.spin = false;
    this.draw();
  }

  private draw(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w < 2 || h < 2 || this.lost) return;
    const ratio = this.renderer.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * ratio) || this.canvas.height !== Math.floor(h * ratio)) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    // Upright pictures are narrow: step back until the island fits
    const far = this.distance * Math.max(1, 1.28 / this.camera.aspect);
    const flat = Math.cos(this.pitch) * far;
    this.camera.position.set(Math.sin(this.yaw) * flat, this.lookY + Math.sin(this.pitch) * far, Math.cos(this.yaw) * flat);
    this.camera.lookAt(0, this.lookY, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.stop();
    this.watch.disconnect();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    this.ground.dispose();
    this.renderer.dispose();
  }
}
