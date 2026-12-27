/**
 * 0.185 Surface Sea Monster (Leviathan) for the city ocean.
 *
 * Periodically surfaces in deep/open ocean far from land, piers and harbors:
 * an 8-segment undulating sea serpent in deep sea-teal/petrol with jagged dorsal
 * crest fins, subtle shimmering head + glowing amber eyes, surrounded by animated
 * white ripple rings and seafoam spray droplets.
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import { CELL_SIZE, shoreDistance, type CityState, type ResearchBoat } from "../../../shared/src/index.ts";
import { merged, part } from "./diveScene.ts";

const SEA_Y = -0.22;
const BODY_COUNT = 6;
const MAX_RIPPLES = 32;
const MAX_SPRAY = 48;

interface Ripple {
  x: number;
  z: number;
  age: number;
  maxAge: number;
  scale0: number;
}

interface Spray {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
}

function buildHeadGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Neck + cranium in deep sea-teal/petrol
  const cranium = new THREE.SphereGeometry(0.68, 8, 6);
  cranium.scale(0.82, 0.72, 1.35);
  cranium.translate(0, 0.15, 0.15);
  parts.push(part(cranium, 0x17484f, 0.08, 11));

  // Tapered snout
  const snout = new THREE.ConeGeometry(0.46, 1.45, 7);
  snout.rotateX(Math.PI / 2);
  snout.scale(0.95, 0.62, 1);
  snout.translate(0, 0.06, 1.25);
  parts.push(part(snout, 0x1c5960, 0.08, 12));

  // Pale seafoam lower jaw
  const jaw = new THREE.BoxGeometry(0.64, 0.24, 1.38);
  jaw.translate(0, -0.18, 0.92);
  parts.push(part(jaw, 0x6ba09a, 0.06, 13));

  // Brow ridges
  for (const side of [-1, 1]) {
    const brow = new THREE.BoxGeometry(0.18, 0.16, 0.56);
    brow.rotateZ(side * -0.25);
    brow.translate(side * 0.42, 0.44, 0.42);
    parts.push(part(brow, 0x12383e, 0.06, 14 + side));
  }

  // Swept head crest fins
  for (let i = 0; i < 3; i += 1) {
    const crest = new THREE.ConeGeometry(0.14 - i * 0.02, 0.72 - i * 0.12, 4);
    crest.rotateX(-0.52);
    crest.scale(0.45, 1, 1);
    crest.translate(0, 0.64 - i * 0.06, -0.05 - i * 0.36);
    parts.push(part(crest, 0x2d8a7e, 0.08, 20 + i));
  }

  // Side cheek fins
  for (const side of [-1, 1]) {
    const fin = new THREE.ConeGeometry(0.18, 0.85, 4);
    fin.rotateZ(side * 1.15);
    fin.rotateY(side * -0.35);
    fin.scale(0.5, 1, 0.45);
    fin.translate(side * 0.62, 0.06, -0.18);
    parts.push(part(fin, 0x287b72, 0.08, 30 + side));
  }

  return merged(parts);
}

function buildBodySegmentGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const core = new THREE.SphereGeometry(0.76, 8, 6);
  core.scale(0.84, 0.88, 1.38);
  parts.push(part(core, 0x16464d, 0.09, 41));

  const belly = new THREE.SphereGeometry(0.62, 7, 5);
  belly.scale(0.72, 0.48, 1.15);
  belly.translate(0, -0.36, 0);
  parts.push(part(belly, 0x629690, 0.06, 42));

  // Jagged dorsal spine ridge
  for (const dz of [-0.36, 0.24]) {
    const spine = new THREE.ConeGeometry(0.16, 0.72, 4);
    spine.rotateX(-0.32);
    spine.scale(0.38, 1, 1);
    spine.translate(0, 0.76, dz);
    parts.push(part(spine, 0x2e8c7f, 0.08, 45));
  }
  return merged(parts);
}

function buildTailGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stalk = new THREE.ConeGeometry(0.46, 1.9, 6);
  stalk.rotateX(-Math.PI / 2);
  stalk.translate(0, 0, -0.75);
  parts.push(part(stalk, 0x16464d, 0.08, 51));

  // Forked vertical fluke
  for (const dir of [-1, 1]) {
    const fluke = new THREE.ConeGeometry(0.28, 1.35, 4);
    fluke.rotateX(dir > 0 ? -0.95 : -2.25);
    fluke.scale(0.28, 1, 0.9);
    fluke.translate(0, dir * 0.45, -1.78);
    parts.push(part(fluke, 0x2b8579, 0.08, 55 + dir));
  }
  return merged(parts);
}

export class SurfaceSeaMonster {
  readonly group = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly headMesh: THREE.Mesh;
  private readonly eyeGeo: THREE.SphereGeometry;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly tailGeo: THREE.BufferGeometry;
  private readonly skinMat: THREE.MeshLambertMaterial;
  private readonly segments: THREE.Mesh[] = [];
  private readonly tailMesh: THREE.Mesh;

  private readonly rippleGeo: THREE.RingGeometry;
  private readonly rippleMat: THREE.MeshBasicMaterial;
  private readonly rippleMesh: THREE.InstancedMesh;
  private readonly ripples: Ripple[] = [];

  private readonly sprayGeo: THREE.DodecahedronGeometry;
  private readonly sprayMat: THREE.MeshBasicMaterial;
  private readonly sprayMesh: THREE.InstancedMesh;
  private readonly sprays: Spray[] = [];

  private phase: "idle" | "emerge" | "glide" | "submerge" = "idle";
  private phaseT = 0;
  private glideDur = 6.0;
  private nextSpawnAt = 12 + Math.random() * 8;
  private elapsed = 0;
  private rippleCd = 0;

  private posX = 0;
  private posZ = 0;
  private heading = 0;
  private turnRate = 0.08;
  private speed = 3.2;

  private cachedKey = "";
  private candidates: { x: number; z: number }[] = [];

  // Reused scratch objects (zero per-frame allocations)
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor() {
    this.group.name = "surface-sea-monster";
    this.skinMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.eyeGeo = new THREE.SphereGeometry(0.11, 6, 5);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffbe3b, toneMapped: false });

    const headGeo = buildHeadGeometry();
    this.headMesh = new THREE.Mesh(headGeo, this.skinMat);
    this.headGroup.add(this.headMesh);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.eyeGeo, this.eyeMat);
      eye.position.set(side * 0.44, 0.28, 0.64);
      this.headGroup.add(eye);
    }
    this.headGroup.visible = false;
    this.group.add(this.headGroup);

    this.bodyGeo = buildBodySegmentGeometry();
    for (let i = 0; i < BODY_COUNT; i += 1) {
      const seg = new THREE.Mesh(this.bodyGeo, this.skinMat);
      seg.visible = false;
      this.segments.push(seg);
      this.group.add(seg);
    }

    this.tailGeo = buildTailGeometry();
    this.tailMesh = new THREE.Mesh(this.tailGeo, this.skinMat);
    this.tailMesh.visible = false;
    this.group.add(this.tailMesh);

    this.rippleGeo = new THREE.RingGeometry(0.65, 1.0, 20);
    this.rippleGeo.rotateX(-Math.PI / 2);
    this.rippleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.rippleMesh = new THREE.InstancedMesh(this.rippleGeo, this.rippleMat, MAX_RIPPLES);
    this.rippleMesh.count = 0;
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.renderOrder = 3;
    this.group.add(this.rippleMesh);

    this.sprayGeo = new THREE.DodecahedronGeometry(0.18, 0);
    this.sprayMat = new THREE.MeshBasicMaterial({
      color: 0xeaf8fb,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.sprayMesh = new THREE.InstancedMesh(this.sprayGeo, this.sprayMat, MAX_SPRAY);
    this.sprayMesh.count = 0;
    this.sprayMesh.frustumCulled = false;
    this.sprayMesh.renderOrder = 4;
    this.group.add(this.sprayMesh);
  }

  private ensureCandidates(city: CityState): void {
    const key = `${city.gen?.seed ?? 0}:${city.width}x${city.height}`;
    if (key === this.cachedKey && this.candidates.length > 0) return;
    this.cachedKey = key;
    const shore = shoreDistance(city);
    const deep: { x: number; z: number }[] = [];
    const mid: { x: number; z: number }[] = [];
    for (let y = 1; y < city.height - 1; y += 2) {
      for (let x = 1; x < city.width - 1; x += 2) {
        const d = shore[y * city.width + x] ?? 0;
        if (d >= 4) {
          deep.push({
            x: (x + 0.5 - city.width / 2) * CELL_SIZE,
            z: (y + 0.5 - city.height / 2) * CELL_SIZE,
          });
        } else if (d >= 3) {
          mid.push({
            x: (x + 0.5 - city.width / 2) * CELL_SIZE,
            z: (y + 0.5 - city.height / 2) * CELL_SIZE,
          });
        }
      }
    }
    this.candidates = deep.length >= 6 ? deep : mid;
  }

  private pickSpot(boats: ResearchBoat[]): { x: number; z: number } | null {
    if (this.candidates.length === 0) return null;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const spot = this.candidates[(Math.random() * this.candidates.length) | 0]!;
      let nearBoat = false;
      for (const b of boats) {
        if (Math.hypot(b.x - spot.x, b.z - spot.z) < 12) {
          nearBoat = true;
          break;
        }
      }
      if (!nearBoat) return spot;
    }
    return this.candidates[(Math.random() * this.candidates.length) | 0]!;
  }

  private spawnRipple(x: number, z: number, scale0: number, maxAge = 1.8): void {
    if (this.ripples.length >= MAX_RIPPLES) this.ripples.shift();
    this.ripples.push({ x, z, age: 0, maxAge, scale0 });
  }

  private spawnSplash(x: number, z: number, count: number, power = 1): void {
    for (let i = 0; i < count; i += 1) {
      if (this.sprays.length >= MAX_SPRAY) this.sprays.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.1 + Math.random() * 2.4) * power;
      this.sprays.push({
        x: x + (Math.random() - 0.5) * 1.4,
        y: SEA_Y + 0.12,
        z: z + (Math.random() - 0.5) * 1.4,
        vx: Math.cos(ang) * spd,
        vy: (2.4 + Math.random() * 2.8) * power,
        vz: Math.sin(ang) * spd,
        age: 0,
        maxAge: 0.65 + Math.random() * 0.45,
        size: 0.65 + Math.random() * 0.75,
      });
    }
  }

  private setVisible(on: boolean): void {
    this.headGroup.visible = on;
    for (const seg of this.segments) seg.visible = on;
    this.tailMesh.visible = on;
  }

  update(city: CityState, dt: number, boats: ResearchBoat[], lowQuality = false): void {
    if (dt <= 0) return;
    this.elapsed += dt;
    this.ensureCandidates(city);

    if (this.phase === "idle") {
      this.setVisible(false);
      if (this.elapsed >= this.nextSpawnAt) {
        const spot = this.pickSpot(boats);
        if (spot) {
          this.posX = spot.x;
          this.posZ = spot.z;
          // Aim roughly tangential to the island center so it stays over open water
          const toCenter = Math.atan2(-spot.x, -spot.z);
          this.heading = toCenter + (Math.random() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5) + (Math.random() - 0.5) * 0.6;
          this.turnRate = (Math.random() < 0.5 ? 1 : -1) * (0.06 + Math.random() * 0.08);
          this.glideDur = 5.4 + Math.random() * 1.8;
          this.phase = "emerge";
          this.phaseT = 0;
          this.rippleCd = 0;
          this.setVisible(true);
          this.spawnRipple(this.posX, this.posZ, 1.4, 2.2);
          this.spawnSplash(this.posX, this.posZ, lowQuality ? 6 : 14, 1.05);
        } else {
          this.nextSpawnAt = this.elapsed + 20;
        }
      }
    } else {
      this.phaseT += dt;
      this.heading += this.turnRate * dt;
      const fwdX = Math.sin(this.heading);
      const fwdZ = Math.cos(this.heading);
      const rightX = Math.cos(this.heading);
      const rightZ = -Math.sin(this.heading);

      this.posX += fwdX * this.speed * dt;
      this.posZ += fwdZ * this.speed * dt;

      let heightFactor = 1;
      if (this.phase === "emerge") {
        const p = Math.min(1, this.phaseT / 1.15);
        heightFactor = p * (2 - p);
        if (p >= 1) {
          this.phase = "glide";
          this.phaseT = 0;
        }
      } else if (this.phase === "glide") {
        heightFactor = 1;
        if (this.phaseT >= this.glideDur) {
          this.phase = "submerge";
          this.phaseT = 0;
          this.spawnRipple(this.posX - fwdX * 3.5, this.posZ - fwdZ * 3.5, 1.35, 2.1);
          this.spawnSplash(this.posX - fwdX * 3.5, this.posZ - fwdZ * 3.5, lowQuality ? 5 : 11, 0.9);
        }
      } else if (this.phase === "submerge") {
        const p = Math.min(1, this.phaseT / 1.45);
        heightFactor = Math.max(0, 1 - p * p);
        if (p >= 1) {
          this.phase = "idle";
          this.phaseT = 0;
          this.nextSpawnAt = this.elapsed + 25 + Math.random() * 20;
          this.setVisible(false);
        }
      }

      if (this.phase !== "idle") {
        const waveTime = this.elapsed * 3.1;
        const sinkOffset = (1 - heightFactor) * 2.8;

        // Head & neck arch
        const headWave = Math.sin(waveTime) * 0.72;
        const headSway = Math.cos(waveTime * 0.7) * 0.42;
        const headPitch = -Math.cos(waveTime) * 0.28 + (this.phase === "submerge" ? 0.55 : this.phase === "emerge" ? -0.35 : 0);
        this.headGroup.position.set(
          this.posX + rightX * headSway,
          SEA_Y + 0.52 + headWave - sinkOffset,
          this.posZ + rightZ * headSway,
        );
        this.headGroup.rotation.set(headPitch, this.heading + Math.sin(waveTime * 0.7) * 0.16, Math.sin(waveTime) * 0.08, "YXZ");

        // 6 undulating body humps
        for (let i = 0; i < BODY_COUNT; i += 1) {
          const seg = this.segments[i]!;
          const distBack = 1.65 + i * 1.42;
          const phase = waveTime - (i + 1) * 0.85;
          const archY = Math.sin(phase) * 0.88;
          const lateral = Math.cos(waveTime * 0.7 - (i + 1) * 0.55) * (0.48 + i * 0.06);
          const taper = 1.04 - i * 0.095;
          const sx = this.posX - fwdX * distBack + rightX * lateral;
          const sz = this.posZ - fwdZ * distBack + rightZ * lateral;
          const sy = SEA_Y + 0.16 + archY - sinkOffset * (0.92 + i * 0.03);
          seg.position.set(sx, sy, sz);
          seg.scale.setScalar(taper);
          seg.rotation.set(-Math.cos(phase) * 0.42, this.heading + Math.sin(phase * 0.5) * 0.12, 0, "YXZ");
        }

        // Tail fluke
        const tailBack = 1.65 + BODY_COUNT * 1.42;
        const tailPhase = waveTime - (BODY_COUNT + 1) * 0.85;
        const tailFlip = this.phase === "submerge" ? Math.sin(Math.min(1, this.phaseT / 1.45) * Math.PI) * 1.45 : 0;
        const tailLat = Math.cos(waveTime * 0.7 - (BODY_COUNT + 1) * 0.55) * 0.75;
        this.tailMesh.position.set(
          this.posX - fwdX * tailBack + rightX * tailLat,
          SEA_Y - 0.1 + Math.sin(tailPhase) * 0.7 + tailFlip - sinkOffset * 0.85,
          this.posZ - fwdZ * tailBack + rightZ * tailLat,
        );
        this.tailMesh.rotation.set(
          -Math.cos(tailPhase) * 0.45 - (this.phase === "submerge" ? 0.55 : 0),
          this.heading + Math.sin(tailPhase * 0.6) * 0.25,
          0,
          "YXZ",
        );

        // Trailing surface ripples & light spray while gliding
        this.rippleCd -= dt;
        if (this.rippleCd <= 0 && heightFactor > 0.35) {
          this.rippleCd = lowQuality ? 0.48 : 0.26;
          this.spawnRipple(this.headGroup.position.x, this.headGroup.position.z, 0.9, 1.75);
          if (!lowQuality) {
            const midSeg = this.segments[2]!;
            this.spawnRipple(midSeg.position.x, midSeg.position.z, 1.05, 1.85);
            if (Math.random() < 0.45) {
              this.spawnSplash(this.headGroup.position.x, this.headGroup.position.z, 2, 0.55);
            }
          }
        }
      }
    }

    this.updateRipples(dt);
    this.updateSprays(dt);
  }

  private updateRipples(dt: number): void {
    let count = 0;
    for (let i = this.ripples.length - 1; i >= 0; i -= 1) {
      const r = this.ripples[i]!;
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.ripples.splice(i, 1);
        continue;
      }
      const p = r.age / r.maxAge;
      const rad = r.scale0 + p * 3.8;
      const fade = (1 - p) * (1 - p);
      this.q.identity();
      this.m.compose(this.v.set(r.x, SEA_Y + 0.045, r.z), this.q, this.s.set(rad, 1, rad));
      this.rippleMesh.setMatrixAt(count, this.m);
      this.rippleMesh.setColorAt(count, this.c.setRGB(fade * 0.9, fade * 0.96, fade));
      count += 1;
    }
    this.rippleMesh.count = count;
    uploadUsed(this.rippleMesh.instanceMatrix, this.rippleMesh.count);
    if (this.rippleMesh.instanceColor) uploadUsed(this.rippleMesh.instanceColor, this.rippleMesh.count);
  }

  private updateSprays(dt: number): void {
    let count = 0;
    for (let i = this.sprays.length - 1; i >= 0; i -= 1) {
      const sp = this.sprays[i]!;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.sprays.splice(i, 1);
        continue;
      }
      sp.vy -= 9.5 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.z += sp.vz * dt;
      if (sp.y < SEA_Y) {
        this.sprays.splice(i, 1);
        continue;
      }
      const p = sp.age / sp.maxAge;
      const sc = sp.size * (1 - p * 0.65);
      this.e.set(p * 4, p * 3, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(sp.x, sp.y, sp.z), this.q, this.s.setScalar(sc));
      this.sprayMesh.setMatrixAt(count, this.m);
      count += 1;
    }
    this.sprayMesh.count = count;
    uploadUsed(this.sprayMesh.instanceMatrix, this.sprayMesh.count);
  }

  dispose(): void {
    this.headMesh.geometry.dispose();
    this.eyeGeo.dispose();
    this.eyeMat.dispose();
    this.bodyGeo.dispose();
    this.tailGeo.dispose();
    this.skinMat.dispose();
    this.rippleGeo.dispose();
    this.rippleMat.dispose();
    this.sprayGeo.dispose();
    this.sprayMat.dispose();
    this.ripples.length = 0;
    this.sprays.length = 0;
  }
}
