/**
 * 0.203: 3D renderer & AI rider animation for 85cc Pitbike Motocross Tracks in the Erlebnispark.
 * Builds sculpted dirt/clay track ribbons (with berms, Step-Up, Kicker/Double, Tabletop, Whoops),
 * start gate arch, tire stacks, hay bales, MX flags, and animates AI park visitors (elaborated AvatarRig + MX helmet).
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import {
  PARK_SIZE,
  PARK_TILE,
  pitbikeLayout,
  samplePitbikeSpline,
  type PitbikeLayout,
  type PitbikeTrack,
} from "../../../shared/src/index.ts";
import { box, compose, cylPart, type Part } from "./models.ts";
import { STYLE, styleColor } from "./modelStyle.ts";
import { buildPitbikeGroup, type PitbikeRig } from "./pitbikeModel.ts";
import { bakeFigure } from "./skiLiftModels.ts";

const PARK_HALF = (PARK_SIZE * PARK_TILE) / 2;
const TRACK_HALF_W = 0.88; // ~1.76m dirt track width inside 2m tile

interface TrackVisual {
  id: number;
  signature: string;
  track: PitbikeTrack;
  layout: PitbikeLayout;
  group: THREE.Group;
  bikes: {
    rig: PitbikeRig;
    s: number;
    speed: number;
    lane: number;
    airY: number;
    airVy: number;
    whip: number;
    guestId: number;
  }[];
}

export class PitbikeTrackLayer {
  readonly group = new THREE.Group();
  private readonly visuals = new Map<number, TrackVisual>();
  private ghostGroup: THREE.Group | null = null;
  private ghostKey = "";
  private readonly dirtMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  private readonly propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08 });
  private readonly dustGeo = new THREE.DodecahedronGeometry(0.14, 0);
  private readonly dustMat = new THREE.MeshStandardMaterial({ color: 0xc29e74, roughness: 1, transparent: true, opacity: 0.55, depthWrite: false });
  private readonly dustMesh: THREE.InstancedMesh;
  private readonly dustParticles: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number }[] = [];
  private readonly dummy = new THREE.Object3D();
  private time = 0;

  /** Guest id currently viewed in first-person (mesh hidden while keeping live pose). */
  hiddenGuest = -1;
  /** Track id currently self-driven by player (keeps AI riders out of the way or reduced). */
  playerTrackId = -1;

  constructor(scene: THREE.Scene) {
    this.dustMesh = new THREE.InstancedMesh(this.dustGeo, this.dustMat, 120);
    this.dustMesh.count = 0;
    this.dustMesh.frustumCulled = false;
    this.group.add(this.dustMesh);
    scene.add(this.group);
  }

  sync(tracks: PitbikeTrack[] | undefined): void {
    const list = tracks ?? [];
    const alive = new Set<number>();
    for (const track of list) {
      alive.add(track.id);
      const sig = track.start + ":" + track.dir + ":" + track.pieces.join(",") + ":" + track.color + ":" + track.state;
      const existing = this.visuals.get(track.id);
      if (existing && existing.signature === sig) {
        existing.track = track;
        continue;
      }
      if (existing) this.removeVisual(existing);
      const built = this.buildVisual(track, sig);
      this.visuals.set(track.id, built);
      this.group.add(built.group);
    }
    for (const [id, vis] of this.visuals) {
      if (!alive.has(id)) {
        this.removeVisual(vis);
        this.visuals.delete(id);
      }
    }
  }

  private removeVisual(vis: TrackVisual): void {
    this.group.remove(vis.group);
    vis.group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    });
  }

  private buildVisual(track: PitbikeTrack, signature: string): TrackVisual {
    const layout = pitbikeLayout(track);
    const group = new THREE.Group();

    // 1. Sculpted Dirt/Clay Track Ribbon (with berms & jump elevation skirts)
    const ribbonGeo = this.buildTrackRibbon(layout);
    const ribbon = new THREE.Mesh(ribbonGeo, this.dirtMat);
    ribbon.receiveShadow = true;
    group.add(ribbon);

    // 2. Start Gate Arch, Starting Bar & Checkered Flags
    const gate = this.buildStartGate(track, layout);
    group.add(gate);

    // 3. Trackside props: Tire stacks on curves, Hay bales by jumps, MX flags
    const props = this.buildTrackProps(layout, track.color);
    group.add(props);

    // 4. AI Pitbike riders (elaborated AvatarRig + MX helmet) when closed & running
    const bikes: TrackVisual["bikes"] = [];
    if (layout.closed && (track.state === "open" || track.state === "test")) {
      const count = 4;
      const colors = [track.color, 0x2a86d6, 0x3ca844, 0xe6b822, 0xc93535];
      for (let i = 0; i < count; i += 1) {
        const rig = buildPitbikeGroup(colors[i % colors.length]!, { withRider: true, riderSeed: track.id * 31 + i * 17 + 5, detail: 0.5 });
        if (rig.rider) {
          // Rides sitting still: one mesh instead of twenty limbs
          rig.body.remove(rig.rider);
          const rider = new THREE.Mesh(bakeFigure(rig.rider), this.propMat);
          rider.castShadow = true;
          rig.body.add(rider);
        }
        group.add(rig.root);
        bikes.push({
          rig,
          s: (i / count) * layout.totalLength,
          speed: 5.4 + (i % 3) * 0.65,
          lane: ((i % 2 === 0 ? -1 : 1) * 0.28),
          airY: 0,
          airVy: 0,
          whip: 0,
          guestId: -1,
        });
      }
    }

    return { id: track.id, signature, track, layout, group, bikes };
  }

  private buildTrackRibbon(layout: PitbikeLayout): THREE.BufferGeometry {
    const pts = layout.samples;
    const n = pts.length;
    const segs = layout.closed ? n : Math.max(0, n - 1);
    const positions: number[] = [];
    const colors: number[] = [];
    const cTmp = new THREE.Color();

    const pushTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number,
      hex: number,
    ) => {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      cTmp.setHex(hex);
      for (let k = 0; k < 3; k += 1) colors.push(cTmp.r, cTmp.g, cTmp.b);
    };

    const crossSection = (s: typeof pts[number]) => {
      // Right vector in XZ plane: perpendicular to (tx, tz)
      const hl = Math.hypot(s.tx, s.tz) || 1;
      const rx = -s.tz / hl;
      const rz = s.tx / hl;
      const hw = TRACK_HALF_W;
      const bankLift = Math.tan(s.bank) * hw;
      const lx = s.x - rx * hw;
      const lz = s.z - rz * hw;
      const ly = Math.max(0.1, s.y + 0.1 + bankLift);
      const rpx = s.x + rx * hw;
      const rpz = s.z + rz * hw;
      const rpy = Math.max(0.1, s.y + 0.1 - bankLift);
      const olx = s.x - rx * (hw + 0.32);
      const olz = s.z - rz * (hw + 0.32);
      const orx = s.x + rx * (hw + 0.32);
      const orz = s.z + rz * (hw + 0.32);
      return { lx, ly, lz, rpx, rpy, rpz, olx, olz, orx, orz, piece: s.piece };
    };

    for (let i = 0; i < segs; i += 1) {
      const a = crossSection(pts[i]!);
      const b = crossSection(pts[(i + 1) % n]!);
      const topColor =
        a.piece === "start" ? 0xa87850
        : a.piece === "kicker" || a.piece === "stepup" || a.piece === "tabletop" ? 0xc08a56
        : a.piece === "whoops" ? 0xb58050
        : a.piece === "bermL" || a.piece === "bermR" ? 0xae784a
        : 0xb88452;
      const skirtColor = 0x8a5c3a;

      // Top dirt surface. Winding faces +Y so the brown ribbon is not backface-culled from above.
      pushTri(a.lx, a.ly, a.lz, b.rpx, b.rpy, b.rpz, b.lx, b.ly, b.lz, topColor);
      pushTri(a.lx, a.ly, a.lz, a.rpx, a.rpy, a.rpz, b.rpx, b.rpy, b.rpz, topColor);
      // Darker tire ruts and berm edges, slightly above the ribbon.
      const rut = 0x8c5f3e;
      const edge = 0x7a4f34;
      const lift = 0.012;
      const mix = (p: number, q: number, t: number) => p + (q - p) * t;
      const band = (t0: number, t1: number, color: number) => {
        const ax0 = mix(a.lx, a.rpx, t0), az0 = mix(a.lz, a.rpz, t0), ay0 = mix(a.ly, a.rpy, t0) + lift;
        const ax1 = mix(a.lx, a.rpx, t1), az1 = mix(a.lz, a.rpz, t1), ay1 = mix(a.ly, a.rpy, t1) + lift;
        const bx0 = mix(b.lx, b.rpx, t0), bz0 = mix(b.lz, b.rpz, t0), by0 = mix(b.ly, b.rpy, t0) + lift;
        const bx1 = mix(b.lx, b.rpx, t1), bz1 = mix(b.lz, b.rpz, t1), by1 = mix(b.ly, b.rpy, t1) + lift;
        pushTri(ax0, ay0, az0, bx1, by1, bz1, bx0, by0, bz0, color);
        pushTri(ax0, ay0, az0, ax1, ay1, az1, bx1, by1, bz1, color);
      };
      band(0.0, 0.08, edge);
      band(0.28, 0.4, rut);
      band(0.6, 0.72, rut);
      band(0.92, 1.0, edge);
      // Left dirt embankment skirt
      pushTri(a.olx, 0.01, a.olz, b.lx, b.ly, b.lz, b.olx, 0.01, b.olz, skirtColor);
      pushTri(a.olx, 0.01, a.olz, a.lx, a.ly, a.lz, b.lx, b.ly, b.lz, skirtColor);
      // Right dirt embankment skirt
      pushTri(a.rpx, a.rpy, a.rpz, b.orx, 0.01, b.orz, b.rpx, b.rpy, b.rpz, skirtColor);
      pushTri(a.rpx, a.rpy, a.rpz, a.orx, 0.01, a.orz, b.orx, 0.01, b.orz, skirtColor);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  /** Start arch in the colour of the track: striped posts, checkered board, start bar. */
  private buildStartGate(track: PitbikeTrack, layout: PitbikeLayout): THREE.Group {
    const g = new THREE.Group();
    const s0 = layout.samples[2] ?? layout.samples[0];
    if (!s0) return g;
    g.position.set(s0.x, 0, s0.z);
    g.rotation.y = Math.atan2(s0.tx, s0.tz);
    const color = styleColor(track.color);
    const parts: Part[] = [];
    for (const x of [-1.22, 1.22]) {
      parts.push(box(x, 0.1, 0, 0.4, 0.2, 0.4, STYLE.stone));
      for (let i = 0; i < 5; i += 1) parts.push(box(x, 0.4 + i * 0.4, 0, 0.18, 0.4, 0.18, i % 2 ? STYLE.white : color));
      parts.push(cylPart(x, 2.75, 0, 0.02, 0.5, STYLE.plum), box(x + 0.17, 2.88, 0, 0.32, 0.2, 0.02, STYLE.yellow));
    }
    parts.push(box(0, 2.2, 0, 2.72, 0.56, 0.18, STYLE.plum), box(0, 2.2, 0, 2.6, 0.44, 0.24, color));
    for (let i = 0; i < 10; i += 1) {
      for (let r = 0; r < 2; r += 1) parts.push(box(-0.9 + i * 0.2, 2.1 + r * 0.2, 0, 0.2, 0.2, 0.27, (i + r) % 2 ? STYLE.white : STYLE.plum));
    }
    parts.push(cylPart(0, 0.12, 0.4, 0.03, 2, STYLE.white, { rz: Math.PI / 2 }));
    const mesh = new THREE.Mesh(compose(parts), this.propMat);
    mesh.castShadow = true;
    g.add(mesh);
    return g;
  }

  /** Painted tyre stacks, straw bales and flags beside the track, merged into one mesh. */
  private buildTrackProps(layout: PitbikeLayout, accentColor: number): THREE.Group {
    const g = new THREE.Group();
    const accent = styleColor(accentColor);
    const parts: Part[] = [];
    const pts = layout.samples;
    const off = TRACK_HALF_W + 0.52;
    for (let i = 0; i < pts.length; i += 4) {
      const s = pts[i]!;
      const hl = Math.hypot(s.tx, s.tz) || 1;
      const rx = -s.tz / hl;
      const rz = s.tx / hl;
      if (s.piece === "bermL" || s.piece === "bermR" || s.piece === "left" || s.piece === "right") {
        const side = (s.piece === "bermR" || s.piece === "right" ? -1 : 1) * off;
        const x = s.x + rx * side;
        const z = s.z + rz * side;
        for (let h = 0; h < 3; h += 1) parts.push(cylPart(x + ((i * 7 + h * 5) % 3) * 0.02, 0.09 + h * 0.17, z, 0.27, 0.15, h === 1 ? ((i / 4) % 2 ? accent : STYLE.white) : STYLE.plum));
        parts.push(cylPart(x, 0.51, z, 0.13, 0.03, 0x3a2f38));
      } else if ((s.piece === "kicker" || s.piece === "stepup" || s.piece === "tabletop") && i % 8 === 0) {
        const ry = Math.atan2(s.tx, s.tz);
        for (const side of [-1, 1]) {
          const x = s.x + rx * off * side;
          const z = s.z + rz * off * side;
          parts.push(box(x, 0.18, z, 0.6, 0.36, 0.38, 0xe9be5c, { ry }));
          for (const u of [-0.15, 0.15]) parts.push(box(x + Math.cos(ry) * u, 0.18, z - Math.sin(ry) * u, 0.04, 0.38, 0.4, STYLE.brick, { ry }));
        }
        const x = s.x + rx * (off + 0.22);
        const z = s.z + rz * (off + 0.22);
        parts.push(cylPart(x, 0.92, z, 0.03, 1.85, STYLE.white), box(x + 0.27, 1.66, z, 0.5, 0.28, 0.02, accent), box(x + 0.27, 1.66, z, 0.5, 0.08, 0.03, STYLE.white));
      }
    }
    if (parts.length > 0) {
      const mesh = new THREE.Mesh(compose(parts), this.propMat);
      mesh.castShadow = true;
      g.add(mesh);
    }
    return g;
  }

  /** Placement ghost for start gate or prefab blueprint. */
  setGhost(tiles: number[], ok: boolean): void {
    const key = tiles.join(",") + ":" + (ok ? 1 : 0);
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    if (this.ghostGroup) {
      this.group.remove(this.ghostGroup);
      this.ghostGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      this.ghostGroup = null;
    }
    if (tiles.length === 0) return;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: ok ? 0x7cd67c : 0xe8604c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const tileGeo = new THREE.BoxGeometry(PARK_TILE * 0.92, 0.12, PARK_TILE * 0.92);
    for (const tile of tiles) {
      const tx = tile % PARK_SIZE;
      const ty = Math.floor(tile / PARK_SIZE);
      const m = new THREE.Mesh(tileGeo, mat);
      m.position.set((tx + 0.5) * PARK_TILE - PARK_HALF, 0.08, (ty + 0.5) * PARK_TILE - PARK_HALF);
      g.add(m);
    }
    this.ghostGroup = g;
    this.group.add(g);
  }

  /** Assign currently riding visitor IDs to AI bikes so follow camera can lock onto them! */
  setRiders(riders: { ride: number; id: number }[]): void {
    const byTrack = new Map<number, number[]>();
    for (const r of riders) {
      const arr = byTrack.get(r.ride);
      if (arr) arr.push(r.id);
      else byTrack.set(r.ride, [r.id]);
    }
    for (const vis of this.visuals.values()) {
      const ids = byTrack.get(vis.id) ?? [];
      for (let i = 0; i < vis.bikes.length; i += 1) {
        vis.bikes[i]!.guestId = ids[i] ?? -1;
      }
    }
  }

  /** 0.203: Live 3D eye pose of a park guest riding a PitbikeTrack (for FP & 3P follow camera!). */
  riderPose(trackId: number, guestId: number): { x: number; y: number; z: number; yaw: number; pitch: number } | null {
    const vis = this.visuals.get(trackId);
    if (!vis || vis.bikes.length === 0) return null;
    let b = vis.bikes.find((entry) => entry.guestId === guestId);
    if (!b) b = vis.bikes[(Math.abs(guestId) >>> 0) % vis.bikes.length]!;
    const pos = b.rig.root.position;
    const yaw = b.rig.root.rotation.y;
    // Walk camera looks down -Z at yaw=0; bike faces +Z at ry=0 -> walkYaw = -yaw + Math.PI
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    return {
      x: pos.x,
      y: pos.y + 1.28,
      z: pos.z,
      yaw: Math.atan2(-fx, -fz),
      pitch: -0.06,
    };
  }

  layoutOf(trackId: number): PitbikeLayout | null {
    return this.visuals.get(trackId)?.layout ?? null;
  }

  /** 0.210.1: Direct 3D raycast against all pitbike track meshes (start gate arch, dirt strip, props). */
  pickTrack(raycaster: THREE.Raycaster): number {
    let bestId = -1;
    let bestDist = Infinity;
    for (const visual of this.visuals.values()) {
      const hits = raycaster.intersectObject(visual.group, true);
      if (hits.length > 0 && hits[0]!.distance < bestDist) {
        bestDist = hits[0]!.distance;
        bestId = visual.id;
      }
    }
    return bestId;
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.time += dt;

    for (const vis of this.visuals.values()) {
      if (!vis.layout.closed || vis.bikes.length === 0) continue;
      for (const b of vis.bikes) {
        // Hide bike if player is viewing this guest in FP, or hide 1st bike if player is self-driving this track
        const isEgo = b.guestId >= 0 && b.guestId === this.hiddenGuest;
        b.rig.root.visible = !isEgo;

        b.s = (b.s + b.speed * dt) % vis.layout.totalLength;
        const samp = samplePitbikeSpline(vis.layout, b.s);
        if (!samp) continue;

        // Jump launch & gravity arc for AI riders!
        const groundY = samp.y + 0.06;
        if (b.airY <= groundY + 0.02 && samp.launch > 0.5) {
          b.airVy = Math.max(b.airVy, 3.1 * samp.launch);
        }
        b.airVy -= 11.5 * dt;
        b.airY += b.airVy * dt;
        const airborne = b.airY > groundY + 0.06;
        if (b.airY <= groundY) {
          b.airY = groundY;
          b.airVy = 0;
        }

        // Stylish subtle mid-air whip for AI riders
        const targetWhip = airborne ? Math.sin(this.time * 4.2 + b.lane * 10) * 0.42 : 0;
        b.whip += (targetWhip - b.whip) * Math.min(1, dt * 8);

        const hl = Math.hypot(samp.tx, samp.tz) || 1;
        const rx = -samp.tz / hl;
        const rz = samp.tx / hl;
        const wx = samp.x + rx * b.lane;
        const wz = samp.z + rz * b.lane;

        b.rig.root.position.set(wx, b.airY, wz);
        b.rig.root.rotation.set(0, Math.atan2(samp.tx, samp.tz), 0);
        b.rig.body.rotation.set(
          airborne ? -b.airVy * 0.08 : -Math.asin(Math.max(-0.5, Math.min(0.5, samp.ty))),
          b.whip,
          -samp.bank * 0.85 + b.whip * 0.35,
        );
        b.rig.bars.rotation.y = -b.whip * 0.55;
        b.rig.frontWheel.rotation.x += b.speed * dt * 3.2;
        b.rig.rearWheel.rotation.x += b.speed * dt * 3.5;

        // Occasional dirt dust puff behind rear knobby tire
        if (!airborne && Math.random() < dt * 7 && this.dustParticles.length < 110) {
          this.dustParticles.push({
            x: wx - samp.tx * 0.65,
            y: b.airY + 0.14,
            z: wz - samp.tz * 0.65,
            vx: -samp.tx * 0.8 + (Math.random() - 0.5) * 0.6,
            vy: 0.7 + Math.random() * 0.6,
            vz: -samp.tz * 0.8 + (Math.random() - 0.5) * 0.6,
            age: 0,
            life: 0.45 + Math.random() * 0.25,
          });
        }
      }
    }

    // Step dirt dust puffs
    let dCount = 0;
    for (let i = this.dustParticles.length - 1; i >= 0; i -= 1) {
      const p = this.dustParticles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.dustParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 1.2 * dt;
      const frac = 1 - p.age / p.life;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 3, p.age * 2, 0);
      this.dummy.scale.setScalar(0.55 + (1 - frac) * 1.15);
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(dCount++, this.dummy.matrix);
    }
    this.dustMesh.count = dCount;
    this.dustMesh.visible = dCount > 0;
    if (dCount > 0) uploadUsed(this.dustMesh.instanceMatrix, this.dustMesh.count);
  }

  dispose(): void {
    for (const vis of this.visuals.values()) this.removeVisual(vis);
    this.visuals.clear();
    this.dirtMat.dispose();
    this.propMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.group.removeFromParent();
  }
}
