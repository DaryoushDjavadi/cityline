import * as THREE from "three";
import {
  ServiceKind,
  cellCoords,
  cellToWorld,
  cityGroundY,
  evaluatePoliceStatus,
  isRoad,
  policeCapacity,
  type CityState,
  type PoliceIncidentStatus,
} from "../../../shared/src/index.ts";
import { ballPart as ball, box, compose, cylPart as cyl, type Part } from "./models.ts";
import { staffFigureParts } from "./staffFigure.ts";
import { fleetObject, fleetWheelRadius, loadFleet, spinFleetWheels } from "./cityFleet.ts";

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
  maxDuration: number;
  dispatchedPoliceId: number | null;
  group: THREE.Group;
  hazards: THREE.Mesh[];
  smoke: THREE.Mesh[];
  badge: THREE.Sprite;
  cones: THREE.Group;
}

interface AnimatedResponder {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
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
  officer: AnimatedResponder;
  helper: AnimatedResponder;
  wheelSpin: number;
  prevX: number;
  prevZ: number;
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
/** Accidents resolve naturally even without police; emergency services clear them much faster. */
const AUTO_RESOLVE_SEC = 52;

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
    box(0, 0.52, 0, 1.64, 0.58, 3.45, navy),
    box(0, 0.56, -0.05, 1.68, 0.44, 1.52, white),
    box(0, 1.02, -0.08, 1.36, 0.44, 1.68, glass),
    box(0, 1.26, -0.08, 1.32, 0.08, 1.56, white),
    box(0, 0.44, 1.76, 1.3, 0.22, 0.14, 0x22262e),
    box(-0.52, 0.62, 1.73, 0.3, 0.16, 0.06, 0xfff5cc),
    box(0.52, 0.62, 1.73, 0.3, 0.16, 0.06, 0xfff5cc),
    box(-0.52, 0.62, -1.73, 0.32, 0.14, 0.06, 0xff2b20),
    box(0.52, 0.62, -1.73, 0.32, 0.14, 0.06, 0xff2b20),
    box(0, 1.34, -0.04, 1.05, 0.09, 0.24, 0x262c38),
    cyl(-0.82, 0.28, 1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(0.82, 0.28, 1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(-0.82, 0.28, -1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
    cyl(0.82, 0.28, -1.02, 0.28, 0.24, 0x1e2024, { rz: Math.PI / 2 }),
  ]);
}

function buildConeGeometry(): THREE.BufferGeometry {
  return compose([
    box(0, 0.04, 0, 0.42, 0.08, 0.42, 0x22262c),
    cyl(0, 0.26, 0, 0.14, 0.38, 0xe85a1c),
    cyl(0, 0.31, 0, 0.115, 0.11, 0xf6f3ea),
    cyl(0, 0.5, 0, 0.075, 0.16, 0xe85a1c),
  ]);
}

/**
 * Elaborated character model for on-scene emergency responders (built from staffFigureParts,
 * matching resident/visitor proportions — never placeholder blocks) with articulated arms.
 */
function buildAnimatedResponder(
  role: "police" | "responder",
  mat: THREE.Material,
): AnimatedResponder {
  const isPolice = role === "police";
  const shirt = isPolice ? 0x213b6e : 0xe9b72c;
  const trousers = isPolice ? 0x162238 : 0x223042;
  const skin = isPolice ? 0xe9cfa6 : 0xdfb88d;
  const extra: Part[] = isPolice
    ? [
        box(0.08, 1.13, 0.092, 0.058, 0.058, 0.015, 0xf2c94c),
        box(0, 1.07, 0.088, 0.29, 0.04, 0.015, 0xe5f05c),
        box(-0.08, 1.13, 0.09, 0.06, 0.08, 0.025, 0x141a24),
        box(0, 1.525, 0.118, 0.042, 0.042, 0.016, 0xf2c94c),
      ]
    : [
        // Hi-vis reflective emergency vest stripes
        box(0, 1.09, 0, 0.295, 0.34, 0.18, 0xf0a623),
        box(0, 1.01, 0, 0.305, 0.045, 0.188, 0xf4f6f0),
        box(0, 1.14, 0, 0.305, 0.045, 0.188, 0xf4f6f0),
      ];

  const bodyGeo = compose(staffFigureParts({
    trousers,
    shirt,
    skin,
    hair: isPolice ? 0x3b2a1e : 0x563925,
    hat: isPolice
      ? { kind: "cap", color: 0x162238 }
      : { kind: "helmet", color: 0xd93c28 },
    skipArms: true,
    extra,
  }));

  const root = new THREE.Group();
  root.add(new THREE.Mesh(bodyGeo, mat));

  const leftArmParts: Part[] = [
    cyl(0, -0.2, 0, 0.042, 0.4, shirt),
    ball(0, -0.42, 0.01, 0.042, skin),
  ];
  const rightArmParts: Part[] = [
    cyl(0, -0.2, 0, 0.042, 0.4, shirt),
    ball(0, -0.42, 0.01, 0.042, skin),
    ...(isPolice
      ? [
          // Traffic control paddle (Polizeikelle) in right hand
          cyl(0, -0.46, 0.16, 0.018, 0.28, 0x2a2d34, { rx: Math.PI / 2 }),
          cyl(0, -0.46, 0.36, 0.115, 0.032, 0xd83226, { rx: Math.PI / 2 }),
          cyl(0, -0.46, 0.365, 0.068, 0.036, 0xf6f6f0, { rx: Math.PI / 2 }),
        ]
      : [
          // Emergency clipboard / tool kit in right hand
          box(0, -0.43, 0.1, 0.14, 0.04, 0.19, 0x2a3b4c),
          box(0, -0.405, 0.1, 0.11, 0.012, 0.15, 0xf5f0e2),
        ]),
  ];

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.18, 1.21, 0);
  leftArm.add(new THREE.Mesh(compose(leftArmParts), mat));

