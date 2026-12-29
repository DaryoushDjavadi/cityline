/** View "Wellen": signs over the surf breaks, a measuring staff with the height on every wave and the way the swell runs. */
import * as THREE from "three";
import { seaState, spotSurf, monsterSurf, compassName, WAVE_METRES, type IslandPlace, type SurfBreakSpot, type SwellState } from "../../../shared/src/index.ts";
import { SURF_WATER_Y, type SurfWaveSim } from "./surfWaves.ts";

export interface SpotReport {
  id: number;
  name: string;
  reef: string;
  metres: number;
  period: number;
  stars: number;
  wind: "glatt" | "ruhig" | "unruhig";
  /** Two hours from now. */
  trend: "steigt" | "bleibt" | "fällt";
  x: number;
  z: number;
}

export interface SeaReport {
  from: string;
  /** Map direction the swell travels to: +x = east, +z = south. */
  toX: number;
  toZ: number;
  spots: SpotReport[];
}

/** Name of the coast a break lies on: "Nordküste". */
export function coastName(spot: SurfBreakSpot): string {
  return compassName(-spot.shoreDirX, spot.shoreDirZ).replace(/en$/, "") + "küste";
}

export const metresText = (m: number): string => `${m.toFixed(1).replace(".", ",")} m`;

export function readSeaReport(sims: readonly SurfWaveSim[], sea: SwellState, place: IslandPlace, hours = Date.now() / 3_600_000): SeaReport {
  const later = seaState(place, hours + 2);
  return {
    from: sea.from,
    toX: sea.toX,
    toZ: sea.toZ,
    spots: sims.flatMap((sim, id) => {
      if (sim.calm) return [];
      const { spot, surf } = sim;
      let next = spotSurf(later, spot.shoreDirX, spot.shoreDirZ);
      if (sim.monster) next = monsterSurf(next);
      const change = (next.height - surf.height) * WAVE_METRES;
      return [{
        id, name: coastName(spot), reef: spot.style.name, metres: sim.metres, period: surf.period, stars: surf.stars,
        wind: surf.clean > 1.03 ? "glatt" as const : surf.clean < 0.9 ? "unruhig" as const : "ruhig" as const,
        trend: change > 0.25 ? "steigt" as const : change < -0.25 ? "fällt" as const : "bleibt" as const,
        x: spot.originX, z: spot.originZ,
      }];
    }),
  };
}

const PLUM = "#4a3a46";
const CREAM = "#f6ebd9";
const YELLOW = "#f5b83a";
const STRIPES = 480;
const ARROWS = 4 * 9;

function board(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false }));
  sprite.renderOrder = 21;
  sprite.userData.ratio = width / height;
  return sprite;
}

function plate(ctx: CanvasRenderingContext2D, w: number, h: number, fill: string, edge: string): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(3, 3, w - 6, h - 6, 12);
  ctx.fill();
  ctx.stroke();
}

/** The sign font only has capitals, "m" for metres comes from the other one. */
function height(ctx: CanvasRenderingContext2D, m: number, x: number, y: number, size: number, centre = false): void {
  const number = metresText(m).slice(0, -2);
  const big = `${size}px 'CL Sign', sans-serif`;
  const small = `700 ${Math.round(size * 0.8)}px 'CL Text', sans-serif`;
  ctx.textAlign = "left";
  ctx.font = small;
  const unit = ctx.measureText("m").width;
  ctx.font = big;
  const wide = ctx.measureText(number).width;
  const from = centre ? x - (wide + unit + size * 0.2) / 2 : x;
  ctx.fillText(number, from, y);
  ctx.font = small;
  ctx.fillText("m", from + wide + size * 0.2, y);
}

const star = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.fill();
};

function spotBoard(spot: SpotReport): THREE.Sprite {
  return board(340, 156, (ctx) => {
    plate(ctx, 340, 156, PLUM, YELLOW);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = CREAM;
    ctx.font = "26px 'CL Sign', sans-serif";
    ctx.fillText(spot.name, 18, 38, 304);
    ctx.fillStyle = YELLOW;
    height(ctx, spot.metres, 18, 86, 42);
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i < spot.stars ? YELLOW : "#7a6875";
      star(ctx, 222 + i * 23, 72, 11);
    }
    ctx.fillStyle = CREAM;
    ctx.font = "600 22px 'CL Text', sans-serif";
    ctx.fillText(`${spot.reef}, alle ${Math.round(spot.period)} s`, 18, 114, 304);
    ctx.fillText(`Wind ${spot.wind}, ${spot.trend === "bleibt" ? "bleibt so" : spot.trend}`, 18, 140, 304);
  });
}

