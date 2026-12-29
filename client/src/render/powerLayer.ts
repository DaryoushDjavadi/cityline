/** Electricity to look at: turning wind wheels, light running along the cables, and a sign over every plant. */
import * as THREE from "three";
import {
  cellCoords, cellToWorld, inBounds, isLine, isPlant, isRoad, PLANTS, POWER_BIT, powerBook, powerNet, ServiceKind, windAt, windDirAt, type CityState,
} from "../../../shared/src/index.ts";
import { buildRotorGeometry, buildWindHeadGeometry } from "./models.ts";

const MILLS = 48;
const EDGES = 2600;
const SIGNS = 40;
export const MILL_HUB = 15.4;
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

interface Edge { from: number; to: number; mine: boolean; far: number }

/** Ways of the current from the plants outwards. `pick` = only light up what this plant feeds first. */
export function powerWays(city: CityState, pick: number): Edge[] {
  const out: Edge[] = [];
  const net = powerNet(city);
  const seen = new Int32Array(city.width * city.height).fill(-1);
  const queue: number[] = [];
  for (const plant of net.plants) {
    seen[plant.cell] = plant.cell;
    queue.push(plant.cell);
  }
  const far = new Uint16Array(seen.length);
  const carries = (i: number): boolean => (city.utility[i]! & POWER_BIT) !== 0 && (isLine(city, i) || city.services[i] === ServiceKind.Lamp || isPlant(city.services[i]));
  for (let head = 0; head < queue.length && out.length < EDGES; head += 1) {
    const at = queue[head]!;
    const { x, y } = cellCoords(city, at);
    const plant = isPlant(city.services[at]);
    // A cable on the sea bed leads from the plants in the water to the shore
    const wet = plant && city.terrain[at] === 1;
    const near: number[] = [];
    if (wet) {
      let best = -1;
      let dist = 99;
      for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) {
        if (!inBounds(city, x + dx, y + dy)) continue;
        const i = (y + dy) * city.width + x + dx;
        if (i !== at && carries(i) && !isPlant(city.services[i]) && Math.hypot(dx, dy) < dist) { best = i; dist = Math.hypot(dx, dy); }
      }
      if (best >= 0) near.push(best);
    } else for (const [dx, dy] of AROUND) if (inBounds(city, x + dx, y + dy)) near.push((y + dy) * city.width + x + dx);
    near.forEach((next, k) => {
      if (seen[next]! >= 0 || (city.utility[next]! & POWER_BIT) === 0) return;
      const line = carries(next);
      if (line && k > 3 && !plant) return;
      if (!line && (isRoad(city, next) || (city.levels[next] === 0 && city.services[next] === ServiceKind.None))) return;
      seen[next] = seen[at]!;
      far[next] = far[at]! + 1;
      out.push({ from: at, to: next, mine: pick < 0 || seen[at] === pick, far: far[next]! });
      // From house to house as well: that is how the net really works
      queue.push(next);
    });
  }
  return out;
}

