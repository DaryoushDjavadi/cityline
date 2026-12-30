/**
 * Toggleable 3D wave debug & test overlays (hidden by default, zero cost when off).
 * - Water coordinate grid conforming to live wave surface
 * - Automatic reference buoys + player-placeable custom buoys (client-side only, never saved)
 * - Peel point & reef section markers + live phase/height readout
 * - Cross-section Catmull-Rom spline curves & 15 control-point keyframes per section
 */
import * as THREE from "three";
import { sectionAt, type SurfSectionKind } from "../../../shared/src/index.ts";
import {
  CP,
  ROWS,
  SEG_CROSS,
  SURF_WATER_Y,
  WAVE_SLOTS,
  crestScale,
  makeWaveColumn,
  mixPoints,
  wavePhaseOf,
  type SurfWaveInstance,
  type SurfWaveSim,
  type WavePhaseKind,
} from "./surfWaves.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { softDotTexture } from "./softDot.ts";

export interface WaveDebugConfig {
  grid: boolean;
  buoys: boolean;
  markers: boolean;
  splines: boolean;
  placeBuoy: boolean;
}

export interface WaveDebugReadout {
  reef: string;
  phase: WavePhaseKind;
  phaseLabel: string;
  height: number;
  progress: number;
  section: SurfSectionKind;
  sectionLabel: string;
  peelSpeed: number;
  thrown: number;
  customBuoys: number;
}

export const PHASE_LABELS: Record<WavePhaseKind, string> = {
  swell: "Aufbau",
  steepen: "Steilen",
  breaking: "Brechen",
  whitewater: "Weißwasser",
  decay: "Auslaufen",
};

export const SECTION_LABELS: Record<SurfSectionKind, string> = {
  takeoff: "Takeoff",
  wall: "Wand",
  barrel: "Barrel",
  bowl: "Bowl",
};

const SECTION_COLORS: Record<SurfSectionKind, number> = {
  takeoff: 0xf5b83a, // Sonnengelb
  wall: 0x2f9c9c,    // Petrol
  barrel: 0xd9482c,  // Ziegelrot
  bowl: 0xe8652d,    // Dachorange
};

/** Flat water reference grid (rebuilt only when spot changes — zero per-frame work). */
const GRID_ALONG_LINES = 13;
const GRID_DEPTH_LINES = 9;
const GRID_SEGMENTS = GRID_ALONG_LINES + GRID_DEPTH_LINES;

/** Automatic reference buoys per spot & max player-placed custom buoys. */
const AUTO_BUOY_SLOTS = 6;
const MAX_CUSTOM_BUOYS = 24;

/** Cross-section spline slices along the dominant wave (relative to peelAlong, in crest-scaled metres). */
const SPLINE_OFFSETS = [22, 10, 2, -4, -12, -22, -36] as const;
const SPLINE_COUNT = SPLINE_OFFSETS.length;
const SPLINE_CREST_SEGS = SPLINE_COUNT - 1;

const MAX_SECTION_BARS = 8;

interface BuoyParts {
  baseGeo: THREE.BufferGeometry;
  ringGeo: THREE.BufferGeometry;
  mastGeo: THREE.BufferGeometry;
  topGeo: THREE.BufferGeometry;
}

function buildBuoyMesh(parts: BuoyParts, bodyMat: THREE.Material, stripeMat: THREE.Material, beaconMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(parts.baseGeo, bodyMat);
  base.position.y = 0.1;
  const ring = new THREE.Mesh(parts.ringGeo, stripeMat);
  ring.position.y = 0.38;
  const mast = new THREE.Mesh(parts.mastGeo, stripeMat);
  mast.position.y = 0.85;
  const top = new THREE.Mesh(parts.topGeo, beaconMat);
  top.position.y = 1.35;
  g.add(base, ring, mast, top);
  if (scale !== 1) g.scale.setScalar(scale);
  return g;
}

export class WaveDebugOverlay {
  readonly group = new THREE.Group();
  readonly config: WaveDebugConfig = {
    grid: false,
    buoys: false,
    markers: false,
    splines: false,
    placeBuoy: false,
  };