/** Signs and arrows; costs nothing while it is off. */
export class SurfForecast {
  readonly group = new THREE.Group();
  /** Everything: picked as a view of the map. */
  on = false;
  /** Only the staffs on the waves of this break: while somebody waits out there on the board. */
  watch: SurfWaveSim | null = null;
  private readonly boards: { key: string; sprite: THREE.Sprite; sim: SurfWaveSim }[] = [];
  private readonly tags = new Map<number, THREE.Sprite[]>();
  private readonly busy = new Map<number, number>();
  private readonly shown = new Map<string, number>();
  private readonly stripes: THREE.InstancedMesh;
  private readonly arrows: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private look = 0;
  private time = 0;
  private ready = false;

  constructor() {
    this.group.name = "surf-forecast";
    this.group.visible = false;
    this.stripes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 1, 0.34).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, depthTest: false, depthWrite: false }), STRIPES);
    this.stripes.renderOrder = 19;
    const chevron = new THREE.Shape();
    chevron.moveTo(0, 3.2);
    chevron.lineTo(2.6, 0.4);
    chevron.lineTo(2.6, -1.8);
    chevron.lineTo(0, 1);
    chevron.lineTo(-2.6, -1.8);
    chevron.lineTo(-2.6, 0.4);
    chevron.closePath();
    // Tip towards +z when it lies flat
    const flat = new THREE.ShapeGeometry(chevron).rotateX(Math.PI / 2);
    this.arrows = new THREE.InstancedMesh(flat, new THREE.MeshBasicMaterial({ color: 0xf5b83a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), ARROWS);
    this.arrows.renderOrder = 6;
    for (const mesh of [this.stripes, this.arrows]) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = false;
      mesh.count = 0;
      this.group.add(mesh);
    }
    void document.fonts?.ready.then(() => { this.ready = true; });
  }

  update(dt: number, sims: readonly SurfWaveSim[], sea: SwellState, place: IslandPlace, camera: THREE.Camera | undefined): void {
    const open = (this.on || this.watch !== null) && this.ready && camera !== undefined;
    if (!open) {
      if (this.group.visible) this.clear();
      return;
    }
    this.group.visible = true;
    this.time = Math.max(0, this.time + dt);
    if ((this.look -= dt) <= 0 || (this.on && this.boards.length === 0)) {
      this.look = 1;
      this.paintBoards(this.on ? sims : [], sea, place);
    }
    const eye = camera.position;
    // Upright phone: the boards would be wider than the picture
    const narrow = Math.min(1, 0.35 + ((camera as THREE.PerspectiveCamera).aspect ?? 1) * 0.5);
    for (const { sprite, sim } of this.boards) {
      const { spot } = sim;
      const tall = sim.metres * 1.4 + 9;
      this.scale(sprite, eye, this.p.set(spot.originX, tall, spot.originZ), 0.115 * narrow, 3.4, 30);
    }
    this.paintWaves(this.on ? sims : [this.watch!], eye, 0.042 * Math.max(0.7, narrow));
    this.paintArrows(this.on ? sims : [], sea);
  }

  private scale(sprite: THREE.Sprite, eye: THREE.Vector3, at: THREE.Vector3, share: number, min: number, max: number): void {
    const size = Math.max(min, Math.min(max, eye.distanceTo(at) * share));
    sprite.position.copy(at);
    sprite.position.y += size * 0.5;
    sprite.scale.set(size * (sprite.userData.ratio as number), size, 1);
  }

  /** Drawn again only when the forecast says something else. */
  private paintBoards(sims: readonly SurfWaveSim[], sea: SwellState, place: IslandPlace): void {
    const { spots } = readSeaReport(sims, sea, place);
    const keep = new Set<string>();
    for (const spot of spots) {
      const key = JSON.stringify({ ...spot, metres: spot.metres.toFixed(1), period: Math.round(spot.period) });
      keep.add(key);
      if (this.boards.some((b) => b.key === key)) continue;
      const sprite = spotBoard(spot);
      this.group.add(sprite);
      this.boards.push({ key, sprite, sim: sims[spot.id]! });
    }
    for (let i = this.boards.length - 1; i >= 0; i -= 1) {
      if (keep.has(this.boards[i]!.key)) continue;
      this.drop(this.boards[i]!.sprite);
      this.boards.splice(i, 1);
    }
  }

  private drop(sprite: THREE.Sprite): void {
    this.group.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }

  /** Sign with a height in half metres, made once and used again. */
  private tag(half: number): THREE.Sprite {
    let list = this.tags.get(half);
    if (!list) this.tags.set(half, (list = []));
    const n = this.busy.get(half) ?? 0;
    this.busy.set(half, n + 1);
    let sprite = list[n];
    if (!sprite) {
      sprite = board(132, 56, (ctx) => {
        plate(ctx, 132, 56, CREAM, "#d9482c");
        ctx.fillStyle = PLUM;
        ctx.textBaseline = "alphabetic";
        height(ctx, half / 2, 66, 38, 28, true);
      });
      sprite.renderOrder = 20;
      list.push(sprite);
      this.group.add(sprite);
    }
    sprite.visible = true;
    return sprite;
  }

  private paintWaves(sims: readonly SurfWaveSim[], eye: THREE.Vector3, share: number): void {
    for (const list of this.tags.values()) for (const sprite of list) sprite.visible = false;
    this.busy.clear();
    let n = 0;
    this.q.identity();
    for (const sim of sims) {
      if (sim.calm) continue;
      const { spot } = sim;
      sim.waves.forEach((w, slot) => {
        if (!w.active || w.envelope < 0.25 || w.progress > 0.9) return;
        // On the green face, a bit ahead of where it breaks
        const half = spot.zoneLength * 0.5;
        const along = Math.max(-half, Math.min(half, w.peelAlong + spot.peelDir * 7));
        const at = sim.localToWorld(along, sim.crestDepth(w, along));
        const tall = sim.heightAt(at.x, at.z) - SURF_WATER_Y;
        if (tall < 0.8) return;
        const key = `${spot.originX}:${slot}`;
        let half2 = this.shown.get(key) ?? Math.round(tall * 2);
        if (Math.abs(tall * 2 - half2) > 0.7) half2 = Math.round(tall * 2);
        this.shown.set(key, half2);
        for (let k = 0; k < Math.min(20, Math.ceil(tall)); k += 1) {
          if (n >= STRIPES) return;
          // The colours belong to the number of the instance: red metres are the even ones
          this.m.compose(this.p.set(at.x, SURF_WATER_Y + k, at.z), this.q, this.s.set(1, Math.min(1, tall - k) || 0.01, 1));
          this.stripes.setMatrixAt(n, this.m);
          this.stripes.setColorAt(n, k % 2 ? CREAM_COLOR : RED_COLOR);
          n += 1;
        }
        this.scale(this.tag(half2), eye, this.p.set(at.x, SURF_WATER_Y + tall + 0.3, at.z), share, 0.9, 9);
      });
    }
    this.stripes.count = n;
    this.stripes.instanceMatrix.needsUpdate = true;
    if (this.stripes.instanceColor) this.stripes.instanceColor.needsUpdate = true;
  }

  /** Out at sea they point where the swell runs, near the reef where the waves turn to the beach. */
  private paintArrows(sims: readonly SurfWaveSim[], sea: SwellState): void {
    let n = 0;
    for (const sim of sims) {
      if (sim.calm) continue;
      const { spot } = sim;
      for (let lane = -1; lane <= 1; lane += 1) for (let k = 0; k < 3; k += 1) {
        if (n >= ARROWS) break;
        const t = (k + ((this.time * 0.16) % 1)) / 3;
        const far = 1 - t;
        const at = sim.localToWorld(lane * spot.zoneLength * 0.3, -spot.zoneDepth * 0.5 - 12 - far * 42);
        const dx = spot.shoreDirX + sea.toX * far * 1.3;
        const dz = spot.shoreDirZ + sea.toZ * far * 1.3;
        const size = Math.sin(t * Math.PI) * (1 + sim.metres * 0.07);
        this.m.compose(this.p.set(at.x, 0.75, at.z), this.q.setFromAxisAngle(this.up, Math.atan2(dx, dz)), this.s.setScalar(Math.max(0.001, size)));
        this.arrows.setMatrixAt(n, this.m);
        n += 1;
      }
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
  }

  private clear(): void {
    this.group.visible = false;
    this.look = 0;
    for (const { sprite } of this.boards) this.drop(sprite);
    this.boards.length = 0;
    for (const list of this.tags.values()) for (const sprite of list) this.drop(sprite);
    this.tags.clear();
    this.shown.clear();
  }
}

const RED_COLOR = new THREE.Color(0xd9482c);
const CREAM_COLOR = new THREE.Color(0xf6ebd9);