  const rightArm = new THREE.Group();
  rightArm.position.set(0.18, 1.21, 0);
  rightArm.add(new THREE.Mesh(compose(rightArmParts), mat));

  root.add(leftArm, rightArm);
  // Scale slightly so figures read crisply from city overview camera while keeping slim human proportions
  root.scale.setScalar(1.18);
  return { root, leftArm, rightArm };
}

function makeAccidentBadgeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  g.lineJoin = "round";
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

function emergencySupportCount(city: CityState): number {
  let count = 0;
  for (let i = 0; i < city.services.length; i += 1) {
    const s = city.services[i];
    if (s === ServiceKind.Fire || s === ServiceKind.Clinic) count += 1;
  }
  return count;
}

/**
 * 0.167 / 0.201: Occasional automatic city road accidents with wedged cars, blinking hazards,
 * natural auto-resolution, gentle traffic slowdown, and faster clearance by dispatched Police
 * & emergency responders visibly working on scene with elaborated character models.
 */
const NO_CELLS: ReadonlySet<number> = new Set();

export class CityIncidentLayer {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.18 });
  private readonly policeCarGeo = buildPoliceCarGeometry();
  private readonly coneGeo = buildConeGeometry();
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
  private spontaneousCooldown = 95;
  private overloadKey = "";

  accidentCells(): ReadonlySet<number> {
    if (this.accidents.length === 0) return NO_CELLS; // asked for every car every frame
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
    let chosen = roads[Math.floor((city.tick * 7 + this.nextId * 13) % roads.length)]!;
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
    const horiz = (x + 1 < city.width && isRoad(city, cell + 1)) || (x > 0 && isRoad(city, cell - 1));
    const yaw = horiz ? Math.PI / 2 : 0;

    const id = this.nextId++;
    const colorA = ACCIDENT_COLORS[id % ACCIDENT_COLORS.length]!;
    const colorB = ACCIDENT_COLORS[(id + 2) % ACCIDENT_COLORS.length]!;

    const group = new THREE.Group();
    group.position.set(w.x, gy + 0.08, w.z);
    group.rotation.y = yaw;

    void loadFleet();
    // Unfallwagen sind die ramponierten Modelle; bis sie geladen sind, gilt die einfache Form.
    const carA = fleetObject("kombi", colorA) ?? new THREE.Mesh(buildAccidentCarGeometry(colorA), this.mat);
    carA.position.set(-0.75, 0, -1.05);
    carA.rotation.y = 0.34;
    const carB = fleetObject("pickup", colorB) ?? new THREE.Mesh(buildAccidentCarGeometry(colorB), this.mat);
    carB.position.set(0.75, 0, 1.05);
    carB.rotation.y = Math.PI - 0.42;
    group.add(carA, carB);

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

    const smokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
    const smoke: THREE.Mesh[] = [];
    for (let k = 0; k < 4; k += 1) {
      const sm = new THREE.Mesh(smokeGeo, this.smokeMat);
      sm.position.set(0, 1.1 + k * 0.4, 0);
      group.add(sm);
      smoke.push(sm);
    }

    // Safety cones placed around the accident once responders arrive
    const cones = new THREE.Group();
    const coneCoords: [number, number][] = [[-2.0, -2.5], [2.0, -2.5], [-2.0, 2.5], [2.0, 2.5]];
    for (const [cx, cz] of coneCoords) {
      const cone = new THREE.Mesh(this.coneGeo, this.mat);
      cone.position.set(cx, 0, cz);
      cones.add(cone);
    }
    cones.visible = false;
    group.add(cones);

    const badge = new THREE.Sprite(this.accidentBadgeMat);
    badge.position.set(0, 4.4, 0);
    badge.scale.set(2.4, 2.4, 1);
    badge.renderOrder = 12;
    group.add(badge);

    this.group.add(group);

    // Extra emergency stations (Fire/Clinic) slightly speed up even passive resolution
    const support = emergencySupportCount(city);
    const maxDuration = Math.max(28, AUTO_RESOLVE_SEC - Math.min(3, support) * 5);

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
      maxDuration,
      dispatchedPoliceId: null,
      group,
      hazards,
      smoke,
      badge,
      cones,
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
    const cruiser = fleetObject("streife");
    const car = cruiser ?? new THREE.Mesh(this.policeCarGeo, this.mat);
    // Die Blinklichter sitzen auf dem Dachbalken des jeweiligen Modells.
    const beaconY = cruiser ? 2.1 : 1.44;
    const beaconZ = cruiser ? -0.19 : -0.04;
    group.add(car);

    const lightGeo = new THREE.BoxGeometry(0.42, 0.16, 0.22);
    const blueLeft = new THREE.Mesh(lightGeo, this.blueLightMat);
    blueLeft.position.set(-0.28, beaconY, beaconZ);
    const blueRight = new THREE.Mesh(lightGeo, this.whiteLightMat);
    blueRight.position.set(0.28, beaconY, beaconZ);
    group.add(blueLeft, blueRight);

    // Two elaborated animated responders stepping out on scene:
    // 1) Police officer directing traffic with paddle (Kelle)
    const officer = buildAnimatedResponder("police", this.mat);
    officer.root.position.set(1.65, 0, 1.35);
    officer.root.rotation.y = -Math.PI * 0.35;
    officer.root.visible = false;
    group.add(officer.root);

    // 2) Emergency helper in hi-vis vest & helmet securing/inspecting the crash site
    const helper = buildAnimatedResponder("responder", this.mat);
    helper.root.position.set(-1.75, 0, -0.35);
    helper.root.rotation.y = Math.PI * 0.45;
    helper.root.visible = false;
    group.add(helper.root);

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
      helper,
      wheelSpin: 0,
      prevX: startW.x,
      prevZ: startW.z,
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

    // Occasional automatic traffic accidents (~every 2.5–3.5 min) when city has roads & buildings
    this.spontaneousCooldown -= dt;
    if (this.spontaneousCooldown <= 0 && this.accidents.length < 1 && city.levels.some((l) => l > 0)) {
      this.spontaneousCooldown = 145 + (city.tick % 75);
      if ((city.tick % 2) === 0) this.triggerTestAccident(city);
    }

    // Update active accidents & naturally auto-resolve expired ones
    for (let i = this.accidents.length - 1; i >= 0; i -= 1) {
      const acc = this.accidents[i]!;
      acc.age += dt;
      if (acc.dispatchedPoliceId === null) this.tryDispatchPolice(city, acc);

      if (acc.age >= acc.maxDuration) {
        this.group.remove(acc.group);
        this.accidents.splice(i, 1);
        continue;
      }

      const blink = Math.sin(t * 9.5 + acc.id) > 0;
      for (const h of acc.hazards) h.visible = blink;

      for (let k = 0; k < acc.smoke.length; k += 1) {
        const life = (t * 0.45 + k / acc.smoke.length + acc.id * 0.17) % 1;
        const sm = acc.smoke[k]!;
        sm.position.set(Math.sin(t * 1.4 + k * 2) * 0.25, 0.95 + life * 2.4, Math.cos(t * 1.1 + k) * 0.22);
        const sc = (0.45 + life * 1.2) * Math.sin(life * Math.PI);
        sm.scale.setScalar(Math.max(0.01, sc));
      }

      acc.badge.position.y = 4.35 + Math.sin(t * 3.8 + acc.id) * 0.22;
    }

    // Step police cruisers & animate on-scene responders working
    // Counting looks through the whole island: only while an accident is waiting for help
    const support = this.accidents.length > 0 ? emergencySupportCount(city) : 0;
    for (let i = this.dispatches.length - 1; i >= 0; i -= 1) {
      const p = this.dispatches[i]!;
      const flash = Math.floor(t * 10 + p.id) % 2 === 0;
      p.blueLeft.material = flash ? this.blueLightMat : this.whiteLightMat;
      p.blueRight.material = flash ? this.whiteLightMat : this.blueLightMat;

      if (p.phase === "enroute") {
        const speed = 3.0 + Math.min(2, support) * 0.35; // cells per second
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
          p.phase = "onscene";
          // Police clears chaos rapidly; extra Fire/Clinic units speed it up further
          p.timer = Math.max(4.5, 7.2 - Math.min(3, support) * 0.8);
          p.officer.root.visible = true;
          p.helper.root.visible = true;
          const acc = this.accidents.find((a) => a.id === p.accidentId);
          if (acc) {
            acc.cones.visible = true;
            const ox = Math.cos(acc.yaw) * 2.6;
            const oz = -Math.sin(acc.yaw) * 2.6;
            p.group.position.set(acc.x + ox, cityGroundY(city, acc.x + ox, acc.z + oz) + 0.08, acc.z + oz);
            p.group.rotation.y = acc.yaw;
          }
        }
      } else if (p.phase === "onscene") {
        p.timer -= dt;
        // Officer 1 actively directs traffic with raised paddle arm & beckoning left arm
        p.officer.rightArm.rotation.x = -1.35 + Math.sin(t * 5.2 + p.id) * 0.35;
        p.officer.rightArm.rotation.z = -0.22 + Math.cos(t * 4.0) * 0.14;
        p.officer.leftArm.rotation.x = -0.55 + Math.sin(t * 3.8 + 1.2) * 0.38;
        p.officer.root.rotation.y = -Math.PI * 0.35 + Math.sin(t * 1.9) * 0.25;

        // Responder 2 actively inspects & clears the accident scene
        p.helper.rightArm.rotation.x = -0.75 + Math.sin(t * 4.6) * 0.28;
        p.helper.leftArm.rotation.x = -0.65 + Math.cos(t * 4.6) * 0.26;
        p.helper.root.position.z = -0.35 + Math.sin(t * 2.2) * 0.22;
        p.helper.root.rotation.x = 0.12 + Math.sin(t * 3.4) * 0.08;

        const accStillHere = this.accidents.some((a) => a.id === p.accidentId);
        if (p.timer <= 0 || !accStillHere) {
          const ai = this.accidents.findIndex((a) => a.id === p.accidentId);
          if (ai >= 0) {
            const removed = this.accidents.splice(ai, 1)[0]!;
            this.group.remove(removed.group);
          }
          p.officer.root.visible = false;
          p.helper.root.visible = false;
          p.phase = "returning";
          p.timer = 2.0;
        }
      }
      const moved = Math.hypot(p.group.position.x - p.prevX, p.group.position.z - p.prevZ);
      p.prevX = p.group.position.x;
      p.prevZ = p.group.position.z;
      if (moved > 0.0005 && moved < 8 && p.phase !== "onscene") {
        p.wheelSpin += moved / Math.max(0.22, fleetWheelRadius("streife"));
        spinFleetWheels(p.group, p.wheelSpin);
      }
      if (p.phase === "returning") {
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
    this.coneGeo.dispose();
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