export class PowerLayer {
  readonly group = new THREE.Group();
  private readonly mills = new THREE.Group();
  private readonly rotors: THREE.InstancedMesh;
  private readonly heads: THREE.InstancedMesh;
  private millCells: { x: number; y: number; z: number; share: number; phase: number }[] = [];
  private turn = 0;
  private readonly flow: THREE.Mesh;
  private readonly flowGeo = new THREE.InstancedBufferGeometry();
  private readonly flowMat: THREE.ShaderMaterial;
  private readonly signs: { sprite: THREE.Sprite; canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; text: string }[] = [];
  private stamp = "";
  private millStamp = "";
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(private readonly heightOf: (index: number) => number) {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    this.rotors = new THREE.InstancedMesh(buildRotorGeometry(), paint, MILLS);
    this.heads = new THREE.InstancedMesh(buildWindHeadGeometry(), paint, MILLS);
    for (const mesh of [this.rotors, this.heads]) {
      mesh.count = 0;
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.mills.add(mesh);
    }
    const quad = new THREE.PlaneGeometry(1, 1);
    this.flowGeo.index = quad.index;
    this.flowGeo.setAttribute("position", quad.getAttribute("position"));
    this.flowGeo.setAttribute("aFrom", new THREE.InstancedBufferAttribute(new Float32Array(EDGES * 3), 3));
    this.flowGeo.setAttribute("aTo", new THREE.InstancedBufferAttribute(new Float32Array(EDGES * 3), 3));
    this.flowGeo.setAttribute("aKind", new THREE.InstancedBufferAttribute(new Float32Array(EDGES * 2), 2));
    this.flowGeo.instanceCount = 0;
    // The graphics card moves the lights, nothing is counted per frame
    this.flowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { uTime: { value: 0 }, uSpeed: { value: 1 } },
      vertexShader: `
        attribute vec3 aFrom; attribute vec3 aTo; attribute vec2 aKind;
        uniform float uTime; uniform float uSpeed;
        varying vec2 vAt; varying float vMine;
        void main() {
          float t = fract(uTime * uSpeed);
          vec3 way = aTo - aFrom;
          vec4 mid = viewMatrix * vec4(aFrom + way * t, 1.0);
          vec4 tail = viewMatrix * vec4(aFrom + way * t - normalize(way + vec3(0.0001)) * 1.6, 1.0);
          vec2 along = mid.xy - tail.xy;
          float len = max(length(along), 0.0001);
          along /= len;
          float wide = clamp(-mid.z * 0.008, 0.55, 2.6) * mix(0.62, 1.0, aKind.x);
          mid.xy += along * position.x * (wide + len) + vec2(-along.y, along.x) * position.y * wide;
          vAt = position.xy * 2.0; vMine = aKind.x;
          gl_Position = projectionMatrix * mid;
        }`,
      fragmentShader: `
        varying vec2 vAt; varying float vMine;
        void main() {
          float d = length(vAt);
          float core = 1.0 - smoothstep(0.25, 0.5, d);
          float halo = 1.0 - smoothstep(0.3, 1.0, d);
          float a = max(core, halo * 0.5) * mix(0.4, 1.0, vMine);
          if (a < 0.02) discard;
          gl_FragColor = vec4(mix(vec3(0.96, 0.62, 0.14), vec3(1.0, 0.95, 0.72), core), a);
        }`,
    });
    this.flow = new THREE.Mesh(this.flowGeo, this.flowMat);
    this.flow.frustumCulled = false;
    this.flow.renderOrder = 28;
    this.flow.visible = false;
    this.group.add(this.mills, this.flow);
  }

  /** Something was built or the ground moved: where do the wind wheels stand? */
  place(city: CityState): void {
    this.millCells = [];
    for (const plant of powerNet(city).plants) {
      if (plant.kind !== ServiceKind.WindTurbine || this.millCells.length >= MILLS) continue;
      const { x, y } = cellCoords(city, plant.cell);
      const w = cellToWorld(city, x, y);
      this.millCells.push({ x: w.x, y: this.heightOf(plant.cell) + MILL_HUB, z: w.z, share: plant.site, phase: (plant.cell * 2.4) % 6.28 });
    }
    this.millStamp = "";
    this.stamp = "";
  }

  update(dt: number, city: CityState, time: number, show: boolean, pick: number): void {
    if (this.millCells.length > 0) {
      const wind = windAt(city.tick);
      this.turn += dt * wind * 1.9;
      const yaw = windDirAt(city.tick);
      this.millCells.forEach((mill, i) => {
        this.p.set(mill.x, mill.y, mill.z);
        const at = Math.round(yaw * 200);
        if (this.millStamp !== `${at}`) this.heads.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e.set(0, Math.PI / 2 - yaw, 0, "YXZ")), this.one));
        this.rotors.setMatrixAt(i, this.m.compose(this.p, this.q.setFromEuler(this.e.set(0, Math.PI / 2 - yaw, this.turn * (0.55 + mill.share * 0.6) + mill.phase, "YXZ")), this.one));
      });
      const at = `${Math.round(yaw * 200)}`;
      if (this.millStamp !== at) this.heads.instanceMatrix.needsUpdate = true;
      this.millStamp = at;
      this.rotors.instanceMatrix.needsUpdate = true;
    }
    this.rotors.count = this.heads.count = this.millCells.length;
    this.mills.visible = this.millCells.length > 0;
    this.flow.visible = show;
    if (!show) {
      for (const sign of this.signs) sign.sprite.visible = false;
      this.stamp = "";
      return;
    }
    this.flowMat.uniforms.uTime!.value = time % 1000;
    const book = powerBook(city);
    const stamp = `${city.revision}:${pick}:${book.shed}`;
    if (stamp !== this.stamp) {
      this.stamp = stamp;
      this.layFlow(city, pick);
    }
    this.paintSigns(city, book, pick);
  }

  private layFlow(city: CityState, pick: number): void {
    const ways = powerWays(city, isPlant(city.services[pick] ?? 0) ? pick : -1);
    const from = this.flowGeo.getAttribute("aFrom") as THREE.InstancedBufferAttribute;
    const to = this.flowGeo.getAttribute("aTo") as THREE.InstancedBufferAttribute;
    const kind = this.flowGeo.getAttribute("aKind") as THREE.InstancedBufferAttribute;
    const put = (attr: THREE.InstancedBufferAttribute, i: number, cell: number): void => {
      const { x, y } = cellCoords(city, cell);
      const w = cellToWorld(city, x, y);
      attr.setXYZ(i, w.x, Math.max(0, this.heightOf(cell)) + 1.3, w.z);
    };
    ways.forEach((way, i) => {
      put(from, i, way.from);
      put(to, i, way.to);
      kind.setXY(i, way.mine ? 1 : 0, way.far);
    });
    from.needsUpdate = to.needsUpdate = kind.needsUpdate = true;
    this.flowGeo.instanceCount = ways.length;
    this.flowMat.uniforms.uSpeed!.value = 1.1;
  }

  private paintSigns(city: CityState, book: ReturnType<typeof powerBook>, pick: number): void {
    const list = [
      ...book.plants.map((plant) => ({ cell: plant.cell, kind: plant.kind, text: `${PLANTS[plant.kind]!.label} ${plant.out}` })),
      ...(book.battery.count > 0 ? powerNet(city).batteries.map((cell) => ({ cell, kind: ServiceKind.Battery as number, text: `Speicher ${Math.round((book.battery.charge / book.battery.max) * 100)} %` })) : []),
    ].sort((a, b) => Number(b.cell === pick) - Number(a.cell === pick)).slice(0, SIGNS);
    while (this.signs.length < list.length) {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 72;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
      sprite.renderOrder = 30;
      this.group.add(sprite);
      this.signs.push({ sprite, canvas, tex, text: "" });
    }
    this.signs.forEach((sign, i) => {
      const item = list[i];
      sign.sprite.visible = !!item;
      if (!item) return;
      const { x, y } = cellCoords(city, item.cell);
      const w = cellToWorld(city, x, y);
      const mine = item.cell === pick;
      const size = mine ? 0.052 : 0.04;
      sign.sprite.position.set(w.x, Math.max(0, this.heightOf(item.cell)) + (item.kind === ServiceKind.WindTurbine ? 23 : 14), w.z);
      sign.sprite.scale.set(size * (256 / 72), size, 1);
      const text = `${mine ? "!" : ""}${item.text}`;
      if (text === sign.text) return;
      sign.text = text;
      const c = sign.canvas.getContext("2d");
      if (!c) return;
      c.clearRect(0, 0, 256, 72);
      c.fillStyle = mine ? "#f5b83a" : "#f6ebd9";
      c.beginPath();
      c.roundRect(3, 3, 250, 58, 18);
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = "#5b4c58";
      c.stroke();
      c.fillStyle = "#3c3039";
      c.font = "700 34px 'Barlow Semi Condensed', 'Arial Narrow', sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(item.text, 128, 34, 232);
      sign.tex.needsUpdate = true;
    });
  }

  /** Lights flicker before a quarter goes dark. 1 = steady. */
  static flicker(city: CityState, time: number): number {
    if (powerBook(city).mood !== "flicker") return 1;
    const beat = Math.sin(time * 23) * Math.sin(time * 7.3 + 1) + Math.sin(time * 41) * 0.35;
    return beat > 0.55 ? 0.25 : beat > 0.2 ? 0.7 : 1;
  }
}