  private built = false;
  private lastGridSpot: SurfWaveSim["spot"] | null = null;
  private lastSectionSpot: SurfWaveSim["spot"] | null = null;
  private readonly col = makeWaveColumn();
  private readonly customCoords: { x: number; z: number }[] = [];

  // Grid
  private gridGroup = new THREE.Group();
  private gridPos!: THREE.BufferAttribute;
  private gridCol!: THREE.BufferAttribute;

  // Buoys
  private buoyGroup = new THREE.Group();
  private autoBuoys: THREE.Group[] = [];
  private customBuoys: THREE.Group[] = [];

  // Peel & section markers
  private markerGroup = new THREE.Group();
  private peelMarkers: { group: THREE.Group; stem: THREE.Mesh; head: THREE.Mesh; arrow: THREE.Mesh }[] = [];
  private sectionLinesPos!: THREE.BufferAttribute;
  private sectionLinesCol!: THREE.BufferAttribute;

  // Splines & control points
  private splineGroup = new THREE.Group();
  private curvePos!: THREE.BufferAttribute;
  private polyPos!: THREE.BufferAttribute;
  private crestPos!: THREE.BufferAttribute;
  private cpPos!: THREE.BufferAttribute;
  private cpCol!: THREE.BufferAttribute;

  constructor() {
    this.group.name = "wave-debug-overlay";
    this.group.visible = false;
  }

  get anyActive(): boolean {
    return this.config.grid || this.config.buoys || this.config.markers || this.config.splines || this.customCoords.length > 0;
  }

  get customBuoyCount(): number {
    return this.customCoords.length;
  }

  setConfig(patch: Partial<WaveDebugConfig>): void {
    Object.assign(this.config, patch);
    if (this.anyActive) this.ensureBuilt();
    this.group.visible = this.anyActive;
  }

  toggleAll(on: boolean): void {
    this.config.grid = on;
    this.config.buoys = on;
    this.config.markers = on;
    this.config.splines = on;
    if (!on) this.config.placeBuoy = false;
    if (this.anyActive) this.ensureBuilt();
    this.group.visible = this.anyActive;
  }

  /** Place a client-side custom buoy at world (x, z). Never persisted to city save data. */
  addCustomBuoy(x: number, z: number): number {
    if (this.customCoords.length >= MAX_CUSTOM_BUOYS) this.customCoords.shift();
    this.customCoords.push({ x, z });
    this.config.buoys = true;
    this.ensureBuilt();
    this.group.visible = true;
    return this.customCoords.length;
  }

  clearCustomBuoys(): void {
    this.customCoords.length = 0;
    for (const b of this.customBuoys) b.visible = false;
    this.group.visible = this.anyActive;
  }

