import * as THREE from "three";
import {
  cellCoords,
  cellToWorld,
  cityGroundY,
  evaluatePoliceStatus,
  isRoad,
  policeCapacity,
  type CityState,
  type PoliceIncidentStatus,
} from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl } from "./models.ts";
import { policeFigureParts } from "./staffFigure.ts";

interface AccidentState {
  id: number;
  cell: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  carAColor: number;
  carBColor: number;
  age: number;
  dispatchedPoliceId: number | null;
  group: THREE.Group;
  hazards: THREE.Mesh[];
  smoke: THREE.Mesh[];
  badge: THREE.Sprite;
}

interface PoliceDispatch {
  id: number;
  accidentId: number;
  stationCell: number;
  route: number[];
  step: number;
  progress: number;
  phase: "enroute" | "onscene" | "returning";
  timer: number;
  group: THREE.Group;
  blueLeft: THREE.Mesh;
  blueRight: THREE.Mesh;
  officer: THREE.Mesh;
}

export interface AccidentTriggerResult {
  cell: number;
  x: number;
  z: number;
  dispatched: boolean;
  noStation: boolean;
  overloaded: boolean;
}

const ACCIDENT_COLORS = [0xc44732, 0x2f5f86, 0xe2b33a, 0x2c6b49, 0xf4f1ea];

function buildAccidentCarGeometry(bodyColor: number): THREE.BufferGeometry {
  return compose([
    box(0, 0.56, 0, 1.56, 0.62, 3.25, bodyColor),
    box(0, 1.02, -0.1, 1.32, 0.44, 1.65, 0x2a3b4c),
    box(0, 1.24, -0.1, 1.26, 0.08, 1.52, bodyColor),
    cyl(-0.78, 0.28, 0.96, 0.28, 0.24, 0x222428, { rz: Math.PI / 2 }),
    cyl(0.78, 0.28, 0.96, 0.28, 0.24, 0x222428, { rz: Math.PI / 2 }),
    cyl(-0.78, 0.28, -0.96, 0.28, 0.24, 0x222428, { rz: Math.PI / 2 }),
    cyl(0.78, 0.28, -0.96, 0.28, 0.24, 0x222428, { rz: Math.PI / 2 }),
  ]);
}

