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
import { buildPitbikeGroup, type PitbikeRig } from "./pitbikeModel.ts";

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
        const rig = buildPitbikeGroup(colors[i % colors.length]!, { withRider: true, riderSeed: track.id * 31 + i * 17 + 5 });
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
        a.piece === "start" ? 0x8f6b47
        : a.piece === "kicker" || a.piece === "stepup" || a.piece === "tabletop" ? 0xa87444
        : a.piece === "whoops" ? 0x9b6b3e
        : a.piece === "bermL" || a.piece === "bermR" ? 0x946338
        : 0x9d6f45;
      const skirtColor = 0x76512e;

      // Top dirt surface. Winding faces +Y so the brown ribbon is not backface-culled from above.
      pushTri(a.lx, a.ly, a.lz, b.rpx, b.rpy, b.rpz, b.lx, b.ly, b.lz, topColor);
      pushTri(a.lx, a.ly, a.lz, a.rpx, a.rpy, a.rpz, b.rpx, b.rpy, b.rpz, topColor);
      // Darker tire ruts and berm edges, slightly above the ribbon.
      const rut = 0x6a4528;
      const edge = 0x5c3c22;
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
      pushTri(a.olx, 0.01, a.olz, b.olx, 0.01, b.olz, b.lx, b.ly, b.lz, skirtColor);
      pushTri(a.olx, 0.01, a.olz, b.lx, b.ly, b.lz, a.lx, a.ly, a.lz, skirtColor);
      // Right dirt embankment skirt
      pushTri(a.rpx, a.rpy, a.rpz, b.rpx, b.rpy, b.rpz, b.orx, 0.01, b.orz, skirtColor);
      pushTri(a.rpx, a.rpy, a.rpz, b.orx, 0.01, b.orz, a.orx, 0.01, a.orz, skirtColor);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private buildStartGate(track: PitbikeTrack, layout: PitbikeLayout): THREE.Group {
    const g = new THREE.Group();
    const s0 = layout.samples[2] ?? layout.samples[0];
    if (!s0) return g;
    const yaw = Math.atan2(s0.tx, s0.tz);
    g.position.set(s0.x, 0, s0.z);
    g.rotation.y = yaw;

    const postMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.55, metalness: 0.45 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: track.color, roughness: 0.45, metalness: 0.1 });
    const checkMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.5 });

    // Left & right gantry pillars
    for (const sx of [-1.22, 1.22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), postMat);
      post.position.set(sx, 1.15, 0);
      g.add(post);
    }
    // Overhead MX banner arch
    const header = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.46, 0.22), bannerMat);
    header.position.set(0, 2.15, 0);
    g.add(header);

    // Checkered accent squares on arch
    for (let i = 0; i < 6; i += 1) {
      const sq = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.24), i % 2 === 0 ? checkMat : postMat);
      sq.position.set(-0.85 + i * 0.34, 2.15, 0);
      g.add(sq);
    }
    // Starting gate steel bar across dirt
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 8), checkMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.12, 0.4);
    g.add(bar);

    return g;
  }

  private buildTrackProps(layout: PitbikeLayout, accentColor: number): THREE.Group {
    const g = new THREE.Group();
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.9 });
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xd9b85c, roughness: 0.92 });
    const flagMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.4, metalness: 0.6 });

    const tireGeo = new THREE.TorusGeometry(0.20, 0.085, 6, 10);
    tireGeo.rotateX(Math.PI / 2);
    const hayGeo = new THREE.BoxGeometry(0.56, 0.34, 0.34);
    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.85, 6);
    const flagGeo = new THREE.PlaneGeometry(0.52, 0.28);

    const pts = layout.samples;
    for (let i = 0; i < pts.length; i += 4) {
      const s = pts[i]!;
      const hl = Math.hypot(s.tx, s.tz) || 1;
      const rx = -s.tz / hl;
      const rz = s.tx / hl;
      const off = TRACK_HALF_W + 0.52;

      if (s.piece === "bermL" || s.piece === "bermR" || s.piece === "left" || s.piece === "right") {
        // Tire stacks on outside/inside of curves
        const side = s.piece === "bermR" || s.piece === "right" ? -1 : 1;
        for (let h = 0; h < 2; h += 1) {
          const tire = new THREE.Mesh(tireGeo, tireMat);
          tire.position.set(s.x + rx * off * side, 0.09 + h * 0.16, s.z + rz * off * side);
          g.add(tire);
        }
      } else if ((s.piece === "kicker" || s.piece === "stepup" || s.piece === "tabletop") && i % 8 === 0) {
        // Hay bales + MX flag flanking jump aprons
        for (const side of [-1, 1]) {
          const hay = new THREE.Mesh(hayGeo, hayMat);
          hay.position.set(s.x + rx * off * side, 0.17, s.z + rz * off * side);
          hay.rotation.y = Math.atan2(s.tx, s.tz);
          g.add(hay);
        }
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(s.x + rx * (off + 0.22), 0.92, s.z + rz * (off + 0.22));
        g.add(pole);
        const flag = new THREE.Mesh(flagGeo, flagMat);
        flag.position.set(s.x + rx * (off + 0.22) + 0.26, 1.66, s.z + rz * (off + 0.22));
        g.add(flag);
      }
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