  private ensureBuilt(): void {
    if (this.built) return;
    this.built = true;

    // 1. Water Grid
    const gGeo = new THREE.BufferGeometry();
    this.gridPos = new THREE.BufferAttribute(new Float32Array(GRID_SEGMENTS * 2 * 3), 3);
    this.gridCol = new THREE.BufferAttribute(new Float32Array(GRID_SEGMENTS * 2 * 3), 3);
    gGeo.setAttribute("position", this.gridPos);
    gGeo.setAttribute("color", this.gridCol);
    const gMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });
    const gLines = new THREE.LineSegments(gGeo, gMat);
    gLines.frustumCulled = false;
    gLines.renderOrder = 8;
    this.gridGroup.add(gLines);
    this.group.add(this.gridGroup);

    // 2. Buoys (shared geometries & materials for instant GPU/mobile performance)
    const parts: BuoyParts = {
      baseGeo: new THREE.CylinderGeometry(0.46, 0.38, 0.42, 10),
      ringGeo: new THREE.CylinderGeometry(0.36, 0.42, 0.24, 10),
      mastGeo: new THREE.CylinderGeometry(0.05, 0.06, 0.85, 6),
      topGeo: new THREE.OctahedronGeometry(0.22, 0),
    };
    const autoBodyMat = new THREE.MeshBasicMaterial({ color: 0x2f9c9c });
    const cremeMat = new THREE.MeshBasicMaterial({ color: 0xfaf6ee });
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xf5b83a });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xd9482c });
    for (let i = 0; i < AUTO_BUOY_SLOTS; i += 1) {
      const b = buildBuoyMesh(parts, autoBodyMat, cremeMat, goldMat, 1.0);
      b.visible = false;
      this.autoBuoys.push(b);
      this.buoyGroup.add(b);
    }
    for (let i = 0; i < MAX_CUSTOM_BUOYS; i += 1) {
      const b = buildBuoyMesh(parts, goldMat, redMat, cremeMat, 1.15);
      b.visible = false;
      this.customBuoys.push(b);
      this.buoyGroup.add(b);
    }
    this.group.add(this.buoyGroup);

    // 3. Peel Point & Section Markers
    const peelStemMat = new THREE.MeshBasicMaterial({ color: 0xfaf6ee });
    const peelHeadMat = new THREE.MeshBasicMaterial({ color: 0xd9482c });
    const peelArrowMat = new THREE.MeshBasicMaterial({ color: 0xf5b83a });
    const stemGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6);
    const headGeo = new THREE.SphereGeometry(0.55, 10, 8);
    const arrowGeo = new THREE.ConeGeometry(0.38, 1.4, 8);
    arrowGeo.rotateZ(-Math.PI / 2);
    for (let i = 0; i < WAVE_SLOTS; i += 1) {
      const g = new THREE.Group();
      const stem = new THREE.Mesh(stemGeo, peelStemMat);
      const head = new THREE.Mesh(headGeo, peelHeadMat);
      const arrow = new THREE.Mesh(arrowGeo, peelArrowMat);
      g.add(stem, head, arrow);
      g.visible = false;
      this.peelMarkers.push({ group: g, stem, head, arrow });
      this.markerGroup.add(g);
    }
    const sGeo = new THREE.BufferGeometry();
    this.sectionLinesPos = new THREE.BufferAttribute(new Float32Array(MAX_SECTION_BARS * 2 * 3), 3);
    this.sectionLinesCol = new THREE.BufferAttribute(new Float32Array(MAX_SECTION_BARS * 2 * 3), 3);
    sGeo.setAttribute("position", this.sectionLinesPos);
    sGeo.setAttribute("color", this.sectionLinesCol);
    const sLines = new THREE.LineSegments(sGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
    sLines.frustumCulled = false;
    sLines.renderOrder = 9;
    this.markerGroup.add(sLines);
    this.group.add(this.markerGroup);

    // 4. Cross-section Catmull-Rom Splines & 15 Control Points
    const curveGeo = new THREE.BufferGeometry();
    this.curvePos = new THREE.BufferAttribute(new Float32Array(SPLINE_COUNT * SEG_CROSS * 2 * 3), 3);
    curveGeo.setAttribute("position", this.curvePos);
    const curveLines = new THREE.LineSegments(curveGeo, new THREE.LineBasicMaterial({ color: 0xfaf6ee, transparent: true, opacity: 0.95, depthWrite: false }));
    curveLines.frustumCulled = false;
    curveLines.renderOrder = 10;

    const polyGeo = new THREE.BufferGeometry();
    this.polyPos = new THREE.BufferAttribute(new Float32Array(SPLINE_COUNT * (CP - 1) * 2 * 3), 3);
    polyGeo.setAttribute("position", this.polyPos);
    const polyLines = new THREE.LineSegments(polyGeo, new THREE.LineBasicMaterial({ color: 0xf5b83a, transparent: true, opacity: 0.55, depthWrite: false }));
    polyLines.frustumCulled = false;
    polyLines.renderOrder = 9;

    const crestGeo = new THREE.BufferGeometry();
    this.crestPos = new THREE.BufferAttribute(new Float32Array(SPLINE_CREST_SEGS * 2 * 3), 3);
    crestGeo.setAttribute("position", this.crestPos);
    const crestLines = new THREE.LineSegments(crestGeo, new THREE.LineBasicMaterial({ color: 0xd9482c, transparent: true, opacity: 0.92, depthWrite: false }));
    crestLines.frustumCulled = false;
    crestLines.renderOrder = 10;

    const cpGeo = new THREE.BufferGeometry();
    this.cpPos = new THREE.BufferAttribute(new Float32Array(SPLINE_COUNT * CP * 3), 3);
    this.cpCol = new THREE.BufferAttribute(new Float32Array(SPLINE_COUNT * CP * 3), 3);
    cpGeo.setAttribute("position", this.cpPos);
    cpGeo.setAttribute("color", this.cpCol);
    const cpMat = new THREE.PointsMaterial({
      size: 0.95,
      map: typeof document !== "undefined" ? softDotTexture() : null,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const cpPoints = new THREE.Points(cpGeo, cpMat);
    cpPoints.frustumCulled = false;
    cpPoints.renderOrder = 11;

    this.splineGroup.add(polyLines, curveLines, crestLines, cpPoints);
    this.group.add(this.splineGroup);
  }

  private dominantWave(sim: SurfWaveSim): SurfWaveInstance | null {
    let best: SurfWaveInstance | null = null;
    let bestScore = -1;
    for (const w of sim.waves) {
      if (!w.active || w.fade <= 0.01) continue;
      // Prefer waves actively breaking over the reef (progress ~0.15..0.95)
      const mid = 1 - Math.min(1, Math.abs(w.progress - 0.52) / 0.8);
      const score = w.envelope * (0.4 + 0.6 * mid);
      if (score > bestScore) {
        bestScore = score;
        best = w;
      }
    }
    return best;
  }

  /** Compute live debug readout for the given spot (no allocations except small return object). */
  readout(sim: SurfWaveSim | null): WaveDebugReadout | null {
    if (!sim) return null;
    const w = this.dominantWave(sim);
    if (!w) {
      return {
        reef: sim.spot.style.name,
        phase: "swell",
        phaseLabel: "Ruhig",
        height: 0,
        progress: 0,
        section: "takeoff",
        sectionLabel: SECTION_LABELS.takeoff,
        peelSpeed: 0,
        thrown: 0,
        customBuoys: this.customCoords.length,
      };
    }
    const phase = wavePhaseOf(w);
    const sec = sectionAt(sim.spot.style, w.ride);
    const alive = sim.shapeColumn(w, w.peelAlong - sim.spot.peelDir * 4 * crestScale(w.peakHeight), this.col);
    return {
      reef: sim.spot.style.name,
      phase,
      phaseLabel: PHASE_LABELS[phase],
      height: w.peakHeight * w.envelope * sec.height,
      progress: Math.max(0, Math.min(1, (w.progress + 0.72) / (1.32 + 0.72))),
      section: sec.kind,
      sectionLabel: SECTION_LABELS[sec.kind],
      peelSpeed: Math.abs(w.peelSpeed),
      thrown: alive ? this.col.thrown : 0,
      customBuoys: this.customCoords.length,
    };
  }

  /** Update visible overlays in place. Zero cost when all overlays are off. */
  update(sim: SurfWaveSim | null): void {
    if (!this.anyActive || !sim) {
      this.group.visible = false;
      return;
    }
    this.ensureBuilt();
    this.group.visible = true;

    this.gridGroup.visible = this.config.grid;
    if (this.config.grid) this.updateGrid(sim);

    const showBuoys = this.config.buoys || this.customCoords.length > 0;
    this.buoyGroup.visible = showBuoys;
    if (showBuoys) this.updateBuoys(sim);

    this.markerGroup.visible = this.config.markers;
    if (this.config.markers) this.updateMarkers(sim);

    this.splineGroup.visible = this.config.splines;
    if (this.config.splines) this.updateSplines(sim);
  }

  private updateGrid(sim: SurfWaveSim): void {
    const spot = sim.spot;
    if (this.lastGridSpot === spot) return;
    this.lastGridSpot = spot;
    const halfA = spot.zoneLength * 0.62;
    const halfD = spot.zoneDepth * 0.62;
    const y = SURF_WATER_Y + 0.16;
    const P = this.gridPos.array as Float32Array;
    const C = this.gridCol.array as Float32Array;
    let o = 0;

    const writeSeg = (x0: number, z0: number, x1: number, z1: number, r: number, g: number, b: number) => {
      P[o] = x0; P[o + 1] = y; P[o + 2] = z0;
      C[o] = r; C[o + 1] = g; C[o + 2] = b;
      o += 3;
      P[o] = x1; P[o + 1] = y; P[o + 2] = z1;
      C[o] = r; C[o + 1] = g; C[o + 2] = b;
      o += 3;
    };

    // Lines parallel to shore (constant depth)
    for (let id = 0; id < GRID_DEPTH_LINES; id += 1) {
      const depth = ((id / (GRID_DEPTH_LINES - 1)) * 2 - 1) * halfD;
      const isCenter = id === Math.floor(GRID_DEPTH_LINES / 2);
      const a = sim.localToWorld(-halfA, depth);
      const b = sim.localToWorld(halfA, depth);
      writeSeg(a.x, a.z, b.x, b.z, isCenter ? 0.96 : 0.98, isCenter ? 0.72 : 0.96, isCenter ? 0.23 : 0.93);
    }

    // Lines running shoreward (constant along)
    for (let ia = 0; ia < GRID_ALONG_LINES; ia += 1) {
      const along = ((ia / (GRID_ALONG_LINES - 1)) * 2 - 1) * halfA;
      const isCenter = ia === Math.floor(GRID_ALONG_LINES / 2);
      const a = sim.localToWorld(along, -halfD);
      const b = sim.localToWorld(along, halfD);
      writeSeg(a.x, a.z, b.x, b.z, isCenter ? 0.18 : 0.98, isCenter ? 0.61 : 0.96, isCenter ? 0.61 : 0.93);
    }

    this.gridPos.needsUpdate = true;
    this.gridCol.needsUpdate = true;
  }

  private placeBuoyOnSurface(b: THREE.Group, sim: SurfWaveSim, x: number, z: number): void {
    const s = sim.sampleSurface(x, z);
    b.position.set(x, s.y, z);
    // Tilt gently with live wave normal so buoy visibly pitches on the face
    b.rotation.set(
      Math.max(-0.55, Math.min(0.55, s.nz * 0.75)),
      0,
      Math.max(-0.55, Math.min(0.55, -s.nx * 0.75)),
    );
  }

  private updateBuoys(sim: SurfWaveSim): void {
    const spot = sim.spot;
    const L = spot.zoneLength;
    const D = spot.zoneDepth;
    // 6 automatic reference buoys: offshore lineup, takeoff, mid-wall, barrel pocket, inside bowl, open shoulder
    const autoCoords: readonly [number, number][] = [
      [-L * 0.36 * spot.peelDir, -D * 0.42],
      [-L * 0.24 * spot.peelDir, -D * 0.15],
      [0, 0],
      [L * 0.2 * spot.peelDir, D * 0.12],
      [L * 0.36 * spot.peelDir, D * 0.24],
      [L * 0.42 * spot.peelDir, -D * 0.28],
    ];
    for (let i = 0; i < AUTO_BUOY_SLOTS; i += 1) {
      const b = this.autoBuoys[i]!;
      b.visible = this.config.buoys;
      if (!b.visible) continue;
      const [along, depth] = autoCoords[i]!;
      const p = sim.localToWorld(along, depth);
      this.placeBuoyOnSurface(b, sim, p.x, p.z);
    }

    for (let i = 0; i < MAX_CUSTOM_BUOYS; i += 1) {
      const b = this.customBuoys[i]!;
      if (i < this.customCoords.length) {
        const c = this.customCoords[i]!;
        b.visible = true;
        this.placeBuoyOnSurface(b, sim, c.x, c.z);
      } else {
        b.visible = false;
      }
    }
  }

  private updateMarkers(sim: SurfWaveSim): void {
    const spot = sim.spot;
    const peelAngle = Math.atan2(spot.alongDirZ * spot.peelDir, spot.alongDirX * spot.peelDir);
    for (let i = 0; i < WAVE_SLOTS; i += 1) {
      const w = sim.waves[i]!;
      const m = this.peelMarkers[i]!;
      if (!w.active || w.fade <= 0.03 || w.progress < 0) {
        m.group.visible = false;
        continue;
      }
      m.group.visible = true;
      const depth = sim.crestDepth(w, w.peelAlong);
      const pos = sim.localToWorld(w.peelAlong, depth);
      const top = Math.max(0.6, sim.lipHeight(w, w.peelAlong));
      const stemH = top + 1.8;
      m.group.position.set(pos.x, SURF_WATER_Y, pos.z);
      m.stem.scale.set(1, stemH, 1);
      m.stem.position.y = stemH * 0.5;
      m.head.position.y = stemH + 0.35;
      m.arrow.position.set(spot.alongDirX * spot.peelDir * 1.4, stemH + 0.35, spot.alongDirZ * spot.peelDir * 1.4);
      m.arrow.rotation.y = -peelAngle;
    }

    // Section boundary bars along the reef (rebuilt only when spot changes)
    if (this.lastSectionSpot !== spot) {
      this.lastSectionSpot = spot;
      const P = this.sectionLinesPos.array as Float32Array;
      const C = this.sectionLinesCol.array as Float32Array;
      P.fill(0);
      const secs = spot.style.sections;
      const halfD = spot.zoneDepth * 0.54;
      const y = SURF_WATER_Y + 0.24;
      const color = new THREE.Color();
      let o = 0;
      const barCount = Math.min(MAX_SECTION_BARS, secs.length + 1);
      for (let idx = 0; idx < barCount; idx += 1) {
        const rideShare = idx === 0 ? 0 : secs[idx - 1]!.until;
        const kind: SurfSectionKind = idx < secs.length ? secs[idx]!.kind : secs[secs.length - 1]!.kind;
        color.setHex(SECTION_COLORS[kind]);
        const along = (-spot.zoneLength * 0.36 + rideShare * spot.zoneLength * 0.76) * spot.peelDir;
        const p0 = sim.localToWorld(along, -halfD);
        const p1 = sim.localToWorld(along, halfD);
        P[o] = p0.x; P[o + 1] = y; P[o + 2] = p0.z;
        C[o] = color.r; C[o + 1] = color.g; C[o + 2] = color.b;
        o += 3;
        P[o] = p1.x; P[o + 1] = y; P[o + 2] = p1.z;
        C[o] = color.r; C[o + 1] = color.g; C[o + 2] = color.b;
        o += 3;
      }
      this.sectionLinesPos.needsUpdate = true;
      this.sectionLinesCol.needsUpdate = true;
    }
  }

  private updateSplines(sim: SurfWaveSim): void {
    const w = this.dominantWave(sim);
    const curveP = this.curvePos.array as Float32Array;
    const polyP = this.polyPos.array as Float32Array;
    const crestP = this.crestPos.array as Float32Array;
    const cpP = this.cpPos.array as Float32Array;
    const cpC = this.cpCol.array as Float32Array;

    if (!w) {
      curveP.fill(0);
      polyP.fill(0);
      crestP.fill(0);
      cpP.fill(-999);
      this.curvePos.needsUpdate = true;
      this.polyPos.needsUpdate = true;
      this.crestPos.needsUpdate = true;
      this.cpPos.needsUpdate = true;
      return;
    }

    const spot = sim.spot;
    const scale = crestScale(w.peakHeight);
    const col = this.col;
    let co = 0;
    let po = 0;
    let cpo = 0;
    let cro = 0;
    let prevCrestX = 0;
    let prevCrestY = 0;
    let prevCrestZ = 0;
    let hasPrevCrest = false;

    for (let si = 0; si < SPLINE_COUNT; si += 1) {
      const along = w.peelAlong + SPLINE_OFFSETS[si]! * scale * spot.peelDir;
      const alive = sim.shapeColumn(w, along, col);
      const crest = sim.crestDepth(w, along);

      // 1. Catmull-Rom spline curve (SEG_CROSS segments)
      let px = 0; let py = 0; let pz = 0;
      for (let ic = 0; ic <= SEG_CROSS; ic += 1) {
        const row = ROWS[ic]!;
        const y = alive ? mixPoints(col.y, row) : 0;
        const z = alive ? mixPoints(col.z, row) : 0;
        const depth = crest - z;
        const wx = spot.originX + spot.alongDirX * along + spot.shoreDirX * depth;
        const wy = SURF_WATER_Y + 0.08 + y;
        const wz = spot.originZ + spot.alongDirZ * along + spot.shoreDirZ * depth;
        if (ic > 0) {
          curveP[co] = px; curveP[co + 1] = py; curveP[co + 2] = pz; co += 3;
          curveP[co] = wx; curveP[co + 1] = wy; curveP[co + 2] = wz; co += 3;
        }
        px = wx; py = wy; pz = wz;
      }

      // 2. Control polygon + 15 Catmull-Rom keyframe control points
      let kpx = 0; let kpy = 0; let kpz = 0;
      let maxY = -1;
      let cx = 0; let cy = 0; let cz = 0;
      for (let k = 0; k < CP; k += 1) {
        const y = alive ? col.y[k]! : 0;
        const z = alive ? col.z[k]! : 0;
        const depth = crest - z;
        const wx = spot.originX + spot.alongDirX * along + spot.shoreDirX * depth;
        const wy = SURF_WATER_Y + 0.12 + y;
        const wz = spot.originZ + spot.alongDirZ * along + spot.shoreDirZ * depth;
        if (k > 0) {
          polyP[po] = kpx; polyP[po + 1] = kpy; polyP[po + 2] = kpz; po += 3;
          polyP[po] = wx; polyP[po + 1] = wy; polyP[po + 2] = wz; po += 3;
        }
        cpP[cpo] = alive ? wx : -999;
        cpP[cpo + 1] = alive ? wy : -999;
        cpP[cpo + 2] = alive ? wz : -999;
        // Color-code keyframes: lip tip (9) = Ziegelrot, crest/roof (10..12) = Petrol, face/back = Sonnengelb
        if (k === 9) {
          cpC[cpo] = 0.85; cpC[cpo + 1] = 0.28; cpC[cpo + 2] = 0.17;
        } else if (k >= 10 && k <= 12) {
          cpC[cpo] = 0.18; cpC[cpo + 1] = 0.61; cpC[cpo + 2] = 0.61;
        } else {
          cpC[cpo] = 0.96; cpC[cpo + 1] = 0.72; cpC[cpo + 2] = 0.23;
        }
        cpo += 3;
        if (y > maxY) { maxY = y; cx = wx; cy = wy + 0.08; cz = wz; }
        kpx = wx; kpy = wy; kpz = wz;
      }

      if (alive) {
        if (hasPrevCrest) {
          crestP[cro] = prevCrestX; crestP[cro + 1] = prevCrestY; crestP[cro + 2] = prevCrestZ; cro += 3;
          crestP[cro] = cx; crestP[cro + 1] = cy; crestP[cro + 2] = cz; cro += 3;
        }
        prevCrestX = cx; prevCrestY = cy; prevCrestZ = cz;
        hasPrevCrest = true;
      } else {
        if (hasPrevCrest) {
          crestP[cro] = 0; crestP[cro + 1] = -999; crestP[cro + 2] = 0; cro += 3;
          crestP[cro] = 0; crestP[cro + 1] = -999; crestP[cro + 2] = 0; cro += 3;
        }
      }
    }

    this.curvePos.needsUpdate = true;
    this.polyPos.needsUpdate = true;
    this.crestPos.needsUpdate = true;
    this.cpPos.needsUpdate = true;
    this.cpCol.needsUpdate = true;
  }

  dispose(): void {
    disposeObject3D(this.group);
  }
}