function buildPoliceCarGeometry(): THREE.BufferGeometry {
  const navy = 0x182b4d;
  const white = 0xf4f6fa;
  const glass = 0x26384e;
  return compose([
    // Lower dark-navy police body
    box(0, 0.52, 0, 1.64, 0.58, 3.45, navy),
    // Crisp white side doors & roof
    box(0, 0.56, -0.05, 1.68, 0.44, 1.52, white),
    box(0, 1.02, -0.08, 1.36, 0.44, 1.68, glass),
    box(0, 1.26, -0.08, 1.32, 0.08, 1.56, white),
    // Front bullbar & headlights
    box(0, 0.44, 1.76, 1.3, 0.22, 0.14, 0x22262e),
    box(-0.52, 0.62, 1.73, 0.3, 0.16, 0.06, 0xfff5cc),
    box(0.52, 0.62, 1.73, 0.3, 0.16, 0.06, 0xfff5cc),
    // Red taillights
    box(-0.52, 0.62, -1.73, 0.32, 0.14, 0.06, 0xff2b20),
    box(0.52, 0.62, -1.73, 0.32, 0.14, 0.06, 0xff2b20),
    // Roof lightbar base
    box(0, 1.34, -0.04, 1.05, 0.09, 0.24, 0x262c38),
    // Wheels
    cyl(-0.82, 0.28, 1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(0.82, 0.28, 1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(-0.82, 0.28, -1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(0.82, 0.28, -1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
  ]);
}

function makeAccidentBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  g.lineJoin = "round";
  // Parkschild warning triangle: dark park green outer, cream border, signal red core
  g.fillStyle = "#16261f";
  g.strokeStyle = "#16261f";
  g.lineWidth = 22;
  g.beginPath();
  g.moveTo(128, 24);
  g.lineTo(232, 212);
  g.lineTo(24, 212);
  g.closePath();
  g.stroke();
  g.fill();
  g.strokeStyle = "#f4e8cf";
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(128, 40);
  g.lineTo(218, 202);
  g.lineTo(38, 202);
  g.closePath();
  g.stroke();
  g.fillStyle = "#d84336";
  g.beginPath();
  g.moveTo(128, 52);
  g.lineTo(208, 196);
  g.lineTo(48, 196);
  g.closePath();
  g.fill();
  // Crisp white exclamation + crash spark
  g.fillStyle = "#f7f0df";
  g.beginPath();
  g.roundRect(117, 94, 22, 56, 9);
  g.fill();
  g.beginPath();
  g.arc(128, 171, 12, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makePoliceOverloadTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 144;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 512, 144);
  // Parkschild sign plaque: dark green border, cream inner edge, signal-red alert pill
  g.fillStyle = "#16261f";
  g.beginPath();
  g.roundRect(8, 12, 496, 120, 26);
  g.fill();
  g.strokeStyle = "#f4e8cf";
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(16, 20, 480, 104, 20);
  g.stroke();
  g.fillStyle = "#c9382d";
  g.beginPath();
  g.roundRect(24, 28, 464, 88, 14);
  g.fill();
  g.fillStyle = "#f7f0df";
  g.font = "bold 36px 'Barlow Semi Condensed', 'Trebuchet MS', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("POLIZEI ÜBERLASTET", 256, 73);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function bfsRoad(city: CityState, startCell: number, goalCell: number): number[] {
  const total = city.width * city.height;
  // Find nearest road adjacent to startCell (police station sits beside a road)
  const startRoads: number[] = [];
  if (isRoad(city, startCell)) startRoads.push(startCell);
  const sc = cellCoords(city, startCell);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = sc.x + dx;
    const ny = sc.y + dy;
    if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
    const ni = ny * city.width + nx;
    if (isRoad(city, ni)) startRoads.push(ni);
  }
  if (startRoads.length === 0) return [startCell, goalCell];

  const prev = new Int32Array(total).fill(-2);
  const queue: number[] = [];
  for (const sr of startRoads) {
    prev[sr] = -1;
    queue.push(sr);
  }
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head]!;
    if (at === goalCell) break;
    const { x, y } = cellCoords(city, at);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= city.width || ny >= city.height) continue;
      const next = ny * city.width + nx;
      if (prev[next] !== -2 || !isRoad(city, next)) continue;
      prev[next] = at;
      queue.push(next);
    }
  }
  if (prev[goalCell] === -2) return [startRoads[0]!, goalCell];
  const path: number[] = [];
  for (let at = goalCell; at >= 0; at = prev[at]!) path.push(at);
  return path.reverse();
}

/**
 * 0.167: Rare city road accidents with wedged cars, blinking hazard lights, hood smoke,
 * Parkschild warning badges, auto-dispatched 3D Police Cruisers with flashing blue/white lights,
 * and "Polizei überlastet" station warning badges.
 */
