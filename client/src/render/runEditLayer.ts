/** What the player sees while shaping a ski run: the line on the snow, its points, and the arrow for the height. */
import * as THREE from "three";
import { runPath, sampleLiveTerrainHeight, type CityState, type RunPoints } from "../../../shared/src/index.ts";
import { ARROW_UP } from "../ui/runBuilder.ts";

/** Size of a point on the screen in pixels. */
const KNOB = 40;

function face(draw: (pen: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  draw(canvas.getContext("2d")!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function knobFace(text: string, chosen: boolean, end: boolean): THREE.CanvasTexture {
  return face((pen) => {
    pen.beginPath();
    pen.arc(64, 64, 52, 0, Math.PI * 2);
    pen.fillStyle = chosen ? "#f2b632" : end ? "#d9482c" : "#fbf3e2";
    pen.fill();
    pen.lineWidth = 10;
    pen.strokeStyle = "#382d36";
    pen.stroke();
    pen.fillStyle = end && !chosen ? "#ffffff" : "#382d36";
    pen.font = "800 56px \"CL Text\", system-ui, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, 64, 68);
  });
}

function arrowFace(): THREE.CanvasTexture {
  return face((pen) => {
    pen.beginPath();
    pen.moveTo(64, 6);
    pen.lineTo(106, 48);
    pen.lineTo(80, 48);
    pen.lineTo(80, 80);
    pen.lineTo(106, 80);
    pen.lineTo(64, 122);
    pen.lineTo(22, 80);
    pen.lineTo(48, 80);
    pen.lineTo(48, 48);
    pen.lineTo(22, 48);
    pen.closePath();
    pen.fillStyle = "#f2b632";
    pen.fill();
    pen.lineWidth = 9;
    pen.lineJoin = "round";
    pen.strokeStyle = "#382d36";
    pen.stroke();
  });
}

export class RunEditLayer {
  readonly group = new THREE.Group();
  private readonly lineMat = new THREE.MeshBasicMaterial({ color: 0xd9482c, transparent: true, opacity: 0.85, depthTest: false });
  private readonly faces = new Map<string, THREE.CanvasTexture>();
  private line: THREE.Mesh | null = null;
  private knobs: THREE.Sprite[] = [];
  private arrow: THREE.Sprite | null = null;

  /** Heights are read from the ground as it lies now; a raised point shows its new height already while it is dragged. */
  show(city: CityState | null, points: RunPoints | null, chosen: number, laid: RunPoints | null, camera: THREE.PerspectiveCamera, high: number, flat: boolean | { names: string[]; path: { x: ArrayLike<number>; z: ArrayLike<number>; yaw: ArrayLike<number>; loop?: boolean } } = false): void {
    this.clear();
    if (!city || !points) return;
    const own = typeof flat === "object" ? flat : null;
    const path = own ? own.path : points.length > 3 ? runPath(points) : { x: [], z: [], yaw: [] };
    const count = path.x.length;
    // A flat ribbon lies on the snow and stays visible from above
    const pos = new Float32Array(count * 6);
    const index: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const c = Math.cos(path.yaw[i]!) * 0.9;
      const s = Math.sin(path.yaw[i]!) * 0.9;
      const x = path.x[i]!;
      const z = path.z[i]!;
      const y = sampleLiveTerrainHeight(city, x, z) + 0.6;
      pos.set([x + c, y, z - s, x - c, y, z + s], i * 6);
      if (i < count - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    if (own?.path.loop && count > 2) {
      const end = (count - 1) * 2;
      index.push(end, end + 1, 0, end + 1, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(index);
    this.lineMat.side = THREE.DoubleSide;
    this.line = new THREE.Mesh(geo, this.lineMat);
    this.line.renderOrder = 38;
    this.line.frustumCulled = false;
    this.group.add(this.line);
    const last = points.length / 3 - 1;
    const size = (px: number): number => (px * 2 * Math.tan((camera.fov * Math.PI) / 360)) / high;
    for (let i = 0; i <= last; i += 1) {
      const name = own ? own.names[i]! : i === 0 ? "S" : i === last ? "Z" : String(i);
      const key = name + (i === chosen ? "!" : "");
      if (!this.faces.has(key)) this.faces.set(key, knobFace(name, i === chosen, own ? name === "H" : i === 0 || i === last));
      const knob = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.faces.get(key)!, sizeAttenuation: false, depthTest: false, transparent: true }));
      knob.position.copy(knobAt(city, points, i, laid));
      knob.scale.setScalar(size(i === chosen ? KNOB + 8 : KNOB));
      knob.renderOrder = i === chosen ? 41 : 40;
      this.knobs.push(knob);
      this.group.add(knob);
      if (i !== chosen || flat) continue;
      if (!this.faces.has("arrow")) this.faces.set("arrow", arrowFace());
      this.arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.faces.get("arrow")!, sizeAttenuation: false, depthTest: false, transparent: true }));
      this.arrow.position.copy(knob.position);
      this.arrow.scale.setScalar(size(KNOB));
      this.arrow.center.set(0.5, 0.5 - ARROW_UP / KNOB);
      this.arrow.renderOrder = 42;
      this.group.add(this.arrow);
    }
  }

  private clear(): void {
    if (this.line) {
      this.group.remove(this.line);
      this.line.geometry.dispose();
      this.line = null;
    }
    for (const sprite of [...this.knobs, ...(this.arrow ? [this.arrow] : [])]) {
      this.group.remove(sprite);
      sprite.material.dispose();
    }
    this.knobs = [];
    this.arrow = null;
  }
}

/** Where point `i` stands: on the snow, higher by what is being added right now. */
export function knobAt(city: CityState, points: RunPoints, i: number, laid: RunPoints | null): THREE.Vector3 {
  const x = points[i * 3]!;
  const z = points[i * 3 + 1]!;
  const same = laid !== null && laid.length === points.length;
  return new THREE.Vector3(x, sampleLiveTerrainHeight(city, x, z) + 1 + (same ? points[i * 3 + 2]! - laid[i * 3 + 2]! : 0), z);
}