export class CityIncidentLayer {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.18 });
  private readonly policeCarGeo = buildPoliceCarGeometry();
  private readonly officerGeo = compose(policeFigureParts(true));
  private readonly hazardMat = new THREE.MeshBasicMaterial({ color: 0xff9b1a });
  private readonly smokeMat = new THREE.MeshBasicMaterial({ color: 0xdcd8d0, transparent: true, opacity: 0.42, depthWrite: false });
  private readonly blueLightMat = new THREE.MeshBasicMaterial({ color: 0x2a88ff });
  private readonly whiteLightMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff });
  private readonly accidentBadgeMat = new THREE.SpriteMaterial({ map: makeAccidentBadgeTexture(), transparent: true, depthTest: false, depthWrite: false });
  private readonly overloadBadgeMat = new THREE.SpriteMaterial({ map: makePoliceOverloadTexture(), transparent: true, depthTest: false, depthWrite: false });

  private accidents: AccidentState[] = [];
  private dispatches: PoliceDispatch[] = [];
  private overloadSprites: THREE.Sprite[] = [];
  private nextId = 1;
  private time = 0;
  private spontaneousCooldown = 160;
  private overloadKey = "";

  accidentCells(): Set<number> {
    const out = new Set<number>();
    for (const a of this.accidents) out.add(a.cell);
    return out;
  }

  triggerTestAccident(city: CityState, preferNear?: { x: number; z: number }): AccidentTriggerResult | null {
    const roads: number[] = [];
    for (let i = 0; i < city.levels.length; i += 1) {
      if (!isRoad(city, i)) continue;
      if (this.accidents.some((a) => a.cell === i)) continue;
      roads.push(i);
    }
    if (roads.length === 0) return null;
    // Prefer a road cell near the current camera focus (or center of city) so it feels immediate
    let chosen = roads[Math.floor(roads.length / 2)]!;
    if (preferNear) {
      let bestD = Infinity;
      for (const r of roads) {
        const c = cellCoords(city, r);
        const w = cellToWorld(city, c.x, c.y);
        const d = Math.hypot(w.x - preferNear.x, w.z - preferNear.z);
        if (d < bestD) {
          bestD = d;
          chosen = r;
        }
      }
    }
    return this.spawnAccident(city, chosen);
  }

  private spawnAccident(city: CityState, cell: number): AccidentTriggerResult {
    const { x, y } = cellCoords(city, cell);
    const w = cellToWorld(city, x, y);
    const gy = cityGroundY(city, w.x, w.z);
    // Align with road direction if horizontal vs vertical
    const horiz = (x + 1 < city.width && isRoad(city, cell + 1)) || (x > 0 && isRoad(city, cell - 1));
    const yaw = horiz ? Math.PI / 2 : 0;

    const id = this.nextId++;
    const colorA = ACCIDENT_COLORS[id % ACCIDENT_COLORS.length]!;
    const colorB = ACCIDENT_COLORS[(id + 2) % ACCIDENT_COLORS.length]!;

    const group = new THREE.Group();
    group.position.set(w.x, gy + 0.08, w.z);
    group.rotation.y = yaw;

    // Two slightly wedged/angled cars
    const carA = new THREE.Mesh(buildAccidentCarGeometry(colorA), this.mat);
    carA.position.set(-0.75, 0, -1.05);
    carA.rotation.y = 0.34;
    const carB = new THREE.Mesh(buildAccidentCarGeometry(colorB), this.mat);
    carB.position.set(0.75, 0, 1.05);
    carB.rotation.y = Math.PI - 0.42;
    group.add(carA, carB);

    // 4 orange hazard blinkers (2 per car)
    const hazardGeo = new THREE.SphereGeometry(0.18, 6, 5);
    const hazards: THREE.Mesh[] = [];
    const hazardSpots: [number, number, number][] = [
      [-1.35, 0.72, 0.25],
      [-0.1, 0.72, 0.42],
      [0.12, 0.72, -0.35],
      [1.35, 0.72, -0.18],
    ];
    for (const [hx, hy, hz] of hazardSpots) {
      const m = new THREE.Mesh(hazardGeo, this.hazardMat);
      m.position.set(hx, hy, hz);
      group.add(m);
      hazards.push(m);
    }

    // 4 light hood smoke puffs
    const smokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const smoke: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k += 1) {
      const sm = new THREE.Mesh(smokeGeo, this.smokeMat);
      sm.position.set(0, 1.1 + k * 0.4, 0);
      group.add(sm);
      smoke.push(sm);
    }

    const badge = new THREE.Sprite(this.accidentBadgeMat);
    badge.position.set(0, 4.4, 0);
    badge.scale.set(2.4, 2.4, 1);
    badge.renderOrder = 12;
    group.add(badge);

    this.group.add(group);

    const acc: AccidentState = {
      id,
      cell,
      x: w.x,
      y: gy,
      z: w.z,
      yaw,
      carAColor: colorA,
      carBColor: colorB,
      age: 0,
      dispatchedPoliceId: null,
      group,
      hazards,
      smoke,
      badge,
    };
    this.accidents.push(acc);

    const dispatched = this.tryDispatchPolice(city, acc);
    const cap = policeCapacity(city);
    return {
      cell,
      x: w.x,
      z: w.z,
      dispatched,
      noStation: cap.stations === 0,
      overloaded: cap.stations > 0 && !dispatched,
    };
  }

  private tryDispatchPolice(city: CityState, acc: AccidentState): boolean {
    if (acc.dispatchedPoliceId !== null) return true;
    const cap = policeCapacity(city);
    if (cap.stations === 0 || this.dispatches.length >= cap.totalUnits) return false;

    // Pick closest police station
    let bestStation = cap.stationCells[0]!;
    let bestD = Infinity;
    for (const sc of cap.stationCells) {
      const c = cellCoords(city, sc);
      const w = cellToWorld(city, c.x, c.y);
      const d = Math.hypot(w.x - acc.x, w.z - acc.z);
      if (d < bestD) {
        bestD = d;
        bestStation = sc;
      }
    }
    const route = bfsRoad(city, bestStation, acc.cell);
    const id = this.nextId++;

    const group = new THREE.Group();
    const car = new THREE.Mesh(this.policeCarGeo, this.mat);
    group.add(car);

    const lightGeo = new THREE.BoxGeometry(0.42, 0.16, 0.22);
    const blueLeft = new THREE.Mesh(lightGeo, this.blueLightMat);
    blueLeft.position.set(-0.28, 1.44, -0.04);
    const blueRight = new THREE.Mesh(lightGeo, this.whiteLightMat);
    blueRight.position.set(0.28, 1.44, -0.04);
    group.add(blueLeft, blueRight);

    // 3D Police Officer stepping out once on scene
    const officer = new THREE.Mesh(this.officerGeo, this.mat);
    officer.position.set(1.55, 0, 0.6);
    officer.rotation.y = -Math.PI / 2;
    officer.visible = false;
    group.add(officer);

    const startC = cellCoords(city, route[0]!);
    const startW = cellToWorld(city, startC.x, startC.y);
    group.position.set(startW.x, cityGroundY(city, startW.x, startW.z) + 0.08, startW.z);
    this.group.add(group);

    acc.dispatchedPoliceId = id;
    this.dispatches.push({
      id,
      accidentId: acc.id,
      stationCell: bestStation,
      route,
      step: 0,
      progress: 0,
      phase: "enroute",
      timer: 0,
      group,
      blueLeft,
      blueRight,
      officer,
    });
    return true;
  }

  policeStatus(city: CityState, activeParkCalls = 0): PoliceIncidentStatus {
    const waiting = this.accidents.filter((a) => a.dispatchedPoliceId === null).length;
    return evaluatePoliceStatus(city, this.accidents.length, activeParkCalls, waiting);
  }

  update(city: CityState, dt: number, activeParkCalls = 0): PoliceIncidentStatus {
    this.time += dt;
    const t = this.time;

    // Very rare spontaneous accident (~every 3.5–5 min) when city has roads & population
    this.spontaneousCooldown -= dt;
    if (this.spontaneousCooldown <= 0 && this.accidents.length < 1 && city.levels.some((l) => l > 0)) {
      this.spontaneousCooldown = 220 + (city.tick % 90);
      if ((city.tick % 3) === 0) this.triggerTestAccident(city);
    }

    // Retry dispatching police to waiting accidents if a unit freed up or a new station was built
    for (const acc of this.accidents) {
      acc.age += dt;
      if (acc.dispatchedPoliceId === null) this.tryDispatchPolice(city, acc);

      // Blink orange hazard lights rhythmically
      const blink = Math.sin(t * 9.5 + acc.id) > 0;
      for (const h of acc.hazards) h.visible = blink;

      // Animate rising light hood smoke
      for (let k = 0; k < acc.smoke.length; k += 1) {
        const life = (t * 0.45 + k / acc.smoke.length + acc.id * 0.17) % 1;
        const sm = acc.smoke[k]!;
        sm.position.set(Math.sin(t * 1.4 + k * 2) * 0.25, 0.95 + life * 2.4, Math.cos(t * 1.1 + k) * 0.22);
        const sc = (0.45 + life * 1.2) * Math.sin(life * Math.PI);
        sm.scale.setScalar(Math.max(0.01, sc));
      }

      // Gentle bob on accident warning badge
      acc.badge.position.y = 4.35 + Math.sin(t * 3.8 + acc.id) * 0.22;
    }

    // Step police cruisers
    for (let i = this.dispatches.length - 1; i >= 0; i -= 1) {
      const p = this.dispatches[i]!;
      const flash = Math.floor(t * 10 + p.id) % 2 === 0;
      p.blueLeft.material = flash ? this.blueLightMat : this.whiteLightMat;
      p.blueRight.material = flash ? this.whiteLightMat : this.blueLightMat;

      if (p.phase === "enroute") {
        const speed = 2.6; // cells per second
        p.progress += dt * speed;
        while (p.progress >= 1 && p.step < p.route.length - 1) {
          p.progress -= 1;
          p.step += 1;
        }
        const aCell = p.route[Math.min(p.step, p.route.length - 1)]!;
        const bCell = p.route[Math.min(p.step + 1, p.route.length - 1)]!;
        const ac = cellCoords(city, aCell);
        const bc = cellCoords(city, bCell);
        const aw = cellToWorld(city, ac.x, ac.y);
        const bw = cellToWorld(city, bc.x, bc.y);
        const u = Math.min(1, p.progress);
        const px = aw.x + (bw.x - aw.x) * u;
        const pz = aw.z + (bw.z - aw.z) * u;
        const py = cityGroundY(city, px, pz) + 0.08;
        p.group.position.set(px, py, pz);
        if (Math.hypot(bw.x - aw.x, bw.z - aw.z) > 0.01) {
          p.group.rotation.y = Math.atan2(bw.x - aw.x, bw.z - aw.z);
        }
        if (p.step >= p.route.length - 1) {
          // Park neatly beside the accident & step out
          p.phase = "onscene";
          p.timer = 6.5;
          p.officer.visible = true;
          const acc = this.accidents.find((a) => a.id === p.accidentId);
          if (acc) {
            const ox = Math.cos(acc.yaw) * 2.6;
            const oz = -Math.sin(acc.yaw) * 2.6;
            p.group.position.set(acc.x + ox, cityGroundY(city, acc.x + ox, acc.z + oz) + 0.08, acc.z + oz);
            p.group.rotation.y = acc.yaw;
          }
        }
      } else if (p.phase === "onscene") {
        p.timer -= dt;
        // Officer subtly waves Kelle
        p.officer.rotation.z = Math.sin(t * 4.5) * 0.06;
        if (p.timer <= 0) {
          // Clear the accident cleanly
          const ai = this.accidents.findIndex((a) => a.id === p.accidentId);
          if (ai >= 0) {
            const removed = this.accidents.splice(ai, 1)[0]!;
            this.group.remove(removed.group);
          }
          p.officer.visible = false;
          p.phase = "returning";
          p.timer = 2.0;
        }
      } else {
        p.timer -= dt;
        const fx = Math.sin(p.group.rotation.y);
        const fz = Math.cos(p.group.rotation.y);
        p.group.position.x += fx * dt * 10;
        p.group.position.z += fz * dt * 10;
        if (p.timer <= 0) {
          this.group.remove(p.group);
          this.dispatches.splice(i, 1);
        }
      }
    }

    // Update "Polizei überlastet" warning badges over police stations
    const status = this.policeStatus(city, activeParkCalls);
    const cap = policeCapacity(city);
    const nextOverloadKey = status.overloaded ? cap.stationCells.join(",") : "";
    if (nextOverloadKey !== this.overloadKey) {
      this.overloadKey = nextOverloadKey;
      for (const s of this.overloadSprites) this.group.remove(s);
      this.overloadSprites = [];
      if (status.overloaded) {
        for (const sc of cap.stationCells) {
          const c = cellCoords(city, sc);
          const w = cellToWorld(city, c.x, c.y);
          const sp = new THREE.Sprite(this.overloadBadgeMat);
          sp.position.set(w.x, cityGroundY(city, w.x, w.z) + 10.5, w.z);
          sp.scale.set(8.6, 2.4, 1);
          sp.renderOrder = 13;
          this.group.add(sp);
          this.overloadSprites.push(sp);
        }
      }
    }
    for (let i = 0; i < this.overloadSprites.length; i += 1) {
      const sp = this.overloadSprites[i]!;
      sp.position.y += Math.sin(t * 3.4 + i) * 0.006;
    }
    return status;
  }

  dispose(): void {
    this.mat.dispose();
    this.policeCarGeo.dispose();
    this.officerGeo.dispose();
    this.hazardMat.dispose();
    this.smokeMat.dispose();
    this.blueLightMat.dispose();
    this.whiteLightMat.dispose();
    this.accidentBadgeMat.map?.dispose();
    this.accidentBadgeMat.dispose();
    this.overloadBadgeMat.map?.dispose();
    this.overloadBadgeMat.dispose();
  }
}
